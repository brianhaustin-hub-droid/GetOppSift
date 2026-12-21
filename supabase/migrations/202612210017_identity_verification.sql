-- Migration: OppSift Global Identity Verification (Phase 3)
-- Stores verification cases, signals, temporary evidence metadata, reviewer decisions, deletion receipts.
-- Raw ID images and biometric templates are NEVER stored in these tables; only metadata and evidence references.

create table if not exists public.identity_verification_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  account_type text not null check (account_type in ('contributor','company')),
  country_code text not null,
  document_type text not null check (document_type in ('passport','national_id','drivers_license','residence_permit','government_id','other')),
  document_profile_id text,
  document_profile_version text,
  status text not null default 'not_started'
    check (status in ('not_started','data_extracted','structural_validated','integrity_checked','manual_review_required','verified','failed','technical_failure','appealed')),
  assurance_level text not null default 'none'
    check (assurance_level in ('none','extraction','structural','integrity','reviewed','completed')),
  ocr_language text,
  extracted_fields jsonb not null default '{}'::jsonb,
  corrected_fields jsonb not null default '{}'::jsonb,
  mrz_type text,
  mrz_valid boolean,
  risk_outcome text check (risk_outcome is null or risk_outcome in ('low_risk','needs_additional_check','manual_review_required','high_risk_review','technical_failure')),
  consent_reference text,
  biometric_consent boolean not null default false,
  non_biometric_alternative boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  final_decision_at timestamptz
);

create index if not exists identity_cases_user_idx on public.identity_verification_cases (user_id);
create index if not exists identity_cases_status_idx on public.identity_verification_cases (status);
create index if not exists identity_cases_country_idx on public.identity_verification_cases (country_code);

create table if not exists public.identity_verification_signals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  check_category text not null,
  signal_code text not null,
  result text not null check (result in ('pass','fail','unavailable','not_run','review_required')),
  confidence numeric,
  source text not null,
  limitations text,
  requires_human_review boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists identity_signals_case_idx on public.identity_verification_signals (case_id);

create table if not exists public.identity_evidence_records (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  bucket text not null default 'identity-evidence',
  object_path text not null,
  content_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  side text not null check (side in ('front','back','passport','selfie','other')),
  encryption_status text not null default 'unencrypted' check (encryption_status in ('unencrypted','aes256gcm','disabled')),
  expires_at timestamptz not null,
  consent_reference text,
  deletion_status text not null default 'active' check (deletion_status in ('active','deleted','expired')),
  deletion_receipt_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists identity_evidence_case_idx on public.identity_evidence_records (case_id);
create index if not exists identity_evidence_user_idx on public.identity_evidence_records (user_id);
create index if not exists identity_evidence_expires_idx on public.identity_evidence_records (expires_at);

create table if not exists public.identity_reviewer_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.identity_verification_cases(id) on delete cascade,
  reviewer_id uuid not null references public.app_users(id) on delete restrict,
  decision text not null check (decision in ('approve','reject','request_info','escalate')),
  reason_code text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists identity_reviewer_case_idx on public.identity_reviewer_decisions (case_id);

create table if not exists public.identity_deletion_receipts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.identity_verification_cases(id) on delete set null,
  user_id uuid not null references public.app_users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  categories_deleted text[] not null default '{}',
  residual_retention_disclosure text,
  status text not null default 'pending' check (status in ('pending','completed','failed')),
  receipt_reference text not null,
  created_at timestamptz not null default now()
);

create index if not exists identity_deletion_user_idx on public.identity_deletion_receipts (user_id);

alter table public.identity_verification_cases enable row level security;
alter table public.identity_verification_signals enable row level security;
alter table public.identity_evidence_records enable row level security;
alter table public.identity_reviewer_decisions enable row level security;
alter table public.identity_deletion_receipts enable row level security;

-- Owner can read own case.
create policy identity_cases_select_own on public.identity_verification_cases
  for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));

-- Evidence: owner read own; admin read all (but raw access logged in app).
create policy identity_evidence_select_own on public.identity_evidence_records
  for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));

-- Deletion receipts: owner read own.
create policy identity_deletion_select_own on public.identity_deletion_receipts
  for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));

-- Signals and reviewer decisions readable by owner/admin.
create policy identity_signals_select on public.identity_verification_signals
  for select to authenticated
  using (exists (select 1 from public.identity_verification_cases c where c.id = identity_verification_signals.case_id and (c.user_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'))));

create policy identity_reviewer_select on public.identity_reviewer_decisions
  for select to authenticated
  using (exists (select 1 from public.identity_verification_cases c where c.id = identity_reviewer_decisions.case_id and (c.user_id = auth.uid() or exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'))));

-- Writes go through service role only (server-side). No direct authenticated writes.
revoke all on public.identity_verification_cases from authenticated;
revoke all on public.identity_verification_signals from authenticated;
revoke all on public.identity_evidence_records from authenticated;
revoke all on public.identity_reviewer_decisions from authenticated;
revoke all on public.identity_deletion_receipts from authenticated;

grant select on public.identity_verification_cases to authenticated;
grant select on public.identity_verification_signals to authenticated;
grant select on public.identity_evidence_records to authenticated;
grant select on public.identity_reviewer_decisions to authenticated;
grant select on public.identity_deletion_receipts to authenticated;

grant all on public.identity_verification_cases to service_role;
grant all on public.identity_verification_signals to service_role;
grant all on public.identity_evidence_records to service_role;
grant all on public.identity_reviewer_decisions to service_role;
grant all on public.identity_deletion_receipts to service_role;

-- Identity evidence bucket is created manually via Storage API only after encryption key is configured.
-- Do NOT mark it public.
