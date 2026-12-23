# OppSift Defect Register

| ID | Severity | Affected | Root cause | Fix | Test | Status |
|---|---|---|---|---|---|---|
| D-01 | Medium | Contact rate-limit test flakiness and isolation | Earlier fix deleted all rows in `contact_rate_limits` from the local test | Local before/after now delete only the loopback test IP hashes (127.0.0.1 / ::ffff:127.0.0.1 / ::1) and require `NODE_ENV=test`; synthetic local submission is cleaned by its test email. No production rate-limit rows are touched and limits are not weakened. | `tests/chunk6-contact.test.ts`; live rate-limit test retained | Fixed |
| D-02 | High | Browser E2E | Missing shared libs in local sandbox (CI installs via Playwright --with-deps) | CI workflow uses `bunx playwright install --with-deps chromium`; local sandbox uses private extracted libs plus fontconfig; CI run on GitHub-hosted runner executes desktop + mobile and uploads HTML report and traces/screenshots. | Playwright chromium/mobile; `.github/workflows/playwright.yml` | Fixed and verified in CI |
| D-03 | High | Live Supabase migrations | Pending migrations and stray artifact text in 013 | Stripped stray text; deployed 009-013; added migration 014 and deployed it through Supabase Management API transaction with history record. All 14 migrations match remote. | `docs/supabase-migration-inventory.md`; live `transactional-audit` tests | Fixed |
| D-04 | High | Audit writes | `writeAudit` was fire-and-forget for security-sensitive operations | Added `audited_mutation` RPC and routed sensitive persistent operations through it. Business mutation + mandatory audit event commit in one transaction; audit failure rolls back. Concurrency guard via expected previous values. Low-risk informational/rejected events remain fire-and-forget and documented. | `tests/transactional-audit.test.ts` static + live rollback/duplicate/authorization tests | Fixed |
| D-05 | Medium | Audit UI and API | No search, filtering, pagination or detail view | Added server-side `search_audit_logs` RPC and preview in-memory equivalent; `/admin/audit-logs` accepts q/action/actor/target/targetType/organizationId/from/to/page/pageSize; admin UI has filters, pagination and detail panel; metadata sanitized server-side. | `e2e/admin-audit-integrity.spec.ts` API + browser desktop/mobile | Fixed |
| D-06 | Low | Tracking ref | `origin/feature` tracking ref was stale locally | Confirmed with `git ls-remote` that remote branch matches local; fetch/prune only as needed | n/a | Cosmetic |
| D-07 | High | Preview store shared state | Admin membership removal deleted seeded member used by later specs | Added preview-only reset endpoint + reset after removal; reset at start of org-settings spec | e2e chromium+mobile | Fixed |
| D-08 | Medium | Admin account browser test | Strict-mode selector matched sidebar and heading | Use heading role | e2e/admin-account-lifecycle.spec.ts | Fixed |
| D-09 | High | Cross-project E2E state leak | Ownership transfer changed company owner; later mobile spec failed | Reset preview store after transfer test | Full combined Playwright run | Fixed |
| D-10 | Medium | CI test reporting | Workflow did not print per-project passed/failed/skipped counts explicitly | Added JSON reporter and `scripts/playwright-summary.mjs`; workflow writes counts to job summary and uploads report/traces | `.github/workflows/playwright.yml`; GitHub Actions run `50741787931` on `ad6035e` | Fixed |
| D-11 | Low | Local Playwright fonts | Chromium fontconfig fatal error without a usable font dir | Private fontconfig file points at extracted fonts; CI runner already has fonts/deps | Local focused and full Playwright runs | Fixed (sandbox only) |
| D-12 | Medium | CI browser test stability | One intermediate docs-only CI run (`50742517131`) failed in the browser step; logs/artifacts need authenticated GitHub access | Added GitHub annotations reporter and failed-test names to the summary; reruns on `ad6035e` (run `50741787931`) and final HEAD `c5cc352` (run `50744309917`) succeeded | CI runs on feature branch | Open observation — monitor next CI runs; no local reproduction in full 280-test run |
| D-13 | Medium | Admin mobile shell | Mobile admin drawer had navigation but no logout control, so mobile admin sign-out was not possible in live browser tests | Added a logout footer to the mobile admin drawer using the existing `handleExit` path; label preserves preview exit behavior | `e2e-live/live-supabase.spec.ts` mobile admin; `src/components/admin/AdminShell.tsx` | Fixed |
| D-14 | High | Persistent router auth failures | Routers called `next()` on `req.authFailure`, so invalid tokens and suspended accounts fell through to Express 404 instead of 401/403 | Pass requests carrying `req.authFailure` through the router so auth middleware can return the correct status | `tests/persistent-workflows.test.ts` invalid-token and suspension checks | Fixed |
| D-15 | Medium | Live email login | `signInEmail` navigated before the Supabase session was hydrated, causing a redirect back to `/login` | Hydrate user and access token from the Supabase session immediately after successful sign-in | `e2e-live/live-supabase.spec.ts` desktop/mobile contributor, company and admin | Fixed |
| D-16 | High | External providers | Google OAuth disabled, no SMTP/email provider, no Persona KYC provider, no payment/payout provider (storage now configured and live-tested) | Documented exact missing provider configuration and kept honest unconfigured states; no credentials requested beyond tests | Config audit via Supabase Management API and provider endpoints | Partially resolved (storage) |
| D-17 | Low | Synthetic test cleanup | Six `.invalid` auth users from the 2026-12-19 chunk5 live API tests remained in Supabase Auth after those tests | Removed their `user_roles`, `app_users` and `audit_logs` rows using replication-role-disabled cleanup, then deleted the auth users through the Supabase admin API; verified 0 synthetic `.invalid` auth users remain | Supabase Management API and admin API checks | Fixed |
| D-18 | Low | Live browser CI | New live browser workflow had not yet been executed in GitHub Actions | Added `.github/workflows/playwright-live.yml`, configured required Supabase secrets references, and verified run `50770537977` completed success on `b8f8dfe` (desktop + mobile) | GitHub Actions run `50770537977` | Fixed |

## Security Status

- Suspended accounts blocked at auth middleware (preview + persistent).
- Suspended organizations block writes via middleware.
- Tenant isolation enforced in repository queries (org-scoped).
- Append-only audit triggers in place.
- Critical audit writes are transactional through service_role-only RPC.
- Client roles cannot execute `audited_mutation` or `search_audit_logs`, and cannot insert audit logs.
- Audit metadata is sanitized before reaching clients.
- Last-owner protection and separation of duties enforced for governance endpoints.

## Identity Verification (Phase 3) — known limitations
- OCR engine (Tesseract/PaddleOCR) not yet integrated; manual extraction input only.
- Issuer signature, NFC, barcode signature verification not implemented.
- Advanced image tampering detection not implemented.
- Biometric production activation disabled pending DPIA/legal review.
- identity-evidence bucket not created until encryption key configured.

## Identity Verification (2026-12-21)
- OCR, biometrics, NFC, issuer signature, barcode signature remain gated/unimplemented.
- 24-hour cleanup scheduler not activated/verified.
- Encrypted evidence upload disabled until encryption key configured.

## Identity Verification Phase 2 (2026-12-21)
- Resolved: admin workspace lacked navigation entry to identity review; added Identity Verification nav item.
- Resolved: deletion previously reported success after best-effort storage deletion; now uses pending receipt, verifies storage and database deletion, and marks failed on partial failure.
- Resolved: expired evidence cleanup previously counted object deletions without verifying database deletion; now deletes storage first and removes only successful records.
- Resolved: no automated identity Playwright coverage; added live Supabase identity spec (opt-in).
- Open: encryption key not configured, so raw evidence upload cannot be activated.
- Open: 24-hour scheduler not activated or verified.
- Open: OCR, biometric, NFC, issuer signature and barcode verification remain unimplemented by design.

## Identity Verification Scheduler (2026-12-21)
- Resolved: 24-hour cleanup scheduler was not activated; active pg_cron job now invokes deployed Edge Function.
- Verified: manual Edge Function invocation removed expired evidence storage and database records.
- Open: raw encrypted evidence upload remains inactive until encryption key and private bucket are configured.

## Identity Evidence Encryption (2026-12-21)
- Resolved: raw encrypted evidence upload was inactive; private bucket now exists and upload was verified.
- Open: production runtime must set `IDENTITY_EVIDENCE_ENCRYPTION_KEY`; value is intentionally not committed.

## Cloudflare migration notes (2026-12-22, updated 2026-12-23)

- D-Cloudflare-1 (resolved 2026-12-23): Staging and production are deployed on Cloudflare. Staging Worker `oppsift-staging` is at `https://oppsift-staging.brianm-haustin.workers.dev` (version `33f3b0ca`). Production Worker `oppsift` is at `https://oppsift.brianm-haustin.workers.dev` (version `c09f4c14`; first deploy of the same commit was `7facc404`) and serves custom domain `getoppsift.com` with valid HTTPS. Health and HTTP checks passed on both. Browser checks passed for `/login`, `/company/tasks` redirect and `/opportunities`.
- D-Cloudflare-2 (open, measure): Worker Free plan CPU/request limits were not measured on the deployed Workers. Decide Free vs Paid ($5/month minimum) after real traffic.
- D-Cloudflare-3 (accepted limitation): generic in-memory API rate limiting is per Worker isolate. The contact form limiter is database-backed and shared.
- D-Cloudflare-4 (resolved): `iconv-lite` load failure in Workers was fixed with a UTF-8 JSON body parser and a Worker build alias. `randomBytes` in global scope was fixed by making the dev preview signer lazy.
- D-Cloudflare-5 (resolved 2026-12-23): Worker secrets are set on both `oppsift` and `oppsift-staging` and confirmed with `wrangler secret list`: `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `IDENTITY_EVIDENCE_ENCRYPTION_KEY`, `IDENTITY_DUPLICATE_HMAC_KEY`, `CONTACT_RATE_LIMIT_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`. Values are bare (no quotes). `EMAIL_REPLY_TO`, optional Persona keys, `OPPSIFT_TRUSTED_PLATFORM_OWNERS` and `SESSION_SIGNING_SECRET` are not set. Staging has no `APP_URL` var (same-host CORS works).
- D-Cloudflare-6 (open, owner action): `www.getoppsift.com` is not attached as a Custom Domain and has no DNS. The API token got "method not allowed" when creating it. Add it in Cloudflare dashboard → Workers & Pages → `oppsift` → Settings → Domains & Routes → Add → Custom Domain. The 301 redirect to `https://getoppsift.com` is already in `worker.ts`. Supabase redirect allowlist already includes `https://www.getoppsift.com/**`.
- D-Cloudflare-7 (open, owner action): Render is not decommissioned. `https://oppsift.onrender.com/api/health` still returns 200. Delete the Render service and check for an old Vercel project only after `www` works and cutover is confirmed.
- D-Cloudflare-8 (open, owner action): Production deploy with the GitHub Actions workflow was not run. Production was deployed with local Wrangler. The workflow run `51218885834` on commit `ee9d94e` passed typecheck, unit tests (87 pass) and build. The step "Deploy staging Worker (oppsift-staging)" failed, and the production step was skipped. The failure log needs GitHub admin access, so the cause is not known. Check repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`, then rerun staging and run `deploy_target=production`.
- D-Cloudflare-9 (open, owner action): Google search results still show old OppSift text about government tenders, grants, RFPs and workspace tiers. That text is not in this repository and the live site does not serve it; it is stale index data from the previous app on `getoppsift.com`. Verify the domain in Google Search Console, submit `https://getoppsift.com/sitemap.xml`, use Removals → Outdated content for old pages, and request re-indexing. `public/robots.txt` now uses the absolute sitemap URL.
- D-Cloudflare-10 (open, verification gap): signed-in flows, uploads, deletion, email delivery, mobile viewport and the Playwright suite were not run against the deployed Workers. Playwright Chromium cannot start in this VM (missing system libraries).
