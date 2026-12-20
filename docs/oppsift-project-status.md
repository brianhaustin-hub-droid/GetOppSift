# OppSift Project Status

Last updated: 2026-12-20

## Product purpose and positioning

OppSift is a platform that connects organizations with vetted contributors for AI evaluation, data annotation and domain expert work. It supports contributor portfolios, company project and task workflows, assessments, verification, billing metadata and administrative governance. The platform runs in two modes: development preview (in-memory) and live Supabase (persistent).

## Repository

- URL: https://github.com/brianhaustin-hub-droid/GetOppSift.git
- Protected main branch: `main` (HEAD `cc5e8ef`)
- Working feature branch: `feature/oppsift-persistent-backend`

## Existing Supabase project

- Project identifier: `yelrofltqtqopilosxqt`
- No new Supabase project is created.

## Brand and design requirements

- Light theme only.
- Dual-Faceted O/S Clasp brand.
- Professional administrative console styling.
- No dark mode.

## Completed phases

### Public phase

- Public portfolio pages, published opportunities and contact submissions.

### Contributor phase

- Portfolio management, verification, assessments, opportunities, applications, projects and tasks, submissions, earnings, notifications, support, preferences.

### Company phase

- Organization provisioning, onboarding, projects, task authoring, talent discovery, invitations, QA review, datasets, analytics, billing metadata, team invitations, preferences.

### Admin phase (assessment operations)

- Assessment authoring and publishing, question bank, grading queue, contributor visibility, results publication, verification decisions, finance overview, support and disputes, audit logs, platform settings.

### Admin Phase 2A (governance audit, additive only)

- Role and permission audit documentation.
- Governance gap assessment.
- Security boundary review.
- Additive Playwright governance access audit tests.

### Admin Phase 2B.1 (secure platform role management)

- Role inventory endpoint (list users, roles, grant metadata).
- Controlled grant path gated behind a trusted platform owner authority (fail-closed when unconfigured).
- Controlled revocation with self-revocation and last-administrator protection.
- Audit events for grants, revocations and rejected attempts.
- Frontend role management screen with confirmation and capability-aware controls.
- Preview-mode role management endpoints for demos and tests.
- Security tests (API and Playwright).

### Admin Phase 2B.2 (secure account suspension, reactivation and access control)

- Account status field on `app_users` (`active`/`suspended`) plus history table.
- Suspension and reactivation endpoints in persistent and preview modes.
- Self-suspension prevention, last-administrator protection, protected platform owners.
- Server-side enforcement: Supabase identity resolution rejects suspended accounts; preview middleware rejects suspended accounts.
- Audit events for suspension/reactivation and rejected attempts.
- Account management UI with search, filters, suspend/reactivate controls.
- Tests: `e2e/admin-account-lifecycle.spec.ts` (28 API cases passed; browser cases blocked by sandbox library limitations).

## Current feature branch HEAD

- Feature branch HEAD after Phase 2B.2: `4f29501` plus Phase 2B.2 commits (push pending).
- Remote main HEAD: `cc5e8ef` (unchanged).

## Verified test results

- `bun run lint`: passed.
- `bun run build`: passed.
- `bun run test`: 48 unit tests passed (47 + 1 migration count).
- Playwright (admin-account-lifecycle): 28 passed (API), 2 browser cases not run (sandbox library limitation).
- Playwright (admin-platform-role-management): 22 passed (API).

## Demo-mode versus live-Supabase status

- Demo (preview) mode: in-memory store, seeded accounts, enabled only outside production.
- Live Supabase mode: persistent backend, trusted identity resolution, RLS.
- Role management endpoints exist in both modes. In live mode, granting requires `OPPSIFT_TRUSTED_PLATFORM_OWNERS` configuration; otherwise fail-closed.

## Unconfigured external providers

- Identity verification provider (Persona) API key and template ID.
- Payment/payout provider.
- Email delivery provider.

## Known limitations

- No trusted platform owner is configured by default; role granting is disabled until configured.
- Cross-organization header selection cannot be exercised in demo mode.
- Live Supabase operations require staging test accounts.
- Admin Phase 2B.3 implemented: organization suspension/reactivation, membership role changes, suspension, removal, ownership transfer safeguards, server-side enforcement, audit history.

## Current development phase

- Admin Phase 2B.4: Audit Trail Integrity and Governance Verification (implemented, demo-tested).
- Functionality closure sprint: inventory, defect register, test flakiness fix.

## Sprint: Functionality Closure

- Unit tests: 47/47 passed.
- Lint: passed. Build: passed.
- Supabase migrations 202612190009 through 202612200013 deployed to project yelrofltqtqopilosxqt (all 13 migrations matched).
- Browser tests now run locally after installing shared libraries into a private prefix.
- Playwright desktop Chromium: 137 passed, 1 skipped, 0 failed.
- Playwright mobile: 137 passed, 1 skipped, 0 failed.
- Combined Chromium + mobile run: 274 passed, 2 skipped, 0 failed.
- GitHub Actions run 50692372907 on commit 2d133cc: success.
- Contact rate-limit flakiness fixed (D-01).
- Preview store isolation fixed (D-07); admin account selector fixed (D-08); cross-project store leak fixed (D-09).
- New docs: oppsift-complete-functionality-inventory.md, oppsift-defect-register.md.

## Prioritized next development phases

1. Admin Phase 2B.4: Audit log filtering and pagination.
2. Payment provider integration.
3. Identity verification provider integration.
5. Payment provider integration.
6. Identity verification provider integration.
