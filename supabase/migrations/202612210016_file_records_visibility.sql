-- Migration: add visibility to file_records for portfolio files
alter table public.file_records
  add column if not exists visibility text not null default 'private'
  check (visibility in ('private', 'public'));

create index if not exists file_records_visibility_idx on public.file_records (visibility);
