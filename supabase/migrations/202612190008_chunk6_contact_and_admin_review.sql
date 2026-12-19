-- Chunk 6: persistent public contact submissions and admin review.
-- Additive only. No existing table, policy, RLS, or data is changed.

create table if not exists public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  reference_id text not null unique,
  full_name text not null,
  email text not null,
  organization_name text not null default '',
  topic text not null default 'general',
  country text not null,
  message text not null,
  status text not null default 'new'
    check (status in ('new', 'reviewed', 'closed')),
  reviewed_by uuid references public.app_users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contact_submissions_created_at_idx
  on public.contact_submissions (created_at desc);
create index if not exists contact_submissions_status_idx
  on public.contact_submissions (status, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_contact_submissions_updated_at on public.contact_submissions;
create trigger set_contact_submissions_updated_at
  before update on public.contact_submissions
  for each row execute function public.set_updated_at();

alter table public.contact_submissions enable row level security;

drop policy if exists contact_submissions_select_admin on public.contact_submissions;
create policy contact_submissions_select_admin on public.contact_submissions
  for select
  to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.contact_submissions to service_role;
grant select on public.contact_submissions to authenticated;
