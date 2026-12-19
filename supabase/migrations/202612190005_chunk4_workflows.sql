-- OppSift Part 7 Chunk 4: additive persistent workflow tables.
-- Safe and non-destructive. Adds only new tables, indexes, triggers and policies.

create table if not exists public.saved_opportunities (
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contributor_id, opportunity_id)
);

create index if not exists saved_opportunities_contributor_idx
  on public.saved_opportunities (contributor_id);

create table if not exists public.opportunity_applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  cover_note text not null default '',
  status text not null default 'submitted'
    check (status in ('submitted', 'under_review', 'shortlisted', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opportunity_id, contributor_id)
);

create index if not exists opportunity_applications_contributor_idx
  on public.opportunity_applications (contributor_id, status);

create table if not exists public.project_training_progress (
  project_id uuid not null references public.company_projects(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  completed_step_ids text[] not null default '{}',
  acknowledgement_accepted boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project_id, contributor_id)
);

create table if not exists public.contributor_preferences (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  preferred_language text not null default 'English',
  timezone text not null default 'UTC',
  country_code text not null default '',
  notifications jsonb not null default '{"emailUpdates":true,"platformAlerts":true,"assessmentUpdates":true,"projectUpdates":true,"paymentUpdates":true}'::jsonb,
  privacy jsonb not null default '{"profileMatchingConsent":false,"dataExportRequestedAt":null,"accountDeletionRequestedAt":null}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.opportunity_applications;
create trigger set_updated_at before update on public.opportunity_applications
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.project_training_progress;
create trigger set_updated_at before update on public.project_training_progress
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.contributor_preferences;
create trigger set_updated_at before update on public.contributor_preferences
  for each row execute function public.set_updated_at();

alter table public.saved_opportunities enable row level security;
drop policy if exists saved_opportunities_select_own on public.saved_opportunities;
create policy saved_opportunities_select_own on public.saved_opportunities
  for select to authenticated using (contributor_id = auth.uid());

alter table public.opportunity_applications enable row level security;
drop policy if exists opportunity_applications_select_own on public.opportunity_applications;
create policy opportunity_applications_select_own on public.opportunity_applications
  for select to authenticated using (contributor_id = auth.uid() or public.is_admin());

alter table public.project_training_progress enable row level security;
drop policy if exists project_training_progress_select_own on public.project_training_progress;
create policy project_training_progress_select_own on public.project_training_progress
  for select to authenticated using (contributor_id = auth.uid() or public.is_admin());

alter table public.contributor_preferences enable row level security;
drop policy if exists contributor_preferences_select_own on public.contributor_preferences;
create policy contributor_preferences_select_own on public.contributor_preferences
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Writes to these workflow tables are server-controlled through Express after
-- authentication and authorization. No direct browser write policy is added.
