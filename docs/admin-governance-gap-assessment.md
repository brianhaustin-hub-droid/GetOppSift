# OppSift Admin Governance Gap Assessment

Date: 2026-12-20  
Branch audited: `feature/oppsift-persistent-backend`  
Remote feature HEAD: `63d88bf`

## 1. Purpose

This document lists governance capabilities that are missing or partial. It does not implement them. No existing source file was changed.

## 2. Priority scale

- P1: Required before production admin governance release.
- P2: Required for complete enterprise governance.
- P3: Useful for operational maturity.

## 3. Gap list

### 3.1 Role assignment and management (P1) — partially implemented in Phase 2B.1

Existing implementation:

- `user_roles` table stores admin role rows with `granted_by` and `created_at`.
- `is_admin()` RLS helper reads `user_roles`.
- Supabase identity resolver converts an admin role row into platform role `admin`.
- Application APIs list, grant and revoke admin roles with safeguards.

Implemented behavior:

- List role assignments with grantor and timestamp (`GET /api/v1/admin/roles`).
- Grant admin role with trusted-authority check, self-promotion prevention and duplicate prevention.
- Revoke admin role with self-revocation and last-administrator protection.
- Audit events for grants, revocations and rejected attempts.

Remaining gaps:

- Trusted platform owner authority is configuration-driven and unset by default (fail-closed).
- No bootstrap automation; manual configuration required.
- No custom permission model.

Required backend changes:

- Add admin-only endpoints, for example `/admin/users/:userId/roles`.
- Use service-role database writes after `requireRole('admin')`.
- Add audit event `admin_role_assigned` and `admin_role_revoked`.

Required frontend changes:

- Add role management section to the admin console.
- Require confirmation for role changes.

Required tests:

- Unauthorized role assignment rejected.
- Admin can assign and revoke role.
- Last admin cannot be removed.

Security considerations:

- Role writes must be server-only.
- RLS must remain deny-by-default for `user_roles`.
- Grantor identity must be recorded.

### 3.2 Permission management (P2)

Existing implementation:

- Platform roles are fixed in code: `contributor`, `company`, `admin`.
- Company team roles are fixed in code.
- Permission checks are hard-coded in middleware and routes.

Missing behavior:

- Custom permissions.
- Permission groups.
- Per-route permission configuration.

Required backend changes:

- Add permission tables and resolution service if custom permissions are needed.
- Otherwise document the fixed permission model as intentional.

Required frontend changes:

- Permission matrix display if custom permissions are introduced.

Required tests:

- Fixed role permissions remain enforced.

Security considerations:

- Do not allow browser-supplied permission claims.
- Keep authorization server-side.

### 3.3 Administrator account controls (P1)

Existing implementation:

- Admin can read contributor and company lists.
- Admin can update company verification status.
- Admin can view audit logs.

Missing behavior:

- Suspend user.
- Reactivate user.
- Reset or disable account.
- View account status.

Required backend changes:

- Add account status column or use existing onboarding status with admin controls.
- Add endpoints such as `/admin/users/:userId/status`.
- Enforce status in authentication resolution.

Required frontend changes:

- User detail and status controls in admin console.

Required tests:

- Suspended user cannot authenticate.
- Reactivated user can authenticate.

Security considerations:

- Status changes must be audited.
- Suspended admins must lose access immediately.

### 3.4 Company membership controls (P1)

Existing implementation:

- Company owner/admin can view organization members and invitations.
- Company owner/admin can invite members.
- `organization_members.status` supports active and inactive states.

Missing behavior:

- Change company member role.
- Remove or deactivate company member.
- Transfer organization ownership.
- Reactivate member.

Required backend changes:

- Add endpoints such as `/companies/members/:memberId/role` and `/companies/members/:memberId/status`.
- Validate owner/admin permissions.
- Prevent removing the last owner.

Required frontend changes:

- Member role selector and remove action.

Required tests:

- Non-owner cannot change member role.
- Last owner cannot be removed.
- Inactive member cannot access organization.

Security considerations:

- Membership changes must be audited.
- Organization selection must be revalidated.

### 3.5 Contributor account controls (P2)

Existing implementation:

- Contributor profile and skills are self-managed.
- Admin can read contributor list.
- Verification decisions are admin-controlled.

Missing behavior:

- Admin suspension or reactivation.
- Admin view of verification history.
- Admin correction of profile flags.

Required backend changes:

- Add contributor account status endpoints.
- Add verification history endpoint.

Required frontend changes:

- Contributor detail view and admin actions.

Required tests:

- Suspended contributor cannot access contributor routes.

Security considerations:

- Verification status must not be editable by the contributor.
- Profile flags remain server-controlled.

### 3.6 Organization suspension and reactivation (P2)

Existing implementation:

- Organization status fields exist in the domain model.
- Admin can change company verification status.
- No endpoint suspends an entire organization.

Missing behavior:

- Suspend organization.
- Reactivate organization.
- Block access for all members during suspension.

Required backend changes:

- Add organization status field and enforcement.
- Add admin endpoint `/admin/companies/:orgId/suspension`.
- Enforce status in `requireCompanyPermission` or membership resolution.

Required frontend changes:

- Suspension controls and status display.

Required tests:

- Suspended organization members receive 403.

Security considerations:

- Suspension must invalidate active sessions or block at authorization time.

### 3.7 Privilege escalation protection (P1)

Existing implementation:

- No role-management API exists.
- RLS denies client writes to `user_roles`.
- Privileged `app_users` columns are guarded.
- Preview auth is disabled in production.

Missing behavior:

- Explicit tests for last-admin protection.
- Explicit tests for company member escalation.
- Explicit tests for preview token rejection in production.

Required backend changes:

- Add role-management endpoints with safeguards.
- Add automated tests for escalation scenarios.

Required frontend changes:

- Confirmation and role display.

Required tests:

- Contributor cannot call admin endpoints.
- Company user cannot call admin endpoints.
- Preview token rejected when production mode is active.

Security considerations:

- Authorization must remain server-side.
- Do not trust frontend route guards alone.

### 3.8 Administrative activity history (P1)

Existing implementation:

- Audit logs table exists with append-only trigger.
- Admin can read audit logs.
- Preview and persistent routers record many admin actions.

Missing behavior:

- Filtering and pagination of audit logs.
- Export.
- Correlation by actor, target and request ID.

Required backend changes:

- Add query parameters to `/admin/audit-logs`.
- Add pagination.

Required frontend changes:

- Audit log filters and detail view.

Required tests:

- Audit entries are created for sensitive actions.
- Audit entries cannot be modified or deleted.

Security considerations:

- Audit logs must remain append-only.
- Access must remain admin-only.

### 3.9 Sensitive operation auditing (P1)

Existing implementation:

- Grading, publication, settings and verification decisions create audit events.
- Company status and project status create audit events.

Missing audit events:

- Role changes.
- Account suspension and reactivation.
- Company membership changes.
- Contributor access changes.
- Finance operations.
- Dispute resolution.
- Authentication failures.

Required backend changes:

- Add `writeAudit` or `recordAuditEvent` calls to all sensitive operations.
- Add failed authorization event logging if desired.

Required frontend changes:

- None for backend audit generation.

Required tests:

- Each sensitive endpoint creates an audit entry.

Security considerations:

- Do not log secrets or personal data beyond necessary identifiers.

### 3.10 Separation of duties for sensitive decisions (P2)

Existing implementation:

- One admin can grade and publish assessment results.
- One admin can change settings and verification decisions.
- No second-approval workflow exists.

Missing behavior:

- Two-person approval for sensitive decisions.
- Role split between grader and publisher.
- Finance approval workflow.

Required backend changes:

- Add approval state tables and endpoints.
- Add policy checks for approver identity.

Required frontend changes:

- Approval queues and decision history.

Required tests:

- A single admin cannot complete a two-person approval.

Security considerations:

- Separation of duties reduces insider risk.
- Approval records must be auditable.
## Account lifecycle (Phase 2B.2)

Status: implemented for Contributor and Company accounts in demo and persistent modes.

- Suspension and reactivation endpoints exist in both modes.
- Server-side enforcement rejects suspended accounts on authentication.
- Self-suspension, last-administrator and protected-owner safeguards implemented.
- Historical data preserved.
- Audit events recorded.
- Phase 2B.3 implemented: organization suspension/reactivation, membership role changes, suspension/reactivation, removal, ownership transfer safeguards, server-side enforcement, audit history.
- Remaining: live Supabase deployment of migrations, browser E2E execution in CI.
