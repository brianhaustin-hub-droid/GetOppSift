import { createHash, randomUUID } from 'node:crypto';
import { getSupabaseAdminClient } from '../config/supabase';

export const STORAGE_BUCKETS = {
  datasets: 'company-datasets',
  deliverables: 'task-deliverables',
  portfolio: 'contributor-portfolio',
  identityEvidence: 'identity-evidence',
} as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

const ALLOWED_MIME = new Set([
  'application/pdf',
  'text/csv',
  'application/json',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'image/png',
  'image/jpeg',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB, matches bucket limit

export function isStorageConfigured(): boolean {
  return Boolean(getSupabaseAdminClient());
}

export function validateFile(input: { filename: string; contentType: string; sizeBytes: number }): { ok: true } | { ok: false; message: string } {
  const filename = String(input.filename || '').trim();
  if (!filename || filename.length > 255) return { ok: false, message: 'Filename is required and must be 255 characters or fewer.' };
  if (/[\\/\\\\]/.test(filename) || filename.includes('..')) return { ok: false, message: 'Filename must not contain path separators or traversal sequences.' };
  const ct = String(input.contentType || '').trim().toLowerCase();
  if (!ALLOWED_MIME.has(ct)) return { ok: false, message: `Content type "${ct}" is not allowed.` };
  const ext = filename.toLowerCase().split('.').pop() || '';
  const allowedExt = new Set(['pdf', 'csv', 'json', 'txt', 'xlsx', 'xls', 'png', 'jpg', 'jpeg']);
  if (!allowedExt.has(ext)) return { ok: false, message: `File extension ".${ext}" is not allowed.` };
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes < 0) return { ok: false, message: 'Invalid file size.' };
  if (input.sizeBytes > MAX_FILE_BYTES) return { ok: false, message: `File exceeds maximum size of ${MAX_FILE_BYTES} bytes.` };
  return { ok: true };
}

export interface UploadFileInput {
  bucket: StorageBucket;
  filename: string;
  contentType: string;
  dataBase64: string;
  ownerUid: string;
  organizationId?: string | null;
  projectId?: string | null;
  datasetId?: string | null;
  taskId?: string | null;
  submissionId?: string | null;
  isPortfolio?: boolean;
  visibility?: 'private' | 'public';
}

export interface FileRecord {
  id: string;
  bucket: string;
  objectPath: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  ownerUid: string | null;
  organizationId: string | null;
  projectId: string | null;
  datasetId: string | null;
  taskId: string | null;
  submissionId: string | null;
  isPortfolio: boolean;
  visibility: 'private' | 'public';
  version: number;
  replacedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

function safeObjectPath(orgScope: string, recordScope: string): string {
  return `${orgScope}/${recordScope}/${randomUUID()}`;
}

export async function uploadFile(input: UploadFileInput): Promise<FileRecord> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });

  const buf = Buffer.from(input.dataBase64, 'base64');
  const sizeBytes = buf.byteLength;
  const v = validateFile({ filename: input.filename, contentType: input.contentType, sizeBytes });
  if (!v.ok) throw Object.assign(new Error(v.message), { status: 400, code: 'invalid_file' });

  const orgScope = input.organizationId || input.ownerUid;
  const recordScope = input.datasetId || input.taskId || input.submissionId || 'general';
  const objectPath = safeObjectPath(orgScope, recordScope);

  const { error: upErr } = await admin.storage.from(input.bucket).upload(objectPath, buf, {
    contentType: input.contentType,
    upsert: false,
  });
  if (upErr) throw Object.assign(new Error(`Storage upload failed: ${upErr.message}`), { status: 500, code: 'storage_upload_failed' });

  const visibility = input.visibility === 'public' ? 'public' : 'private';
  const { data, error } = await admin
    .from('file_records')
    .insert({
      bucket: input.bucket,
      object_path: objectPath,
      original_filename: input.filename,
      content_type: input.contentType,
      size_bytes: sizeBytes,
      owner_uid: input.ownerUid,
      organization_id: input.organizationId || null,
      project_id: input.projectId || null,
      dataset_id: input.datasetId || null,
      task_id: input.taskId || null,
      submission_id: input.submissionId || null,
      is_portfolio: Boolean(input.isPortfolio),
      visibility,
    })
    .select('*')
    .single();
  if (error || !data) {
    await admin.storage.from(input.bucket).remove([objectPath]);
    throw Object.assign(new Error(`Metadata insert failed: ${error?.message || 'unknown'}`), { status: 500, code: 'metadata_insert_failed' });
  }

  return mapFileRecord(data);
}

export async function listFilesForDataset(datasetId: string, orgId: string): Promise<FileRecord[]> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const { data, error } = await admin
    .from('file_records')
    .select('*')
    .eq('dataset_id', datasetId)
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'storage_list_failed' });
  return (data || []).map(mapFileRecord);
}

export async function listFilesForTask(taskId: string, ownerUid?: string): Promise<FileRecord[]> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  let q = admin.from('file_records').select('*').eq('task_id', taskId).order('created_at', { ascending: false });
  if (ownerUid) q = q.eq('owner_uid', ownerUid);
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'storage_list_failed' });
  return (data || []).map(mapFileRecord);
}

export async function listFilesForSubmission(submissionId: string): Promise<FileRecord[]> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const { data, error } = await admin
    .from('file_records')
    .select('*')
    .eq('submission_id', submissionId)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'storage_list_failed' });
  return (data || []).map(mapFileRecord);
}

export async function listPortfolioFiles(ownerUid: string): Promise<FileRecord[]> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const { data, error } = await admin
    .from('file_records')
    .select('*')
    .eq('owner_uid', ownerUid)
    .eq('is_portfolio', true)
    .order('created_at', { ascending: false });
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'storage_list_failed' });
  return (data || []).map(mapFileRecord);
}

export async function getFileRecord(fileId: string): Promise<FileRecord | null> {
  const admin = getSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.from('file_records').select('*').eq('id', fileId).maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { status: 500, code: 'storage_get_failed' });
  return data ? mapFileRecord(data) : null;
}

export async function createSignedDownloadUrl(file: FileRecord, expiresInSeconds = 300): Promise<string> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const { data, error } = await admin.storage.from(file.bucket).createSignedUrl(file.objectPath, expiresInSeconds);
  if (error || !data?.signedUrl) throw Object.assign(new Error(`Signed URL failed: ${error?.message || 'unknown'}`), { status: 500, code: 'signed_url_failed' });
  return data.signedUrl;
}

export async function deleteFile(fileId: string, actorUid: string, orgId: string | null, opts?: { force?: boolean }): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const file = await getFileRecord(fileId);
  if (!file) throw Object.assign(new Error('File not found.'), { status: 404, code: 'not_found' });
  // Preserve files referenced by historical submissions.
  if (file.submissionId && !opts?.force) {
    throw Object.assign(new Error('Files referenced by a submitted task cannot be deleted.'), { status: 409, code: 'referenced_by_submission' });
  }
  if (file.ownerUid !== actorUid && file.organizationId !== orgId) {
    throw Object.assign(new Error('Not authorized to delete this file.'), { status: 403, code: 'forbidden' });
  }
  const { error: rmErr } = await admin.storage.from(file.bucket).remove([file.objectPath]);
  if (rmErr) throw Object.assign(new Error(`Storage delete failed: ${rmErr.message}`), { status: 500, code: 'storage_delete_failed' });
  const { error } = await admin.from('file_records').delete().eq('id', fileId);
  if (error) throw Object.assign(new Error(`Metadata delete failed: ${error.message}`), { status: 500, code: 'metadata_delete_failed' });
}

export async function replaceFile(oldFileId: string, input: UploadFileInput): Promise<FileRecord> {
  const admin = getSupabaseAdminClient();
  if (!admin) throw Object.assign(new Error('Storage is not configured.'), { status: 503, code: 'storage_not_configured' });
  const oldFile = await getFileRecord(oldFileId);
  if (!oldFile) throw Object.assign(new Error('Original file not found.'), { status: 404, code: 'not_found' });
  const newFile = await uploadFile(input);
  // Mark old file as replaced (keep object + record for history).
  await admin.from('file_records').update({ replaced_by: newFile.id, updated_at: new Date().toISOString() }).eq('id', oldFileId);
  return newFile;
}

function mapFileRecord(row: Record<string, unknown>): FileRecord {
  return {
    id: String(row.id),
    bucket: String(row.bucket),
    objectPath: String(row.object_path),
    originalFilename: String(row.original_filename),
    contentType: String(row.content_type),
    sizeBytes: Number(row.size_bytes),
    ownerUid: row.owner_uid ? String(row.owner_uid) : null,
    organizationId: row.organization_id ? String(row.organization_id) : null,
    projectId: row.project_id ? String(row.project_id) : null,
    datasetId: row.dataset_id ? String(row.dataset_id) : null,
    taskId: row.task_id ? String(row.task_id) : null,
    submissionId: row.submission_id ? String(row.submission_id) : null,
    isPortfolio: Boolean(row.is_portfolio),
    visibility: row.visibility === 'public' ? 'public' : 'private',
    version: Number(row.version || 1),
    replacedBy: row.replaced_by ? String(row.replaced_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
