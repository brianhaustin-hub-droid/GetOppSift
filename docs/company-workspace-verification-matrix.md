# Company Workspace Verification Matrix

Last updated: 2026-12-20

Legend:
- Complete and demo-tested
- Complete and live-backend-tested
- Functional but not browser-tested
- Partially implemented
- Blocked by infrastructure
- Not implemented

Demo mode uses the in-memory development preview server. Preview state resets when the development server restarts. It is not durable database persistence. Live-backend status means tested against the existing Supabase project with staging accounts; live-backend tests were not run in this subchunk because staging test accounts/credentials are not configured.

| Area | Route | Backend API | Status | Automated test | Known limitations |
|---|---|---|---|---|---|
| Onboarding | `/company/onboarding` | `GET /api/v1/companies/organization`, `PUT /api/v1/companies/onboarding` | Complete and demo-tested | `e2e/company-onboarding.spec.ts` | Demo mode only; live Supabase run not executed. Validation requires name, industry, valid website URL, country, timezone, representative, billing email, confidentiality acknowledgement and step 10 before completion. |
| Dashboard | `/company/dashboard` | `/api/v1/companies/organization`, `/projects`, `/workspace`, `/datasets`, `/notifications`, `/invitations` | Complete and demo-tested | `e2e/company-dashboard.spec.ts` | Demo mode only. Shows only backend-backed counts and activity; no fabricated revenue or performance metrics. |
| Projects | `/company/projects` | `/api/v1/companies/projects` | Complete and demo-tested | `e2e/company-project-lifecycle.spec.ts` | Demo mode only. |
| Project creation | `/company/projects/new` | `POST /api/v1/companies/projects` | Complete and demo-tested | `e2e/company-project-lifecycle.spec.ts` | Demo mode only. Draft creation creates the initial calibration batch. |
| Project editing | `/company/projects/:projectId/edit` | `PATCH /api/v1/companies/projects/:id` | Complete and demo-tested | `e2e/company-project-edit.spec.ts`, `e2e/company-project-lifecycle.spec.ts` | Demo data only. |
| Project status | `/company/projects/:projectId` | `PATCH /api/v1/companies/projects/:id` | Complete and demo-tested | `e2e/company-project-lifecycle.spec.ts` | Company transitions are `draft → submitted`, `submitted → draft`, `active → paused`, `paused → active`. Admin-managed states (`under_review`, `completed`, `archived`) are read-only for companies. No project status history table exists; changes are recorded in the audit log. |
| Talent discovery | `/company/talent` | `GET /api/v1/companies/talent` | Complete and demo-tested | `e2e/company-talent-discovery.spec.ts` | Demo mode only. Filters: query, project criteria, skill, domain, availability, country; pagination and debounce included. Only public/unlisted portfolios are returned. |
| Contributor profiles | `/company/talent/:uid` | `GET /api/v1/companies/talent/:contributorUid` | Complete and demo-tested | `e2e/company-talent-discovery.spec.ts` | Demo mode only. Returns a company-facing subset of public portfolio fields; private/unlisted restrictions applied, no private documents, payouts, internal notes or assessment material. |
| Contributor invitations | `/company/invitations` | `GET/POST /api/v1/companies/invitations`, `POST /:id/cancel`, `POST /:id/resend` | Complete and demo-tested | `e2e/company-contributor-invitations.spec.ts` | Demo mode only. Duplicate active invitations are rejected with `409`. External email delivery is not configured; invitations are stored in-app and the UI states this. Resend refreshes the in-app record only. |
| Invitation acceptance | `/contributor/invitations` | `GET /api/v1/contributor/invitations`, `POST /api/v1/contributor/invitations/:id/respond` | Complete and demo-tested | `e2e/company-contributor-invitations.spec.ts` | Demo mode only. Accept/decline updates invitation status only and never creates a task assignment. Persistent route/repository handlers were implemented but not live-tested. |
| Task authoring | `/company/tasks` | `/api/v1/companies/tasks` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts`, `e2e/company-project-lifecycle.spec.ts` | Demo data only. Task creation is blocked for archived or completed projects (`409 project_inactive`). Project workspace selector lists organization projects. |
| Task publishing | `/company/tasks` | `/api/v1/companies/tasks/:id` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts` | Demo data only. |
| Contributor assignment | `/company/tasks` | `/api/v1/companies/tasks/:id/assign` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts`, `e2e/company-contributor-cross-role.spec.ts` | Demo data only. Assignment is separate from invitations. |
| Contributor task visibility | `/contributor/tasks` | `/api/v1/contributor/tasks` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only. |
| Submissions | `/contributor/submissions` | `/api/v1/contributor/tasks/:id/submit` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only; no file uploads. |
| Reviews | `/company/quality` | `/api/v1/companies/quality/:id/decision` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only; company approval is not final platform QA. |
| Datasets | `/company/data` | `GET/POST /api/v1/companies/datasets`, `GET/PATCH /api/v1/companies/datasets/:id` | Complete and demo-tested | `e2e/company-datasets.spec.ts` | Demo mode only. Metadata-only dataset records; project association, search, filters, sort, pagination, detail, edit, schema validation, archival and storage-unavailable state. No file uploads because cloud storage is not configured. |
| Dataset file storage | `/company/data/:datasetId` | `/api/v1/companies/datasets/:id` | Blocked by infrastructure | `e2e/company-datasets.spec.ts` | Cloud file storage is not configured; UI shows a storage-unavailable state and no fake upload/download URLs. |
| Analytics | `/company/analytics` | `GET /api/v1/companies/analytics` | Complete and demo-tested | `e2e/company-analytics.spec.ts` | Demo mode only. Server-side aggregation from projects, tasks, assignments, submissions, reviews and datasets. No revenue, usage, savings or forecast metrics. |
| Analytics filters | `/company/analytics` | `GET /api/v1/companies/analytics` | Complete and demo-tested | `e2e/company-analytics.spec.ts` | Period, custom date range, project, project status and domain filters change the server query. Empty, loading and retry states implemented.
| Billing | `/company/billing` | `/api/v1/companies/billing` | Complete and demo-tested | `e2e/company-billing.spec.ts` | Payment provider unconfigured. |
| Support | `/company/support` | `/api/v1/companies/support` | Complete and demo-tested | `e2e/company-support.spec.ts`, `e2e/company-admin-support.spec.ts` | Demo data only. |
| Organization settings | `/company/settings` | `/api/v1/companies/settings` | Complete and demo-tested | `e2e/company-org-settings.spec.ts` | Demo data only. |
| Team management | `/company/team` | `/api/v1/companies/team` | Complete and demo-tested | `e2e/company-org-settings.spec.ts` | Demo data only. |
| Notifications | `/company/notifications` | `GET /api/v1/companies/notifications`, `POST /api/v1/companies/notifications/:id/read`, `POST /api/v1/companies/notifications/read-all` | Complete and demo-tested | `e2e/company-notifications.spec.ts` | Demo mode only. In-app notifications for support replies, team invitations, contributor invitations and invitation responses. Read/unread persistence, unread filter, pagination and mark-all-read. External email delivery is not configured. |
| Notification preferences integration | `/company/notifications` | `/api/v1/companies/preferences` | Complete and demo-tested | `e2e/company-preferences.spec.ts` | In-app notification listing is suppressed when the user preference disables in-app notifications. |
| Preferences | `/company/preferences` | `GET/PUT /api/v1/companies/preferences` | Complete and demo-tested | `e2e/company-preferences.spec.ts` | Demo mode only. Personal notification, timezone and date format preferences. Organization-wide settings remain read-only for non-administrators. Email delivery is not configured. |
| User vs organization preferences | `/company/preferences` | `GET/PUT /api/v1/companies/preferences`, `PATCH /api/v1/companies/settings` | Complete and demo-tested | `e2e/company-preferences.spec.ts` | Personal preference privacy enforced by server; organization settings require owner/admin.

## Remaining external configuration

### Transactional email for contributor invitations

Invitation records are persisted through the backend and shown in the contributor workspace, but no external email is sent. To enable email delivery later:

1. Configure an email provider (for example a transactional email service account) in the server environment outside source control.
2. Store the provider API key and verified sender address as environment variables/secrets. Do not put keys in the repository.
3. Add a server-side send step after `createCompanyInvitation` and on resend, using the stored invitation message and project title.
4. Record delivery status per invitation and show honest delivery errors in the company UI.
5. Re-run the invitation browser tests with the email provider configured.

### Live Supabase verification

The persistent Supabase paths for onboarding validation, project status transitions, talent filters/detail, workspace task counts, and invitation response/cancel/resend were implemented in `server/api/v1/persistentRouter.ts` and `server/repositories/supabasePlatformRepository.ts`. They were not executed against the live Supabase project because staging test accounts/credentials are not present in this environment. The in-memory demo tests do not prove live database behavior.

## Playwright verification (2026-12-20)

- Desktop project `chromium`: 62 tests passed, 0 failed, 0 skipped.
- Mobile project `mobile` (Pixel 5): 62 tests passed, 0 failed, 0 skipped.
- Unit tests: `bun run test` passed with 47 tests.
- Lint and production build passed.
- Previous GitHub Actions run `50662053815` failed before these test fixes. The feature branch was pushed at `49f91e3` to trigger a new run; the run ID was not captured in this environment.
- Live Supabase, cloud file storage and transactional email were not configured, so those states remain unverified and are reported as unavailable.
