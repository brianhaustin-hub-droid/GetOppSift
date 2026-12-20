# Admin Audit Integrity Review

## Audit Architecture

- Table: `public.audit_logs` (append-only).
- Columns: id, actor_id, actor_email, actor_role, action, target_type, target_id, summary, request_id, metadata, created_at.
- RLS: SELECT only for admins (`is_admin()`). No client writes.
- Append-only protection: trigger `prevent_audit_log_mutation` blocks UPDATE/DELETE/TRUNCATE.
- Secondary append-only tables: `account_status_events`, `organization_status_events`.

## Integrity Protection

- Database trigger prevents mutation even if grants broaden.
- Writes happen via service role through the Express backend.
- Actor identity comes from authenticated session claims.
- Actor attribution is "unknown" only when no actor id is provided; backend passes actor id for admin actions.

## Transaction Safety

- `writeAudit` is fire-and-forget by default (`throwOnError` false). Audit failure does not roll back the operation.
- Status tables are written separately from `audit_logs`; a failure in one does not roll back the other.
- This is a documented limitation. Transactional audit writes require router modifications.

## Event Coverage Gaps

See `docs/admin-audit-event-coverage-matrix.md`.

## Audit UI Capabilities

- Endpoint: `GET /api/v1/admin/audit-logs` returns up to 500 logs, newest first.
- No search, filtering, pagination or detail view is implemented in the current UI.
- See `docs/admin-audit-ui-implementation-spec.md`.

## Migration Deployment

- Migrations added through Phase 2B.3 are not deployed to live Supabase (no deploy key configured).
- No new migration added in Phase 2B.4 (new-files-only rule).
" instructions">
Create audit integrity review doc