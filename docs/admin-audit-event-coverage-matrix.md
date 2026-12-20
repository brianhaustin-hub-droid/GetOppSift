# Admin Audit Event Coverage Matrix

| Operation | Endpoint | Actor | Target | Event | Transactional | Coverage |
|---|---|---|---|---|---|---|
| Admin role grant | POST /admin/roles/:uid/grant | trusted owner | user | admin_role_granted | no | implemented |
| Admin role revoke | DELETE /admin/roles/:uid | admin | user | admin_role_revoked | no | implemented |
| Account suspend | POST /admin/accounts/:uid/suspend | admin | account | account_suspended | no | implemented |
| Account reactivate | POST /admin/accounts/:uid/reactivate | admin | account | account_reactivated | no | implemented |
| Organization suspend | POST /admin/companies/:orgId/suspend | admin | organization | organization_suspended | no | implemented |
| Organization reactivate | POST /admin/companies/:orgId/reactivate | admin | organization | organization_reactivated | no | implemented |
| Company member role change | PATCH /companies/team/members/:id | owner/admin | member | company_member_updated | no | implemented (preview/persistent) |
| Company member removal | DELETE /companies/team/members/:id | owner/admin | member | company_member_removed | no | implemented (preview/persistent) |
| Ownership transfer | POST /companies/team/members/:id/transfer-ownership | owner | member | company_ownership_transferred | no | implemented (preview/persistent) |
| Assessment status change | PATCH /admin/assessments/:id/status | admin | assessment | admin_assessment_published/archived | no | implemented |
| Assessment grading | POST /admin/assessment-attempts/:id/decision | admin | result | admin_assessment_attempt_reviewed | no | implemented |
| Organization verification status | PATCH /admin/companies/:orgId/status | admin | organization | admin_company_status_updated | no | implemented |
| Company settings update | PATCH /companies/settings | owner/admin | organization | company_settings_updated | no | implemented |
| Task creation | POST /companies/tasks | company | task | company_task_created | no | implemented |

## Missing / Limited

- Transactional audit (audit failure does not roll back operation).
- Actor attribution for backend-only or system-initiated actions.
- Membership status history table (only audit_logs, no dedicated membership events table).
- Audit log search, filtering, pagination.
" instructions">
Create event coverage matrix doc