import { test, expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const RUN = process.env.OPPSIFT_RUN_LIVE_BROWSER_TESTS === '1';
const HAS_SUPABASE =
  Boolean(process.env.SUPABASE_URL) &&
  Boolean(process.env.SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);
const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const RUN_ID = `identity-live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const PASSWORD = 'IdentityLive!Synthetic#2026';

const state: { contributorId?: string; contributor2Id?: string; companyId?: string; adminId?: string; contributorToken?: string; contributor2Token?: string; companyToken?: string; adminToken?: string } = {};

function adminClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function publishableClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
async function api(token: string | null, path: string, options: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}
async function signInToken(email: string): Promise<string> {
  const client = publishableClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error, error?.message).toBeNull();
  expect(data.session?.access_token).toBeTruthy();
  return data.session!.access_token;
}

test.describe('Identity verification live Supabase journeys', () => {
  test.skip(!RUN || !HAS_SUPABASE, 'Live Supabase identity tests are opt-in.');

  test.beforeAll(async () => {
    const admin = adminClient();
    for (const [key, email] of Object.entries({
      contributor: `${RUN_ID}-contributor@oppsift.invalid`,
      contributor2: `${RUN_ID}-contributor2@oppsift.invalid`,
      company: `${RUN_ID}-company@oppsift.invalid`,
      admin: `${RUN_ID}-admin@oppsift.invalid`,
    })) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: `Identity Live ${key} ${RUN_ID}` },
      });
      expect(error, error?.message).toBeNull();
      if (key === 'contributor') state.contributorId = data.user!.id;
      if (key === 'contributor2') state.contributor2Id = data.user!.id;
      if (key === 'company') state.companyId = data.user!.id;
      if (key === 'admin') state.adminId = data.user!.id;
    }
    await admin.from('user_roles').insert({ user_id: state.adminId!, role: 'admin' });
    state.contributorToken = await signInToken(`${RUN_ID}-contributor@oppsift.invalid`);
    state.contributor2Token = await signInToken(`${RUN_ID}-contributor2@oppsift.invalid`);
    state.companyToken = await signInToken(`${RUN_ID}-company@oppsift.invalid`);
    await adminClient().from('app_users').update({ account_type: 'company' }).eq('id', state.companyId!);
    state.adminToken = await signInToken(`${RUN_ID}-admin@oppsift.invalid`);
    await api(state.contributorToken, '/api/v1/contributor/profile');
  });

  test.afterAll(async () => {
    const admin = adminClient();
    const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
    if (accessToken && state.contributorId && state.contributor2Id && state.companyId && state.adminId) {
      const literals = `'${state.contributorId}','${state.contributor2Id}','${state.companyId}','${state.adminId}'`;
      const sql = [
        `delete from public.identity_evidence_records where user_id in (${literals});`,
        `delete from public.identity_verification_signals where case_id in (select id from public.identity_verification_cases where user_id in (${literals}));`,
        `delete from public.identity_reviewer_decisions where case_id in (select id from public.identity_verification_cases where user_id in (${literals}));`,
        `delete from public.identity_deletion_receipts where user_id in (${literals});`,
        `delete from public.identity_verification_cases where user_id in (${literals});`,
        `delete from public.contributor_profiles where user_id in (${literals});`,
        `delete from public.user_roles where user_id in (${literals});`,
      ];
      const ref = new URL(process.env.SUPABASE_URL!).hostname.split('.')[0];
      await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `begin;\\n${sql.join('\\n')}\\ncommit;` }),
      }).catch(() => undefined);
    }
    for (const id of [state.contributorId, state.contributor2Id, state.companyId, state.adminId]) {
      if (id) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  test('contributor can create a case and submit information', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    expect(created.status).toBe(201);
    const caseId = created.json.case.id;
    const extracted = await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { givenNames: 'Synthetic' }, corrected: { givenNames: 'Synthetic' } },
    });
    expect(extracted.status).toBe(200);
  });

  test('admin can review and decide a case', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    const caseId = created.json.case.id;
    await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { givenNames: 'Synthetic' }, corrected: { givenNames: 'Synthetic' } },
    });
    const queue = await api(state.adminToken!, '/api/v1/admin/identity/cases');
    expect(queue.status).toBe(200);
    const decision = await api(state.adminToken!, `/api/v1/admin/identity/cases/${caseId}/decision`, {
      method: 'POST',
      body: { decision: 'request_info', reasonCode: 'request_info', notes: 'Live identity review.' },
    });
    expect(decision.status).toBe(200);
  });

  test('contributor can delete identity data and receive a receipt', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    const caseId = created.json.case.id;
    await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { documentNumber: 'P123' }, corrected: { documentNumber: 'P123' } },
    });
    const deletion = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/delete', { method: 'POST' });
    expect(deletion.status).toBe(200);
    expect(deletion.json.receiptReference).toMatch(/^IDDEL-/);
  });

  test('contributor cannot read another contributor identity case or signals', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    const caseId = created.json.case.id;
    await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { givenNames: 'Synthetic' }, corrected: { givenNames: 'Synthetic' } },
    });

    const otherCase = await api(state.contributor2Token!, '/api/v1/contributor/verification/identity/case');
    expect(otherCase.status).toBe(200);
    expect(otherCase.json.case?.id).not.toBe(caseId);

    const otherSignals = await api(state.contributor2Token!, `/api/v1/contributor/verification/identity/case/${caseId}/signals`);
    expect(otherSignals.status).toBe(404);
  });

  test('duplicate deletion requests remain safe and idempotent', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    const caseId = created.json.case.id;
    await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { documentNumber: 'P123' }, corrected: { documentNumber: 'P123' } },
    });
    const first = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/delete', { method: 'POST' });
    const second = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/delete', { method: 'POST' });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const receipts = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/deletions');
    expect(receipts.status).toBe(200);
    expect(receipts.json.receipts.length).toBeGreaterThanOrEqual(2);
  });

  test('company account cannot access admin identity review or another contributor case signals', async () => {
    const adminQueue = await api(state.companyToken!, '/api/v1/admin/identity/cases');
    expect(adminQueue.status).toBe(403);

    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    const caseId = created.json.case.id;
    await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { givenNames: 'Synthetic' }, corrected: { givenNames: 'Synthetic' } },
    });
    const signals = await api(state.companyToken!, `/api/v1/contributor/verification/identity/case/${caseId}/signals`);
    expect(signals.status).toBe(404);
  });

  test('manual review route is available instead of auto-reject', async () => {
    const created = await api(state.contributorToken!, '/api/v1/contributor/verification/identity/case', {
      method: 'POST',
      body: { countryCode: 'GB', documentType: 'passport' },
    });
    expect(created.status).toBe(201);
    const caseId = created.json.case.id;
    const extracted = await api(state.contributorToken!, `/api/v1/contributor/verification/identity/case/${caseId}/extracted`, {
      method: 'POST',
      body: { extracted: { givenNames: 'Synthetic' }, corrected: { givenNames: 'Synthetic' } },
    });
    expect(extracted.status).toBe(200);
    const decided = await api(state.adminToken!, `/api/v1/admin/identity/cases/${caseId}/decision`, {
      method: 'POST',
      body: { decision: 'request_info', reasonCode: 'unsupported_document', notes: 'Manual review required.' },
    });
    expect(decided.status).toBe(200);
  });
});
