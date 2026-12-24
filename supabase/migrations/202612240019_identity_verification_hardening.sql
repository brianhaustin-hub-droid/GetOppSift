-- Migration: Identity verification hardening (additive)
-- 1. One open case per user, enforced by the database, to stop duplicate cases on concurrent requests.
-- 2. Timestamp for the pre-deadline SLA warning, so each case is warned and escalated once.

alter table public.identity_verification_cases
  add column if not exists sla_warned_at timestamptz;

-- Resolve older duplicate open cases before adding the unique index.
-- Keep one open case per user: the most advanced case, then the newest one.
-- Older duplicate shells are closed as failed so the user's active case stays the one the app shows.
with ranked as (
  select id,
         row_number() over (
           partition by user_id
           order by case when status = 'not_started' then 1 else 0 end,
                    created_at desc,
                    id desc
         ) as rn
  from public.identity_verification_cases
  where status not in ('verified', 'failed')
)
update public.identity_verification_cases c
  set status = 'failed',
      decision_outcome = coalesce(c.decision_outcome, 'reviewer_decision'),
      updated_at = now()
  from ranked r
  where c.id = r.id and r.rn > 1;

create unique index if not exists identity_cases_one_open_per_user_idx
  on public.identity_verification_cases (user_id)
  where status not in ('verified', 'failed');
