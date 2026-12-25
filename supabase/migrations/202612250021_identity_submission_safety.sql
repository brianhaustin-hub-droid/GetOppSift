-- Migration: Identity submission safety (additive, non-destructive)
-- 1. Durable submission idempotency keys and submission-cycle counts on the history table.
-- 2. Atomic, row-locked submission transition RPC (case + history + signals in one transaction).
-- 3. Atomic, row-locked reviewer decision RPC so a decision and a submission cannot race.
-- 4. Hardened SLA RPCs: require a real submitted_at and a matching deadline, and recheck
--    account eligibility (authoritative app_users row) during the UPDATE itself.
-- 5. Include the submission cycle (submission_count) in RPC output for notification keys.

-- ---------------------------------------------------------------------------
-- 1. Submission history: idempotency key and submission cycle number
-- ---------------------------------------------------------------------------
alter table public.identity_submission_events
  add column if not exists idempotency_key text;
alter table public.identity_submission_events
  add column if not exists submission_count integer;

-- A repeated request from the same user with the same key must resolve to the
-- original submission, never create a second event or reset the deadline.
create unique index if not exists identity_submission_events_user_key_idx
  on public.identity_submission_events (user_id, idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------
-- 2. Atomic submission transition
-- ---------------------------------------------------------------------------
create or replace function public.submit_identity_case(
  p_case_id uuid,
  p_user_id uuid,
  p_idempotency_key text,
  p_extracted jsonb,
  p_corrected jsonb,
  p_mrz_type text,
  p_mrz_valid boolean,
  p_risk_outcome text,
  p_signals jsonb,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.identity_verification_cases%rowtype;
  v_event public.identity_submission_events%rowtype;
  v_event_type text;
  v_new_count integer;
  v_now timestamptz := coalesce(p_now, now());
begin
  if p_case_id is null or p_user_id is null then
    return jsonb_build_object('ok', false, 'error_code', 'not_found');
  end if;

  if p_idempotency_key is null
     or length(btrim(p_idempotency_key)) = 0
     or length(p_idempotency_key) > 200 then
    return jsonb_build_object('ok', false, 'error_code', 'invalid_idempotency_key');
  end if;

  -- Lock the case row first. All concurrent submissions and reviewer decisions
  -- for this case serialize on this lock.
  select * into v_case
  from public.identity_verification_cases c
  where c.id = p_case_id
  for update;

  if not found or v_case.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'error_code', 'not_found');
  end if;

  -- Replay of an already accepted request with the same idempotency key.
  select * into v_event
  from public.identity_submission_events e
  where e.user_id = p_user_id
    and e.idempotency_key = p_idempotency_key
  limit 1;

  if found then
    if v_event.case_id <> p_case_id then
      return jsonb_build_object('ok', false, 'error_code', 'idempotency_key_conflict');
    end if;
    return jsonb_build_object(
      'ok', true,
      'idempotent', true,
      'case', to_jsonb(v_case),
      'event', jsonb_build_object(
        'id', v_event.id,
        'case_id', v_event.case_id,
        'user_id', v_event.user_id,
        'event_type', v_event.event_type,
        'submission_count', v_event.submission_count,
        'submitted_at', v_event.submitted_at,
        'idempotency_key', v_event.idempotency_key
      )
    );
  end if;

  -- A final reviewer decision can never be overwritten by a submission.
  if v_case.final_decision_at is not null or v_case.status in ('verified', 'failed') then
    return jsonb_build_object('ok', false, 'error_code', 'case_already_decided');
  end if;

  -- Allowed transitions:
  --  * first submission: fresh case in not_started with no prior submissions
  --  * resubmission: only after an administrator recorded correction_required
  if v_case.submission_count = 0
     and v_case.status = 'not_started'
     and v_case.decision_outcome is null then
    v_event_type := 'submitted';
  elsif v_case.decision_outcome = 'correction_required' then
    v_event_type := 'resubmitted';
  else
    return jsonb_build_object('ok', false, 'error_code', 'invalid_submission_state');
  end if;

  v_new_count := v_case.submission_count + 1;

  -- Record the submission event first. If this insert fails, the whole
  -- function raises and the case update below never commits.
  insert into public.identity_submission_events (
    case_id,
    user_id,
    event_type,
    submitted_at,
    idempotency_key,
    submission_count
  )
  values (
    p_case_id,
    p_user_id,
    v_event_type,
    v_now,
    p_idempotency_key,
    v_new_count
  )
  returning * into v_event;

  update public.identity_verification_cases c
     set extracted_fields = coalesce(p_extracted, '{}'::jsonb),
         corrected_fields = coalesce(p_corrected, '{}'::jsonb),
         mrz_type = p_mrz_type,
         mrz_valid = p_mrz_valid,
         status = 'data_extracted',
         assurance_level = 'extraction',
         risk_outcome = p_risk_outcome,
         submitted_at = v_now,
         decision_due_at = v_now + interval '24 hours',
         sla_warned_at = null,
         decision_outcome = null,
         submission_count = v_new_count,
         updated_at = v_now
   where c.id = p_case_id
   returning * into v_case;

  -- Replace derived signals inside the same transaction.
  delete from public.identity_verification_signals s where s.case_id = p_case_id;
  if p_signals is not null and jsonb_typeof(p_signals) = 'array' then
    insert into public.identity_verification_signals (
      case_id,
      check_category,
      signal_code,
      result,
      confidence,
      source,
      limitations,
      requires_human_review
    )
    select p_case_id,
           s->>'check_category',
           s->>'signal_code',
           s->>'result',
           nullif(s->>'confidence', '')::numeric,
           s->>'source',
           s->>'limitations',
           coalesce((s->>'requires_human_review')::boolean, false)
    from jsonb_array_elements(p_signals) s;
  end if;

  return jsonb_build_object(
    'ok', true,
    'idempotent', false,
    'case', to_jsonb(v_case),
    'event', jsonb_build_object(
      'id', v_event.id,
      'case_id', v_event.case_id,
      'user_id', v_event.user_id,
      'event_type', v_event.event_type,
      'submission_count', v_event.submission_count,
      'submitted_at', v_event.submitted_at,
      'idempotency_key', v_event.idempotency_key
    )
  );
end;
$$;

revoke all on function public.submit_identity_case(uuid, uuid, text, jsonb, jsonb, text, boolean, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.submit_identity_case(uuid, uuid, text, jsonb, jsonb, text, boolean, text, jsonb, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Atomic reviewer decision (serializes with submissions on the case row)
-- ---------------------------------------------------------------------------
create or replace function public.decide_identity_case(
  p_case_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_reason_code text,
  p_notes text,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.identity_verification_cases%rowtype;
  v_decision public.identity_reviewer_decisions%rowtype;
  v_status text;
  v_assurance text;
  v_outcome text;
  v_final_at timestamptz;
  v_now timestamptz := coalesce(p_now, now());
begin
  if p_decision not in ('approve', 'reject', 'request_info', 'escalate') then
    return jsonb_build_object('ok', false, 'error_code', 'invalid_decision');
  end if;

  select * into v_case
  from public.identity_verification_cases c
  where c.id = p_case_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error_code', 'not_found');
  end if;

  if v_case.final_decision_at is not null or v_case.status in ('verified', 'failed') then
    return jsonb_build_object('ok', false, 'error_code', 'case_already_decided');
  end if;

  if p_decision = 'approve' then
    v_status := 'verified';
    v_assurance := 'completed';
    v_outcome := 'approved';
    v_final_at := v_now;
  elsif p_decision = 'reject' then
    v_status := 'failed';
    v_assurance := 'reviewed';
    v_outcome := 'reviewer_decision';
    v_final_at := v_now;
  elsif p_decision = 'request_info' then
    v_status := 'manual_review_required';
    v_assurance := 'reviewed';
    v_outcome := 'correction_required';
    v_final_at := null;
  else
    v_status := 'manual_review_required';
    v_assurance := 'reviewed';
    v_outcome := 'manual_review_required';
    v_final_at := null;
  end if;

  insert into public.identity_reviewer_decisions (
    case_id,
    reviewer_id,
    decision,
    reason_code,
    notes
  )
  values (
    p_case_id,
    p_reviewer_id,
    p_decision,
    p_reason_code,
    p_notes
  )
  returning * into v_decision;

  update public.identity_verification_cases c
     set status = v_status,
         assurance_level = v_assurance,
         final_decision_at = v_final_at,
         decision_outcome = v_outcome,
         updated_at = v_now
   where c.id = p_case_id
   returning * into v_case;

  return jsonb_build_object(
    'ok', true,
    'case', to_jsonb(v_case),
    'decision', jsonb_build_object(
      'id', v_decision.id,
      'decision', v_decision.decision,
      'created_at', v_decision.created_at
    )
  );
end;
$$;

revoke all on function public.decide_identity_case(uuid, uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.decide_identity_case(uuid, uuid, text, text, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Hardened SLA processor RPCs
--    - Require a genuine successful submission: submitted_at is not null.
--    - Require decision_due_at to be exactly 24 hours after submitted_at.
--    - Recheck active non-synthetic app_users row inside the UPDATE itself.
--    - Keep empty search_path and fully qualified object names.
-- ---------------------------------------------------------------------------

-- Return type changes (adds submission_count), so drop and recreate.
drop function if exists public.process_identity_approaching_cases(timestamptz, timestamptz);
create function public.process_identity_approaching_cases(
  p_now timestamptz,
  p_window_end timestamptz
)
returns table(id uuid, user_id uuid, submission_count integer)
language sql
security definer
set search_path = ''
as $$
  with eligible as (
    select c.id
    from public.identity_verification_cases c
    join public.app_users u on u.id = c.user_id
    where c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
      and c.final_decision_at is null
      and c.sla_warned_at is null
      and c.submitted_at is not null
      and c.decision_due_at is not null
      and c.decision_due_at = c.submitted_at + interval '24 hours'
      and c.decision_due_at > p_now
      and c.decision_due_at < p_window_end
      and c.decision_outcome is distinct from 'correction_required'
      and c.decision_outcome is distinct from 'overdue'
      and u.account_status = 'active'
      and u.is_synthetic = false
  ),
  updated as (
    update public.identity_verification_cases c
       set sla_warned_at = p_now,
           updated_at = p_now
      from eligible e,
           public.app_users u
     where c.id = e.id
       and u.id = c.user_id
       and c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
       and c.final_decision_at is null
       and c.sla_warned_at is null
       and c.submitted_at is not null
       and c.decision_due_at is not null
       and c.decision_due_at = c.submitted_at + interval '24 hours'
       and c.decision_due_at > p_now
       and c.decision_due_at < p_window_end
       and c.decision_outcome is distinct from 'correction_required'
       and c.decision_outcome is distinct from 'overdue'
       and u.account_status = 'active'
       and u.is_synthetic = false
    returning c.id, c.user_id, c.submission_count
  )
  select id, user_id, submission_count from updated;
$$;

revoke all on function public.process_identity_approaching_cases(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.process_identity_approaching_cases(timestamptz, timestamptz) to service_role;

drop function if exists public.process_identity_overdue_cases(timestamptz);
create function public.process_identity_overdue_cases(
  p_now timestamptz
)
returns table(id uuid, user_id uuid, submission_count integer)
language sql
security definer
set search_path = ''
as $$
  with eligible as (
    select c.id
    from public.identity_verification_cases c
    join public.app_users u on u.id = c.user_id
    where c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
      and c.final_decision_at is null
      and c.submitted_at is not null
      and c.decision_due_at is not null
      and c.decision_due_at = c.submitted_at + interval '24 hours'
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
      from eligible e,
           public.app_users u
     where c.id = e.id
       and u.id = c.user_id
       and c.status in ('data_extracted', 'structural_validated', 'integrity_checked', 'manual_review_required')
       and c.final_decision_at is null
       and c.submitted_at is not null
       and c.decision_due_at is not null
       and c.decision_due_at = c.submitted_at + interval '24 hours'
       and c.decision_due_at < p_now
       and (c.decision_outcome is null or c.decision_outcome <> 'overdue')
       and c.decision_outcome is distinct from 'correction_required'
       and u.account_status = 'active'
       and u.is_synthetic = false
    returning c.id, c.user_id, c.submission_count
  )
  select id, user_id, submission_count from updated;
$$;

revoke all on function public.process_identity_overdue_cases(timestamptz) from public, anon, authenticated;
grant execute on function public.process_identity_overdue_cases(timestamptz) to service_role;
