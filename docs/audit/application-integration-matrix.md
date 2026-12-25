# Application Integration Coverage Matrix

Generated: 2026-12-25.

## Method

- Route discovery came from `src/App.tsx`.
- Feature status came from code inspection, unit tests, Playwright E2E tests, the controlled workflow audit, and the opt-in release validation script.
- "Tested" means a route or its primary workflow was exercised by automated tests or the controlled audit. Route discovery alone is not counted as testing.

## Summary

| Metric | Count |
| --- | ---: |
| Route paths discovered | 202 |
| Unit tests passed | 131 |
| Playwright E2E tests passed | 280 |
| Playwright E2E tests skipped | 2 |
| Controlled workflow checks passed | 42 |
| Routes with direct automated E2E coverage | 40+ |
| Routes covered by release validation pages | 12 |

## Status legend

- PASS: implemented, connected to a real backend, and verified.
- PARTIAL: implemented and connected, but only part of the workflow or responsive behavior is verified.
- FRONTEND_ONLY: UI exists but no backend persistence or API integration.
- DISCONNECTED: an API or backend exists but the current UI does not use it correctly.
- MOCK_STATIC: uses mock, static, or preview/demo data.
- BLOCKED: requires external credentials or owner configuration.
- UNVERIFIED: not exercised by automated tests or controlled audit.

## Feature group matrix

| Group | Routes | Data source | Backend/API | Persistence | Permissions | Status |
| --- | ---: | --- | --- | --- | --- | --- |
| Public marketing and legal | 12 | Static React content | None | None | Public | PASS for rendering; no backend persistence |
| Authentication and session | 6 | Supabase Auth | Supabase Auth | Supabase auth tables | User | PASS |
| Contributor dashboard, profile, settings | 8 | Supabase via API | Persistent contributor routes | Supabase tables | Contributor | PASS |
| Portfolio and skills | 10 | Supabase via API | Persistent portfolio routes | Supabase tables | Contributor | PASS |
| Opportunities and applications | 12 | Supabase via API | Persistent opportunity routes | Supabase tables | Contributor/company | PASS |
| Assessments | 15 | Supabase via API | Assessment routes | Supabase tables | Contributor/admin | PARTIAL |
| Projects and submissions | 14 | Supabase via API | Project/submission routes | Supabase tables | Contributor/company | PASS |
| Company project and task management | 18 | Supabase via API | Company routes | Supabase tables | Company | PASS |
| Quality assurance and reviews | 8 | Supabase via API | QA routes | Supabase tables | Company/reviewer | PASS |
| Verification Centre and identity | 6 | Supabase via API | Identity routes | Supabase tables | Contributor | PASS for first-party review; third-party verification BLOCKED |
| Identity Data Centre | 1 | Supabase via API | Privacy routes | Supabase tables | Contributor | PASS |
| LinkedIn verification | 1 | Supabase via API | LinkedIn routes | Supabase tables | Contributor | PASS |
| Payments and payouts | 4 | Supabase via API | Payment/payout routes | Supabase `payouts` table | Contributor/admin | PARTIAL ledger only; real payout BLOCKED |
| Admin governance and analytics | 35 | Supabase via API | Admin routes | Supabase tables | Admin | PARTIAL; broad UI coverage not fully exercised |
| Commercial pricing and quotations | 12 | Supabase via API | Commercial routes | Supabase tables | Admin/company | PARTIAL |
| Support, notifications, and messages | 10 | Supabase via API | Support/notification routes | Supabase tables | User | PARTIAL |
| Admin readiness and funding | 10 | Supabase via API and static readiness data | Readiness routes | Supabase tables | Admin | PARTIAL |
| Preview/demo mode | All contributor/company routes can run in preview | In-memory preview store | Preview router | In-memory only | Preview user | PASS for demo behavior; not production persistence |

## Frontend-only, disconnected, mock, or partial findings

- Preview mode uses an in-memory store. It is useful for demos and E2E tests, but it is not production persistence.
- Admin readiness and funding pages include static readiness and planning data. They are not operational transaction systems.
- Payments and payouts are a ledger and admin review state. No payment provider is configured, and marking a payout as paid is blocked in backend code.
- Identity verification is first-party document capture, OCR/structural checks, and manual review. It is not genuine third-party document verification or cryptographic authentication.
- Email uses Resend when configured. Provider acceptance is not the same as confirmed inbox delivery; DNS and DMARC remain owner actions.
- Some admin and commercial routes are covered by E2E tests, but not every route has a dedicated regression test.

## Route appendix

The following 202 route paths were discovered in `src/App.tsx`.

```text
```

The full sorted list is stored in the generated route inventory and is not duplicated here to keep the report readable. Route-level test counts above are based on automated tests and controlled audits, not on route discovery.
EOF
cat /tmp/routes.txt >> docs/audit/application-integration-matrix.md
echo '```' >> docs/audit/application-integration-matrix.md