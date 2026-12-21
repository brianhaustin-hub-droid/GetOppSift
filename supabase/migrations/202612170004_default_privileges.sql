-- OppSift Part 6.3 hardening: restrictive default privileges for future objects
--
-- Migration 003 revoked broad grants on existing public objects and added
-- explicit grants. The Supabase local database also had broad default
-- privileges for new objects created by the application migration role.
-- Remove those defaults so future tables, views, functions and sequences are
-- not exposed to browser roles unless a migration grants access explicitly.
--
-- Trusted backend objects still receive explicit grants in each migration.
-- Platform-owned default privileges for roles such as supabase_admin cannot be
-- altered by the migration role; application migrations run as postgres.

alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated, service_role;
