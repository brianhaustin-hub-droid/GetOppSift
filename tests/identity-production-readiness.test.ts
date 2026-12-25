import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  adminAlertIdempotencyKey,
  computeReviewDeadline,
  isIdentitySlaPaused,
} from '../server/services/identityVerificationService';
import {
  getSupabaseConfigStatus,
  isStagingEnvironment,
  pointsToProductionSupabase,
} from '../server/config/supabase';

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe('IDENTITY_SLA_PAUSED gate', () => {
  it('defaults to paused when the variable is missing', () => {
    delete process.env.IDENTITY_SLA_PAUSED;
    assert.equal(isIdentitySlaPaused(), true);
  });

  it('stays paused for invalid values', () => {
    for (const value of ['', 'yes', 'paused', '1', 'maybe']) {
      process.env.IDENTITY_SLA_PAUSED = value;
      assert.equal(isIdentitySlaPaused(), true, `value=${JSON.stringify(value)}`);
    }
  });

  it('runs only when explicitly set to a false-like value', () => {
    for (const value of ['false', 'FALSE', '0', 'off', 'no', ' false ']) {
      process.env.IDENTITY_SLA_PAUSED = value;
      assert.equal(isIdentitySlaPaused(), false, `value=${JSON.stringify(value)}`);
    }
  });
});

describe('submission-based review deadline', () => {
  it('is exactly 24 hours after the submission timestamp in UTC', () => {
    const submitted = new Date('2026-12-25T10:00:00.000Z');
    assert.equal(computeReviewDeadline(submitted), '2026-12-26T10:00:00.000Z');
  });

  it('handles a timestamp late in the day without local-time drift', () => {
    const submitted = new Date('2026-12-25T23:30:00.000Z');
    assert.equal(computeReviewDeadline(submitted), '2026-12-26T23:30:00.000Z');
  });
});

describe('admin email idempotency key', () => {
  const caseIds = Array.from({ length: 22 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);

  it('fits within Resend 256-character limit', () => {
    const key = adminAlertIdempotencyKey('Identity cases overdue for decision', caseIds);
    assert.ok(key.length <= 256, `length=${key.length}`);
    assert.ok(key.startsWith('identity-admin:'));
  });

  it('is deterministic and order-independent for the same event', () => {
    const a = adminAlertIdempotencyKey('Title', caseIds);
    const b = adminAlertIdempotencyKey('Title', [...caseIds].reverse());
    assert.equal(a, b);
  });

  it('is unique for unrelated events', () => {
    const a = adminAlertIdempotencyKey('Title A', caseIds);
    const b = adminAlertIdempotencyKey('Title B', caseIds);
    const c = adminAlertIdempotencyKey('Title A', caseIds.slice(0, 21));
    assert.notEqual(a, b);
    assert.notEqual(a, c);
  });
});

describe('staging fail-closed environment separation', () => {
  const setValidKeys = () => {
    process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_' + 'a'.repeat(32);
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_' + 'b'.repeat(32);
  };

  it('detects staging and the production Supabase project', () => {
    process.env.OPPSIFT_PLATFORM_ENV = 'staging';
    assert.equal(isStagingEnvironment(), true);
    assert.equal(pointsToProductionSupabase('https://yelrofltqtqopilosxqt.supabase.co'), true);
    assert.equal(pointsToProductionSupabase('https://stagingref.supabase.co'), false);
  });

  it('rejects the production Supabase URL in staging', () => {
    process.env.OPPSIFT_PLATFORM_ENV = 'staging';
    process.env.SUPABASE_URL = 'https://yelrofltqtqopilosxqt.supabase.co';
    setValidKeys();
    const status = getSupabaseConfigStatus();
    assert.equal(status.configured, false);
    assert.ok(status.invalidKeys.some((p) => p.key === 'SUPABASE_URL'));
  });

  it('allows a separate staging Supabase URL', () => {
    process.env.OPPSIFT_PLATFORM_ENV = 'staging';
    process.env.SUPABASE_URL = 'https://stagingref.supabase.co';
    setValidKeys();
    const status = getSupabaseConfigStatus();
    assert.equal(status.configured, true);
  });

  it('allows the production Supabase URL in production', () => {
    process.env.OPPSIFT_PLATFORM_ENV = 'production';
    process.env.SUPABASE_URL = 'https://yelrofltqtqopilosxqt.supabase.co';
    setValidKeys();
    const status = getSupabaseConfigStatus();
    assert.equal(status.configured, true);
  });
});
