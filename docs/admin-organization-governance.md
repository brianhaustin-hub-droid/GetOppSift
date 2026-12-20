# Admin Organization Governance

## Overview

Phase 2B.3 adds organization-level governance to OppSift. It keeps three separate access-control layers:

- Platform account: the individual's overall OppSift account.
- Organization: the company as a tenant.
- Organization membership: the user's role within an organization.

These layers are not merged.

## Organization Lifecycle

Organizations have a lifecycle status stored in `organizations.status`:

- `active`: normal operation.
- `suspended`: restricted operation.

Suspension is independent of member account suspension and verification status.

## Organization Suspension

Endpoint: `POST /api/v1/admin/companies/:orgId/suspend` (or `/admin/organizations/:orgId/suspend`)
Body: `{ "reason": "..." }` (minimum 3 characters).

Effects:
- Organization status becomes `suspended`.
- Write/operational actions are blocked server-side.
- Historical records remain available.

Audit: `organization_suspended` event plus append-only `organization_status_events` row.

## Organization Reactivation

Endpoint: `POST /api/v1/admin/companies/:orgId/reactivate`
Body: `{ "reason": "..." }`.

Restores `active` status only. Does not verify the company or change other statuses.

## Membership Management

Company Team Management endpoints:

- `GET /api/v1/companies/organization` returns members.
- `PATCH /api/v1/companies/team/members/:memberId` changes role/status.
- `DELETE /api/v1/companies/team/members/:memberId` removes a member.
- `POST /api/v1/companies/team/members/:memberId/transfer-ownership` transfers ownership.

Roles: `owner`, `admin`, `project_manager`, `reviewer`, `billing_manager`, `viewer`.

Safeguards:
- Self role/status change blocked.
- Last active owner protected.
- Company roles are separate from platform admin roles.

## Audit

All sensitive operations write audit events and append-only status history.

## Migrations

- `202612200013_organization_governance.sql`

## Tests

- `e2e/admin-organization-management.spec.ts`
- `e2e/admin-company-membership.spec.ts`
- `e2e/company-team-governance.spec.ts`

## Preview Limitations

Preview mode uses in-memory state. Browser tests require shared system libraries not available in this sandbox.

## Live Supabase Limitations

Migration deployment requires `CONVEX_DEPLOY_KEY`? No — Supabase deployment requires the Supabase deploy/management credentials configured in the environment. The migration is added but not deployed.
" instructions">
Create organization governance documentation