# Admin Audit Event Coverage Matrix

| Operation | Endpoint | Actor | Target | Event | Transactional | Coverage |
|---|---|---|---|---|---|---|
| Admin role grant | POST /admin/roles/:uid/grant | trusted owner | user | admin_role_granted | yes | implemented |
| Admin role revoke | DELETE /admin/roles/:uid | admin | user | admin_role_revoked | yes | implemented |
| Account suspend | POST /admin/accounts/:uid/suspend | admin | account | account_suspended | yes | implemented |
| Account reactivate | POST /admin/accounts/:uid/reactivate | admin | account | account_reactivated | yes | implemented |
| Organization suspend | POST /admin/companies/:orgId/suspend | admin | organization | organization_suspended | yes | implemented |
| Organization reactivate | POST /admin/companies/:orgId/reactivate | admin | organization | organization_reactivated | yes | implemented |
| Company member role change | PATCH /companies/team/members/:id | owner/admin | member | company_member_updated | yes | implemented (preview/persistent) |
| Company member removal | DELETE /companies/team/members/:id | owner/admin | member | company_member_removed | yes | implemented (preview/persistent) |
| Ownership transfer | POST /companies/team/members/:id/transfer-ownership | owner | member | company_ownership_transferred | yes | implemented (preview/persistent) |
| Assessment status change | PATCH /admin/assessments/:id/status | admin | assessment | admin_assessment_published/archived | yes | implemented |
| Assessment grading / result publication | PATCH /admin/assessment-attempts/:id/grade | admin | result | admin_assessment_attempt_reviewed | yes | implemented |
| Verification decision | POST /admin/verifications/:id/decision | admin | contributor/organization | admin_verification_decision | yes | implemented |
| Organization verification status | PATCH /admin/companies/:orgId/status | admin | organization | admin_company_status_updated | yes | implemented |
| Payout status review | PATCH /admin/payouts/:id | admin | payout | admin_payout_status_updated | yes | implemented |
| Dispute decision | PATCH /admin/disputes/:id | admin | dispute | admin_dispute_updated | yes | implemented |
| Company settings update | PATCH /companies/settings | owner/admin | organization | company_settings_updated | no | implemented |
| Task creation | POST /companies/tasks | company | task | company_task_created | no | implemented |
| Contributor profile update | PUT /contributor/profile | contributor | profile | contributor_profile_updated | no | implemented |
| Opportunity application | POST /contributor/opportunities/:id/applications | contributor | opportunity | opportunity_application_submitted | no | implemented |
| Company onboarding / project / dataset / QA updates | company routes | company | org/project/dataset/review | company_* events | no | implemented |
| Support reply / status | admin/company support routes | admin/company | support_ticket | admin_support_* / company_support_* | no | implemented |
| Admin platform settings | PUT /admin/settings | admin | platform_settings | admin_settings_updated | no | implemented |
| Contact review | PATCH /admin/contact-submissions/:id | admin | contact_submission | admin_contact_submission_* | no | implemented |
| Opportunity authoring / import | admin opportunity routes | admin | opportunity | admin_opportunity_* | no | implemented |
| Rejected governance attempts | governance routes | admin/owner | user/account/org/role/member | *_rejected | no | implemented (state unchanged) |

## Rules

- Critical state-changing security operations commit the business change and the mandatory audit event in one transaction through `audited_mutation`.
- Rejected attempts and low-risk informational events stay fire-and-forget. They do not change the protected business state, so their audit failure must not crash an otherwise valid informational response.
- Actor attribution for system-initiated actions remains best-effort; backend-initiated admin actions pass the admin user id.

## Remaining Limits

- Membership changes do not have a separate append-only history table; they are recorded in `audit_logs`.
- No CSV export of audit logs.
- `search_audit_logs` returns `total_count` with the row set; a page far beyond the end returns no rows and no total. The UI clamps pages to valid range.
