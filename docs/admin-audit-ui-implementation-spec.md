# Admin Audit UI Implementation Spec

## Current State

- Endpoint: `GET /api/v1/admin/audit-logs` returns up to 500 logs, newest first.
- No search, filtering, pagination or detail view implemented.
- Access restricted to admins via RLS and route guard.

## Proposed Future UI (not implemented)

- Search by summary/action.
- Filter by actor, target, action, date range.
- Pagination (cursor-based on created_at).
- Event detail panel showing metadata.
- Export (CSV) for authorized admins.

## Data Source

- `audit_logs` table and `GET /api/v1/admin/audit-logs`.
- Secondary history: `account_status_events`, `organization_status_events`.

## Constraints

- Do not modify existing UI in this phase.
- Any UI change requires backend pagination support (not yet implemented).
" instructions">
Create audit UI spec doc