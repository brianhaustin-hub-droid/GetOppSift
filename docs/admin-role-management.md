# OppSift Admin Role Management

## Role model

Platform account roles (fixed in code): `contributor`, `company`, `admin`.

- `contributor`: individual contributor account type.
- `company`: company account type.
- `admin`: platform administrator, granted only through a `user_roles` row with role `admin`.

Company team roles (fixed in code, separate scope): `owner`, `admin`, `project_manager`, `reviewer`, `billing_manager`, `viewer`.

Authorization is resolved server-side from `app_users`, `user_roles` and `organization_members`. Browser-supplied values are never trusted.

## Grant authority

Granting administrator access requires a trusted platform owner authority. The authority is configured through the server-side environment variable `OPPSIFT_TRUSTED_PLATFORM_OWNERS` (comma-separated Supabase user IDs or emails). When it is empty, granting is disabled (fail-closed).

In non-production preview mode, the seeded preview administrator (`dev-preview-admin`) is treated as a trusted authority so demos and tests can exercise grants. This does not apply in production.

An ordinary administrator who is not listed in the trusted owner set cannot grant or revoke administrator access through the role-management API beyond the safeguards described below.

### Bootstrap procedure

1. Identify the Supabase Auth user ID (or email) of the intended platform owner.
2. Set `OPPSIFT_TRUSTED_PLATFORM_OWNERS` to that value in the server environment.
3. Ensure the owner already has an `admin` row in `user_roles` (inserted server-side or via a trusted database operation).
4. Restart the server.
5. Verify by calling `GET /api/v1/admin/roles` and confirming `grantAuthorityAvailable` is true.

No default administrator is created. No allowlist is committed with invented identities.

## Revocation rules

- An administrator cannot revoke their own access through the ordinary interface.
- The last active administrator cannot be revoked.
- Unauthorized actors receive 403.
- Company members cannot revoke platform roles.
- Revocation is recorded in the audit log.

## Last-administrator protection

Both persistent and preview modes count active administrators before revocation. If only one administrator remains, revocation is rejected with `last_administrator_protected`.

## Self-promotion prevention

Granting to the requesting actor's own account is rejected with `separation_of_duties`. Duplicate grants are rejected with `duplicate_grant`.

## Audit events

- `admin_role_granted`: successful grant.
- `admin_role_revoked`: successful revocation.
- `admin_role_grant_rejected`: rejected grant (unauthorized authority, self-promotion, duplicate).
- `admin_role_revocation_rejected`: rejected revocation (self-revocation, last-admin protection).

Audit records include actor, target, operation and timestamp. Passwords and tokens are never stored.

## API routes

- `GET /api/v1/admin/roles` — list users with roles, grant metadata, and `grantAuthorityAvailable`.
- `POST /api/v1/admin/roles/:uid/grant` — grant administrator role.
- `DELETE /api/v1/admin/roles/:uid` — revoke administrator role.

All routes require `requireAuth` and `requireRole('admin')`.

## Permissions

- Platform admin role is derived only from `user_roles`.
- No browser-supplied role claim is trusted.
- RLS on `user_roles` denies client writes; service-role writes are server-controlled.

## Database changes

No new migration in this phase. Existing `user_roles` table (with `granted_by`, `created_at`) and RLS policies are reused. No duplicate role table introduced.

## Bootstrap limitations

- Role granting is disabled by default.
- No automated bootstrap creates the first administrator.
- The first administrator must be established through a trusted database operation plus environment configuration.

## Browser tests

- `e2e/admin-platform-role-management.spec.ts`: unauthenticated, contributor and company denial; admin listing; self-grant and self-revoke denial; cross-role denial; authorized grant/revoke; duplicate grant; last-admin protection; audit log entries; browser rendering.

## Live-backend limitations

- Live Supabase grant/revoke requires `OPPSIFT_TRUSTED_PLATFORM_OWNERS` to be set.
- Cross-organization header selection cannot be exercised in demo mode.
- Staging test accounts required for persistent-mode end-to-end verification.
