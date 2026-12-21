# OppSift Render Deployment Guide

## Architecture

OppSift runs as one Render Web Service. The service builds the Vite frontend and runs the Express server. Express serves the built frontend from `dist/` and all `/api` routes.

- Build command: `npm install --include=dev && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`
- Bind address: `0.0.0.0`
- Port: provided by Render through `PORT`

Do not split the frontend and backend for the initial deployment.

## Production environment variables

Source of truth: current server code (`server/` and `server.ts`).

| Variable | Required | Secret | Used by | Missing behaviour |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Yes | No | Runtime mode | Must be `production` on Render |
| `PORT` | Yes | No | Express listen port | Render provides it; do not hardcode |
| `SUPABASE_URL` | Yes | No | Supabase clients, health check | Supabase features disabled; health reports missing |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | No | Supabase clients | Supabase features disabled |
| `SUPABASE_SECRET_KEY` | Yes | Yes | Admin client, storage, identity evidence | Supabase features disabled |
| `APP_URL` | Yes | No | Absolute URLs, email links | Features needing absolute URLs may fail |
| `IDENTITY_EVIDENCE_ENCRYPTION_KEY` | Yes for identity evidence | Yes | AES-256-GCM evidence encryption | Evidence upload fails closed; health reports false |
| `CONTACT_RATE_LIMIT_HMAC_SECRET` | Recommended | Yes | Contact rate limiter | Rate limiting uses a weaker fallback in dev only |
| `OPPSIFT_TRUSTED_PLATFORM_OWNERS` | Optional | No | Platform role grants | Role granting stays disabled (fail-closed) |
| `SESSION_SIGNING_SECRET` | Optional | Yes | Preview auth (non-production) | Ephemeral key generated; preview auth may be limited |
| `IDENTITY_VERIFICATION_PROVIDER` | Optional | No | Identity provider selection | Defaults to `persona` |
| `IDENTITY_VERIFICATION_API_KEY` | Optional until provider activated | Yes | External identity provider | Provider stays unconfigured |
| `IDENTITY_VERIFICATION_TEMPLATE_ID` | Optional | No | External identity provider | Provider stays unconfigured |
| `IDENTITY_DUPLICATE_HMAC_KEY` | Optional | Yes | Duplicate identity detection | Duplicate detection disabled |
| `RESEND_API_KEY` | Yes for email | Yes | Transactional email | Email sending disabled |
| `EMAIL_PROVIDER_API_KEY` | Legacy alias | Yes | Transactional email | Used only if `RESEND_API_KEY` is absent |
| `EMAIL_FROM_ADDRESS` | Yes for email | No | Transactional email | Email sending disabled |
| `EMAIL_REPLY_TO` | Optional | No | Transactional email | No reply-to header |
| `DATASET_BUCKET_NAME` | Not active | Maybe | Future object storage | Status only; not used by code |
| `STORAGE_CREDENTIALS` | Not active | Yes | Future object storage | Status only; not used by code |
| `STRIPE_SECRET_KEY` | Not active | Yes | Future payouts | Status only; not used by code |
| `PAYOUT_WEBHOOK_SECRET` | Not active | Yes | Future payouts | Status only; not used by code |
| `VITE_SUPABASE_URL` | Optional | No | Browser Supabase client | Falls back to `SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Optional | No | Browser Supabase client | Falls back to `SUPABASE_PUBLISHABLE_KEY` |

## Encryption key handling

The existing `IDENTITY_EVIDENCE_ENCRYPTION_KEY` is already stored in Freebuff project secrets. The same exact value must be entered in Render through its secure environment-variable screen. Do not paste it into chat, logs, commits, or screenshots.

## Deployment steps for the account owner

1. Create or sign in to a Render account.
2. Connect the GitHub repository `brianhaustin-hub-droid/GetOppSift`.
3. Deploy from branch `feature/oppsift-persistent-backend` for staging, or `main` after PR #25 is merged.
4. Use the `render.yaml` blueprint, or create a Web Service manually with:
   - Runtime: Node
   - Build command: `npm install --include=dev && npm run build`
   - Start command: `npm start`
   - Health check path: `/api/health`
5. Add every required environment variable from the inventory above.
6. Enter the existing `IDENTITY_EVIDENCE_ENCRYPTION_KEY` value in Render without revealing it.
7. Deploy the service.
8. Open `https://<render-service>.onrender.com/api/health` and confirm:
   - `status` is `ok`
   - `storageConfigured` is `true`
   - `identityEvidenceConfigured` is `true`
9. Run a synthetic identity-evidence upload and deletion test.
10. Attach the custom domain `getoppsift.com` in Render after DNS is ready.

## Cloudflare DNS plan (do not change yet)

Current DNS uses Cloudflare nameservers and has no application records. After the Render service hostname is known, add:

- Root domain `getoppsift.com`: `A` or `ALIAS`/`CNAME` record to the Render target, or the record type Render requires.
- `www.getoppsift.com`: `CNAME` to the Render service hostname or a redirect to the root.
- Keep any future mail DNS records unchanged.

Do not change DNS until the Render hostname and certificate status are confirmed.

## Rollback

Render keeps previous deploys. Use the Render dashboard to roll back to the last known good deploy if a release fails. Do not roll back by rewriting Git history.