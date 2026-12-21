# Admin Audit UI Implementation Spec

## Current State (implemented)

- Endpoint: `GET /api/v1/admin/audit-logs` supports server-side search, filtering and pagination.
- Query parameters: `q`, `action`, `actor`, `target`, `targetType`, `organizationId`, `from`, `to`, `page`, `pageSize` (1-100, default 25).
- Response shape: `{ ok, requestId, logs, total, page, pageSize, totalPages }`.
- Persistent mode uses the `search_audit_logs` database function. Preview mode uses the same filter and pagination rules in memory.
- Access is restricted to authenticated admins by middleware and RLS.

## Admin UI

- Search field (summary, action, actor, target, request id).
- Filter fields: event type (exact action), actor email/user id, target id, organization id, from date, to date.
- Page-size selector and previous/next pagination with total count.
- Clicking an event opens a detail panel with operation, timestamp, actor, target, request id, summary and sanitized metadata.
- Clear filters button restores the full list and page 1.
- Metadata is sanitized on the server before it reaches the browser: token-, secret-, password-, document- and content-like keys are removed.

## Data Source

- `audit_logs` table and `GET /api/v1/admin/audit-logs` / `search_audit_logs`.
- Secondary history: `account_status_events`, `organization_status_events`.

## Not Implemented

- CSV export.
- Cursor-based pagination.
