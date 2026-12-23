import { getSupabaseAdminClient } from '../config/supabase';
import { sendEmail } from './email';
import { identityDecisionEmail } from './email/templates';
import { isEmailConfigured } from '../config/email';
import { getPublicAppUrl } from '../env';
import { assessRisk } from './identity/riskEngine';
import { createDeletionReceipt, DELETABLE_CATEGORIES } from './identity/deletion';
import { isEncryptionAvailable, encryptBuffer } from './identity/encryption';
import { randomUUID } from 'node:crypto';
import { getProfilesForCountry, supportLevelFor, COUNTRIES, DOCUMENT_PROFILES, SUPPORT_LEVEL_LABEL } from './identity/countries';

function admin() {
  const c = getSupabaseAdminClient();
  if (!c) throw Object.assign(new Error('Supabase not configured.'), { status: 503, code: 'storage_not_configured' });
  return c;
}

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

export async function createCase(
  userId: string,
  accountType: 'contributor' | 'company',
  countryCode: string,
  documentType: string,
  consentReference?: string,
): Promise<IdentityCase & { resumed?: boolean }> {
  const c = admin();
  const profiles = getProfilesForCountry(countryCode, documentType);
  const profileId = profiles.length ? profiles[0].profileId : null;
  const existing = await getCase(userId);
  const terminal = existing?.status === 'verified' || existing?.status === 'failed';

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
      if (error || !data) throw Object.assign(new Error(error?.message || 'case_update_failed'), { status: 500, code: 'case_update_failed' });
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
  if (error || !data) throw Object.assign(new Error(error?.message || 'case_create_failed'), { status: 500, code: 'case_create_failed' });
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
  if (!caseRow) throw Object.assign(new Error('Case not found.'), { status: 404, code: 'not_found' });
  const { data, error } = await c
    .from('identity_evidence_records')
    .select('id, case_id, content_type, size_bytes, side, encryption_status, expires_at, deletion_status, created_at')
    .eq('case_id', caseId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'evidence_list_failed' });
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
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'case_get_failed' });
  return data ? mapCase(data) : null;
}

export async function submitExtracted(caseId: string, userId: string, extracted: Record<string, unknown>, corrected: Record<string, unknown>, mrzValid?: boolean, nameConsistent?: boolean, imageQualitySufficient?: boolean): Promise<IdentityCase> {
  const c = admin();
  // Load case
  const { data: row } = await c.from('identity_verification_cases').select('*').eq('id', caseId).eq('user_id', userId).maybeSingle();
  if (!row) throw Object.assign(new Error('Case not found.'), { status: 404, code: 'not_found' });
  const profileSupported = supportLevelFor(String(row.country_code), String(row.document_type)) >= 1;
  const mrzAvailable = Boolean(extracted.mrzType || extracted.mrz);
  const risk = assessRisk({
    mrzAvailable,
    mrzValid,
    documentProfileSupported: profileSupported,
    dateConsistent: true,
    nameConsistent,
    imageQualitySufficient,
  });
  const { data, error } = await c
    .from('identity_verification_cases')
    .update({
      extracted_fields: extracted,
      corrected_fields: corrected,
      mrz_valid: mrzValid ?? null,
      status: 'data_extracted',
      assurance_level: 'extraction',
      risk_outcome: risk.outcome,
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)
    .select('*')
    .single();
  if (error || !data) throw Object.assign(new Error(error?.message || 'update_failed'), { status: 500, code: 'update_failed' });
  // Persist signals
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
  await c.from('identity_verification_signals').insert(signalRows);
  return mapCase(data);
}

export async function recordStructuralValidation(caseId: string, userId: string, mrzValid: boolean): Promise<IdentityCase> {
  const c = admin();
  const { data, error } = await c
    .from('identity_verification_cases')
    .update({
      mrz_valid: mrzValid,
      status: 'structural_validated',
      assurance_level: 'structural',
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw Object.assign(new Error(error?.message || 'update_failed'), { status: 500, code: 'update_failed' });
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
    throw Object.assign(new Error(receiptInsertError?.message || 'deletion_receipt_failed'), { status: 500, code: 'deletion_receipt_failed' });
  }

  try {
    // Delete storage objects first. If this fails, database records remain untouched.
    const { data: evidenceRows, error: evidenceLoadError } = await c
      .from('identity_evidence_records')
      .select('*')
      .eq('user_id', userId);
    if (evidenceLoadError) throw Object.assign(new Error(evidenceLoadError.message), { status: 500, code: 'evidence_load_failed' });

    const storageFailures: string[] = [];
    for (const row of evidenceRows || []) {
      const { error: removeError } = await c.storage.from(String(row.bucket)).remove([String(row.object_path)]);
      if (removeError) storageFailures.push(`${row.id}: ${removeError.message}`);
    }
    if (storageFailures.length > 0) {
      throw Object.assign(new Error(`storage_deletion_failed: ${storageFailures.join('; ')}`), { status: 500, code: 'storage_deletion_failed' });
    }

    // Then remove evidence metadata.
    const { error: evidenceDeleteError } = await c.from('identity_evidence_records').delete().eq('user_id', userId);
    if (evidenceDeleteError) throw Object.assign(new Error(evidenceDeleteError.message), { status: 500, code: 'evidence_metadata_delete_failed' });

    // Remove derived signals for the contributor's cases, while retaining the case shell and audit trail.
    const { data: caseRows } = await c.from('identity_verification_cases').select('id').eq('user_id', userId);
    const caseIds = (caseRows || []).map((row: any) => String(row.id));
    if (caseIds.length > 0) {
      const { error: signalDeleteError } = await c.from('identity_verification_signals').delete().in('case_id', caseIds);
      if (signalDeleteError) throw Object.assign(new Error(signalDeleteError.message), { status: 500, code: 'signal_delete_failed' });
    }

    // Clear extracted and corrected identity fields.
    const { error: caseUpdateError } = await c
      .from('identity_verification_cases')
      .update({
        extracted_fields: {},
        corrected_fields: {},
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
    if (caseUpdateError) throw Object.assign(new Error(caseUpdateError.message), { status: 500, code: 'case_update_failed' });

    const { error: receiptCompleteError } = await c
      .from('identity_deletion_receipts')
      .update({ status: 'completed', completed_at: receipt.completedAt })
      .eq('id', receiptRow.id);
    if (receiptCompleteError) throw Object.assign(new Error(receiptCompleteError.message), { status: 500, code: 'receipt_completion_failed' });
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
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'list_failed' });
  return (data || []).map(mapCase);
}

export async function decideCase(caseId: string, reviewerId: string, decision: 'approve' | 'reject' | 'request_info' | 'escalate', reasonCode?: string, notes?: string): Promise<void> {
  const c = admin();
  const now = new Date().toISOString();
  await c.from('identity_reviewer_decisions').insert({
    case_id: caseId,
    reviewer_id: reviewerId,
    decision,
    reason_code: reasonCode || null,
    notes: notes || null,
  });
  const status = decision === 'approve' ? 'verified' : decision === 'reject' ? 'failed' : decision === 'request_info' ? 'manual_review_required' : 'manual_review_required';
  const assurance = decision === 'approve' ? 'completed' : 'reviewed';
  const outcome = decision === 'approve' ? 'approved' : decision === 'reject' ? 'reviewer_decision' : decision === 'request_info' ? 'correction_required' : 'manual_review_required';
  await c.from('identity_verification_cases').update({
    status,
    assurance_level: assurance,
    final_decision_at: now,
    decision_outcome: outcome,
    updated_at: now,
  }).eq('id', caseId);

  // Notify the contributor (in-app notification). Email is best-effort via Resend.
  try {
    const { data: caseRow } = await c.from('identity_verification_cases').select('user_id').eq('id', caseId).maybeSingle();
    if (caseRow?.user_id) {
      const title = decision === 'approve' ? 'Your OppSift identity verification is complete.' :
        decision === 'reject' ? 'Your identity verification was not approved.' :
        decision === 'request_info' ? 'Your identity submission needs an update.' :
        'Your identity submission is undergoing additional review.';
      await c.from('notifications').insert({
        recipient_user_id: caseRow.user_id,
        category: 'verification',
        title,
        summary: `Case ${caseId} · ${new Date(now).toISOString()}`,
        detail: 'Open OppSift to review the decision and next steps.',
        action_href: '/contributor/verification',
      });
      // Best-effort email via Resend (do not claim delivery).
      if (isEmailConfigured()) {
        const { data: userRow } = await c.from('app_users').select('email').eq('id', caseRow.user_id).maybeSingle();
        const email = userRow?.email ? String(userRow.email) : '';
        if (email) {
          const outcome = decision === 'approve' ? 'approved' : decision === 'reject' ? 'declined' : decision === 'request_info' ? 'correction' : 'review';
          const content = identityDecisionEmail({
            outcome: outcome as 'approved' | 'correction' | 'review' | 'declined',
            caseReference: caseId,
            secureLink: `${getPublicAppUrl()}/contributor/verification`,
          });
          try {
            await sendEmail({ to: email, subject: content.subject, html: content.html, text: content.text, idempotencyKey: `identity-decision:${caseId}` });
          } catch {
            // Email failure must not block the decision.
          }
        }
      }
    }
  } catch {
    // Notification failure must not block the decision.
  }
}

export async function processOverdueCases(): Promise<{ processed: number }> {
  const c = admin();
  const now = new Date().toISOString();
  const { data } = await c
    .from('identity_verification_cases')
    .select('id, user_id')
    .is('final_decision_at', null)
    .lt('decision_due_at', now);
  let processed = 0;
  for (const row of data || []) {
    await c.from('identity_verification_cases').update({
      status: 'manual_review_required',
      assurance_level: 'reviewed',
      decision_outcome: 'overdue',
      updated_at: now,
    }).eq('id', row.id);
    try {
      await c.from('notifications').insert({
        recipient_user_id: row.user_id,
        category: 'verification',
        title: 'Your identity submission is undergoing additional review.',
        summary: `Case ${row.id} · review delayed`,
        detail: 'We were unable to complete review within 24 hours. Your case is preserved and prioritised.',
        action_href: '/contributor/verification',
      });
    } catch {
      // ignore
    }
    processed += 1;
  }
  return { processed };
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
  if (!isEncryptionAvailable()) throw Object.assign(new Error('Encryption is not configured.'), { status: 409, code: 'encryption_not_configured' });

  const { data: caseRow } = await c
    .from('identity_verification_cases')
    .select('id')
    .eq('id', caseId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!caseRow) throw Object.assign(new Error('Case not found.'), { status: 404, code: 'not_found' });

  const allowedTypes = new Set(['image/png', 'image/jpeg', 'application/pdf']);
  const ct = String(contentType || '').trim().toLowerCase();
  if (!allowedTypes.has(ct)) throw Object.assign(new Error('Unsupported content type.'), { status: 400, code: 'invalid_file' });
  const ext = String(filename || '').toLowerCase().split('.').pop() || '';
  const extByType: Record<string, string[]> = {
    'image/png': ['png'],
    'image/jpeg': ['jpg', 'jpeg'],
    'application/pdf': ['pdf'],
  };
  if (!extByType[ct].includes(ext)) throw Object.assign(new Error('File extension does not match content type.'), { status: 400, code: 'invalid_file' });

  let buf: Buffer;
  try {
    buf = Buffer.from(dataBase64, 'base64');
  } catch {
    throw Object.assign(new Error('Invalid base64 data.'), { status: 400, code: 'invalid_file' });
  }
  if (!buf.length || buf.length > 5 * 1024 * 1024) throw Object.assign(new Error('File size must be between 1 byte and 5 MB.'), { status: 400, code: 'invalid_file' });

  // Verify the actual file signature.
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPdf = buf.slice(0, 4).toString('ascii') === '%PDF';
  if (ct === 'image/png' && !isPng) throw Object.assign(new Error('File signature does not match PNG.'), { status: 400, code: 'invalid_file' });
  if (ct === 'image/jpeg' && !isJpeg) throw Object.assign(new Error('File signature does not match JPEG.'), { status: 400, code: 'invalid_file' });
  if (ct === 'application/pdf' && !isPdf) throw Object.assign(new Error('File signature does not match PDF.'), { status: 400, code: 'invalid_file' });

  const blob = encryptBuffer(buf);
  if (!blob) throw Object.assign(new Error('Encryption failed.'), { status: 500, code: 'encryption_failed' });
  const envelope = Buffer.from(JSON.stringify({ version: 1, ...blob }), 'utf8');
  const objectPath = `${userId}/${caseId}/${randomUUID()}`;
  const bucket = 'identity-evidence';

  const { error: uploadError } = await c.storage.from(bucket).upload(objectPath, envelope, {
    contentType: 'application/json',
    upsert: false,
  });
  if (uploadError) throw Object.assign(new Error(`Storage upload failed: ${uploadError.message}`), { status: 500, code: 'storage_upload_failed' });

  const { data: record, error: insertError } = await c
    .from('identity_evidence_records')
    .insert({
      case_id: caseId,
      user_id: userId,
      bucket,
      object_path: objectPath,
      content_type: 'application/json',
      size_bytes: envelope.length,
      side: ['front', 'back', 'passport', 'selfie', 'other'].includes(side) ? side : 'other',
      encryption_status: 'aes256gcm',
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    })
    .select('*')
    .single();
  if (insertError || !record) {
    await c.storage.from(bucket).remove([objectPath]);
    throw Object.assign(new Error(insertError?.message || 'metadata_insert_failed'), { status: 500, code: 'metadata_insert_failed' });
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
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'case_get_failed' });
  return data ? mapCase(data) : null;
}

export async function getSignalsForCase(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c.from('identity_verification_signals').select('*').eq('case_id', caseId).order('created_at', { ascending: true });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'signals_get_failed' });
  return data || [];
}

export async function listAdminEvidenceForCase(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c
    .from('identity_evidence_records')
    .select('id, case_id, side, content_type, size_bytes, encryption_status, expires_at, deletion_status, created_at')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'evidence_list_failed' });
  return data || [];
}

export async function listReviewerDecisions(caseId: string): Promise<any[]> {
  const c = admin();
  const { data, error } = await c
    .from('identity_reviewer_decisions')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: true });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'decisions_get_failed' });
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
  if (loadError) throw Object.assign(new Error(loadError.message), { status: 500, code: 'cleanup_load_failed' });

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
    if (deleteError) throw Object.assign(new Error(deleteError.message), { status: 500, code: 'cleanup_delete_failed' });
    deletedRecords = (deleted || []).length;
  }

  return { deletedRecords, deletedObjects, failedRecords };
}

export async function listDeletionReceipts(userId?: string): Promise<any[]> {
  const c = admin();
  let q = c.from('identity_deletion_receipts').select('*').order('requested_at', { ascending: false });
  if (userId) q = q.eq('user_id', userId);
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'receipts_get_failed' });
  return data || [];
}
