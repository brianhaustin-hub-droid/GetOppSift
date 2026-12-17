# OppSift Supabase Security Hardening (Part 6.2)

This document explains the security fixes applied on top of Part 6. The original migrations `202612170001_initial_schema.sql` and `202612170002_rls_policies.sql` are unchanged. Database changes are in `supabase/migrations/202612170003_security_hardening.sql` and `supabase/migrations/202612170004_default_privileges.sql`.

## 1. Privileged-column protection

`app_users` and `contributor_profiles` have guard triggers that protect server-owned fields:

- `app_users`: `id`, `email`, `account_type`, `email_verified`, `onboarding_status`, `is_preview_account`, `is_synthetic`.
- `contributor_profiles`: `user_id`, `verified_badges`, `is_synthetic`, `profile_views_count`.

The guards are **`SECURITY INVOKER`** functions with `search_path = ''`. They check `current_user` to allow only trusted database roles:

- `postgres` and `supabase_admin` for migrations and trusted database triggers.
- `service_role` for Express operations using the server-only secret key.

Why this is safe:

- Inside an invoker trigger, `current_user` is the role actually running the statement. It is `authenticated` for browser requests. A browser user cannot make it equal `service_role` by changing headers, form fields, JWT metadata or app roles.
- The earlier design checked `current_user` inside a `SECURITY DEFINER` trigger. In that context `current_user` is the function owner, so the check treated ordinary user updates as trusted. That design is replaced.
- Guards run on **INSERT and UPDATE**. A contributor cannot insert a profile with forged badges and cannot change protected fields later.
- Legitimate server/admin operations use the secret key after Express authentication and authorization. There is no broad browser-role bypass.

## 2. RLS policy corrections

Until Express business workflows are connected to Supabase repositories, high-risk writes are server-only. Direct browser access through the publishable key is not given permissive write rules just to make future work easier.

| Area | Browser access retained | Removed or narrowed |
| --- | --- | --- |
| Contributor profile | Read own; insert own; update own non-protected fields | Public base-table reads removed; public access uses a fixed safe view |
| Contributor skills | Read own; manage self-declared skills | Existing safe restrictions stay |
| Assessment attempts/results | Read own | All direct client INSERT/UPDATE removed; grading is server-only |
| Task assignments | Read own/tenant as before | Direct client INSERT removed; server controls assignment |
| Task submissions | Read own/tenant as before | Direct client INSERT/UPDATE removed; submission/review workflow is server-controlled |
| Time sessions | Read own | Direct client INSERT/UPDATE removed; time approval is server-controlled |
| Notifications | Recipient can update **only** the `read` column | Content, recipients and metadata cannot be changed; update is limited by column grants |
| Support tickets | Read own; insert draft/submitted with empty responses | No client UPDATE; resolved/in-review status is server-controlled |
| Disputes | Read own; insert new `open` dispute | No client UPDATE; status transitions are server-controlled |
| Financial records | Read own (contributor) or billing org roles/admin | No client INSERT/UPDATE/DELETE |
| Audit logs | Admin read; server append | No client UPDATE/DELETE; append-only trigger |

## 3. Public data exposure

RLS filters rows, not columns. Two restricted views provide safe public projections:

- `public.public_contributor_profiles`: only rows with `visibility = 'public'`. It excludes `legal_name`, `user_id`, onboarding state, consent timestamps, profile view counters and internal flags.
- `public.public_assessment_questions`: only published assessments with published questions. It exposes prompt metadata but excludes `rubric_notes` and the raw `payload` (which can contain answer keys or evaluator data).

The base tables remain owner/admin-only for reads. The views have a fixed column list, fixed filters, `security_barrier = true`, and SELECT is granted only to `authenticated`. They need the trusted migration owner to read the protected base rows because the base tables are private under RLS. They are read-only and do not expose an arbitrary query interface.

## 4. SECURITY DEFINER functions

The following functions are intentionally `SECURITY DEFINER`:

- `is_admin()`, `is_org_member(uuid)`, `has_org_role(uuid, text[])`, `is_project_org_member(uuid)`, `is_project_assignee(uuid)`, `is_task_org_member(uuid)`, `is_task_assignee(uuid)`: used by RLS policies and query tables the caller may not directly read. They only return a boolean for the current `auth.uid()` and cannot modify data.
- `handle_new_auth_user()`: an `auth.users` trigger that creates the basic `app_users` row. It must write `app_users` from the auth schema trigger. It never assigns an admin role and reads only the display name from user metadata.

All of them use `set search_path = ''` and schema-qualified references. Execute privileges are revoked from `PUBLIC`, `anon`, `authenticated` and `service_role` globally, then granted only to `authenticated` for the helper functions used by RLS policies. Trigger functions do not need direct execute grants. The function owner must be a trusted migration role (`postgres` or `supabase_admin`).

Other functions (`set_updated_at`, the privilege guards, and `prevent_audit_log_mutation`) are `SECURITY INVOKER` and have no direct execute grants.

## 5. Financial and audit retention

Protected records no longer disappear through silent parent cascades:

- `earnings`, `payouts`, `time_sessions`, `task_submissions`, `qa_reviews`, `deliverables`, `invoices`, `tasks`, `task_batches`, `project_assignments`, `project_invitations`, `support_tickets`, assessment records and verification records use `ON DELETE RESTRICT` where they reference users, projects, organizations or assessments.
- Deleting an auth user or `app_users` row fails while protected history exists. Deleting an organization or project fails while projects, invoices, submissions, earnings or similar records exist.
- Future removal of active records should use an explicit archive/soft-delete workflow after review.

`audit_logs` is append-only for application roles:

- `service_role` receives only `SELECT` and `INSERT`.
- `authenticated` has read access only under the admin RLS policy.
- A trigger blocks `UPDATE`, `DELETE` and `TRUNCATE` on `audit_logs`, even if a future grant is accidentally broadened.

**Protection boundary:** database superusers can still disable or drop the trigger, alter the table or bypass restrictions with direct DDL. The trigger protects normal application operations, including the Express service role. It does not claim to make records immutable against a database superuser.

## 6. Consistency constraints and grants

Added in migration 003 where relationships are clear:

- Assessment result must match its attempt's assessment and contributor.
- Task submissions and time sessions must match the task's project.
- Task batch must belong to the task's project.
- QA review must match the submission's project and contributor.
- Project/dataset links must use the same organization on both sides.
- Project shortlists must reference a project in the same organization.
- One active owner per organization; one pending invitation per organization/email; one LinkedIn verification record per contributor; unique non-empty application emails.
- Non-negative checks for earnings (except adjustments), payouts, invoices, project budgets and rates, and quotation/pilot values.
- Additional indexes for child foreign-key lookups.

Explicit grants are applied after revoking broad table/function defaults. `authenticated` receives SELECT on application tables (still filtered by RLS), plus only the safe write grants listed above. RLS policies do not grant SQL privileges by themselves.

Migration 004 also revokes broad default privileges in schema `public` for the application migration role `postgres`. New tables, views, functions and sequences created by application migrations therefore need explicit grants and do not inherit browser access. Default privileges owned by platform roles such as `supabase_admin` are outside the application migration role's authority and are not altered.

## 7. Preview authentication configuration

`server/env.ts` loads `.env` before authentication modules read configuration.

- Production (`NODE_ENV=production`) always disables preview endpoints and preview tokens.
- Preview authentication is enabled only in an explicit development/test environment (`NODE_ENV=development`, `NODE_ENV=test`, or `OPPSIFT_ENABLE_DEV_PREVIEW=true` outside production).
- Placeholder or weak `SESSION_SIGNING_SECRET` values (for example `YOUR_DEV_PREVIEW_SIGNING_SECRET`) disable preview auth with a warning. A valid configured secret must have at least 32 characters and enough variety.
- When no secret is configured, a random per-boot key is generated. There is no known default HMAC secret.
- `bun run dev` explicitly sets `NODE_ENV=development`. `bun run start` sets `NODE_ENV=production`. `bun run test` sets `NODE_ENV=test`.

## 8. Supabase configuration and clients

`server/config/supabase.ts` now:

- Requires HTTPS for remote `SUPABASE_URL` values. HTTP is allowed only for localhost in non-production.
- Rejects embedded URL credentials, paths/queries/fragments, placeholder values, wrong key prefixes and keys shorter than the expected format.
- Requires `sb_publishable_...` and `sb_secret_...` key formats.
- Uses a SHA-256 cache fingerprint and keeps no secret length or suffix fragments.
- Reports configuration presence only; it does not claim live connectivity or remote key validity.
- `createSupabaseUserClient(accessToken)` uses the publishable key plus a custom `accessToken` provider, so PostgREST receives the caller's bearer token and RLS evaluates as that user. It never uses the secret key.

## 9. Organization membership context

`loadTrustedIdentity()` loads all active memberships in a stable order and returns the full authorized list. A user with one active membership gets that organization automatically. A user with multiple active memberships must provide an explicit `X-OppSift-Organization-Id` value, which is checked against the database-loaded membership list. The server never picks the first row as an implicit tenant. Unauthorized selections return `403 organization_membership_forbidden`; missing selection for a multi-organization company user returns `403 organization_context_required`.

## 10. Intentional denormalization and ownership assumptions

- Snapshot fields such as `organization_name` on projects, `project_title`/`task_title`/`contributor_name` on review records, and `actor_email`/`actor_role` on audit logs are kept for historical readability. They are not trusted for authorization decisions; authorization uses IDs and membership/role tables.
- `company_projects.dataset_id` and `company_datasets.project_id` remain as an intentional bidirectional optional link because the existing domain types carry both fields. Migration 003 enforces that both sides belong to the same organization and prevents silent deletion of either side while linked.
- The database enforces at most one active `owner` per organization. The server provisioning workflow must ensure each organization gets an owner; no database constraint can require an owner before the organization row exists.
- `contributor_linkedin_verifications` is limited to one record per contributor, matching the current single-verification domain model. Historical verification events should use a separate audit/history table if needed later.

## 11. Existing frontend Supabase configuration risk

The unchanged frontend contains `src/lib/supabaseClient.ts`, `src/components/SupabaseIntegrationModal.tsx` and `src/pages/admin/AdminSupabasePage.tsx`. That screen asks for an "Anon / Public Key" but accepts any key and stores it in browser `localStorage` (`oppsift_supabase_url`, `oppsift_supabase_key`). A user could paste a server secret key into that screen, exposing it to the browser. This risk existed before Part 6, was not introduced by the backend hardening, and was deliberately not modified because `src/` is protected. It requires a separate approved frontend security task. The server never provides `SUPABASE_SECRET_KEY` to the frontend.

## 12. SQL security tests

`supabase/tests/security_hardening_test.sql` is a pgTAP suite for the synthetic Contributor A/B, Company A/B and administrator identities. It switches PostgreSQL roles (`authenticated`, `service_role`, `anon`) and JWT claims, tests denied and permitted operations, checks trigger behavior with broadened grants and spoofed claims, and rolls back all synthetic data.

Run it only against a local Supabase database after a clean migration replay:

```bash
supabase db start
supabase db reset
supabase test db supabase/tests/security_hardening_test.sql
```

`.github/workflows/supabase-database-validation.yml` runs this sequence automatically with pinned Supabase CLI `3.7.0`, then runs `bun run lint`, `bun run test` and `bun run build`. No remote Supabase project or credential is used.
