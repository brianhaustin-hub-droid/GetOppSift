-- OppSift Part 6.3 hardening: restrictive default privileges for future objects
--
-- Migration 003 revoked broad grants on existing public objects and added
-- explicit grants. The Supabase local database also had broad default
-- privileges for new objects created by migration roles. Remove those defaults
-- so future tables, views, functions and sequences are not exposed to browser
-- roles unless a migration grants access explicitly.
--
-- Trusted backend objects still receive explicit grants in each migration.

-- Cover the current migration role, including PostgreSQL's built-in default
-- EXECUTE on new functions for PUBLIC.
alter default privileges in schema public
  revoke all on tables from public, anon, authenticated, service_role;

alter default privileges in schema public
  revoke all on functions from public, anon, authenticated, service_role;

alter default privileges in schema public
  revoke all on sequences from public, anon, authenticated, service_role;

-- Supabase initialization can set default privileges for postgres or
-- supabase_admin explicitly. Revoke those entries for every role that owns
-- one in the public schema.
do $$
declare
  owner_name text;
begin
  for owner_name in
    select distinct pg_catalog.pg_get_userbyid(d.defaclrole)
    from pg_catalog.pg_default_acl d
    join pg_catalog.pg_namespace n on n.oid = d.defaclnamespace
    where n.nspname = 'public'
      and pg_catalog.pg_get_userbyid(d.defaclrole) <> current_user
  loop
    execute format(
      'alter default privileges for role %I in schema public revoke all on tables from public, anon, authenticated, service_role',
      owner_name
    );
    execute format(
      'alter default privileges for role %I in schema public revoke all on functions from public, anon, authenticated, service_role',
      owner_name
    );
    execute format(
      'alter default privileges for role %I in schema public revoke all on sequences from public, anon, authenticated, service_role',
      owner_name
    );
  end loop;
end
$$;
