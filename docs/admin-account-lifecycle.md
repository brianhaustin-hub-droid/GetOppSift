# Admin Account Lifecycle

Phase 2B.2 implements secure account suspension, reactivation and access control for Contributor and Company accounts.

## Account lifecycle states

- `active` - normal access.
- `suspended` - access denied; historical data preserved.

State is stored on `public.app_users.account_status` (`active` or `suspended`). Platform role (`user_roles`) is unchanged by suspension.

## Suspension authorization

Only administrators can suspend accounts. Enforcement is server-side via `requireRole('admin')` and `requireAuth`. The browser cannot set its own role.

Trusted platform owners (configured via `OPPSIFT_TRUSTED_PLATFORM_OWNERS`) are protected from suspension. The last active administrator cannot be suspended.

## Reactivation authorization

Only administrators can reactivate. Reactivation requires a reason. It restores `active` status only; it does not restore verification, assessment qualification, or other separate statuses.

## Protected administrator rules

- Self-suspension is forbidden.
- Last active administrator is protected.
- Trusted platform owners are protected.
- Protected accounts return `protected_account` or `last_administrator_protected`.

## Session handling

- Supabase Auth: suspended accounts are rejected during identity resolution (`account_suspended`, HTTP 403). Existing tokens fail on the next authenticated request.
- Preview mode: login is blocked for suspended accounts; an in-memory middleware rejects suspended preview accounts on every authenticated request.

## Access enforcement

Suspended accounts receive HTTP 403 with code `account_suspended` on all protected backend routes. Frontend routes are guarded by `AdminRouteGuard` for admin pages. Direct API calls are denied.

## Audit events

Append-only events in `public.account_status_events` and the admin audit log:

- `account_suspended`
- `account_suspension_rejected`
- `account_reactivated`
- `account_reactivation_rejected`

Each record includes actor, target account, previous/new status, reason and timestamp.

## API routes

- `GET /api/v1/admin/accounts?q=&accountType=&status=`
- `GET /api/v1/admin/accounts/:uid/status-events`
- `POST /api/v1/admin/accounts/:uid/suspend` body `{ reason }`
- `POST /api/v1/admin/accounts/:uid/reactivate` body `{ reason }`

## Database changes

Migration `202612200012_account_lifecycle.sql`:

- `app_users.account_status` (default `active`, check in `('active','suspended')`)
- `app_users.suspended_at`, `suspended_by`, `suspension_reason`
- `app_users.reactivated_at`, `reactivated_by`, `reactivation_reason`
- Table `account_status_events` (append-only history) with RLS (admin select; service-role writes).

## Environment configuration

No new environment variables. Reuses `OPPSIFT_TRUSTED_PLATFORM_OWNERS` from Phase 2B.1.

## Browser tests

`e2e/admin-account-lifecycle.spec.ts` covers listing, search/filter, suspension, reactivation, duplicate prevention, authorization, audit events, and browser views. API tests pass in this environment; browser rendering tests are blocked by missing system libraries (libglib/dbus) in the sandbox and run in CI.

## Demo limitations

Preview mode uses in-memory state; suspension state resets on server restart. Seeded accounts are used.

## Live Supabase limitations

Live Supabase verification requires the existing project `yelrofltqtqopilosxqt` and a deployed migration. The migration has not been applied to the remote database in this task; deployment requires `CONVEX_DEPLOY_KEY`-style Supabase credentials not available here. Server-side enforcement is implemented and unit-tested for migration presence.
