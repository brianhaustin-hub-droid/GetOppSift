-- Migration: Identity verification 24-hour decision SLA (additive)
-- Adds a server-authoritative decision deadline to identity verification cases.
-- The 24-hour period begins when all required captures and submission data are received.

alter table public.identity_verification_cases
  add column if not exists decision_due_at timestamptz;

-- Backfill existing rows: 24 hours after created_at.
update public.identity_verification_cases
  set decision_due_at = created_at + interval '24 hours'
  where decision_due_at is null;

create index if not exists identity_cases_due_idx
  on public.identity_verification_cases (decision_due_at)
  where final_decision_at is null;

-- Outcome category for contributor-facing decision messaging.
alter table public.identity_verification_cases
  add column if not exists decision_outcome text
  check (decision_outcome is null or decision_outcome in (
    'approved','correction_required','reviewer_decision','manual_review_required','overdue'
  ));
