import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import {
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from '../server/config/supabase';
import {
  filterAuditLogsInMemory,
  sanitizeAuditMetadata,
} from '../server/services/auditLogQuery';
import type { AdminAuditEvent } from '../src/types/platformExtended';

const ROOT = process.cwd();
const RUN_LIVE = process.env.OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS === '1' && isSupabaseConfigured();
const RUN_ID = `txaudit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe('Transactional audit — static invariants', () => {
  it('migration defines the audited mutation function with service_role-only execution', () => {
    const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/202612200014_transactional_audit.sql'), 'utf8');
    assert.ok(/create or replace function public\.audited_mutation\(/i.test(sql));
    assert.ok(/security definer/i.test(sql));
    assert.ok(/insert into public\.audit_logs/i.test(sql));
    assert.ok(/revoke all on function public\.audited_mutation\(jsonb, jsonb\) from public, anon, authenticated/i.test(sql));
    assert.ok(/grant execute on function public\.audited_mutation\(jsonb, jsonb\) to service_role/i.test(sql));
    assert.ok(/search_audit_logs/i.test(sql));
    assert.ok(/grant execute on function public\.search_audit_logs\([^)]*\) to service_role/i.test(sql));
    assert.ok(!/grant execute on function public\.audited_mutation[^;]*to (anon|authenticated)/i.test(sql));
    // Append-only audit protections stay in earlier migrations and are not weakened here.
    assert.ok(!/drop trigger.*audit_logs/i.test(sql));
    assert.ok(!/grant (insert|update|delete).*audit_logs to (anon|authenticated)/i.test(sql));
  });

  it('sensitive persistent operations route through audited_mutation', () => {
    const companyAdmin = fs.readFileSync(path.join(ROOT, 'server/repositories/supabaseCompanyAdminRepository.ts'), 'utf8');
    const platform = fs.readFileSync(path.join(ROOT, 'server/repositories/supabasePlatformRepository.ts'), 'utf8');
    for (const fn of [
      'grantAdminRole',
      'revokeAdminRole',
      'suspendAccount',
      'reactivateAccount',
      'suspendOrganization',
      'reactivateOrganization',
      'removeOrganizationMember',
      'transferOrganizationOwnership',
      'updateOrganizationMember',
      'updateAssessmentStatus',
      'decideAssessmentAttempt',
      'updatePayoutStatus',
      'updateDispute',
    ]) {
      const start = companyAdmin.indexOf(`export async function ${fn}(`);
      assert.ok(start >= 0, `missing function ${fn}`);
      const next = companyAdmin.indexOf('\nexport ', start + 10);
      const body = companyAdmin.slice(start, next > 0 ? next : undefined);
      assert.ok(body.includes('applyAuditedMutation'), `${fn} must use applyAuditedMutation`);
    }
    for (const fn of ['decideVerification', 'updateOrganization']) {
      const start = platform.indexOf(`export async function ${fn}(`);
      assert.ok(start >= 0, `missing function ${fn}`);
      const next = platform.indexOf('\nexport ', start + 10);
      const body = platform.slice(start, next > 0 ? next : undefined);
      assert.ok(body.includes('applyAuditedMutation'), `${fn} must use applyAuditedMutation`);
    }
  });

  it('audit metadata sanitizer removes secrets and private content keys', () => {
    const clean = sanitizeAuditMetadata({
      organizationId: 'org-1',
      token: 'secret-token',
      accessToken: 'abc',
      password: 'pw',
      authorization: 'Bearer xyz',
      apiKey: 'key',
      documentContent: 'private',
      nested: { secret: 'hidden', reason: 'policy' },
    });
    assert.deepEqual(clean, { organizationId: 'org-1', nested: { reason: 'policy' } });
  });

  it('in-memory audit filtering and pagination are server-style and deterministic', () => {
    const logs: AdminAuditEvent[] = Array.from({ length: 7 }, (_, i) => ({
      id: `id-${i}`,
      actorUid: i % 2 === 0 ? 'actor-a' : 'actor-b',
      actorEmail: i % 2 === 0 ? 'a@oppsift.local' : 'b@oppsift.local',
      actorRole: 'admin',
      action: i < 4 ? 'account_suspended' : 'organization_suspended',
      targetType: i < 4 ? 'account' : 'organization',
      targetId: i < 4 ? `user-${i}` : 'org-1',
      summary: `Event ${i}`,
      requestId: `req-${i}`,
      metadata: { organizationId: 'org-1' },
      createdAt: new Date(Date.UTC(2026, 11, 20, 10, i)).toISOString(),
    }));
    const byAction = filterAuditLogsInMemory(logs, { action: 'account_suspended', page: 1, pageSize: 2 });
    assert.equal(byAction.total, 4);
    assert.equal(byAction.logs.length, 2);
    assert.equal(byAction.totalPages, 2);
    const page2 = filterAuditLogsInMemory(logs, { action: 'account_suspended', page: 2, pageSize: 2 });
    assert.equal(page2.page, 2);
    assert.notEqual(page2.logs[0].id, byAction.logs[0].id);
    const byOrg = filterAuditLogsInMemory(logs, { organizationId: 'org-1' });
    assert.equal(byOrg.total, 7);
    const byActor = filterAuditLogsInMemory(logs, { actor: 'actor-a' });
    assert.equal(byActor.total, 4);
    const byDate = filterAuditLogsInMemory(logs, { from: '2030-01-01T00:00:00.000Z' });
    assert.equal(byDate.total, 0);
    const clamped = filterAuditLogsInMemory(logs, { page: 99, pageSize: 500 });
    assert.equal(clamped.pageSize, 100);
    assert.equal(clamped.page, 1);
  });
});

describe('Transactional audit — live Supabase failure and rollback tests', { skip: !RUN_LIVE }, () => {
  let testUserId = '';
  let adminUserId = '';
  const admin = getSupabaseAdminClient()!;

  async function cleanupAuditRows() {
    const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
    if (!accessToken) return;
    const ref = new URL(process.env.SUPABASE_URL || '').hostname.split('.')[0];
    await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `begin;\nset local session_replication_role = replica;\ndelete from public.audit_logs where target_id in ('${testUserId}') or action like 'synthetic_tx_probe%';\ncommit;`,
      }),
    }).catch(() => undefined);
  }

  before(async () => {
    assert.ok(admin, 'admin client should be configured for live tests');
    const { data: adminUser, error: ae } = await admin.auth.admin.createUser({
      email: `${RUN_ID}-admin@oppsift.invalid`,
      password: 'TxAudit!Synthetic#2026',
      email_confirm: true,
      user_metadata: { full_name: `Synthetic Transactional Admin ${RUN_ID}` },
    });
    assert.equal(ae, null, ae?.message);
    adminUserId = adminUser.user!.id;
    const { data: target, error: te } = await admin.auth.admin.createUser({
      email: `${RUN_ID}-target@oppsift.invalid`,
      password: 'TxAudit!Synthetic#2026',
      email_confirm: true,
      user_metadata: { full_name: `Synthetic Transactional Target ${RUN_ID}` },
    });
    assert.equal(te, null, te?.message);
    testUserId = target.user!.id;
    // Wait for the app_users row created by the signup trigger.
    for (let i = 0; i < 20; i += 1) {
      const { data } = await admin.from('app_users').select('id').eq('id', testUserId).maybeSingle();
      if (data) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  });

  after(async () => {
    await cleanupAuditRows();
    for (const id of [testUserId, adminUserId]) {
      if (id) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  it('rolls back the business update when the mandatory audit insert fails', async () => {
    const { error } = await admin.rpc('audited_mutation', {
      p_mutations: [
        { op: 'update', table: 'app_users', id: testUserId, patch: { account_status: 'suspended' }, where: { account_status: 'active' } },
      ],
      p_audit: {
        actor_id: 'not-a-valid-uuid',
        actor_email: 'synthetic@oppsift.invalid',
        actor_role: 'admin',
        action: 'synthetic_tx_probe_failure',
        target_type: 'account',
        target_id: testUserId,
        summary: 'Audit failure should roll back the business change',
      },
    });
    assert.ok(error, 'expected audit insert to fail');
    const { data: user } = await admin.from('app_users').select('account_status').eq('id', testUserId).maybeSingle();
    assert.equal(user?.account_status, 'active', 'account status must remain unchanged after audit failure');
    const { data: logs } = await admin
      .from('audit_logs')
      .select('id')
      .eq('action', 'synthetic_tx_probe_failure')
      .eq('target_id', testUserId);
    assert.equal((logs || []).length, 0, 'no partial audit event should exist');
  });

  it('commits business change and audit event atomically, and rejects duplicate changes', async () => {
    const first = await admin.rpc('audited_mutation', {
      p_mutations: [
        { op: 'update', table: 'app_users', id: testUserId, patch: { account_status: 'suspended' }, where: { account_status: 'active' } },
      ],
      p_audit: {
        actor_id: adminUserId,
        actor_email: `${RUN_ID}-admin@oppsift.invalid`,
        actor_role: 'admin',
        action: 'synthetic_tx_probe_success',
        target_type: 'account',
        target_id: testUserId,
        summary: 'Committed business change with audit',
      },
    });
    assert.equal(first.error, null, first.error?.message);

    const { data: user } = await admin.from('app_users').select('account_status').eq('id', testUserId).maybeSingle();
    assert.equal(user?.account_status, 'suspended');

    const { data: logs } = await admin
      .from('audit_logs')
      .select('id, action')
      .eq('target_id', testUserId)
      .eq('action', 'synthetic_tx_probe_success');
    assert.equal((logs || []).length, 1);

    // Duplicate submission with the same expected previous status must fail and add no second audit row.
    const duplicate = await admin.rpc('audited_mutation', {
      p_mutations: [
        { op: 'update', table: 'app_users', id: testUserId, patch: { account_status: 'suspended' }, where: { account_status: 'active' } },
      ],
      p_audit: {
        actor_id: adminUserId,
        actor_email: `${RUN_ID}-admin@oppsift.invalid`,
        actor_role: 'admin',
        action: 'synthetic_tx_probe_success',
        target_type: 'account',
        target_id: testUserId,
        summary: 'Duplicate change must not succeed',
      },
    });
    assert.ok(duplicate.error, 'duplicate mutation should fail');
    const { data: logsAfter } = await admin
      .from('audit_logs')
      .select('id')
      .eq('target_id', testUserId)
      .eq('action', 'synthetic_tx_probe_success');
    assert.equal((logsAfter || []).length, 1, 'duplicate submission must not add another audit event');
  });

  it('unauthorized clients cannot execute the privileged audit mutation function', async () => {
    const url = process.env.SUPABASE_URL || '';
    const publishable = process.env.SUPABASE_PUBLISHABLE_KEY || '';
    assert.ok(url && publishable);
    const anon = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await anon.rpc('audited_mutation', {
      p_mutations: [{ op: 'update', table: 'app_users', id: testUserId, patch: { account_status: 'active' } }],
      p_audit: { actor_id: adminUserId, actor_role: 'admin', action: 'synthetic_tx_probe_unauthorized', target_id: testUserId },
    });
    assert.ok(error, 'anon must not execute audited_mutation');
    // Also verify direct audit_logs insert is denied to clients.
    const direct = await anon.from('audit_logs').insert({ action: 'synthetic_tx_probe_unauthorized', actor_role: 'admin' });
    assert.ok(direct.error, 'anon must not insert audit_logs');
  });

  it('search_audit_logs performs server-side filtering and pagination', async () => {
    const { data, error } = await admin.rpc('search_audit_logs', {
      p_action: 'synthetic_tx_probe_success',
      p_target: testUserId,
      p_limit: 10,
      p_offset: 0,
    });
    assert.equal(error, null, error?.message);
    assert.ok((data || []).length >= 1, 'expected the synthetic audit event');
    const row = (data || [])[0] as { action: string; total_count: number };
    assert.equal(row.action, 'synthetic_tx_probe_success');
    assert.ok(Number(row.total_count) >= 1);
  });
});
