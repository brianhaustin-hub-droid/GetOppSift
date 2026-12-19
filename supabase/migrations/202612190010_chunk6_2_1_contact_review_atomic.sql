-- Chunk 6.2.1: atomic contact review (status update + audit insert) and rate-limit retention.
-- Additive only. No existing table, policy, function, trigger or data is changed.

-- 1. Atomic review RPC: validates version + transition, updates contact, inserts audit, commits together.
create or replace function public.review_contact_submission(
  p_id uuid,
  p_new_status text,
  p_expected_updated_at timestamptz,
  p_actor_id uuid,
  p_actor_email text,
  p_actor_role text,
  p_request_id text,
  p_summary text,
  p_metadata jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.contact_submissions%rowtype;
  v_prev text;
  v_action text;
  v_reviewed_by uuid;
  v_reviewed_at timestamptz;
begin
  if p_new_status not in ('new', 'reviewed', 'closed') then
    raise exception 'invalid_status: %', p_new_status using errcode = 'P0001';
  end if;

  select * into v_row from public.contact_submissions where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_prev := v_row.status;

  if p_expected_updated_at is not null and date_trunc('milliseconds', v_row.updated_at) <> p_expected_updated_at then
    raise exception 'conflict: stale version' using errcode = 'P0001';
  end if;

  if v_prev = 'new' and p_new_status <> 'reviewed' then
    raise exception 'invalid_transition: only new submissions can be marked reviewed' using errcode = 'P0001';
  end if;
  if v_prev = 'reviewed' and p_new_status not in ('closed', 'new') then
    raise exception 'invalid_transition: reviewed submissions can only be closed or reopened' using errcode = 'P0001';
  end if;
  if v_prev = 'closed' and p_new_status <> 'new' then
    raise exception 'invalid_transition: closed submissions can only be reopened' using errcode = 'P0001';
  end if;
  if v_prev = p_new_status then
    raise exception 'invalid_transition: no state change' using errcode = 'P0001';
  end if;

  if p_new_status = 'reviewed' then
    v_reviewed_by := coalesce(v_row.reviewed_by, p_actor_id);
    v_reviewed_at := now();
    v_action := 'contact_submission_reviewed';
  elsif p_new_status = 'closed' then
    v_reviewed_by := coalesce(v_row.reviewed_by, p_actor_id);
    v_reviewed_at := coalesce(v_row.reviewed_at, now());
    v_action := 'contact_submission_closed';
  else
    v_reviewed_by := v_row.reviewed_by;
    v_reviewed_at := v_row.reviewed_at;
    v_action := 'contact_submission_reopened';
  end if;

  update public.contact_submissions
    set status = p_new_status,
        reviewed_by = v_reviewed_by,
        reviewed_at = v_reviewed_at
    where id = p_id;

  insert into public.audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, summary, request_id, metadata)
  values (
    p_actor_id,
    coalesce(p_actor_email, ''),
    coalesce(p_actor_role, ''),
    v_action,
    'contact_submission',
    p_id::text,
    coalesce(nullif(p_summary, ''), 'Contact submission ' || p_id::text || ' moved from ' || v_prev || ' to ' || p_new_status || '.'),
    coalesce(p_request_id, ''),
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('previousStatus', v_prev, 'newStatus', p_new_status)
  );

  select * into v_row from public.contact_submissions where id = p_id;

  return jsonb_build_object(
    'previousStatus', v_prev,
    'submission', jsonb_build_object(
      'id', v_row.id,
      'referenceId', v_row.reference_id,
      'fullName', v_row.full_name,
      'email', v_row.email,
      'organizationName', v_row.organization_name,
      'topic', v_row.topic,
      'country', v_row.country,
      'message', v_row.message,
      'status', v_row.status,
      'reviewedBy', v_row.reviewed_by,
      'reviewedAt', v_row.reviewed_at,
      'createdAt', v_row.created_at,
      'updatedAt', v_row.updated_at
    )
  );
end;
$$;

revoke all on function public.review_contact_submission(uuid, text, timestamptz, uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.review_contact_submission(uuid, text, timestamptz, uuid, text, text, text, text, jsonb) to service_role;

-- 2. Bounded purge helper for expired rate-limit rows.
create or replace function public.purge_expired_contact_rate_limits()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  delete from public.contact_rate_limits where expires_at < now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.purge_expired_contact_rate_limits() from public, anon, authenticated;
grant execute on function public.purge_expired_contact_rate_limits() to service_role;

-- 3. Schedule daily purge via pg_cron (idempotent). Retention policy: expired rows only; active windows never deleted.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-contact-rate-limits') then
    perform cron.unschedule('purge-contact-rate-limits');
  end if;
  perform cron.schedule('purge-contact-rate-limits', '17 3 * * *', 'select public.purge_expired_contact_rate_limits();');
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end;
$$;
