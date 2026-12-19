import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminClient } from './supabasePlatformRepository';

type Row = Record<string, any>;

function iso(value: unknown): string {
  return value ? new Date(String(value)).toISOString() : new Date().toISOString();
}

function str(value: unknown, fallback = ''): string {
  return value === null || value === undefined ? fallback : String(value);
}

export interface ContactSubmission {
  id: string;
  referenceId: string;
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
  status: 'new' | 'reviewed' | 'closed';
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function mapContactSubmission(row: Row): ContactSubmission {
  return {
    id: String(row.id),
    referenceId: str(row.reference_id),
    fullName: str(row.full_name),
    email: str(row.email),
    organizationName: str(row.organization_name),
    topic: str(row.topic, 'general'),
    country: str(row.country),
    message: str(row.message),
    status: (str(row.status, 'new') as ContactSubmission['status']),
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at ? iso(row.reviewed_at) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function newReferenceId(): string {
  return `OPP-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

export async function createContactSubmission(input: {
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
}): Promise<{ referenceId: string; receivedAt: string }> {
  const admin = adminClient();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const referenceId = newReferenceId();
    const { data, error } = await admin
      .from('contact_submissions')
      .insert({
        reference_id: referenceId,
        full_name: input.fullName,
        email: input.email,
        organization_name: input.organizationName,
        topic: input.topic,
        country: input.country,
        message: input.message,
        status: 'new',
      })
      .select('reference_id, created_at')
      .single<Row>();
    if (!error) {
      return { referenceId: str(data.reference_id, referenceId), receivedAt: iso(data.created_at) };
    }
    lastError = error;
    // Retry only on unique violation (reference_id collision).
    const code = (error as { code?: string })?.code;
    if (code !== '23505') break;
  }
  throw lastError;
}

export async function listContactSubmissions(filters?: { status?: string; limit?: number }): Promise<ContactSubmission[]> {
  let query = adminClient().from('contact_submissions').select('*').order('created_at', { ascending: false });
  if (filters?.status && ['new', 'reviewed', 'closed'].includes(filters.status)) {
    query = query.eq('status', filters.status);
  }
  if (filters?.limit) query = query.limit(Math.min(Math.max(1, filters.limit), 500));
  else query = query.limit(200);
  const { data, error } = await query;
  if (error) throw error;
  return ((data || []) as Row[]).map(mapContactSubmission);
}

export class ContactConflictError extends Error {
  status = 409;
  code = 'conflict';
}

export class ContactTransitionError extends Error {
  status = 409;
  code = 'invalid_transition';
}

function assertExpectedVersion(existing: Row, expectedUpdatedAt?: string) {
  if (expectedUpdatedAt && iso(existing.updated_at) !== expectedUpdatedAt) {
    throw new ContactConflictError('Contact submission changed since it was loaded. Refresh and retry.');
  }
}

export async function reviewContactSubmission(
  id: string,
  newStatus: 'reviewed' | 'closed' | 'new',
  actor: { id: string; email: string; role: string },
  expectedUpdatedAt?: string,
  requestId?: string,
  summary?: string,
  metadata?: Record<string, unknown>,
): Promise<{ submission: ContactSubmission; previousStatus: string }> {
  const admin = adminClient();
  const { data, error } = await admin.rpc('review_contact_submission', {
    p_id: id,
    p_new_status: newStatus,
    p_expected_updated_at: expectedUpdatedAt || null,
    p_actor_id: actor.id,
    p_actor_email: actor.email,
    p_actor_role: actor.role,
    p_request_id: requestId || '',
    p_summary: summary || null,
    p_metadata: metadata || {},
  });
  if (error) {
    const msg = String((error as { message?: string })?.message || '');
    if (msg.includes('not_found')) {
      throw Object.assign(new Error('Contact submission not found.'), { status: 404, code: 'not_found' });
    }
    if (msg.includes('conflict')) {
      throw new ContactConflictError('Contact submission changed since it was loaded. Refresh and retry.');
    }
    if (msg.includes('invalid_transition')) {
      throw new ContactTransitionError(msg.replace(/^.*invalid_transition:\s*/i, '').trim() || 'Invalid status transition.');
    }
    if (msg.includes('invalid_status')) {
      throw Object.assign(new Error('Invalid status.'), { status: 400, code: 'validation_error' });
    }
    throw error;
  }
  const result = data as { previousStatus: string; submission: Record<string, unknown> };
  const row = result.submission;
  const submission: ContactSubmission = {
    id: String(row.id),
    referenceId: str(row.referenceId ?? row.reference_id),
    fullName: str(row.fullName ?? row.full_name),
    email: str(row.email),
    organizationName: str(row.organizationName ?? row.organization_name),
    topic: str(row.topic, 'general'),
    country: str(row.country),
    message: str(row.message),
    status: (str(row.status, 'new') as ContactSubmission['status']),
    reviewedBy: (row.reviewedBy ?? row.reviewed_by) ? String(row.reviewedBy ?? row.reviewed_by) : null,
    reviewedAt: (row.reviewedAt ?? row.reviewed_at) ? iso(row.reviewedAt ?? row.reviewed_at) : null,
    createdAt: iso(row.createdAt ?? row.created_at),
    updatedAt: iso(row.updatedAt ?? row.updated_at),
  };
  return { submission, previousStatus: result.previousStatus };
}

// Backward-compatible wrappers (kept for callers that predate the atomic RPC).
export async function updateContactSubmission(
  id: string,
  patch: { status?: 'reviewed' | 'closed'; reviewedBy?: string | null },
  expectedUpdatedAt?: string,
): Promise<{ submission: ContactSubmission; previousStatus: string }> {
  if (!patch.status) {
    throw Object.assign(new Error('Status is required.'), { status: 400, code: 'validation_error' });
  }
  return reviewContactSubmission(id, patch.status, { id: patch.reviewedBy || '', email: '', role: 'admin' }, expectedUpdatedAt);
}

export async function reopenContactSubmission(
  id: string,
  reopenedBy: string | null,
  expectedUpdatedAt?: string,
): Promise<{ submission: ContactSubmission; previousStatus: string }> {
  return reviewContactSubmission(id, 'new', { id: reopenedBy || '', email: '', role: 'admin' }, expectedUpdatedAt);
}

export async function getContactSubmission(id: string): Promise<ContactSubmission | null> {
  const { data, error } = await adminClient().from('contact_submissions').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  return data ? mapContactSubmission(data) : null;
}