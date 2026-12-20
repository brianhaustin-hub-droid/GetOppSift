# Admin Workspace Verification Matrix

Last updated: 2026-12-20

Legend:
- Complete and demo-tested
- Complete and live-backend-tested
- Functional but not browser-tested
- Partially implemented
- Blocked by infrastructure
- Not implemented

Demo mode uses the in-memory development preview server. Preview state resets
when the development server restarts. It is not durable database persistence.

| Area | Route | Backend API | Status | Automated test | Known limitations |
|---|---|---|---|---|---|
| Admin dashboard | `/admin` | `/api/v1/admin/overview` | Complete and demo-tested | `e2e/admin-support.spec.ts` | Demo mode only. |
| Assessment governance | `/admin/assessments` | `GET /api/v1/admin/assessments`, `POST /api/v1/admin/assessments`, `PATCH /api/v1/admin/assessments/:id/status` | Complete and demo-tested | `e2e/admin-assessment-grading.spec.ts` | Demo mode only. |
| Assessment builder | `/admin/assessment-builder` | `POST /api/v1/admin/assessments` | Complete and demo-tested | `e2e/admin-assessment-question-bank.spec.ts` | Demo mode only. |
| Question bank | `/admin/question-bank` | `GET /api/v1/admin/assessments`, `POST /api/v1/admin/question-bank` | Complete and demo-tested | `e2e/admin-assessment-question-bank.spec.ts` | Demo mode only. |
| Grading queue | `/admin/assessment-reviews` | `GET /api/v1/admin/assessment-attempts`, `GET /api/v1/admin/assessment-attempts/:id`, `PATCH /api/v1/admin/assessment-attempts/:id/grade` | Complete and demo-tested | `e2e/admin-assessment-grading.spec.ts` | Demo mode only. |
| Contributor result visibility | `/contributor/assessments` | `GET /api/v1/contributor/assessments`, `GET /api/v1/contributor/assessment-results` | Complete and demo-tested | `e2e/admin-assessment-grading.spec.ts` | Demo mode only. |
| Finance | `/admin/finance` | `/api/v1/admin/finance` | Not implemented | none | Out of scope for this subchunk. |
| Governance | `/admin/governance` | `/api/v1/admin/settings` | Partially implemented | none | Settings endpoint exists; broader governance not completed. |
| Verification | `/admin/verification` | `/api/v1/admin/verification` | Functional but not browser-tested | none | Demo data only. |
| Support | `/admin/support` | `/api/v1/admin/support` | Complete and demo-tested | `e2e/admin-support.spec.ts` | Demo mode only. |
| Disputes | `/admin/disputes` | `/api/v1/admin/disputes` | Functional but not browser-tested | none | Demo data only. |
| System health | `/admin/system` | `/api/v1/admin/overview` | Functional but not browser-tested | none | Demo data only. |

## Outstanding limitations

- Live Supabase grading, result publication and question-bank persistence were not executed.
- No external email or file storage provider is configured.
- Finance and governance sections are not part of this subchunk.

## Account lifecycle (Phase 2B.2)

- `GET/POST /api/v1/admin/accounts*` require admin role.
- Suspended accounts receive 403 `account_suspended`.
- Tests: `e2e/admin-account-lifecycle.spec.ts`.
