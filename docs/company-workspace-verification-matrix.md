# Company Workspace Verification Matrix

Last updated: 2026-12-20

Legend:
- Complete and demo-tested
- Complete and live-backend-tested
- Functional but not browser-tested
- Partially implemented
- Blocked by infrastructure
- Not implemented

| Area | Route | Backend API | Status | Automated test | Known limitations |
|---|---|---|---|---|---|
| Onboarding | `/company/onboarding` | preview company APIs | Functional but not browser-tested | none | No dedicated browser test |
| Dashboard | `/company/dashboard` | `/api/v1/companies/workspace` | Functional but not browser-tested | none | No dedicated browser test |
| Projects | `/company/projects` | `/api/v1/companies/projects` | Functional but not browser-tested | none | Project list not directly browser-tested |
| Project creation | `/company/projects/new` | `/api/v1/companies/projects` | Functional but not browser-tested | none | Complex form not browser-tested |
| Project editing | `/company/projects/:projectId/edit` | `/api/v1/companies/projects/:id` | Complete and demo-tested | `e2e/company-project-edit.spec.ts` | Demo data only |
| Project status | `/company/projects` | `/api/v1/companies/projects/:id` | Functional but not browser-tested | none | Status transitions not browser-tested |
| Talent discovery | `/company/talent` | `/api/v1/companies/contributors` | Functional but not browser-tested | none | No browser test |
| Contributor profiles | `/company/talent/:uid` | contributor portfolio APIs | Functional but not browser-tested | none | No browser test |
| Contributor invitations | `/company/invitations` | `/api/v1/companies/invitations` | Functional but not browser-tested | none | No browser test |
| Task authoring | `/company/tasks` | `/api/v1/companies/tasks` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts` | Demo data only |
| Task publishing | `/company/tasks` | `/api/v1/companies/tasks/:id` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts` | Demo data only |
| Contributor assignment | `/company/tasks` | `/api/v1/companies/tasks/:id/assign` | Complete and demo-tested | `e2e/company-task-lifecycle.spec.ts`, `e2e/company-contributor-cross-role.spec.ts` | Demo data only |
| Contributor task visibility | `/contributor/tasks` | `/api/v1/contributor/tasks` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only |
| Submissions | `/contributor/tasks/:taskId` | `/api/v1/contributor/tasks/:id/submit` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only; no file uploads |
| Reviews | `/company/quality` | `/api/v1/companies/quality/:id/decision` | Complete and demo-tested | `e2e/company-contributor-cross-role.spec.ts` | Demo preview only; company approval is not final platform QA |
| Datasets | `/company/datasets` | `/api/v1/companies/datasets` | Functional but not browser-tested | none | No browser test |
| Analytics | `/company/analytics` | `/api/v1/companies/analytics` | Functional but not browser-tested | none | No browser test |
| Billing | `/company/billing` | `/api/v1/companies/billing` | Complete and demo-tested | `e2e/company-billing.spec.ts` | Payment provider unconfigured |
| Support | `/company/support` | `/api/v1/companies/support` | Complete and demo-tested | `e2e/company-support.spec.ts`, `e2e/company-admin-support.spec.ts` | Demo data only |
| Organization settings | `/company/settings` | `/api/v1/companies/settings` | Complete and demo-tested | `e2e/company-org-settings.spec.ts` | Demo data only |
| Team management | `/company/team` | `/api/v1/companies/team` | Complete and demo-tested | `e2e/company-org-settings.spec.ts` | Demo data only |
| Notifications | `/company/notifications` | `/api/v1/companies/notifications` | Functional but not browser-tested | none | No browser test |
| Preferences | n/a | n/a | Not implemented | none | No company preferences feature |
