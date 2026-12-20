-- Subchunk Admin Phase 2B.3: organization governance, suspension/reactivation and audit.
-- Additive only. Organization state stored on organizations; history is append-only.

alter table public.organizations
  add column if not exists status text not null default 'active'
    check (status in ('active', 'suspended'));

alter table public.organizations
  add column if not exists suspended_at timestamptz;

alter table public.organizations
  add column if not exists suspended_by uuid references public.app_users(id) on delete set null;

alter table public.organizations
  add column if not exists suspension_reason text;

alter table public.organizations
  add column if not exists reactivated_at timestamptz;

alter table public.organizations
  add column if not exists reactivated_by uuid references public.app_users(id) on delete set null;

alter table public.organizations
  add column if not exists reactivation_reason text;

create index if not exists organizations_status_idx
  on public.organizations (status);

create table if not exists public.organization_status_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.app_users(id) on delete set null,
  previous_status text not null check (previous_status in ('active', 'suspended')),
  new_status text not null check (new_status in ('active', 'suspended')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists organization_status_events_org_idx
  on public.organization_status_events (organization_id, created_at desc);

create index if not exists organization_status_events_actor_idx
  on public.organization_status_events (actor_id, created_at desc);

alter table public.organization_status_events enable row level security;

drop policy if exists organization_status_events_select_admin on public.organization_status_events;
create policy organization_status_events_select_admin on public.organization_status_events
  for select to authenticated
  using (public.is_admin());

grant select on public.organization_status_events to authenticated;
grant select, insert on public.organization_status_events to service_role;

-- Membership removal audit history is recorded via writeAudit; no new table needed.
" instructions">
Add organization lifecycle schema migration