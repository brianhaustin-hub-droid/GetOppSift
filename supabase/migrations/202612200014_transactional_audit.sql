-- Additive migration: transactional audit support and server-side audit log search.
-- Sensitive governance mutations and their mandatory audit event commit in one
-- database function call (one transaction). If the audit insert fails, the
-- business mutation rolls back. audit_logs remains append-only and writable
-- only by service_role.

create or replace function public.audited_mutation(
  p_mutations jsonb,
  p_audit jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m jsonb;
  v_op text;
  v_table text;
  v_id text;
  v_patch jsonb;
  v_row jsonb;
  v_where jsonb;
  v_allowed text[];
  v_where_allowed text[];
  v_sets text[];
  v_wheres text[];
  v_cols text[];
  v_vals text[];
  v_key text;
  v_val jsonb;
  v_sql text;
  v_count integer;
begin
  if p_audit is null or jsonb_typeof(p_audit) <> 'object' then
    raise exception 'audited_mutation requires an audit payload';
  end if;
  if p_audit->>'action' is null or length(trim(p_audit->>'action')) = 0 then
    raise exception 'audited_mutation requires a non-empty audit action';
  end if;
  if p_mutations is null or jsonb_typeof(p_mutations) <> 'array' or jsonb_array_length(p_mutations) = 0 then
    raise exception 'audited_mutation requires at least one mutation';
  end if;

  for m in select value from jsonb_array_elements(p_mutations) loop
    if jsonb_typeof(m) <> 'object' then
      raise exception 'audited_mutation: each mutation must be an object';
    end if;
    v_op := coalesce(m->>'op', '');
    v_table := coalesce(m->>'table', '');
    v_id := coalesce(m->>'id', '');
    v_patch := coalesce(m->'patch', '{}'::jsonb);
    v_row := coalesce(m->'row', '{}'::jsonb);
    v_where := coalesce(m->'where', '{}'::jsonb);

    if v_op = 'insert' then
      if v_table = 'user_roles' then
        v_allowed := array['user_id', 'role', 'granted_by'];
      elsif v_table = 'account_status_events' then
        v_allowed := array['user_id', 'actor_id', 'previous_status', 'new_status', 'reason', 'organization_id'];
      elsif v_table = 'organization_status_events' then
        v_allowed := array['organization_id', 'actor_id', 'previous_status', 'new_status', 'reason'];
      else
        raise exception 'audited_mutation: insert is not allowed for table %', v_table;
      end if;
      if jsonb_typeof(v_row) <> 'object' or v_row = '{}'::jsonb then
        raise exception 'audited_mutation: insert for % requires a non-empty row', v_table;
      end if;
      v_cols := array[]::text[];
      v_vals := array[]::text[];
      for v_key in select jsonb_object_keys(v_row) loop
        if not (v_key = any(v_allowed)) then
          raise exception 'audited_mutation: column % is not allowed for insert on %', v_key, v_table;
        end if;
        v_val := v_row -> v_key;
        v_cols := array_append(v_cols, format('%I', v_key));
        if v_val is null or v_val = 'null'::jsonb then
          v_vals := array_append(v_vals, 'NULL');
        else
          v_vals := array_append(v_vals, quote_literal(v_val #>> '{}'));
        end if;
      end loop;
      v_sql := format(
        'insert into public.%I (%s) values (%s)',
        v_table,
        array_to_string(v_cols, ', '),
        array_to_string(v_vals, ', ')
      );
      execute v_sql;

    elsif v_op = 'update' then
      if v_id = '' then
        raise exception 'audited_mutation: update on % requires an id', v_table;
      end if;
      if v_table = 'app_users' then
        v_allowed := array['account_status', 'suspended_at', 'suspended_by', 'suspension_reason', 'reactivated_at', 'reactivated_by', 'reactivation_reason', 'updated_at'];
        v_where_allowed := array['account_status'];
      elsif v_table = 'organizations' then
        v_allowed := array['status', 'suspended_at', 'suspended_by', 'suspension_reason', 'reactivated_at', 'reactivated_by', 'reactivation_reason', 'verification_status', 'updated_at'];
        v_where_allowed := array['status', 'verification_status'];
      elsif v_table = 'organization_members' then
        v_allowed := array['role', 'status', 'updated_at'];
        v_where_allowed := array['role', 'status'];
      elsif v_table = 'assessments' then
        v_allowed := array['status', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'assessment_results' then
        v_allowed := array['status', 'official_outcome_label', 'feedback', 'score_released', 'retake_eligible', 'evaluated_at', 'reviewed_by', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'assessment_attempts' then
        v_allowed := array['status', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'disputes' then
        v_allowed := array['status', 'resolution_notes', 'resolved_by', 'resolved_at', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'payouts' then
        v_allowed := array['status', 'status_note', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'contributor_linkedin_verifications' then
        v_allowed := array['status', 'reviewer_feedback', 'reviewed_at', 'updated_at'];
        v_where_allowed := array['status'];
      elsif v_table = 'contributor_identity_verifications' then
        v_allowed := array['status', 'reviewer_message', 'last_updated_at', 'updated_at'];
        v_where_allowed := array['status'];
      else
        raise exception 'audited_mutation: update is not allowed for table %', v_table;
      end if;
      if jsonb_typeof(v_patch) <> 'object' or v_patch = '{}'::jsonb then
        raise exception 'audited_mutation: update on % requires a non-empty patch', v_table;
      end if;
      if jsonb_typeof(v_where) <> 'object' then
        raise exception 'audited_mutation: where clause must be an object';
      end if;
      v_sets := array[]::text[];
      for v_key in select jsonb_object_keys(v_patch) loop
        if not (v_key = any(v_allowed)) then
          raise exception 'audited_mutation: column % is not allowed for update on %', v_key, v_table;
        end if;
        v_val := v_patch -> v_key;
        if v_val is null or v_val = 'null'::jsonb then
          v_sets := array_append(v_sets, format('%I = NULL', v_key));
        else
          v_sets := array_append(v_sets, format('%I = %s', v_key, quote_literal(v_val #>> '{}')));
        end if;
      end loop;
      v_wheres := array[format('%I = %s', 'id', quote_literal(v_id))];
      for v_key in select jsonb_object_keys(v_where) loop
        if not (v_key = any(v_where_allowed)) then
          raise exception 'audited_mutation: where column % is not allowed for %', v_key, v_table;
        end if;
        v_val := v_where -> v_key;
        if v_val is null or v_val = 'null'::jsonb then
          v_wheres := array_append(v_wheres, format('%I is null', v_key));
        else
          v_wheres := array_append(v_wheres, format('%I = %s', v_key, quote_literal(v_val #>> '{}')));
        end if;
      end loop;
      v_sql := format(
        'update public.%I set %s where %s',
        v_table,
        array_to_string(v_sets, ', '),
        array_to_string(v_wheres, ' and ')
      );
      execute v_sql;
      get diagnostics v_count = row_count;
      if v_count <> 1 then
        raise exception 'audited_mutation: update on % matched % rows', v_table, v_count;
      end if;

    elsif v_op = 'delete' then
      if v_table not in ('user_roles', 'organization_members') then
        raise exception 'audited_mutation: delete is not allowed for table %', v_table;
      end if;
      if v_id = '' then
        raise exception 'audited_mutation: delete on % requires an id', v_table;
      end if;
      v_sql := format('delete from public.%I where id = %s', v_table, quote_literal(v_id));
      execute v_sql;
      get diagnostics v_count = row_count;
      if v_count <> 1 then
        raise exception 'audited_mutation: delete on % matched % rows', v_table, v_count;
      end if;

    else
      raise exception 'audited_mutation: unsupported operation %', v_op;
    end if;
  end loop;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    actor_role,
    action,
    target_type,
    target_id,
    summary,
    request_id,
    metadata
  ) values (
    nullif(coalesce(p_audit->>'actor_id', ''), '')::uuid,
    coalesce(p_audit->>'actor_email', ''),
    coalesce(p_audit->>'actor_role', ''),
    p_audit->>'action',
    coalesce(p_audit->>'target_type', ''),
    coalesce(p_audit->>'target_id', ''),
    coalesce(p_audit->>'summary', ''),
    coalesce(p_audit->>'request_id', ''),
    case when jsonb_typeof(p_audit->'metadata') = 'object' then p_audit->'metadata' else '{}'::jsonb end
  );
end;
$$;

revoke all on function public.audited_mutation(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.audited_mutation(jsonb, jsonb) to service_role;

create or replace function public.search_audit_logs(
  p_q text default null,
  p_action text default null,
  p_actor text default null,
  p_target text default null,
  p_target_type text default null,
  p_organization_id text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
) returns table (
  id uuid,
  actor_id uuid,
  actor_email text,
  actor_role text,
  action text,
  target_type text,
  target_id text,
  summary text,
  request_id text,
  metadata jsonb,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with filtered as (
    select l.*
    from public.audit_logs l
    where (p_q is null or p_q = ''
        or l.summary ilike '%' || p_q || '%'
        or l.action ilike '%' || p_q || '%'
        or l.actor_email ilike '%' || p_q || '%'
        or l.target_id ilike '%' || p_q || '%'
        or l.request_id ilike '%' || p_q || '%')
      and (p_action is null or p_action = '' or l.action = p_action)
      and (p_actor is null or p_actor = ''
        or l.actor_email ilike '%' || p_actor || '%'
        or l.actor_id::text = p_actor)
      and (p_target is null or p_target = '' or l.target_id ilike '%' || p_target || '%')
      and (p_target_type is null or p_target_type = '' or l.target_type = p_target_type)
      and (p_organization_id is null or p_organization_id = ''
        or l.target_id = p_organization_id
        or l.metadata->>'organizationId' = p_organization_id)
      and (p_from is null or l.created_at >= p_from)
      and (p_to is null or l.created_at <= p_to)
  ),
  counted as (
    select count(*)::bigint as n from filtered
  )
  select
    f.id,
    f.actor_id,
    f.actor_email,
    f.actor_role,
    f.action,
    f.target_type,
    f.target_id,
    f.summary,
    f.request_id,
    f.metadata,
    f.created_at,
    c.n as total_count
  from filtered f
  cross join counted c
  order by f.created_at desc, f.id desc
  limit greatest(1, least(coalesce(p_limit, 25), 100))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_audit_logs(text, text, text, text, text, text, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.search_audit_logs(text, text, text, text, text, text, timestamptz, timestamptz, integer, integer) to service_role;

comment on function public.audited_mutation(jsonb, jsonb) is
  'Applies whitelisted governance mutations and the mandatory audit event in one transaction.';
comment on function public.search_audit_logs(text, text, text, text, text, text, timestamptz, timestamptz, integer, integer) is
  'Server-side filtered and paginated audit log search for service_role only.';
