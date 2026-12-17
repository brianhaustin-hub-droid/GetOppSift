-- OppSift Part 6.2/6.3 pgTAP security tests
--
-- Run against a LOCAL Supabase database after applying all migrations:
--   supabase db reset
--   supabase test db supabase/tests/security_hardening_test.sql
--
-- Synthetic data only. Every test file runs in a rolled-back transaction.
-- Tests switch PostgreSQL roles and JWT claims; policy-definition scans alone
-- are not treated as authorization proof.

begin;

select plan(106);

-- =============================================================================
-- Synthetic fixtures (created as the migration/session role, bypassing RLS)
-- =============================================================================

insert into auth.users (
  id, instance_id, aud, role, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contributor.a@example.test', null, '{}'::jsonb, '{"full_name":"Synthetic Contributor A"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'contributor.b@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Contributor B"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'company.a@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Company A Owner"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'company.b@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Company B Owner"}'::jsonb, now(), now()),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@example.test', now(), '{}'::jsonb, '{"full_name":"Synthetic Administrator"}'::jsonb, now(), now());

-- Trusted fixture setup (migration/session role). Service role is tested below
-- for runtime access; fixture setup uses the trusted migration role.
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
  ('10000000-0000-4000-8000-000000000302', '10000000-0000-4000-8000-000000000301', 'Synthetic Unauthorized Task'),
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

-- =============================================================================
-- 0. Seed, auth provisioning, function ownership, search_path and grants
-- =============================================================================

select is(
  (select count(*)::int from public.platform_settings where id = 'global'),
  1,
  'seed: platform settings loaded after db reset'
);

select is(
  (select count(*)::int from public.organizations where id = '00000000-0000-4000-8000-000000000001'),
  1,
  'seed: synthetic demo organization loaded after db reset'
);

select is(
  (select count(*)::int from public.managed_pilots where id = '00000000-0000-4000-8000-000000000101'),
  1,
  'seed: synthetic managed pilot loaded after db reset'
);

select is(
  (select count(*)::int from public.app_users where id in (
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000005'
  )),
  5,
  'auth provisioning trigger created five app_users rows'
);

select is(
  (select display_name from public.app_users where id = '10000000-0000-4000-8000-000000000001'),
  'Synthetic Contributor A',
  'auth provisioning trigger populated display name'
);

select is(
  (select account_type from public.app_users where id = '10000000-0000-4000-8000-000000000005'),
  'contributor',
  'auth provisioning trigger creates contributor account only'
);

select is(
  (select count(*)::int from public.user_roles where user_id = '10000000-0000-4000-8000-000000000001'),
  0,
  'auth provisioning trigger grants no administrator role'
);

select ok(
  (select prosecdef from pg_proc where oid = 'public.handle_new_auth_user()'::regprocedure),
  'handle_new_auth_user is SECURITY DEFINER'
);

select ok(
  (select not prosecdef from pg_proc where oid = 'public.guard_app_users_privileged_columns()'::regprocedure),
  'app_users guard trigger is SECURITY INVOKER'
);

select ok(
  (select not prosecdef from pg_proc where oid = 'public.guard_contributor_profile_columns()'::regprocedure),
  'contributor profile guard trigger is SECURITY INVOKER'
);

select ok(
  (select not prosecdef from pg_proc where oid = 'public.prevent_audit_log_mutation()'::regprocedure),
  'audit mutation trigger is SECURITY INVOKER'
);

select ok(
  (select proconfig::text like '%search_path=%' from pg_proc where oid = 'public.is_admin()'::regprocedure),
  'is_admin pins search_path'
);

select ok(
  (select proconfig::text like '%search_path=%' from pg_proc where oid = 'public.guard_app_users_privileged_columns()'::regprocedure),
  'app_users guard trigger pins search_path'
);

select ok(
  (select proconfig::text like '%search_path=%' from pg_proc where oid = 'public.handle_new_auth_user()'::regprocedure),
  'auth provisioning function pins search_path'
);

select ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_roles r on r.oid = p.proowner
    where n.nspname = 'public'
      and p.prosecdef
      and not (r.rolsuper or r.rolname in ('postgres', 'supabase_admin'))
  ),
  'all SECURITY DEFINER functions have a trusted owner'
);

select ok(
  not has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon cannot execute is_admin'
);

select ok(
  has_function_privilege('authenticated', 'public.is_admin()', 'execute'),
  'authenticated can execute RLS helper is_admin'
);

select ok(
  not has_function_privilege('service_role', 'public.is_admin()', 'execute'),
  'service_role has no direct execute grant on RLS helper'
);

select ok(
  not has_function_privilege('authenticated', 'public.handle_new_auth_user()', 'execute'),
  'authenticated cannot call auth trigger function directly'
);

select ok(
  not has_function_privilege('authenticated', 'public.guard_app_users_privileged_columns()', 'execute'),
  'authenticated cannot call app_users guard directly'
);

select ok(
  not has_function_privilege('authenticated', 'public.prevent_audit_log_mutation()', 'execute'),
  'authenticated cannot call audit mutation trigger directly'
);

select ok(
  not exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) a
    where n.nspname = 'public'
      and d.defaclrole = 'postgres'::regrole
      and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
  ),
  'no broad default privileges for anon or authenticated on objects created by postgres'
);

-- =============================================================================
-- 1-10. Browser contributor tests (role authenticated + JWT claims)
-- =============================================================================

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';

-- 1. Self-promotion and privileged account field protection.
select throws_ok(
  $$ update public.app_users set display_name = 'Synthetic Contributor A', account_type = 'company'
     where id = '10000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'Contributor A cannot promote own account_type'
);

select throws_ok(
  $$ update public.app_users set display_name = 'Synthetic Contributor A', email_verified = true
     where id = '10000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'Contributor A cannot change own email_verified'
);

select throws_ok(
  $$ update public.app_users set display_name = 'Synthetic Contributor A', is_synthetic = true
     where id = '10000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'Contributor A cannot change own is_synthetic flag'
);

select lives_ok(
  $$ update public.app_users set display_name = 'Updated Contributor A'
     where id = '10000000-0000-4000-8000-000000000001' $$,
  'Contributor A can update own editable display_name'
);

-- 2. Contributor B cannot forge badges, but can create and edit a normal profile.
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ insert into public.contributor_profiles (
       user_id, slug, full_name, verified_badges
     )
     values (
       '10000000-0000-4000-8000-000000000002',
       'synthetic-private-contributor-b',
       'Synthetic Contributor B',
       '[{"id":"forged","label":"Forged badge","status":"verified"}]'::jsonb
     ) $$,
  '42501',
  'Verified badges and internal profile counters can only be set by the server.',
  'Contributor B cannot insert forged verified badges'
);

select lives_ok(
  $$ insert into public.contributor_profiles (
       user_id, slug, visibility, full_name, legal_name, headline
     )
     values (
       '10000000-0000-4000-8000-000000000002',
       'synthetic-private-contributor-b',
       'private',
       'Synthetic Contributor B',
       'PRIVATE LEGAL NAME B',
       'Editable headline'
     ) $$,
  'Contributor B can create own normal profile'
);

select lives_ok(
  $$ update public.contributor_profiles
     set headline = 'Updated editable headline'
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  'Contributor B can update own editable profile fields'
);

select throws_ok(
  $$ update public.contributor_profiles
     set verified_badges = '[{"id":"forged"}]'::jsonb
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  '42501',
  'Verified badges and internal profile counters can only be changed by the server.',
  'Contributor B cannot update own verified_badges'
);

select throws_ok(
  $$ update public.contributor_profiles
     set profile_views_count = 999
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  '42501',
  'Verified badges and internal profile counters can only be changed by the server.',
  'Contributor B cannot set own profile_views_count'
);

select lives_ok(
  $$ update public.app_users set display_name = 'Updated Contributor B'
     where id = '10000000-0000-4000-8000-000000000002' $$,
  'Contributor B can update own editable app_users display_name'
);

-- 3-9. Contributor A browser writes.
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ update public.assessment_attempts set status = 'passed'
     where id = '10000000-0000-4000-8000-000000000201' $$,
  '42501',
  null,
  'Contributor A cannot mark own assessment attempt passed'
);

select throws_ok(
  $$ insert into public.assessment_results (
       attempt_id, assessment_id, contributor_id, submission_reference, status
     )
     values (
       '10000000-0000-4000-8000-000000000201',
       '10000000-0000-4000-8000-000000000200',
       '10000000-0000-4000-8000-000000000001',
       'SYNTHETIC-FORGED-RESULT',
       'passed'
     ) $$,
  '42501',
  null,
  'Contributor A cannot insert own assessment result'
);

select throws_ok(
  $$ insert into public.task_assignments (task_id, contributor_id, status)
     values (
       '10000000-0000-4000-8000-000000000302',
       '10000000-0000-4000-8000-000000000001',
       'approved'
     ) $$,
  '42501',
  null,
  'Contributor A cannot self-assign unauthorized task'
);

select throws_ok(
  $$ update public.task_submissions
     set reviewer_feedback = 'forged feedback', status = 'approved'
     where id = '10000000-0000-4000-8000-000000000401' $$,
  '42501',
  null,
  'Contributor A cannot change submission reviewer feedback or status'
);

select throws_ok(
  $$ update public.time_sessions
     set state = 'approved', approved_seconds = 99999
     where id = '10000000-0000-4000-8000-000000000501' $$,
  '42501',
  null,
  'Contributor A cannot approve own time session'
);

select throws_ok(
  $$ insert into public.time_sessions (contributor_id, project_id, state, approved_seconds)
     values (
       '10000000-0000-4000-8000-000000000001',
       '10000000-0000-4000-8000-000000000304',
       'approved',
       99999
     ) $$,
  '42501',
  null,
  'Contributor A cannot insert approved time session'
);

select throws_ok(
  $$ update public.notifications set title = 'Tampered notification'
     where id = '10000000-0000-4000-8000-000000000701' $$,
  '42501',
  null,
  'Notification recipient cannot change title'
);

select lives_ok(
  $$ update public.notifications set read = true
     where id = '10000000-0000-4000-8000-000000000701' $$,
  'Notification recipient can mark own notification read'
);

select throws_ok(
  $$ update public.support_tickets set status = 'resolved'
     where id = '10000000-0000-4000-8000-000000000702' $$,
  '42501',
  null,
  'Ticket owner cannot resolve own ticket'
);

select throws_ok(
  $$ insert into public.support_tickets (
       contributor_id, reference_number, subject, status
     )
     values (
       '10000000-0000-4000-8000-000000000001',
       'SYNTHETIC-FORGED-TICKET',
       'Forged resolved ticket',
       'resolved'
     ) $$,
  '42501',
  null,
  'Ticket owner cannot insert a pre-resolved ticket'
);

select lives_ok(
  $$ insert into public.support_tickets (
       contributor_id, reference_number, subject, status
     )
     values (
       '10000000-0000-4000-8000-000000000001',
       'SYNTHETIC-OPEN-TICKET',
       'Legitimate submitted ticket',
       'submitted'
     ) $$,
  'Ticket owner can insert a normal submitted ticket'
);

select throws_ok(
  $$ insert into public.disputes (reference, opened_by, summary, status)
     values (
       'SYNTHETIC-FORGED-DISPUTE',
       '10000000-0000-4000-8000-000000000001',
       'Forged closed dispute',
       'closed'
     ) $$,
  '42501',
  null,
  'Contributor cannot insert a closed dispute'
);

select lives_ok(
  $$ insert into public.disputes (reference, opened_by, summary, status)
     values (
       'SYNTHETIC-OPEN-DISPUTE',
       '10000000-0000-4000-8000-000000000001',
       'Legitimate open dispute',
       'open'
     ) $$,
  'Contributor can open a new dispute'
);

-- 10. Profile privacy, public projection views and assessment content.
select is(
  (select count(*)::int from public.contributor_profiles where user_id = '10000000-0000-4000-8000-000000000001'),
  1,
  'Contributor A can read own profile'
);

select is(
  (select count(*)::int from public.contributor_profiles where user_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Contributor A cannot read Contributor B private profile'
);

select is(
  (select count(*)::int from public.public_contributor_profiles where slug = 'synthetic-private-contributor-b'),
  0,
  'private profile is not exposed through public contributor view'
);

select is(
  (select count(*)::int from public.public_contributor_profiles where slug = 'synthetic-public-contributor-a'),
  1,
  'public profile is exposed through restricted contributor view'
);

select is_empty(
  $$ select column_name
     from information_schema.columns
     where table_schema = 'public'
       and table_name = 'public_contributor_profiles'
       and column_name in (
         'legal_name', 'user_id', 'onboarding_completed', 'onboarding_completed_at',
         'consent_accepted_at', 'profile_views_count', 'is_synthetic'
       ) $$,
  'public contributor view excludes private columns'
);

select is_empty(
  $$ select column_name
     from information_schema.columns
     where table_schema = 'public'
       and table_name = 'public_assessment_questions'
       and column_name in ('rubric_notes', 'payload') $$,
  'public assessment view excludes rubric_notes and payload'
);

select is(
  (select count(*)::int from public.public_assessment_questions where id = '10000000-0000-4000-8000-000000000210'),
  1,
  'published assessment question is exposed through restricted view'
);

select is(
  (select count(*)::int from public.assessment_questions where id = '10000000-0000-4000-8000-000000000210'),
  0,
  'base assessment_questions table is not readable by non-admin contributor'
);

select throws_ok(
  $$ select rubric_notes from public.public_assessment_questions
     where id = '10000000-0000-4000-8000-000000000210' $$,
  '42703',
  null,
  'public assessment view does not expose rubric_notes column'
);

select throws_ok(
  $$ select payload from public.public_assessment_questions
     where id = '10000000-0000-4000-8000-000000000210' $$,
  '42703',
  null,
  'public assessment view does not expose payload column'
);

-- 13. Financial record access and writes.
select is(
  (select count(*)::int from public.earnings where id = '10000000-0000-4000-8000-000000000601'),
  1,
  'Contributor A can read own earnings'
);

select is(
  (select count(*)::int from public.earnings where id = '10000000-0000-4000-8000-000000000602'),
  0,
  'Contributor A cannot read Contributor B earnings'
);

select throws_ok(
  $$ update public.earnings set amount = 99999
     where id = '10000000-0000-4000-8000-000000000601' $$,
  '42501',
  null,
  'Contributor A cannot modify own earnings'
);

select throws_ok(
  $$ delete from public.earnings
     where id = '10000000-0000-4000-8000-000000000601' $$,
  '42501',
  null,
  'Contributor A cannot delete own earnings'
);

-- =============================================================================
-- 11-12. Company A and Company B tenant isolation tests
-- =============================================================================

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}';

select is(
  (select count(*)::int from public.company_projects where id = '10000000-0000-4000-8000-000000000301'),
  0,
  'Company A cannot read Company B project'
);

select throws_ok(
  $$ update public.company_projects set title = 'Cross-tenant overwrite'
     where id = '10000000-0000-4000-8000-000000000301' $$,
  '42501',
  null,
  'Company A cannot update Company B project'
);

select is(
  (select count(*)::int from public.organizations where id = '10000000-0000-4000-8000-000000000102'),
  0,
  'Company A cannot read Company B organization'
);

select is(
  (select count(*)::int from public.organization_members where organization_id = '10000000-0000-4000-8000-000000000102'),
  0,
  'Company A cannot read Company B memberships'
);

select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role, status)
     values (
       '10000000-0000-4000-8000-000000000102',
       '10000000-0000-4000-8000-000000000003',
       'owner',
       'active'
     ) $$,
  '42501',
  null,
  'Company A cannot add itself to Company B'
);

select is(
  (select count(*)::int from public.invoices where id = '10000000-0000-4000-8000-000000000604'),
  1,
  'Company A can read own organization invoice'
);

select throws_ok(
  $$ update public.invoices set amount = 1
     where id = '10000000-0000-4000-8000-000000000604' $$,
  '42501',
  null,
  'Company A cannot modify own organization invoice directly'
);

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}';

select is(
  (select count(*)::int from public.company_projects where id = '10000000-0000-4000-8000-000000000301'),
  1,
  'Company B can read own project'
);

-- =============================================================================
-- 14. Administrator browser access and audit-log protection
-- =============================================================================

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated"}';

select is(
  (select count(*)::int from public.audit_logs where id = '10000000-0000-4000-8000-000000000801'),
  1,
  'administrator can read audit log'
);

select throws_ok(
  $$ update public.audit_logs set summary = 'tampered'
     where id = '10000000-0000-4000-8000-000000000801' $$,
  '42501',
  null,
  'administrator cannot update audit log through browser role'
);

select throws_ok(
  $$ delete from public.audit_logs
     where id = '10000000-0000-4000-8000-000000000801' $$,
  '42501',
  null,
  'administrator cannot delete audit log through browser role'
);

-- =============================================================================
-- 4-5. Guard triggers prove enforcement even with broadened grants and
--      spoofed service_role JWT claims (current_user remains authenticated)
-- =============================================================================

reset role;
grant insert, update on public.app_users to authenticated;
create policy test_only_app_users_insert on public.app_users
  for insert to authenticated
  with check (id = auth.uid());

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002","role":"service_role"}';

select throws_ok(
  $$ update public.contributor_profiles
     set verified_badges = '[{"id":"spoofed"}]'::jsonb
     where user_id = '10000000-0000-4000-8000-000000000002' $$,
  '42501',
  'Verified badges and internal profile counters can only be changed by the server.',
  'spoofed service_role JWT claim cannot bypass contributor profile guard'
);

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001","role":"service_role"}';

select throws_ok(
  $$ update public.app_users set account_type = 'company'
     where id = '10000000-0000-4000-8000-000000000001' $$,
  '42501',
  'Privileged application account fields can only be changed by the server.',
  'spoofed service_role JWT claim cannot bypass app_users update guard'
);

select throws_ok(
  $$ insert into public.app_users (id, email, display_name, account_type)
     values (
       '10000000-0000-4000-8000-000000000001',
       'forged@example.test',
       'Forged Account',
       'company'
     ) $$,
  '42501',
  'Privileged application account fields can only be set by the server.',
  'authenticated user cannot insert privileged app_users fields'
);

-- =============================================================================
-- 14-15. Service role audit append-only and retention tests
-- =============================================================================

reset role;
grant update, delete, truncate on public.audit_logs to service_role;
set local role service_role;

select lives_ok(
  $$ insert into public.audit_logs (action, summary)
     values ('synthetic_append_test', 'Appended by service role') $$,
  'service_role can append audit log'
);

select throws_ok(
  $$ update public.audit_logs set summary = 'tampered by service role'
     where id = '10000000-0000-4000-8000-000000000801' $$,
  '42501',
  'audit_logs is append-only. Updates, deletes and truncation are not permitted.',
  'audit trigger blocks service_role update even with broadened grant'
);

select throws_ok(
  $$ delete from public.audit_logs
     where id = '10000000-0000-4000-8000-000000000801' $$,
  '42501',
  'audit_logs is append-only. Updates, deletes and truncation are not permitted.',
  'audit trigger blocks service_role delete even with broadened grant'
);

select throws_ok(
  $$ truncate public.audit_logs $$,
  '42501',
  'audit_logs is append-only. Updates, deletes and truncation are not permitted.',
  'audit trigger blocks service_role truncate even with broadened grant'
);

select throws_ok(
  $$ delete from public.app_users
     where id = '10000000-0000-4000-8000-000000000001' $$,
  '23503',
  null,
  'retention blocks deleting contributor with financial/business history'
);

select throws_ok(
  $$ delete from public.company_projects
     where id = '10000000-0000-4000-8000-000000000304' $$,
  '23503',
  null,
  'retention blocks deleting project with financial/business history'
);

select throws_ok(
  $$ delete from public.organizations
     where id = '10000000-0000-4000-8000-000000000101' $$,
  '23503',
  null,
  'retention blocks deleting organization with invoices/projects'
);

-- =============================================================================
-- 16. Anonymous role cannot execute functions or read tables/views
-- =============================================================================

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(
  $$ select public.is_admin() $$,
  '42501',
  null,
  'anon cannot execute is_admin'
);

select throws_ok(
  $$ select public.is_project_org_member('10000000-0000-4000-8000-000000000101') $$,
  '42501',
  null,
  'anon cannot execute is_project_org_member'
);

select throws_ok(
  $$ select count(*) from public.app_users $$,
  '42501',
  null,
  'anon cannot read app_users'
);

select throws_ok(
  $$ select count(*) from public.public_contributor_profiles $$,
  '42501',
  null,
  'anon cannot read public contributor view'
);

select throws_ok(
  $$ select count(*) from public.public_assessment_questions $$,
  '42501',
  null,
  'anon cannot read public assessment question view'
);

-- =============================================================================
-- Final persisted-state assertions as the migration/session role
-- =============================================================================

reset role;

select is(
  (select account_type from public.app_users where id = '10000000-0000-4000-8000-000000000001'),
  'contributor',
  'final state: contributor account_type unchanged'
);

select is(
  (select email_verified from public.app_users where id = '10000000-0000-4000-8000-000000000001'),
  false,
  'final state: contributor email_verified unchanged'
);

select is(
  (select is_synthetic from public.app_users where id = '10000000-0000-4000-8000-000000000001'),
  false,
  'final state: contributor is_synthetic unchanged'
);

select is(
  (select display_name from public.app_users where id = '10000000-0000-4000-8000-000000000001'),
  'Updated Contributor A',
  'final state: legitimate display_name update persisted'
);

select is(
  (select status from public.assessment_attempts where id = '10000000-0000-4000-8000-000000000201'),
  'in_progress',
  'final state: assessment attempt status unchanged'
);

select is(
  (select count(*)::int from public.assessment_results where submission_reference = 'SYNTHETIC-FORGED-RESULT'),
  0,
  'final state: forged assessment result was not inserted'
);

select is(
  (select count(*)::int from public.task_assignments
   where task_id = '10000000-0000-4000-8000-000000000302'
     and contributor_id = '10000000-0000-4000-8000-000000000001'),
  0,
  'final state: unauthorized task assignment was not inserted'
);

select is(
  (select status from public.task_submissions where id = '10000000-0000-4000-8000-000000000401'),
  'submitted',
  'final state: submission status unchanged'
);

select is(
  (select state from public.time_sessions where id = '10000000-0000-4000-8000-000000000501'),
  'submitted',
  'final state: time session state unchanged'
);

select is(
  (select title from public.notifications where id = '10000000-0000-4000-8000-000000000701'),
  'Original Synthetic Notification',
  'final state: notification content unchanged'
);

select is(
  (select read from public.notifications where id = '10000000-0000-4000-8000-000000000701'),
  true,
  'final state: notification read state updated'
);

select is(
  (select amount from public.earnings where id = '10000000-0000-4000-8000-000000000601'),
  10::numeric,
  'final state: earnings amount unchanged'
);

select is(
  (select headline from public.contributor_profiles where user_id = '10000000-0000-4000-8000-000000000002'),
  'Updated editable headline',
  'final state: legitimate profile update persisted'
);

select is(
  (select status from public.support_tickets where id = '10000000-0000-4000-8000-000000000702'),
  'submitted',
  'final state: fixture ticket status unchanged'
);

select is(
  (select count(*)::int from public.support_tickets where reference_number = 'SYNTHETIC-OPEN-TICKET'),
  1,
  'final state: legitimate submitted ticket persisted'
);

select is(
  (select status from public.disputes where id = '10000000-0000-4000-8000-000000000703'),
  'open',
  'final state: fixture dispute status unchanged'
);

select is(
  (select count(*)::int from public.disputes where reference = 'SYNTHETIC-OPEN-DISPUTE'),
  1,
  'final state: legitimate open dispute persisted'
);

select is(
  (select summary from public.audit_logs where id = '10000000-0000-4000-8000-000000000801'),
  'Synthetic audit log',
  'final state: audit log content unchanged'
);

select is(
  (select count(*)::int from public.audit_logs where action = 'synthetic_append_test'),
  1,
  'final state: service role audit append persisted'
);

select is(
  (select count(*)::int from public.public_contributor_profiles where slug = 'synthetic-public-contributor-a'),
  1,
  'final state: restricted public contributor view returns public profile'
);

select is(
  (select count(*)::int from public.public_assessment_questions where id = '10000000-0000-4000-8000-000000000210'),
  1,
  'final state: restricted public assessment view returns published question'
);

select * from finish();

rollback;
