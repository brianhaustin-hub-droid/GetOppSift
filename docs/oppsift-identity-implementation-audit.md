# OppSift Identity Verification — Implementation Audit

Date: 2026-12-21

## Scope
Audit of identity-verification implementation on branch `feature/oppsift-persistent-backend`.

## Status Matrix

| Capability | Status |
|---|---|
| Global country/document registry | Implemented (21 countries, universal passport profile, Kenya national ID profile) |
| TD1/TD2/TD3/MRV-A/MRV-B MRZ parsing and check digits | Implemented and unit-tested |
| Name normalization and comparison | Implemented and unit-tested |
| Date validation | Implemented and unit-tested |
| Deterministic risk scoring | Implemented and unit-tested; never returns low_risk automatically |
| AES-256-GCM encryption | Implemented and verified end to end against private `identity-evidence` bucket; disabled when key missing (fail closed) |
| Keyed HMAC duplicate detection | Implemented (requires secret) |
| Verification cases, signals, evidence, reviewer decisions, deletion receipts | Schema + service implemented |
| Contributor identity endpoints | Implemented |
| Admin identity endpoints | Implemented (list, detail, decision, cleanup, deletions) |
| Identity evidence storage configuration | Private `identity-evidence` bucket created; upload verified end to end |
| Immediate deletion | Implemented server-side; idempotent-ish; receipts returned |
| Privacy controls UI | Implemented in contributor identity page and privacy centre |
| Admin identity review UI | Implemented |
| OCR | Not implemented (gated) |
| Biometric liveness / face comparison | Not implemented (gated) |
| NFC passport-chip verification | Not implemented (gated) |
| Issuer-signed barcode verification | Not implemented (gated) |
| Cryptographic issuer validation | Not implemented (gated) |
| 24-hour automated cleanup | Protected job implemented and verified; pg_cron job `identity-cleanup-daily` active at 03:00 UTC |
| Playwright identity journeys | Live Supabase API coverage added and passing: 14 desktop/mobile tests |

## Screens and Routes

Contributor:
- `/contributor/verification` — VerificationOverviewPage
- `/contributor/verification/identity` — IdentityVerificationPage
- `/contributor/privacy/identity` — IdentityPrivacyCentrePage

Admin:
- `/admin/identity` — AdminIdentityVerificationPage
- `/admin/identity/:caseId` — AdminIdentityVerificationPage

## Endpoints

Contributor:
- GET `/api/v1/contributor/verification/identity`
- POST `/api/v1/contributor/verification/identity/session`
- GET `/api/v1/contributor/verification/identity/case`
- POST `/api/v1/contributor/verification/identity/case`
- POST `/api/v1/contributor/verification/identity/case/:caseId/extracted`
- POST `/api/v1/contributor/verification/identity/case/:caseId/structural`
- GET `/api/v1/contributor/verification/identity/case/:caseId/signals`
- GET `/api/v1/contributor/verification/identity/countries`
- GET `/api/v1/contributor/verification/identity/deletions`
- POST `/api/v1/contributor/verification/identity/delete`

Admin:
- GET `/api/v1/admin/identity/cases`
- GET `/api/v1/admin/identity/cases/:caseId`
- POST `/api/v1/admin/identity/cases/:caseId/decision`
- GET `/api/v1/admin/identity/deletions`
- POST `/api/v1/admin/identity/cleanup-expired`

## Tests
- Unit: 87 pass, 0 fail.
- Lint: pass.
- Build: pass.

## Remaining Blockers
- OCR, biometrics, NFC, issuer signature, barcode signature not implemented and must remain gated.
- Production runtime must set `IDENTITY_EVIDENCE_ENCRYPTION_KEY` (value intentionally not committed); encrypted evidence upload is verified locally and in staging.
- Browser-level UI journeys for identity screens are not yet viewed; live Supabase API coverage passes 14 desktop/mobile tests.
## Phase 2 Update (2026-12-21)

- Admin navigation includes Identity Verification.
- Deletion uses pending receipt, storage-first/database-second deletion, clears extracted and corrected fields and derived signals, and records completed/failed status.
- Expired evidence cleanup deletes storage objects first and removes only successful database records; failed records remain retryable.
- Private `identity-evidence` bucket created and encrypted evidence upload verified end to end.
- Supabase Edge Function `identity-cleanup` deployed and active pg_cron job scheduled at 03:00 UTC.
- Live Supabase Playwright coverage added and passing: 14 desktop/mobile tests covering case creation, extracted submission, admin decision, deletion, isolation, company access, and manual review.
- Health endpoint reports `identityEvidenceConfigured`.
- OCR, biometric, NFC, issuer signature and barcode verification remain intentionally unimplemented.
