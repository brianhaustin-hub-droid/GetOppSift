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
- Audit metadata is sanitized before it reaches clients: token-, secret-, password-, document- and content-like keys are removed.

## Transaction Safety

- Critical governance operations use the `public.audited_mutation(jsonb, jsonb)` database function. The whitelisted business mutations and the mandatory `audit_logs` insert run in one transaction. If the audit insert fails, the business change rolls back and the API reports an error.
- Covered persistent operations:
  - Administrator role grant and revocation.
  - Account suspension and reactivation, including the status history row.
  - Organization suspension and reactivation, including the status history row.
  - Company membership role/status changes, removal, and ownership transfer.
  - Assessment status publication/archive and assessment attempt grading/result publication.
  - Verification decisions (LinkedIn, identity, organization).
  - Organization verification status updates.
  - Payout status review mutations and dispute decisions.
- Concurrency protection: mutations can carry expected previous column values (`where`). The function fails and rolls back when the update matches zero rows. Duplicate submissions therefore cannot create duplicate successful changes or duplicate audit events.
- Runtime and failure tests (live Supabase, `OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1`):
  - Audit insert failure rolls back the business update.
  - Successful change commits exactly one audit event.
  - Duplicate mutation fails and adds no second audit event.
  - Anon/publishable clients cannot execute `audited_mutation` or insert `audit_logs`.
  - `search_audit_logs` filters and paginates server-side.
- Remaining fire-and-forget `writeAudit` calls are low-risk informational or rejected-attempt events, for example contributor profile updates, opportunity applications, company onboarding/settings/project/dataset/QA updates, support replies, opportunity authoring, platform settings, contact review, and rejected governance attempts that do not change business state. These are documented in `docs/admin-audit-event-coverage-matrix.md`.

## Event Coverage Gaps

See `docs/admin-audit-event-coverage-matrix.md`.

## Audit UI Capabilities

- Endpoint: `GET /api/v1/admin/audit-logs` uses server-side filtering and pagination. Supported query parameters: `q`, `action`, `actor`, `target`, `targetType`, `organizationId`, `from`, `to`, `page`, `pageSize` (1-100, default 25).
- Persistent mode calls the `search_audit_logs` database function; preview mode applies the same logic in memory.
- Admin UI includes search, event-type, actor, target, organization and date-range filters; page-size selector; previous/next pagination; and an event detail panel with actor, target, operation, timestamp, request id, summary and sanitized metadata.
- Access remains restricted to authenticated administrators in both API and RLS.

## Migration Deployment

- Migrations 001-014 are deployed and confirmed in `supabase_migrations.schema_migrations` on project `yelrofltqtqopilosxqt`.
- Migration `202612200014_transactional_audit.sql` added the transactional and search functions. See `docs/supabase-migration-inventory.md`.
