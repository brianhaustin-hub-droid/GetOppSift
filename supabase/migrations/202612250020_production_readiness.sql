-- Migration: Production readiness (additive, non-destructive)
-- 1. Submission-based 24-hour review deadline for identity verification.
-- 2. Submission history table.
-- 3. Reversible notification supersede columns (no deletes).
-- 4. User notification idempotency key (unique on recipient + event_key).
-- 5. Concurrency-safe, DB-level eligibility RPCs for the identity SLA scheduler.

alter table public.identity_verification_cases
  add column if not exists submitted_at timestamptz;
alter table public.identity_verification_cases
  add column if not exists submission_count integer not null default 0;

create table if not exists public.identity_submission_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  event_type text not null check (event_type in ('submitted', 'resubmitted')),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists identity_submission_events_case_idx
  on public.identity_submission_events (case_id, submitted_at desc);

alter table public.identity_submission_events enable row level security;

drop policy if exists identity_submission_events_select on public.identity_submission_events;
create policy identity_submission_events_select on public.identity_submission_events
  for select to authenticated
  using (
    exists (
      select 1 from public.identity_verification_cases c
      where c.id = identity_submission_events.case_id
        and (c.user_id = auth.uid() or public.is_admin())
    )
  );

revoke all on public.identity_submission_events from authenticated;
grant select on public.identity_submission_events to authenticated;
grant all on public.identity_submission_events to service_role;

-- Reversible soft-marking for superseded notifications. Records are never deleted.
alter table public.notifications
  add column if not exists superseded_at timestamptz;
alter table public.notifications
  add column if not exists superseded_by uuid references public.notifications(id) on delete set null;
alter table public.notifications
  add column if not exists superseded_reason text;

-- User-scoped notification idempotency. NULL event_key rows are distinct in Postgres,
-- so existing rows and organization notifications are unaffected.
create unique index if not exists notifications_user_event_key_idx
  on public.notifications (recipient_user_id, event_key);

create index if not exists notifications_user_active_idx
  on public.notifications (recipient_user_id, created_at desc)
  where superseded_at is null;

-- Approaching-deadline processor: DB-level eligibility (active, non-synthetic) and NULL-safe guards.
create or replace function public.process_identity_approaching_cases(
  p_now timestamptz,
  p_window_end timestamptz
)
returns table(id uuid, user_id uuid)
language sql
security definer
set search_path = public
as $$
  with eligible as (
    select c.id
    from public.identity_verification_cases c
    join public.app_users u on u.id = c.user_id
    where c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
      and c.final_decision_at is null
      and c.sla_warned_at is null
      and c.decision_due_at is not null
      and c.decision_due_at > p_now
      and c.decision_due_at < p_window_end
      and c.decision_outcome is distinct from 'correction_required'
      and u.account_status = 'active'
      and u.is_synthetic = false
  ),
  updated as (
    update public.identity_verification_cases c
       set sla_warned_at = p_now,
           updated_at = p_now
      from eligible e
     where c.id = e.id
       and c.sla_warned_at is null
       and c.final_decision_at is null
    returning c.id, c.user_id
  )
  select id, user_id from updated;
$$;

revoke all on function public.process_identity_approaching_cases(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.process_identity_approaching_cases(timestamptz, timestamptz) to service_role;

-- Overdue processor: DB-level eligibility, NULL-safe outcome check, recheck during update.
create or replace function public.process_identity_overdue_cases(
  p_now timestamptz
)
returns table(id uuid, user_id uuid)
language sql
security definer
set search_path = public
as $$
  with eligible as (
    select c.id
    from public.identity_verification_cases c
    join public.app_users u on u.id = c.user_id
    where c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
      and c.final_decision_at is null
      and c.decision_due_at is not null
      and c.decision_due_at < p_now
      and (c.decision_outcome is null or c.decision_outcome <> 'overdue')
      and c.decision_outcome is distinct from 'correction_required'
      and u.account_status = 'active'
      and u.is_synthetic = false
  ),
  updated as (
    update public.identity_verification_cases c
       set status = 'manual_review_required',
           assurance_level = 'reviewed',
           decision_outcome = 'overdue',
           updated_at = p_now
      from eligible e
     where c.id = e.id
       and c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
       and c.final_decision_at is null
       and c.decision_due_at is not null
       and c.decision_due_at < p_now
       and (c.decision_outcome is null or c.decision_outcome <> 'overdue')
       and c.decision_outcome is distinct from 'correction_required'
    returning c.id, c.user_id
  )
  select id, user_id from updated;
$$;

revoke all on function public.process_identity_overdue_cases(timestamptz) from public, anon, authenticated;
grant execute on function public.process_identity_overdue_cases(timestamptz) to service_role;
