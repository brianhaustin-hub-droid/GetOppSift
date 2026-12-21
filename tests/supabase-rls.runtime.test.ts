import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSupabaseConfigStatus, readSupabaseEnvConfig } from '../server/config/supabase';

/**
 * Runtime RLS checks. These tests run only when a real Supabase project has
 * been configured through SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and
 * SUPABASE_SECRET_KEY. Without those credentials they are skipped and must be
 * reported as blocked by external configuration.
 *
 * The checks are read-only and use the public publishable key with no user JWT.
 * An anonymous caller must not be able to read protected application tables.
 */
const status = getSupabaseConfigStatus();
const skipReason = status.configured
  ? false
  : 'Requires configured Supabase project credentials (tables and RLS migrations applied).';

async function anonSelect(table: string): Promise<{ status: number; rows: unknown[] | null }> {
  const cfg = readSupabaseEnvConfig();
  const res = await fetch(
    `${cfg.url.replace(/\/$/, '')}/rest/v1/${table}?select=*&limit=1`,
    {
      headers: {
        apikey: cfg.publishableKey,
      },
    },
  );
  let rows: unknown[] | null = null;
  try {
    const parsed = (await res.json()) as unknown;
    rows = Array.isArray(parsed) ? parsed : null;
  } catch {
    rows = null;
  }
  return { status: res.status, rows };
}

describe('OppSift Part 6 — Runtime RLS checks (requires live Supabase project)', () => {
  it('anonymous access to contributor_profiles is denied', { skip: skipReason }, async () => {
    const result = await anonSelect('contributor_profiles');
    assert.ok(
      result.status >= 400 || (result.rows !== null && result.rows.length === 0),
      `Expected anonymous read to be denied, got ${result.status} with rows`,
    );
  });

  it('anonymous access to financial records (earnings, payouts, invoices) is denied', { skip: skipReason }, async () => {
    for (const table of ['earnings', 'payouts', 'invoices']) {
      const result = await anonSelect(table);
      assert.ok(
        result.status >= 400 || (result.rows !== null && result.rows.length === 0),
        `${table}: expected anonymous read to be denied, got ${result.status}`,
      );
    }
  });

  it('anonymous access to organizations and projects is denied', { skip: skipReason }, async () => {
    for (const table of ['organizations', 'organization_members', 'company_projects', 'task_submissions', 'audit_logs']) {
      const result = await anonSelect(table);
      assert.ok(
        result.status >= 400 || (result.rows !== null && result.rows.length === 0),
        `${table}: expected anonymous read to be denied, got ${result.status}`,
      );
    }
  });
});
