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

Remaining Firebase references and why they remain:

| Item | Reason it remains |
| --- | --- |
| `firebase` package in `package.json` / `bun.lock` | Still imported by unchanged frontend files: `src/lib/firebase.ts`, `src/services/authService.ts`, `src/hooks/useAuth.tsx`. Removing it would break the frontend build. |
| `VITE_FIREBASE_*` in `.env.example` | Browser config for the unchanged frontend Firebase Auth code. Not read by the Express backend. |
| `firestore.rules`, `firebase-blueprint.json` | Legacy Firebase project files. Not loaded by the backend. Kept because the frontend still targets Firebase Auth/Firestore until a separate frontend migration is approved. |

The Express server has no Firebase or Firestore initialization. Automated tests check that no server file imports Firebase, Firestore or Gemini.

**Future task (not done, requires approval):** migrate the frontend auth files (`src/services/authService.ts`, `src/hooks/useAuth.tsx`, `src/lib/firebase.ts`) to Supabase Auth, then remove `firebase`, the `VITE_FIREBASE_*` variables and the Firebase project files.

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

Existing frontend public variables (not used by the server):

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Public URL for the existing admin Supabase page |
| `VITE_SUPABASE_ANON_KEY` | Public anon/publishable key for the existing frontend helper |

Never put `SUPABASE_SECRET_KEY` in a `VITE_` variable. Never commit real values. `.env.example` contains placeholders only.

Existing frontend risk (not modified in this phase): the unchanged admin Supabase screen can save a user-entered key in browser `localStorage` and does not block a secret key from being pasted. Record this for a separate approved frontend security task.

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

## Verification commands

```bash
bun install
bun run lint            # TypeScript check
bun run build           # Frontend Vite build (unchanged frontend)
bun run test            # node:test suites (Part 5 + Part 6 + Part 6.2)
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
