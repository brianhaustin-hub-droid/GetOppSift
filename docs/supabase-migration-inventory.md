# Supabase Migration Inventory

Project: `yelrofltqtqopilosxqt` (existing project, not recreated or reset).

Last verified: 2026-12-21. All 15 local migrations are applied and recorded in
`supabase_migrations.schema_migrations` on the remote project.

| # | Migration filename | Purpose | Dependencies | Local test result | Deployed | Blocked |
|---|---|---|---|---|---|---|
| 1 | `202612170001_initial_schema.sql` | Core tables, indexes, constraints, triggers | None | Covered by foundation/security tests | Confirmed | No |
| 2 | `202612170002_rls_policies.sql` | Row level security policies and admin SELECT policy on `audit_logs` | 001 | Security hardening tests | Confirmed | No |
| 3 | `202612170003_security_hardening.sql` | Append-only audit trigger, grant hardening, SECURITY DEFINER search_path hardening | 001, 002 | Security hardening tests | Confirmed | No |
| 4 | `202612170004_default_privileges.sql` | Default table/function privileges for roles | 001-003 | Security hardening tests | Confirmed | No |
| 5 | `202612190005_chunk4_workflows.sql` | Persistent workflow support tables/functions | 001-004 | Persistent workflow tests (live opt-in) | Confirmed | No |
| 6 | `202612190006_chunk4_grants.sql` | Explicit grants for Chunk 4 workflow objects | 005 | Security hardening tests | Confirmed | No |
| 7 | `202612190007_chunk5_workflows.sql` | Chunk 5 assessment/verification/admin workflow objects | 001-006 | Persistent workflow tests | Confirmed | No |
| 8 | `202612190008_chunk6_contact_and_admin_review.sql` | Contact submissions and contact review support | 001-007 | `tests/chunk6-contact.test.ts` (local + live opt-in) | Confirmed | No |
| 9 | `202612190009_chunk6_2_contact_rate_limit.sql` | Atomic database-backed contact rate limit table and RPC | 008 | Contact tests and migration assertions | Confirmed | No |
| 10 | `202612190010_chunk6_2_1_contact_review_atomic.sql` | Atomic contact review RPC plus expiry purge function | 008, 009 | Contact review tests | Confirmed | No |
| 11 | `202612200011_company_workflows.sql` | Company workflow additions | 001-010 | Company workflow tests | Confirmed | No |
| 12 | `202612200012_account_lifecycle.sql` | `app_users` account status columns, `account_status_events` history, RLS | 001-011 | `e2e/admin-account-lifecycle.spec.ts`; security hardening migration count | Confirmed | No |
| 13 | `202612200013_organization_governance.sql` | `organizations` status columns, `organization_status_events` history, RLS | 001-012 | `e2e/admin-organization-management.spec.ts`; `e2e/admin-audit-integrity.spec.ts` | Confirmed | No |
| 14 | `202612200014_transactional_audit.sql` | Transactional `audited_mutation` RPC (whitelisted mutations + mandatory audit insert) and server-side `search_audit_logs` RPC | 001-013 | `tests/transactional-audit.test.ts` static + live rollback/duplicate/authorization/search tests | Confirmed | No |

## Review of the new migration (`202612200014`)

- Additive only: creates two functions, comments and grants. No table, column,
  policy or existing function is dropped or modified.
- No destructive SQL. No RLS policy changes.
- `audited_mutation` is `security definer` with `search_path = public` and
  accepts only whitelisted tables, operations, columns and WHERE columns.
- `audit_logs` remains append-only. The function inserts audit rows through the
  existing append-only trigger. Client roles cannot execute the function.
- `search_audit_logs` is `stable`, `security definer`, and only `service_role`
  can execute it. It returns filtered, paginated rows and filters the
  organization through `target_id` or `metadata->>'organizationId'`.

## Safe deployment procedure used

1. Compared local migration files with remote `schema_migrations`: 13 of 14
   matched before deployment.
2. Validated migration 014 inside a transaction and rolled it back (`begin; ...;
   rollback;`) using the Supabase Management API `database/query` endpoint.
3. Applied migration 014 and inserted its `schema_migrations` record in one
   transaction.
4. Verified the record and ran the live transactional-audit test suite against
   the project.

Direct Postgres connections (`db.<ref>.supabase.co:5432`) are unreachable from
this sandbox (IPv6 network unreachable), so the HTTPS Management API was used
with the existing `SUPABASE_ACCESS_TOKEN`. For future deployments, the standard
command is `npx supabase db push --remote --yes` from a network that can reach
the project database. Required credential: `SUPABASE_DB_PASSWORD` (and
`SUPABASE_ACCESS_TOKEN` for linking). No second project was created. The
database was not reset.

## Remote schema verification (2026-12-21)

Verified through the Supabase Management API `database/query` endpoint for project `yelrofltqtqopilosxqt`:

- Migration history: 14 versions `202612170001` through `202612200014`.
- Public tables: 68, all with RLS enabled.
- Indexes: 166; constraints: 335; triggers: 62.
- RPCs present: `audited_mutation`, `search_audit_logs`; execution granted only to `postgres`/`service_role`.
- Account lifecycle columns and `account_status_events` / `organization_status_events` exist.
- Row counts after synthetic cleanup: `app_users` 0, `organizations` 0, `company_projects` 0, `contact_submissions` 44, `audit_logs` 0. The project is staging and contained no real customer organization/project data.
- Live browser CI activation verified: GitHub Actions run `50770537977` on `b8f8dfe` completed success for `.github/workflows/playwright-live.yml`, including desktop and mobile live Supabase browser tests.
- Auth config: email enabled, Google OAuth disabled, phone disabled, mailer autoconfirm false, SMTP not configured.
- Storage: 0 buckets.
- No schema drift requiring correction was found; no historical migration was edited.

- `202612210015_storage_metadata_and_rls.sql` — file_records metadata table, RLS for storage.objects, private buckets metadata.
- `202612210016_file_records_visibility.sql` — adds `visibility` column to `file_records` for portfolio file access control.

## 202612210017_identity_verification.sql
- Identity verification case/signal/evidence/reviewer/deletion tables.
- RLS: owner/admin read; writes service-role only.
- identity-evidence bucket not created (manual, after encryption key configured).

## Identity Verification Frontend/Admin Implementation (2026-12-21)
- No new migration added in this pass.
- Cleanup job uses existing `identity_evidence_records.expires_at`.
- Scheduler not activated; protected admin endpoint available.

## Cloudflare hosting note (2026-12-22)

OppSift now runs on Cloudflare Workers (staging `oppsift-staging` and production `oppsift`), but the Supabase project `yelrofltqtqopilosxqt` is unchanged. No table, RLS policy, bucket, function or migration moved to D1, R2 or another project. Server-side access still uses the service-role secret from Worker secrets; the browser uses only public Supabase values. Supabase Auth Site URL is `https://getoppsift.com` (updated 2026-12-23). Redirect allowlist: `http://localhost:3000/**`, `https://getoppsift.com/**`, `https://www.getoppsift.com/**`, `https://oppsift-staging.brianm-haustin.workers.dev/**`, `https://oppsift.brianm-haustin.workers.dev/**`.
