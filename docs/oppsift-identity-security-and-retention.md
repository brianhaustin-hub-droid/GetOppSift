# OppSift Identity Verification — Security and Retention

## Encryption
- AES-256-GCM. Key from `IDENTITY_EVIDENCE_ENCRYPTION_KEY` (64 hex chars). Disabled when missing/invalid (fail closed).

## Storage
- Bucket: `identity-evidence` (private). Not created until encryption key configured. Evidence upload remains disabled otherwise.

## Deletion
- Authenticated, server-side, idempotent request deletes evidence objects and records, clears extracted/corrected fields, writes receipt.
- Only minimal receipt/audit data remains.

## Retention
- Temporary evidence max 24 hours where configured.
- Protected cleanup job: POST `/api/v1/admin/identity/cleanup-expired` (admin only).
- Scheduler activation (e.g., Supabase pg_cron) not verified in this pass; do not claim automated 24-hour deletion until scheduler run verified.

## Authorization
- Contributors can access only their own cases.
- Admins use `requireRole('admin')`.
- Companies have no identity evidence access.
## Cloudflare runtime note (2026-12-22)

Identity evidence encryption is unchanged: AES-256-GCM with the existing `IDENTITY_EVIDENCE_ENCRYPTION_KEY`, now supplied as a Cloudflare Worker secret. No new key was generated. If the secret is missing, `/api/health` reports `identityEvidenceConfigured: false` and evidence upload stays disabled (fail closed). Evidence remains in the private Supabase Storage bucket `identity-evidence`; nothing moved to R2 or D1. The cleanup schedule stays on the existing Supabase function. See `docs/oppsift-cloudflare-migration-audit.md`.
