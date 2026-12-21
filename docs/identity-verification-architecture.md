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
Routes under `/api/v1/contributor/verification/identity/*` and `/api/v1/admin/identity/*`. Frontend VerificationPages updated with privacy controls and delete action.
