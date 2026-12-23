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

Branches: work stays on `feature/oppsift-persistent-backend` until the validated release is merged into `main`. Workflow `.github/workflows/deploy-cloudflare.yml` deploys feature-branch pushes to staging and `main` pushes to production, with manual dispatch for either target.

## Current status (2026-12-23, reconciled identity verification release)

- Two implementations were reconciled: Google AI Studio `cb035d7` (`main`) and Freebuff `83818f8` (`feature/oppsift-persistent-backend`); merge commit `642aba3` preserved both sides. See `docs/identity-verification-architecture.md` for canonical components, routes, journeys, API inventory and test evidence.
- Staging Worker `oppsift-staging` is deployed: `https://oppsift-staging.brianm-haustin.workers.dev` (reconciliation deploy version `2beaf133-77f1-4a9c-9143-89cec773605f`, from `642aba3`). Health check is green (`identityEvidenceConfigured: true`), all four verification routes return 200, and the served JS asset matches the local build.
- Production Worker `oppsift` is deployed: version `a279c0fb-99cd-4987-92e6-88ed90dad25e` (from `642aba3`), serving `https://getoppsift.com` with valid HTTPS. `/api/health` is green, verification routes return 200, and the served bundle contains the consolidated UI with no legacy partner wording.
- Worker secrets set on both Workers (confirmed with `wrangler secret list`, bare values): `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `IDENTITY_EVIDENCE_ENCRYPTION_KEY`, `IDENTITY_DUPLICATE_HMAC_KEY`, `CONTACT_RATE_LIMIT_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`. Not set: `EMAIL_REPLY_TO`, optional Persona keys, `OPPSIFT_TRUSTED_PLATFORM_OWNERS`, `SESSION_SIGNING_SECRET`. Staging has no `APP_URL` var. `IDENTITY_VERIFICATION_PROVIDER=oppsift_first_party` is the default.
- Supabase Auth Site URL is `https://getoppsift.com`. Redirect allowlist: `http://localhost:3000/**`, `https://getoppsift.com/**`, `https://www.getoppsift.com/**`, `https://oppsift-staging.brianm-haustin.workers.dev/**`, `https://oppsift.brianm-haustin.workers.dev/**`.
- Staging verification passed against the deployed Worker with synthetic Supabase accounts (cleaned up after the run): `scripts/staging-identity-check.mjs` 23/23 API checks and `scripts/deployed-browser-check.mjs` 58/58 browser checks at 1440/1280/1024/390/360 px. Playwright `e2e/contributor-verification.spec.ts` passed 5/5 on chromium and 5/5 on mobile with virtual camera and device upload.
- Single authoritative workflow: `.github/workflows/deploy-cloudflare.yml` (push feature → staging, push `main` → production, manual dispatch with `deploy_target`). It checks out the triggering commit, runs a preflight credentials check with explicit missing-secret annotations, typecheck, unit tests, build, direct `bunx wrangler deploy [--env staging]`, and smoke checks `/api/health` and `/contributor/verification`.
- **Automated GitHub Actions deployment now works.** Earlier run `51242290384` on `642aba3` failed at preflight because `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` were missing from repository secrets. The owner added the secrets; workflow run `51246283518` on `f378207` completed **success** through preflight, install, typecheck, unit tests, build, staging deploy (version `1870c2f0-f7b8-409a-b8c6-2ccbbd284bce`) and staging smoke tests. After the validated release merged into `main` at `af4788c` (PR #26), the `main` push triggered production deployment: workflow run `51248081274` completed **success**, and production Worker `oppsift` serves `https://getoppsift.com` at version `9f9e0782-217f-4f4f-a3b1-42eee89c20e9`. Staging serves version `c2468d16-d1b9-4407-b6de-e4f10c98268c` from `af4788c`. Live verification after merge: health green on both; all four verification routes 200; live asset `assets/index-CrSt6b-G.js` hash matches local build with 0 legacy partner hits; staging API checks 23/23, staging browser checks 58/58, production browser checks 58/58. Playwright Demo run `51248081312` on `af4788c` completed success. Never commit or paste secret values.
- Playwright GitHub Actions runs on `f378207`: demo-mode `51246283544` **success** (includes the contributor verification spec and the `company-datasets.spec.ts` fail-closed fix) and live Supabase `51246283605` **success**. Earlier on `642aba3`: demo-mode `51242290388` failed only the unrelated dataset detail storage notice (fixed in `f378207`); live `51242290436` passed.
- External GitHub integrations observed on commits: a failed `Workers Builds: oppsift` check and a `Vercel Preview Comments` check. These are not repo workflows. Disable the Vercel integration and the Cloudflare Workers Builds Git integration so the reviewed GitHub Actions workflow is the only deploy path.
- Open owner actions: `www.getoppsift.com` is now attached to Worker `oppsift` as a Custom Domain (environment production, certificate valid, 301 redirect to `https://getoppsift.com` confirmed); remaining actions are disable the external Cloudflare Workers Builds Git integration, disconnect the Vercel integration, delete the Render service after cutover (step 7), and verify the Google Search Console stale-index cleanup (see `docs/oppsift-search-console-cleanup.md`).
- Not verified: physical Android/iOS camera hardware (Chromium virtual camera and synthetic upload passed; field test remains a separate roadmap milestone). OCR, issuer-signature verification, ePassport NFC and biometric liveness remain gated/unimplemented.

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

Wrangler prints the staging URL (`https://oppsift-staging.brianm-haustin.workers.dev`). Add it as the staging `APP_URL` var if absolute links are needed. Same-host CORS works without it.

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
set -a; . ./.env.local; set +a; BASE=$BASE bunx node scripts/staging-identity-check.mjs
set -a; . ./.env.local; set +a; DEPLOYED_BASE_URL=$BASE bunx node scripts/deployed-browser-check.mjs
```

## 6. Deploy production and cut over the domain

1. Confirm the staging Worker passed the checks. Identify the tested commit SHA.
2. Merge the validated release PR into `main` (or use workflow dispatch → `production`). A push to `main` runs the workflow and deploys production Worker `oppsift` from that exact commit; confirm the served asset hash before cutover.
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
