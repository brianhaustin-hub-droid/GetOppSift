# OppSift Admin Role and Permission Audit

Date: 2026-12-20  
Branch audited: `feature/oppsift-persistent-backend`  
Remote feature HEAD at audit start: `63d88bf`  
Remote main HEAD: `cc5e8ef`  
Supabase project: `yelrofltqtqopilosxqt`

## 1. Scope and method

This audit is additive only. No existing tracked file was modified, renamed or deleted. The audit used repository source, Supabase migrations, existing tests and demo-mode Playwright checks.

Remote history reconciliation:

- `022e276`, `45a6cff` and `cc5e8ef` all exist in repository history.
- `45a6cff` and `022e276` are ancestors of the current feature HEAD.
- The current feature HEAD is `63d88bf`.
- Remote main HEAD is `cc5e8ef`.
- Feature and main diverge from merge base `32db01f`; main is not an ancestor of the feature branch.

## 2. Actual role definitions

Platform account roles (`src/types/platformExtended.ts`):

| Role | Meaning |
| --- | --- |
| `contributor` | Individual contributor account type. |
| `company` | Company account type. |
| `admin` | Platform administrator. Granted only through a `user_roles` row with role `admin`. |

Company team roles (`src/types/platformExtended.ts`):

| Role | Meaning |
| --- | --- |
| `owner` | Full company organization control. |
| `admin` | Company administrator. |
| `project_manager` | Project and task workflow control. |
| `reviewer` | Review and quality operations. |
| `billing_manager` | Billing and invoice visibility. |
| `viewer` | Read-only company workspace access. |

Role resolution (`server/repositories/supabaseIdentityRepository.ts`, `resolveAccountRole`):

- Supabase identity loads `app_users`, `user_roles` and active `organization_members`.
- If `user_roles` contains `admin`, the account resolves to platform role `admin`.
- Otherwise the account resolves from `app_users.account_type` (`contributor` or `company`).
- Preview tokens carry the role directly in the signed token and are rejected in production.

There is no `super_admin`, `platform_admin` or separate operational admin role in the current code. There is only one platform admin role.

## 3. Authentication and authorization layers

### 3.1 Preview authentication

- File: `server/env.ts`
- `isPreviewAuthEnabled()` returns false when `NODE_ENV=production`.
- Preview signing requires a non-placeholder secret of at least 32 characters, or an ephemeral per-boot key outside production.
- `server/middleware/auth.ts` `issueSessionToken()` rejects tokens unless `isPreviewAccount` is true.
- `verifySessionToken()` rejects expired tokens and non-preview tokens.

### 3.2 Production authentication

- File: `server/middleware/supabase-auth.ts`
- Bearer tokens are verified with Supabase Auth.
- Application claims are loaded from trusted database rows, not browser metadata.
- Preview and synthetic rows are rejected with `preview_account_forbidden`.
- Organization selection through `X-OppSift-Organization-Id` is validated against active memberships in `server/services/supabase/membershipContext.ts`.

### 3.3 Authorization middleware

- `requireAuth`: requires a verified session.
- `requireRole(...allowedRoles)`: checks `req.auth.role`.
- `requireCompanyPermission(allowedTeamRoles)`: allows platform admins, or company users with an active organization and allowed team role.

## 4. Access-control matrix

### 4.1 Public area

| Capability | Required role | Read | Create | Update | Delete/archive | API endpoint | Server authorization | RLS policy | Status | Known gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Public browsing | Anonymous / authenticated | Published public content | Not applicable | Not applicable | Not applicable | Frontend routes | Express route availability | Public views, anon revoked on app tables | Implemented | Public views are owner-privileged views; direct table access is blocked. |
| Registration | Anonymous | Not applicable | Account creation | Not applicable | Not applicable | Supabase Auth signup | Auth provider + DB trigger | `handle_new_auth_user` trigger | Implemented | No admin approval gate in current schema. |
| Authentication | Anonymous / authenticated | Session | Session | Not applicable | Logout | `/api/v1/auth/*` | Preview/Supabase auth | Trusted identity lookup | Implemented | Preview auth is disabled in production. |
| Public contributor profiles | Anonymous / authenticated | Published profile fields | Not applicable | Not applicable | Not applicable | Public profile routes | Express + public view | `public_contributor_profiles` view | Implemented | Public view intentionally excludes private fields. |
| Public opportunity listings | Anonymous / authenticated | Published opportunities | Not applicable | Not applicable | Not applicable | Public opportunity routes | Express + RLS | `opportunities_select_published_or_admin` | Implemented | Draft opportunities are admin-only. |
| Contact submissions | Anonymous / authenticated | Own or admin | Own | Server-controlled | Not applicable | Contact routes | Express validation | Contact policies | Implemented | Rate limiting is server-side. |

### 4.2 Contributor area

| Capability | Required role | Read | Create | Update | Delete/archive | API endpoint | Server authorization | RLS policy | Status | Known gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Profile management | contributor | Own profile | Own profile | Own profile | Not supported | `/contributor/profile`, `/contributor/portfolio` | `requireAuth` plus owner checks | `contributor_profiles_*` | Implemented | Privileged fields guarded by trigger. |
| Verification | contributor | Own verification | Start session | Server-controlled | Not supported | `/contributor/verification/*` | `requireAuth` | Verification select owner/admin | Implemented | Provider writes are server-controlled. |
| Assessments | contributor | Published assessments and own attempts/results | Own attempt | Own attempt until submit | Not supported | `/contributor/assessments*` | `requireAuth` | Assessment RLS | Implemented | Direct client writes removed; grading is admin-only. |
| Opportunities | contributor | Published opportunities | Saved opportunities and applications | Saved state | Not supported | `/contributor/opportunities*` | `requireAuth` | Opportunity RLS | Implemented | Application state transitions are server-controlled. |
| Applications | contributor | Own applications | Own application | Server-controlled | Not supported | `/contributor/opportunity-applications` | `requireAuth` | Application RLS | Implemented | No client-side cancellation policy in migrated schema. |
| Projects and assigned tasks | contributor | Assigned projects/tasks | Training completion | Draft/submission | Not supported | `/contributor/projects*`, `/contributor/tasks*` | `requireAuth` plus assignment checks | Project/task RLS | Implemented | Submission review is company/admin controlled. |
| Submissions | contributor | Own submissions | Own submission | Draft only | Not supported | `/contributor/tasks/:id/submit` | `requireAuth` | `task_submissions_select_own_tenant_or_admin` | Implemented | Direct client submission writes removed. |
| Earnings | contributor | Own earnings/payouts | Not supported | Not supported | Not supported | `/contributor/earnings`, `/contributor/payouts` | `requireAuth` | Earnings/payouts RLS | Implemented | Finance calculations are server-side. |
| Notifications | contributor | Recipient notifications | Server-generated | Read flag only | Not supported | `/contributor/notifications*` | `requireAuth` | Notification RLS | Implemented | Content changes are blocked. |
| Support | contributor | Own tickets | Draft/submitted ticket | Server-controlled | Not supported | `/contributor/support*` | `requireAuth` | Support ticket RLS | Implemented | Responses are server-controlled. |
| Preferences | contributor | Own preferences | Own preferences | Own preferences | Not supported | `/contributor/preferences` | `requireAuth` | Preference RLS if applicable | Implemented | Stored in memory in preview mode. |

### 4.3 Company area

| Capability | Required role | Read | Create | Update | Delete/archive | API endpoint | Server authorization | RLS policy | Status | Known gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Organization management | company with owner/admin team role | Own organization | Provision organization | Owner/admin settings | Not supported | `/companies/*` | `requireCompanyPermission(['owner','admin'])` | Organization RLS | Implemented | No role assignment UI/API for company members. |
| Projects | company with owner/admin/project_manager | Tenant projects | Project | Project | Archive/status | `/company/projects*` | `requireCompanyPermission` | `company_projects_select_tenant_or_admin` | Implemented | Status changes are validated server-side. |
| Talent discovery | company with read roles | Tenant-visible contributors | Shortlist/invitation | Shortlist state | Not supported | `/company/talent*` | `requireCompanyPermission` | Profile/project RLS | Implemented | Public profile projection limits fields. |
| Contributor invitations | company with owner/admin/project_manager | Involved invitations | Invitation | Response handling | Not supported | `/company/invitations*` | `requireCompanyPermission` | Invitation RLS | Implemented | Cross-org checks are server-side. |
| Task authoring | company with owner/admin/project_manager | Tenant tasks | Task | Task | Not supported | `/company/tasks*` | `requireCompanyPermission` | Task RLS | Implemented | Direct client task writes are server-controlled. |
| Assignments | company with owner/admin/project_manager | Tenant assignments | Assignment | Assignment state | Not supported | `/company/assignments*` | `requireCompanyPermission` | Assignment RLS | Implemented | Assignment approval is server-controlled. |
| Submissions | company with review roles | Tenant submissions | Review decision | Review decision | Not supported | `/company/submissions*` | `requireCompanyPermission` | Submission RLS | Implemented | Review fields are server-controlled. |
| Quality review | company with reviewer | Tenant QA reviews | QA review | QA decision | Not supported | `/company/quality-reviews*` | `requireCompanyPermission` | QA RLS | Implemented | Self-review is blocked by database constraint. |
| Datasets | company with read roles | Tenant datasets | Dataset | Dataset | Not supported | `/company/datasets*` | `requireCompanyPermission` | Dataset RLS | Implemented | Metadata-only storage in preview mode. |
| Analytics | company with read roles | Tenant analytics | Not supported | Not supported | Not supported | `/company/analytics*` | `requireCompanyPermission` | Aggregated reads | Implemented | Aggregation is server-side. |
| Billing | company with owner/admin/billing_manager | Tenant billing | Not supported | Not supported | Not supported | `/company/billing*` | `requireCompanyPermission` | Invoice RLS | Implemented | Payment provider integration is separate. |
| Team management | company with owner/admin | Tenant members | Invitation | Member role/status | Not supported | `/companies/*` | `requireCompanyPermission(['owner','admin'])` | Membership RLS | Partial | No company role change or suspension endpoint is implemented. |
| Support | company | Own organization tickets | Ticket | Server-controlled | Not supported | Support routes | `requireAuth` | Support RLS | Implemented | Ticket ownership is contributor-based in current schema. |
| Preferences | company | Own preferences | Own preferences | Own preferences | Not supported | `/company/preferences` | `requireAuth` | Preference RLS if applicable | Implemented | Stored in memory in preview mode. |

### 4.4 Administrator area

| Capability | Required role | Read | Create | Update | Delete/archive | API endpoint | Server authorization | RLS policy | Status | Known gaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard | admin | Overview metrics | Not supported | Not supported | Not supported | `/admin/overview` | `requireRole('admin')` | Admin-only aggregates | Implemented | Metrics are server-aggregated in persistent mode. |
| Contributors | admin | Contributor list | Not supported | Not supported | Not supported | `/admin/contributors` | `requireRole('admin')` | `app_users_select_own_or_admin` | Implemented | No admin profile edit or suspension endpoint. |
| Companies | admin | Company list | Not supported | Verification status | Not supported | `/admin/companies`, `/admin/companies/:orgId/status` | `requireRole('admin')` | Organization RLS | Implemented | Only verification status changes are supported. |
| Projects | admin | Project list | Not supported | Status | Not supported | `/admin/projects`, `/admin/projects/:projectId/status` | `requireRole('admin')` | Project RLS | Implemented | No project deletion or archive endpoint. |
| Opportunities | admin | Opportunity list | CSV import | Publication through import | Not supported | `/admin/opportunities`, `/admin/opportunities/import-csv` | `requireRole('admin')` | Opportunity RLS | Implemented | No individual opportunity edit endpoint. |
| Assessments | admin | Assessments and question bank | Assessment, question | Grading decision | Not supported | `/admin/assessments`, `/admin/question-bank`, `/admin/assessment-attempts*` | `requireRole('admin')` | Assessment RLS | Implemented | No assessment delete/archive endpoint. |
| Verification | admin | Verification queue | Decision | Decision | Not supported | `/admin/verifications`, `/admin/verifications/:id/decision` | `requireRole('admin')` | Verification RLS | Implemented | Verification provider status is server-controlled. |
| Finance | admin | Finance overview | Not supported | Not supported | Not supported | `/admin/finance` | `requireRole('admin')` | Financial RLS | Partial | No finance mutation endpoints in admin console. |
| Support | admin | Support tickets | Reply | Status transition | Not supported | `/admin/support-tickets*` | `requireRole('admin')` | Support ticket RLS | Implemented | Ticket ownership model is contributor-based. |
| Disputes | admin | Dispute list | Not supported | Resolution in persistent mode | Not supported | `/admin/disputes` | `requireRole('admin')` | Dispute RLS | Partial | Preview route is read-only. |
| Audit logs | admin | Audit log list | Server-generated | Not supported | Not supported | `/admin/audit-logs` | `requireRole('admin')` | `audit_logs_select_admin` | Implemented | Preview store caps logs at 500 entries. |
| System settings | admin | Settings | Not supported | Update settings | Not supported | `/admin/settings` | `requireRole('admin')` | `platform_settings_select_authenticated` | Implemented | Settings are global; no per-tenant settings. |
| Governance | admin | Settings, audit logs and role inventory | Grant/revoke admin with safeguards | Settings | Not supported | `/admin/settings`, `/admin/audit-logs`, `/admin/roles*` | `requireRole('admin')` | Admin-only RLS | Partial | Role grant requires trusted platform owner authority; permission management remains fixed in code. |

## 5. Backend authorization findings

- All `/admin/*` routes in preview and persistent routers are guarded by `requireAuth` and `requireRole('admin')`.
- Company routes use `requireCompanyPermission`, which allows platform admins and checks company team roles for company accounts.
- Contributor routes rely on `requireAuth` and use the authenticated user's identity for ownership checks.
- Preview authentication cannot be enabled in production because `isPreviewAuthEnabled()` returns false when `NODE_ENV=production`.
- Supabase production identities are loaded from trusted database rows. Browser-supplied metadata is not used for authorization.
- Privileged `app_users` fields are protected by `guard_app_users_privileged_columns`.
- Verified profile fields are protected by `guard_contributor_profile_columns`.

## 6. RLS findings

- RLS is enabled on application tables in `supabase/migrations/202612170002_rls_policies.sql`.
- `is_admin()` checks `public.user_roles` for the current `auth.uid()`.
- `user_roles` has no insert, update or delete policy. Role rows are server-assigned only.
- Contributors can read their own attempts and results; admins can read all.
- Assessment questions are admin-only at base table level. Published content is exposed through a restricted view.
- Contributor profiles are owner/admin only at base table level. Public data is exposed through `public_contributor_profiles`.
- Company records are tenant-scoped through `is_org_member`, `has_org_role` and project/task helper functions.
- Financial records are owner or billing-role scoped, plus admin.
- Audit logs are admin-readable and append-only through a trigger.
- Anonymous access to application tables is revoked.

## 7. Administrative account management capabilities

| Operation | Status |
| --- | --- |
| View users | Implemented and protected through `/admin/contributors` and `/admin/companies`. |
| View existing roles | Implemented. `GET /api/v1/admin/roles` lists users, account type, roles, grant metadata. |
| Assign roles | Implemented with safeguards. `POST /api/v1/admin/roles/:uid/grant` requires a trusted platform owner authority (fail-closed when unconfigured), blocks self-promotion and duplicate grants. |
| Change roles | Implemented as grant/revoke only; no custom permission model. |
| Revoke roles | Implemented. `DELETE /api/v1/admin/roles/:uid` blocks self-revocation and last-administrator removal. |
| Suspend accounts | Not implemented. |
| Reactivate accounts | Not implemented. |
| View organization membership | Implemented for company users through company workspace; admin view is read-only company list. |
| Manage company membership | Partially implemented. Company owner/admin can invite and view members; no role change or removal endpoint exists. |
| View administrative access history | Implemented as audit log read endpoint. |

Privilege escalation assessment:

- A platform admin cannot elevate through the current application API because no role-management endpoint exists.
- A user cannot self-promote through RLS because `user_roles` has no client write policy.
- Privileged `app_users` fields are guarded by database triggers.
- Multiple memberships require explicit selection and validation in persistent mode.
- There is no separation of duties for admin actions: one admin can grade, publish results and change settings.

## 8. Identity, verification and authorization separation

- Authentication: Supabase Auth or preview JWT.
- Account type: `app_users.account_type` (`contributor` or `company`).
- Authorization: platform role from `user_roles` plus company team role from `organization_members`.
- LinkedIn review: separate `contributor_linkedin_verifications` table and select policy.
- Identity verification: separate `contributor_identity_verifications` table and select policy.
- Assessment qualification: assessment attempts and results are separate from identity verification.
- Verification statuses do not automatically change platform role. There is no evidence that verification state grants admin permission.
- Verification writes are server-controlled; clients can only read their own records or admin can read all.

## 9. Audit trail coverage

Operations that currently generate audit events include:

- Company status updates.
- Opportunity CSV import.
- Assessment creation.
- Assessment grading.
- Result publication through grading.
- Project status updates.
- Verification decisions.
- Support replies.
- Settings updates.
- Assessment question creation.

Missing or unverified audit coverage:

- Permission changes (custom permissions not implemented; fixed model documented).
- Role assignment rejection events are recorded; successful events recorded for grant/revoke.
- Account suspension or reactivation.
- Company membership role changes.
- Contributor access changes.
- Verification status changes outside the decision endpoint.
- Finance mutations.
- Dispute resolution in preview mode.
- Authentication events and failed authorization attempts.

## 10. Test evidence

Executed for this audit:

- `bun run lint`: passed.
- `bun run build`: passed.
- `bun run test`: passed.
- New Playwright file `e2e/admin-governance-access-audit.spec.ts`: 6 passed, 1 skipped on Chromium and on mobile in local demo mode.
- Existing security boundary tests remain available.

The skipped test is the cross-organization header selection case. Preview company sessions use one fixed organization, so that path cannot be exercised in demo mode. Persistent-mode behavior is implemented in `server/services/supabase/membershipContext.ts`.

CI note: the Playwright workflow runs `bun run test:e2e`, which discovers all files in `e2e`. The new governance file is therefore discoverable without configuration changes. The Supabase database validation workflow runs only on specific branches and paths; it is not configured for this feature branch, so no GitHub Actions database validation run is claimed.