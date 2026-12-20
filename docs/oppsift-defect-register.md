# OppSift Defect Register

| ID | Severity | Affected | Root cause | Fix | Test | Remaining |
|---|---|---|---|---|---|---|
| D-01 | Medium | Contact rate limit test flakiness | Rate limit rows persisted across runs (cleanup only ran in skipped live suite) | Reset contact_rate_limits in local before hook | tests/chunk6-contact.test.ts | None |
| D-02 | High | Browser E2E | Missing libglib-2.0.so.0/dbus/fontconfig in sandbox | CI environment must install browser deps | Playwright CI | Cannot verify UI locally |
| D-03 | High | Live Supabase migrations | No deploy key configured | User provides CONVEX/Supabase deploy key | n/a | Migrations not deployed |
| D-04 | Medium | Audit writes | writeAudit fire-and-forget; not transactional | Requires router/repository changes; documented | n/a | Not fixed this sprint |
| D-05 | Medium | Audit UI | No search/filter/pagination | Requires backend + UI changes | n/a | Not implemented |
| D-06 | Low | Tracking ref | origin/feature tracking stale | git fetch --prune | n/a | Cosmetic |

## Security Status

- Suspended accounts blocked at auth middleware (preview + persistent).
- Suspended organizations block writes via middleware.
- Tenant isolation enforced in repository queries (org-scoped).
- Append-only audit triggers in place.
- Last-owner protection and separation of duties enforced for governance endpoints.
" instructions">
Create defect register