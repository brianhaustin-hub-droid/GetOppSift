# OppSift Provider and Production Readiness

## Status as of 2026-12-25

- Hosting: Cloudflare Workers only. Production URL: https://getoppsift.com.
- Backend: Supabase project yelrofltqtqopilosxqt.
- SLA processing: IDENTITY_SLA_PAUSED=true (must remain true).
- Real payouts: disabled until a payment provider is configured and verified.

## Email (Resend)

- Code path: server/config/email.ts and server/services/email.
- Required server env vars: RESEND_API_KEY (or EMAIL_PROVIDER_API_KEY), EMAIL_FROM_ADDRESS.
- Optional: EMAIL_REPLY_TO.
- Supabase Auth SMTP now uses the Resend API key as the SMTP password (fixed 2026-12-25). Sender: no-reply@auth.getoppsift.com.
- Provider acceptance is not inbox delivery. Status: SMTP credentials corrected; sending domain NOT verified in Resend; no SPF/DKIM/DMARC records published.
- Real delivery test result: Resend HTTP API accepted a message to the account owner address using onboarding@resend.dev (id 01a2ae2f-5254-7451-b822-1398b6fb70e8). Sending from no-reply@auth.getoppsift.com returns 403 "domain is not verified". Supabase Auth password-reset returns 500 "Error sending recovery email" until the domain is verified.
- Contact form now sends a best-effort acknowledgement email to the submitter and a notification email to configured administration recipients (CONTACT_NOTIFICATION_EMAIL or registered admins). Safe failure: submission succeeds even if email delivery fails. Idempotency keys prevent duplicate sends on retry.
- Owner actions:
  1. Log in to Resend (account owner: brianarmand3@gmail.com).
  2. Add domain auth.getoppsift.com (or getoppsift.com) at https://resend.com/domains.
  3. Copy the exact DNS records Resend shows (DKIM, SPF, and any MX) — do not invent values.
  4. Add those records in Cloudflare DNS for getoppsift.com (the current Cloudflare API token lacks DNS edit permission; use the Cloudflare dashboard or a token with DNS edit).
  5. Add a DMARC TXT record in monitoring mode at _dmarc.auth.getoppsift.com (or _dmarc.getoppsift.com): v=DMARC1; p=none; rua=mailto:dmarc@getoppsift.com (adjust reporting address as desired). Do not set p=quarantine or p=reject until SPF, DKIM and alignment are verified.
  6. Wait for Resend to mark the domain Verified.
  7. Re-run password-reset, email-verification, and contact-form tests to a real inbox and confirm receipt.
  8. Confirm DMARC alignment and delivery in an inbox, not only provider acceptance.

## Identity verification

- OppSift uses first-party identity verification only (oppsift_first_party).
- Foundation added 2026-12-25: server/config/identity.ts and server/services/identity/externalProvider.ts define the external provider contract (request/response/webhook) with a disabled provider. External verification remains disabled; health reports externalIdentityConfigured: false and /api/verification/architecture reports externalEnabled: false.
- Implemented: document capture, OCR/structural checks, manual review, LinkedIn profile URL review, privacy/data centre.
- Not implemented: third-party document verification, issuer signature, NFC, biometric liveness, cryptographic authentication.
- Raw evidence upload requires IDENTITY_EVIDENCE_ENCRYPTION_KEY and a private storage bucket.
- External identity provider integration is not configured. If an external provider is selected later, the owner must provide credentials and decide the boundary between capture, OCR, structural checks, manual review, third-party verification and cryptographic authentication.

## Payments and payouts

- Internal ledger and admin review are implemented.
- Backend blocks marking a payout as paid without verified provider confirmation.
- Foundation added 2026-12-25: server/config/payments.ts, server/services/payments/provider.ts (provider-neutral interface + disabled provider), and HMAC-verified webhook endpoints at /api/webhooks/payments and /api/webhooks/identity (return 503 until configured). Idempotency and signature verification (timing-safe) are scaffolded.
- Required for real payouts: STRIPE_SECRET_KEY (or equivalent), STRIPE_WEBHOOK_SECRET/PAYOUT_WEBHOOK_SECRET, payout account onboarding, verified webhook, reconciliation and audit.
- Until then, payout execution remains disabled and payout status stays pending. Health endpoint reports paymentConfigured: false.

## SEO and search

- robots.txt references https://getoppsift.com/sitemap.xml and that URL returns valid XML.
- Sitemap includes public canonical URLs plus published Supabase opportunities.
- Canonical and Open Graph metadata are present in index.html.
- Owner actions for Google Search Console:
  1. Verify getoppsift.com.
  2. Submit https://getoppsift.com/sitemap.xml.
  3. Use Removals for outdated pages.
  4. Request indexing for the home page and main public pages.
  5. Do not submit Render or Vercel hosts.

## Obsolete deployment references

- No Render or Vercel configuration remains in the repository.
- Render service and Vercel Git integration must be removed in their dashboards (owner action).

## Preview and demo separation

- Preview mode uses an in-memory store and is clearly marked as preview.
- Demo deliverables are synthetic and watermarked.
- Production users do not receive fake success responses.
- Preview data is isolated from production persistence.
