# OppSift Project Status

Last updated: 2026-12-21

## Product purpose and positioning

OppSift connects organizations with vetted contributors for AI evaluation, data annotation and domain expert work. It supports contributor portfolios, company project and task workflows, assessments, verification, billing metadata and administrative governance. The platform runs in two modes: development preview (in-memory) and live Supabase (persistent).

## Repository

- URL: https://github.com/brianhaustin-hub-droid/GetOppSift.git
- Protected main branch: `main` (HEAD `cc5e8ef`, unchanged)
- Working feature branch: `feature/oppsift-persistent-backend`
- Sprint starting commit on this branch: `e4c495f` (prior HEAD `450d22b` preserved as ancestor)
- Main code commit for this sprint: `ad6035e` (remote main unchanged at `cc5e8ef`)
- Final remote feature branch HEAD: `c5cc352` (adds docs and GitHub annotations for failed Playwright tests)
- GitHub Actions Playwright runs: `ad6035e` -> run `50741787931` success; final HEAD `c5cc352` -> run `50744309917` success (https://github.com/brianhaustin-hub-droid/GetOppSift/actions/runs/50744309917)
- CI history note: an intermediate docs-only commit (`071011f`) failed once in the browser test step (run `50742517131`). Its logs were not retrievable without authenticated GitHub access. The same test code passed on `ad6035e` and on final HEAD `c5cc352`; the intermittent failure is tracked as D-12.

## Existing Supabase project

- Project identifier: `yelrofltqtqopilosxqt`
- No new Supabase project was created. The database was not reset.
- All 14 local migrations are applied and recorded remotely. See `docs/supabase-migration-inventory.md`.

## Functionality closure sprint — completion evidence

### Playwright browser execution (real Chromium, desktop + mobile)

- Local combined run (`CI=true`, 1 worker, Chromium desktop + Pixel 5 mobile):
  - Chromium desktop: 139 passed, 0 failed, 1 skipped (140 total).
  - Chromium mobile: 139 passed, 0 failed, 1 skipped (140 total).
  - Combined: 278 passed, 0 failed, 2 skipped (280 total).
- The skipped test is the documented preview-mode limitation: cross-organization header selection cannot be exercised in demo mode.
- The local sandbox needed private extracted OS libraries and a private fontconfig file because the sandbox has no root access. The GitHub-hosted workflow installs dependencies with `bunx playwright install --with-deps chromium`.
- Workflow `.github/workflows/playwright.yml`:
  - Installs Bun/Node from the lockfile.
  - Installs Chromium and OS dependencies using the Playwright-supported procedure.
  - Starts the app via Playwright `webServer` and waits for `/api/health`.
  - Runs both Chromium desktop and mobile projects.
  - Fails when tests fail.
  - Uploads the HTML report, JSON results, screenshots and traces.
  - Writes per-project and total passed/failed/skipped counts to the job summary via `scripts/playwright-summary.mjs`.
  - Verified in GitHub Actions run `50741787931` on `ad6035e`: all steps succeeded (`Install Playwright Chromium with OS dependencies`, `Run Playwright demo-mode tests (desktop + mobile)`, `Summarize Playwright results`, `Upload Playwright HTML report`, `Upload Playwright test results`); artifacts were uploaded. The GitHub-hosted CI run executes the same 280-test desktop + mobile suite that passed locally (278 passed, 2 skipped, 0 failed).

### Transactional audit reliability

- Added migration `202612200014_transactional_audit.sql`:
  - `audited_mutation(jsonb, jsonb)`: whitelisted business mutations and mandatory audit insert in one transaction. `security definer`, `search_path = public`, executable only by `service_role`.
  - `search_audit_logs(...)`: server-side search/filter/pagination, executable only by `service_role`.
  - `audit_logs` remains append-only; no RLS weakening; no client write access.
- Sensitive persistent operations now commit atomically with their audit event: admin role grant/revoke, account and organization suspend/reactivate, company member role/status change, membership removal, ownership transfer, assessment publish/archive, assessment grading/result publication, verification decisions, organization verification status, payout review status, dispute decisions.
- Concurrency guard uses expected previous values and rolls back on zero-row updates, preventing duplicate successful changes.
- Low-risk informational events and rejected attempts remain fire-and-forget and are documented in `docs/admin-audit-event-coverage-matrix.md`.
- Live Supabase failure/rollback tests (`OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1`): 8 passed, 0 failed:
  - Audit insert failure rolls back business update.
  - Successful mutation commits one audit event.
  - Duplicate mutation fails and adds no second audit event.
  - Anon/publishable clients cannot execute `audited_mutation` or insert `audit_logs`.
  - `search_audit_logs` filters and paginates server-side.

### Admin audit log interface

- `GET /api/v1/admin/audit-logs` supports `q`, `action`, `actor`, `target`, `targetType`, `organizationId`, `from`, `to`, `page`, `pageSize`.
- Responses include `logs`, `total`, `page`, `pageSize`, `totalPages`.
- Persistent mode uses `search_audit_logs`; preview mode applies equivalent logic in memory.
- Admin UI includes search, event type, actor, target, organization, date range, page size, previous/next pagination, and an event detail panel showing operation, timestamp, actor, target, request id, summary and sanitized metadata.
- Metadata sanitization strips token-, secret-, password-, document- and content-like keys on the server before clients receive them.
- Admin authorization enforced by middleware and RLS.

### Contact rate-limit test isolation

- Local test isolation now targets only loopback test IP hashes (127.0.0.1 / ::ffff:127.0.0.1 / ::1) and requires `NODE_ENV=test`.
- It cannot delete production rate-limit rows or truncate shared data.
- The local synthetic contact submission is cleaned by its test email.
- Production limits were not raised or weakened. The live rate-limit expiry/limit tests are retained.

### Migrations

- Remote `schema_migrations` contains 14 versions matching all local files (`202612170001` through `202612200014`).
- Migration 014 was validated in a rolled-back transaction, then applied with its history record in one transaction through the Supabase Management API because direct Postgres port 5432 was unreachable from the sandbox.
- No destructive SQL, no migration edits after apply, no RLS weakening. See `docs/supabase-migration-inventory.md`.

### Quality gates

- `bun run lint`: passed.
- `bun run build`: passed.
- `bun run test`: 51 passed, 0 failed, 0 skipped (live suites opt-in).
- Live `tests/transactional-audit.test.ts`: 8 passed, 0 failed.
- Focused audit E2E (`e2e/admin-audit-integrity.spec.ts`, desktop + mobile): 20 passed, 0 failed.
- Full Playwright desktop + mobile: 278 passed, 0 failed, 2 skipped.

## Demo-mode versus live-Supabase status

- Demo (preview) mode: in-memory store, seeded accounts, enabled only outside production. Preview state is reset between specs that mutate shared governance state.
- Live Supabase mode: persistent backend, trusted identity resolution, RLS, transactional audit functions.
- Role granting in live mode requires `OPPSIFT_TRUSTED_PLATFORM_OWNERS`; otherwise fail-closed.

## Unconfigured external providers

- Identity verification provider (Persona) API key and template ID.
- Payment/payout provider.
- Email delivery provider.

## Remaining functionality gaps

- External provider integrations above remain blocked on credentials/configuration.
- Full live Supabase end-to-end user journeys are opt-in and require staging test accounts; the sprint verified live transactional audit behavior and migration deployment, while the main E2E browser suite runs in preview mode.
- Audit CSV export and cursor pagination are not implemented.
- Membership changes do not have a separate append-only history table (they are recorded in `audit_logs`).
- Cross-organization header selection is not exercisable in preview mode (the one skipped E2E test).

## Release-readiness assessment

OppSift existing functionality now has trustworthy execution evidence in preview mode (278 browser tests passed across desktop and mobile) and live database evidence for the new transactional audit functions. Critical governance audit writes are transactionally reliable. The Admin audit log search/filter/pagination/detail interface is complete. All 14 migrations are deployed to the existing project. Remaining blockers to production are external provider credentials and staging-account live journey coverage, not the audited governance paths.
