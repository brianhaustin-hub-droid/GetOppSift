import type { SupabaseClient } from '@supabase/supabase-js';

export interface AuditedMutationOp {
  op: 'insert' | 'update' | 'delete';
  table:
    | 'user_roles'
    | 'account_status_events'
    | 'organization_status_events'
    | 'app_users'
    | 'organizations'
    | 'organization_members'
    | 'assessments'
    | 'assessment_results'
    | 'assessment_attempts'
    | 'disputes'
    | 'payouts'
    | 'contributor_linkedin_verifications'
    | 'contributor_identity_verifications';
  id?: string;
  row?: Record<string, unknown>;
  patch?: Record<string, unknown>;
  where?: Record<string, unknown>;
}

export interface AuditedMutationAudit {
  actor_id?: string | null;
  actor_email?: string;
  actor_role?: string;
  action: string;
  target_type?: string;
  target_id?: string;
  summary?: string;
  request_id?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Applies sensitive business mutations together with the mandatory audit
 * event in one database function call. The function runs in a single
 * transaction, so an audit failure rolls back the business change.
 */
export async function applyAuditedMutation(
  admin: SupabaseClient,
  mutations: AuditedMutationOp[],
  audit: AuditedMutationAudit,
): Promise<void> {
  const { error } = await admin.rpc('audited_mutation', {
    p_mutations: mutations,
    p_audit: audit,
  });
  if (error) throw error;
}
