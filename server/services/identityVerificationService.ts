import { getSupabaseAdminClient } from '../config/supabase';
import { assessRisk } from './identity/riskEngine';
import { createDeletionReceipt, DELETABLE_CATEGORIES } from './identity/deletion';
import { isEncryptionAvailable } from './identity/encryption';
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
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function createCase(userId: string, accountType: 'contributor' | 'company', countryCode: string, documentType: string): Promise<IdentityCase> {
  const c = admin();
  const profiles = getProfilesForCountry(countryCode, documentType);
  const profileId = profiles.length ? profiles[0].profileId : null;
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
    })
    .select('*')
    .single();
  if (error || !data) throw Object.assign(new Error(error?.message || 'case_create_failed'), { status: 500, code: 'case_create_failed' });
  return mapCase(data);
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
  // Delete evidence records + storage objects
  const { data: ev } = await c.from('identity_evidence_records').select('*').eq('user_id', userId);
  for (const e of ev || []) {
    try {
      await c.storage.from(String(e.bucket)).remove([String(e.object_path)]);
    } catch { /* continue */ }
  }
  await c.from('identity_evidence_records').delete().eq('user_id', userId);
  // Clear extracted/corrected fields on cases
  await c.from('identity_verification_cases').update({
    extracted_fields: {},
    corrected_fields: {},
    updated_at: new Date().toISOString(),
  }).eq('user_id', userId);
  // Insert receipt
  await c.from('identity_deletion_receipts').insert({
    case_id: caseId || null,
    user_id: userId,
    requested_at: receipt.requestedAt,
    completed_at: receipt.completedAt,
    categories_deleted: receipt.categoriesDeleted,
    residual_retention_disclosure: receipt.residualRetentionDisclosure,
    status: 'completed',
    receipt_reference: receipt.receiptReference,
  });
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
  await c.from('identity_verification_cases').update({
    status,
    assurance_level: assurance,
    final_decision_at: now,
    updated_at: now,
  }).eq('id', caseId);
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

export async function cleanupExpiredEvidence(): Promise<{ deletedRecords: number; deletedObjects: number }> {
  const c = admin();
  const now = new Date().toISOString();
  const { data: ev } = await c.from('identity_evidence_records').select('*').lt('expires_at', now);
  let deletedObjects = 0;
  for (const e of ev || []) {
    try {
      await c.storage.from(String(e.bucket)).remove([String(e.object_path)]);
      deletedObjects += 1;
    } catch { /* continue */ }
  }
  const { data: deleted } = await c.from('identity_evidence_records').delete().lt('expires_at', now).select('id');
  return { deletedRecords: (deleted || []).length, deletedObjects };
}

export async function listDeletionReceipts(userId?: string): Promise<any[]> {
  const c = admin();
  let q = c.from('identity_deletion_receipts').select('*').order('requested_at', { ascending: false });
  if (userId) q = q.eq('user_id', userId);
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'receipts_get_failed' });
  return data || [];
}
