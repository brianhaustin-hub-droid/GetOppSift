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
- Provider acceptance is not inbox delivery. Owner actions:
  1. Add and verify the sending domain in Resend.
  2. Publish SPF, DKIM and DMARC DNS records.
  3. Set RESEND_API_KEY and EMAIL_FROM_ADDRESS as Worker secrets.
  4. Run password-reset, email-verification and contact-form tests to a real inbox.
  5. Confirm DMARC policy and delivery in an inbox, not only provider acceptance.

## Identity verification

- OppSift uses first-party identity verification only (oppsift_first_party).
- Implemented: document capture, OCR/structural checks, manual review, LinkedIn profile URL review, privacy/data centre.
- Not implemented: third-party document verification, issuer signature, NFC, biometric liveness, cryptographic authentication.
- Raw evidence upload requires IDENTITY_EVIDENCE_ENCRYPTION_KEY and a private storage bucket.
- External identity provider integration is not configured. If an external provider is selected later, the owner must provide credentials and decide the boundary between capture, OCR, structural checks, manual review, third-party verification and cryptographic authentication.

## Payments and payouts

- Internal ledger and admin review are implemented.
- Backend blocks marking a payout as paid without verified provider confirmation.
- Required for real payouts: STRIPE_SECRET_KEY or equivalent, PAYOUT_WEBHOOK_SECRET, payout account onboarding, webhook verification, reconciliation and audit.
- Until then, payout execution remains disabled and payout status stays pending.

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
