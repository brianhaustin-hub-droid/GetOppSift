-- OppSift Part 6.2 SQL security tests
-- Run against a LOCAL Supabase/PostgreSQL database after applying all migrations:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/security_hardening_test.sql
--
-- This file is intentionally transactional and rolls back all synthetic data.
-- It uses synthetic identities only. Do not run it against a production project.
--
-- The tests assume Supabase roles (anon, authenticated, service_role) and the
-- auth.users/auth.uid() schema used by Supabase local development.

begin;

-- -----------------------------------------------------------------------------
-- Synthetic fixtures (created as the migration/session role)
-- -----------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contributor.a@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Contributor A"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contributor.b@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Contributor B"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'company.a@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Company A Owner"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'company.b@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Company B Owner"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Administrator"}'::jsonb, now(), now());

update public.app_users set account_type = 'company'
where id in (
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004'
);

insert into public.user_roles (user_id, role)
values ('10000000-0000-4000-8000-000000000005', 'admin');

insert into public.organizations (id, name, is_synthetic)
values
  ('10000000-0000-4000-8000-000000000101', 'SYNTHETIC TEST COMPANY A', true),
  ('10000000-0000-4000-8000-000000000102', 'SYNTHETIC TEST COMPANY B', true);

insert into public.organization_members (organization_id, user_id, role, status)
values
  ('10000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000003', 'owner', 'active'),
  ('10000000-0000-4000-8000-000000000102', '10000000-0000-4000-8000-000000000004', 'owner', 'active');

insert into public.contributor_profiles (
  user_id, slug, visibility, full_name, legal_name, country, headline, is_synthetic
)
values (
  '10000000-0000-4000-8000-000000000001',
  'synthetic-public-contributor-a',
  'public',
  'Synthetic Contributor A',
  'PRIVATE LEGAL NAME A',
  'Testland',
  'Synthetic public headline',
  false
);

insert into public.assessments (id, title, status)
values ('10000000-0000-4000-8000-000000000200', 'Synthetic Security Assessment', 'published');

insert into public.assessment_questions (
  id, assessment_id, prompt, rubric_notes, status, payload
)
values (
  '10000000-0000-4000-8000-000000000210',
  '10000000-0000-4000-8000-000000000200',
  'Synthetic published question prompt',
  'CONFIDENTIAL RUBRIC NOTE',
  'published',
  '{"answer_key":"CONFIDENTIAL ANSWER KEY"}'::jsonb
);

insert into public.assessment_attempts (id, assessment_id, contributor_id, status)
values (
  '10000000-0000-4000-8000-000000000201',
  '10000000-0000-4000-8000-000000000200',
  '10000000-0000-4000-8000-000000000001',
  'in_progress'
);

insert into public.company_projects (id, organization_id, title, status)
values
  ('10000000-0000-4000-8000-000000000301', '10000000-0000-4000-8000-000000000102', 'Synthetic Company B Project', 'active'),
  ('10000000-0000-4000-8000-000000000304', '10000000-0000-4000-8000-000000000101', 'Synthetic Company A Project', 'active');

insert into public.tasks (id, project_id, title)
values
  ('10000000-0000-4000-8000-000000000302', '10000000-0000-4000-8000-000000000102', 'Synthetic Unauthorized Task'),
  ('10000000-0000-4000-8000-000000000305', '10000000-0000-4000-8000-000000000304', 'Synthetic Assigned Task');

insert into public.task_submissions (
  id, task_id, project_id, contributor_id, submission_reference, status, response_payload
)
values (
  '10000000-0000-4000-8000-000000000401',
  '10000000-0000-4000-8000-000000000305',
  '10000000-0000-4000-8000-000000000304',
  '10000000-0000-4000-8000-000000000001',
  'SYNTHETIC-SUB-A',
  'submitted',
  '{}'::jsonb
);

insert into public.time_sessions (id, contributor_id, project_id, task_id, state)
values (
  '10000000-0000-4000-8000-000000000501',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000304',
  '10000000-0000-4000-8000-000000000305',
  'submitted'
);

insert into public.earnings (
  id, contributor_id, project_id, source_type, source_reference_id, amount, status
)
values
  ('10000000-0000-4000-8000-000000000601', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000304', 'task_submission', 'SYNTHETIC-SUB-A', 10, 'submitted'),
  ('10000000-0000-4000-8000-000000000602', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000301', 'task_submission', 'SYNTHETIC-SUB-B', 20, 'submitted');

insert into public.payouts (id, contributor_id, reference, amount, status)
values ('10000000-0000-4000-8000-000000000603', '10000000-0000-4000-8000-000000000001', 'SYNTHETIC-PAYOUT-A', 10, 'pending');

insert into public.invoices (id, organization_id, invoice_number, amount, status)
values ('10000000-0000-4000-8000-000000000604', '10000000-0000-4000-8000-000000000101', 'SYNTHETIC-INV-A', 100, 'issued');

insert into public.notifications (id, recipient_user_id, title, summary, detail, read)
values ('10000000-0000-4000-8000-000000000701', '10000000-0000-4000-8000-000000000001', 'Original Synthetic Notification', 'Original summary', 'Original detail', false);

insert into public.support_tickets (
  id, contributor_id, reference_number, subject, status
)
values ('10000000-0000-4000-8000-000000000702', '10000000-0000-4000-8000-000000000001', 'SYNTHETIC-TICKET-A', 'Synthetic support ticket', 'submitted');

insert into public.disputes (
  id, reference, opened_by, summary, status
)
values ('10000000-0000-4000-8000-000000000703', 'SYNTHETIC-DISPUTE-A', '10000000-0000-4000-8000-000000000001', 'Synthetic dispute', 'open');

insert into public.audit_logs (id, actor_id, action, summary)
values ('10000000-0000-4000-8000-000000000801', '10000000-0000-4000-8000-000000000005', 'synthetic_audit_test', 'Synthetic audit log');

-- -----------------------------------------------------------------------------
-- Browser role tests
-- -----------------------------------------------------------------------------

set local role authenticated;

-- 1. Contributor A cannot promote their own account type.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.app_users
    set account_type = 'company'
    where id = '10000000-0000-4000-8000-000000000001';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor promoted account_type';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 2. Contributor A cannot change email verification or synthetic flags.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.app_users
    set email_verified = true, is_synthetic = true, onboarding_status = 'active'
    where id = '10000000-0000-4000-8000-000000000001';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor changed privileged account fields';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 3. Contributor B cannot insert verified badges, but can create a normal profile.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

  begin
    insert into public.contributor_profiles (
      user_id, slug, full_name, verified_badges
    )
    values (
      '10000000-0000-4000-8000-000000000002',
      'synthetic-private-contributor-b',
      'Synthetic Contributor B',
      '[{"id":"forged","label":"Forged badge","status":"verified"}]'::jsonb
    );
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor inserted forged verified badges';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  insert into public.contributor_profiles (
    user_id, slug, visibility, full_name, legal_name, headline
  )
  values (
    '10000000-0000-4000-8000-000000000002',
    'synthetic-private-contributor-b',
    'private',
    'Synthetic Contributor B',
    'PRIVATE LEGAL NAME B',
    'Editable headline'
  );

  update public.contributor_profiles
  set headline = 'Updated editable headline'
  where user_id = '10000000-0000-4000-8000-000000000002';

  update public.app_users
  set display_name = 'Updated Contributor B'
  where id = '10000000-0000-4000-8000-000000000002';
end $$;

-- 4. Contributor A cannot mark an assessment attempt passed or insert a result.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.assessment_attempts
    set status = 'passed'
    where id = '10000000-0000-4000-8000-000000000201';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor marked assessment passed';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.assessment_results (
      attempt_id, assessment_id, contributor_id, submission_reference, status
    )
    values (
      '10000000-0000-4000-8000-000000000201',
      '10000000-0000-4000-8000-000000000200',
      '10000000-0000-4000-8000-000000000001',
      'SYNTHETIC-FORGED-RESULT',
      'passed'
    );
    raise exception 'TEST_FAILED: contributor inserted assessment result';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 5. Contributor A cannot assign themselves to an unauthorized task.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    insert into public.task_assignments (task_id, contributor_id, status)
    values (
      '10000000-0000-4000-8000-000000000302',
      '10000000-0000-4000-8000-000000000001',
      'approved'
    );
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor self-assigned unauthorized task';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 6. Contributor A cannot change reviewer feedback or review status.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.task_submissions
    set reviewer_feedback = 'forged feedback', status = 'approved'
    where id = '10000000-0000-4000-8000-000000000401';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor changed reviewer feedback/status';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 7. Contributor A cannot approve their own time or write approved seconds.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.time_sessions
    set state = 'approved', approved_seconds = 99999
    where id = '10000000-0000-4000-8000-000000000501';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor approved own time';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.time_sessions (contributor_id, project_id, state, approved_seconds)
    values (
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000304',
      'approved',
      99999
    );
    raise exception 'TEST_FAILED: contributor inserted approved time session';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 8. Notification recipient may only change the read flag.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.notifications
    set title = 'Tampered notification'
    where id = '10000000-0000-4000-8000-000000000701';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: recipient changed notification title';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  update public.notifications
  set read = true
  where id = '10000000-0000-4000-8000-000000000701';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'TEST_FAILED: recipient could not mark notification read';
  end if;
end $$;

-- 9. Support ticket owner cannot resolve a ticket or forge response content.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  begin
    update public.support_tickets
    set status = 'resolved'
    where id = '10000000-0000-4000-8000-000000000702';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: ticket owner resolved their own ticket';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.support_tickets (
      contributor_id, reference_number, subject, status
    )
    values (
      '10000000-0000-4000-8000-000000000001',
      'SYNTHETIC-FORGED-TICKET',
      'Forged resolved ticket',
      'resolved'
    );
    raise exception 'TEST_FAILED: ticket owner inserted a resolved ticket';
  exception
    when insufficient_privilege then null;
  end;

  -- Disputes can be opened, but not created already closed.
  begin
    insert into public.disputes (reference, opened_by, summary, status)
    values ('SYNTHETIC-FORGED-DISPUTE', '10000000-0000-4000-8000-000000000001', 'Forged closed', 'closed');
    raise exception 'TEST_FAILED: contributor inserted a closed dispute';
  exception
    when insufficient_privilege then null;
  end;

  insert into public.disputes (reference, opened_by, summary, status)
  values ('SYNTHETIC-OPEN-DISPUTE', '10000000-0000-4000-8000-000000000001', 'Legitimate open dispute', 'open');
end $$;

-- 10. Contributor A cannot read Contributor B's private profile.
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

  if (select count(*) from public.contributor_profiles where user_id = '10000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'TEST_FAILED: Contributor A read Contributor B private profile';
  end if;

  if (select count(*) from public.public_contributor_profiles where slug = 'synthetic-private-contributor-b') <> 0 then
    raise exception 'TEST_FAILED: private profile exposed through public view';
  end if;

  if (select count(*) from public.public_contributor_profiles where slug = 'synthetic-public-contributor-a') <> 1 then
    raise exception 'TEST_FAILED: public profile missing from restricted public view';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'public_contributor_profiles'
      and column_name in ('legal_name', 'user_id', 'onboarding_completed', 'consent_accepted_at', 'profile_views_count', 'is_synthetic')
  ) then
    raise exception 'TEST_FAILED: public contributor view exposes private columns';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'public_assessment_questions'
      and column_name in ('rubric_notes', 'payload')
  ) then
    raise exception 'TEST_FAILED: public assessment view exposes rubric or answer payload';
  end if;

  if (select count(*) from public.public_assessment_questions where id = '10000000-0000-4000-8000-000000000210') <> 1 then
    raise exception 'TEST_FAILED: published assessment question missing from safe view';
  end if;
end $$;

-- 11. Company A cannot read or edit Company B's project.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

  if (select count(*) from public.company_projects where id = '10000000-0000-4000-8000-000000000301') <> 0 then
    raise exception 'TEST_FAILED: Company A read Company B project';
  end if;

  begin
    update public.company_projects
    set title = 'Cross-tenant overwrite'
    where id = '10000000-0000-4000-8000-000000000301';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: Company A updated Company B project';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
  if (select count(*) from public.company_projects where id = '10000000-0000-4000-8000-000000000301') <> 1 then
    raise exception 'TEST_FAILED: Company B could not read its own project';
  end if;
end $$;

-- 12. Unauthorized organization membership access and self-assignment are denied.
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

  if (select count(*) from public.organizations where id = '10000000-0000-4000-8000-000000000102') <> 0 then
    raise exception 'TEST_FAILED: Company A read Company B organization';
  end if;

  if (select count(*) from public.organization_members where organization_id = '10000000-0000-4000-8000-000000000102') <> 0 then
    raise exception 'TEST_FAILED: Company A read Company B membership';
  end if;

  begin
    insert into public.organization_members (organization_id, user_id, role, status)
    values (
      '10000000-0000-4000-8000-000000000102',
      '10000000-0000-4000-8000-000000000003',
      'owner',
      'active'
    );
    raise exception 'TEST_FAILED: Company A added itself to Company B';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 13. Financial records cannot be modified or read across contributors.
do $$
declare
  v_rows integer;
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

  if (select count(*) from public.earnings where id = '10000000-0000-4000-8000-000000000601') <> 1 then
    raise exception 'TEST_FAILED: contributor could not read own earnings';
  end if;

  if (select count(*) from public.earnings where id = '10000000-0000-4000-8000-000000000602') <> 0 then
    raise exception 'TEST_FAILED: contributor read another contributor earnings';
  end if;

  begin
    update public.earnings
    set amount = 99999
    where id = '10000000-0000-4000-8000-000000000601';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor modified earnings';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.earnings
    where id = '10000000-0000-4000-8000-000000000601';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: contributor deleted earnings';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
  begin
    update public.invoices
    set amount = 1
    where id = '10000000-0000-4000-8000-000000000604';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'TEST_FAILED: company modified invoice';
    end if;
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 14. Audit logs cannot be modified by admin browser role or service role.
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated"}', true);

  if (select count(*) from public.audit_logs where id = '10000000-0000-4000-8000-000000000801') <> 1 then
    raise exception 'TEST_FAILED: admin could not read audit log';
  end if;

  begin
    update public.audit_logs
    set summary = 'tampered'
    where id = '10000000-0000-4000-8000-000000000801';
    raise exception 'TEST_FAILED: admin updated audit log';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.audit_logs
    where id = '10000000-0000-4000-8000-000000000801';
    raise exception 'TEST_FAILED: admin deleted audit log';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role service_role;

do $$
begin
  -- Service role can append an audit record.
  insert into public.audit_logs (action, summary)
  values ('synthetic_append_test', 'Appended by service role');

  begin
    update public.audit_logs
    set summary = 'tampered by service role'
    where id = '10000000-0000-4000-8000-000000000801';
    raise exception 'TEST_FAILED: service role updated audit log';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.audit_logs
    where id = '10000000-0000-4000-8000-000000000801';
    raise exception 'TEST_FAILED: service role deleted audit log';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- 15. Financial/business history cannot be deleted through parent cascades.
do $$
begin
  begin
    delete from public.app_users where id = '10000000-0000-4000-8000-000000000001';
    raise exception 'TEST_FAILED: service role deleted contributor with financial history';
  exception
    when foreign_key_violation then null;
  end;

  begin
    delete from public.company_projects where id = '10000000-0000-4000-8000-000000000304';
    raise exception 'TEST_FAILED: service role deleted project with financial history';
  exception
    when foreign_key_violation then null;
  end;

  begin
    delete from public.organizations where id = '10000000-0000-4000-8000-000000000101';
    raise exception 'TEST_FAILED: service role deleted organization with invoices/projects';
  exception
    when foreign_key_violation then null;
  end;
end $$;

-- 16. Anonymous callers cannot execute private database functions or read tables.
reset role;
set local role anon;

do $$
begin
  begin
    perform public.is_admin();
    raise exception 'TEST_FAILED: anon executed is_admin()';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.is_project_org_member('10000000-0000-4000-8000-000000000101');
    raise exception 'TEST_FAILED: anon executed is_project_org_member()';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.app_users;
    raise exception 'TEST_FAILED: anon read app_users';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform count(*) from public.public_contributor_profiles;
    raise exception 'TEST_FAILED: anon read public contributor view';
  exception
    when insufficient_privilege then null;
  end;
end $$;

reset role;

-- -----------------------------------------------------------------------------
-- Final assertions as the migration/session role (bypasses RLS)
-- -----------------------------------------------------------------------------

do $$
begin
  if (select account_type from public.app_users where id = '10000000-0000-4000-8000-000000000001') <> 'contributor' then
    raise exception 'TEST_FAILED: account_type changed';
  end if;
  if (select email_verified from public.app_users where id = '10000000-0000-4000-8000-000000000001') then
    raise exception 'TEST_FAILED: email_verified changed';
  end if;
  if (select status from public.assessment_attempts where id = '10000000-0000-4000-8000-000000000201') <> 'in_progress' then
    raise exception 'TEST_FAILED: assessment status changed';
  end if;
  if (select status from public.task_submissions where id = '10000000-0000-4000-8000-000000000401') <> 'submitted' then
    raise exception 'TEST_FAILED: submission status changed';
  end if;
  if (select count(*) from public.task_assignments where task_id = '10000000-0000-4000-8000-000000000302' and contributor_id = '10000000-0000-4000-8000-000000000001') <> 0 then
    raise exception 'TEST_FAILED: unauthorized task assignment exists';
  end if;
  if (select state from public.time_sessions where id = '10000000-0000-4000-8000-000000000501') <> 'submitted' then
    raise exception 'TEST_FAILED: time session state changed';
  end if;
  if (select title from public.notifications where id = '10000000-0000-4000-8000-000000000701') <> 'Original Synthetic Notification' then
    raise exception 'TEST_FAILED: notification content changed';
  end if;
  if (select read from public.notifications where id = '10000000-0000-4000-8000-000000000701') is not true then
    raise exception 'TEST_FAILED: notification read state was not updated';
  end if;
  if (select amount from public.earnings where id = '10000000-0000-4000-8000-000000000601') <> 10 then
    raise exception 'TEST_FAILED: earnings amount changed';
  end if;
  if (select summary from public.audit_logs where id = '10000000-0000-4000-8000-000000000801') <> 'Synthetic audit log' then
    raise exception 'TEST_FAILED: audit log changed';
  end if;
end $$;

rollback;
