import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createSupabaseUserClient,
  getSupabaseConfigStatus,
  resetSupabaseClientCacheForTests,
} from '../server/config/supabase';
import { selectOrganizationContext } from '../server/services/supabase/membershipContext';

const ROOT = process.cwd();
const HARDENING_MIGRATION = path.join(
  ROOT,
  'supabase',
  'migrations',
  '202612170003_security_hardening.sql',
);
const SQL_TEST_FILE = path.join(
  ROOT,
  'supabase',
  'tests',
  'security_hardening_test.sql',
);

function readHardeningMigration(): string {
  return fs.readFileSync(HARDENING_MIGRATION, 'utf8');
}

function getFunctionBlock(sql: string, functionName: string): string {
  const start = sql.indexOf(`create or replace function public.${functionName}`);
  assert.ok(start >= 0, `function ${functionName} must exist`);
  const end = sql.indexOf('$$;', start);
  assert.ok(end > start, `function ${functionName} must be terminated`);
  return sql.slice(start, end + 3);
}

describe('OppSift Part 6.2 — Supabase security hardening', () => {
  it('Privileged-column guards are SECURITY INVOKER and protect INSERT and UPDATE', () => {
    const sql = readHardeningMigration();

    for (const fn of [
      'guard_app_users_privileged_columns',
      'guard_contributor_profile_columns',
    ]) {
      const block = getFunctionBlock(sql, fn);
      assert.ok(block.includes('security invoker'), `${fn} must be SECURITY INVOKER`);
      assert.ok(!block.includes('security definer'), `${fn} must not be SECURITY DEFINER`);
      assert.ok(block.includes("if current_user in ('postgres', 'supabase_admin', 'service_role')"), `${fn} must limit trusted roles`);
      assert.ok(block.includes("tg_op = 'INSERT'"), `${fn} must check INSERT`);
      assert.ok(block.includes('raise exception'), `${fn} must fail closed`);
    }

    assert.ok(sql.includes('before insert or update on public.app_users'));
    assert.ok(sql.includes('before insert or update on public.contributor_profiles'));
    assert.ok(sql.includes('new.verified_badges is distinct from'));
    assert.ok(sql.includes('new.profile_views_count'));
    assert.ok(sql.includes('new.account_type is distinct from'));
    assert.ok(sql.includes('new.email_verified is distinct from'));
  });

  it('Dangerous direct write policies are removed or narrowed', () => {
    const sql = readHardeningMigration();

    for (const dropped of [
      'assessment_attempts_insert_own',
      'assessment_attempts_update_own',
      'task_assignments_insert_own',
      'task_submissions_insert_own',
      'task_submissions_update_own',
      'time_sessions_insert_own',
      'time_sessions_update_own',
      'notifications_update_read_state',
      'support_tickets_update_own',
    ]) {
      assert.ok(
        sql.includes(`drop policy if exists ${dropped}`),
        `${dropped} must be dropped`,
      );
    }

    assert.ok(sql.includes('create policy support_tickets_insert_own'));
    assert.ok(
      sql.includes("and status in ('draft_local_preview', 'submitted')") &&
        sql.includes("and responses = '[]'::jsonb"),
    );
    assert.ok(sql.includes("opened_by = auth.uid() and status = 'open'"));
    assert.ok(sql.includes('grant update (read) on public.notifications to authenticated'));
    assert.ok(!/create policy [a-z0-9_]+ on public\.task_submissions\s+for (insert|update)/i.test(sql));
    assert.ok(!/create policy [a-z0-9_]+ on public\.time_sessions\s+for (insert|update)/i.test(sql));
    assert.ok(!/create policy [a-z0-9_]+ on public\.assessment_attempts\s+for (insert|update)/i.test(sql));
  });

  it('Public views exclude private contributor columns and assessment answer data', () => {
    const sql = readHardeningMigration();

    const contributorView = sql.slice(
      sql.indexOf('create or replace view public.public_contributor_profiles'),
      sql.indexOf('comment on view public.public_contributor_profiles'),
    );
    assert.ok(contributorView.includes("where p.visibility = 'public'"));
    for (const forbidden of [
      'legal_name',
      'user_id',
      'onboarding_completed',
      'consent_accepted_at',
      'profile_views_count',
      'is_synthetic',
    ]) {
      assert.ok(!contributorView.includes(forbidden), `public contributor view must not select ${forbidden}`);
    }

    const assessmentView = sql.slice(
      sql.indexOf('create or replace view public.public_assessment_questions'),
      sql.indexOf('comment on view public.public_assessment_questions'),
    );
    assert.ok(assessmentView.includes("a.status = 'published'"));
    assert.ok(assessmentView.includes("q.status = 'published'"));
    assert.ok(!assessmentView.includes('rubric_notes'));
    assert.ok(!assessmentView.includes('payload'));
    assert.ok(!assessmentView.includes('answer_key'));

    assert.ok(sql.includes('grant select on public.public_contributor_profiles to authenticated'));
    assert.ok(sql.includes('grant select on public.public_assessment_questions to authenticated'));
    assert.ok(sql.includes('revoke all on public.public_contributor_profiles from public, anon'));
    assert.ok(sql.includes('revoke all on public.public_assessment_questions from public, anon'));
  });

  it('SECURITY DEFINER functions pin search_path, qualify objects and revoke broad execution', () => {
    const sql = readHardeningMigration();

    for (const fn of [
      'is_admin',
      'is_org_member',
      'has_org_role',
      'is_project_org_member',
      'is_project_assignee',
      'is_task_org_member',
      'is_task_assignee',
      'handle_new_auth_user',
    ]) {
      const block = getFunctionBlock(sql, fn);
      assert.ok(block.includes('security definer'), `${fn} should retain definer for its required purpose`);
      assert.ok(block.includes("set search_path = ''"), `${fn} must pin an empty search_path`);
      assert.ok(block.includes('public.'), `${fn} must schema-qualify application tables/functions`);
    }

    assert.ok(sql.includes('revoke all on all functions in schema public from public, anon, authenticated'));
    for (const fn of [
      'public.is_admin()',
      'public.is_org_member(uuid)',
      'public.has_org_role(uuid, text[])',
      'public.is_project_org_member(uuid)',
      'public.is_project_assignee(uuid)',
      'public.is_task_org_member(uuid)',
      'public.is_task_assignee(uuid)',
    ]) {
      assert.ok(sql.includes(`grant execute on function ${fn} to authenticated`), `${fn} needs authenticated execute`);
    }
    assert.ok(!sql.includes('grant execute on function public.handle_new_auth_user'));
    assert.ok(!sql.includes('grant execute on function public.guard_app_users_privileged_columns'));
    assert.ok(!sql.includes('grant execute on function public.prevent_audit_log_mutation'));
  });

  it('Retention constraints prevent cascades and audit logs are append-only', () => {
    const sql = readHardeningMigration();

    for (const constraint of [
      'earnings_contributor_id_fkey',
      'earnings_project_id_fkey',
      'payouts_contributor_id_fkey',
      'invoices_organization_id_fkey',
      'time_sessions_contributor_id_fkey',
      'time_sessions_project_id_fkey',
      'task_submissions_contributor_id_fkey',
      'task_submissions_project_id_fkey',
      'qa_reviews_contributor_id_fkey',
      'qa_reviews_project_id_fkey',
      'deliverables_project_id_fkey',
      'company_projects_organization_id_fkey',
      'company_datasets_organization_id_fkey',
    ]) {
      assert.ok(sql.includes(`add constraint ${constraint}`), `${constraint} must be added`);
    }
    assert.ok((sql.match(/on delete restrict/g) || []).length >= 15);

    assert.ok(sql.includes('create or replace function public.prevent_audit_log_mutation()'));
    assert.ok(sql.includes('before update or delete on public.audit_logs'));
    assert.ok(sql.includes('before truncate on public.audit_logs'));
    assert.ok(sql.includes('revoke update, delete, truncate on public.audit_logs from service_role'));
    assert.ok(sql.includes('grant select, insert on public.audit_logs to service_role'));
  });

  it('Explicit grants expose only safe authenticated operations and required constraints exist', () => {
    const sql = readHardeningMigration();

    assert.ok(sql.includes('revoke all on all tables in schema public from public, anon, authenticated'));
    assert.ok(sql.includes('grant select on all tables in schema public to authenticated'));
    assert.ok(sql.includes('grant update (display_name, country_code) on public.app_users to authenticated'));
    assert.ok(sql.includes('grant insert, update on public.contributor_profiles to authenticated'));
    assert.ok(!sql.includes('grant insert, update on public.task_submissions to authenticated'));
    assert.ok(!sql.includes('grant insert, update on public.time_sessions to authenticated'));

    assert.ok(sql.includes('assessment_results_attempt_consistency_fkey'));
    assert.ok(sql.includes('task_submissions_task_project_fkey'));
    assert.ok(sql.includes('time_sessions_task_project_fkey'));
    assert.ok(sql.includes('tasks_batch_project_fkey'));
    assert.ok(sql.includes('qa_reviews_submission_consistency_fkey'));
    assert.ok(sql.includes('company_projects_dataset_organization_fkey'));
    assert.ok(sql.includes('company_datasets_project_organization_fkey'));
    assert.ok(sql.includes('project_shortlists_project_org_fkey'));
    assert.ok(sql.includes('organization_members_one_active_owner_idx'));
    assert.ok(sql.includes('organization_invitations_pending_unique_idx'));
    assert.ok(sql.includes('contributor_linkedin_verifications_user_unique_idx'));
    assert.ok(sql.includes('app_users_email_unique_idx'));
    assert.ok(sql.includes('earnings_amount_check'));
    assert.ok(sql.includes('payouts_amount_check'));

    const files = fs
      .readdirSync(path.join(ROOT, 'supabase', 'migrations'))
      .filter((name) => name.endsWith('.sql'))
      .sort();
    assert.deepEqual(files, [
      '202612170001_initial_schema.sql',
      '202612170002_rls_policies.sql',
      '202612170003_security_hardening.sql',
      '202612170004_default_privileges.sql',
      '202612190005_chunk4_workflows.sql',
      '202612190006_chunk4_grants.sql',
      '202612190007_chunk5_workflows.sql',
      '202612190008_chunk6_contact_and_admin_review.sql',
      '202612190009_chunk6_2_contact_rate_limit.sql',
      '202612190010_chunk6_2_1_contact_review_atomic.sql',
      '202612200011_company_workflows.sql',
      '202612200012_account_lifecycle.sql',
      '202612200013_organization_governance.sql',
      '202612200014_transactional_audit.sql',
      '202612210015_storage_metadata_and_rls.sql',
      '202612210016_file_records_visibility.sql',
      '202612210017_identity_verification.sql',
      '202612230018_identity_verification_sla.sql',
      '202612240019_identity_verification_hardening.sql',
      '202612250020_production_readiness.sql',
      '202612250021_identity_submission_safety.sql',
    ]);
  });

  it('pgTAP security suite contains synthetic identities, role switches and required checks', () => {
    const sql = fs.readFileSync(SQL_TEST_FILE, 'utf8');
    assert.ok(sql.includes('begin;'));
    assert.ok(sql.includes('rollback;'));
    assert.ok(/select plan\([1-9][0-9]*\);/.test(sql));
    assert.ok(sql.includes('select * from finish();'));
    assert.ok(sql.includes('Synthetic Contributor A'));
    assert.ok(sql.includes('Synthetic Contributor B'));
    assert.ok(sql.includes('Synthetic Company A Owner'));
    assert.ok(sql.includes('Synthetic Company B Owner'));
    assert.ok(sql.includes('Synthetic Administrator'));
    assert.ok(sql.includes('set local role authenticated;'));
    assert.ok(sql.includes('set local role service_role;'));
    assert.ok(sql.includes('set local role anon;'));
    assert.ok(sql.includes('set local request.jwt.claims'));
    assert.ok(sql.includes('spoofed service_role JWT claim'));
    assert.ok(sql.includes('public.public_contributor_profiles'));
    assert.ok(sql.includes('public.public_assessment_questions'));
    assert.ok(sql.includes('public.prevent_audit_log_mutation'));
    assert.ok(!sql.includes('TEST_FAILED'));
  });

  it('Supabase configuration rejects insecure URLs and wrong key types', () => {
    const saved = {
      url: process.env.SUPABASE_URL,
      publishable: process.env.SUPABASE_PUBLISHABLE_KEY,
      secret: process.env.SUPABASE_SECRET_KEY,
    };
    try {
      process.env.SUPABASE_URL = 'http://project.supabase.co';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_value_1234567890';
      process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_value_1234567890';
      const remoteHttp = getSupabaseConfigStatus();
      assert.equal(remoteHttp.configured, false);
      assert.ok(remoteHttp.invalidKeys.some((p) => p.key === 'SUPABASE_URL'));

      process.env.SUPABASE_URL = 'https://project.supabase.co';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_secret_wrong_prefix_1234567890';
      process.env.SUPABASE_SECRET_KEY = 'sb_publishable_wrong_prefix_1234567890';
      const swappedKeys = getSupabaseConfigStatus();
      assert.equal(swappedKeys.configured, false);
      assert.ok(swappedKeys.invalidKeys.some((p) => p.key === 'SUPABASE_PUBLISHABLE_KEY'));
      assert.ok(swappedKeys.invalidKeys.some((p) => p.key === 'SUPABASE_SECRET_KEY'));

      process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
      process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_value_1234567890';
      process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_value_1234567890';
      const localHttp = getSupabaseConfigStatus();
      assert.equal(localHttp.configured, true);
    } finally {
      if (saved.url === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = saved.url;
      if (saved.publishable === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
      else process.env.SUPABASE_PUBLISHABLE_KEY = saved.publishable;
      if (saved.secret === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = saved.secret;
      resetSupabaseClientCacheForTests();
    }
  });

  it('User-scoped client sends the user access token and publishable key, never the secret key', async () => {
    const saved = {
      url: process.env.SUPABASE_URL,
      publishable: process.env.SUPABASE_PUBLISHABLE_KEY,
      secret: process.env.SUPABASE_SECRET_KEY,
    };
    let captured:
      | { url?: string; authorization?: string; apikey?: string; clientHeader?: string; rawHeaders?: string }
      | undefined;

    const stub = http.createServer((req, res) => {
      captured = {
        url: req.url,
        authorization: req.headers.authorization,
        apikey: req.headers.apikey as string | undefined,
        clientHeader: req.headers['x-oppsift-client'] as string | undefined,
        rawHeaders: JSON.stringify(req.headers),
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('[]');
    });
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', () => resolve()));
    const address = stub.address();
    if (!address || typeof address === 'string') throw new Error('Failed to bind stub');

    const publishable = 'sb_publishable_local_test_1234567890';
    const secret = 'sb_secret_local_test_1234567890';
    const userToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzeW50aGV0aWMifQ.signature';

    try {
      process.env.SUPABASE_URL = `http://127.0.0.1:${address.port}`;
      process.env.SUPABASE_PUBLISHABLE_KEY = publishable;
      process.env.SUPABASE_SECRET_KEY = secret;
      resetSupabaseClientCacheForTests();

      const client = createSupabaseUserClient(userToken);
      assert.ok(client, 'user client should be created');
      await client.from('contributor_profiles').select('slug').limit(1);

      assert.ok(captured, 'stub should receive a request');
      assert.ok(captured.url?.includes('/rest/v1/contributor_profiles'), 'request should target PostgREST');
      assert.equal(captured.authorization, `Bearer ${userToken}`);
      assert.equal(captured.apikey, publishable);
      assert.equal(captured.clientHeader, 'express-server-user-scoped');
      assert.ok(!captured.rawHeaders?.includes(secret), 'secret key must never be sent by user client');
      assert.ok(!captured.rawHeaders?.includes('sb_secret_'), 'secret key must never be sent');
    } finally {
      await new Promise<void>((resolve) => stub.close(() => resolve()));
      if (saved.url === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = saved.url;
      if (saved.publishable === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
      else process.env.SUPABASE_PUBLISHABLE_KEY = saved.publishable;
      if (saved.secret === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = saved.secret;
      resetSupabaseClientCacheForTests();
    }
  });

  it('No secret-derived stamp fragments remain in Supabase config', () => {
    const source = fs.readFileSync(path.join(ROOT, 'server', 'config', 'supabase.ts'), 'utf8');
    assert.ok(!source.includes('slice(-4)'));
    assert.ok(!source.includes('buildStamp'));
    assert.ok(!source.includes('secretKey.length'));
    assert.ok(!source.includes('publishableKey.length'));
  });

  it('Organization context requires explicit selection for multiple memberships', () => {
    const orgA = { organizationId: 'org-a', organizationName: 'Org A', teamRole: 'owner' as const };
    const orgB = { organizationId: 'org-b', organizationName: 'Org B', teamRole: 'viewer' as const };

    const single = selectOrganizationContext([orgA]);
    assert.equal(single.ok, true);
    if (single.ok) assert.equal(single.membership?.organizationId, 'org-a');

    const multipleNoSelection = selectOrganizationContext([orgA, orgB]);
    assert.equal(multipleNoSelection.ok, true);
    if (multipleNoSelection.ok) {
      assert.equal(multipleNoSelection.requiresSelection, true);
      assert.equal(multipleNoSelection.membership, undefined);
    }

    const multipleWithSelection = selectOrganizationContext([orgA, orgB], 'org-b');
    assert.equal(multipleWithSelection.ok, true);
    if (multipleWithSelection.ok) assert.equal(multipleWithSelection.membership?.organizationId, 'org-b');

    const unauthorizedSelection = selectOrganizationContext([orgA, orgB], 'org-c');
    assert.equal(unauthorizedSelection.ok, false);
    assert.equal(unauthorizedSelection.code, 'membership_forbidden');

    const identitySource = fs.readFileSync(
      path.join(ROOT, 'server', 'repositories', 'supabaseIdentityRepository.ts'),
      'utf8',
    );
    assert.ok(!identitySource.includes('.limit(1)'));
    assert.ok(identitySource.includes('.order(\'joined_at\''));
    assert.ok(identitySource.includes('organizationMemberships'));
  });

  it('Production and weak-secret preview configurations fail closed at runtime', () => {
    const childScript = `
      import { createOppSiftBaseApp } from './server/createApp.ts';
      const { app, apiErrorHandler } = createOppSiftBaseApp([]);
      app.use('/api', apiErrorHandler);
      const server = app.listen(0, '127.0.0.1', async () => {
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('no address');
        const base = 'http://127.0.0.1:' + address.port;
        const health = await (await fetch(base + '/api/health')).json();
        const preview = await fetch(base + '/api/v1/auth/preview/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'admin' }),
        });
        console.log(JSON.stringify({ previewEnabled: health.previewEnabled, previewStatus: preview.status }));
        server.close(() => process.exit(0));
      });
    `;

    const runChild = (extraEnv: Record<string, string>) =>
      spawnSync(
        process.execPath,
        ['--import', 'tsx', '--input-type=module', '-e', childScript],
        {
          cwd: ROOT,
          encoding: 'utf8',
          env: {
            ...process.env,
            SUPABASE_URL: '',
            SUPABASE_PUBLISHABLE_KEY: '',
            SUPABASE_SECRET_KEY: '',
            ...extraEnv,
          },
          timeout: 30000,
        },
      );

    const production = runChild({
      NODE_ENV: 'production',
      SESSION_SIGNING_SECRET: 'a'.repeat(64),
    });
    assert.equal(production.status, 0, production.stderr);
    const productionOutput = JSON.parse(production.stdout.trim().split('\n').pop() || '{}');
    assert.equal(productionOutput.previewEnabled, false);
    assert.equal(productionOutput.previewStatus, 404);

    const weakSecret = runChild({
      NODE_ENV: 'development',
      SESSION_SIGNING_SECRET: 'YOUR_DEV_PREVIEW_SIGNING_SECRET',
    });
    assert.equal(weakSecret.status, 0, weakSecret.stderr);
    const weakOutput = JSON.parse(weakSecret.stdout.trim().split('\n').pop() || '{}');
    assert.equal(weakOutput.previewEnabled, false);
    assert.equal(weakOutput.previewStatus, 404);
  });
});
