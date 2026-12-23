# OppSift Complete Functionality Inventory

## Summary

- Total unique routes: 198 (from `src/App.tsx`).
- Unit tests (static/preview): 51 passed, 0 failed.
- Live opt-in Supabase API suites: 18 live test cases passed, 0 failed across contributor, company, admin and audit journeys (`OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1`). Overall 24 passed including 2 local contact cases and 4 static audit invariants.
- Live opt-in Supabase browser suites: 6 passed, 0 failed across Chromium desktop and Pixel 5 mobile (`playwright.live.config.ts`, `OPPSIFT_RUN_LIVE_BROWSER_TESTS=1`): contributor, company and admin persistence plus role boundaries.
- Preview browser suites remain separate: 278 passed, 0 failed, 2 skipped (desktop + mobile).
- Live contributor journey: profile/skills/verification/preferences/support, assessment scoring, task accept/draft/submit/revision/resubmit/approval/result visibility, time tracking, earnings and notifications.
- Live company journey: onboarding, project, talent discovery, invitation, task assignment, submission review, support, settings, billing and team workflows, with tenant isolation checks.
- Live admin journey: roles, account/organization suspend/reactivate, assessment grading/result publication, verification decisions, support, finance/disputes, opportunity authoring and governance audit logs.
- Lint: passed. Build: passed.
- Browser E2E: see `docs/oppsift-project-status.md` for latest desktop/mobile counts and CI run.
- Supabase migrations: 14 local = 14 applied on `yelrofltqtqopilosxqt`.

## Status Legend

1. Fully functional and live-backend-tested.
2. Functional and demo-tested only.
3. Partially functional.
4. Screen exists but actions incomplete.
5. Broken.
6. Blocked by missing infrastructure.

## Public Website (status 2)

Routes: /, /platform, /for-contributors, /for-companies, /how-it-works, /opportunities, /opportunities/:slug, /talent/:slug, /product-tour*, /demonstrations, /trust/*, /solutions/*, /request-pilot, /resources/*, /about/*, /partners, /investors, /contact, /login, /register*, /forgot-password, /verify-email, /privacy, /terms.

- Contact form persists to Supabase when configured; rate-limited per IP with atomic database counter.
- Most marketing pages are static content.

## Contributor Workspace (status 2-3)

Routes under /contributor/*: dashboard, onboarding, profile/*, verification, assessments, results, opportunities, applications, projects, qualifications, tasks, submissions, revisions, reviews, earnings, payments, notifications, support, preferences, settings.

- Preview-mode data is in-memory; persistence depends on Supabase config and auth.
- Assessment attempts and results persist in persistent mode.
- Live Supabase end-to-end journey tests are opt-in (`OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1`).

## Company Workspace (status 2-3)

Routes under /companies/* and /company/*: dashboard, projects*, talent, invitations, team, tasks, submissions, QA, datasets, analytics, billing, invoices, transactions, settings, support, notifications, preferences, onboarding.

- Project/task/submission lifecycle has demo tests passing.
- Persistence in persistent mode via Supabase.
- Team member role/status changes, removal and ownership transfer are transactional with their audit events in persistent mode.

## Admin Console (status 2)

Routes under /admin/*: dashboard, contributors, companies, organizations, roles, accounts, assessments, question bank, grading, results, verification, finance, payouts, disputes, support, CRM, pilots, audit logs, settings, health.

- Governance endpoints (roles, account lifecycle, organization suspend/reactivate, membership management, assessment publishing/grading, verification decisions, payout/dispute decisions) implemented in preview + persistent modes.
- Critical governance mutations and audit events commit atomically through `audited_mutation`.
- Audit logs are append-only with trigger protection, server-side search/filter/pagination, sanitized metadata and a detail panel in the admin UI.
- Audit UI: search, event type, actor, target, organization, date range, page size, previous/next, event details.

## Live Journey Verification (2026-12-21)

Verified against existing Supabase staging project `yelrofltqtqopilosxqt` with separate synthetic `.invalid` identities and post-run cleanup:

- Contributor: PASS for profile, assessment scoring, task acceptance, draft, submission, revision request, resubmission, approval, result visibility, time and earnings. Identity provider and payout rail remain blocked/preview-only.
- Company: PASS for onboarding, project creation, talent discovery, invitation, task assignment, QA review, support, settings, billing and team management. Resend transactional email adapter and templates are implemented; live delivery pending domain verification and API key.
- Admin: PASS for authorization, roles, account and organization management, grading/result publication, verification decisions, finance/dispute actions and audit-log evidence. Payout `paid` transition remains blocked by unconfigured payment provider.
- Browser UI E2E against live Supabase is now covered by the opt-in live browser suite: 12 passed, 0 failed (desktop + mobile), including contributor task accept/draft/submit, company task listing and cross-organization isolation. The main 280-test Playwright suite remains preview-mode and is separate.
- GitHub Actions live run `50770537977` on `b8f8dfe` completed success for `.github/workflows/playwright-live.yml`, including desktop and mobile live Supabase browser tests. GitHub Actions live run `50785734982` on `d78cac9` also completed success after the secret setup (12/12, desktop + mobile). Required workflow secrets `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SUPABASE_ACCESS_TOKEN` were available; optional `CONTACT_RATE_LIMIT_HMAC_SECRET` and `OPPSIFT_TRUSTED_PLATFORM_OWNERS` are not required for the browser suite.

## Persistence Classification

- Supabase-backed: accounts, orgs, memberships, projects, tasks, assignments, submissions, reviews, assessment attempts/results, invitations, datasets, notifications, preferences, support, billing, audit events, status history.
- Demo-only (in-memory preview): all of the above in preview mode.
- Browser-only: none intended; some UI state may be local.
- Blocked: external providers requiring credentials (identity verification, payments/payouts, Google OAuth). Resend email is implemented in code but live delivery pending domain verification and API key. Supabase Storage is live-tested for company datasets, task deliverables and portfolio files. Live Supabase API journey suites and the opt-in live browser suite have passed with synthetic staging identities.

## Known Defects

See `docs/oppsift-defect-register.md`. Open high-severity defects: none known in the tested paths. External provider integration remains blocked.

## Global Identity Verification (Phase 3)
- Country/document registry with support levels 0-5.
- ICAO MRZ parsing and check-digit validation (TD1/TD2/TD3/MRV-A/MRV-B).
- Name normalization and tolerant comparison.
- Date validation and cross-field consistency.
- Deterministic explainable risk engine.
- AES-256-GCM encryption (disabled without key).
- Keyed HMAC duplicate-identity detection (no raw numbers).
- Deletion receipts and immediate deletion.
- Admin review queue and decision endpoints.
- Privacy controls UI and delete action.

## Identity Verification (2026-12-21)
- Contributor routes: /contributor/verification/identity, /contributor/privacy/identity.
- Admin route: /admin/identity, /admin/identity/:caseId.
- Endpoints listed in docs/oppsift-identity-implementation-audit.md.

## Deployment platform (2026-12-22, updated 2026-12-23)

Cloudflare Workers is the only hosting platform for OppSift. Production Worker `oppsift` serves `https://getoppsift.com`; staging Worker `oppsift-staging` serves `https://oppsift-staging.brianm-haustin.workers.dev`. The Worker serves the Vite frontend via Workers Static Assets and runs the existing Express API through `cloudflare:node`. Supabase remains the database, auth and storage backend. Render and Vercel config is removed from the repo. Open: `www.getoppsift.com` Custom Domain and deletion of the old Render service. See `docs/oppsift-cloudflare-migration-audit.md`.
