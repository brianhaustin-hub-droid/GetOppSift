import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import {
  adminAlertEmailIdempotencyKey,
  evaluateIdentitySlaEligibility,
  runIdentityScheduler,
  overdueNotificationEventKey,
} from '../server/services/identityVerificationService';

const ROOT = process.cwd();
const MIGRATION_SQL = fs.readFileSync(
  path.join(ROOT, 'supabase', 'migrations', '202612250021_identity_submission_safety.sql'),
  'utf8',
);
const ROLLBACK_SQL = fs.readFileSync(
  path.join(ROOT, 'scripts', 'rollback-notification-supersede.sql'),
  'utf8',
);
const REPOSITORY_SQL = fs.readFileSync(
  path.join(ROOT, 'server', 'repositories', 'supabasePlatformRepository.ts'),
  'utf8',
);

const ORIGINAL_ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

const FIXTURE_SCHEMA = `
create role service_role;
create role authenticated;
create role anon;

create table public.app_users (
  id uuid primary key,
  email text,
  account_status text not null default 'active',
  is_synthetic boolean not null default false
);

create table public.identity_verification_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id),
  account_type text not null default 'contributor',
  country_code text not null default 'GB',
  document_type text not null default 'passport',
  status text not null default 'not_started'
    check (status in ('not_started','data_extracted','structural_validated','integrity_checked','manual_review_required','verified','failed','technical_failure','appealed')),
  assurance_level text not null default 'none'
    check (assurance_level in ('none','extraction','structural','integrity','reviewed','completed')),
  extracted_fields jsonb not null default '{}'::jsonb,
  corrected_fields jsonb not null default '{}'::jsonb,
  mrz_type text,
  mrz_valid boolean,
  risk_outcome text
    check (risk_outcome is null or risk_outcome in ('low_risk','needs_additional_check','manual_review_required','high_risk_review','technical_failure')),
  final_decision_at timestamptz,
  decision_due_at timestamptz,
  decision_outcome text
    check (decision_outcome is null or decision_outcome in ('approved','correction_required','reviewer_decision','manual_review_required','overdue')),
  sla_warned_at timestamptz,
  submitted_at timestamptz,
  submission_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.identity_submission_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  event_type text not null check (event_type in ('submitted','resubmitted')),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.identity_verification_signals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  check_category text not null,
  signal_code text not null,
  result text not null check (result in ('pass','fail','unavailable','not_run','review_required')),
  confidence numeric,
  source text not null,
  limitations text,
  requires_human_review boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.identity_reviewer_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  reviewer_id uuid not null references public.app_users(id),
  decision text not null check (decision in ('approve','reject','request_info','escalate')),
  reason_code text,
  notes text,
  created_at timestamptz not null default now()
);
`;

const USER_ID = '00000000-0000-4000-8000-000000000001';
const ADMIN_ID = '00000000-0000-4000-8000-0000000000a1';
const SUSPENDED_ID = '00000000-0000-4000-8000-000000000002';
const SYNTHETIC_ID = '00000000-0000-4000-8000-000000000003';

const T0 = '2026-12-25T10:00:00.000Z';
const T1 = '2026-12-25T12:00:00.000Z';
const T2 = '2026-12-26T10:00:00.000Z';
const WINDOW_END = '2026-12-26T14:00:00.000Z';

const SIGNALS = JSON.stringify([
  {
    check_category: 'mrz',
    signal_code: 'mrz',
    result: 'not_run',
    confidence: null,
    source: 'server',
    limitations: null,
    requires_human_review: false,
  },
]);

async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(FIXTURE_SCHEMA);
  await db.exec(MIGRATION_SQL);
  await db.query(
    `insert into public.app_users (id, email, account_status, is_synthetic)
     values ($1::uuid, 'a@example.test', 'active', false),
            ($2::uuid, 'admin@example.test', 'active', false),
            ($3::uuid, 'suspended@example.test', 'suspended', false),
            ($4::uuid, 'synthetic@example.test', 'active', true)`,
    [USER_ID, ADMIN_ID, SUSPENDED_ID, SYNTHETIC_ID],
  );
  return db;
}

async function seedCase(
  db: PGlite,
  overrides: Partial<{
    userId: string;
    status: string;
    submittedAt: string | null;
    decisionDueAt: string | null;
    decisionOutcome: string | null;
    finalDecisionAt: string | null;
    submissionCount: number;
    slaWarnedAt: string | null;
  }> = {},
): Promise<string> {
  const row = {
    userId: overrides.userId ?? USER_ID,
    status: overrides.status ?? 'not_started',
    submittedAt: overrides.submittedAt ?? null,
    decisionDueAt: overrides.decisionDueAt ?? null,
    decisionOutcome: overrides.decisionOutcome ?? null,
    finalDecisionAt: overrides.finalDecisionAt ?? null,
    submissionCount: overrides.submissionCount ?? 0,
    slaWarnedAt: overrides.slaWarnedAt ?? null,
  };
  const res = await db.query<{ id: string }>(
    `insert into public.identity_verification_cases
       (user_id, status, submitted_at, decision_due_at, decision_outcome, final_decision_at, submission_count, sla_warned_at)
     values ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5, $6::timestamptz, $7, $8::timestamptz)
     returning id`,
    [
      row.userId,
      row.status,
      row.submittedAt,
      row.decisionDueAt,
      row.decisionOutcome,
      row.finalDecisionAt,
      row.submissionCount,
      row.slaWarnedAt,
    ],
  );
  return res.rows[0].id;
}

async function submit(
  db: PGlite,
  caseId: string,
  userId: string,
  key: string,
  now: string,
  signals: string = SIGNALS,
): Promise<any> {
  const res = await db.query<{ r: any }>(
    `select public.submit_identity_case(
       $1::uuid, $2::uuid, $3::text, $4::jsonb, $5::jsonb,
       null::text, null::boolean, 'low_risk'::text, $6::jsonb, $7::timestamptz
     ) as r`,
    [caseId, userId, key, JSON.stringify({ fullName: 'Test User' }), JSON.stringify({ fullName: 'Test User' }), signals, now],
  );
  return res.rows[0].r;
}

async function decide(
  db: PGlite,
  caseId: string,
  decision: string,
  now: string,
): Promise<any> {
  const res = await db.query<{ r: any }>(
    `select public.decide_identity_case($1::uuid, $2::uuid, $3::text, null::text, null::text, $4::timestamptz) as r`,
    [caseId, ADMIN_ID, decision, now],
  );
  return res.rows[0].r;
}

async function caseRow(db: PGlite, caseId: string): Promise<any> {
  const res = await db.query<any>(`select * from public.identity_verification_cases where id = $1::uuid`, [caseId]);
  return res.rows[0];
}

async function events(db: PGlite, caseId: string): Promise<any[]> {
  const res = await db.query<any>(
    `select * from public.identity_submission_events where case_id = $1::uuid order by created_at, id`,
    [caseId],
  );
  return res.rows;
}

async function overdue(db: PGlite, now: string): Promise<any[]> {
  const res = await db.query<any>(`select * from public.process_identity_overdue_cases($1::timestamptz)`, [now]);
  return res.rows;
}

async function approaching(db: PGlite, now: string, windowEnd: string): Promise<any[]> {
  const res = await db.query<any>(
    `select * from public.process_identity_approaching_cases($1::timestamptz, $2::timestamptz)`,
    [now, windowEnd],
  );
  return res.rows;
}

describe('identity submission state machine (isolated PostgreSQL via PGlite)', () => {
  it('allows a first submission from not_started and records history atomically', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const result = await submit(db, caseId, USER_ID, 'key-1', T0);
      assert.equal(result.ok, true);
      assert.equal(result.idempotent, false);
      assert.equal(result.event.event_type, 'submitted');
      assert.equal(result.event.submission_count, 1);

      const row = await caseRow(db, caseId);
      assert.equal(row.status, 'data_extracted');
      assert.equal(row.submission_count, 1);
      assert.equal(new Date(row.submitted_at).toISOString(), T0);
      assert.equal(new Date(row.decision_due_at).toISOString(), T2);
      assert.equal(row.decision_outcome, null);
      assert.equal(row.sla_warned_at, null);
      assert.equal((await events(db, caseId)).length, 1);
    } finally {
      await db.close();
    }
  });

  it('rejects a repeated first submission with the same key as an idempotent replay', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const first = await submit(db, caseId, USER_ID, 'same-key', T0);
      const dueAfterFirst = (await caseRow(db, caseId)).decision_due_at;
      const replay = await submit(db, caseId, USER_ID, 'same-key', T1);
      assert.equal(replay.ok, true);
      assert.equal(replay.idempotent, true);
      assert.equal(replay.event.id, first.event.id);
      const row = await caseRow(db, caseId);
      assert.equal(row.submission_count, 1);
      assert.equal(new Date(row.decision_due_at).toISOString(), new Date(dueAfterFirst).toISOString());
      assert.equal((await events(db, caseId)).length, 1);
    } finally {
      await db.close();
    }
  });

  it('rejects a duplicate submission under review with a different key', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      await submit(db, caseId, USER_ID, 'key-a', T0);
      const second = await submit(db, caseId, USER_ID, 'key-b', T1);
      assert.equal(second.ok, false);
      assert.equal(second.error_code, 'invalid_submission_state');
      assert.equal((await caseRow(db, caseId)).submission_count, 1);
      assert.equal((await events(db, caseId)).length, 1);
    } finally {
      await db.close();
    }
  });

  it('allows resubmission only after correction_required and clears the old outcome and warning', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      await submit(db, caseId, USER_ID, 'key-first', T0);
      const correction = await decide(db, caseId, 'request_info', T1);
      assert.equal(correction.ok, true);
      assert.equal(correction.case.decision_outcome, 'correction_required');
      assert.equal(correction.case.status, 'manual_review_required');

      // Simulate an earlier SLA warning before the correction.
      await db.query(`update public.identity_verification_cases set sla_warned_at = $1::timestamptz where id = $2::uuid`, [T1, caseId]);

      const resubmit = await submit(db, caseId, USER_ID, 'key-second', T1);
      assert.equal(resubmit.ok, true);
      assert.equal(resubmit.event.event_type, 'resubmitted');
      assert.equal(resubmit.event.submission_count, 2);
      const row = await caseRow(db, caseId);
      assert.equal(row.decision_outcome, null);
      assert.equal(row.sla_warned_at, null);
      assert.equal(row.status, 'data_extracted');
      assert.equal(row.submission_count, 2);
      assert.equal(new Date(row.submitted_at).toISOString(), T1);
      assert.equal(new Date(row.decision_due_at).toISOString(), '2026-12-26T12:00:00.000Z');

      const history = await events(db, caseId);
      assert.equal(history.length, 2);
      assert.deepEqual(history.map((e) => e.event_type).sort(), ['resubmitted', 'submitted']);
    } finally {
      await db.close();
    }
  });

  it('treats duplicate resubmission with the same key as an idempotent replay', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db, {
        status: 'manual_review_required',
        submittedAt: '2026-12-24T08:00:00.000Z',
        decisionDueAt: '2026-12-25T08:00:00.000Z',
        decisionOutcome: 'correction_required',
        submissionCount: 1,
      });
      const first = await submit(db, caseId, USER_ID, 'resubmit-key', T0);
      const replay = await submit(db, caseId, USER_ID, 'resubmit-key', T1);
      assert.equal(first.ok, true);
      assert.equal(replay.ok, true);
      assert.equal(replay.idempotent, true);
      assert.equal(replay.event.id, first.event.id);
      const row = await caseRow(db, caseId);
      assert.equal(row.submission_count, 2);
      assert.equal(new Date(row.decision_due_at).toISOString(), T2);
      assert.equal((await events(db, caseId)).length, 1); // seeded case started with no history rows
    } finally {
      await db.close();
    }
  });

  it('does not overwrite a final reviewer decision and rejects later submissions', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      await submit(db, caseId, USER_ID, 'key-first', T0);
      const approved = await decide(db, caseId, 'approve', T1);
      assert.equal(approved.ok, true);
      assert.equal(approved.case.status, 'verified');
      assert.ok(approved.case.final_decision_at);

      const late = await submit(db, caseId, USER_ID, 'key-late', T1);
      assert.equal(late.ok, false);
      assert.equal(late.error_code, 'case_already_decided');
      const row = await caseRow(db, caseId);
      assert.equal(row.status, 'verified');
      assert.equal(row.submission_count, 1);
      assert.equal((await events(db, caseId)).length, 1);

      // A second decision on the same case is also rejected.
      const secondDecision = await decide(db, caseId, 'reject', T2);
      assert.equal(secondDecision.ok, false);
      assert.equal(secondDecision.error_code, 'case_already_decided');
    } finally {
      await db.close();
    }
  });

  it('rolls back the case and event when submission history cannot be persisted', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const badSignals = JSON.stringify([
        { check_category: 'mrz', signal_code: 'mrz', result: 'bogus_result', source: 'server' },
      ]);
      await assert.rejects(() => submit(db, caseId, USER_ID, 'key-fail', T0, badSignals));
      const row = await caseRow(db, caseId);
      assert.equal(row.status, 'not_started');
      assert.equal(row.submission_count, 0);
      assert.equal(row.submitted_at, null);
      assert.equal(row.decision_due_at, null);
      assert.equal((await events(db, caseId)).length, 0);
    } finally {
      await db.close();
    }
  });

  it('serializes concurrent submissions with the same key into one recorded submission', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const [a, b] = await Promise.all([
        submit(db, caseId, USER_ID, 'concurrent-same', T0),
        submit(db, caseId, USER_ID, 'concurrent-same', T1),
      ]);
      assert.equal(a.ok, true);
      assert.equal(b.ok, true);
      assert.equal([a, b].filter((r) => r.idempotent === true).length, 1);
      assert.equal(a.event.id, b.event.id);
      const row = await caseRow(db, caseId);
      assert.equal(row.submission_count, 1);
      assert.equal((await events(db, caseId)).length, 1);
    } finally {
      await db.close();
    }
  });

  it('serializes concurrent submissions with different keys into one accepted submission', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const [a, b] = await Promise.all([
        submit(db, caseId, USER_ID, 'concurrent-a', T0),
        submit(db, caseId, USER_ID, 'concurrent-b', T1),
      ]);
      const ok = [a, b].filter((r) => r.ok === true);
      const rejected = [a, b].filter((r) => r.ok === false);
      assert.equal(ok.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(rejected[0].error_code, 'invalid_submission_state');
      const row = await caseRow(db, caseId);
      assert.equal(row.submission_count, 1);
      assert.equal((await events(db, caseId)).length, 1);
    } finally {
      await db.close();
    }
  });

  it('serializes a submission racing an administrator decision without overwriting the decision', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const [submitted, decided] = await Promise.all([
        submit(db, caseId, USER_ID, 'race-key', T0),
        decide(db, caseId, 'approve', T1),
      ]);
      // The decision always succeeds (the case was not terminal).
      assert.equal(decided.ok, true);
      const row = await caseRow(db, caseId);
      assert.equal(row.status, 'verified');
      assert.equal(row.decision_outcome, 'approved');
      assert.ok(row.final_decision_at);
      const history = await events(db, caseId);
      // If the submission won the lock, its event exists and the case is still decided.
      // If the decision won, the submission is rejected and no event exists.
      if (submitted.ok) {
        assert.equal(history.length, 1);
        assert.equal(row.submission_count, 1);
      } else {
        assert.equal(submitted.error_code, 'case_already_decided');
        assert.equal(history.length, 0);
        assert.equal(row.submission_count, 0);
      }
      // The final decision can never be replaced by a later submission.
      const late = await submit(db, caseId, USER_ID, 'late-key', T2);
      assert.equal(late.ok, false);
      assert.equal(late.error_code, 'case_already_decided');
    } finally {
      await db.close();
    }
  });

  it('rejects a submission for another user or with an idempotency key reused on another case', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      const wrongUser = await submit(db, caseId, SUSPENDED_ID, 'key-x', T0);
      assert.equal(wrongUser.ok, false);
      assert.equal(wrongUser.error_code, 'not_found');

      const first = await submit(db, caseId, USER_ID, 'shared-key', T0);
      assert.equal(first.ok, true);
      const otherCase = await seedCase(db);
      const conflict = await submit(db, otherCase, USER_ID, 'shared-key', T1);
      assert.equal(conflict.ok, false);
      assert.equal(conflict.error_code, 'idempotency_key_conflict');
      assert.equal((await events(db, otherCase)).length, 0);
    } finally {
      await db.close();
    }
  });
});

describe('identity SLA RPC eligibility (isolated PostgreSQL via PGlite)', () => {
  const validSubmission = { status: 'data_extracted', submittedAt: '2026-12-24T09:00:00.000Z', decisionDueAt: '2026-12-25T09:00:00.000Z', submissionCount: 1 };

  it('excludes a missing submitted_at and a legacy creation-based deadline', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db, {
        status: 'data_extracted',
        submittedAt: null,
        decisionDueAt: '2026-12-24T09:00:00.000Z',
        submissionCount: 0,
      });
      assert.equal((await overdue(db, T2)).length, 0);
      assert.equal((await approaching(db, T0, WINDOW_END)).length, 0);
      assert.equal((await caseRow(db, caseId)).decision_outcome, null);
      assert.equal((await caseRow(db, caseId)).status, 'data_extracted');
    } finally {
      await db.close();
    }
  });

  it('excludes a deadline that does not match submitted_at + 24 hours', async () => {
    const db = await createDb();
    try {
      await seedCase(db, {
        status: 'data_extracted',
        submittedAt: '2026-12-24T09:00:00.000Z',
        decisionDueAt: '2026-12-24T21:00:00.000Z',
        submissionCount: 1,
      });
      assert.equal((await overdue(db, T2)).length, 0);
    } finally {
      await db.close();
    }
  });

  it('excludes suspended and synthetic accounts', async () => {
    const db = await createDb();
    try {
      await seedCase(db, { ...validSubmission, userId: SUSPENDED_ID });
      await seedCase(db, { ...validSubmission, userId: SYNTHETIC_ID });
      await seedCase(db, { ...validSubmission, userId: USER_ID });
      const rows = await overdue(db, T2);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].user_id, USER_ID);
      assert.equal(rows[0].submission_count, 1);
    } finally {
      await db.close();
    }
  });

  it('excludes accounts suspended before processing and cases with correction_required', async () => {
    const db = await createDb();
    try {
      const suspendedCase = await seedCase(db, { ...validSubmission });
      await db.query(`update public.app_users set account_status = 'suspended' where id = $1::uuid`, [USER_ID]);
      assert.equal((await overdue(db, T2)).length, 0);

      await db.query(`update public.app_users set account_status = 'active' where id = $1::uuid`, [USER_ID]);
      await db.query(`update public.identity_verification_cases set decision_outcome = 'correction_required' where id = $1::uuid`, [suspendedCase]);
      assert.equal((await overdue(db, T2)).length, 0);
    } finally {
      await db.close();
    }
  });

  it('processes each submission cycle once and reports the cycle count for notification keys', async () => {
    const db = await createDb();
    try {
      const caseId = await seedCase(db);
      await submit(db, caseId, USER_ID, 'cycle-1', '2026-12-23T09:00:00.000Z');
      const firstRun = await overdue(db, T2);
      assert.equal(firstRun.length, 1);
      assert.equal(firstRun[0].submission_count, 1);

      // The same cycle is never processed twice.
      assert.equal((await overdue(db, T2)).length, 0);

      // Reviewer requests a correction; contributor resubmits, starting cycle 2.
      await decide(db, caseId, 'request_info', T2);
      const resubmitted = await submit(db, caseId, USER_ID, 'cycle-2', '2026-12-24T09:00:00.000Z');
      assert.equal(resubmitted.event.submission_count, 2);
      const secondRun = await overdue(db, '2026-12-26T10:00:00.000Z');
      assert.equal(secondRun.length, 1);
      assert.equal(secondRun[0].submission_count, 2);

      assert.notEqual(
        overdueNotificationEventKey(caseId, firstRun[0].submission_count),
        overdueNotificationEventKey(caseId, secondRun[0].submission_count),
      );
    } finally {
      await db.close();
    }
  });

  it('marks approaching cases once and returns the submission cycle', async () => {
    const db = await createDb();
    try {
      await seedCase(db, {
        status: 'data_extracted',
        submittedAt: '2026-12-25T10:00:00.000Z',
        decisionDueAt: '2026-12-26T10:00:00.000Z',
        submissionCount: 2,
      });
      const now = '2026-12-26T07:00:00.000Z';
      const windowEnd = '2026-12-26T11:00:00.000Z';
      const first = await approaching(db, now, windowEnd);
      assert.equal(first.length, 1);
      assert.equal(first[0].submission_count, 2);
      assert.equal((await approaching(db, now, windowEnd)).length, 0);
    } finally {
      await db.close();
    }
  });
});

describe('identity notification idempotency and rollback', () => {
  it('uses a different admin email key per recipient and the same key on retry', () => {
    const adminA = '00000000-0000-4000-8000-0000000000a1';
    const adminB = '00000000-0000-4000-8000-0000000000a2';
    const refs = ['case-1:1', 'case-2:1'];
    const a1 = adminAlertEmailIdempotencyKey(adminA, 'Identity cases overdue for decision', refs);
    const a2 = adminAlertEmailIdempotencyKey(adminA, 'Identity cases overdue for decision', [...refs].reverse());
    const b1 = adminAlertEmailIdempotencyKey(adminB, 'Identity cases overdue for decision', refs);
    assert.equal(a1, a2);
    assert.notEqual(a1, b1);
    assert.ok(a1.length <= 256 && b1.length <= 256);
  });

  it('uses different overdue event keys for different submission cycles', () => {
    assert.notEqual(overdueNotificationEventKey('case-1', 1), overdueNotificationEventKey('case-1', 2));
    assert.equal(overdueNotificationEventKey('case-1', 2), overdueNotificationEventKey('case-1', 2));
  });

  it('filters superseded notifications from user views and keeps admin history', () => {
    const listBlock = REPOSITORY_SQL.slice(
      REPOSITORY_SQL.indexOf('export async function listNotifications('),
      REPOSITORY_SQL.indexOf('export async function listSupportTickets('),
    );
    assert.ok(listBlock.includes(".is('superseded_at', null)"));
    assert.ok(listBlock.includes('listNotificationsForAdmin'));
    assert.ok(listBlock.includes('supersededBy'));
    const orgBlock = REPOSITORY_SQL.slice(
      REPOSITORY_SQL.indexOf('export async function listOrganizationNotifications('),
      REPOSITORY_SQL.indexOf('const DEFAULT_NOTIFICATION_CATEGORIES'),
    );
    assert.ok(orgBlock.includes(".is('superseded_at', null)"));
  });

  it('rollback clears superseded_at, superseded_by and superseded_reason together', async () => {
    for (const column of ['superseded_at = null', 'superseded_by = null', 'superseded_reason = null']) {
      assert.ok(ROLLBACK_SQL.includes(column), `rollback must clear ${column}`);
    }
    const db = new PGlite();
    try {
      await db.exec(`
        create table public.notifications (
          id int primary key,
          recipient_user_id uuid,
          superseded_at timestamptz,
          superseded_by int,
          superseded_reason text
        );
        insert into public.notifications values
          (1, gen_random_uuid(), now(), null, 'duplicate_older_run_retained_latest'),
          (2, gen_random_uuid(), null, 2, 'duplicate_older_run_retained_latest'),
          (3, gen_random_uuid(), null, null, null);
      `);
      const updateStart = ROLLBACK_SQL.indexOf('update public.notifications');
      const updateEnd = ROLLBACK_SQL.indexOf(';', updateStart);
      assert.ok(updateStart >= 0 && updateEnd > updateStart, 'rollback SQL must contain an update statement');
      const statements = ROLLBACK_SQL.slice(updateStart, updateEnd + 1)
        .split('\n')
        .map((line) => line.replace(/^\s*--\s?/, ''))
        .join('\n');
      await db.exec(statements);
      const res = await db.query<any>(
        `select count(*)::int as marked from public.notifications where superseded_at is not null or superseded_by is not null or superseded_reason is not null`,
      );
      assert.equal(res.rows[0].marked, 0);
    } finally {
      await db.close();
    }
  });
});

describe('identity scheduler while SLA is paused', () => {
  it('runs cleanup, skips both SLA processors and returns the cleanup result', async () => {
    process.env.IDENTITY_SLA_PAUSED = 'true';
    let cleanupCalls = 0;
    let approachingCalls = 0;
    let overdueCalls = 0;
    const result = await runIdentityScheduler({
      cleanupExpiredEvidence: async () => {
        cleanupCalls += 1;
        return { deletedRecords: 3, deletedObjects: 3, failedRecords: 0 };
      },
      processApproachingDeadlines: async () => {
        approachingCalls += 1;
        return { warned: 1 };
      },
      processOverdueCases: async () => {
        overdueCalls += 1;
        return { processed: 1 };
      },
    });
    assert.equal(cleanupCalls, 1);
    assert.equal(approachingCalls, 0);
    assert.equal(overdueCalls, 0);
    assert.equal(result.slaPaused, true);
    assert.deepEqual(result.cleanup, { deletedRecords: 3, deletedObjects: 3, failedRecords: 0 });
    assert.deepEqual(result.warnings, { skipped: true, reason: 'identity_sla_paused' });
    assert.deepEqual(result.overdue, { skipped: true, reason: 'identity_sla_paused' });
  });

  it('reports a cleanup error without running SLA processors', async () => {
    process.env.IDENTITY_SLA_PAUSED = '1';
    let approachingCalls = 0;
    const result = await runIdentityScheduler({
      cleanupExpiredEvidence: async () => {
        throw new Error('storage unavailable');
      },
      processApproachingDeadlines: async () => {
        approachingCalls += 1;
        return { warned: 1 };
      },
      processOverdueCases: async () => ({ processed: 1 }),
    });
    assert.equal(approachingCalls, 0);
    assert.deepEqual(result.cleanup, { error: 'storage unavailable' });
    assert.equal(result.slaPaused, true);
  });
});

describe('admin SLA exclusion explanations', () => {
  const activeAccount = { account_status: 'active', is_synthetic: false };
  const validCase = {
    status: 'data_extracted',
    decision_outcome: null,
    final_decision_at: null,
    submitted_at: '2026-12-24T09:00:00.000Z',
    decision_due_at: '2026-12-25T09:00:00.000Z',
    sla_warned_at: null,
  };

  it('explains a legacy case with no trustworthy submission timestamp', () => {
    const result = evaluateIdentitySlaEligibility(
      { ...validCase, status: 'manual_review_required', submitted_at: null, decision_outcome: 'overdue', decision_due_at: '2026-12-24T09:00:00.000Z' },
      activeAccount,
    );
    assert.equal(result.approachingEligible, false);
    assert.equal(result.overdueEligible, false);
    assert.ok(result.reasons.includes('missing_submitted_at'));
    assert.ok(result.reasons.includes('already_overdue'));
  });

  it('flags creation-based or mismatched deadlines', () => {
    const result = evaluateIdentitySlaEligibility(
      { ...validCase, decision_due_at: '2026-12-24T15:00:00.000Z' },
      activeAccount,
    );
    assert.ok(result.reasons.includes('deadline_not_submission_based'));
  });

  it('flags inactive and synthetic accounts and correction states', () => {
    assert.ok(evaluateIdentitySlaEligibility(validCase, { account_status: 'suspended', is_synthetic: false }).reasons.includes('account_not_active'));
    assert.ok(evaluateIdentitySlaEligibility(validCase, { account_status: 'active', is_synthetic: true }).reasons.includes('account_synthetic'));
    assert.ok(evaluateIdentitySlaEligibility({ ...validCase, decision_outcome: 'correction_required' }, activeAccount).reasons.includes('correction_required'));
    assert.ok(evaluateIdentitySlaEligibility({ ...validCase, status: 'verified', final_decision_at: '2026-12-25T09:00:00.000Z' }, activeAccount).reasons.includes('final_decision_recorded'));
  });

  it('separates approaching warning from overdue eligibility', () => {
    const fresh = evaluateIdentitySlaEligibility(validCase, activeAccount);
    assert.equal(fresh.approachingEligible, true);
    assert.equal(fresh.overdueEligible, true);
    const warned = evaluateIdentitySlaEligibility({ ...validCase, sla_warned_at: '2026-12-25T07:00:00.000Z' }, activeAccount);
    assert.equal(warned.approachingEligible, false);
    assert.equal(warned.overdueEligible, true);
    const overdue = evaluateIdentitySlaEligibility({ ...validCase, decision_outcome: 'overdue' }, activeAccount);
    assert.equal(overdue.overdueEligible, false);
    assert.ok(overdue.overdueReasons.includes('already_overdue'));
  });
});

describe('migration 021 static security checks', () => {
  it('uses SECURITY DEFINER, empty search_path, qualified names and service_role-only execute', () => {
    for (const fn of ['submit_identity_case', 'decide_identity_case', 'process_identity_approaching_cases', 'process_identity_overdue_cases']) {
      assert.ok(MIGRATION_SQL.includes(`function public.${fn}`), `${fn} must exist`);
    }
    assert.ok((MIGRATION_SQL.match(/security definer/g) || []).length >= 4);
    assert.ok((MIGRATION_SQL.match(/set search_path = ''/g) || []).length >= 4);
    assert.ok(MIGRATION_SQL.includes('from public, anon, authenticated'));
    assert.ok(MIGRATION_SQL.includes('to service_role'));
    assert.ok(MIGRATION_SQL.includes('for update'));
    // Eligibility is rechecked inside the UPDATE with the authoritative app_users row.
    assert.ok((MIGRATION_SQL.match(/from eligible e,\s+public\.app_users u/g) || []).length === 2);
    assert.ok(MIGRATION_SQL.includes('c.submitted_at is not null'));
    assert.ok((MIGRATION_SQL.match(/c\.decision_due_at = c\.submitted_at \+ interval '24 hours'/g) || []).length >= 4);
  });
});
