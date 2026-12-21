-- Subchunk Admin Phase 2B.2: secure account suspension, reactivation and access control.
-- Additive only. Account state is stored on app_users; history is append-only.

alter table public.app_users
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'suspended'));

alter table public.app_users
  add column if not exists suspended_at timestamptz;

alter table public.app_users
  add column if not exists suspended_by uuid references public.app_users(id) on delete set null;

alter table public.app_users
  add column if not exists suspension_reason text;

alter table public.app_users
  add column if not exists reactivated_at timestamptz;

alter table public.app_users
  add column if not exists reactivated_by uuid references public.app_users(id) on delete set null;

alter table public.app_users
  add column if not exists reactivation_reason text;

create index if not exists app_users_account_status_idx
  on public.app_users (account_status);

create table if not exists public.account_status_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  actor_id uuid references public.app_users(id) on delete set null,
  previous_status text not null check (previous_status in ('active', 'suspended')),
  new_status text not null check (new_status in ('active', 'suspended')),
  reason text not null default '',
  organization_id uuid references public.organizations(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists account_status_events_user_idx
  on public.account_status_events (user_id, created_at desc);

create index if not exists account_status_events_actor_idx
  on public.account_status_events (actor_id, created_at desc);

alter table public.account_status_events enable row level security;

drop policy if exists account_status_events_select_admin on public.account_status_events;
create policy account_status_events_select_admin on public.account_status_events
  for select to authenticated
  using (public.is_admin());

-- No insert/update/delete policy for authenticated: writes are service-role only.

grant select on public.account_status_events to authenticated;
grant select, insert on public.account_status_events to service_role;
