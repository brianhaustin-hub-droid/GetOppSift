# OppSift Part 7 Chunk 4 — Persistent Backend Integration Map

Date: 2026-12-19

Branch: `feature/oppsift-persistent-backend` (continuation of `feature/oppsift-frontend-auth`, commit `15cbafc`).

Parent history: `main` → `fix/supabase-security-hardening` → `feature/supabase-backend-foundation` → `tests/supabase-database-validation` → `feature/oppsift-staging-connection` → `feature/oppsift-staging-database` → `feature/oppsift-frontend-auth` → this branch.

## 1. Existing Supabase project verification

- Server `SUPABASE_URL` project reference: `yelrofltqtqopilosxqt`.
- `SUPABASE_PUBLISHABLE_KEY`: present, `sb_publishable_` prefix.
- `SUPABASE_SECRET_KEY`: present, `sb_secret_` prefix; never exposed to Vite.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` were missing from the shell on 2026-12-19. The frontend build now falls back to the public server origin and publishable key when these names are missing. The fallback rejects non-Supabase URLs and any key that is not `sb_publishable_`. Secret keys are never read by Vite.
- `bun run supabase:check`: `connected`, read-only.
- Auth settings checked read-only: Email enabled, sign-up enabled, anonymous disabled, confirmation required, **Google disabled**.
- No Google OAuth client ID or secret exists in the environment. Google configuration was stopped before any change. Required manual setup is listed in section 6.

## 2. Migrations applied to the existing project

Existing four migrations were already applied. Two additive migrations were added and applied with pinned Supabase CLI `3.7.0`:

1. `202612190005_chunk4_workflows.sql` — adds `saved_opportunities`, `opportunity_applications`, `project_training_progress`, `contributor_preferences`; indexes, `updated_at` triggers and RLS select-own policies. No browser write policies.
2. `202612190006_chunk4_grants.sql` — explicit grants for those tables. `service_role` gets CRUD; `authenticated` gets SELECT only (RLS still applies).

No table was dropped, reset or seeded. No migration repair was used.

## 3. Screen-to-backend inventory

“Connected” means the screen's real workflow calls an authorized Express API, reads or writes Supabase PostgreSQL, persists across a fresh request, and the server-side workflow was exercised by the live persistence test. Screens not listed as connected keep their existing UI and data source.

### 3.1 Public and authentication screens

| Route(s) | Current data source after Chunk 4 | API | Tables | Auth | Status |
| --- | --- | --- | --- | --- | --- |
| `/`, `/platform`, `/for-*`, `/how-it-works`, `/solutions/*`, `/resources/*`, `/about/*`, `/partners`, `/investors`, `/product-tour*`, `/trust*`, `/privacy`, `/terms`, `/contact` | Static content; contact form uses existing Express endpoint | `/api/contact` | None (in-memory enquiry buffer) | Public | Not changed |
| `/opportunities`, `/opportunities/:slug` | Supabase published opportunities when any exist; otherwise existing catalogue | `GET /api/opportunities`, `/api/opportunities/:slug` | `opportunities` | Public | Connected when published rows exist; CSV import creates them |
| `/talent/:slug` | Supabase public/unlisted portfolio | `GET /api/v1/portfolios/public/:slug` | `contributor_profiles`, `contributor_skills` | Public | Connected for Supabase sessions; preview portfolios still use memory |
| `/login`, `/register`, `/register/contributor`, `/forgot-password`, `/verify-email` | Supabase Auth | Supabase Auth + `/api/v1/auth/me` | `auth.users`, `app_users` | Public | Chunk 3 |
| `/register/company` | Supabase Auth; after first verified session the profile loader calls trusted provisioning | `POST /api/v1/companies/provision` | `organizations`, `organization_members`, `app_users` | Verified Supabase user | Connected; email path only. Google is disabled |
| `/demonstrations` | In-memory seeded demo store | `GET /api/demonstrations` | Part 5 tables exist but are not read | Public | Not connected |

### 3.2 Contributor workspace

All routes below use the existing contributor adapter, which now calls Express with the Supabase access token. `sessionToken` is passed from `usePlatformSession`; preview mode still uses the development adapter.

| Route(s) | Endpoint(s) | Tables | Status |
| --- | --- | --- | --- |
| `/contributor/dashboard` | Reads profile, verification, assessments, projects, submissions, time, earnings, notifications, opportunities | Contributor tables below | Connected |
| `/contributor/onboarding`, `/contributor/profile`, `/contributor/profile/{personal,experience,education,skills,languages,portfolio}` | `GET/PUT /api/v1/contributor/profile` | `contributor_profiles`, `contributor_skills` | Connected |
| `/contributor/portfolio`, `/portfolio/{builder,preview,settings}` | `GET/PUT /api/v1/contributor/portfolio`; `PUT /api/v1/portfolios/me` remains for preview | `contributor_profiles`, `contributor_skills`, `saved_opportunities` | Portfolio builder connected; legacy `/portfolios/me` route is preview-only |
| `/contributor/verification`, `/verification/identity` | `GET /api/v1/contributor/verification/identity`, `POST .../session` | `contributor_identity_verifications` | Connected as manual-review submission; external identity provider is not configured |
| `/contributor/verification/linkedin` | `GET/POST /api/v1/contributor/verification/linkedin` | `contributor_linkedin_verifications` | Connected |
| `/contributor/assessments`, `/assessments/:assessmentId`, `/assessments/:assessmentId/results/:attemptId` | `GET /api/v1/contributor/assessments`, `POST /assessments/:id/attempts`, `PATCH /assessment-attempts/:id`, `POST /assessment-attempts/:id/submit`, `GET /assessment-results` | `assessments`, `assessment_questions`, `assessment_attempts`, `assessment_results` | Connected. Objective questions are scored on the server; written answers stay `under_evaluation` and cannot self-pass |
| `/contributor/opportunities` | `/api/opportunities`; `GET/POST /api/v1/contributor/opportunities/...` | `opportunities`, `saved_opportunities`, `opportunity_applications` | Connected; duplicate applications return 409 |
| `/contributor/projects`, `/projects/:projectId`, `/projects/:projectId/onboarding` | `GET /api/v1/contributor/projects`, `/projects/:id`, `/invitations`, `/qualification`, `/training`, `POST .../training/...`, `POST .../apply` | `project_assignments`, `project_invitations`, `project_training_progress`, `company_projects` | Connected for invited/qualified projects |
| `/contributor/tasks`, `/tasks/:taskId`, `/workspace/:taskId`, `/submissions` | `GET /api/v1/contributor/tasks`, `/tasks/:id`, `POST .../accept`, `GET /submissions`, `PUT .../draft`, `POST .../submit` | `tasks`, `task_assignments`, `task_submissions`, `qa_reviews` | Connected; unassigned contributors get 403/404 and cannot submit |
| `/contributor/time` | `GET/POST /api/v1/contributor/time-sessions`, `PATCH /time-sessions/:id` | `time_sessions`, `earnings` | Connected; submissions enter `awaiting_approval`, never self-approve |
| `/contributor/earnings`, `/payments` | `GET /api/v1/contributor/earnings`, `/payouts` | `earnings`, `payouts` | Connected read-only; payout provider is not configured and no balance is invented |
| `/contributor/notifications`, `/support`, `/settings*` | `GET/POST /api/v1/contributor/notifications...`, `GET/POST /support`, `POST /support/:id/replies`, `GET/PUT /preferences` | `notifications`, `support_tickets`, `contributor_preferences` | Connected |

### 3.3 Company workspace

Existing company routes are served by the persistent router when the caller has a verified Supabase session and a company organization membership. Preview sessions and all existing response shapes are preserved.

| Route(s) | Endpoint(s) | Tables | Status |
| --- | --- | --- | --- |
| `/company/onboarding` | `POST /api/v1/companies/provision`; `GET /companies/organization`; `PUT /companies/onboarding`; `POST /companies/team/invitations` | `organizations`, `organization_members`, `organization_invitations` | Connected |
| `/company/dashboard` | `GET /companies/organization`, `/projects`, `/workspace`, `/datasets`, `/notifications` | Organization tables | Connected |
| `/company/projects`, `/projects/new`, `/projects/:id`, `/edit`, `/settings` | `GET/POST /companies/projects`, `PATCH /companies/projects/:id` | `company_projects`, `task_batches` | Connected; project creation also creates the initial batch |
| `/company/talent`, `/talent/saved`, `/talent/:id`, `/invitations` | `GET /companies/talent`, `POST .../shortlist`, `GET/POST /companies/invitations` | `contributor_profiles`, `contributor_skills`, `project_shortlists`, `project_invitations`, `project_assignments`, `notifications` | Connected; public/unlisted profiles only |
| `/company/workspace/:projectId`, `/tasks`, `/deliverables`, `/quality*`, `/reviews` | `GET /companies/workspace`, `POST /companies/quality/:reviewId/decision` | `task_batches`, `task_submissions`, `qa_reviews`, `task_assignments`, `notifications` | Connected for review decisions and workspace data; company UI has no create-task-batch/task authoring endpoint yet |
| `/company/data`, `/data/:datasetId` | `GET/POST /companies/datasets` | `company_datasets` | Connected as metadata only (no file storage) |
| `/company/billing*` | `GET /companies/billing` | `invoices`, `company_projects` | Connected read-only; no payment processor; invoices are never marked paid without a record |
| `/company/organization`, `/team`, `/team/invitations`, `/notifications`, `/support`, `/settings` | `GET /companies/organization`, `POST /companies/team/invitations`, `GET /companies/notifications` | Organization, invitation and notification tables | Organization/team/notifications connected; company support and settings tabs have no dedicated API |
| `/company/analytics` | Derived from existing workspace data | Same as workspace | Uses connected workspace data; no dedicated analytics table |

### 3.4 Administrator workspace

All persistent admin routes are behind `requireAuth` + `requireRole('admin')`. Browser metadata never grants admin access. Sensitive mutations write `audit_logs`.

| Route(s) | Endpoint(s) | Tables | Status |
| --- | --- | --- | --- |
| `/admin/dashboard` | `GET /admin/overview` | Counts from contributor, organization, project, opportunity, verification, QA and dispute tables | Connected |
| `/admin/contributors*` | `GET /admin/contributors` | `contributor_profiles`, `contributor_skills` | Connected read-only |
| `/admin/companies*` | `GET /admin/companies`, `PATCH /admin/companies/:id/status` | `organizations`, `audit_logs` | Connected |
| `/admin/projects*`, `/admin/reviews` | `GET /admin/projects`, `PATCH /admin/projects/:id/status` | `company_projects`, `audit_logs` | Connected |
| `/admin/opportunities*` | `GET /admin/opportunities`, `POST /admin/opportunities/import-csv` | `opportunities`, `audit_logs` | Connected CSV import with dry-run; no single-opportunity create endpoint |
| `/admin/assessments*`, `/question-bank`, `/assessment-builder`, `/assessment-reviews` | `GET/POST /admin/assessments`, `POST /admin/question-bank` | `assessments`, `assessment_questions`, `audit_logs` | Assessment/question creation and reads connected; publishing and assessment-review decisions need a dedicated endpoint |
| `/admin/verifications` | `GET /admin/verifications`, `POST /admin/verifications/:id/decision` | Verification tables, `organizations`, `audit_logs` | Connected |
| `/admin/finance`, `/payouts`, `/earnings` | `GET /admin/finance` | `earnings`, `payouts`, `invoices` | Connected read-only financial view |
| `/admin/support` | `GET /admin/support-tickets`, `POST /admin/support-tickets/:id/replies` | `support_tickets`, `audit_logs` | Connected read/reply |
| `/admin/disputes`, `/audit-logs`, `/settings`, `/platform-readiness`, `/system-health` | `GET /admin/disputes`, `/audit-logs`, `/settings`, `PUT /admin/settings`, `/api/health` | `disputes`, `audit_logs`, `platform_settings` | Connected |
| `/admin/roles` | Static RBAC explanation | None | Not connected to a role-management API |
| Managed pilots, discovery, CRM, commercial pricing, financial scenarios, funding readiness, enterprise readiness, governance documents, demonstrations, demo studio, technical readiness | Existing Part 5 endpoints | Part 5 tables exist, but routes still use the in-memory Part 5 store | **Not connected to PostgreSQL** |

## 4. Security controls

- Every persistent route requires a verified Supabase access token (`attachAuth`). Preview tokens only work with the legacy non-production preview routes.
- Roles and organization membership come from `app_users`, `user_roles` and `organization_members`; browser-supplied roles are ignored.
- Company routes require an active membership and an allowed team role. Cross-organization project access returns `403 forbidden_tenant`.
- Contributor queries are scoped by the authenticated `uid`. Another contributor's task or financial rows are not returned or writable.
- Assessment answer keys are stripped from question payloads. Passing status is calculated on the server. Written answers remain `under_evaluation`.
- QA decisions reject the submission owner (`qa_reviews_no_self_review` constraint plus route check).
- Time records enter `awaiting_approval`; contributors cannot approve them.
- Company provisioning is a trusted server action that creates an organization and an owner membership only for a verified session. Admin roles are never set by this route.
- Sensitive admin/company mutations write append-only `audit_logs`.
- The Supabase secret key stays server-only. The built frontend bundle was scanned: 0 secret value leaks, no `SUPABASE_SECRET_KEY`, no Firebase. The public publishable key is present in the bundle as intended.
- No duplicate Supabase project, auth system or backend was created.

## 5. Verification performed

- `bun run lint` — passed.
- `bun run test` — 40 tests, 40 passed, 0 failed, 0 skipped (live read-only RLS checks ran).
- `bun run build` — passed (19 files).
- Live persistence test `OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1 NODE_ENV=test node --import tsx --test tests/persistent-workflows.test.ts` — 4 tests, 4 passed, 0 failed, 0 skipped.
  - Uses temporary synthetic contributor, company and admin identities under the reserved `.invalid` domain.
  - Covers profile/skills, verification, preferences, support replies, server-side assessment scoring, opportunity applications and duplicates, company provisioning, project creation, tenant denial, talent privacy, invitations, task assignment denial, drafts/submissions, QA self-approval denial and approval, time/earnings isolation, notifications, admin RBAC, verification decision, settings, support replies and finance reads.
  - Cleanup removed all synthetic auth users and application rows; post-test counts are 0 for all touched tables.
- Staging migration history shows all six migrations applied.

## 6. Remaining manual configuration and unconnected work

### Google OAuth (not configured)

Google is disabled in Supabase Auth and no Google client credentials exist in the environment. To enable it later:

1. In Google Cloud Console, create an OAuth 2.0 Web application client and add the authorized redirect URI exactly: `https://yelrofltqtqopilosxqt.supabase.co/auth/v1/callback`.
2. Put the Google client ID and client secret in the **Supabase Dashboard** → project `GetOppSift` → Authentication → Providers → Google. Do not paste them into chat or repository files.
3. In Supabase Authentication → URL Configuration, set the Site URL and add the deployed frontend origins plus `/verify-email` and `/forgot-password` redirect URLs.
4. Test Google sign-in with a synthetic account and confirm `/api/v1/auth/me` returns the trusted profile.

No Google setting was changed in this chunk.

### Other manual work

1. Save `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as project secrets for normal builds. Until then, Vite uses the public server origin/publishable key fallback.
2. Configure Supabase Auth Site URL and redirect URLs for the real frontend origin.
3. External identity-verification provider remains unconfigured; submissions are manual-review only.
4. Hosted pgTAP execution remains deferred under the existing safety note.
5. Part 5 commercial screens still use the in-memory store and must be migrated in a later chunk.
6. Company task-batch/task authoring, company support/settings tabs, admin role management, assessment publishing/review, and single-opportunity authoring still need dedicated API plus UI wiring.
7. Payment processor, payout rails and file storage remain intentionally disabled. No balances, invoices or payments are fabricated.
8. Company team invitations are recorded; accepting an invitation and assigning organization memberships is a later workflow.
