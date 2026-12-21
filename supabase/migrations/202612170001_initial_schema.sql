-- OppSift foundational schema (Part 6)
-- Domain model aligned with existing TypeScript contracts in src/types/*.
-- Safe to run on a fresh Supabase PostgreSQL project. Statements are ordered
-- and idempotent where practical.

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Identity, user profiles and administrator role assignments
-- -----------------------------------------------------------------------------

create table if not exists public.app_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null check (char_length(display_name) between 1 and 120),
  account_type text not null default 'contributor'
    check (account_type in ('contributor', 'company')),
  email_verified boolean not null default false,
  country_code text not null default '',
  onboarding_status text not null default 'pending_verification'
    check (onboarding_status in ('pending_verification', 'profile_incomplete', 'active')),
  is_preview_account boolean not null default false,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists app_users_account_type_idx on public.app_users (account_type);

-- Administrator role assignments are server-controlled rows. Never derived from
-- user-editable auth metadata. There is no public self-promotion path.
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  role text not null check (role in ('admin')),
  granted_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create index if not exists user_roles_user_id_idx on public.user_roles (user_id);

-- -----------------------------------------------------------------------------
-- Contributor profiles, verification, skills and assessments
-- -----------------------------------------------------------------------------

create table if not exists public.contributor_profiles (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  visibility text not null default 'private'
    check (visibility in ('public', 'unlisted', 'private')),
  theme text not null default 'clean_professional'
    check (theme in (
      'clean_professional', 'technical_expert', 'researcher_academic',
      'creative_specialist', 'finance_professional'
    )),
  allow_company_enquiries boolean not null default false,
  full_name text not null check (char_length(full_name) between 1 and 160),
  legal_name text not null default '',
  headline text not null default '',
  country text not null default '',
  country_code text not null default '',
  timezone text not null default 'UTC',
  languages_summary text not null default '',
  availability_status text not null default 'available_now'
    check (availability_status in ('available_now', 'limited_availability', 'unavailable')),
  executive_bio text not null default '',
  value_proposition text not null default '',
  professional_summary text not null default '',
  current_professional_status text not null default '',
  industry text not null default '',
  years_of_experience integer check (years_of_experience is null or years_of_experience >= 0),
  focus_areas text[] not null default '{}',
  domain_tags text[] not null default '{}',
  areas_of_expertise text[] not null default '{}',
  professional_interests text[] not null default '{}',
  ai_workflow_experience text[] not null default '{}',
  tools_and_technologies text[] not null default '{}',
  verified_badges jsonb not null default '[]'::jsonb,
  language_matrix jsonb not null default '[]'::jsonb,
  experience_timeline jsonb not null default '[]'::jsonb,
  case_studies jsonb not null default '[]'::jsonb,
  work_samples jsonb not null default '[]'::jsonb,
  publications jsonb not null default '[]'::jsonb,
  education jsonb not null default '[]'::jsonb,
  certifications jsonb not null default '[]'::jsonb,
  external_links jsonb not null default '[]'::jsonb,
  downloads jsonb not null default '[]'::jsonb,
  preferred_engagement_models text[] not null default '{}',
  weekly_capacity text not null default '',
  portfolio_url text not null default '',
  personal_website text not null default '',
  github_url text not null default '',
  other_links text[] not null default '{}',
  work_preferences jsonb not null default '{}'::jsonb,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  consent_accepted_at timestamptz,
  profile_views_count integer,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contributor_profiles_visibility_idx
  on public.contributor_profiles (visibility);

create table if not exists public.contributor_skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  skill_name text not null,
  category text not null default '',
  source text not null default 'self_declared'
    check (source in ('self_declared', 'assessment_tested', 'verified_credential', 'project_qualification')),
  proficiency_level text not null default 'foundational'
    check (proficiency_level in ('foundational', 'intermediate', 'advanced', 'specialist')),
  evidence_label text not null default '',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contributor_skills_user_id_idx
  on public.contributor_skills (user_id);

-- Identity verification stores provider status only. Raw documents are never stored.
create table if not exists public.contributor_identity_verifications (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  provider_name text not null default '',
  provider_configured boolean not null default false,
  country_code text,
  selected_document_type text
    check (selected_document_type is null or selected_document_type in ('passport', 'national_id', 'drivers_license')),
  status text not null default 'not_started'
    check (status in (
      'not_started', 'action_required', 'verification_initiated', 'pending',
      'under_review', 'verified', 'failed', 'manual_review_required'
    )),
  provider_session_reference text,
  reviewer_message text,
  last_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contributor_linkedin_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  profile_url text not null default '',
  ownership_confirmed boolean not null default false,
  review_consent_accepted boolean not null default false,
  status text not null default 'not_submitted'
    check (status in ('not_submitted', 'pending_review', 'verified', 'rejected', 'action_required')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewer_feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contributor_linkedin_verifications_user_id_idx
  on public.contributor_linkedin_verifications (user_id);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default '',
  description text not null default '',
  version text not null default '1.0',
  passing_score_percent integer not null default 70
    check (passing_score_percent between 0 and 100),
  time_limit_minutes integer check (time_limit_minutes is null or time_limit_minutes > 0),
  required_for_onboarding boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  instructions jsonb not null default '[]'::jsonb,
  skills_tested text[] not null default '{}',
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid references public.assessments(id) on delete cascade,
  domain text not null default '',
  format text not null default 'written_critique'
    check (format in (
      'multiple_choice', 'written_critique', 'ai_comparison', 'fact_checking',
      'coding', 'language', 'multiple_choice_single', 'multiple_choice_multi',
      'written_response', 'ai_output_comparison', 'editing_rewriting',
      'domain_specialist'
    )),
  difficulty text not null default 'foundational'
    check (difficulty in ('foundational', 'intermediate', 'advanced', 'specialist')),
  prompt text not null,
  rubric_notes text not null default '',
  tags text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'published', 'archived')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assessment_questions_assessment_id_idx
  on public.assessment_questions (assessment_id);

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  status text not null default 'in_progress'
    check (status in (
      'in_progress', 'submitted', 'under_evaluation', 'passed', 'not_passed',
      'retake_available', 'retake_unavailable', 'cancelled'
    )),
  answers jsonb not null default '{}'::jsonb,
  is_practice_preview boolean not null default false,
  started_at timestamptz not null default now(),
  last_saved_at timestamptz not null default now(),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assessment_attempts_contributor_idx
  on public.assessment_attempts (contributor_id);

create table if not exists public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.assessment_attempts(id) on delete cascade,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  submission_reference text not null unique,
  status text not null default 'under_evaluation'
    check (status in (
      'in_progress', 'submitted', 'under_evaluation', 'passed', 'not_passed',
      'retake_available', 'retake_unavailable', 'cancelled'
    )),
  score_released boolean not null default false,
  official_outcome_label text not null default '',
  feedback text,
  retake_eligible boolean not null default false,
  next_recommended_action text not null default '',
  evaluated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assessment_results_contributor_idx
  on public.assessment_results (contributor_id);

-- -----------------------------------------------------------------------------
-- Opportunities catalogue
-- -----------------------------------------------------------------------------

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default '',
  expertise_areas text[] not null default '{}',
  description text not null default '',
  responsibilities text[] not null default '{}',
  required_skills text[] not null default '{}',
  qualifications text[] not null default '{}',
  experience_level text not null default 'intermediate'
    check (experience_level in ('entry', 'intermediate', 'senior', 'specialist')),
  eligible_countries text[] not null default '{}',
  is_remote boolean not null default false,
  compensation_min numeric,
  compensation_max numeric,
  currency text not null default 'USD',
  compensation_model text not null default 'task_based'
    check (compensation_model in ('hourly', 'task_based')),
  project_duration text,
  time_commitment text,
  application_requirements text[] not null default '{}',
  assessment_requirements text[] not null default '{}',
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'pending_approval', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references public.app_users(id) on delete set null,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists opportunities_publication_status_idx
  on public.opportunities (publication_status, published_at desc);

-- -----------------------------------------------------------------------------
-- Organizations, memberships and invitations (multi-tenant foundation)
-- -----------------------------------------------------------------------------

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  legal_entity_name text not null default '',
  industry text not null default '',
  website text not null default '',
  country text not null default '',
  timezone text not null default 'UTC',
  billing_currency text not null default 'USD',
  billing_contact_email text not null default '',
  primary_representative text not null default '',
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending_review', 'verified', 'action_required')),
  onboarding_completed boolean not null default false,
  onboarding_step integer not null default 1 check (onboarding_step between 1 and 10),
  project_goals text[] not null default '{}',
  domain_focus text[] not null default '{}',
  preferred_workforce_size text not null default '',
  security_notes text not null default '',
  confidentiality_accepted boolean not null default false,
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  role text not null default 'viewer'
    check (role in ('owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer')),
  status text not null default 'active'
    check (status in ('active', 'invited', 'suspended')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists organization_members_user_id_idx
  on public.organization_members (user_id, status);

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null default 'viewer'
    check (role in ('owner', 'admin', 'project_manager', 'reviewer', 'billing_manager', 'viewer')),
  invited_by uuid references public.app_users(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organization_invitations_org_idx
  on public.organization_invitations (organization_id);

-- -----------------------------------------------------------------------------
-- Company projects, datasets, invitations, shortlists and task batches
-- -----------------------------------------------------------------------------

create table if not exists public.company_projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  organization_name text not null default '',
  title text not null check (char_length(title) between 3 and 180),
  short_description text not null default '',
  workflow_type text not null default 'Response evaluation',
  domains text[] not null default '{}',
  required_skills text[] not null default '{}',
  required_languages text[] not null default '{}',
  eligible_countries text[] not null default '{}',
  experience_level text not null default 'intermediate'
    check (experience_level in ('entry', 'intermediate', 'senior', 'specialist')),
  identity_verification_required boolean not null default false,
  linkedin_verification_required boolean not null default false,
  assessment_required boolean not null default false,
  data_types text[] not null default '{}',
  dataset_id uuid,
  target_contributor_count integer not null default 1 check (target_contributor_count >= 0),
  visibility text not null default 'invite_only'
    check (visibility in ('public', 'invite_only', 'qualified_pool')),
  start_date date,
  end_date date,
  expected_weekly_hours numeric not null default 0,
  milestones jsonb not null default '[]'::jsonb,
  compensation_model text not null default 'task_based'
    check (compensation_model in ('hourly', 'task_based')),
  rate_amount numeric,
  currency text not null default 'USD',
  estimated_task_count integer not null default 0,
  estimated_hours_total numeric not null default 0,
  calculated_budget_cap numeric,
  quality_mode text not null default 'single_review'
    check (quality_mode in ('single_review', 'double_review', 'multiple_review', 'consensus', 'escalation')),
  sampling_percentage integer not null default 25 check (sampling_percentage between 1 and 100),
  rubric_criteria text[] not null default '{}',
  confidentiality_agreed boolean not null default false,
  ip_terms_agreed boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'under_review', 'active', 'paused', 'completed', 'archived')),
  is_synthetic boolean not null default false,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists company_projects_organization_idx
  on public.company_projects (organization_id, status);

create table if not exists public.company_datasets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.company_projects(id) on delete set null,
  name text not null,
  project_title text not null default '',
  data_types text[] not null default '{}',
  schema_summary text not null default '',
  item_count integer not null default 0 check (item_count >= 0),
  version text not null default 'v1.0',
  retention_days integer not null default 90 check (retention_days >= 0),
  pii_redaction_policy text not null default '',
  status text not null default 'registered_metadata'
    check (status in ('registered_metadata', 'schema_validated', 'archived')),
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists company_datasets_organization_idx
  on public.company_datasets (organization_id);

alter table public.company_projects
  drop constraint if exists company_projects_dataset_fk;
alter table public.company_projects
  add constraint company_projects_dataset_fk
  foreign key (dataset_id) references public.company_datasets(id) on delete set null;

create table if not exists public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  message text not null default '',
  status text not null default 'sent'
    check (status in ('sent', 'accepted', 'declined', 'withdrawn')),
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_invitations_contributor_idx
  on public.project_invitations (contributor_id);

create table if not exists public.project_shortlists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.company_projects(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique nulls not distinct (organization_id, project_id, contributor_id)
);

create index if not exists project_shortlists_org_idx
  on public.project_shortlists (organization_id);

create table if not exists public.project_assignments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  status text not null default 'invited'
    check (status in (
      'invited', 'application_available', 'applied', 'under_review',
      'qualification_required', 'training_required', 'qualified', 'active',
      'paused', 'completed', 'withdrawn', 'not_selected'
    )),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, contributor_id)
);

create index if not exists project_assignments_contributor_idx
  on public.project_assignments (contributor_id, status);

create table if not exists public.task_batches (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  title text not null,
  total_items integer not null default 0 check (total_items >= 0),
  completed_items integer not null default 0 check (completed_items >= 0),
  in_review_items integer not null default 0 check (in_review_items >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'open', 'in_review', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_batches_project_idx on public.task_batches (project_id);

-- -----------------------------------------------------------------------------
-- Tasks, assignments, submissions, QA reviews and deliverables
-- -----------------------------------------------------------------------------

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  batch_id uuid references public.task_batches(id) on delete set null,
  title text not null,
  format text not null default 'ai_response_evaluation',
  instructions jsonb not null default '[]'::jsonb,
  required_skills text[] not null default '{}',
  compensation_model text not null default 'task_based'
    check (compensation_model in ('hourly', 'task_based')),
  compensation_rate numeric,
  currency text not null default 'USD',
  quality_criteria text[] not null default '{}',
  estimated_minutes integer,
  deadline_at timestamptz,
  submission_expectations jsonb not null default '[]'::jsonb,
  supporting_material jsonb not null default '[]'::jsonb,
  is_practice_exercise boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_project_idx on public.tasks (project_id);

create table if not exists public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  status text not null default 'available'
    check (status in (
      'available', 'accepted', 'in_progress', 'submitted', 'awaiting_review',
      'approved', 'revision_required'
    )),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, contributor_id)
);

create index if not exists task_assignments_contributor_idx
  on public.task_assignments (contributor_id, status);

create table if not exists public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  project_id uuid not null references public.company_projects(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  submission_reference text not null unique,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'awaiting_review', 'approved', 'revision_required')),
  response_payload jsonb not null default '{}'::jsonb,
  reviewer_feedback text,
  submitted_at timestamptz,
  is_practice_exercise boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_submissions_contributor_idx
  on public.task_submissions (contributor_id, status);
create index if not exists task_submissions_project_idx
  on public.task_submissions (project_id);

create table if not exists public.qa_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  submission_id uuid references public.task_submissions(id) on delete cascade,
  project_title text not null default '',
  task_title text not null default '',
  submission_reference text not null default '',
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  contributor_name text not null default '',
  quality_mode text not null default 'single_review'
    check (quality_mode in ('single_review', 'double_review', 'multiple_review', 'consensus', 'escalation')),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'revision_requested', 'rejected', 'escalated')),
  rubric_scores jsonb not null default '{}'::jsonb,
  reviewer_id uuid references public.app_users(id) on delete set null,
  reviewer_notes text not null default '',
  response_excerpt text not null default '',
  is_synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint qa_reviews_no_self_review check (reviewer_id is null or reviewer_id <> contributor_id)
);

create index if not exists qa_reviews_project_idx
  on public.qa_reviews (project_id, status);

create table if not exists public.deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.company_projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  format text not null default 'JSONL + QA Summary',
  storage_reference text,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'approved', 'rejected')),
  submitted_by uuid references public.app_users(id) on delete set null,
  approved_by uuid references public.app_users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deliverables_project_idx on public.deliverables (project_id);

-- -----------------------------------------------------------------------------
-- Time tracking, earnings, payouts and invoices (financial records)
-- -----------------------------------------------------------------------------

create table if not exists public.time_sessions (
  id uuid primary key default gen_random_uuid(),
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  project_id uuid not null references public.company_projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  compensation_model text not null default 'hourly'
    check (compensation_model in ('hourly', 'task_based')),
  state text not null default 'not_started'
    check (state in (
      'not_started', 'running', 'paused', 'submitted', 'awaiting_approval',
      'approved', 'disputed'
    )),
  started_at timestamptz,
  ended_at timestamptz,
  active_seconds integer not null default 0 check (active_seconds >= 0),
  approved_seconds integer check (approved_seconds is null or approved_seconds >= 0),
  events jsonb not null default '[]'::jsonb,
  is_practice_preview boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists time_sessions_contributor_idx
  on public.time_sessions (contributor_id, state);

create table if not exists public.earnings (
  id uuid primary key default gen_random_uuid(),
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  project_id uuid not null references public.company_projects(id) on delete cascade,
  source_type text not null
    check (source_type in ('task_submission', 'time_session', 'adjustment')),
  source_reference_id text not null default '',
  compensation_type text not null default 'task_based'
    check (compensation_type in ('hourly', 'task_based')),
  amount numeric not null default 0,
  currency text not null default 'USD',
  status text not null default 'estimated'
    check (status in (
      'estimated', 'submitted', 'under_review', 'approved', 'payable', 'paid', 'adjustment'
    )),
  recorded_at timestamptz not null default now(),
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists earnings_contributor_idx
  on public.earnings (contributor_id, status);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  reference text not null unique,
  amount numeric not null default 0,
  currency text not null default 'USD',
  status text not null default 'not_eligible'
    check (status in ('not_eligible', 'pending', 'processing', 'paid', 'failed', 'on_hold', 'requires_action')),
  method_summary text not null default '',
  initiated_at timestamptz not null default now(),
  settled_at timestamptz,
  status_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payouts_contributor_idx
  on public.payouts (contributor_id, status);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_number text not null unique,
  period_label text not null default '',
  amount numeric not null default 0,
  currency text not null default 'USD',
  status text not null default 'draft'
    check (status in ('draft', 'issued', 'paid', 'pending_review')),
  issued_at timestamptz,
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists invoices_organization_idx
  on public.invoices (organization_id, status);

-- -----------------------------------------------------------------------------
-- Notifications, support tickets and disputes
-- -----------------------------------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid references public.app_users(id) on delete cascade,
  recipient_organization_id uuid references public.organizations(id) on delete cascade,
  category text not null default 'system',
  title text not null,
  summary text not null default '',
  detail text not null default '',
  action_href text,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recipient_user_id is not null or recipient_organization_id is not null)
);

create index if not exists notifications_user_idx
  on public.notifications (recipient_user_id, read);
create index if not exists notifications_org_idx
  on public.notifications (recipient_organization_id, read);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  reference_number text not null unique,
  subject text not null,
  category text not null default 'general'
    check (category in ('assessment', 'account', 'project', 'task', 'compensation', 'verification', 'general')),
  description text not null default '',
  status text not null default 'draft_local_preview'
    check (status in ('draft_local_preview', 'submitted', 'in_review', 'resolved')),
  attachment_names text[] not null default '{}',
  responses jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_contributor_idx
  on public.support_tickets (contributor_id);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  category text not null default 'quality_review'
    check (category in ('quality_review', 'time_approval', 'payout', 'project_terms')),
  parties_summary text not null default '',
  status text not null default 'open'
    check (status in ('open', 'investigating', 'resolved', 'closed')),
  summary text not null default '',
  opened_by uuid references public.app_users(id) on delete set null,
  project_id uuid references public.company_projects(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists disputes_status_idx on public.disputes (status);

-- -----------------------------------------------------------------------------
-- Audit and platform settings
-- -----------------------------------------------------------------------------

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.app_users(id) on delete set null,
  actor_email text not null default '',
  actor_role text not null default '',
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  summary text not null default '',
  request_id text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx
  on public.audit_logs (actor_id);

create table if not exists public.platform_settings (
  id text primary key default 'global' check (id = 'global'),
  platform_name text not null default 'OppSift',
  operating_entity text not null default 'Orvantis Group LLC',
  supported_currencies text[] not null default '{USD,EUR,GBP,CAD,AUD}',
  supported_country_count integer not null default 140,
  default_sampling_rate_percent integer not null default 25
    check (default_sampling_rate_percent between 0 and 100),
  enforce_two_person_review_for_escalations boolean not null default true,
  preview_registration_enabled_in_dev boolean not null default true,
  updated_by uuid references public.app_users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Part 5 commercial validation, CRM and investor readiness records
-- -----------------------------------------------------------------------------

create table if not exists public.managed_pilots (
  id uuid primary key default gen_random_uuid(),
  is_synthetic_demo boolean not null default false,
  banner_label text not null default '',
  title text not null,
  client_organization text not null default '',
  primary_contact text not null default '',
  use_case_category text not null default '',
  modality text not null default 'Text / Reasoning',
  domain_expertise text[] not null default '{}',
  target_task_count integer not null default 0 check (target_task_count >= 0),
  completed_task_count integer not null default 0 check (completed_task_count >= 0),
  qa_mode text not null default 'single_review'
    check (qa_mode in ('single_review', 'double_review', 'consensus_review')),
  sampling_rate_pct numeric not null default 100,
  reviewer_agreement_pct numeric,
  revision_count integer not null default 0,
  pricing_model text not null default 'fixed_pilot'
    check (pricing_model in ('fixed_pilot', 'per_task', 'hourly_managed')),
  estimated_value_usd numeric not null default 0,
  direct_cost_budget_usd numeric not null default 0,
  stage_index integer not null default 0 check (stage_index between 0 and 11),
  stage_notes text not null default '',
  deliverable_format text not null default 'JSONL + QA Summary',
  closeout_summary text not null default '',
  linked_deliverable_slugs text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_interviews (
  id uuid primary key default gen_random_uuid(),
  segment_id text not null,
  organization_type text not null,
  respondent_role text not null,
  region text not null default '',
  research_status text not null default 'planned'
    check (research_status in ('planned', 'scheduled', 'completed', 'synthesized')),
  consent_recorded boolean not null default false,
  interview_date text not null default '',
  problem_severity text not null default 'moderate'
    check (problem_severity in ('low', 'moderate', 'high', 'critical')),
  willingness_to_evaluate_pilot text not null default 'undetermined'
    check (willingness_to_evaluate_pilot in ('undetermined', 'no', 'exploring', 'yes')),
  answers jsonb not null default '{}'::jsonb,
  key_insights text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.validation_evidence (
  id uuid primary key default gen_random_uuid(),
  hypothesis text not null,
  segment_name text not null,
  stage_index integer not null default 0 check (stage_index between 0 and 8),
  supporting_note text not null,
  evidence_ref text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 140),
  segment text not null default '',
  country text not null default '',
  website text not null default '',
  ai_focus text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.crm_organizations(id) on delete cascade,
  full_name text not null,
  role_title text not null default '',
  email text not null default '',
  channel text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.crm_organizations(id) on delete cascade,
  title text not null,
  stage_index integer not null default 0 check (stage_index between 0 and 13),
  outcome text not null default 'open'
    check (outcome in ('open', 'won', 'closed_lost')),
  estimated_value_usd numeric not null default 0,
  probability_pct numeric not null default 10 check (probability_pct between 0 and 100),
  next_action text not null default '',
  owner text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_opportunities_org_idx
  on public.crm_opportunities (organization_id);

create table if not exists public.crm_follow_ups (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.crm_opportunities(id) on delete cascade,
  due_date text not null default '',
  task_summary text not null,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.commercial_quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_code text not null unique,
  status text not null default 'draft_quotation'
    check (status in ('draft_quotation', 'proposal_preview', 'internal_review')),
  disclaimer text not null default 'DRAFT QUOTATION / PROPOSAL PREVIEW — NOT A SIGNED CONTRACT OR TAX INVOICE',
  client_organization text not null,
  use_case_title text not null,
  currency text not null default 'USD' check (currency in ('USD', 'EUR', 'GBP')),
  pricing_model text not null default 'per_task'
    check (pricing_model in ('per_task', 'hourly', 'fixed_pilot')),
  task_volume numeric not null default 0,
  estimated_minutes_per_task numeric not null default 0,
  billable_rate_per_unit numeric not null default 0,
  setup_fee numeric not null default 0,
  contributor_rate_per_hour numeric not null default 0,
  qa_overhead_pct numeric not null default 0,
  kyc_units_count numeric not null default 0,
  kyc_unit_cost numeric not null default 0,
  payment_fee_pct numeric not null default 0,
  infra_and_tooling_flat numeric not null default 0,
  target_gross_margin_floor_pct numeric not null default 35,
  timeline_weeks numeric not null default 4,
  deliverable_format text not null default '',
  legal_checklist jsonb not null default '{"msaReviewed":false,"dpaReviewed":false,"ipClauseConfirmed":false,"paymentTermsConfirmed":false}'::jsonb,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.financial_scenarios (
  id text primary key check (id in ('conservative', 'base', 'growth')),
  name text not null,
  description text not null default '',
  currency text not null default 'USD',
  payload jsonb not null default '{}'::jsonb,
  updated_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enterprise_readiness (
  id uuid primary key default gen_random_uuid(),
  topic_number integer not null default 0,
  category text not null default 'Security',
  topic text not null,
  claim_layer text not null default 'Policy',
  status text not null default 'not_started',
  owner text not null default '',
  honest_summary text not null default '',
  artifact_link text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.governance_documents (
  id uuid primary key default gen_random_uuid(),
  folder_code text not null default '',
  title text not null,
  category text not null default 'Corporate Formation',
  supply_status text not null default 'Not yet supplied',
  owner text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pitch_deck_sections (
  id uuid primary key default gen_random_uuid(),
  display_order integer not null default 0,
  title text not null,
  headline text not null default '',
  body_notes text not null default '',
  evidence_tag text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.evidence_claims (
  id uuid primary key default gen_random_uuid(),
  claim_text text not null,
  category text not null default 'Product',
  classification text not null default 'Planning Assumption',
  confidence text not null default 'Medium' check (confidence in ('High', 'Medium', 'Low')),
  source_ref text not null default '',
  approved_for_external boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.investor_pipeline (
  id uuid primary key default gen_random_uuid(),
  fund_name text not null,
  partner_name text not null default '',
  website text not null default '',
  thesis text not null default '',
  stage text not null default 'researching'
    check (stage in ('researching', 'intro_requested', 'first_meeting', 'diligence', 'passed', 'committed')),
  follow_up_date text not null default '',
  next_action text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'app_users', 'contributor_profiles', 'contributor_skills',
    'contributor_identity_verifications', 'contributor_linkedin_verifications',
    'assessments', 'assessment_questions', 'assessment_attempts', 'assessment_results',
    'opportunities', 'organizations', 'organization_members', 'organization_invitations',
    'company_projects', 'company_datasets', 'project_invitations', 'project_assignments',
    'task_batches', 'tasks', 'task_assignments', 'task_submissions', 'qa_reviews',
    'deliverables', 'time_sessions', 'earnings', 'payouts', 'invoices', 'notifications',
    'support_tickets', 'disputes', 'platform_settings', 'managed_pilots',
    'customer_interviews', 'validation_evidence', 'crm_organizations', 'crm_contacts',
    'crm_opportunities', 'crm_follow_ups', 'commercial_quotations', 'financial_scenarios',
    'enterprise_readiness', 'governance_documents', 'pitch_deck_sections',
    'evidence_claims', 'investor_pipeline'
  ] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Auth user provisioning
-- Creates only a basic contributor profile row. Administrator roles are never
-- assigned from user metadata; only server-side inserts into user_roles can
-- grant admin access.
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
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
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'member'), '@', 1)
    ),
    'contributor',
    new.email_confirmed_at is not null,
    case when new.email_confirmed_at is not null then 'profile_incomplete' else 'pending_verification' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
