# OppSift Supabase Backend Setup (Part 6)

This document explains the Supabase PostgreSQL and Supabase Auth foundation added to the OppSift backend.

The existing OppSift React/Vite frontend was not modified in Part 6 or Part 6.2. Express remains the principal business API. The browser never receives the Supabase secret key.

Part 6.2 security hardening is applied in `supabase/migrations/202612170003_security_hardening.sql`. See `docs/supabase-security-hardening.md` for the security design, trigger rationale, views, retention rules and SQL tests.

---

## 1. Dependencies installed

- `@supabase/supabase-js` (`^2.120.1`) — already present in `package.json`; used by the new server-side Supabase foundation.
- `@google/genai` — **removed** from `package.json` (it had no imports anywhere in the repository).

No other packages were added. The project package manager is Bun (`bun.lock`).

## 2. Firebase / Firestore backend integrations removed

There was **no Firebase, Firebase Admin, Firebase Auth or Firestore initialization in the Express backend** (`server/`, `server.ts`) before Part 6. The backend used in-memory development stores.

In Part 7 Chunk 3 the frontend authentication was migrated from Firebase Auth/Firestore to Supabase Auth. The remaining Firebase items were then removed:

| Item | Status |
| --- | --- |
| `firebase` package in `package.json` / `bun.lock` | Removed with `bun remove firebase`. |
| `VITE_FIREBASE_*` in `.env.example` | Removed. |
| `firestore.rules`, `firebase-blueprint.json` | Removed. |
| `src/lib/firebase.ts` | Removed. |

The Express server has no Firebase or Firestore initialization. Automated tests check that no server file imports Firebase, Firestore or Gemini, and that no frontend source file imports Firebase.

## 3. Gemini / Google AI backend integrations removed

- No server file imported Gemini, `@google/genai`, `@google/generative-ai` or Vertex AI.
- `@google/genai` was removed from `package.json` and the lockfile.
- `GEMINI_API_KEY` was removed from `.env.example`.
- `metadata.json` no longer declares the `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` capability.
- No Gemini replacement was configured.

## 4. New backend architecture

```
React/Vite frontend (unchanged)
        |
        v
Express API (existing routes preserved)
  - server/middleware/supabase-auth.ts   verifies Bearer token (preview or Supabase)
  - server/services/supabase/            Supabase Auth verification + identity resolution
  - server/repositories/                 trusted DB reads (profiles, roles, membership)
  - server/config/supabase.ts            env validation + server clients
        |
        v
Supabase Auth  -->  Supabase PostgreSQL (RLS on every table)
```

Key files:

- `server/config/supabase.ts` — server environment validation and lazy clients.
  - `getSupabasePublishableServerClient()` — verifies access tokens.
  - `getSupabaseAdminClient()` — secret-key client. **Bypasses RLS.** Use only after Express authentication and authorization.
  - `createSupabaseUserClient(accessToken)` — user-scoped client that respects RLS.
  - Never logs key values.
- `server/middleware/supabase-auth.ts` — `attachAuth`:
  1. Reads `Authorization: Bearer <token>`.
  2. Development preview tokens (`typ: "OSPT"`) use the existing preview signer (non-production only).
  3. All other tokens are verified with Supabase Auth (`auth.getUser`).
  4. The application profile, roles and organization membership are loaded from database tables (`app_users`, `user_roles`, `organization_members`), never from browser data or user-editable metadata.
  5. Invalid, expired or missing tokens are rejected by `requireAuth` with 401/403.
- `server/repositories/supabaseIdentityRepository.ts` — trusted identity queries.
- `server/services/supabase/supabaseAuthService.ts` — token verification and claim mapping.
- `server.ts` — calls `logSupabaseConfigurationStatus()` on startup. A missing configuration prints a clear warning and does not crash development-only preview features.
- `GET /api/health` — reports `supabaseConfigured` and required key names (never values).

Existing API routes, response shapes, preview auth and Part 5 commercial endpoints are preserved.

## 5. Create a Supabase project

1. Sign in at <https://supabase.com/dashboard>.
2. Create a new project and choose a strong database password.
3. Wait until the database is ready.

## 6. Where to get the project URL and API keys

In the Supabase dashboard for your project:

- **Project URL:** Project Settings → Data API (or API) → Project URL (`https://<project-ref>.supabase.co`).
- **Publishable key:** Project Settings → API Keys → Publishable key (`sb_publishable_...`).
- **Secret key:** Project Settings → API Keys → Secret keys (`sb_secret_...`).

The secret key bypasses Row Level Security. Keep it on the server only.

## 7. Environment variables

Server-side (Express):

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public publishable key used to verify tokens |
| `SUPABASE_SECRET_KEY` | Server-only secret key for privileged database operations |

Frontend public variables (browser-safe, read at build time; not used by the server):

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Public project origin for Supabase Auth in the frontend |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable key (`sb_publishable_...`) for Supabase Auth in the frontend |

`VITE_SUPABASE_ANON_KEY` is no longer read and was removed from `.env.example`. Never put `SUPABASE_SECRET_KEY` in a `VITE_` variable. Never commit real values. `.env.example` contains placeholders only. The frontend now rejects a missing, placeholder, secret or non-publishable key and no longer accepts credentials typed into the browser (see section 16).

## 8. Local development configuration

1. Copy `.env.example` to `.env`.
2. Fill in `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from your Supabase project.
3. Leave the placeholder values unchanged if you only want to use the development preview sessions; the server will report Supabase as not configured.
4. Run the development server:

```bash
bun install
bun run dev
```

`bun run dev` sets `NODE_ENV=development` and starts the existing Express server with Vite middleware on port 3000. Preview login (`/api/v1/auth/preview/login`) works only in an explicit non-production preview environment (`NODE_ENV=development`, `NODE_ENV=test`, or `OPPSIFT_ENABLE_DEV_PREVIEW=true` outside production). Production mode always disables preview auth. A placeholder or weak `SESSION_SIGNING_SECRET` disables preview auth; leave it empty to use an ephemeral random per-boot key.

## 9. Apply database migrations

Migrations are version-controlled in `supabase/migrations/`:

1. `202612170001_initial_schema.sql` — foundational tables, constraints, indexes, `updated_at` triggers, and the `auth.users` provisioning trigger.
2. `202612170002_rls_policies.sql` — Row Level Security on every table, authorization helper functions, initial guard triggers, and anonymous-access revocation.
3. `202612170003_security_hardening.sql` — corrected RLS writes, safe public views, hardened `SECURITY DEFINER`/`SECURITY INVOKER` triggers, retention constraints, consistency constraints, audit-log append-only protection, and explicit grants.
4. `202612170004_default_privileges.sql` — removes broad Supabase default privileges in `public` so future objects require explicit grants.

Automated validation uses the pinned Supabase CLI (`3.7.0`) and `supabase/config.jsonc`. The GitHub Actions workflow `.github/workflows/supabase-database-validation.yml` starts a local PostgreSQL container, resets a clean database with all migrations and `supabase/seed.sql`, runs the pgTAP security suite, then runs TypeScript, application tests and the frontend build. No remote Supabase project or secret is used.

Apply them with the Supabase CLI (recommended):

```bash
# Link to your project (requires SUPABASE_ACCESS_TOKEN or interactive login)
supabase link --project-ref <your-project-ref>
supabase db push
```

Or paste each migration in order into the Supabase SQL Editor.

Optional local synthetic seed (development only, never production):

```bash
supabase db reset          # local database only; runs migrations + supabase/seed.sql
# or run supabase/seed.sql manually against a local/testing database
```

Verify:

```bash
supabase migration list
```

Do not run destructive migrations against a remote project without explicit approval. The migrations in this repository create or replace objects and replace some constraints; they do not drop tables or delete application data. Migration 003 adds restrictive foreign keys that prevent deleting protected financial and business history.

## 10. How to test Supabase Auth

1. In the Supabase dashboard, enable **Email** provider under Authentication → Providers.
2. For local testing, add `http://localhost:3000` to Authentication → URL Configuration.
3. Create a test user in Authentication → Users (do not use a production administrator account for testing).
4. The `on_auth_user_created` trigger creates an `app_users` row with `account_type = 'contributor'` and no administrator role. This is intentional: no default admin exists and no admin role is read from user metadata.
5. To grant a test administrator role (server/database only, never from the client):

```sql
insert into public.user_roles (user_id, role)
values ('<auth-user-uuid>', 'admin')
on conflict do nothing;
```

6. Test the API with the access token from Supabase Auth:

```bash
curl -H "Authorization: Bearer <access-token>" http://localhost:3000/api/v1/auth/me
```

Expected results:

| Request | Expected |
| --- | --- |
| No Authorization header | `401 unauthorized` |
| Malformed or invalid token | `401 invalid_token` (or `503 supabase_not_configured` when Supabase env is missing) |
| Expired token | `401 expired_token` |
| Valid token without `app_users` row | `403 profile_not_provisioned` |
| Valid token for a preview/synthetic row | `403 preview_account_forbidden` |
| Valid token with provisioned profile | `200` with trusted role and organization data |
| Contributor calling `/api/v1/admin/*` | `403 forbidden` |
| Company A accessing Company B project | `403 forbidden_tenant` |

Development preview accounts (`dev-preview-*`) are synthetic in-memory records. They cannot log in through Supabase Auth and are rejected in production builds. They never become real production accounts automatically.

## 11. How RLS and organization isolation work

Every application table has `ENABLE ROW LEVEL SECURITY`. Policies use these helper functions:

- `is_admin()` — true only when `auth.uid()` has an `admin` row in `user_roles`.
- `is_org_member(org_id)` — active membership in the organization.
- `has_org_role(org_id, roles[])` — active membership with an allowed team role.
- `is_project_org_member(project_id)` / `is_project_assignee(project_id)` — project ownership or assignment.
- `is_task_org_member(task_id)` / `is_task_assignee(task_id)` — task visibility.

Main guarantees:

- **Contributors** read only their own private profiles, skills, verification records, assessments, submissions, time sessions, earnings, payouts, notifications and support tickets. Public portfolio data is readable only through the restricted `public_contributor_profiles` view, which excludes legal names, onboarding state, consent records, counters and internal flags. Private rows are not readable by other contributors.
- **Companies** read only their own organization, members, invitations, projects, datasets, tasks, submissions, QA reviews and invoices (invoices require `owner`, `admin` or `billing_manager`).
- **Administrators** read only what policies explicitly allow (`is_admin()`), and only when a trusted `user_roles` row exists.
- **No self-promotion:** `user_roles` and `organization_members` have read-only policies; writes require the server secret key. `SECURITY INVOKER` guard triggers block client INSERT and UPDATE changes to privileged `app_users` columns and server-owned `contributor_profiles` fields such as `verified_badges` and counters.
- **Browser writes are minimal:** direct client INSERT/UPDATE policies for assessment attempts/results, task assignments, task submissions and time sessions were removed. These workflows are server-controlled until persistent repositories are connected. Notification recipients may update only the `read` column. Support tickets and disputes can be created in safe initial states only; status changes are server-controlled.
- **Financial records** (`earnings`, `payouts`, `invoices`) are restricted to the owner, authorized billing roles, or administrators.
- **Part 5 commercial/CRM/investor tables** are administrator-read only.
- **No self-approval:** `qa_reviews` has a database constraint preventing `reviewer_id = contributor_id`.
- **Anonymous access** to application tables and functions is revoked. Public pages continue to use the Express API.
- **Audit logs** are append-only for application roles; `service_role` can select and insert only, and triggers block update, delete and truncate.
- **Financial/business retention:** restrictive foreign keys prevent cascading deletion of earnings, payouts, time sessions, submissions, QA reviews, deliverables, invoices, projects, organizations, assessment records and verification records while history exists.

The secret key bypasses RLS. Express enforces authorization (role, organization and tenant checks) before any secret-key operation. RLS is not the protection layer for secret-key calls.

### Testing RLS

- Always-run tests check static coverage: every table enables RLS and has at least one policy, privilege tables have no client write policies, and migration 003 contains the hardening controls. `tests/supabase-security-hardening.test.ts` also checks configuration, user-scoped client headers, membership selection and production preview fail-closed behavior.
- `supabase/tests/security_hardening_test.sql` is a pgTAP suite for the synthetic identities (Contributor A/B, Company A/B, administrator). It switches PostgreSQL roles and JWT claims and tests denied and permitted operations. Run it against a local Supabase database with `supabase db start`, `supabase db reset` and `supabase test db supabase/tests/security_hardening_test.sql`. It runs in a rolled-back transaction. GitHub Actions executes this suite automatically for the validation branch and relevant pull requests.
- `tests/supabase-rls.runtime.test.ts` runs read-only anonymous-access checks against a configured project. Without credentials these tests are skipped and reported as blocked.
- Cross-user, cross-organization, contributor, company and administrator authorization checks against the Express API run in `tests/part5-e2e.test.ts` and `tests/supabase-foundation.test.ts`.

## 12. Dashboard settings that still require manual configuration

- Create the Supabase project and copy URL/keys into server environment variables.
- Enable the Email auth provider.
- Configure Site URL and redirect URLs (for local development: `http://localhost:3000`).
- Apply the SQL migrations.
- Create test users and (if needed for testing) assign `admin` in `user_roles` from the server/SQL console.
- Decide whether email confirmation is required before sign-in.
- Do not enable Google or other social OAuth providers in this phase.

## 13. Integrations intentionally left unconfigured

These are not activated in Part 6 and must not report fake success:

- Payment processors and payout providers (`paymentProviderConfigured: false`).
- Contributor payouts and KYC/identity verification providers.
- External email delivery providers (Supabase Auth email uses Supabase's built-in test service until configured).
- Production file storage (Supabase Storage is a later, separately approved phase).
- External AI model APIs (Gemini/Google AI removed; none configured).
- Third-party analytics.

Existing interfaces remain in place and mark these as unconfigured.

## 14. Staging connection (Part 7, Chunk 1)

Part 7 connects the existing Express backend configuration to the Supabase staging project. This chunk does **not** apply remote migrations, seed data, create/delete records, or change frontend authentication or any file in `src/`.

### Staging environment configuration

Project runtime variables must be supplied by the environment (for example, Freebuff Project settings → Secrets). Express loads environment variables through `server/env.ts` (`dotenv` reads `.env` only for local development) and validates them in `server/config/supabase.ts`. The ignored `.env.local` file is not read by the Express server. Do not create a repository file containing real credentials.

| Variable | Owner | Requirement |
| --- | --- | --- |
| `SUPABASE_URL` | Server | Staging project origin, `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Server | Publishable key (`sb_publishable_...`) for Auth token verification |
| `SUPABASE_SECRET_KEY` | Server only | Secret key (`sb_secret_...`); bypasses RLS; never exposed to Vite or the browser |
| `VITE_SUPABASE_URL` | Frontend build | Browser-safe staging project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend build | Browser-safe staging publishable key, reserved for the next frontend authentication chunk |

`VITE_SUPABASE_ANON_KEY` is the legacy frontend variable currently read by `src/lib/supabaseClient.ts`. It remains documented in `.env.example` until the frontend migration. `VITE_SUPABASE_PUBLISHABLE_KEY` is the staging-compatible name and is already present in `.env.example` as a placeholder. Never define `VITE_SUPABASE_SECRET_KEY`.

### Client separation and server-only secret handling

The existing architecture is reused without duplicate clients:

- `getSupabasePublishableServerClient()` uses the publishable key and verifies Supabase Auth access tokens.
- `createSupabaseUserClient(accessToken)` uses the publishable key plus the caller's access token, so PostgREST applies Row Level Security as that user.
- `getSupabaseAdminClient()` uses the secret key exclusively on the server for privileged operations. Express must verify the Supabase token and load roles/memberships from trusted database rows before using it. The admin client is never selected from a browser role or token, and the secret key is never sent to the frontend.
- Development preview tokens (`typ: "OSPT"`) remain limited to non-production environments. Production disables preview authentication.
- The server config rejects missing values, placeholders, non-HTTPS remote URLs, wrong key prefixes and equal publishable/secret keys, and returns no clients until configuration is valid.

### Connectivity status

Run the read-only diagnostic:

```bash
bun run supabase:check
```

It reports these stages without printing values:

1. `credentials_missing` or `credentials_invalid` — no network call is made.
2. `endpoint_unreachable` — the configured project did not answer `GET /auth/v1/health`.
3. `authentication_unreachable` — the endpoint answered, but the Auth health response was not healthy.
4. `database_schema_not_installed` — Auth is reachable, but at least one required table (`app_users`, `user_roles`, `contributor_profiles`, `organizations`, `organization_members`, `company_projects`) is missing.
5. `database_access_unverified` — the server secret-key client could not complete the read-only schema probe.
6. `connected` — endpoint, Auth health, required table existence and database access were verified.

The check sends only a GET to `/auth/v1/health` with the publishable key, then uses the existing secret-key server client for read-only `select('*').limit(0)` probes. It does not create, update or delete rows. The report always sets `readOnly: true` and `liveUserAuthenticationTested: false`; `connected` does not prove that a real Supabase user can sign in or that RLS works for a live user.

**Status at the end of Part 7 Chunk 1 (2026-12-17):** `credentials_missing`. The execution environment contained `SUPABASE_SECRET_KEY` only. `bun run supabase:check` reported missing server names `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`; the frontend names `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` were also missing from the environment. Network, Auth, schema and database-access verification did not run because required credentials were incomplete. The existing Express health endpoint returned HTTP 200 with `supabaseConfigured: false` and the same two missing server key names. No staging record was read, created, changed or deleted.

### Frontend configuration boundary and required next-chunk changes

Inspection of the unchanged frontend found:

- `src/lib/supabaseClient.ts` reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. It does not read `VITE_SUPABASE_PUBLISHABLE_KEY` and does not reference `SUPABASE_SECRET_KEY`.
- `src/lib/supabaseClient.ts` lets browser `localStorage` override the URL and key (`oppsift_supabase_url`, `oppsift_supabase_key`). The admin screen can therefore accept a pasted key, including a secret key. This remains an open frontend risk because `src/` is unchanged in this chunk.
- `src/components/SupabaseIntegrationModal.tsx` labels the field "Anon / Public Key" and mentions `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `vite.config.ts` keeps the default `VITE_` environment prefix, so non-`VITE_` variables such as `SUPABASE_SECRET_KEY` are not inserted into frontend bundles. The production build (19 files in `dist/`) was scanned without printing values: the actual secret value, the `SUPABASE_SECRET_KEY` variable name and the server key value from the ignored `.env.local` did not appear. The literal prefix `sb_secret_` does appear inside the bundled `@supabase/supabase-js` library key-format check; it is not a credential.

Exact changes required in the approved frontend authentication chunk:

1. Update `src/lib/supabaseClient.ts` to read `VITE_SUPABASE_PUBLISHABLE_KEY` (with a temporary `VITE_SUPABASE_ANON_KEY` fallback only if explicitly approved), update the missing-variable name, and reject values that do not start with `sb_publishable_` or legacy public anon format.
2. Remove the arbitrary `localStorage` secret-entry override or restrict browser overrides to a validated public publishable value. Do not allow a secret key to be saved in the browser.
3. Update `src/components/SupabaseIntegrationModal.tsx` to use the publishable-key label and text, and remove any flow that invites users to paste server keys.
4. Update `tests` and `.env.example` expectations for `VITE_SUPABASE_PUBLISHABLE_KEY`, then decide whether to keep or remove the legacy `VITE_SUPABASE_ANON_KEY` name.
5. Migrate `src/lib/firebase.ts`, `src/services/authService.ts` and `src/hooks/useAuth.tsx` from Firebase Auth/Firestore to Supabase Auth in a separate approved chunk. Send the Supabase access token to the Express API and use `/api/v1/auth/me` for trusted role and organization claims. Remove Firebase packages, variables and project files only after the frontend migration is verified.
6. Keep all `VITE_` variables browser-safe. Never add `VITE_SUPABASE_SECRET_KEY` or expose `SUPABASE_SECRET_KEY` to Vite. Re-run the production build and secret scan after the frontend change.

### Remaining manual configuration

1. Add the missing runtime secret names in Freebuff Project settings → Secrets: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (and confirm `SUPABASE_SECRET_KEY` is present). Names must match exactly and have no surrounding whitespace.
2. Confirm the secrets are project secrets, not site-only secrets, so shell commands can read them. Re-run `bun run supabase:check` in a fresh turn after they appear.
3. In the next approved database chunk, apply the four unchanged migrations (`202612170001` through `202612170004`) to staging, then re-run the connectivity check to verify schema and database access.
4. In the next approved auth chunk, configure the Supabase Auth Email provider, Site URL and redirect URLs, and test with a real staging test user. Do not use a production administrator account for testing.
5. Review the admin Supabase page and local-storage configuration before exposing it to real users.

### Known limitations

- Staging connectivity is **not verified** because four required variable names were missing from the execution environment. Do not treat this branch as a live Supabase connection.
- No live Supabase user authentication flow was tested. Do not claim login works until a real staging user completes it.
- Remote migrations were not applied in this chunk; the staging schema may not exist yet.
- The connectivity check is a diagnostic only. It checks Auth health and read-only existence/access for six tables; it does not test RLS authorization, full migration parity, storage, email delivery or every application feature.
- The frontend still uses the legacy variable name `VITE_SUPABASE_ANON_KEY` and retains the `localStorage` override until the separately approved frontend authentication chunk.
- The existing `tests/supabase-rls.runtime.test.ts` runtime RLS checks remain skipped when project credentials are incomplete, and live Express authentication features remain unconnected beyond the existing foundation.

## 15. Staging database deployment (Part 7, Chunk 2)

Chunk 2 deploys the four validated migrations to the hosted Supabase staging database and verifies the remote schema, policies, functions, privileges and migration history. It does not seed data, create real accounts, migrate frontend authentication or change application workflows.

### Application credentials vs deployment credentials

| Variable | Type | Use |
| --- | --- | --- |
| `SUPABASE_URL` | Application (server) | Project origin for the Express backend clients |
| `SUPABASE_PUBLISHABLE_KEY` | Application (server, public) | Publishable key for token verification and user-scoped clients |
| `SUPABASE_SECRET_KEY` | Application (server only, secret) | Server-only API secret key; bypasses RLS; never used as a database password or CLI token |
| `VITE_SUPABASE_URL` | Application (frontend build) | Browser-safe project origin matching `SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Application (frontend build) | Browser-safe publishable key reserved for the frontend auth chunk |
| `SUPABASE_ACCESS_TOKEN` | Deployment only | Supabase Personal Access Token used by the CLI to authenticate and link the project |
| `SUPABASE_DB_PASSWORD` | Deployment only | PostgreSQL database password used by the CLI for direct database migrations |

Never substitute `SUPABASE_SECRET_KEY` for `SUPABASE_ACCESS_TOKEN` or `SUPABASE_DB_PASSWORD`. Never pass real credential values in visible command-line arguments. Supply them from the protected environment.

### Staging project identification procedure

1. Confirm `SUPABASE_URL` and `VITE_SUPABASE_URL` are both present and identify the same project origin.
2. Extract the safe project reference from `https://<project-ref>.supabase.co` without printing the URL or keys.
3. Compare that project reference with the project owner's expected staging project reference. Do not assume that any reachable project is staging.
4. Verify that `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` belong to that same staging project by using the existing server Supabase configuration and read-only diagnostics.
5. Verify that the project endpoint and Auth health endpoint answer. Stop if the project cannot be positively identified as staging.

### Migration deployment process

Use the pinned Supabase CLI `3.7.0` with `supabase/config.jsonc`. Before any remote write, inspect the staging database read-only for existing application tables, `supabase_migrations.schema_migrations` history, pre-existing public tables, unexpected objects and real data. Stop on any unexpected state. Never run `supabase db reset` or destructive SQL remotely.

After the safety gate passes, the deployment path is:

```bash
# Tokens and password must come from the protected environment, never printed.
supabase link --project-ref <verified-staging-ref>
supabase migration list
# Review the dry-run before applying anything.
supabase db push --dry-run
supabase db push
```

Do not use `--include-all`, `--include-seed`, `migration repair` or any force option to bypass a migration mismatch. Apply only the four validated files in chronological order:

1. `202612170001_initial_schema.sql`
2. `202612170002_rls_policies.sql`
3. `202612170003_security_hardening.sql`
4. `202612170004_default_privileges.sql`

After deployment, verify that `supabase migration list` records all four versions as applied, local and remote histories agree, and no migration failed or was skipped. Then perform read-only checks of the expected application tables, RLS policies, function security, grants, retention constraints and audit protections against the real staging database.

### Hosted pgTAP suite safety note

`supabase/tests/security_hardening_test.sql` runs inside one transaction with `begin;` and `rollback;`. Inside that transaction it inserts synthetic `auth.users`, profile, organization, project, task, submission, time, earnings, payout, invoice, notification, ticket, dispute and audit rows. It changes local roles and JWT claims, and temporarily broadens some `service_role` grants before testing that guard triggers still block mutation. It is safe for local validation because it rolls back, but it is not executed against hosted staging by default. Any hosted execution needs an approved isolated test strategy and confirmation that no committed test rows or privilege changes remain.

### Chunk 2 preflight result (2026-12-17) — BLOCKED

The deployment stopped before any remote connection or database change because required credentials were missing from the execution environment:

- Application variables missing: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Only `SUPABASE_SECRET_KEY` was present.
- Deployment variables missing: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`.
- `bun run supabase:check` returned `credentials_missing` with exit code `1`; it made no network call and verified no endpoint, Auth service, schema or database access.
- The staging project reference could not be identified. No remote table or migration history was inspected. No migration was previewed or applied. No seed data or users were created. No frontend file was changed.
- Migration audit passed locally: exactly the four expected migration files exist in order; their SHA-256 hashes are recorded in the Chunk 2 report; they have no diff from validated commit `a307cdc`; CI remains pinned to Supabase CLI `3.7.0`. The local shell did not have a `supabase` binary installed, so CLI commands were not run.

Before this chunk can continue, add the missing names from the table above under Freebuff Project settings → Secrets. Names must match exactly. Do not paste values into chat or repository files. In a fresh turn, re-run the Chunk 2 preflight against the verified staging project.

### Chunk 2 re-preflight result (2026-12-19) — DEPLOYMENT CREDENTIALS MISSING

After the server secrets were saved, the preflight ran again. The remote project was contacted for read-only checks only. **No migration was previewed or applied, and no record, user or seed data was created.**

- Application names now present: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. The URL has the `https://<project-ref>.supabase.co` form with project reference `yelrofltqtqopilosxqt`; the publishable key has the `sb_publishable_` prefix and the secret key has the `sb_secret_` prefix. The publishable and secret keys were accepted by the same project when called against that URL.
- Application names still missing from the shell: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. These are browser-build names only. The server and connectivity diagnostic do not need them; the unchanged frontend still uses `VITE_SUPABASE_ANON_KEY`.
- Deployment names missing from the shell: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`. Without them the pinned Supabase CLI `3.7.0` cannot link the project or push migrations. `SUPABASE_SECRET_KEY` must not be used as a substitute.
- `bun run supabase:check` returned HTTP 200 from `/auth/v1/health`, then status `database_schema_not_installed` with exit code `1`: the endpoint and Auth service are reachable, and the six required application tables are not installed yet.
- Read-only remote inspection with the server secret key: the PostgREST root exposes only `/` and the default `/rpc/rls_auto_enable` helper, so there are no application tables and no unexpected exposed tables. Each of the six required tables returned HTTP 404. No application data exists to migrate or preserve.
- Local migration audit repeated: the four migration files are unchanged from validated commit `a307cdc` and keep the SHA-256 hashes recorded in the Chunk 2 report. CI remains pinned to Supabase CLI `3.7.0`. No local `supabase` binary is installed, so no CLI command was run.
- Because deployment credentials are missing, Chunk 2 stopped before the remote database was modified. Remote migration history, RLS policies, function security, privileges, retention and hosted pgTAP were not verified because the schema is not deployed yet.

Next step: add `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` as Freebuff project secrets. Then re-run the Chunk 2 preflight, run the read-only migration-history inspection, preview with `supabase db push --dry-run`, apply only the four migrations, and complete remote verification.

### Chunk 2 dry-run gate (2026-12-19) — STOPPED ON PRODUCTION TARGET

After `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` were saved, the pinned Supabase CLI `3.7.0` ran read-only checks and a dry-run. **No migration was applied.**

- `supabase migration list --remote yelrofltqtqopilosxqt` succeeded. Remote migration history is empty, so all four local migrations are pending.
- `supabase db push --dry-run` would push the four expected migrations, in order, with no seed and no extra options. Its target line reported: `project GetOppSift (yelrofltqtqopilosxqt) · production`.
- Read-only Supabase Management API checks: the account has exactly one project (`GetOppSift`, ref `yelrofltqtqopilosxqt`, `ACTIVE_HEALTHY`, `eu-west-1`) and no branches. No separate staging project exists.
- Staging project identification failed: the only reachable project is labelled production. The safety rule says to stop when the target is not positively identified as staging. The deployment stopped before any database write.
- Still missing (frontend build only): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.

Before Chunk 2 can continue, the owner must either create a separate staging Supabase project and save staging credentials for it, or explicitly approve this project as the intended staging target under its own risk decision. Do not point staging commands at a production project by default.

### Chunk 2 deployment result (2026-12-19) — APPLIED AND VERIFIED

The owner confirmed that project `yelrofltqtqopilosxqt` (display name `GetOppSift`) is the intended staging database and authorized the deployment. The CLI label `production` is a Supabase default label for the single project, not a separate production database. No other Supabase project exists on the account.

- Pinned Supabase CLI `3.7.0`: `supabase db push --remote yelrofltqtqopilosxqt` applied exactly four migrations, in order: `202612170001_initial_schema.sql`, `202612170002_rls_policies.sql`, `202612170003_security_hardening.sql`, `202612170004_default_privileges.sql`. No seed, no `--include-all`, no reset, no force option.
- `supabase migration list --remote yelrofltqtqopilosxqt`: local and remote versions match for all four migrations.
- `bun run supabase:check`: exit `0`, status `connected` (endpoint HTTP 200, Auth healthy, six required tables present, database access verified). This check remains read-only and does not test live user sign-in or RLS as a real user.
- Read-only remote SQL verification (Supabase Management API, SELECT only):
  - 48 tables in `public`, matching the 48 `create table` statements in `202612170001_initial_schema.sql`.
  - All 48 tables have RLS enabled; 0 tables have RLS disabled.
  - All 48 tables have at least one RLS policy; 57 policies in total.
  - 49 non-internal triggers installed.
  - 13 functions in `public` (9 `security definer`, including the default `rls_auto_enable` helper); 0 `security definer` functions lack a pinned `search_path`.
  - Table grants: `anon` has none; `authenticated` has limited SELECT/INSERT/UPDATE/DELETE; `service_role` has broad access. Default privileges hardened by `202612170004_default_privileges.sql` are present.
  - Row counts: 0 rows in all 48 tables. No seed, user, account or business data exists.
- Not done by design: hosted pgTAP execution (the test file changes roles, claims, grants and inserts synthetic rows inside one rolled-back transaction; still deferred under the hosted safety note), live user sign-in test, and frontend auth migration.
- Still missing from the shell (frontend build only): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. The unchanged frontend still reads `VITE_SUPABASE_ANON_KEY`.

### Staging vs production

Staging is a separate Supabase project used for migration, schema and security verification before production. Chunk 2 applies no seed data and no real accounts to staging. Production deployment is a separate approved task and must use production-specific credentials, its own verified project reference and its own preflight checks. Never point staging commands at production or production commands at staging.

### Remaining authentication and integration tasks

1. Positively identify the staging project and complete the four-migration deployment and remote verification in Chunk 2 once deployment credentials are available.
2. Execute or explicitly defer the hosted pgTAP security suite under an approved isolated test plan.
3. Run the read-only connectivity diagnostic again after schema installation.
4. In a separate approved chunk, migrate frontend authentication from Firebase to Supabase Auth, switch the frontend to `VITE_SUPABASE_PUBLISHABLE_KEY`, remove the browser `localStorage` secret-entry risk, configure Auth email/redirect settings and test with a real staging test user.
5. Connect business workflows to persistent Supabase repositories only in later approved chunks, preserving the existing API contracts.

## 16. Frontend authentication migration (Part 7, Chunk 3)

Chunk 3 migrated the frontend authentication from Firebase Auth/Firestore to Supabase Auth. Existing screens, routes, API paths and preview sessions are preserved. No production setting was changed and no real user account was created.

### What changed

- `src/lib/supabaseClient.ts` now reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. It validates the URL and requires the `sb_publishable_` key prefix. It refuses placeholders, missing values, `sb_secret_` keys and non-publishable keys, and never creates a client for invalid configuration.
- The browser credential override was removed. Users can no longer type a URL/key into the admin Supabase screen or store credentials in `localStorage`. `clearLegacySupabaseOverrides()` removes any old `oppsift_supabase_url` / `oppsift_supabase_key` entries, and `SupabaseIntegrationModal` / `AdminSupabasePage` now show read-only environment status plus a test button.
- `src/services/authService.ts` and `src/hooks/useAuth.tsx` use Supabase Auth for email/password sign-up, sign-in, email verification resend and refresh, password reset request and completion (`updatePassword`), sign-out, Google OAuth redirect and session state. `AuthUser` replaces the Firebase `User` shape. Remember-me controls whether the Supabase session is stored in `localStorage` or `sessionStorage`.
- Authorization data comes only from Express `GET /api/v1/auth/me` with the Supabase access token. The frontend never derives roles from Supabase user metadata. `UserProfile.role` uses the trusted response.
- `usePlatformSession()` exposes `sessionToken`: the preview token in development preview mode, and the signed-in Supabase access token otherwise. Existing workspace pages pass this token as `Authorization: Bearer <token>` to the unchanged Express API. `/api/v1/auth/me` server callers already verify Supabase tokens (Part 6).
- Route guards now require a trusted profile: company routes need a non-contributor trusted role, contributor routes need a contributor or admin trusted role, and admin routes accept a real Supabase admin (`profile.role === 'admin'`) in addition to the non-production preview admin.
- Firebase was removed: `src/lib/firebase.ts`, `firestore.rules`, `firebase-blueprint.json`, the `firebase` dependency, the `VITE_FIREBASE_*` variables and `VITE_SUPABASE_ANON_KEY`.
- Tests updated in `tests/supabase-staging-connection.test.ts`: frontend uses the publishable key name, does not read the legacy anon name or pasted localStorage credentials, has no Firebase imports or `VITE_FIREBASE_` references, and `.env.example` has placeholders only.

### Verification at the end of Chunk 3 (2026-12-19)

- `bun run lint`: passed.
- `bun run test`: 40 tests, 40 passed, 0 failed, 0 skipped. The three live read-only runtime RLS tests ran against staging and passed because server credentials are configured.
- `bun run build`: passed. Production bundle scan (19 files): the secret key value, `SUPABASE_SECRET_KEY`, Firebase packages, `VITE_SUPABASE_ANON_KEY` and Firebase strings were all absent.
- Staging Auth settings read-only check: Email provider enabled, `mailer_autoconfirm: false` (email confirmation required), sign-ups enabled, Google provider disabled, anonymous users disabled.
- Staging data check: `auth.users = 0`, `app_users = 0`, `user_roles = 0`. No test user, real account or seed data was created.

### Not verified and remaining manual configuration

1. No live sign-in was tested because no staging test user exists and Chunk 3 must not create real accounts. Create a test user in the Supabase dashboard and complete a real email/password sign-in, verification link, password reset and sign-out on staging.
2. `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` must be present in the environment that builds or runs the frontend for browser sign-in to work. They are separate from the server `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` names and were still missing from the shell. They can hold the same public project origin and publishable key.
3. In Supabase Dashboard → Authentication → URL Configuration, set the Site URL and add redirect URLs for the frontend origin (for example `http://localhost:3000/verify-email` and `http://localhost:3000/forgot-password`).
4. Google OAuth is not enabled on staging (`external.google: false`). The Google buttons call Supabase `signInWithOAuth` and will only work after the Google provider and its redirect URLs are configured. Until then, email/password is the usable method.
5. Company registration: the database trigger intentionally creates every new account with `account_type = 'contributor'` and never reads role values from metadata. Requested company sign-ups record metadata only for future server provisioning. Assigning `account_type = 'company'` and creating the organization/membership remains a server-side provisioning step (same trust model as the admin role).
6. Business workflows still use the existing in-memory Express API and boundary adapters. Connecting persistent Supabase repositories is a later chunk.
7. Hosted pgTAP execution remains deferred under the safety note.

## 17. Persistent backend integration (Part 7, Chunk 4)

Chunk 4 connects the existing contributor, company and platform-administration screens to persistent Supabase PostgreSQL records through Express. See `docs/chunk4-implementation-map.md` for the full screen-to-backend inventory, API list, security controls and remaining work.

### What changed

- Added `server/repositories/supabasePlatformRepository.ts` with explicit, authenticated database operations for profiles, skills, verifications, assessments, opportunities, applications, projects, invitations, training, tasks, submissions, QA reviews, time sessions, earnings, payouts, notifications, support tickets, preferences, organizations, memberships, team invitations, company projects, datasets, billing, audit logs, disputes, verifications and platform settings.
- Added `server/api/v1/persistentRouter.ts` and mounted it before the legacy routes. It handles verified Supabase sessions only; development preview sessions continue to use the existing preview routes.
- Wired `src/services/productionContributorAdapter.ts` to the real Express API with the Supabase access token. The contributor workspace is no longer an empty boundary adapter after sign-in.
- Company provisioning: after a company sign-up completes email verification and signs in, the frontend asks Express `POST /api/v1/companies/provision`. The server creates the organization and owner membership and updates `app_users.account_type`. Roles are still server-controlled.
- Public opportunity endpoints read published rows from `opportunities` when any exist; otherwise the existing catalogue remains as fallback. Admin CSV import writes to PostgreSQL.
- `vite.config.ts` uses the public server origin and publishable key as a fallback when `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are absent. It only accepts a Supabase URL or localhost and a `sb_publishable_` key. A secret key is never read.
- Added `tests/persistent-workflows.test.ts` (opt-in live test with temporary synthetic identities and cleanup).

### Migrations applied

- `202612190005_chunk4_workflows.sql` — additive tables `saved_opportunities`, `opportunity_applications`, `project_training_progress`, `contributor_preferences`, with RLS and select-own policies. No browser write policies.
- `202612190006_chunk4_grants.sql` — explicit grants: `service_role` CRUD, `authenticated` SELECT only.

Both were previewed with `db push --dry-run` and applied with pinned CLI `3.7.0` to the existing project `yelrofltqtqopilosxqt`. No reset, seed, drop, repair or force option was used. All six migrations now match local and remote history.

### Verification

- `bun run lint`: passed.
- `bun run test`: 40 tests, 40 passed, 0 failed, 0 skipped.
- Live persistence run: 4 tests, 4 passed, 0 failed, 0 skipped. Synthetic users and application rows were removed afterwards; touched table counts returned to 0.
- `bun run build`: passed. Bundle scan: 0 secret value leaks, no `SUPABASE_SECRET_KEY`, no Firebase.

### Google OAuth status

Google OAuth is still disabled on the existing Supabase project. No Google client ID or secret exists in the environment, so no Google setting was changed. To enable it: create a Google Cloud OAuth Web client with redirect URI `https://yelrofltqtqopilosxqt.supabase.co/auth/v1/callback`, put the client ID/secret in Supabase Dashboard → Authentication → Providers → Google, configure Site URL and redirect URLs, then test a Google sign-in through `/api/v1/auth/me`. Do not put Google credentials in chat or repository files.

### Not connected yet

- Part 5 commercial, CRM, discovery, managed-pilot, financial-scenario, funding-readiness, enterprise-readiness, governance and demo screens still use the in-memory Part 5 store.
- Company task-batch/task authoring, company support/settings tabs, admin role management, assessment publishing/review decisions and single-opportunity authoring need dedicated APIs and UI wiring.
- External identity verification, payment processing, payout rails, cloud file storage and hosted pgTAP remain unconfigured or deferred.

## 18. Remaining persistent workflows (Part 7, Chunk 5)

Chunk 5 connects the remaining Part 5 commercial/CRM/discovery/managed-pilot/financial/readiness/demo workflows and the remaining company/admin workflows to the existing Supabase PostgreSQL project. See `docs/chunk5-implementation-map.md` for the full screen/workflow matrix and `docs/api-workflows.md` for the added API routes. Testing details are in `docs/testing.md`.

### Migration applied to the existing project

- `202612190007_chunk5_workflows.sql` was previewed with `db push --dry-run --remote yelrofltqtqopilosxqt` and then applied with pinned CLI `3.7.0`. This was the only pending migration; previous migrations were not reapplied.
- The migration is additive: defaulted/nullable columns, new workflow tables, indexes, triggers and a service-role-only atomic invitation acceptance function. No table was dropped, reset or seeded.
- All new tables enable RLS, allow admin SELECT only and grant writes to `service_role` only. Demo deliverables require `is_synthetic = true`.
- `supabase migration list --remote yelrofltqtqopilosxqt` shows all seven migrations matching local history.

### What changed

- Added `server/repositories/supabasePart5Repository.ts`, `server/repositories/supabaseCompanyAdminRepository.ts` and `server/api/v1/chunk5Router.ts`; mounted the new router before the Chunk 4 persistent router.
- Part 5 workspace, CRM, discovery, managed pilots, quotations, financial scenarios, funding readiness, enterprise readiness, data room, pitch deck, evidence claims, investor pipeline and synthetic demo records now persist in PostgreSQL for Supabase admin sessions. Same-origin preview sessions still use the legacy in-memory routes.
- Legacy route order and response shapes are preserved, so existing Part 5 screens keep working through the same endpoints.
- Company task authoring/publishing, company support, organization settings, team role/suspend and invite revoke/accept, billing settings and invoice metadata are connected.
- Admin role management, assessment publish/archive and written-result review, single-opportunity authoring/lifecycle, payout operational status review, dispute resolution and support status are connected.
- Server-side controls include stage/state transition checks, server-calculated quotation margins, use-of-funds validation, `separation_of_duties` for pilot/quotation/funding approval and role/team self-change, and blocking payout `paid` until a payment provider is configured.
- UI additions are small and preserve the existing design: company task/batch authoring, company support/settings/team/billing settings, admin role assignment, assessment publish/archive, single opportunity create/publish/archive, dispute and support status controls.
- `/api/demonstrations` reads persistent synthetic demo rows when present and keeps the built-in synthetic fallback.

### Verification

- `bun run lint`: passed.
- `bun run test`: passed with all default suites; the opt-in live suites skip by default.
- Live Chunk 5 persistence run: 4 tests, 4 passed, 0 failed, 0 skipped. Post-test cleanup returned all touched tables and synthetic auth users to 0.
- `bun run build`: passed.
- Secret scan: no Supabase secret value, `SUPABASE_SECRET_KEY` name or Firebase dependency in the frontend bundle.

### Manual configuration still required

1. Save `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Freebuff Project settings → Secrets so builds use explicit frontend variables. The existing Vite fallback is validated and documented, but should not replace project configuration.
2. Google OAuth remains blocked: create a Google Cloud OAuth Web client with redirect URI `https://yelrofltqtqopilosxqt.supabase.co/auth/v1/callback`; place client ID/secret only in Supabase Dashboard → Authentication → Providers → Google; set Site URL and redirect URLs; then test a real Google sign-in. Do not paste credentials in chat or repository files.
3. Payment processing, payout rails, cloud file storage, external KYC and transactional email remain intentionally disabled. Payouts cannot be marked paid without provider settlement.
4. Hosted pgTAP execution remains deferred under the safety note.
5. Some new lifecycle APIs are available but have no dedicated UI controls yet; they are listed as partial in `docs/chunk5-implementation-map.md`.

## Verification commands

```bash
bun install
bun run lint            # TypeScript check
bun run build           # Frontend Vite build
bun run test            # node:test suites (Part 5 + Part 6 + Part 6.2 + Part 7)
bun run supabase:check  # Read-only staging connectivity diagnostic (exits non-zero unless connected)
```

Optional local database security tests (requires local Docker/Supabase CLI; never run against production):

```bash
supabase db start
supabase db reset
supabase test db supabase/tests/security_hardening_test.sql
```

The same sequence runs in GitHub Actions with Supabase CLI `3.7.0`.

To start the server and check health:

```bash
bun run dev
curl http://localhost:3000/api/health
```
