# OppSift Admin Security Boundary Review

Date: 2026-12-20  
Branch audited: `feature/oppsift-persistent-backend`  
Remote feature HEAD: `63d88bf`

## 1. Purpose

This review documents where OppSift enforces security boundaries and where gaps remain. It does not modify any existing file.

## 2. Authentication boundary

Preview mode:

- Disabled automatically in production by `IS_PROD`.
- Requires `NODE_ENV=development`, `NODE_ENV=test`, or `OPPSIFT_ENABLE_DEV_PREVIEW=true`.
- Uses a strong secret or an ephemeral per-boot key.
- Preview tokens are signed JWT-like tokens with type `OSPT`.
- Production Supabase tokens are rejected from becoming preview sessions.

Production mode:

- Uses Supabase Auth token verification.
- Loads application identity from `app_users`, `user_roles` and `organization_members`.
- Rejects preview and synthetic accounts.
- Validates selected organization membership.

Boundary assessment: preview shortcuts cannot activate in production under the current code.

## 3. Authorization boundary

Backend:

- All admin routes use `requireAuth` and `requireRole('admin')`.
- Company routes use `requireCompanyPermission`.
- Contributor routes use `requireAuth` and owner checks.
- Admin platform role is derived only from `user_roles`.

RLS:

- `is_admin()` checks `user_roles` for `auth.uid()`.
- No client write policy exists for `user_roles`.
- Privileged `app_users` fields are guarded by database triggers.

Boundary assessment: frontend route guards are not the enforcement point. Server middleware and RLS back them.

## 4. Tenant isolation boundary

Company data:

- Organization membership is loaded from the database.
- Multiple memberships require explicit selection through `X-OppSift-Organization-Id`.
- Selection is validated by `selectOrganizationContext`.
- Company routes filter by `req.auth.organizationId`.
- RLS helper functions enforce organization membership.

Cross-organization access:

- Company users cannot select an organization they do not belong to in persistent mode.
- Project, task, submission and dataset queries filter by organization.
- Admin can read across organizations by design.

Boundary assessment: tenant isolation is enforced in both Express and RLS. Preview mode uses one fixed organization per session.

## 5. User identity mapping boundary

- Supabase Auth user ID maps to `app_users.id`.
- Role is not read from auth metadata.
- Organization membership is not read from browser headers unless validated.
- Preview tokens cannot be used as Supabase identities.

Boundary assessment: authorization decisions use trusted database rows.

## 6. Privileged service-role operations

- Supabase admin client is used in repositories for trusted backend operations.
- RLS helper functions are security definer with pinned search paths.
- Default privileges migration restricts function access.
- Audit log trigger prevents update, delete and truncate.

Boundary assessment: service-role access is confined to backend code. No client can invoke privileged operations directly.

## 7. Public read access

- Application tables are revoked from anonymous role.
- Public contributor profiles use a fixed projection view.
- Published opportunities and assessments are readable only through RLS conditions.
- Assessment questions base table is admin-only; published content uses a restricted view.

Boundary assessment: public access is limited to approved views and published records.

## 8. Direct client write policies

- Assessment attempt direct writes were removed.
- Task assignment, submission, time session and support ticket direct writes were restricted.
- Notifications updates are limited to read state.
- Dispute creation is limited to opening a dispute.
- Contributor profile privileged fields are guarded.

Boundary assessment: sensitive writes are server-controlled. Some basic self-service writes remain for low-risk fields.

## 9. Audit table access

- `audit_logs` is admin-readable only.
- Append-only trigger blocks update, delete and truncate.
- Preview store caps audit logs at 500 entries.

Boundary assessment: audit integrity is protected in the database. Preview mode has capacity limits.

## 10. Sensitive financial and identity records

- Financial records are owner or billing-role scoped, plus admin.
- Identity verification records are owner or admin readable.
- LinkedIn verification records are owner or admin readable.
- Public profile view excludes legal name, onboarding state, consent records and internal flags.

Boundary assessment: sensitive records are not broadly readable.

## 11. Frontend restrictions not backed by server enforcement

Known gaps:

- No admin role-management API exists, so role changes cannot be performed at all.
- No account suspension or reactivation endpoints exist.
- No company member role change or removal endpoint exists.
- No organization suspension endpoint exists.
- Admin finance route is read-only.
- Admin disputes route is read-only in preview mode.
- Audit log endpoint has no pagination or filtering.
- Frontend route guards may hide UI, but server enforcement is the actual boundary.

## 12. Preview and production separation

- Preview auth is disabled in production.
- Preview accounts cannot authenticate through Supabase.
- Synthetic accounts are rejected in production identity resolution.
- Preview router skips persistent Supabase routes unless auth source is Supabase or public portfolio path.
- Demo data remains in memory and is not shared with production.

Boundary assessment: preview and production identities are separated.

## 13. Findings summary

Verified strengths:

- Server-side admin role enforcement.
- RLS on application tables.
- Tenant isolation helpers.
- Append-only audit logs.
- Preview auth disabled in production.
- Privileged column guards.

Remaining risks:

- Governance workflows are incomplete.
- Single-admin control with no separation of duties.
- No account or organization suspension workflow.
- Limited audit filtering and retention.
- Preview-only test coverage cannot exercise persistent cross-organization header selection.
## Account lifecycle boundary (Phase 2B.2)

- Suspension is an application access control, not account deletion.
- Supabase Auth session revocation occurs on next authenticated request via identity resolution.
- Audit events are append-only and cannot be edited by admins.
