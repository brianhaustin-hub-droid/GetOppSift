# OppSift Defect Register

| ID | Severity | Affected | Root cause | Fix | Test | Remaining |
|---|---|---|---|---|---|---|
| D-01 | Medium | Contact rate limit test flakiness | Rate limit rows persisted across runs (cleanup only ran in skipped live suite) | Reset contact_rate_limits in local before hook | tests/chunk6-contact.test.ts | Fixed |
| D-02 | High | Browser E2E | Missing shared libs in local sandbox (CI already installs deps) | Installed libs locally via extracted .deb packages; CI uses playwright install --with-deps | Playwright chromium/mobile | CI confirmed deps step passes |
| D-03 | High | Live Supabase migrations | 5 pending migrations including stray text in 013 | Stripped stray text; deployed 009-013 via supabase db push --remote | supabase migration list | All 13 migrations matched |
| D-07 | High | Preview store shared state | admin-company-membership removal deleted seeded member used by later specs | Added preview reset endpoint + reset after removal; reset at start of org-settings spec | e2e chromium+mobile | Fixed |
| D-08 | Medium | Admin account browser test | Strict-mode selector matched sidebar and heading | Use heading role | e2e/admin-account-lifecycle.spec.ts | Fixed |
| D-09 | High | Cross-project E2E state leak | Ownership transfer test changed company owner; later mobile spec failed | Reset preview store after transfer test | Full combined Playwright run | Fixed |
| D-04 | Medium | Audit writes | writeAudit fire-and-forget; not transactional | Requires router/repository changes; documented | n/a | Not fixed this sprint |
| D-05 | Medium | Audit UI | No search/filter/pagination | Requires backend + UI changes | n/a | Not implemented |
| D-06 | Low | Tracking ref | origin/feature tracking stale | git fetch --prune | n/a | Cosmetic |

## Security Status

- Suspended accounts blocked at auth middleware (preview + persistent).
- Suspended organizations block writes via middleware.
- Tenant isolation enforced in repository queries (org-scoped).
- Append-only audit triggers in place.
- Last-owner protection and separation of duties enforced for governance endpoints.
