# OppSift Persistent API — Chunk 5 Additions

All routes below are under `/api/v1`. They require `Authorization: Bearer <Supabase access token>`. Preview tokens fall through to the legacy preview routes and do not reach these handlers.

Response conventions follow the existing API: success responses include `ok: true` and `requestId`; errors return `{ ok: false, requestId, error: { code, message } }`. Sensitive changes write `audit_logs`.

## Admin Part 5 routes (trusted `admin` role)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/part5/workspace` | Full persistent Part 5 workspace; seeds default planning/demo templates only when missing |
| POST | `/admin/part5/reset-demo` | Restore synthetic demo pilot and watermarked deliverables; non-demo pilots untouched |
| POST | `/admin/part5/discovery/interviews` | Create discovery interview |
| POST | `/admin/part5/discovery/evidence` | Create validation evidence |
| PATCH | `/admin/part5/discovery/evidence/:id` | Update evidence with documentation gate |
| POST | `/admin/part5/crm/organizations` | Create CRM organization |
| POST | `/admin/part5/crm/contacts` | Add organization contact |
| GET/POST | `/admin/part5/crm/notes` | List/create CRM notes and findings |
| POST | `/admin/part5/crm/opportunities` | Create pipeline opportunity |
| PATCH | `/admin/part5/crm/opportunities/:id` | Update stage, outcome, value, next action |
| POST | `/admin/part5/crm/followups` | Add follow-up reminder |
| PATCH | `/admin/part5/crm/followups/:id` | Complete/edit follow-up |
| POST | `/admin/part5/managed-pilots` | Create pilot plan |
| GET | `/admin/part5/managed-pilots/:pilotId` | Pilot record + milestones, contributors, risks, feedback, reviews |
| PATCH | `/admin/part5/managed-pilots/:pilotId` | Update pilot; stage must move by one |
| POST/PATCH | `/admin/part5/managed-pilots/:pilotId/milestones[/:milestoneId]` | Create/update milestone |
| POST/DELETE | `/admin/part5/managed-pilots/:pilotId/contributors[/:contributorId]` | Assign/remove contributor |
| POST/PATCH | `/admin/part5/managed-pilots/:pilotId/risks[/:riskId]` | Create/update risk or blocker |
| POST | `/admin/part5/managed-pilots/:pilotId/feedback` | Record customer feedback |
| POST | `/admin/part5/managed-pilots/:pilotId/reviews` | Record submitted/approved/changes_requested/closed review |
| POST | `/admin/part5/commercial/quotations` | Create draft quotation with server financial calculation |
| PATCH | `/admin/part5/commercial/quotations/:id` | Edit quotation and legal checklist; new version snapshot |
| POST | `/admin/part5/commercial/quotations/:id/approve` | Approve after legal checklist; creator blocked |
| GET | `/admin/part5/commercial/quotations/:id/versions` | Version snapshots |
| PUT | `/admin/part5/financial-scenarios/:scenarioId` | Save hypothetical scenario assumptions |
| GET/POST | `/admin/part5/funding-readiness` | List/create funding readiness assessment |
| PATCH | `/admin/part5/funding-readiness/:id` | Update checklist/status; independent approval |
| PATCH | `/admin/part5/enterprise-readiness/:id` | Update readiness item |
| POST | `/admin/part5/enterprise-readiness/:readinessId/remediation-tasks` | Add remediation task |
| PATCH | `/admin/part5/remediation-tasks/:id` | Update remediation task |
| POST | `/admin/part5/enterprise-readiness/:readinessId/reviews` | Record internal readiness review |
| GET | `/admin/part5/readiness-lifecycle` | List remediation tasks and readiness reviews |
| PATCH | `/admin/part5/data-room/:id` | Update governance document status/notes |
| PATCH | `/admin/part5/pitch-deck/:id` | Update pitch section |
| POST | `/admin/part5/evidence-claims` | Add evidence claim |
| POST | `/admin/part5/investors` | Add investor pipeline record |
| PATCH | `/admin/part5/investors/:id` | Update investor record |

## Other admin routes (trusted `admin` role)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/roles` | List users with trusted admin status |
| POST | `/admin/roles/:uid/grant` | Grant admin role; self-grant blocked |
| DELETE | `/admin/roles/:uid` | Revoke admin role; self-revoke blocked |
| PATCH | `/admin/assessments/:id/status` | Publish/archive assessment |
| POST | `/admin/assessment-attempts/:attemptId/decision` | Review written result; self-review blocked |
| POST | `/admin/opportunities` | Create single draft opportunity |
| PATCH | `/admin/opportunities/:id` | Edit non-archived opportunity |
| POST | `/admin/opportunities/:id/status` | Publish/archive/reopen with valid transitions |
| PATCH | `/admin/payouts/:id/status` | Operational payout review; `paid` returns `payment_provider_unconfigured` |
| PATCH | `/admin/disputes/:id` | Investigate/resolve/close dispute |
| PATCH | `/admin/support-tickets/:id/status` | Move support ticket to in_review/resolved |

## Company routes (trusted active membership; role checked per route)

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/companies/tasks/batches` | Create task batch |
| PATCH | `/companies/tasks/batches/:batchId` | Edit batch or advance status |
| GET | `/companies/tasks` | List tasks for the caller's organization only |
| POST | `/companies/tasks` | Create draft task |
| PATCH | `/companies/tasks/:taskId` | Edit/publish/archive task |
| POST | `/companies/tasks/:taskId/assign` | Assign published task to contributor |
| GET/POST | `/companies/support` | List/create company support tickets |
| POST | `/companies/support/:ticketId/replies` | Company reply |
| PATCH | `/companies/settings` | Organization configuration |
| PATCH | `/companies/team/members/:memberId` | Role/suspend changes; self-change blocked |
| POST | `/companies/team/invitations/:invitationId/revoke` | Revoke pending invitation |
| POST | `/companies/team/invitations/:invitationId/accept` | Accept invitation (authenticated user, email must match) |
| PATCH | `/companies/billing/settings` | Billing contact/currency/invoice metadata defaults |
| PATCH | `/companies/invoices/:invoiceId/metadata` | Metadata only; amount/status unchanged |

## Public route

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/demonstrations` | Persistent synthetic demo pilot and deliverables when present; falls back to built-in synthetic catalogue. Never returns private CRM or financial data. |
