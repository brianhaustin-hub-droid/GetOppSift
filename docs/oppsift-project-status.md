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

## Current feature branch HEAD

- Local HEAD at this update: `8aa0c40` plus Phase 2B.1 commits (push pending).
- Remote feature HEAD before this phase: `022e276`.
- Remote main HEAD: `cc5e8ef` (unchanged).

## Verified test results

- `bun run lint`: passed.
- `bun run build`: passed.
- `bun run test`: 47 unit tests passed.
- Playwright desktop: 73 passed, 0 failed, 0 skipped (prior full suite).
- Playwright mobile: 73 passed, 0 failed, 0 skipped (prior full suite).
- Governance access audit: 6 passed, 1 skipped on Chromium and mobile.
- New role management spec: pending run.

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
- Company member role changes and organization suspension remain future work.

## Current development phase

- Admin Phase 2B.1: Secure Platform Role Management (in progress).

## Prioritized next development phases

1. Admin Phase 2B.2: Administrator account controls (suspend/reactivate).
2. Admin Phase 2B.3: Company membership role management.
3. Admin Phase 2B.4: Organization suspension and reactivation.
4. Audit log filtering and pagination.
5. Payment provider integration.
6. Identity verification provider integration.
