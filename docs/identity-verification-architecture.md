# OppSift Global Identity Verification — Architecture

## Overview
OppSift Global Identity Verification is OppSift's own privacy-first, globally extensible identity verification system. It avoids dependence on expensive per-verification services and never claims a document is genuine from a single signal.

## Principles
- Global support: all countries in the existing country registry are selectable; unsupported documents get a manual review route.
- Privacy first: local processing where practical; no indefinite raw document retention; no biometric templates as profile data; no ID data to Company clients.
- No misrepresentation: distinguish document format checked, OCR extracted, MRZ check digits validated, issuer signature verified, chip authenticated, image reviewed, face comparison, liveness, human review, verification completed.

## Modules
- `server/services/identity/countries.ts` — versioned country/document registry and support levels.
- `server/services/identity/mrz.ts` — ICAO Doc 9303 MRZ parsing and check-digit validation (TD1/TD2/TD3/MRV-A/MRV-B).
- `server/services/identity/nameNormalization.ts` — accent-stripping, token-set and Levenshtein tolerant comparison.
- `server/services/identity/dateValidation.ts` — MRZ and ISO date parsing, expiry, age, cross-field consistency.
- `server/services/identity/riskEngine.ts` — deterministic explainable risk assessment.
- `server/services/identity/encryption.ts` — AES-256-GCM application-layer encryption (disabled without key).
- `server/services/identity/duplicateDetection.ts` — keyed HMAC fingerprint (no raw numbers stored).
- `server/services/identity/deletion.ts` — deletion receipts.
- `server/services/identityVerificationService.ts` — case lifecycle, signals, deletion.

## Data model
Tables (migration 202612210017): identity_verification_cases, identity_verification_signals, identity_evidence_records, identity_reviewer_decisions, identity_deletion_receipts. Writes are service-role only; authenticated users have read-only access to own records.

## Storage
Dedicated private `identity-evidence` bucket is NOT created until encryption key is configured. General portfolio/dataset/deliverable buckets are never used for ID documents.

## Biometrics
MediaPipe evaluation is gated; production activation disabled until DPIA and legal review completed. Non-biometric alternative always available.

## Integration
Routes under `/api/v1/contributor/verification/identity/*` and `/api/v1/admin/identity/*`. The contributor Verification Centre (`/contributor/verification`) opens the first-party Identity Verification page (`/contributor/verification/identity`) and the Identity Data Centre (`/contributor/privacy/identity`). No external identity provider session is opened by default.

First-party contributor routes (all require an authenticated session):

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/contributor/verification/identity/case` | Load the contributor's latest case and encryption availability. |
| `POST /api/v1/contributor/verification/identity/case` | Start a case, or resume the active case instead of creating a duplicate. Accepts `consentReference`. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/extracted` | Submit or correct extracted information for review. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/structural` | Record structural validation. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/evidence` | Upload encrypted evidence (front, back, passport, selfie). Disabled when the encryption key is unavailable. |
| `GET /api/v1/contributor/verification/identity/case/:caseId/evidence` | List own evidence metadata and encryption availability. |
| `GET /api/v1/contributor/verification/identity/countries` | Load the country and document registry. |
| `GET /api/v1/contributor/verification/identity/deletions` | List own deletion receipts. |
| `POST /api/v1/contributor/verification/identity/delete` | Delete identity evidence, extracted fields and derived signals. The OppSift account remains. |

## Environment
- `IDENTITY_VERIFICATION_PROVIDER=oppsift_first_party` is the default Worker variable and `.env.example` value.
- Persona is not configured by default. `IDENTITY_VERIFICATION_API_KEY` and `IDENTITY_VERIFICATION_TEMPLATE_ID` stay empty and unused.
- `IDENTITY_EVIDENCE_ENCRYPTION_KEY` enables secure evidence upload. If it is missing or empty, upload stays disabled (fail closed) and the UI says so.

## Contributor UI
- `src/pages/contributor/VerificationPages.tsx`: Verification Centre, Identity Verification, Identity Data Centre, LinkedIn Profile Verification.
- `src/components/contributor/DocumentCapture.tsx`: camera capture and photo upload for document sides. Photos stay in page memory only and are uploaded as base64 JSON to the encrypted evidence endpoint.
- Retention note: evidence records expire 24 hours after upload when secure upload is enabled. Automated expiry cleanup is the separate `supabase/functions/identity-cleanup` job; the UI does not claim it is active until it is verified for the deployment.
- LinkedIn Profile Verification is a separate professional-background review. It never approves identity verification and is never a login method.

## Verification status (2026-12-23)
- Staging Worker `oppsift-staging` deployed with this change: version `3f45c398-5834-4aa0-bf59-b26325809e5a` (`https://oppsift-staging.brianm-haustin.workers.dev`). 14 API checks passed against the staging Worker with a synthetic contributor.
- Local Node preview browser checks passed for desktop (1280px) and mobile (390px): Verification Centre, Identity Verification, camera capture upload path, extracted information review, Identity Data Centre, deletion receipt, LinkedIn review.
- Screenshots: `docs/screenshots/verification-centre-desktop.png`, `docs/screenshots/identity-verification-desktop.png`, `docs/screenshots/identity-verification-mobile.png`.
- Not verified: live camera permission and capture in a real device browser, Playwright suite in this VM (Chromium missing system libraries).
