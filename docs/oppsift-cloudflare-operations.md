# OppSift Cloudflare Operations

## Runtime

- Platform: Cloudflare Workers only (`oppsift` production, `oppsift-staging` staging). No Render. No Vercel. No separate Pages project.
- Entry: `worker.ts`. Express API through `cloudflare:node` `httpServerHandler`; static files through Workers Static Assets from `dist/`.
- Supabase project `yelrofltqtqopilosxqt` remains the database, auth, storage and scheduled cleanup provider.
- Compatibility date: `2026-12-22` (Node.js compatibility and `process.env` population on by default).

## Health and errors

- `GET /api/health` returns service status without secrets: Supabase, email, storage and identity evidence flags.
- Unknown `/api/*` → 404 JSON. Unknown asset → 404 text. Nested browser route → `index.html`.
- Worker request logs: Cloudflare dashboard → Workers → `oppsift` → Logs, or `wrangler tail oppsift` (and `--env staging` for staging). Request logs include request id, method, path, status and duration only; no secrets, tokens or bodies.
- Errors return generic messages in production.

## Secrets and rotation

- Worker secrets are set in Cloudflare (dashboard or `wrangler secret put`). Never put them in `wrangler.jsonc`, Vite variables or Git.
- `SUPABASE_SECRET_KEY` is server-only. The browser uses only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
- `IDENTITY_EVIDENCE_ENCRYPTION_KEY` must keep the existing value. Rotating it without re-encrypting stored evidence makes old evidence unreadable. If the key is missing, evidence upload fails closed and `/api/health` reports `identityEvidenceConfigured: false`.
- Changing a secret creates a new Worker version; Cloudflare serves it after the next deploy/secret update. Redeploy if behaviour does not match.

## Limits and capacity

Workers Free: 100,000 requests/day, 10 ms CPU per request, 128 MB memory, 50 subrequests per request. Paid starts at $5/month minimum.

- Static files served by the assets layer do not invoke the Worker and do not count toward the daily request limit.
- `/api/*`, `/sitemap.xml` and unmatched browser navigations invoke the Worker.
- CPU counts active compute only; time waiting on Supabase or Resend does not count.
- If API routes fail with CPU or 429/limit errors under real traffic, upgrade the Worker to Paid. Do not weaken validation, auth or encryption to fit the free limits.

## Known limitations to watch

- In-memory rate limiting for generic API routes and email duplicate suppression is per Worker isolate; it is not shared globally. The contact form limiter is database-backed and shared.
- The Worker bundle is large because Express and Supabase SDK are bundled; cold starts are short in testing locally, but measure on the deployed Worker (Workers Analytics → CPU time and requests; `wrangler tail`).

## Scheduled cleanup

Identity evidence cleanup stays on the existing Supabase scheduled function (`supabase/functions/identity-cleanup`). Workers do not run a second schedule. Do not add a Cloudflare Cron Trigger for the same job without removing the Supabase one first.
