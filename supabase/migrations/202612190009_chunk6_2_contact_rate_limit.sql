-- Chunk 6.2: shared atomic rate limiting for public contact submissions.
-- Additive only. No existing table, policy, function, trigger or data is changed.

create table if not exists public.contact_rate_limits (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  expires_at timestamptz not null,
  constraint contact_rate_limits_ip_window_unique unique (ip_hash, window_start)
);

create index if not exists contact_rate_limits_expires_idx
  on public.contact_rate_limits (expires_at);

alter table public.contact_rate_limits enable row level security;

-- Admin-only SELECT policy (service_role retains full access via grants).
drop policy if exists contact_rate_limits_select_admin on public.contact_rate_limits;
create policy contact_rate_limits_select_admin on public.contact_rate_limits
  for select
  to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.contact_rate_limits to service_role;

-- Atomic increment helper used by the application. Invoker is service_role only.
create or replace function public.increment_contact_rate_limit(
  p_ip_hash text,
  p_window_start timestamptz,
  p_expires_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  insert into public.contact_rate_limits (ip_hash, window_start, request_count, expires_at)
  values (p_ip_hash, p_window_start, 1, p_expires_at)
  on conflict (ip_hash, window_start)
  do update set request_count = public.contact_rate_limits.request_count + 1
  returning request_count into new_count;
  return new_count;
end;
$$;

revoke all on function public.increment_contact_rate_limit(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.increment_contact_rate_limit(text, timestamptz, timestamptz) to service_role;