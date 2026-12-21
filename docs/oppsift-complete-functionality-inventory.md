# OppSift Complete Functionality Inventory

## Summary

- Total unique routes: 198 (from `src/App.tsx`).
- Unit tests (static/preview): 51 passed, 0 failed.
- Live transactional-audit tests: 8 passed, 0 failed (`OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1`).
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

## Persistence Classification

- Supabase-backed: accounts, orgs, memberships, projects, tasks, assignments, submissions, reviews, assessment attempts/results, invitations, datasets, notifications, preferences, support, billing, audit events, status history.
- Demo-only (in-memory preview): all of the above in preview mode.
- Browser-only: none intended; some UI state may be local.
- Blocked: external providers requiring credentials (identity verification, payments/payouts, email delivery). Live Supabase end-to-end suites are opt-in and require staging test accounts.

## Known Defects

See `docs/oppsift-defect-register.md`. Open high-severity defects: none known in the tested paths. External provider integration remains blocked.
