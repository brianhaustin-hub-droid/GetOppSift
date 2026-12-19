# OppSift Part 7 Chunk 5 — Remaining Persistent Backend Integration Map

Date: 2026-12-19

Branch: `feature/oppsift-persistent-backend` (continuation of `feature/oppsift-frontend-auth` at `15cbafc`; includes Chunk 4 commits `408145e` and `2708b8b`).

Commits added in this chunk: see `git log --oneline 2708b8b..HEAD`.

## 1. Existing project and migration status

- Existing Supabase project only: `yelrofltqtqopilosxqt` (display name `GetOppSift`). No second project, no URL or credential replacement, no database reset or seed.
- Remote history verified before and after this chunk: `202612170001` through `202612170004`, `202612190005`, `202612190006` were already applied. They were not reapplied.
- One additive migration was added: `202612190007_chunk5_workflows.sql`.
- It was reviewed and previewed with `supabase db push --dry-run --remote yelrofltqtqopilosxqt`, then applied with pinned CLI `3.7.0` using `db push --yes --remote`. No `--include-all`, `--include-seed`, repair or force option was used.
- `supabase migration list --remote` now matches all seven local migrations.

### Migration 007 summary

- Added columns for organization settings/billing settings, invoice metadata, company support ownership, task publishing, pilot lifecycle approval/closure, quotation financial summaries/version/approval, hypothetical scenario labels, dispute resolution and assessment review attribution.
- Added tables: `crm_notes`, `managed_pilot_milestones`, `managed_pilot_contributors`, `managed_pilot_risks`, `managed_pilot_feedback`, `managed_pilot_reviews`, `quotation_versions`, `funding_readiness_reviews`, `readiness_remediation_tasks`, `readiness_reviews`, `demo_sample_deliverables`.
- Added atomic service-role function `accept_organization_invitation(uuid, uuid, text)`; public/anon/authenticated execution is revoked.
- All new tables enable RLS, allow admin SELECT only, and grant writes to `service_role` only. No existing RLS policy was weakened.
- Demo deliverables carry a database check that `is_synthetic = true` and the synthetic watermark.

## 2. Architecture and server-side controls

- `server/repositories/supabasePart5Repository.ts` — persistent Part 5 commercial/CRM/discovery/pilot/quotation/scenario/readiness/demo operations.
- `server/repositories/supabaseCompanyAdminRepository.ts` — persistent company task/support/settings/team/billing-metadata and admin role/assessment/opportunity/payout/dispute/support-status operations.
- `server/api/v1/chunk5Router.ts` — Supabase-session routes mounted before Chunk 4 persistent routes and before legacy preview routes.
- `server/api/v1/router.ts` — mounts the new router. Preview sessions fall through unchanged to the legacy in-memory routes.
- `server/createApp.ts` — public `/api/demonstrations` reads persistent synthetic demonstration rows when present, with the built-in synthetic fallback.
- `src/pages/company/CompanyProjectsPages.tsx` — task batch/task authoring and publish/archive controls.
- `src/pages/company/CompanyOperationsPages.tsx` — company support tickets/replies, organization settings, team role/suspend/revoke/accept controls and billing metadata settings.
- `src/pages/admin/AdminGovernancePages.tsx` — role assignment list/grant/revoke, dispute status controls and support ticket status controls.
- `src/pages/admin/AdminAssessmentsOppsPages.tsx` — assessment publish/archive, single-opportunity creation and publish/archive controls.
- `src/types/platformExtended.ts` and `server/repositories/supabasePlatformRepository.ts` — add optional organization settings and dispute resolution fields.

Controls enforced by Express (Supabase secret key is used only after these checks):

- Every new route requires a verified Supabase token (`authSource === 'supabase'`). Preview tokens never reach these routes.
- All `/admin/part5/*` and new `/admin/*` routes require the trusted database `admin` role. Browser roles, organization IDs and metadata are ignored.
- Company routes derive the organization from trusted membership rows. Cross-organization task, project, support, invite and invoice access is denied or returns no rows.
- Contributor-owned records use the verified `uid`. Company support reads only the caller's organization tickets plus own tickets.
- Pilot stages advance one step at a time and cannot be edited after closure. Amendment approvals and quotation approvals block the creator (`separation_of_duties`). Pilot closeout requires stage 12 and a summary.
- Quotations are calculated on the server (hourly, per-task, fixed; direct cost, overhead, KYC, payment fee, infra, gross profit, margin floor). Client-supplied totals are ignored. Each create/edit/approval writes a version snapshot.
- Financial scenarios are always `is_hypothetical = true` and labelled `planning_projection` or `hypothetical_scenario`. Use-of-funds percentages must sum to 100; values are non-negative. No actual revenue or traction is invented.
- Funding readiness and readiness reviews record internal planning/approval history only. They do not claim certifications or compliance approvals.
- Payouts cannot be set to `paid` without an approved payment provider; the API returns `409 payment_provider_unconfigured`. Only operational status transitions with a note are allowed.
- Disputes require resolution notes before `resolved` or `closed`; terminal transitions are rejected.
- Assessment publish requires at least one question; review decisions release a result only from `submitted`/`under_evaluation`, block self-review, and record the reviewer.
- Admin role changes block self-grant and self-revoke. Team member changes block self-demotion/suspension and protect the last active owner.
- Mutations write append-only `audit_logs` rows.
- Team invitation acceptance runs in one database function and checks pending state, lower-case email match, no existing membership, then creates the membership, marks the invitation accepted and updates `app_users.account_type`.

## 3. Screen/workflow matrix

The “Tested” column distinguishes live API workflow coverage from browser UI verification. No browser click-through of every screen was performed. The `/login` page was loaded in the preview in Chunk 4; Chunk 5 UI additions compile and build but were not manually clicked through.

### 3.1 Public and authentication

| Area | Screen/workflow | Backend endpoint | Database table | Persistent? | Tested? |
| --- | --- | --- | --- | --- | --- |
| Auth | Email/password login, verification, reset | Supabase Auth + `/api/v1/auth/me` | `auth.users`, `app_users` | Yes | Default + live auth tests |
| Auth | Google OAuth | Supabase `signInWithOAuth` | — | Blocked by missing Google provider credentials | Not enabled; no OAuth test |
| Public demo | `/demonstrations` and public demonstration payload | `GET /api/demonstrations` | `managed_pilots`, `demo_sample_deliverables` | Yes | Yes (live test checks synthetic banner/pilot) |
| Public opportunities | `/opportunities` | `GET /api/opportunities` | `opportunities` | Yes when published rows exist | Chunk 4 |
| Public portfolio | `/talent/:slug` | `GET /api/v1/portfolios/public/:slug` | `contributor_profiles`, `contributor_skills` | Yes | Chunk 4 |
| Contact/marketing | Static pages and `/api/contact` | Existing Express route | In-memory enquiry buffer | No (not customer workflow) | Existing tests |

### 3.2 Administrator — Part 5 commercial and discovery

| Area | Screen/workflow | Backend endpoint | Database table | Persistent? | Tested? |
| --- | --- | --- | --- | --- | --- |
| Part 5 workspace | All Part 5 admin screens load workspace | `GET /api/v1/admin/part5/workspace` | Part 5 tables below | Yes; lazily seeds honest zero-baseline/default templates and synthetic demo rows | Yes (live test) |
| Demo | Reset synthetic demo | `POST /api/v1/admin/part5/reset-demo` | `managed_pilots`, `demo_sample_deliverables` | Yes; only deletes/recreates synthetic demo rows, never non-demo pilots | Yes (live test) |
| Discovery | Log interview | `POST /api/v1/admin/part5/discovery/interviews` | `customer_interviews` | Yes | Yes (live test) |
| Discovery | Add evidence | `POST /api/v1/admin/part5/discovery/evidence` | `validation_evidence` | Yes | Yes (live test) |
| Discovery | Advance/update evidence with documentation gate | `PATCH /api/v1/admin/part5/discovery/evidence/:id` | `validation_evidence` | Yes | Yes (invalid + valid tested) |
| CRM | Create organization | `POST /api/v1/admin/part5/crm/organizations` | `crm_organizations` | Yes | Yes (live test) |
| CRM | Add contact | `POST /api/v1/admin/part5/crm/contacts` | `crm_contacts` | Yes (API; no UI form) | Yes (live test) |
| CRM | Add internal note/finding/history | `POST /api/v1/admin/part5/crm/notes`, `GET .../notes` | `crm_notes` | Yes (API; no UI form) | Yes (live test) |
| CRM | Create opportunity and advance stage | `POST /api/v1/admin/part5/crm/opportunities`, `PATCH .../:id` | `crm_opportunities` | Yes | Yes (valid + invalid stage) |
| CRM | Follow-up reminder + complete | `POST /api/v1/admin/part5/crm/followups`, `PATCH .../:id` | `crm_follow_ups` | Yes (complete API; UI shows list only) | Yes (live test) |
| Pilot | Create/edit planning record | `POST /api/v1/admin/part5/managed-pilots`, `PATCH .../:pilotId` | `managed_pilots` | Yes | Yes (live test) |
| Pilot | Read full lifecycle | `GET /api/v1/admin/part5/managed-pilots/:pilotId` | Pilot lifecycle tables | Yes | Yes (live test) |
| Pilot | Milestones/deliverables | `POST/PATCH .../milestones` | `managed_pilot_milestones` | Yes (API; no UI controls) | Yes (create tested) |
| Pilot | Contributor assignments | `POST/DELETE .../contributors` | `managed_pilot_contributors` | Yes (API; no UI controls) | Yes (assign + read tested) |
| Pilot | Risks/blockers/issues | `POST/PATCH .../risks` | `managed_pilot_risks` | Yes (API; no UI controls) | Yes (create tested) |
| Pilot | Customer feedback | `POST .../feedback` | `managed_pilot_feedback` | Yes (API; no UI controls) | Yes (create tested) |
| Pilot | Review, approval, separation of duties, closeout | `POST .../reviews` | `managed_pilot_reviews`, `managed_pilots` | Yes (API; UI only has stage/notes/reset) | Yes (self-approval denied, approval, closure tested) |
| Quotation | Draft/create with server financials | `POST /api/v1/admin/part5/commercial/quotations` | `commercial_quotations`, `quotation_versions` | Yes | Yes (margin math, snapshot) |
| Quotation | Edit and legal checklist | `PATCH .../commercial/quotations/:id` | `commercial_quotations`, `quotation_versions` | Yes | Yes (version increment) |
| Quotation | Approve with legal checklist + separation | `POST .../commercial/quotations/:id/approve` | `commercial_quotations`, `quotation_versions` | Yes (API; no approval UI button) | Yes (self-approval denied, approval) |
| Quotation | Version history | `GET .../commercial/quotations/:id/versions` | `quotation_versions` | Yes | Yes |
| Scenario | Edit scenario assumptions and comparison source | `PUT /api/v1/admin/part5/financial-scenarios/:scenarioId` | `financial_scenarios` | Yes; all rows marked hypothetical | Yes (invalid sum + valid save) |
| Funding | Create/update funding readiness assessment and checklist | `GET/POST /api/v1/admin/part5/funding-readiness`, `PATCH .../:id` | `funding_readiness_reviews` | Yes (API; no UI form) | Yes (separation + approval) |
| Readiness | Update enterprise readiness status/summary | `PATCH /api/v1/admin/part5/enterprise-readiness/:id` | `enterprise_readiness` | Yes | Existing UI wired; live test exercises workspace |
| Readiness | Remediation tasks | `POST .../remediation-tasks`, `PATCH .../remediation-tasks/:id` | `readiness_remediation_tasks` | Yes (API; no UI form) | Yes (completion terminal guard) |
| Readiness | Review/approval history | `POST .../reviews`, `GET .../readiness-lifecycle` | `readiness_reviews` | Yes (API; no UI form) | Yes (recorded; internal only) |
| Data room | Update governance document status/notes | `PATCH /api/v1/admin/part5/data-room/:id` | `governance_documents` | Yes | Existing UI wired |
| Pitch deck | Update section narrative | `PATCH /api/v1/admin/part5/pitch-deck/:id` | `pitch_deck_sections` | Yes | Existing UI wired |
| Evidence | Add evidence claim | `POST /api/v1/admin/part5/evidence-claims` | `evidence_claims` | Yes | Yes (live test) |
| Investors | Add/update investor pipeline record | `POST/PATCH /api/v1/admin/part5/investors` | `investor_pipeline` | Yes | Yes (live test) |

### 3.3 Administrator — remaining workflows

| Area | Screen/workflow | Backend endpoint | Database table | Persistent? | Tested? |
| --- | --- | --- | --- | --- | --- |
| Roles | List users/admin status | `GET /api/v1/admin/roles` | `app_users`, `user_roles` | Yes | Yes (screen wired) |
| Roles | Grant/revoke admin with self-change block | `POST /api/v1/admin/roles/:uid/grant`, `DELETE /api/v1/admin/roles/:uid` | `user_roles`, `audit_logs` | Yes | Yes (grant/revoke/self denied) |
| Assessments | Publish/archive with question requirement | `PATCH /api/v1/admin/assessments/:id/status` | `assessments` | Yes | Yes (publish + invalid transition) |
| Assessments | Review written assessment result | `POST /api/v1/admin/assessment-attempts/:attemptId/decision` | `assessment_results`, `assessment_attempts`, `audit_logs` | Yes (API; grading queue screen remains empty state) | Yes (under_evaluation -> passed, repeat denied) |
| Opportunities | Create single draft | `POST /api/v1/admin/opportunities` | `opportunities` | Yes | Yes (duplicate denied) |
| Opportunities | Edit draft/pending | `PATCH /api/v1/admin/opportunities/:id` | `opportunities` | Yes | Yes (edit + archived edit denied) |
| Opportunities | Publish/archive/reopen transitions | `POST /api/v1/admin/opportunities/:id/status` | `opportunities` | Yes | Yes (draft->published->archived, invalid denied) |
| Payouts | Review operational payout status with note | `PATCH /api/v1/admin/payouts/:id/status` | `payouts`, `audit_logs` | Yes; `paid` blocked until provider confirms | Yes (paid denied, on_hold allowed) |
| Disputes | Investigate/resolve/close with notes | `PATCH /api/v1/admin/disputes/:id` | `disputes`, `audit_logs` | Yes | Yes (notes gate + terminal guard) |
| Support | Change support ticket status | `PATCH /api/v1/admin/support-tickets/:id/status` | `support_tickets`, `audit_logs` | Yes | Yes (transition guards) |
| Finance/verifications/settings/overview | Existing Chunk 4 admin screens | Chunk 4 routes | Existing tables | Yes | Chunk 4 |

### 3.4 Company workspace

| Area | Screen/workflow | Backend endpoint | Database table | Persistent? | Tested? |
| --- | --- | --- | --- | --- | --- |
| Tasks | Create/edit task batch and change status | `POST /api/v1/companies/tasks/batches`, `PATCH .../batches/:batchId` | `task_batches` | Yes | Yes (cross-tenant denied, invalid transition denied) |
| Tasks | List company tasks | `GET /api/v1/companies/tasks` | `tasks` | Yes | Yes (other company sees no rows) |
| Tasks | Author draft task | `POST /api/v1/companies/tasks` | `tasks` | Yes | Yes |
| Tasks | Edit/publish/archive task | `PATCH /api/v1/companies/tasks/:taskId` | `tasks` | Yes | Yes (cross-tenant edit denied, archived edit denied) |
| Tasks | Assign published task to contributor | `POST /api/v1/companies/tasks/:taskId/assign` | `task_assignments` | Yes | Yes (draft assignment denied; contributor sees task) |
| Support | List/create company support ticket | `GET/POST /api/v1/companies/support` | `support_tickets` | Yes | Yes (other company cannot see) |
| Support | Company reply | `POST /api/v1/companies/support/:ticketId/replies` | `support_tickets` | Yes | Yes (cross-tenant reply 404) |
| Settings | Organization configuration | `PATCH /api/v1/companies/settings` | `organizations.settings`, organization fields | Yes | Yes (live test) |
| Team | Change member role / suspend / reactivate | `PATCH /api/v1/companies/team/members/:memberId` | `organization_members` | Yes | Yes (role change, self-change denied) |
| Team | Revoke pending invitation | `POST /api/v1/companies/team/invitations/:invitationId/revoke` | `organization_invitations` | Yes | Yes (cross-tenant 404, revoke works) |
| Team | Accept invitation | `POST /api/v1/companies/team/invitations/:invitationId/accept` | `organization_invitations`, `organization_members`, `app_users` | Yes; atomic DB function | Yes (email match, membership, `/auth/me` role) |
| Billing | Billing settings and invoice metadata defaults | `PATCH /api/v1/companies/billing/settings` | `organizations.billing_settings` | Yes; no payment processing | Yes (tenant isolation) |
| Billing | Update invoice metadata only | `PATCH /api/v1/companies/invoices/:invoiceId/metadata` | `invoices.metadata` | Yes; amount/status never changed | Endpoint implemented; not in live test |
| Projects/data/QA/talent | Existing Chunk 4 company workflows | Chunk 4 routes | Existing tables | Yes | Chunk 4 |

### 3.5 Contributor workspace

No new contributor screens were added in Chunk 5. Existing contributor workflows remain connected from Chunk 4. Task assignment from company authoring is visible through `GET /api/v1/contributor/tasks` and was exercised in the Chunk 5 live test.

## 4. Results by implementation status

### 1. Fully implemented and tested (backend + live workflow)
- CRM organizations, contacts, notes, opportunities and follow-ups.
- Discovery interviews and validation evidence documentation gate.
- Managed pilot lifecycle: stage guard, milestones, assignments, risks, feedback, independent approval, closeout guard and history.
- Commercial quotations: server financials, legal checklist, version history, independent approval.
- Hypothetical financial scenarios with validation; funding readiness assessment with independent approval; readiness remediation and review history.
- Demo Studio persistent synthetic demo pilot/deliverables and public synthetic payload; reset only touches synthetic demo rows.
- Company task batches/tasks authoring, publish/archive, assignment and tenant isolation.
- Company support tickets/replies, organization settings, team role/suspend, invitation revoke/accept, billing settings.
- Admin role grant/revoke with separation of duties.
- Assessment publish/archive and written attempt review decision.
- Single opportunity create/edit/publish/archive.
- Payout operational status review with `paid` blocked; dispute resolution; support ticket status.
- Migration 007 remote apply and schema history.

### 2. Implemented but not fully tested
- `PATCH /api/v1/companies/invoices/:invoiceId/metadata` is implemented and typechecked, but not in the live test suite.
- Existing Part 5 UI actions (financial scenario autosave, data-room status, pitch deck save, investor creation) are wired to persistent routes and some are exercised through API tests, but no browser click-through was done.
- Admin/support/dispute status controls in the UI compile and build; they were not clicked in a browser.

### 3. Partially implemented
- Several new lifecycle APIs have no dedicated UI controls yet: CRM contacts/notes, follow-up completion, pilot milestones/contributors/risks/feedback/review approval, quotation approval/version viewer, funding readiness assessments, remediation tasks and readiness reviews, and assessment grading queue decisions. The screens render the persistent workspace and existing UI actions work, but these extra actions are API-only.
- Admin role screen shows assignments and role changes, not a full permission editor.
- Company project task screen supports batch/task create, publish, archive; it does not yet offer task assignment from the UI (API is available).
- Invoice metadata UI is not added; endpoint exists.

### 4. Still using in-memory data
- Development preview sessions intentionally keep using the legacy in-memory stores (including Part 5 preview routes and the Part 5 demo store) when no Supabase session is active.
- Public `/api/contact` enquiry buffer is in-memory, as before.
- Static marketing content is not database-backed.

### 5. Blocked by manual configuration
- Google OAuth: Google is disabled in Supabase Auth and no Google client ID/secret exists in the environment. Required redirect URI: `https://yelrofltqtqopilosxqt.supabase.co/auth/v1/callback`. Add credentials only in Supabase Dashboard → Authentication → Providers → Google, then set Site URL/redirect URLs and test a real OAuth sign-in.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are still absent from project secrets. Vite has a documented, validated fallback to the public server URL/publishable key; save the actual VITE names as project secrets so production relies on explicit configuration.
- Payment processing/payout rails remain disabled. Payouts cannot be marked `paid`; invoices cannot be generated or marked paid. No balances are fabricated.
- Cloud file storage is not activated; datasets and data room/docs store metadata only.
- External identity verification provider remains unconfigured; identity submissions are manual review.
- Hosted pgTAP execution remains deferred under the existing safety note.

### 6. Not implemented
- Real payment collection, contributor payout disbursement, KYC provider integration, production file/object storage and transactional email provider.
- External SSO/OIDC beyond Supabase email/password; Google OAuth blocked as above.
- Automatic customer outreach/email sends from CRM (intentionally manual-only).
- Full 224-route browser end-to-end automation.

## 5. Verification performed

- `bun run lint` — passed.
- Live Chunk 5 suite: `OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1 NODE_ENV=test node --import tsx --test tests/chunk5-workflows.test.ts` — 4 tests, 4 passed, 0 failed, 0 skipped. It uses temporary synthetic `.invalid` users and cleans only records created during the run. Post-test count check showed 0 rows in all touched tables and 0 synthetic auth users.
- Default tests, production build, readiness check and bundle secret scan results are recorded in the final report.
- Browser-level testing was limited to prior `/login` load; the new UI controls were not manually clicked through. The full 224-route catalogue was not browser-tested.

## 6. Branch and integration discipline

- Branch: `feature/oppsift-persistent-backend`.
- Parent: `feature/oppsift-frontend-auth` (`15cbafc`), with Chunk 4 commits `408145e`, `2708b8b` already present before this chunk.
- No branches were merged and no force-push was used.
- No files outside this project folder were touched.
- The branch is ready for review after the final checks pass. It depends on Chunk 4 commits and migration `202612190007_chunk5_workflows.sql` being present on the target database.
