import { getSupabaseAdminClient } from '../config/supabase';
import { sendEmail } from './email';
import { identityDecisionEmail, identityOverdueAdminEmail } from './email/templates';
import { isEmailConfigured } from '../config/email';
import { getPublicAppUrl } from '../env';
import { assessRisk } from './identity/riskEngine';
import { createDeletionReceipt, DELETABLE_CATEGORIES } from './identity/deletion';
import { isEncryptionAvailable, encryptBuffer } from './identity/encryption';
import { randomUUID } from 'node:crypto';
import { getCountry, getProfilesForCountry, supportLevelFor, COUNTRIES, DOCUMENT_PROFILES, SUPPORT_LEVEL_LABEL } from './identity/countries';
import { parseMrz, validateMrz, type MrzFields, type MrzValidation } from './identity/mrz';
import { compareNames } from './identity/nameNormalization';
import { parseIsoDate, crossFieldDateConsistency, isExpired } from './identity/dateValidation';

function admin() {
  const c = getSupabaseAdminClient();
  if (!c) throw Object.assign(new Error('Supabase not configured.'), { status: 503, code: 'storage_not_configured' });
  return c;
}

function httpError(message: string, status: number, code: string) {
  return Object.assign(new Error(message), { status, code });
}

const DEFAULT_APP_URL = 'https://getoppsift.com';

function publicAppLink(path: string): string {
  const base = getPublicAppUrl() || DEFAULT_APP_URL;
  return `${base.replace(/\/$/, '')}${path}`;
}

export const ALLOWED_DOCUMENT_TYPES = ['passport', 'national_id', 'drivers_license'] as const;
const ALLOWED_DOCUMENT_TYPE_SET = new Set<string>(ALLOWED_DOCUMENT_TYPES);
const TERMINAL_STATUSES = new Set(['verified', 'failed']);
const SUBMITTED_STATUSES = ['data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required'];
const SLA_WARNING_WINDOW_MS = 4 * 60 * 60 * 1000;

export interface IdentityCase {
  id: string;
  userId: string;
  accountType: 'contributor' | 'company';
  countryCode: string;
  documentType: string;
  documentProfileId: string | null;
  status: string;
  assuranceLevel: string;
  riskOutcome: string | null;
  extractedFields: Record<string, unknown>;
  correctedFields: Record<string, unknown>;
  consentReference: string | null;
  decisionDueAt: string | null;
  decisionOutcome: string | null;
  createdAt: string;
  updatedAt: string;
}

function mapCase(row: any): IdentityCase {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountType: row.account_type === 'company' ? 'company' : 'contributor',
    countryCode: String(row.country_code),
    documentType: String(row.document_type),
    documentProfileId: row.document_profile_id ? String(row.document_profile_id) : null,
    status: String(row.status),
    assuranceLevel: String(row.assurance_level),
    riskOutcome: row.risk_outcome ? String(row.risk_outcome) : null,
    extractedFields: (row.extracted_fields || {}) as Record<string, unknown>,
    correctedFields: (row.corrected_fields || {}) as Record<string, unknown>,
    consentReference: row.consent_reference ? String(row.consent_reference) : null,
    decisionDueAt: row.decision_due_at ? String(row.decision_due_at) : null,
    decisionOutcome: row.decision_outcome ? String(row.decision_outcome) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

/**
 * Validates the country and document type against the server registry.
 * Only countries in the server registry (all countries except African
 * countries, with South Africa and Kenya allowed) are accepted.
 */
export function validateIdentitySelection(countryCodeRaw: unknown, documentTypeRaw: unknown): { countryCode: string; documentType: string } {
  const countryCode = String(countryCodeRaw || '').trim().toUpperCase();
  const documentType = String(documentTypeRaw || '').trim().toLowerCase();
  if (!/^[A-Z]{2}$/.test(countryCode) || !getCountry(countryCode)) {
    throw httpError('Country is not supported for identity verification.', 400, 'invalid_country');
  }
  if (!ALLOWED_DOCUMENT_TYPE_SET.has(documentType)) {
    throw httpError('Document type is not supported.', 400, 'invalid_document_type');
  }
  return { countryCode, documentType };
}

// ---------------------------------------------------------------------------
// Server-side extraction checks. Client-supplied check flags are never trusted.
// ---------------------------------------------------------------------------

const EXTRACTED_FIELD_KEYS = ['fullName', 'documentNumber', 'dateOfBirth', 'issuingCountry', 'dateOfIssue', 'expiryDate', 'mrz'] as const;
const MAX_FIELD_LENGTH = 200;
const MAX_MRZ_LENGTH = 400;

function sanitizeFields(input: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!input || typeof input !== 'object') return out;
  const src = input as Record<string, unknown>;
  for (const key of EXTRACTED_FIELD_KEYS) {
    const value = src[key];
    if (typeof value === 'string') {
      const limit = key === 'mrz' ? MAX_MRZ_LENGTH : MAX_FIELD_LENGTH;
      out[key] = value.trim().slice(0, limit);
    } else if (key === 'mrz' && Array.isArray(value)) {
      const joined = value.filter((v): v is string => typeof v === 'string').join('\n').trim().slice(0, MAX_MRZ_LENGTH);
      if (joined) out[key] = joined;
    }
  }
  return out;
}

function mrzText(fields: Record<string, unknown>): string {
  const raw = fields.mrz;
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string').join('\n');
  return typeof raw === 'string' ? raw : '';
}

function evaluateMrz(fields: Record<string, unknown>): { available: boolean; valid: boolean | undefined; parsed: MrzFields | null; validation: MrzValidation | null } {
  const raw = mrzText(fields);
  if (!raw) return { available: false, valid: undefined, parsed: null, validation: null };
  const parsed = parseMrz(raw);
  if (!parsed) return { available: true, valid: false, parsed: null, validation: null };
  const validation = validateMrz(parsed);
  return { available: true, valid: validation.overallValid, parsed, validation };
}

function evaluateDates(extracted: Record<string, unknown>, corrected: Record<string, unknown>): boolean | undefined {
  const pick = (key: string) => {
    const v = corrected[key] ?? extracted[key];
    return typeof v === 'string' ? v.trim() : '';
  };
  const dobRaw = pick('dateOfBirth');
  const expiryRaw = pick('expiryDate');
  const issueRaw = pick('dateOfIssue');
  if (!dobRaw && !expiryRaw && !issueRaw) return undefined;
  const dob = dobRaw ? parseIsoDate(dobRaw) : null;
  const expiry = expiryRaw ? parseIsoDate(expiryRaw) : null;
  const issue = issueRaw ? parseIsoDate(issueRaw) : null;
  if (dob && !dob.valid) return false;
  if (expiry && !expiry.valid) return false;
  if (issue && !issue.valid) return false;
  const consistency = crossFieldDateConsistency({ dob: dob?.iso ?? null, expiry: expiry?.iso ?? null });
  if (!consistency.consistent) return false;
  if (expiry?.iso && isExpired(expiry.iso)) return false;
  return true;
}

function evaluateNameMatch(extracted: Record<string, unknown>, corrected: Record<string, unknown>, parsed: MrzFields | null): boolean | undefined {
  const fullName = String(corrected.fullName ?? extracted.fullName ?? '').trim();
  if (!fullName) return undefined;
  if (parsed) {
    const mrzName = `${parsed.surname} ${parsed.givenNames.join(' ')}`.trim();
    if (mrzName) return compareNames(mrzName, fullName).match;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Case lifecycle
// ---------------------------------------------------------------------------

export async function createCase(
  userId: string,
  accountType: 'contributor' | 'company',
  countryCodeInput: string,
  documentTypeInput: string,
  consentReference?: string,
): Promise<IdentityCase & { resumed?: boolean }> {
  const c = admin();
  const { countryCode, documentType } = validateIdentitySelection(countryCodeInput, documentTypeInput);
  if (accountType !== 'contributor' && accountType !== 'company') {
    throw httpError('Account type is not supported.', 400, 'invalid_account_type');
  }
  const profiles = getProfilesForCountry(countryCode, documentType);
  const profileId = profiles.length ? profiles[0].profileId : null;
  const existing = await getCase(userId);
  const terminal = existing ? TERMINAL_STATUSES.has(existing.status) : false;

  // Resume an active case instead of creating a duplicate.
  if (existing && !terminal) {
    if (existing.status === 'not_started' && (existing.countryCode !== countryCode || existing.documentType !== documentType || !existing.consentReference)) {
      const { data, error } = await c
        .from('identity_verification_cases')
        .update({
          country_code: countryCode,
          document_type: documentType,
          document_profile_id: profileId,
          consent_reference: existing.consentReference || consentReference || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error || !data) throw httpError(error?.message || 'case_update_failed', 500, 'case_update_failed');
      return { ...mapCase(data), resumed: true };
    }
    return { ...existing, resumed: true };
  }

  const { data, error } = await c
    .from('identity_verification_cases')
    .insert({
      user_id: userId,
      account_type: accountType,
      country_code: countryCode,
      document_type: documentType,
      document_profile_id: profileId,
      status: 'not_started',
      assurance_level: 'none',
      consent_reference: consentReference || null,
      decision_due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    })
    .select('*')
    .single();
  if (error || !data) {
    // A concurrent request created the open case first (unique index on open cases).
    if (error && (error.code === '23505' || /duplicate key/i.test(error.message || ''))) {
      const raced = await getCase(userId);
      if (raced && !TERMINAL_STATUSES.has(raced.status)) return { ...raced, resumed: true };
    }
    throw httpError(error?.message || 'case_create_failed', 500, 'case_create_failed');
  }
  return mapCase(data);
}

export async function listEvidenceForCase(userId: string, caseId: string): Promise<any[]> {
  const c = admin();
  const { data: caseRow } = await c
    .from('identity_verification_cases')
    .select('id')
    .eq('id', caseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!caseRow) throw httpError('Case not found.', 404, 'not_found');
  const { data, error } = await c
    .from('identity_evidence_records')
    .select('id, case_id, content_type, size_bytes, side, encryption_status, expires_at, deletion_status, created_at')
    .eq('case_id', caseId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw httpError(error.message, 500, 'evidence_list_failed');
  return data || [];
}

export async function getCase(userId: string): Promise<IdentityCase | null> {
  const c = admin();
  const { data, error } = await c
    .from('identity_verification_cases')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw httpError(error.message, 500, 'case_get_failed');
  return data ? mapCase(data) : null;
}

export async function submitExtracted(
  caseId: string,
  userId: string,
  extractedInput: Record<string, unknown>,
  correctedInput: Record<string, unknown>,
): Promise<IdentityCase> {
  const c = admin();
  const { data: row, error: loadError } = await c
    .from('identity_verification_cases')
    .select('*')
    .eq('id', caseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (loadError) throw httpError(loadError.message, 500, 'case_get_failed');
  if (!row) throw httpError('Case not found.', 404, 'not_found');
  if (TERMINAL_STATUSES.has(String(row.status))) {
    throw httpError('This case already has a final decision.', 409, 'case_already_decided');
  }

  // Keep only known text fields with bounded lengths.
  const extracted = sanitizeFields(extractedInput);
  const corrected = sanitizeFields(correctedInput);

  // All checks are computed on the server from the stored/submitted data.
  const profileSupported = supportLevelFor(String(row.country_code), String(row.document_type)) >= 1;
  const mrz = evaluateMrz({ ...corrected, ...extracted });
  const dateConsistent = evaluateDates(extracted, corrected);
  const nameConsistent = evaluateNameMatch(extracted, corrected, mrz.parsed);

  const risk = assessRisk({
    mrzAvailable: mrz.available,
    mrzValid: mrz.valid,
    documentProfileSupported: profileSupported,
    dateConsistent,
    nameConsistent,
    // Image quality is not assessed on the server yet; the signal stays "not_run".
    imageQualitySufficient: undefined,
  });

  const { data, error } = await c
    .from('identity_verification_cases')
    .update({
      extracted_fields: extracted,
      corrected_fields: corrected,
      mrz_type: mrz.parsed?.format ?? null,
      mrz_valid: mrz.available ? Boolean(mrz.valid) : null,
      status: 'data_extracted',
      assurance_level: 'extraction',
      risk_outcome: risk.outcome,
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw httpError(error?.message || 'update_failed', 500, 'update_failed');

  // Persist signals. Replace earlier signals for this case so retries do not duplicate rows.
  const { error: clearError } = await c.from('identity_verification_signals').delete().eq('case_id', caseId);
  if (clearError) throw httpError(clearError.message, 500, 'signal_persist_failed');
  const signalRows = risk.signals.map((s) => ({
    case_id: caseId,
    check_category: s.signal,
    signal_code: s.signal,
    result: s.result,
    confidence: s.confidence ?? null,
    source: s.source,
    limitations: s.limitations ?? null,
    requires_human_review: s.result === 'review_required',
  }));
  if (signalRows.length > 0) {
    const { error: signalError } = await c.from('identity_verification_signals').insert(signalRows);
    if (signalError) throw httpError(signalError.message, 500, 'signal_persist_failed');
  }
  return mapCase(data);
}

export async function recordStructuralValidation(caseId: string, userId: string): Promise<IdentityCase> {
  const c = admin();
  const { data: row, error: loadError } = await c
    .from('identity_verification_cases')
    .select('*')
    .eq('id', caseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (loadError) throw httpError(loadError.message, 500, 'case_get_failed');
  if (!row) throw httpError('Case not found.', 404, 'not_found');
  if (TERMINAL_STATUSES.has(String(row.status))) {
    throw httpError('This case already has a final decision.', 409, 'case_already_decided');
  }
  // Recompute MRZ validity on the server from the stored extracted fields.
  const mrz = evaluateMrz({ ...(row.corrected_fields || {}), ...(row.extracted_fields || {}) });
  const { data, error } = await c
    .from('identity_verification_cases')
    .update({
      mrz_type: mrz.parsed?.format ?? row.mrz_type ?? null,
      mrz_valid: mrz.available ? Boolean(mrz.valid) : null,
      status: 'structural_validated',
      assurance_level: 'structural',
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw httpError(error?.message || 'update_failed', 500, 'update_failed');
  return mapCase(data);
}

export async function requestDeletion(userId: string, caseId?: string): Promise<{ receiptReference: string; categories: string[] }> {
  const c = admin();
  const receipt = createDeletionReceipt(DELETABLE_CATEGORIES);

  // Create a pending receipt first so retries and partial failures are visible.
  const { data: receiptRow, error: receiptInsertError } = await c
    .from('identity_deletion_receipts')
    .insert({
      case_id: caseId || null,
      user_id: userId,
      requested_at: receipt.requestedAt,
      completed_at: null,
      categories_deleted: receipt.categoriesDeleted,
      residual_retention_disclosure: receipt.residualRetentionDisclosure,
      status: 'pending',
      receipt_reference: receipt.receiptReference,
    })
    .select('id')
    .single();
  if (receiptInsertError || !receiptRow) {
    throw httpError(receiptInsertError?.message || 'deletion_receipt_failed', 500, 'deletion_receipt_failed');
  }

  try {
    // Delete storage objects first. If this fails, database records remain untouched.
    const { data: evidenceRows, error: evidenceLoadError } = await c
      .from('identity_evidence_records')
      .select('*')
      .eq('user_id', userId);
    if (evidenceLoadError) throw httpError(evidenceLoadError.message, 500, 'evidence_load_failed');

    const storageFailures: string[] = [];
    for (const row of evidenceRows || []) {
      const { error: removeError } = await c.storage.from(String(row.bucket)).remove([String(row.object_path)]);
      if (removeError) storageFailures.push(`${row.id}: ${removeError.message}`);
    }
    if (storageFailures.length > 0) {
      throw httpError(`storage_deletion_failed: ${storageFailures.join('; ')}`, 500, 'storage_deletion_failed');
    }

    // Then remove evidence metadata.
    const { error: evidenceDeleteError } = await c.from('identity_evidence_records').delete().eq('user_id', userId);
    if (evidenceDeleteError) throw httpError(evidenceDeleteError.message, 500, 'evidence_metadata_delete_failed');

    // Remove derived signals and reviewer free-text notes for the contributor's cases,
    // while retaining the case shell, reviewer decision outcome and audit trail.
    const { data: caseRows, error: caseLoadError } = await c.from('identity_verification_cases').select('id').eq('user_id', userId);
    if (caseLoadError) throw httpError(caseLoadError.message, 500, 'case_get_failed');
    const caseIds = (caseRows || []).map((row: any) => String(row.id));
    if (caseIds.length > 0) {
      const { error: signalDeleteError } = await c.from('identity_verification_signals').delete().in('case_id', caseIds);
      if (signalDeleteError) throw httpError(signalDeleteError.message, 500, 'signal_delete_failed');
      const { error: noteClearError } = await c.from('identity_reviewer_decisions').update({ notes: null }).in('case_id', caseIds);
      if (noteClearError) throw httpError(noteClearError.message, 500, 'decision_note_delete_failed');
    }

    // Clear extracted and corrected identity fields and derived check results.
    const { error: caseUpdateError } = await c
      .from('identity_verification_cases')
      .update({
        extracted_fields: {},
        corrected_fields: {},
        mrz_valid: null,
        mrz_type: null,
        risk_outcome: null,
        consent_reference: null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
    if (caseUpdateError) throw httpError(caseUpdateError.message, 500, 'case_update_failed');

    const { error: receiptCompleteError } = await c
      .from('identity_deletion_receipts')
      .update({ status: 'completed', completed_at: receipt.completedAt })
      .eq('id', receiptRow.id);
    if (receiptCompleteError) throw httpError(receiptCompleteError.message, 500, 'receipt_completion_failed');
  } catch (error) {
    await c.from('identity_deletion_receipts').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('id', receiptRow.id);
    throw error;
  }

  return { receiptReference: receipt.receiptReference, categories: receipt.categoriesDeleted };
}

export async function listCasesForReview(): Promise<IdentityCase[]> {
  const c = admin();
  const { data, error } = await c
    .from('identity_verification_cases')
    .select('*')
    .neq('status', 'not_started')
    .order('created_at', { ascending: false });
  if (error) throw httpError(error.message, 500, 'list_failed');
  return (data || []).map(mapCase);
}

export async function decideCase(caseId: string, reviewerId: string, decision: 'approve' | 'reject' | 'request_info' | 'escalate', reasonCode?: string, notes?: string): Promise<void> {
  const c = admin();
  const now = new Date().toISOString();

  const { data: caseRow, error: caseLoadError } = await c
    .from('identity_verification_cases')
    .select('id, user_id, status')
    .eq('id', caseId)
    .maybeSingle();
  if (caseLoadError) throw httpError(caseLoadError.message, 500, 'case_get_failed');
  if (!caseRow) throw httpError('Case not found.', 404, 'not_found');
  if (TERMINAL_STATUSES.has(String(caseRow.status))) {
    throw httpError('This case already has a final decision.', 409, 'case_already_decided');
  }

  const { error: decisionInsertError } = await c.from('identity_reviewer_decisions').insert({
    case_id: caseId,
    reviewer_id: reviewerId,
    decision,
    reason_code: reasonCode || null,
    notes: notes || null,
  });
  if (decisionInsertError) throw httpError(decisionInsertError.message, 500, 'decision_insert_failed');

  const status = decision === 'approve' ? 'verified' : decision === 'reject' ? 'failed' : 'manual_review_required';
  const assurance = decision === 'approve' ? 'completed' : 'reviewed';
  const outcome = decision === 'approve' ? 'approved' : decision === 'reject' ? 'reviewer_decision' : decision === 'request_info' ? 'correction_required' : 'manual_review_required';
  const { data: updatedRow, error: caseUpdateError } = await c
    .from('identity_verification_cases')
    .update({
      status,
      assurance_level: assurance,
      final_decision_at: decision === 'approve' || decision === 'reject' ? now : null,
      decision_outcome: outcome,
      updated_at: now,
    })
    .eq('id', caseId)
    .select('id')
    .single();
  if (caseUpdateError || !updatedRow) {
    throw httpError(caseUpdateError?.message || 'case_update_failed', 500, 'case_update_failed');
  }

  // Notify the contributor (in-app notification). Email is best-effort via Resend.
  try {
    const title = decision === 'approve' ? 'Your OppSift identity verification is complete.' :
      decision === 'reject' ? 'Your identity verification was not approved.' :
      decision === 'request_info' ? 'Your identity submission needs an update.' :
      'Your identity submission is undergoing additional review.';
    const { error: notifyError } = await c.from('notifications').insert({
      recipient_user_id: caseRow.user_id,
      category: 'verification',
      title,
      summary: `Case ${caseId} · ${now}`,
      detail: 'Open OppSift to review the decision and next steps.',
      action_href: '/contributor/verification',
    });
    if (notifyError) console.error('Identity decision notification failed:', notifyError.message);
    // Best-effort email via Resend (do not claim delivery).
    if (isEmailConfigured()) {
      const { data: userRow } = await c.from('app_users').select('email').eq('id', caseRow.user_id).maybeSingle();
      const email = userRow?.email ? String(userRow.email) : '';
      if (email) {
        const emailOutcome = decision === 'approve' ? 'approved' : decision === 'reject' ? 'declined' : decision === 'request_info' ? 'correction' : 'review';
        const content = identityDecisionEmail({
          outcome: emailOutcome as 'approved' | 'correction' | 'review' | 'declined',
          caseReference: caseId,
          secureLink: publicAppLink('/contributor/verification'),
        });
        try {
          // The key includes the decision and timestamp so later decisions on the same case can send email.
          await sendEmail({ to: email, subject: content.subject, html: content.html, text: content.text, idempotencyKey: `identity-decision:${caseId}:${decision}:${now}` });
        } catch (emailError) {
          console.error('Identity decision email failed:', emailError instanceof Error ? emailError.message : 'unknown error');
        }
      }
    }
  } catch (notifyFailure) {
    // Notification failure must not block the recorded decision.
    console.error('Identity decision notification step failed:', notifyFailure instanceof Error ? notifyFailure.message : 'unknown error');
  }
}

async function listAdminContacts(c: ReturnType<typeof admin>): Promise<Array<{ id: string; email: string }>> {
  const { data: roleRows, error: roleError } = await c.from('user_roles').select('user_id').eq('role', 'admin');
  if (roleError) throw httpError(roleError.message, 500, 'admin_lookup_failed');
  const ids = (roleRows || []).map((r: any) => String(r.user_id));
  if (ids.length === 0) return [];
  const { data: users, error: userError } = await c.from('app_users').select('id, email').in('id', ids);
  if (userError) throw httpError(userError.message, 500, 'admin_lookup_failed');
  return (users || []).map((u: any) => ({ id: String(u.id), email: String(u.email || '') }));
}

async function alertAdmins(c: ReturnType<typeof admin>, title: string, summary: string, detail: string, caseIds: string[]): Promise<void> {
  try {
    const admins = await listAdminContacts(c);
    for (const adminUser of admins) {
      const { error } = await c.from('notifications').insert({
        recipient_user_id: adminUser.id,
        category: 'verification',
        title,
        summary,
        detail,
        action_href: '/admin/identity',
      });
      if (error) console.error('Identity admin notification failed:', error.message);
      if (adminUser.email && isEmailConfigured()) {
        try {
          const content = identityOverdueAdminEmail({ title, summary, detail, caseReferences: caseIds });
          await sendEmail({
            to: adminUser.email,
            subject: content.subject,
            html: content.html,
            text: content.text,
            idempotencyKey: `identity-admin:${title}:${caseIds.join(',')}`,
          });
        } catch (emailError) {
          console.error('Identity admin email failed:', emailError instanceof Error ? emailError.message : 'unknown error');
        }
      }
    }
  } catch (error) {
    console.error('Identity admin alert failed:', error instanceof Error ? error.message : 'unknown error');
  }
}

/** Flags submitted cases that are close to the 24-hour deadline. Runs once per case. */
export async function processApproachingDeadlines(): Promise<{ warned: number }> {
  const c = admin();
  const now = new Date();
  const nowIso = now.toISOString();
  const windowEnd = new Date(now.getTime() + SLA_WARNING_WINDOW_MS).toISOString();
  const { data, error } = await c
    .from('identity_verification_cases')
    .select('id, decision_due_at, sla_warned_at, decision_outcome')
    .in('status', SUBMITTED_STATUSES)
    .is('final_decision_at', null)
    .is('sla_warned_at', null)
    .gt('decision_due_at', nowIso)
    .lt('decision_due_at', windowEnd);
  if (error) throw httpError(error.message, 500, 'sla_warning_load_failed');

  const dueIds: string[] = [];
  for (const row of data || []) {
    // Cases waiting for the contributor to correct details are not reviewer delays.
    if (row.decision_outcome === 'correction_required') continue;
    const { error: updateError } = await c
      .from('identity_verification_cases')
      .update({ sla_warned_at: nowIso, updated_at: nowIso })
      .eq('id', row.id)
      .is('sla_warned_at', null);
    if (updateError) {
      console.error('Identity SLA warning update failed:', updateError.message);
      continue;
    }
    dueIds.push(String(row.id));
  }
  if (dueIds.length > 0) {
    await alertAdmins(
      c,
      'Identity cases due within 4 hours',
      `${dueIds.length} case(s) approach the 24-hour decision deadline`,
      'Open the identity review queue and decide these cases before the deadline.',
      dueIds,
    );
  }
  return { warned: dueIds.length };
}

/** Escalates submitted cases that passed the 24-hour deadline. Runs once per case. */
export async function processOverdueCases(): Promise<{ processed: number }> {
  const c = admin();
  const now = new Date().toISOString();
  const { data, error } = await c
    .from('identity_verification_cases')
    .select('id, user_id, decision_outcome')
    .in('status', SUBMITTED_STATUSES)
    .is('final_decision_at', null)
    .lt('decision_due_at', now);
  if (error) throw httpError(error.message, 500, 'overdue_load_failed');

  const overdueIds: string[] = [];
  for (const row of data || []) {
    if (row.decision_outcome === 'overdue' || row.decision_outcome === 'correction_required') continue;
    const { error: updateError } = await c
      .from('identity_verification_cases')
      .update({
        status: 'manual_review_required',
        assurance_level: 'reviewed',
        decision_outcome: 'overdue',
        updated_at: now,
      })
      .eq('id', row.id)
      .neq('decision_outcome', 'overdue');
    if (updateError) {
      console.error('Identity overdue update failed:', updateError.message);
      continue;
    }
    overdueIds.push(String(row.id));
    const { error: notifyError } = await c.from('notifications').insert({
      recipient_user_id: row.user_id,
      category: 'verification',
      title: 'Your identity submission is undergoing additional review.',
      summary: `Case ${row.id} · review delayed`,
      detail: 'We were unable to complete review within 24 hours. Your case is preserved and prioritised.',
      action_href: '/contributor/verification',
    });
    if (notifyError) console.error('Identity overdue notification failed:', notifyError.message);
  }
  if (overdueIds.length > 0) {
    await alertAdmins(
      c,
      'Identity cases overdue for decision',
      `${overdueIds.length} case(s) passed the 24-hour decision deadline`,
      'Escalate these overdue identity cases and record a decision as soon as possible.',
      overdueIds,
    );
  }
  return { processed: overdueIds.length };
}

/**
 * Scheduler entry point used by the Worker cron trigger.
 * Runs retention cleanup and SLA checks. Each step is isolated so one failure does not stop the others.
 */
export async function runIdentityScheduler(): Promise<{
  cleanup: { deletedRecords: number; deletedObjects: number; failedRecords: number } | { error: string };
  warnings: { warned: number } | { error: string };
  overdue: { processed: number } | { error: string };
}> {
  const toError = (error: unknown) => ({ error: error instanceof Error ? error.message : 'unknown_error' });
  let cleanup: any;
  let warnings: any;
  let overdue: any;
  try { cleanup = await cleanupExpiredEvidence(); } catch (error) { cleanup = toError(error); }
  try { warnings = await processApproachingDeadlines(); } catch (error) { warnings = toError(error); }
  try { overdue = await processOverdueCases(); } catch (error) { overdue = toError(error); }
  return { cleanup, warnings, overdue };
}

export async function uploadEvidence(
  userId: string,
  caseId: string,
  side: string,
  filename: string,
  contentType: string,
  dataBase64: string,
): Promise<any> {
  const c = admin();
  if (!isEncryptionAvailable()) throw httpError('Encryption is not configured.', 409, 'encryption_not_configured');

  const { data: caseRow, error: caseError } = await c
    .from('identity_verification_cases')
    .select('id, status')
    .eq('id', caseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (caseError) throw httpError(caseError.message, 500, 'case_get_failed');
  if (!caseRow) throw httpError('Case not found.', 404, 'not_found');
  if (TERMINAL_STATUSES.has(String(caseRow.status))) {
    throw httpError('This case already has a final decision.', 409, 'case_already_decided');
  }

  const allowedTypes = new Set(['image/png', 'image/jpeg', 'application/pdf']);
  const ct = String(contentType || '').trim().toLowerCase();
  if (!allowedTypes.has(ct)) throw httpError('Unsupported content type.', 400, 'invalid_file');
  const ext = String(filename || '').toLowerCase().split('.').pop() || '';
  const extByType: Record<string, string[]> = {
    'image/png': ['png'],
    'image/jpeg': ['jpg', 'jpeg'],
    'application/pdf': ['pdf'],
  };
  if (!extByType[ct].includes(ext)) throw httpError('File extension does not match content type.', 400, 'invalid_file');

  let buf: Buffer;
  try {
    buf = Buffer.from(dataBase64, 'base64');
  } catch {
    throw httpError('Invalid base64 data.', 400, 'invalid_file');
  }
  if (!buf.length || buf.length > 5 * 1024 * 1024) throw httpError('File size must be between 1 byte and 5 MB.', 400, 'invalid_file');

  // Verify the actual file signature.
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPdf = buf.slice(0, 4).toString('ascii') === '%PDF';
  if (ct === 'image/png' && !isPng) throw httpError('File signature does not match PNG.', 400, 'invalid_file');
  if (ct === 'image/jpeg' && !isJpeg) throw httpError('File signature does not match JPEG.', 400, 'invalid_file');
  if (ct === 'application/pdf' && !isPdf) throw httpError('File signature does not match PDF.', 400, 'invalid_file');

  const blob = encryptBuffer(buf);
  if (!blob) throw httpError('Encryption failed.', 500, 'encryption_failed');
  const envelope = Buffer.from(JSON.stringify({ version: 1, ...blob }), 'utf8');
  const objectPath = `${userId}/${caseId}/${randomUUID()}`;
  const bucket = 'identity-evidence';
  const normalizedSide = ['front', 'back', 'passport', 'selfie', 'other'].includes(side) ? side : 'other';

  const { error: uploadError } = await c.storage.from(bucket).upload(objectPath, envelope, {
    contentType: 'application/json',
    upsert: false,
  });
  if (uploadError) throw httpError(`Storage upload failed: ${uploadError.message}`, 500, 'storage_upload_failed');

  const { data: record, error: insertError } = await c
    .from('identity_evidence_records')
    .insert({
      case_id: caseId,
      user_id: userId,
      bucket,
      object_path: objectPath,
      content_type: 'application/json',
      size_bytes: envelope.length,
      side: normalizedSide,
      encryption_status: 'aes256gcm',
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    })
    .select('*')
    .single();
  if (insertError || !record) {
    await c.storage.from(bucket).remove([objectPath]);
    throw httpError(insertError?.message || 'metadata_insert_failed', 500, 'metadata_insert_failed');
  }

  // Replace earlier evidence for the same side of this case so retries do not duplicate images.
  try {
    const { data: staleRows } = await c
      .from('identity_evidence_records')
      .select('id, bucket, object_path')
      .eq('case_id', caseId)
      .eq('side', normalizedSide)
      .neq('id', record.id)
      .eq('deletion_status', 'active');
    for (const stale of staleRows || []) {
      const { error: removeError } = await c.storage.from(String(stale.bucket)).remove([String(stale.object_path)]);
      if (removeError) {
        console.error('Identity evidence replacement cleanup failed:', removeError.message);
        continue;
      }
      const { error: deleteError } = await c.from('identity_evidence_records').delete().eq('id', stale.id);
      if (deleteError) console.error('Identity evidence replacement metadata delete failed:', deleteError.message);
    }
  } catch (cleanupError) {
    console.error('Identity evidence replacement cleanup failed:', cleanupError instanceof Error ? cleanupError.message : 'unknown error');
  }
  return record;
}

export function encryptionAvailable(): boolean {
  return isEncryptionAvailable();
}

export function getCountryRegistry() {
  return { countries: COUNTRIES, profiles: DOCUMENT_PROFILES, supportLevels: SUPPORT_LEVEL_LABEL };
}

export async function getCaseById(caseId: string): Promise<IdentityCase | null> {
  const c = admin();
  const { data, error } = await c.from('identity_verification_cases').select('*').eq('id', caseId).maybeSingle();
  if (error) throw httpError(error.message, 500, 'case_get_failed');
  return data ? mapCase(data) : null;
}

export async function getSignalsForCase(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c.from('identity_verification_signals').select('*').eq('case_id', caseId).order('created_at', { ascending: true });
  if (error) throw httpError(error.message, 500, 'signals_get_failed');
  return data || [];
}

export async function listAdminEvidenceForCase(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c
    .from('identity_evidence_records')
    .select('id, case_id, side, content_type, size_bytes, encryption_status, expires_at, deletion_status, created_at')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false });
  if (error) throw httpError(error.message, 500, 'evidence_list_failed');
  return data || [];
}

export async function listReviewerDecisions(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c
    .from('identity_reviewer_decisions')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: true });
  if (error) throw httpError(error.message, 500, 'decisions_get_failed');
  return data || [];
}

export async function cleanupExpiredEvidence(): Promise<{ deletedRecords: number; deletedObjects: number; failedRecords: number }> {
  const c = admin();
  const now = new Date().toISOString();
  const { data: ev, error: loadError } = await c
    .from('identity_evidence_records')
    .select('*')
    .eq('deletion_status', 'active')
    .lt('expires_at', now);
  if (loadError) throw httpError(loadError.message, 500, 'cleanup_load_failed');

  const deletableIds: string[] = [];
  let deletedObjects = 0;
  let failedRecords = 0;
  for (const row of ev || []) {
    const { error: removeError } = await c.storage.from(String(row.bucket)).remove([String(row.object_path)]);
    if (removeError) {
      failedRecords += 1;
      continue;
    }
    deletedObjects += 1;
    deletableIds.push(String(row.id));
  }

  let deletedRecords = 0;
  if (deletableIds.length > 0) {
    const { data: deleted, error: deleteError } = await c
      .from('identity_evidence_records')
      .delete()
      .in('id', deletableIds)
      .select('id');
    if (deleteError) throw httpError(deleteError.message, 500, 'cleanup_delete_failed');
    deletedRecords = (deleted || []).length;
  }

  return { deletedRecords, deletedObjects, failedRecords };
}

export async function listDeletionReceipts(userId?: string): Promise<any[]> {
  const c = admin();
  let q = c.from('identity_deletion_receipts').select('*').order('requested_at', { ascending: false });
  if (userId) q = q.eq('user_id', userId);
  const { data, error } = await q;
  if (error) throw httpError(error.message, 500, 'receipts_get_failed');
  return data || [];
}
