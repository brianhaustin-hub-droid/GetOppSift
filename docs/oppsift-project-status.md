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
- Final remote feature branch HEAD before this sprint: `c5cc352` (adds docs and GitHub annotations for failed Playwright tests)
- Final integration sprint commit on this branch: `a5c646f` (live Supabase auth, admin logout, router defects, live browser suite, docs and migration evidence)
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
- Live Supabase browser CI: `.github/workflows/playwright-live.yml` runs `playwright.live.config.ts` on push to `feature/oppsift-persistent-backend` and manual dispatch. It requires repository secrets `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SUPABASE_ACCESS_TOKEN`; optional `CONTACT_RATE_LIMIT_HMAC_SECRET` and `OPPSIFT_TRUSTED_PLATFORM_OWNERS`.
- CI activation commit: `b8f8dfe` (workflow, env documentation and provider setup documentation).
- GitHub Actions live run `50770537977` on `b8f8dfe`: completed success. All steps passed, including `Run live Supabase browser tests (desktop + mobile)`. The successful run confirms that `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SUPABASE_ACCESS_TOKEN` were available to the workflow. The local equivalent run passed 12/12 (6 tests x Chromium desktop + Pixel 5 mobile), including contributor task accept/draft/submit, company task listing and cross-organization isolation checks.
- GitHub Actions demo run `50770537794` on `b8f8dfe`: completed success.
- Synthetic cleanup: 6 leftover `.invalid` auth users from the 2026-12-19 chunk5 API tests were removed; 0 synthetic `.invalid` auth users remain. No real customer or contributor records were changed.
- Workflow `.github/workflows/playwright.yml`:
  - Installs Bun/Node from the lockfile.
  - Installs Chromium and OS dependencies using the Playwright-supported procedure.
  - Starts the app via Playwright `webServer` and waits for `/api/health`.
  - Runs both Chromium desktop and mobile projects.
  - Fails when tests fail.
  - Uploads the HTML report, JSON results, screenshots and traces.
  - Writes per-project and total passed/failed/skipped counts to the job summary via `scripts/playwright-summary.mjs`.
  - Verified in GitHub Actions run `50741787931` on `ad6035e`: all steps succeeded (`Install Playwright Chromium with OS dependencies`, `Run Playwright demo-mode tests (desktop + mobile)`, `Summarize Playwright results`, `Upload Playwright HTML report`, `Upload Playwright test results`); artifacts were uploaded. The GitHub-hosted CI run executes the same 280-test desktop + mobile suite that passed locally (278 passed, 2 skipped, 0 failed).

### Live Supabase contributor, company and admin journeys (2026-12-21)

All tests ran against the existing Supabase staging project `yelrofltqtqopilosxqt` on branch `feature/oppsift-persistent-backend`. Each suite created separate synthetic `.invalid` identities (contributor A/B, company A/B, admin A/B as applicable) and removed its records after the run. No real customer data was used.

- `tests/persistent-workflows.test.ts`: 4 passed, 0 failed.
- `tests/chunk5-workflows.test.ts`: 4 passed, 0 failed.
- `tests/chunk6-contact.test.ts`: 2 local + 6 live passed, 0 failed.
- `tests/transactional-audit.test.ts`: 4 static + 4 live passed, 0 failed.
- Live total: 18 live test cases passed, 0 failed.

| Journey | Live Supabase result | Evidence and notes |
| --- | --- | --- |
| Contributor: assigned task -> accept -> draft -> submit -> review -> revision -> resubmit -> approval -> result visibility | PASS | Task assignment, acceptance, draft save, submission, company `revision_requested` decision, contributor `revision_required` feedback, revised draft/resubmission, company approval, and contributor seeing `approved` + reviewer feedback. Cross-contributor and cross-organization attempts rejected (403/404). |
| Contributor: profile, skills, preferences, support, notifications, time tracking and earnings | PASS | Persisted and reloaded through API; contributor B isolation checked. Time session pause/resume/submit and own earnings checked; contributor B ledger empty. |
| Contributor: assessment attempt and server-side scoring | PASS | Auto-scored wrong answer was `not_passed`; no fabricated pass. Manual-review assessment path verified under company/admin journeys. |
| Contributor: identity verification provider, payouts and email delivery | PREVIEW / BLOCKED | Identity session records `manual_review_required` without Persona; payout provider reports unconfigured; no external email delivery. These external-provider steps are not live-verified. |
| Company: onboarding -> project -> talent discovery -> invitation -> task assignment -> submission review -> support -> billing | PASS | Incomplete onboarding rejected with `onboarding_incomplete`; complete onboarding persisted. Project, talent search/shortlist, invitation, task batch/task authoring/assignment, company QA decision, support ticket/reply, settings, billing settings/summary and team invitation/role workflows passed. Email delivery remains unconfigured (in-app invitation persists). |
| Company: tenant isolation | PASS | Company B received 403/404 on Company A projects, tasks, batches, reviews, support tickets, invitations and billing records. |
| Admin: login -> account/organization management -> grading/result publication -> audit log | PASS | Admin token resolved; contributor/company access to admin endpoints denied 403. Account suspend/reactivate with status event, organization suspend/reactivate with status event, roles, assessment decision/result publication visible to contributor, support reply, verification decision, finance and audit-log checks passed. |
| Admin: audit trail for governance actions | PASS | Audit log contains `company_provisioned`, `qa_review_decision`, `account_suspended`, `account_reactivated`, `organization_suspended`, `organization_reactivated`, and `admin_assessment_attempt_reviewed`. |
| Admin: payout rail | PREVIEW / BLOCKED | Attempt to mark a payout `paid` returned 409 `payment_provider_unconfigured`; `on_hold` and dispute resolution persisted. |
| Browser UI journeys against live Supabase | PASS (opt-in) | `playwright.live.config.ts` + `e2e-live/live-supabase.spec.ts`: 6 passed, 0 failed (Chromium desktop + Pixel 5 mobile). Contributor, company and admin sign-in, persisted profile/project, reload, sign-out/sign-in and role boundaries all passed. The main 280-test Playwright suite remains preview-mode and separate. |
| Cross-organization header selection | PREVIEW ONLY (SKIPPED) | One skipped preview E2E test; not exercisable in demo mode. |

Initial run finding: the first live run failed the company invitation step with 403 because the synthetic contributor fixture had not opted in to company enquiries (`allow_company_enquiries` defaults to false). The fixture was corrected to publish the portfolio with `allowCompanyEnquiries: true`; the product behavior is correct and the full suite then passed.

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

- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed (Vite production build).
- `bun run test`: 51 passed, 0 failed, 0 skipped (live suites opt-in).
- Live Supabase API suites: 18 live cases passed, 0 failed (`persistent` 4, `chunk5` 4, `chunk6-contact` 6 live, `transactional-audit` 4 live); overall 24 including 2 local contact and 4 static audit cases.
- Live Supabase browser suites: 12 passed, 0 failed (desktop + mobile) after expansion; plus task lifecycle and cross-organization isolation checks.
- Focused admin preview E2E (`e2e/admin-account-lifecycle.spec.ts`, desktop + mobile): 30 passed, 0 failed.
- Full Playwright preview E2E (desktop + mobile): 278 passed, 0 failed, 2 skipped (280 total).

### Configuration and external provider audit (2026-12-21)

Verified via Supabase Management API and application endpoints. No secret values were recorded.

- Supabase Auth config: `external_email_enabled=true`, `external_google_enabled=false`, `external_phone_enabled=false`, `mailer_autoconfirm=false`, `disable_signup=false`, SMTP host/sender not configured.
- Storage: 0 buckets in the project.
- Google OAuth: disabled on staging; UI calls `signInWithOAuth`, so callback is not ready until the provider is enabled and redirect URLs are configured.
- Email delivery: unconfigured; API reports `emailConfigured:false`; no Resend/SMTP provider.
- Identity/KYC: no Persona credentials; endpoint returns `manual_review_required`.
- Payments/payouts: no Stripe/Wise credentials; `paid` transition returns 409 `payment_provider_unconfigured`.
- Required before launch: Google OAuth provider enablement + redirect URLs; SMTP sender configuration; a storage bucket + upload/download policy; Persona API key/template; payment provider credentials and webhook configuration.
- Configuration locations: Supabase Dashboard -> Authentication -> Providers for Google OAuth; Supabase Dashboard -> Storage for buckets/policies; application secrets for `IDENTITY_VERIFICATION_API_KEY`, `IDENTITY_VERIFICATION_TEMPLATE_ID`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM_ADDRESS`, `DATASET_BUCKET_NAME`, `STORAGE_CREDENTIALS`, `STRIPE_SECRET_KEY` and `PAYOUT_WEBHOOK_SECRET`.
- `.env.example` now documents the unconfigured provider variable names. No provider integration code was activated because credentials are not available.

## Demo-mode versus live-Supabase status

- Demo (preview) mode: in-memory store, seeded accounts, enabled only outside production. Preview state is reset between specs that mutate shared governance state.
- Live Supabase mode: persistent backend, trusted identity resolution, RLS, transactional audit functions.
- Role granting in live mode requires `OPPSIFT_TRUSTED_PLATFORM_OWNERS`; otherwise fail-closed.

## Unconfigured external providers

- Identity verification provider (Persona) API key and template ID.
- Payment/payout provider.
- Resend transactional email: server adapter and templates implemented; runtime configuration pending (`RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`). Supabase Auth SMTP still needs dashboard configuration after domain verification.

## Remaining functionality gaps

- External provider integrations remain blocked on credentials/configuration: Google OAuth, email delivery, file storage, Persona KYC, payment/payouts.
- Live Supabase contributor, company and admin API journeys are verified with separate synthetic identities (18 live cases passed). Opt-in live Supabase browser journeys also passed (12/12, desktop + mobile), including task lifecycle and cross-organization isolation. The main 280-test E2E browser suite remains preview-mode.
- External-provider steps (Persona identity verification, payment/payout rail, Google OAuth, storage upload/download) remain blocked on credentials/configuration and are preview/manual-review only.
- Resend email delivery is implemented in code (adapter, templates, invitation integration, unit tests) but live delivery is blocked on domain verification and API key configuration.
- Audit CSV export and cursor pagination are not implemented.
- Membership changes do not have a separate append-only history table (they are recorded in `audit_logs`).
- Cross-organization header selection is not exercisable in preview mode (one skipped E2E test).

## Release-readiness assessment

OppSift existing functionality now has trustworthy execution evidence in preview mode (278 browser tests passed across desktop and mobile) and live staging evidence for contributor, company and admin API journeys with separate identities, plus transactional audit behavior. Critical governance audit writes are transactionally reliable. The Admin audit log search/filter/pagination/detail interface is complete. All 14 migrations are deployed to the existing project. The opt-in live Supabase browser suite now covers contributor, company and admin persistence and role boundaries. Remaining blockers to production are external provider credentials and configuration, plus production deployment promotion; not the audited governance paths.

## Supabase Storage activation (2026-12-21)

- Buckets created in existing project `yelrofltqtqopilosxqt` (all private):
  - `company-datasets` (10 MB, allowlist: pdf, csv, json, txt, xlsx, xls, png, jpg)
  - `task-deliverables` (10 MB, same allowlist)
  - `contributor-portfolio` (10 MB, same allowlist)
- Metadata table: `public.file_records` (object path, bucket, original filename, content type, size, owner, organization, project, dataset, task, submission, version, timestamps).
- RLS: `file_records` scoped to owner/org membership; `storage.objects` SELECT allowed only when a matching `file_records` row grants access; direct INSERT/UPDATE/DELETE on `storage.objects` denied for authenticated users (server/service-role only).
- Server service: `server/services/storage.ts` (validation, upload, signed download URLs with 5-minute expiry, delete, list).
- API endpoints: `GET/POST /api/v1/companies/datasets/:datasetId/files`, `GET/POST /api/v1/contributor/tasks/:taskId/files`, `GET /api/v1/companies/projects/:projectId/tasks/:taskId/files`, `GET/POST/PATCH/DELETE /api/v1/contributor/portfolio/files`, `GET /api/v1/files/:fileId/download`, `DELETE /api/v1/files/:fileId`.
- Task deliverable uploads are linked to the submission version on submit (historical attachments preserved; re-submission creates new records).
- Portfolio files carry a per-file `visibility` (`private`/`public`); public files are downloadable without authentication, private files require authorization.
- File replacement helper preserves historical records (`replaced_by`). Deletion is blocked for files referenced by a submission.
- Express JSON body limit raised to 15 MB to support the 10 MB file cap.
- Company dataset detail page now shows a Dataset Files panel with upload, list, download and delete.
- Health endpoint reports `storageConfigured`.
- Live verification: real upload/download/delete against Supabase Storage succeeded for company datasets, task deliverables and portfolio files (desktop + mobile Playwright projects, synthetic accounts only). Cross-organization access rejected; unsupported MIME and oversized files rejected.
- Limitations: no resumable/multipart uploads (base64 JSON, 10 MB cap); no malware scanning service configured; storage available in persistent mode only (preview mode reports unavailable).

## Global Identity Verification (Phase 3, 2026-12-21)

- Migration `202612210017_identity_verification.sql` applied to existing project `yelrofltqtqopilosxqt`.
- Tables: identity_verification_cases, identity_verification_signals, identity_evidence_records, identity_reviewer_decisions, identity_deletion_receipts (RLS; service-role writes).
- Engine modules under `server/services/identity/`: countries, mrz, nameNormalization, dateValidation, riskEngine, encryption, duplicateDetection, deletion.
- Service `server/services/identityVerificationService.ts` and routes `/api/v1/contributor/verification/identity/*`, `/api/v1/admin/identity/*`.
- Frontend VerificationPages updated with privacy controls and "DELETE MY ID DATA NOW".
- Encryption disabled unless `IDENTITY_EVIDENCE_ENCRYPTION_KEY` set; raw evidence storage not enabled.
- Biometric production activation disabled pending DPIA/legal review.
- Tests: 87 unit tests pass; MRZ, name, risk, encryption covered.

## Identity Verification Frontend/Admin (2026-12-21)
- Added contributor identity case flow, country/document registry UI, manual extracted information review, privacy/data centre, deletion history.
- Added admin identity review workspace with queue, case detail, signals, decisions, deletion operations, expired evidence cleanup.
- Added audit, user journey, security/retention docs.

## Identity Verification Phase 2 (2026-12-21)

- Admin navigation now includes Identity Verification.
- Deletion now uses a pending receipt, verifies storage deletion before database deletion, clears extracted/corrected fields and derived signals, and records completed/failed status.
- Expired evidence cleanup deletes related private storage objects first and only removes database records after successful storage deletion; failed records remain retryable.
- Encrypted evidence upload endpoint added with AES-256-GCM envelope encryption, file signature checks, MIME/extension/size validation, 24-hour expiry metadata, and safe failure when encryption or storage is unavailable.
- Live Supabase verification succeeded for contributor case creation, extracted submission, admin review decision, deletion, and expired evidence cleanup.
- Live opt-in Playwright suite added at `e2e-live/identity-verification.spec.ts` (6 passing desktop/mobile tests when `OPPSIFT_RUN_LIVE_BROWSER_TESTS=1`).
- Encryption remains disabled in the current environment because `IDENTITY_EVIDENCE_ENCRYPTION_KEY` is not configured; the `identity-evidence` bucket is not created.
- The 24-hour scheduler is not activated; cleanup endpoint is verified and deployable, but no scheduled run has succeeded.
- Biometric, OCR, NFC, issuer signature and barcode verification remain unimplemented and are not claimed complete.

## Identity Verification Scheduler (2026-12-21)
- Deployed Supabase Edge Function `identity-cleanup` to existing project `yelrofltqtqopilosxqt`.
- Function validates a stored cleanup secret, deletes expired evidence objects, then deletes only successfully removed database records.
- Scheduled active pg_cron job `identity-cleanup-daily` at 03:00 UTC.
- Manual invocation verified: expired evidence object and database record were both removed.
- Raw evidence storage remains disabled until `IDENTITY_EVIDENCE_ENCRYPTION_KEY` and the `identity-evidence` bucket are configured.

## Identity Evidence Encryption (2026-12-21)
- Private Supabase Storage bucket `identity-evidence` created in existing project `yelrofltqtqopilosxqt`.
- Bucket allows only private access and encrypted envelope content type.
- `IDENTITY_EVIDENCE_ENCRYPTION_KEY` configured for local verification; production deployment must set the same variable in its runtime environment.
- Evidence upload verified end to end: signature validation, AES-256-GCM envelope creation, private storage upload, metadata insert, and 24-hour expiry.
- Health endpoint now reports `identityEvidenceConfigured`.

## Cloudflare migration — 2026-12-22

- Hosting standard is now Cloudflare Workers only. Render and Vercel are removed as deployment targets. `render.yaml` and `docs/render-deployment.md` were deleted.
- One Worker (`oppsift`) serves the Vite frontend through Workers Static Assets and the existing Express API through `cloudflare:node` `httpServerHandler` (`worker.ts`). Staging Worker: `oppsift-staging`.
- Supabase project `yelrofltqtqopilosxqt` is unchanged: no D1, no R2, no new database, no auth move. Scheduled cleanup stays on the existing Supabase function.
- Express/Workers adaptations: UTF-8 JSON body parser (`server/middleware/jsonBody.ts`) replacing `express.json()`; `iconv-lite` Worker shim; lazy preview signer; `process.env` from Worker vars/secrets; `OPPSIFT_PLATFORM_ENV=production` keeps preview auth off on Workers.
- Local Cloudflare Worker runtime checks passed (health, homepage, nested route, missing asset 404, API 404, sitemap, CORS, auth gating, synthetic contact insert). Unit tests: 87 passed, 0 failed. Lint and production build passed.
- Deployed on Cloudflare (2026-12-23): staging `oppsift-staging` and production `oppsift` (serves `https://getoppsift.com`). The 7 Worker secrets are set on both Workers. Health and HTTP checks passed. Open: `www.getoppsift.com` Custom Domain, Render decommission, workflow production deploy, Google index refresh. See `docs/oppsift-cloudflare-deployment-runbook.md` and `docs/oppsift-defect-register.md`.
- Details: `docs/oppsift-cloudflare-migration-audit.md`, `docs/oppsift-cloudflare-operations.md`.
