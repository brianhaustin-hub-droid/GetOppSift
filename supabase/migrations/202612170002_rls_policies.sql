-- OppSift Row Level Security (RLS) and tenant isolation policies (Part 6)
-- Every application table exposed through Supabase APIs enables RLS.
-- Default posture: deny by default, allow only owner / organization-member /
-- explicitly authorized administrator access. Privileged backend operations use
-- the server secret key AFTER Express authentication and authorization.

-- -----------------------------------------------------------------------------
-- Authorization helper functions (security definer avoids recursive RLS)
-- -----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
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
set search_path = public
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
set search_path = public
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
set search_path = public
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
set search_path = public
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
set search_path = public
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
set search_path = public
as $$
  select exists (
    select 1
    from public.task_assignments ta
    where ta.task_id = target_task
      and ta.contributor_id = auth.uid()
  );
$$;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;
grant execute on function public.is_project_org_member(uuid) to authenticated;
grant execute on function public.is_project_assignee(uuid) to authenticated;
grant execute on function public.is_task_org_member(uuid) to authenticated;
grant execute on function public.is_task_assignee(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Guard triggers: prevent self-escalation and tampering with server-owned fields
-- -----------------------------------------------------------------------------

create or replace function public.guard_app_users_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or auth.role() = 'service_role' then
    return new;
  end if;

  if new.account_type is distinct from old.account_type
     or new.email_verified is distinct from old.email_verified
     or new.onboarding_status is distinct from old.onboarding_status
     or new.is_preview_account is distinct from old.is_preview_account
     or new.is_synthetic is distinct from old.is_synthetic
     or new.email is distinct from old.email then
    raise exception 'Privileged profile fields can only be changed by the server.';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_app_users_privileged_columns on public.app_users;
create trigger guard_app_users_privileged_columns
  before update on public.app_users
  for each row execute function public.guard_app_users_privileged_columns();

create or replace function public.guard_contributor_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or auth.role() = 'service_role' then
    return new;
  end if;

  if new.verified_badges is distinct from old.verified_badges
     or new.is_synthetic is distinct from old.is_synthetic
     or new.profile_views_count is distinct from old.profile_views_count then
    raise exception 'Verified credentials can only be changed by the server.';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_contributor_profile_columns on public.contributor_profiles;
create trigger guard_contributor_profile_columns
  before update on public.contributor_profiles
  for each row execute function public.guard_contributor_profile_columns();

-- -----------------------------------------------------------------------------
-- Identity tables
-- -----------------------------------------------------------------------------

alter table public.app_users enable row level security;
drop policy if exists app_users_select_own_or_admin on public.app_users;
create policy app_users_select_own_or_admin on public.app_users
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists app_users_update_own on public.app_users;
create policy app_users_update_own on public.app_users
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

alter table public.user_roles enable row level security;
drop policy if exists user_roles_select_own_or_admin on public.user_roles;
create policy user_roles_select_own_or_admin on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- No insert/update/delete policy: administrator roles are server-assigned only.

alter table public.contributor_profiles enable row level security;
drop policy if exists contributor_profiles_select_visible on public.contributor_profiles;
create policy contributor_profiles_select_visible on public.contributor_profiles
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or visibility = 'public'
  );

drop policy if exists contributor_profiles_insert_own on public.contributor_profiles;
create policy contributor_profiles_insert_own on public.contributor_profiles
  for insert to authenticated
  with check (user_id = auth.uid() and is_synthetic = false);

drop policy if exists contributor_profiles_update_own on public.contributor_profiles;
create policy contributor_profiles_update_own on public.contributor_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.contributor_skills enable row level security;
drop policy if exists contributor_skills_select_owner_or_admin on public.contributor_skills;
create policy contributor_skills_select_owner_or_admin on public.contributor_skills
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists contributor_skills_manage_self_declared on public.contributor_skills;
create policy contributor_skills_manage_self_declared on public.contributor_skills
  for insert to authenticated
  with check (user_id = auth.uid() and source = 'self_declared' and verified_at is null);

drop policy if exists contributor_skills_update_self_declared on public.contributor_skills;
create policy contributor_skills_update_self_declared on public.contributor_skills
  for update to authenticated
  using (user_id = auth.uid() and source = 'self_declared' and verified_at is null)
  with check (user_id = auth.uid() and source = 'self_declared' and verified_at is null);

drop policy if exists contributor_skills_delete_self_declared on public.contributor_skills;
create policy contributor_skills_delete_self_declared on public.contributor_skills
  for delete to authenticated
  using (user_id = auth.uid() and source = 'self_declared' and verified_at is null);

alter table public.contributor_identity_verifications enable row level security;
drop policy if exists identity_verifications_select_owner_or_admin on public.contributor_identity_verifications;
create policy identity_verifications_select_owner_or_admin on public.contributor_identity_verifications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- Provider-managed writes happen only through the server.

alter table public.contributor_linkedin_verifications enable row level security;
drop policy if exists linkedin_verifications_select_owner_or_admin on public.contributor_linkedin_verifications;
create policy linkedin_verifications_select_owner_or_admin on public.contributor_linkedin_verifications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- -----------------------------------------------------------------------------
-- Assessments
-- -----------------------------------------------------------------------------

alter table public.assessments enable row level security;
drop policy if exists assessments_select_published_or_admin on public.assessments;
create policy assessments_select_published_or_admin on public.assessments
  for select to authenticated
  using (status = 'published' or public.is_admin());

alter table public.assessment_questions enable row level security;
drop policy if exists assessment_questions_select_published_or_admin on public.assessment_questions;
create policy assessment_questions_select_published_or_admin on public.assessment_questions
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.assessments a
      where a.id = assessment_questions.assessment_id
        and a.status = 'published'
    )
  );

alter table public.assessment_attempts enable row level security;
drop policy if exists assessment_attempts_select_own_or_admin on public.assessment_attempts;
create policy assessment_attempts_select_own_or_admin on public.assessment_attempts
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

drop policy if exists assessment_attempts_insert_own on public.assessment_attempts;
create policy assessment_attempts_insert_own on public.assessment_attempts
  for insert to authenticated
  with check (contributor_id = auth.uid());

drop policy if exists assessment_attempts_update_own on public.assessment_attempts;
create policy assessment_attempts_update_own on public.assessment_attempts
  for update to authenticated
  using (contributor_id = auth.uid())
  with check (contributor_id = auth.uid());

alter table public.assessment_results enable row level security;
drop policy if exists assessment_results_select_own_or_admin on public.assessment_results;
create policy assessment_results_select_own_or_admin on public.assessment_results
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

-- -----------------------------------------------------------------------------
-- Opportunities catalogue
-- -----------------------------------------------------------------------------

alter table public.opportunities enable row level security;
drop policy if exists opportunities_select_published_or_admin on public.opportunities;
create policy opportunities_select_published_or_admin on public.opportunities
  for select to authenticated
  using (publication_status = 'published' or public.is_admin());

-- -----------------------------------------------------------------------------
-- Organizations and tenancy
-- -----------------------------------------------------------------------------

alter table public.organizations enable row level security;
drop policy if exists organizations_select_member_or_admin on public.organizations;
create policy organizations_select_member_or_admin on public.organizations
  for select to authenticated
  using (public.is_org_member(id) or public.is_admin());

alter table public.organization_members enable row level security;
drop policy if exists organization_members_select_member_or_admin on public.organization_members;
create policy organization_members_select_member_or_admin on public.organization_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_org_member(organization_id) or public.is_admin());
-- Memberships and roles are server-managed. Clients cannot change roles or add members.

alter table public.organization_invitations enable row level security;
drop policy if exists organization_invitations_select_org_admin on public.organization_invitations;
create policy organization_invitations_select_org_admin on public.organization_invitations
  for select to authenticated
  using (
    public.is_admin()
    or public.has_org_role(organization_id, array['owner', 'admin'])
  );

-- -----------------------------------------------------------------------------
-- Company projects and related records
-- -----------------------------------------------------------------------------

alter table public.company_projects enable row level security;
drop policy if exists company_projects_select_tenant_or_admin on public.company_projects;
create policy company_projects_select_tenant_or_admin on public.company_projects
  for select to authenticated
  using (
    public.is_org_member(organization_id)
    or public.is_project_assignee(id)
    or public.is_admin()
  );

alter table public.company_datasets enable row level security;
drop policy if exists company_datasets_select_tenant_or_admin on public.company_datasets;
create policy company_datasets_select_tenant_or_admin on public.company_datasets
  for select to authenticated
  using (public.is_org_member(organization_id) or public.is_admin());

alter table public.project_invitations enable row level security;
drop policy if exists project_invitations_select_involved on public.project_invitations;
create policy project_invitations_select_involved on public.project_invitations
  for select to authenticated
  using (
    contributor_id = auth.uid()
    or public.is_project_org_member(project_id)
    or public.is_admin()
  );

alter table public.project_shortlists enable row level security;
drop policy if exists project_shortlists_select_tenant_or_admin on public.project_shortlists;
create policy project_shortlists_select_tenant_or_admin on public.project_shortlists
  for select to authenticated
  using (public.is_org_member(organization_id) or public.is_admin());

alter table public.project_assignments enable row level security;
drop policy if exists project_assignments_select_involved on public.project_assignments;
create policy project_assignments_select_involved on public.project_assignments
  for select to authenticated
  using (
    contributor_id = auth.uid()
    or public.is_project_org_member(project_id)
    or public.is_admin()
  );

alter table public.task_batches enable row level security;
drop policy if exists task_batches_select_tenant_or_admin on public.task_batches;
create policy task_batches_select_tenant_or_admin on public.task_batches
  for select to authenticated
  using (public.is_project_org_member(project_id) or public.is_admin());

-- -----------------------------------------------------------------------------
-- Tasks, submissions, QA and deliverables
-- -----------------------------------------------------------------------------

alter table public.tasks enable row level security;
drop policy if exists tasks_select_assigned_or_tenant on public.tasks;
create policy tasks_select_assigned_or_tenant on public.tasks
  for select to authenticated
  using (
    public.is_project_org_member(project_id)
    or public.is_task_assignee(id)
    or public.is_admin()
  );

alter table public.task_assignments enable row level security;
drop policy if exists task_assignments_select_own_or_tenant on public.task_assignments;
create policy task_assignments_select_own_or_tenant on public.task_assignments
  for select to authenticated
  using (
    contributor_id = auth.uid()
    or public.is_task_org_member(task_id)
    or public.is_admin()
  );

drop policy if exists task_assignments_insert_own on public.task_assignments;
create policy task_assignments_insert_own on public.task_assignments
  for insert to authenticated
  with check (contributor_id = auth.uid());

alter table public.task_submissions enable row level security;
drop policy if exists task_submissions_select_own_tenant_or_admin on public.task_submissions;
create policy task_submissions_select_own_tenant_or_admin on public.task_submissions
  for select to authenticated
  using (
    contributor_id = auth.uid()
    or public.is_project_org_member(project_id)
    or public.is_admin()
  );

drop policy if exists task_submissions_insert_own on public.task_submissions;
create policy task_submissions_insert_own on public.task_submissions
  for insert to authenticated
  with check (contributor_id = auth.uid());

drop policy if exists task_submissions_update_own on public.task_submissions;
create policy task_submissions_update_own on public.task_submissions
  for update to authenticated
  using (contributor_id = auth.uid())
  with check (contributor_id = auth.uid());

alter table public.qa_reviews enable row level security;
drop policy if exists qa_reviews_select_involved on public.qa_reviews;
create policy qa_reviews_select_involved on public.qa_reviews
  for select to authenticated
  using (
    contributor_id = auth.uid()
    or public.is_project_org_member(project_id)
    or public.is_admin()
  );
-- Writes happen through the Express API; database constraint blocks self-review.

alter table public.deliverables enable row level security;
drop policy if exists deliverables_select_tenant_or_admin on public.deliverables;
create policy deliverables_select_tenant_or_admin on public.deliverables
  for select to authenticated
  using (
    public.is_project_org_member(project_id)
    or public.is_project_assignee(project_id)
    or public.is_admin()
  );

-- -----------------------------------------------------------------------------
-- Financial records (private to owner / organization billing / admin)
-- -----------------------------------------------------------------------------

alter table public.time_sessions enable row level security;
drop policy if exists time_sessions_select_own_or_admin on public.time_sessions;
create policy time_sessions_select_own_or_admin on public.time_sessions
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

drop policy if exists time_sessions_insert_own on public.time_sessions;
create policy time_sessions_insert_own on public.time_sessions
  for insert to authenticated
  with check (contributor_id = auth.uid());

drop policy if exists time_sessions_update_own on public.time_sessions;
create policy time_sessions_update_own on public.time_sessions
  for update to authenticated
  using (contributor_id = auth.uid())
  with check (contributor_id = auth.uid());

alter table public.earnings enable row level security;
drop policy if exists earnings_select_own_or_admin on public.earnings;
create policy earnings_select_own_or_admin on public.earnings
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

alter table public.payouts enable row level security;
drop policy if exists payouts_select_own_or_admin on public.payouts;
create policy payouts_select_own_or_admin on public.payouts
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

alter table public.invoices enable row level security;
drop policy if exists invoices_select_billing_or_admin on public.invoices;
create policy invoices_select_billing_or_admin on public.invoices
  for select to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin', 'billing_manager'])
    or public.is_admin()
  );

-- -----------------------------------------------------------------------------
-- Notifications, support and disputes
-- -----------------------------------------------------------------------------

alter table public.notifications enable row level security;
drop policy if exists notifications_select_recipient on public.notifications;
create policy notifications_select_recipient on public.notifications
  for select to authenticated
  using (
    recipient_user_id = auth.uid()
    or (
      recipient_organization_id is not null
      and public.is_org_member(recipient_organization_id)
    )
    or public.is_admin()
  );

drop policy if exists notifications_update_read_state on public.notifications;
create policy notifications_update_read_state on public.notifications
  for update to authenticated
  using (
    recipient_user_id = auth.uid()
    or (
      recipient_organization_id is not null
      and public.is_org_member(recipient_organization_id)
    )
    or public.is_admin()
  )
  with check (
    recipient_user_id = auth.uid()
    or (
      recipient_organization_id is not null
      and public.is_org_member(recipient_organization_id)
    )
    or public.is_admin()
  );

alter table public.support_tickets enable row level security;
drop policy if exists support_tickets_select_own_or_admin on public.support_tickets;
create policy support_tickets_select_own_or_admin on public.support_tickets
  for select to authenticated
  using (contributor_id = auth.uid() or public.is_admin());

drop policy if exists support_tickets_insert_own on public.support_tickets;
create policy support_tickets_insert_own on public.support_tickets
  for insert to authenticated
  with check (contributor_id = auth.uid());

drop policy if exists support_tickets_update_own on public.support_tickets;
create policy support_tickets_update_own on public.support_tickets
  for update to authenticated
  using (contributor_id = auth.uid())
  with check (contributor_id = auth.uid());

alter table public.disputes enable row level security;
drop policy if exists disputes_select_own_or_admin on public.disputes;
create policy disputes_select_own_or_admin on public.disputes
  for select to authenticated
  using (opened_by = auth.uid() or public.is_admin());

drop policy if exists disputes_insert_own on public.disputes;
create policy disputes_insert_own on public.disputes
  for insert to authenticated
  with check (opened_by = auth.uid());

-- -----------------------------------------------------------------------------
-- Audit and platform settings
-- -----------------------------------------------------------------------------

alter table public.audit_logs enable row level security;
drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using (public.is_admin());
-- Audit logs are append-only from the server. Clients cannot read others' logs or write.

alter table public.platform_settings enable row level security;
drop policy if exists platform_settings_select_authenticated on public.platform_settings;
create policy platform_settings_select_authenticated on public.platform_settings
  for select to authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- Part 5 commercial, CRM and investor records (admin-only reads, server writes)
-- -----------------------------------------------------------------------------

alter table public.managed_pilots enable row level security;
drop policy if exists managed_pilots_select_admin on public.managed_pilots;
create policy managed_pilots_select_admin on public.managed_pilots
  for select to authenticated using (public.is_admin());

alter table public.customer_interviews enable row level security;
drop policy if exists customer_interviews_select_admin on public.customer_interviews;
create policy customer_interviews_select_admin on public.customer_interviews
  for select to authenticated using (public.is_admin());

alter table public.validation_evidence enable row level security;
drop policy if exists validation_evidence_select_admin on public.validation_evidence;
create policy validation_evidence_select_admin on public.validation_evidence
  for select to authenticated using (public.is_admin());

alter table public.crm_organizations enable row level security;
drop policy if exists crm_organizations_select_admin on public.crm_organizations;
create policy crm_organizations_select_admin on public.crm_organizations
  for select to authenticated using (public.is_admin());

alter table public.crm_contacts enable row level security;
drop policy if exists crm_contacts_select_admin on public.crm_contacts;
create policy crm_contacts_select_admin on public.crm_contacts
  for select to authenticated using (public.is_admin());

alter table public.crm_opportunities enable row level security;
drop policy if exists crm_opportunities_select_admin on public.crm_opportunities;
create policy crm_opportunities_select_admin on public.crm_opportunities
  for select to authenticated using (public.is_admin());

alter table public.crm_follow_ups enable row level security;
drop policy if exists crm_follow_ups_select_admin on public.crm_follow_ups;
create policy crm_follow_ups_select_admin on public.crm_follow_ups
  for select to authenticated using (public.is_admin());

alter table public.commercial_quotations enable row level security;
drop policy if exists commercial_quotations_select_admin on public.commercial_quotations;
create policy commercial_quotations_select_admin on public.commercial_quotations
  for select to authenticated using (public.is_admin());

alter table public.financial_scenarios enable row level security;
drop policy if exists financial_scenarios_select_admin on public.financial_scenarios;
create policy financial_scenarios_select_admin on public.financial_scenarios
  for select to authenticated using (public.is_admin());

alter table public.enterprise_readiness enable row level security;
drop policy if exists enterprise_readiness_select_admin on public.enterprise_readiness;
create policy enterprise_readiness_select_admin on public.enterprise_readiness
  for select to authenticated using (public.is_admin());

alter table public.governance_documents enable row level security;
drop policy if exists governance_documents_select_admin on public.governance_documents;
create policy governance_documents_select_admin on public.governance_documents
  for select to authenticated using (public.is_admin());

alter table public.pitch_deck_sections enable row level security;
drop policy if exists pitch_deck_sections_select_admin on public.pitch_deck_sections;
create policy pitch_deck_sections_select_admin on public.pitch_deck_sections
  for select to authenticated using (public.is_admin());

alter table public.evidence_claims enable row level security;
drop policy if exists evidence_claims_select_admin on public.evidence_claims;
create policy evidence_claims_select_admin on public.evidence_claims
  for select to authenticated using (public.is_admin());

alter table public.investor_pipeline enable row level security;
drop policy if exists investor_pipeline_select_admin on public.investor_pipeline;
create policy investor_pipeline_select_admin on public.investor_pipeline
  for select to authenticated using (public.is_admin());

-- -----------------------------------------------------------------------------
-- Remove anonymous API access to application tables. Express remains the
-- principal business API; browser clients must be authenticated for RLS paths.
-- -----------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
