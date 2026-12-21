-- Subchunk 7.7.5: company datasets, analytics, notifications and preferences.
-- Additive only. Writes happen through the Express API using the service role.

alter table public.notifications
  add column if not exists event_key text;

create unique index if not exists notifications_org_event_key_idx
  on public.notifications (recipient_organization_id, event_key)
  where recipient_organization_id is not null and event_key is not null;

create table if not exists public.company_user_preferences (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  in_app_notifications boolean not null default true,
  email_notifications boolean not null default true,
  notification_categories jsonb not null default
    '{"project":true,"quality":true,"talent":true,"billing":true,"system":true}'::jsonb,
  timezone text not null default 'UTC',
  date_format text not null default 'locale'
    check (date_format in ('locale', 'iso')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists company_user_preferences_org_idx
  on public.company_user_preferences (organization_id);

drop trigger if exists set_updated_at on public.company_user_preferences;
create trigger set_updated_at before update on public.company_user_preferences
  for each row execute function public.set_updated_at();

alter table public.company_user_preferences enable row level security;

drop policy if exists company_user_preferences_select_own on public.company_user_preferences;
create policy company_user_preferences_select_own on public.company_user_preferences
  for select to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.company_user_preferences to service_role;
grant select on public.company_user_preferences to authenticated;

create index if not exists company_datasets_project_idx
  on public.company_datasets (project_id);
create index if not exists company_datasets_status_idx
  on public.company_datasets (organization_id, status);
