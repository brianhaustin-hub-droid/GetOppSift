# OppSift Cloudflare Deployment Runbook

Cloudflare is the only hosting platform for OppSift. There is no Render or Vercel deployment. Supabase remains the database, auth and storage provider.

## 1. What runs where

| Item | Value |
| --- | --- |
| Worker entry | `worker.ts` |
| Config | `wrangler.jsonc` |
| Production Worker | `oppsift` |
| Staging Worker | `oppsift-staging` (`--env staging`) |
| Frontend build | `bun run build` → `dist/`, served by Workers Static Assets |
| API | Express via `cloudflare:node` `httpServerHandler` |
| Database / Auth / Storage | Supabase project `yelrofltqtqopilosxqt` |
| Pipeline | `.github/workflows/deploy-cloudflare.yml` (single deployment workflow) |
| Custom domains | `getoppsift.com` (canonical), `www.getoppsift.com` (301 redirect in `worker.ts`) |

Branches: work stays on `feature/oppsift-persistent-backend`. `main` is not pushed or merged automatically.

## Current status (2026-12-23)

- Staging Worker `oppsift-staging` is deployed: `https://oppsift-staging.brianm-haustin.workers.dev` (version `33f3b0ca-d95e-4921-a80c-d43e48cc503a`). Health check is green.
- Production Worker `oppsift` is deployed: version `c796383d-f08f-4945-b668-72f44abca263` (2026-12-23, first-party verification centre update; earlier versions `c09f4c14`, `7facc404`). It serves `https://getoppsift.com` (Custom Domain attached, HTTPS valid). `/api/health` is green (`identityEvidenceConfigured: true`), and HTTP checks passed including `/contributor/verification`. It was deployed with local Wrangler, not the GitHub Actions workflow.
- Staging Worker `oppsift-staging` is at version `3f45c398-5834-4aa0-bf59-b26325809e5a` (same first-party verification centre update) with `IDENTITY_VERIFICATION_PROVIDER=oppsift_first_party`.
- Worker secrets set on both Workers (confirmed with `wrangler secret list`, bare values): `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `IDENTITY_EVIDENCE_ENCRYPTION_KEY`, `IDENTITY_DUPLICATE_HMAC_KEY`, `CONTACT_RATE_LIMIT_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`. Not set: `EMAIL_REPLY_TO`, optional Persona keys, `OPPSIFT_TRUSTED_PLATFORM_OWNERS`, `SESSION_SIGNING_SECRET`. Staging has no `APP_URL` var.
- Supabase Auth Site URL is `https://getoppsift.com`. Redirect allowlist: `http://localhost:3000/**`, `https://getoppsift.com/**`, `https://www.getoppsift.com/**`, `https://oppsift-staging.brianm-haustin.workers.dev/**`, `https://oppsift.brianm-haustin.workers.dev/**`.
- Open: `www.getoppsift.com` is not attached (no DNS). Add it as a Custom Domain in the Cloudflare dashboard (step 6). The API token cannot create it.
- Open: Render is still live (`https://oppsift.onrender.com/api/health` returns 200). Do step 7 only after `www` works.
- GitHub Actions workflow `.github/workflows/deploy-cloudflare.yml` on commit `ee9d94e` (run `51218885834`, push to `feature/oppsift-persistent-backend`): checkout, typecheck, unit tests (87 pass) and build passed. The step "Deploy staging Worker (oppsift-staging)" failed. The step "Deploy production Worker (oppsift)" was skipped. The failure log needs GitHub admin access, so the cause is not known yet.
- Open: repo secrets and workflow deploy are not checked yet. Repo secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` may be missing or not accepted; `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` are referenced by the unit test step. The repo has no GitHub token for reading secret names or the failed log. Use GitHub Settings → Secrets and variables → Actions to add or check the secrets, then rerun the staging workflow.
- Open: GitHub Actions production deploy was not run. After the staging deploy step passes, run the workflow with `deploy_target=production` and verify `https://getoppsift.com/api/health`.
- Open: Google still shows old OppSift search text from the previous app. Verify the domain in Google Search Console, submit `https://getoppsift.com/sitemap.xml`, remove outdated URLs, and request re-indexing.
- Not verified on deployed Workers: signed-in flows, upload, deletion, email, mobile viewport, Playwright suite (Chromium cannot start in this VM).

## 2. One-time Cloudflare setup (owner, secure dashboard)

1. Create a Cloudflare API token with the **Edit Cloudflare Workers** template, limited to the account that owns the `getoppsift.com` zone (needs Workers Scripts: Edit and Workers KV/Assets as prompted by the template).
2. Find the Cloudflare Account ID (Workers & Pages → Account details).
3. Save both as GitHub repository secrets: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Never commit them.
4. GitHub must already hold `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` secrets (used by the existing live Playwright workflow and by the frontend build). Add them if missing. The secret key is never a build variable.

## 3. Worker secrets (owner, secure action)

Set these Worker secrets on **both** `oppsift-staging` and `oppsift` with Wrangler or the Cloudflare dashboard (Workers → Settings → Variables and Secrets → Add secret). Use the exact existing values. Do not create new keys and do not paste values into chat.

| Secret | Notes |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Service-role secret. Server only. |
| `SUPABASE_PUBLISHABLE_KEY` | Public but stored as a secret so local `.dev.vars` and the Worker match. |
| `IDENTITY_EVIDENCE_ENCRYPTION_KEY` | Same existing AES-256-GCM key. Without it, evidence upload stays disabled (fail closed). |
| `IDENTITY_DUPLICATE_HMAC_KEY` | Duplicate identity detection. |
| `CONTACT_RATE_LIMIT_HMAC_SECRET` | Contact rate-limit IP hashing. |
| `RESEND_API_KEY` | Resend HTTP API. |
| `EMAIL_FROM_ADDRESS`, `EMAIL_REPLY_TO` | Sender identity; keep the existing verified sender. |
| `OPPSIFT_TRUSTED_PLATFORM_OWNERS` | Optional. |
| `IDENTITY_VERIFICATION_API_KEY`, `IDENTITY_VERIFICATION_TEMPLATE_ID` | Not used by the first-party OppSift identity system. Leave unset. No external identity provider (such as Persona) is configured by default. |
| `SESSION_SIGNING_SECRET` | Not needed in production. Preview auth is disabled in production. |

Non-secret variables are in `wrangler.jsonc`: `NODE_ENV`, `OPPSIFT_PLATFORM_ENV=production`, `APP_URL`, `SUPABASE_URL`, `IDENTITY_VERIFICATION_PROVIDER=oppsift_first_party`. OppSift uses its own first-party identity verification system (`server/services/identityVerificationService.ts`). No external provider session is opened. `IDENTITY_EVIDENCE_ENCRYPTION_KEY` enables encrypted evidence upload; if it is missing, upload stays disabled and the contributor UI states that.

Why `OPPSIFT_PLATFORM_ENV`: Wrangler replaces `process.env.NODE_ENV` with its own build mode at bundle time, so the Worker uses this explicit production flag to keep preview authentication disabled, including under `wrangler dev`.

CLI alternative (reads each value from an environment variable, does not print it):

```sh
wrangler secret put SUPABASE_SECRET_KEY --env staging
# repeat for each secret name above; drop --env staging for production (oppsift)
```

Local Worker dev values go in `.dev.vars` (git-ignored). Do not commit it.

## 4. Deploy staging

Automatic: push to `feature/oppsift-persistent-backend` → workflow runs typecheck, unit tests, build, then `wrangler deploy --env staging`.

Manual: Actions → “Deploy OppSift to Cloudflare Workers” → Run workflow → `staging`, or locally with an authenticated Wrangler:

```sh
set -a; . ./.env.local; set +a   # supplies SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY for the build
bun run build
bunx wrangler deploy --env staging
```

After the first deploy, Wrangler prints the staging URL (`https://oppsift-staging.<subdomain>.workers.dev`). Add it as the staging `APP_URL` var if absolute links are needed. Same-host CORS works without it.

## 5. Acceptance tests on the staging Worker

```sh
BASE=https://oppsift-staging.<subdomain>.workers.dev
curl -s $BASE/api/health
curl -s -o /dev/null -w "%{http_code}\n" $BASE/
curl -s -H 'Accept: text/html' -o /dev/null -w "%{http_code}\n" $BASE/opportunities/anything
curl -s -o /dev/null -w "%{http_code}\n" $BASE/assets/missing.js        # 404
curl -s -o /dev/null -w "%{http_code}\n" $BASE/api/missing              # 404 JSON
curl -s -o /dev/null -w "%{http_code}\n" $BASE/sitemap.xml              # 200
```

Check the JSON: `supabaseConfigured: true`, `storageConfigured: true`, `emailConfigured: true`, `identityEvidenceConfigured: true` (once the key is set), `previewEnabled: false`.

Run browser checks against the staging URL (synthetic data only):

```sh
E2E_BASE_URL=$BASE bunx playwright test e2e/smoke.spec.ts
```

## 6. Deploy production and cut over the domain

1. Confirm the staging Worker passed the checks. Identify the tested commit SHA.
2. Workflow dispatch → `production` (deploys production Worker `oppsift` from that commit). No automatic production deploy on push.
3. Cloudflare dashboard → Workers & Pages → `oppsift` → Settings → Domains & Routes → Add → Custom Domain:
   - `getoppsift.com`
   - `www.getoppsift.com`
   Cloudflare creates the DNS records and certificates for the exact hostnames. Do not invent target values. Check the zone for stale records first and do not change MX/TXT/mail records.
4. `www.getoppsift.com` redirects with 301 to `https://getoppsift.com` in `worker.ts`.
5. Update Supabase Auth: Site URL `https://getoppsift.com`, Redirect URLs add `https://getoppsift.com/**` and `https://www.getoppsift.com/**` (and keep the workers.dev staging URL for testing).
6. Verify `https://getoppsift.com/api/health`, `/`, a nested route refresh and a login round trip.

## 7. Decommission Render after cutover (owner, secure dashboard)

Only after the custom domain serves the Cloudflare Worker:

1. Render dashboard → OppSift service → Settings → Delete Web Service.
2. Remove Render environment variables/secrets for the service (they are deleted with the service; also delete any copied values you do not need).
3. Remove any Render deploy hooks or Git integration from the repo settings.
4. If a Vercel project exists for OppSift, disconnect its Git integration and delete the project (no Vercel config exists in the repo).
5. Never point `getoppsift.com` back to Render.

## 8. Local development

- Node dev server (unchanged): `bun run dev` → `http://localhost:3000`.
- Worker runtime: create `.dev.vars` from `.env.local` (git-ignored) and run `bun run worker:dev` → `http://localhost:8787`.
- Typecheck: `bun run lint`; unit tests: `bun run test`; build: `bun run build`.
