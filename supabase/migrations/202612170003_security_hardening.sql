-- OppSift security hardening migration (Part 6.2)
-- This migration is applied after 202612170001_initial_schema.sql and
-- 202612170002_rls_policies.sql. It keeps the original migrations intact.
--
-- Security model:
-- * Browser users connect through the authenticated role and are constrained by
--   RLS plus explicit, minimal table/column grants.
-- * Trusted backend operations use the service_role through the server-only
--   secret key (or a privileged database/migration role). Server code must
--   authenticate and authorize the caller before using that client.
-- * User-editable workflows are intentionally limited until Express business
--   repositories are connected to Supabase. High-risk state changes are
--   server-only.

-- =============================================================================
-- 1. Safe SECURITY DEFINER helper functions (pinned search_path)
-- =============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members
    where organization_id = target_org
      and user_id = auth.uid()
      and status = 'active'
  );
$$;

create or replace function public.has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members
    where organization_id = target_org
      and user_id = auth.uid()
      and status = 'active'
      and role = any(allowed_roles)
  );
$$;

create or replace function public.is_project_org_member(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_projects p
    join public.organization_members m
      on m.organization_id = p.organization_id
    where p.id = target_project
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.is_project_assignee(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_assignments pa
    where pa.project_id = target_project
      and pa.contributor_id = auth.uid()
      and pa.status not in ('withdrawn', 'not_selected')
  );
$$;

create or replace function public.is_task_org_member(target_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tasks t
    where t.id = target_task
      and public.is_project_org_member(t.project_id)
  );
$$;

create or replace function public.is_task_assignee(target_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.task_assignments ta
    where ta.task_id = target_task
      and ta.contributor_id = auth.uid()
  );
$$;

-- Auth provisioning trigger. It must run with elevated privileges because it
-- writes public.app_users from a trigger on auth.users. It never assigns admin
-- roles or reads role values from user metadata.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_users (
    id,
    email,
    display_name,
    account_type,
    email_verified,
    onboarding_status
  )
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      pg_catalog.split_part(coalesce(new.email, 'member'), '@', 1)
    ),
    'contributor',
    new.email_confirmed_at is not null,
    case when new.email_confirmed_at is not null then 'profile_incomplete' else 'pending_verification' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- =============================================================================
-- 2. Privileged-column guard triggers (SECURITY INVOKER, fail closed)
-- =============================================================================
-- These triggers do not need elevated privileges. Using SECURITY INVOKER makes
-- current_user reflect the actual database role executing the statement:
-- authenticated for browser requests, service_role for the secret-key backend,
-- and postgres/supabase_admin for migrations and trusted triggers.
--
-- Therefore only trusted database roles bypass the checks. A browser user can
-- never satisfy the trusted-role test by changing headers, metadata or roles in
-- a JWT. Protected columns are checked on INSERT and UPDATE.

create or replace function public.guard_app_users_privileged_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.account_type is distinct from 'contributor'
       or new.email_verified is distinct from false
       or new.onboarding_status is distinct from 'pending_verification'
       or new.is_preview_account is distinct from false
       or new.is_synthetic is distinct from false
       or new.email is distinct from '' then
      raise exception 'Privileged application account fields can only be set by the server.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.account_type is distinct from old.account_type
     or new.email_verified is distinct from old.email_verified
     or new.onboarding_status is distinct from old.onboarding_status
     or new.is_preview_account is distinct from old.is_preview_account
     or new.is_synthetic is distinct from old.is_synthetic then
    raise exception 'Privileged application account fields can only be changed by the server.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_app_users_privileged_columns on public.app_users;
create trigger guard_app_users_privileged_columns
  before insert or update on public.app_users
  for each row execute function public.guard_app_users_privileged_columns();

create or replace function public.guard_contributor_profile_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.verified_badges is distinct from '[]'::jsonb
       or new.is_synthetic is distinct from false
       or new.profile_views_count is not null then
      raise exception 'Verified badges and internal profile counters can only be set by the server.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.verified_badges is distinct from old.verified_badges
     or new.is_synthetic is distinct from old.is_synthetic
     or new.profile_views_count is distinct from old.profile_views_count then
    raise exception 'Verified badges and internal profile counters can only be changed by the server.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_contributor_profile_columns on public.contributor_profiles;
create trigger guard_contributor_profile_columns
  before insert or update on public.contributor_profiles
  for each row execute function public.guard_contributor_profile_columns();

-- =============================================================================
-- 3. RLS policy corrections
-- =============================================================================

-- Contributor profiles: base table is owner/admin only. Public reads go through
-- the restricted public view created below, which excludes legal names,
-- onboarding state, consent records, counters and internal flags.
drop policy if exists contributor_profiles_select_visible on public.contributor_profiles;
drop policy if exists contributor_profiles_select_owner_or_admin on public.contributor_profiles;
create policy contributor_profiles_select_owner_or_admin on public.contributor_profiles
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Assessment questions: base table is admin-only. Published question content is
-- exposed through a restricted view that omits rubric notes and raw payloads.
drop policy if exists assessment_questions_select_published_or_admin on public.assessment_questions;
drop policy if exists assessment_questions_select_admin on public.assessment_questions;
create policy assessment_questions_select_admin on public.assessment_questions
  for select to authenticated
  using (public.is_admin());

-- Assessment attempts: contributors may read their own attempts, but attempt
-- and result status changes are server-controlled. Remove direct client writes.
drop policy if exists assessment_attempts_insert_own on public.assessment_attempts;
drop policy if exists assessment_attempts_update_own on public.assessment_attempts;

-- Task assignments: assignment creation and approval are server-controlled.
drop policy if exists task_assignments_insert_own on public.task_assignments;

-- Task submissions: creation, content changes and review fields are controlled
-- by authorized backend workflows. Contributors may read their own submissions.
drop policy if exists task_submissions_insert_own on public.task_submissions;
drop policy if exists task_submissions_update_own on public.task_submissions;

-- Time sessions: contributors may read their own sessions. Start/stop actions
-- and approval must go through a server workflow; direct writes are removed.
drop policy if exists time_sessions_insert_own on public.time_sessions;
drop policy if exists time_sessions_update_own on public.time_sessions;

-- Notifications: recipient may only change the read flag. Column grants below
-- limit UPDATE to the read column; content, recipients and metadata stay fixed.
drop policy if exists notifications_update_read_state on public.notifications;
drop policy if exists notifications_update_own_read_state on public.notifications;
create policy notifications_update_own_read_state on public.notifications
  for update to authenticated
  using (
    recipient_user_id = auth.uid()
    or (
      recipient_organization_id is not null
      and public.is_org_member(recipient_organization_id)
    )
  )
  with check (
    recipient_user_id = auth.uid()
    or (
      recipient_organization_id is not null
      and public.is_org_member(recipient_organization_id)
    )
  );

-- Support tickets: owners may create a draft or submitted ticket with no
-- response content. Status transitions and responses are server-controlled.
drop policy if exists support_tickets_update_own on public.support_tickets;
drop policy if exists support_tickets_insert_own on public.support_tickets;
create policy support_tickets_insert_own on public.support_tickets
  for insert to authenticated
  with check (
    contributor_id = auth.uid()
    and status in ('draft_local_preview', 'submitted')
    and responses = '[]'::jsonb
  );

-- Disputes: owners may open a new dispute. Resolution and closure are
-- server-controlled; there is no client UPDATE policy.
drop policy if exists disputes_insert_own on public.disputes;
create policy disputes_insert_own on public.disputes
  for insert to authenticated
  with check (opened_by = auth.uid() and status = 'open');

-- =============================================================================
-- 4. Public projection views (fixed, non-sensitive columns only)
-- =============================================================================
-- These views intentionally run with the view owner's privileges because the
-- base tables are private under RLS. Each view has a fixed column list, a fixed
-- WHERE clause and a trusted migration owner. They are not security_invoker
-- views because an invoker view could not expose public rows while the base
-- table remains owner-only. They are read-only and grant SELECT only.

create or replace view public.public_contributor_profiles
with (security_barrier = true)
as
select
  p.slug,
  p.full_name,
  p.headline,
  p.country,
  p.timezone,
  p.languages_summary,
  p.availability_status,
  p.executive_bio,
  p.value_proposition,
  p.professional_summary,
  p.focus_areas,
  p.domain_tags,
  p.areas_of_expertise,
  p.professional_interests,
  p.ai_workflow_experience,
  p.tools_and_technologies,
  p.verified_badges,
  p.language_matrix,
  p.experience_timeline,
  p.case_studies,
  p.work_samples,
  p.publications,
  p.education,
  p.certifications,
  p.external_links,
  p.preferred_engagement_models,
  p.weekly_capacity,
  p.portfolio_url,
  p.personal_website,
  p.github_url,
  p.other_links,
  p.updated_at
from public.contributor_profiles p
where p.visibility = 'public';

comment on view public.public_contributor_profiles is
  'Public portfolio projection. Excludes legal_name, user_id, onboarding, consent, counters and internal flags.';

create or replace view public.public_assessment_questions
with (security_barrier = true)
as
select
  q.id,
  q.assessment_id,
  q.domain,
  q.format,
  q.difficulty,
  q.prompt,
  q.tags,
  q.status,
  q.created_at,
  q.updated_at
from public.assessment_questions q
join public.assessments a on a.id = q.assessment_id
where a.status = 'published'
  and q.status = 'published';

comment on view public.public_assessment_questions is
  'Published assessment question projection. Excludes rubric_notes and raw payload/answer-key data.';

-- =============================================================================
-- 5. Audit log append-only protection
-- =============================================================================
-- Application roles, including the service role used by the backend, receive
-- only SELECT and INSERT on audit_logs. This trigger blocks UPDATE, DELETE and
-- TRUNCATE even if a grant is accidentally broadened later. Database superusers
-- can still disable/drop the trigger or alter the table; that is the documented
-- protection boundary.

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only. Updates, deletes and truncation are not permitted.'
    using errcode = '42501';
end;
$$;

drop trigger if exists audit_logs_append_only on public.audit_logs;
create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_log_mutation();

drop trigger if exists audit_logs_no_truncate on public.audit_logs;
create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function public.prevent_audit_log_mutation();

-- =============================================================================
-- 6. Retention: prevent cascades from destroying financial/business history
-- =============================================================================
-- No client roles have DELETE policies on these tables. These foreign key
-- changes also prevent a privileged accidental delete or auth-user deletion
-- from silently removing protected history. A soft-delete/archive workflow is
-- the intended future path for removing records from active views.

-- Organizations and projects cannot silently erase their history.
alter table public.company_projects drop constraint if exists company_projects_organization_id_fkey;
alter table public.company_projects
  add constraint company_projects_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete restrict;

alter table public.company_datasets drop constraint if exists company_datasets_organization_id_fkey;
alter table public.company_datasets
  add constraint company_datasets_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete restrict;

alter table public.invoices drop constraint if exists invoices_organization_id_fkey;
alter table public.invoices
  add constraint invoices_organization_id_fkey
  foreign key (organization_id) references public.organizations(id) on delete restrict;

alter table public.task_batches drop constraint if exists task_batches_project_id_fkey;
alter table public.task_batches
  add constraint task_batches_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.tasks drop constraint if exists tasks_project_id_fkey;
alter table public.tasks
  add constraint tasks_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.project_assignments drop constraint if exists project_assignments_project_id_fkey;
alter table public.project_assignments
  add constraint project_assignments_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.project_assignments drop constraint if exists project_assignments_contributor_id_fkey;
alter table public.project_assignments
  add constraint project_assignments_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.project_invitations drop constraint if exists project_invitations_project_id_fkey;
alter table public.project_invitations
  add constraint project_invitations_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.project_invitations drop constraint if exists project_invitations_contributor_id_fkey;
alter table public.project_invitations
  add constraint project_invitations_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.task_assignments drop constraint if exists task_assignments_task_id_fkey;
alter table public.task_assignments
  add constraint task_assignments_task_id_fkey
  foreign key (task_id) references public.tasks(id) on delete restrict;

alter table public.task_assignments drop constraint if exists task_assignments_contributor_id_fkey;
alter table public.task_assignments
  add constraint task_assignments_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.time_sessions drop constraint if exists time_sessions_contributor_id_fkey;
alter table public.time_sessions
  add constraint time_sessions_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.time_sessions drop constraint if exists time_sessions_project_id_fkey;
alter table public.time_sessions
  add constraint time_sessions_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.earnings drop constraint if exists earnings_contributor_id_fkey;
alter table public.earnings
  add constraint earnings_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.earnings drop constraint if exists earnings_project_id_fkey;
alter table public.earnings
  add constraint earnings_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.payouts drop constraint if exists payouts_contributor_id_fkey;
alter table public.payouts
  add constraint payouts_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.deliverables drop constraint if exists deliverables_project_id_fkey;
alter table public.deliverables
  add constraint deliverables_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.support_tickets drop constraint if exists support_tickets_contributor_id_fkey;
alter table public.support_tickets
  add constraint support_tickets_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.assessment_attempts drop constraint if exists assessment_attempts_assessment_id_fkey;
alter table public.assessment_attempts
  add constraint assessment_attempts_assessment_id_fkey
  foreign key (assessment_id) references public.assessments(id) on delete restrict;

alter table public.assessment_attempts drop constraint if exists assessment_attempts_contributor_id_fkey;
alter table public.assessment_attempts
  add constraint assessment_attempts_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.assessment_results drop constraint if exists assessment_results_assessment_id_fkey;
alter table public.assessment_results
  add constraint assessment_results_assessment_id_fkey
  foreign key (assessment_id) references public.assessments(id) on delete restrict;

alter table public.assessment_results drop constraint if exists assessment_results_contributor_id_fkey;
alter table public.assessment_results
  add constraint assessment_results_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.contributor_identity_verifications drop constraint if exists contributor_identity_verifications_user_id_fkey;
alter table public.contributor_identity_verifications
  add constraint contributor_identity_verifications_user_id_fkey
  foreign key (user_id) references public.app_users(id) on delete restrict;

alter table public.contributor_linkedin_verifications drop constraint if exists contributor_linkedin_verifications_user_id_fkey;
alter table public.contributor_linkedin_verifications
  add constraint contributor_linkedin_verifications_user_id_fkey
  foreign key (user_id) references public.app_users(id) on delete restrict;

-- Task submissions and QA reviews are protected after the consistency
-- constraints below are created.
alter table public.task_submissions drop constraint if exists task_submissions_project_id_fkey;
alter table public.task_submissions
  add constraint task_submissions_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.task_submissions drop constraint if exists task_submissions_contributor_id_fkey;
alter table public.task_submissions
  add constraint task_submissions_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

alter table public.qa_reviews drop constraint if exists qa_reviews_project_id_fkey;
alter table public.qa_reviews
  add constraint qa_reviews_project_id_fkey
  foreign key (project_id) references public.company_projects(id) on delete restrict;

alter table public.qa_reviews drop constraint if exists qa_reviews_contributor_id_fkey;
alter table public.qa_reviews
  add constraint qa_reviews_contributor_id_fkey
  foreign key (contributor_id) references public.app_users(id) on delete restrict;

-- =============================================================================
-- 7. Consistency constraints, uniqueness and indexes
-- =============================================================================

-- Assessment result must belong to the same attempt, assessment and contributor.
alter table public.assessment_attempts
  add constraint assessment_attempts_id_assessment_contributor_key
  unique (id, assessment_id, contributor_id);

alter table public.assessment_results drop constraint if exists assessment_results_attempt_id_fkey;
alter table public.assessment_results drop constraint if exists assessment_results_attempt_consistency_fkey;
alter table public.assessment_results
  add constraint assessment_results_attempt_consistency_fkey
  foreign key (attempt_id, assessment_id, contributor_id)
  references public.assessment_attempts (id, assessment_id, contributor_id)
  on delete restrict;

-- Task/submission/project consistency.
alter table public.tasks
  add constraint tasks_id_project_id_key unique (id, project_id);

alter table public.task_batches
  add constraint task_batches_id_project_id_key unique (id, project_id);

alter table public.task_submissions
  add constraint task_submissions_id_project_contributor_key
  unique (id, project_id, contributor_id);

alter table public.task_submissions drop constraint if exists task_submissions_task_id_fkey;
alter table public.task_submissions drop constraint if exists task_submissions_task_project_fkey;
alter table public.task_submissions
  add constraint task_submissions_task_project_fkey
  foreign key (task_id, project_id) references public.tasks (id, project_id)
  on delete restrict;

alter table public.time_sessions drop constraint if exists time_sessions_task_id_fkey;
alter table public.time_sessions drop constraint if exists time_sessions_task_project_fkey;
alter table public.time_sessions
  add constraint time_sessions_task_project_fkey
  foreign key (task_id, project_id) references public.tasks (id, project_id)
  on delete restrict;

alter table public.tasks drop constraint if exists tasks_batch_id_fkey;
alter table public.tasks drop constraint if exists tasks_batch_project_fkey;
alter table public.tasks
  add constraint tasks_batch_project_fkey
  foreign key (batch_id, project_id) references public.task_batches (id, project_id)
  on delete restrict;

-- QA review must match the linked submission's project and contributor.
alter table public.qa_reviews drop constraint if exists qa_reviews_submission_id_fkey;
alter table public.qa_reviews drop constraint if exists qa_reviews_submission_consistency_fkey;
alter table public.qa_reviews
  add constraint qa_reviews_submission_consistency_fkey
  foreign key (submission_id, project_id, contributor_id)
  references public.task_submissions (id, project_id, contributor_id)
  on delete restrict;

-- Dataset ownership must match the organization on both sides of the link.
alter table public.company_projects
  add constraint company_projects_id_organization_id_key unique (id, organization_id);

alter table public.company_datasets
  add constraint company_datasets_id_organization_id_key unique (id, organization_id);

alter table public.company_projects drop constraint if exists company_projects_dataset_fk;
alter table public.company_projects drop constraint if exists company_projects_dataset_organization_fkey;
alter table public.company_projects
  add constraint company_projects_dataset_organization_fkey
  foreign key (dataset_id, organization_id)
  references public.company_datasets (id, organization_id)
  on delete restrict;

alter table public.company_datasets drop constraint if exists company_datasets_project_id_fkey;
alter table public.company_datasets drop constraint if exists company_datasets_project_organization_fkey;
alter table public.company_datasets
  add constraint company_datasets_project_organization_fkey
  foreign key (project_id, organization_id)
  references public.company_projects (id, organization_id)
  on delete restrict;

-- Shortlisted project must belong to the same organization.
alter table public.project_shortlists drop constraint if exists project_shortlists_project_id_fkey;
alter table public.project_shortlists drop constraint if exists project_shortlists_project_org_fkey;
alter table public.project_shortlists
  add constraint project_shortlists_project_org_fkey
  foreign key (project_id, organization_id)
  references public.company_projects (id, organization_id)
  on delete cascade;

-- One active owner per organization. At least one owner is enforced by the
-- server provisioning workflow because an organization may temporarily exist
-- before its first owner membership is inserted.
create unique index if not exists organization_members_one_active_owner_idx
  on public.organization_members (organization_id)
  where role = 'owner' and status = 'active';

-- One pending invitation per organization and email (case-insensitive).
create unique index if not exists organization_invitations_pending_unique_idx
  on public.organization_invitations (organization_id, lower(email))
  where status = 'pending';

-- One verification record per contributor (matches the domain model).
create unique index if not exists contributor_linkedin_verifications_user_unique_idx
  on public.contributor_linkedin_verifications (user_id);

-- No duplicate non-empty application emails.
create unique index if not exists app_users_email_unique_idx
  on public.app_users (lower(email))
  where email <> '';

-- Missing child-index coverage.
create index if not exists tasks_batch_id_idx on public.tasks (batch_id);
create index if not exists task_submissions_task_id_idx on public.task_submissions (task_id);
create index if not exists time_sessions_project_id_idx on public.time_sessions (project_id);
create index if not exists time_sessions_task_id_idx on public.time_sessions (task_id);
create index if not exists earnings_project_id_idx on public.earnings (project_id);
create index if not exists qa_reviews_submission_id_idx on public.qa_reviews (submission_id);
create index if not exists project_invitations_project_id_idx on public.project_invitations (project_id, status);
create index if not exists project_shortlists_project_id_idx on public.project_shortlists (project_id);
create index if not exists company_datasets_project_id_idx on public.company_datasets (project_id);

-- Financial value constraints. Legitimate adjustment entries may be negative;
-- other earnings and payout/invoice amounts cannot be negative.
alter table public.earnings add constraint earnings_amount_check
  check (amount >= 0 or source_type = 'adjustment');

alter table public.payouts add constraint payouts_amount_check
  check (amount >= 0);

alter table public.invoices add constraint invoices_amount_check
  check (amount >= 0);

alter table public.company_projects add constraint company_projects_amounts_check
  check (
    expected_weekly_hours >= 0
    and estimated_task_count >= 0
    and estimated_hours_total >= 0
    and (rate_amount is null or rate_amount >= 0)
    and (calculated_budget_cap is null or calculated_budget_cap >= 0)
    and (start_date is null or end_date is null or end_date >= start_date)
  );

alter table public.tasks add constraint tasks_compensation_check
  check (
    (compensation_rate is null or compensation_rate >= 0)
    and (estimated_minutes is null or estimated_minutes > 0)
  );

alter table public.managed_pilots add constraint managed_pilots_amounts_check
  check (
    estimated_value_usd >= 0
    and direct_cost_budget_usd >= 0
    and sampling_rate_pct between 0 and 100
    and (reviewer_agreement_pct is null or reviewer_agreement_pct between 0 and 100)
  );

alter table public.commercial_quotations add constraint commercial_quotations_amounts_check
  check (
    task_volume >= 0
    and estimated_minutes_per_task >= 0
    and billable_rate_per_unit >= 0
    and setup_fee >= 0
    and contributor_rate_per_hour >= 0
    and qa_overhead_pct between 0 and 100
    and kyc_units_count >= 0
    and kyc_unit_cost >= 0
    and payment_fee_pct between 0 and 100
    and infra_and_tooling_flat >= 0
    and target_gross_margin_floor_pct between 0 and 100
    and timeline_weeks >= 0
  );

alter table public.crm_opportunities add constraint crm_opportunities_amounts_check
  check (estimated_value_usd >= 0);

-- =============================================================================
-- 8. Function execution privileges and explicit table grants
-- =============================================================================
-- RLS policies do not grant SQL privileges. Remove broad default privileges and
-- grant only the operations needed by the restricted client policies.

revoke all on all functions in schema public from public, anon, authenticated, service_role;
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

grant usage on schema public to authenticated, service_role;

-- Helper functions required by RLS policies. Only authenticated needs them.
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;
grant execute on function public.is_project_org_member(uuid) to authenticated;
grant execute on function public.is_project_assignee(uuid) to authenticated;
grant execute on function public.is_task_org_member(uuid) to authenticated;
grant execute on function public.is_task_assignee(uuid) to authenticated;

-- Read access is still filtered by RLS for every table.
grant select on all tables in schema public to authenticated;

-- Minimal explicit client write grants for the safe operations that remain.
-- Privileged/high-risk tables have no client write grant.
grant insert, update on public.contributor_profiles to authenticated;
grant insert, update, delete on public.contributor_skills to authenticated;
grant update (display_name, country_code) on public.app_users to authenticated;
grant insert on public.support_tickets to authenticated;
grant insert on public.disputes to authenticated;
revoke update on public.notifications from public, anon, authenticated;
grant update (read) on public.notifications to authenticated;

-- Restricted public projections only.
grant select on public.public_contributor_profiles to authenticated;
grant select on public.public_assessment_questions to authenticated;
revoke all on public.public_contributor_profiles from public, anon;
revoke all on public.public_assessment_questions from public, anon;

-- Trusted backend role used with the server-only secret key. Normal application
-- code must authorize before calling this role. audit_logs remains append-only.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke update, delete, truncate on public.audit_logs from service_role;
grant select, insert on public.audit_logs to service_role;
grant select on public.public_contributor_profiles to service_role;
grant select on public.public_assessment_questions to service_role;
