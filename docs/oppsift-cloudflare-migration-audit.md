# OppSift Cloudflare Migration Audit

Date: 2026-12-22
Scope: move OppSift from Render to Cloudflare Workers only. Supabase stays as the data, auth and storage backend. No D1, no R2, no new Supabase project.

## Starting state

- Remote `feature/oppsift-persistent-backend`: `c357d3414ff7011e43555bca47d157b0bc9adde8`
- Remote `main`: `f6dce41b2846efaa87deae8c3789a0adbb0864a6` (merged PR #25). `main` is an ancestor of the feature branch. No merge was done.
- Old `render.yaml` and `docs/render-deployment.md` existed. No `vercel.json`, no Vercel config, no Vercel workflow existed in the repository.

## Final Worker architecture

One Worker (`oppsift`) does everything:

| Part | Implementation |
| --- | --- |
| Worker entry | `worker.ts` |
| API runtime | Existing Express app, built by `server/oppsiftApp.ts`, run through the official `cloudflare:node` `httpServerHandler({ port: 3000 })` adapter |
| Frontend | Existing Vite build (`bun run build` → `dist/`) served by Cloudflare Workers Static Assets (`env.ASSETS`) |
| Asset routing | `wrangler.jsonc`: `run_worker_first: ["/api", "/api/*", "/sitemap.xml"]`, default `not_found_handling: "none"` |
| Nested routes | `worker.ts` returns `index.html` from the asset binding for HTML navigation requests |
| Missing files | `/assets/*`, `/src/*`, any path with a file extension, or a non-HTML request returns a real 404 (never `index.html`) |
| Unknown API | Express JSON 404 (`API route not found.`) before any static handling |
| Node dev entry | `server.ts` kept for `bun run dev` and local Node runs; it uses the same `server/oppsiftApp.ts` |
| Static assets billing | A matching static file is answered by Cloudflare without running the Worker script, so it does not count toward the 100,000 Worker requests/day |

Vite version is 8.3.0. The Cloudflare Vite plugin was not added: the existing Vite toolchain builds `dist/` correctly and Workers Static Assets serves it without changing the frontend build. This is the documented supported alternative to the Vite plugin.

## Dependency audit

| Dependency / API | Status | Detail |
| --- | --- | --- |
| `express` 4.21 | Compatible | Runs on `cloudflare:node` with `httpServerHandler`. Verified in local Worker runtime: routes, JSON bodies, error handler, API 404, headers. |
| `body-parser` / `raw-body` / `iconv-lite` (transitive) | Blocked, then adapted | `iconv-lite` throws at load in `workerd` (`require_streams(...) is not a function`). Fixed two ways: (1) `server/middleware/jsonBody.ts` replaces `express.json()` with a UTF-8 JSON parser; (2) `alias` in `wrangler.jsonc` maps `iconv-lite` to `server/workerShims/iconv-lite.ts` so Express's own import of body-parser still loads. |
| `dotenv` | Adapted | `dotenv.config()` now runs only on the Node.js entry. Workers get config from Worker vars/secrets via `process.env` (nodejs_compat). |
| `node:crypto` (`randomUUID`, `randomBytes`, `createHash`, `createHmac`, `timingSafeEqual`, `createCipheriv`, `createDecipheriv`, AES-256-GCM) | Compatible | Supported by `nodejs_compat` (on by default for compatibility date 2026-08-04+). One fix was needed: `server/env.ts` used `randomBytes` in global scope for the dev preview secret; that is now lazy (Workers forbid random values in global scope). |
| `node:fs`, `node:path`, `node:url` | Node entry only | Used only in `server.ts`. `worker.ts` does not import `server.ts`. No application data is written to local disk. |
| `node:http` (`app.listen`) | Compatible | Express `app.listen(3000)` is bridged by `httpServerHandler({ port: 3000 })`. |
| `node:net`, `node:tls`, `node:child_process`, direct SMTP | Not used | Repo search found no imports. Email uses Resend HTTP `fetch` only. |
| `@supabase/supabase-js` (admin, publishable, user-scoped clients) | Compatible | HTTP `fetch` based. Verified from the local Worker runtime: `/api/health` reports Supabase configured and a synthetic `POST /api/contact` wrote to Supabase through the database-backed rate limiter and contact insert. |
| Supabase Storage (`server/services/storage.ts`) | Compatible | Files arrive as base64 JSON and go to Supabase Storage with the admin client. No temp files, no disk. |
| Identity encryption (`server/services/identity/encryption.ts`) | Compatible | Same AES-256-GCM code and `IDENTITY_EVIDENCE_ENCRYPTION_KEY`. No new key was generated. If the key is missing, `encryptionAvailable()` is false, `/api/health` reports `identityEvidenceConfigured: false`, and evidence upload stays disabled (fail closed). |
| Resend email (`server/services/email/resendAdapter.ts`) | Compatible | Uses `fetch` to `https://api.resend.com/emails`. No SMTP/socket usage. |
| In-memory `Map` state (`createRateLimiter`, email duplicate-event map, dev memory store) | Adapted / documented limitation | Workers isolates do not share memory. The contact limiter is database-backed (`consumeContactRateLimit`), so it stays shared. The generic in-memory limiter and email de-dup map are per-isolate best effort only. Preview/dev memory store is disabled in production. |
| `node:test` unit tests and Playwright suite | Unchanged | Run on Node/CI as before. |
| Scheduled identity cleanup | Unchanged | Existing Supabase function `supabase/functions/identity-cleanup` stays the only cleanup schedule. No second scheduler was added. |

## Runtime verifications done in the local Cloudflare Worker (`wrangler dev`)

- `/api/health` → 200 JSON, `supabaseConfigured: true`, `storageConfigured: true`, `emailConfigured: true`, `previewEnabled: false`, `identityEvidenceConfigured: false` (no encryption key in local `.dev.vars`).
- `/` → 200 HTML that loads `/assets/index-CqrKXDPX.js` and `/assets/index-IQZJETCw.css`.
- `/opportunities/some-slug` with `Accept: text/html` → 200 `index.html` (nested route refresh).
- `/assets/does-not-exist.js` → 404 `text/plain`.
- `/api/does-not-exist` → 404 JSON `{ "ok": false, "error": { "code": "not_found", ... } }`.
- `/sitemap.xml` → 200 XML; `/robots.txt` → 200 from static assets.
- Dev preview login in production mode → 404 (disabled).
- `GET /api/v1/auth/me` without a token → 401 JSON.
- CORS: same-host origin allowed; unknown origin (`https://evil.example`) gets no `Access-Control-Allow-Origin`.
- Malformed JSON body → 400 `invalid_json`.
- `POST /api/contact` with a synthetic record → 201 with `referenceId` (Supabase-backed rate limit and insert).

## Not yet verified (blocked by missing Cloudflare credentials)

- No `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` exists in this environment, so no Worker was uploaded. The staging Worker, the production Worker, Worker secrets, custom domains and TLS are not yet live.
- `IDENTITY_EVIDENCE_ENCRYPTION_KEY` and other secrets not present in the Freebuff project secrets could not be tested in the Worker runtime. Evidence upload correctly stays disabled until the key is set.
- Live browser tests against a deployed Cloudflare Worker (desktop/mobile) were not run.

## Worker limits

Workers Free: 100,000 requests/day, 10 ms CPU per request, 128 MB memory, 50 subrequests per request. Paid starts at a $5/month minimum.
- CPU time counts active compute only; waiting on Supabase or Resend does not count.
- Static assets served directly do not count as Worker requests. `/api/*`, `/sitemap.xml` and unmatched navigations do count.
- Request duration/cold-start and CPU on deployed Workers were not measured yet. The Worker build is about 3.6 MB upload (0.73 MB gzip). Make a decision on Free vs Paid after deploying and reading Workers Analytics / `wrangler tail`.
