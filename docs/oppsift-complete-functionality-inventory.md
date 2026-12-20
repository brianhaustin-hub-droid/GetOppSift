# OppSift Complete Functionality Inventory

## Summary

- Total unique routes: 198 (from src/App.tsx).
- Desktop Chromium API tests: 68 passed, 25 failed (browser-launch blocked by missing libglib-2.0.so.0 in sandbox).
- Unit tests: 47/47 passed.
- Lint: passed. Build: passed.

## Status Legend

1. Fully functional and live-backend-tested.
2. Functional and demo-tested only.
3. Partially functional.
4. Screen exists but actions incomplete.
5. Broken.
6. Blocked by missing infrastructure.

## Public Website (status 2)

Routes: /, /platform, /for-contributors, /for-companies, /how-it-works, /opportunities, /opportunities/:slug, /talent/:slug, /product-tour*, /demonstrations, /trust/*, /solutions/*, /request-pilot, /resources/*, /about/*, /partners, /investors, /contact, /login, /register*, /forgot-password, /verify-email, /privacy, /terms.

- Contact form persists to Supabase when configured; rate-limited per IP.
- Most marketing pages are static content.

## Contributor Workspace (status 2-3)

Routes under /contributor/*: dashboard, onboarding, profile/*, verification, assessments, results, opportunities, applications, projects, qualifications, tasks, submissions, revisions, reviews, earnings, payments, notifications, support, preferences, settings.

- Preview-mode data is in-memory; persistence depends on Supabase config and auth.
- Assessment attempts and results persist in persistent mode.

## Company Workspace (status 2-3)

Routes under /companies/* and /company/*: dashboard, projects*, talent, invitations, team, tasks, submissions, QA, datasets, analytics, billing, invoices, transactions, settings, support, notifications, preferences, onboarding.

- Project/task/submission lifecycle has demo tests passing.
- Persistence in persistent mode via Supabase.

## Admin Console (status 2)

Routes under /admin/*: dashboard, contributors, companies, organizations, roles, accounts, assessments, question bank, grading, results, verification, finance, payouts, disputes, support, CRM, pilots, audit logs, settings, health.

- Governance endpoints (suspend/reactivate org, membership removal, ownership transfer) implemented preview + persistent.
- Audit logs append-only with trigger protection.

## Persistence Classification

- Supabase-backed: accounts, orgs, memberships, projects, tasks, assignments, submissions, reviews, assessment attempts/results, invitations, datasets, notifications, preferences, support, billing, audit events.
- Demo-only (in-memory preview): all of the above in preview mode.
- Browser-only: none intended; some UI state may be local.
- Blocked: live deployment of migrations (no deploy key); browser E2E (missing shared libs).

## Known Defects

See docs/oppsift-defect-register.md.
" instructions">
Create inventory doc