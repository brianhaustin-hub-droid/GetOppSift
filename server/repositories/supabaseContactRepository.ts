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

export async function createContactSubmission(input: {
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
}): Promise<{ referenceId: string; receivedAt: string }> {
  const referenceId = `OPP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const { data, error } = await adminClient()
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
  if (error) throw error;
  return { referenceId: str(data.reference_id, referenceId), receivedAt: iso(data.created_at) };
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

export async function updateContactSubmission(id: string, patch: { status?: string; reviewedBy?: string | null }): Promise<ContactSubmission> {
  const admin = adminClient();
  const { data: existing, error } = await admin.from('contact_submissions').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  if (!existing) throw Object.assign(new Error('Contact submission not found.'), { status: 404, code: 'not_found' });
  const update: Row = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (!['new', 'reviewed', 'closed'].includes(String(patch.status))) {
      throw Object.assign(new Error('Invalid status.'), { status: 400, code: 'validation_error' });
    }
    update.status = patch.status;
    if (patch.status === 'reviewed' || patch.status === 'closed') {
      update.reviewed_by = patch.reviewedBy ?? existing.reviewed_by ?? null;
      update.reviewed_at = new Date().toISOString();
    }
  }
  const { data, error: ue } = await admin.from('contact_submissions').update(update).eq('id', id).select('*').single<Row>();
  if (ue) throw ue;
  return mapContactSubmission(data);
}

export async function getContactSubmission(id: string): Promise<ContactSubmission | null> {
  const { data, error } = await adminClient().from('contact_submissions').select('*').eq('id', id).maybeSingle<Row>();
  if (error) throw error;
  return data ? mapContactSubmission(data) : null;
}
