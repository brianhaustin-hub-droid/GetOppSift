-- Migration: Supabase Storage metadata + RLS policies
-- Buckets are created via Storage API (company-datasets, task-deliverables, contributor-portfolio), all private.

create table if not exists public.file_records (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('company-datasets','task-deliverables','contributor-portfolio')),
  object_path text not null unique,
  original_filename text not null,
  content_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  owner_uid uuid references public.app_users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete cascade,
  project_id uuid references public.company_projects(id) on delete set null,
  dataset_id uuid references public.company_datasets(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  submission_id uuid references public.task_submissions(id) on delete set null,
  is_portfolio boolean not null default false,
  version integer not null default 1,
  replaced_by uuid references public.file_records(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists file_records_org_idx on public.file_records (organization_id);
create index if not exists file_records_owner_idx on public.file_records (owner_uid);
create index if not exists file_records_dataset_idx on public.file_records (dataset_id);
create index if not exists file_records_task_idx on public.file_records (task_id);
create index if not exists file_records_submission_idx on public.file_records (submission_id);

alter table public.file_records enable row level security;

create policy file_records_select_own on public.file_records
  for select to authenticated
  using (
    owner_uid = auth.uid()
    or exists (
      select 1 from public.organization_members m
      where m.user_id = auth.uid() and m.organization_id = file_records.organization_id
    )
  );

create policy file_records_insert_own on public.file_records
  for insert to authenticated
  with check (
    owner_uid = auth.uid()
    or exists (
      select 1 from public.organization_members m
      where m.user_id = auth.uid() and m.organization_id = file_records.organization_id
    )
  );

create policy file_records_update_own on public.file_records
  for update to authenticated
  using (
    owner_uid = auth.uid()
    or exists (
      select 1 from public.organization_members m
      where m.user_id = auth.uid() and m.organization_id = file_records.organization_id
        and m.role in ('owner','admin')
    )
  )
  with check (
    owner_uid = auth.uid()
    or exists (
      select 1 from public.organization_members m
      where m.user_id = auth.uid() and m.organization_id = file_records.organization_id
        and m.role in ('owner','admin')
    )
  );

create policy file_records_delete_own on public.file_records
  for delete to authenticated
  using (
    owner_uid = auth.uid()
    or exists (
      select 1 from public.organization_members m
      where m.user_id = auth.uid() and m.organization_id = file_records.organization_id
        and m.role in ('owner','admin')
    )
  );

create policy storage_objects_select_authorized on storage.objects
  for select to authenticated
  using (
    exists (
      select 1 from public.file_records fr
      where fr.bucket = storage.objects.bucket_id
        and fr.object_path = storage.objects.name
        and (
          fr.owner_uid = auth.uid()
          or exists (
            select 1 from public.organization_members m
            where m.user_id = auth.uid() and m.organization_id = fr.organization_id
          )
        )
    )
  );

grant select, insert, update, delete on public.file_records to authenticated;
grant all on public.file_records to service_role;
