-- OppSift Part 7 Chunk 5: additive persistent workflow support.
-- Non-destructive. Adds nullable/defaulted columns and new tables only.
-- Existing RLS policies are not weakened; new tables are admin-read only and
-- server writes use the service role after Express authorization.

-- ---------------------------------------------------------------------------
-- Existing table additions
-- ---------------------------------------------------------------------------

alter table public.organizations
  add column if not exists settings jsonb not null default '{}'::jsonb,
  add column if not exists billing_settings jsonb not null default '{}'::jsonb;

alter table public.invoices
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.support_tickets
  add column if not exists organization_id uuid references public.organizations(id) on delete set null,
  add column if not exists requester_scope text not null default 'contributor'
    check (requester_scope in ('contributor', 'company'));

create index if not exists support_tickets_organization_idx
  on public.support_tickets (organization_id, status);

alter table public.tasks
  add column if not exists status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  add column if not exists published_at timestamptz,
  add column if not exists created_by uuid references public.app_users(id) on delete set null;

alter table public.managed_pilots
  add column if not exists objectives text not null default '',
  add column if not exists scope_summary text not null default '',
  add column if not exists customer_organization_id uuid references public.crm_organizations(id) on delete set null,
  add column if not exists created_by uuid references public.app_users(id) on delete set null,
  add column if not exists approved_by uuid references public.app_users(id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists closed_at timestamptz;

alter table public.commercial_quotations
  add column if not exists pricing_assumptions jsonb not null default '{}'::jsonb,
  add column if not exists cost_breakdown jsonb not null default '{}'::jsonb,
  add column if not exists margin_summary jsonb not null default '{}'::jsonb,
  add column if not exists version integer not null default 1 check (version >= 1),
  add column if not exists approved_by uuid references public.app_users(id) on delete set null,
  add column if not exists approved_at timestamptz;

alter table public.commercial_quotations
  drop constraint if exists commercial_quotations_status_check;
alter table public.commercial_quotations
  add constraint commercial_quotations_status_check
  check (status in ('draft_quotation', 'proposal_preview', 'internal_review', 'approved', 'archived'));

alter table public.financial_scenarios
  drop constraint if exists financial_scenarios_id_check;
alter table public.financial_scenarios
  add column if not exists is_hypothetical boolean not null default true,
  add column if not exists scenario_type text not null default 'planning_projection'
    check (scenario_type in ('planning_projection', 'hypothetical_scenario'));

alter table public.disputes
  add column if not exists resolution_notes text not null default '',
  add column if not exists resolved_by uuid references public.app_users(id) on delete set null,
  add column if not exists resolved_at timestamptz;

alter table public.assessment_results
  add column if not exists reviewed_by uuid references public.app_users(id) on delete set null;

-- ---------------------------------------------------------------------------
-- CRM notes and relationship history
-- ---------------------------------------------------------------------------

create table if not exists public.crm_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.crm_organizations(id) on delete cascade,
  opportunity_id uuid references public.crm_opportunities(id) on delete set null,
  note_type text not null default 'internal_note'
    check (note_type in ('internal_note', 'finding', 'relationship_history')),
  note_text text not null,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (organization_id is not null or opportunity_id is not null)
);

create index if not exists crm_notes_organization_idx on public.crm_notes (organization_id);
create index if not exists crm_notes_opportunity_idx on public.crm_notes (opportunity_id);

-- ---------------------------------------------------------------------------
-- Managed pilot lifecycle
-- ---------------------------------------------------------------------------

create table if not exists public.managed_pilot_milestones (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.managed_pilots(id) on delete cascade,
  title text not null,
  description text not null default '',
  due_date text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'completed', 'blocked')),
  sort_order integer not null default 0,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_pilot_milestones_pilot_idx
  on public.managed_pilot_milestones (pilot_id, sort_order);

create table if not exists public.managed_pilot_contributors (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.managed_pilots(id) on delete cascade,
  contributor_id uuid not null references public.app_users(id) on delete cascade,
  role_label text not null default 'Contributor',
  status text not null default 'assigned'
    check (status in ('assigned', 'removed')),
  assigned_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pilot_id, contributor_id)
);

create index if not exists managed_pilot_contributors_pilot_idx
  on public.managed_pilot_contributors (pilot_id);

create table if not exists public.managed_pilot_risks (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.managed_pilots(id) on delete cascade,
  title text not null,
  description text not null default '',
  severity text not null default 'moderate'
    check (severity in ('low', 'moderate', 'high', 'critical')),
  status text not null default 'open'
    check (status in ('open', 'mitigated', 'closed')),
  is_blocker boolean not null default false,
  owner text not null default '',
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_pilot_risks_pilot_idx
  on public.managed_pilot_risks (pilot_id, status);

create table if not exists public.managed_pilot_feedback (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.managed_pilots(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  feedback text not null default '',
  submitted_by_label text not null default '',
  source_label text not null default 'manual_entry',
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_pilot_feedback_pilot_idx
  on public.managed_pilot_feedback (pilot_id);

create table if not exists public.managed_pilot_reviews (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references public.managed_pilots(id) on delete cascade,
  action text not null
    check (action in ('submitted', 'approved', 'changes_requested', 'closed')),
  notes text not null default '',
  actor_id uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists managed_pilot_reviews_pilot_idx
  on public.managed_pilot_reviews (pilot_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Quotation versions, funding readiness and remediation/approval history
-- ---------------------------------------------------------------------------

create table if not exists public.quotation_versions (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.commercial_quotations(id) on delete cascade,
  version integer not null check (version >= 1),
  snapshot jsonb not null default '{}'::jsonb,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (quotation_id, version)
);

create table if not exists public.funding_readiness_reviews (
  id uuid primary key default gen_random_uuid(),
  scenario_id text references public.financial_scenarios(id) on delete set null,
  title text not null,
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'approved')),
  checklist jsonb not null default '[]'::jsonb,
  requirements_summary text not null default '',
  internal_notes text not null default '',
  is_hypothetical boolean not null default true,
  reviewer_id uuid references public.app_users(id) on delete set null,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.readiness_remediation_tasks (
  id uuid primary key default gen_random_uuid(),
  readiness_id uuid not null references public.enterprise_readiness(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'completed')),
  owner text not null default '',
  due_date text not null default '',
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists readiness_remediation_tasks_readiness_idx
  on public.readiness_remediation_tasks (readiness_id, status);

create table if not exists public.readiness_reviews (
  id uuid primary key default gen_random_uuid(),
  readiness_id uuid not null references public.enterprise_readiness(id) on delete cascade,
  action text not null check (action in ('reviewed', 'approved', 'rejected')),
  notes text not null default '',
  actor_id uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Persistent synthetic demonstration deliverables
-- ---------------------------------------------------------------------------

create table if not exists public.demo_sample_deliverables (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null,
  title text not null,
  subtitle text not null default '',
  watermark text not null default 'OPPSIFT DEMONSTRATION MATERIAL — SYNTHETIC DATA',
  format text not null default 'JSON',
  record_count_label text not null default '',
  summary text not null default '',
  schema_fields jsonb not null default '[]'::jsonb,
  sample_payload text not null default '',
  is_synthetic boolean not null default true check (is_synthetic = true),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers and indexes
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'crm_notes', 'managed_pilot_milestones', 'managed_pilot_contributors',
    'managed_pilot_risks', 'managed_pilot_feedback',
    'funding_readiness_reviews', 'readiness_remediation_tasks',
    'demo_sample_deliverables'
  ] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RLS and grants: admin SELECT only for browser clients; server writes only.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'crm_notes', 'managed_pilot_milestones', 'managed_pilot_contributors',
    'managed_pilot_risks', 'managed_pilot_feedback', 'managed_pilot_reviews',
    'quotation_versions', 'funding_readiness_reviews', 'readiness_remediation_tasks',
    'readiness_reviews', 'demo_sample_deliverables'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_admin', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_admin())',
      t || '_select_admin', t
    );
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- Atomic invitation acceptance for verified company users. Only the service role
-- may execute it; Express verifies the email and authenticated user first.
create or replace function public.accept_organization_invitation(
  p_invitation_id uuid,
  p_user_id uuid,
  p_email text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.organization_invitations%rowtype;
begin
  if auth.role() <> 'service_role' then
    raise exception 'service_role_required';
  end if;
  select * into v_inv
  from public.organization_invitations
  where id = p_invitation_id
  for update;
  if not found or v_inv.status <> 'pending' then
    raise exception 'invitation_not_found_or_not_pending';
  end if;
  if lower(v_inv.email) <> lower(p_email) then
    raise exception 'invitation_email_mismatch';
  end if;
  if exists (select 1 from public.organization_members where user_id = p_user_id) then
    raise exception 'already_in_organization';
  end if;
  insert into public.organization_members (organization_id, user_id, role, status)
  values (v_inv.organization_id, p_user_id, v_inv.role, 'active');
  update public.organization_invitations
  set status = 'accepted', updated_at = now()
  where id = p_invitation_id;
  update public.app_users
  set account_type = 'company', updated_at = now()
  where id = p_user_id;
  return v_inv.organization_id;
end;
$$;

revoke all on function public.accept_organization_invitation(uuid, uuid, text) from public;
revoke all on function public.accept_organization_invitation(uuid, uuid, text) from anon;
revoke all on function public.accept_organization_invitation(uuid, uuid, text) from authenticated;
grant execute on function public.accept_organization_invitation(uuid, uuid, text) to service_role;
