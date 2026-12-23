# OppSift Global Identity Verification — Architecture

## Overview
OppSift Global Identity Verification is OppSift's own privacy-first, globally extensible identity verification system. It avoids dependence on expensive per-verification services and never claims a document is genuine from a single signal.

## Reconciliation record (2026-12-23)
Two independent implementations were reconciled into one release:

- Google AI Studio commit `cb035d7` on `main` added the nine-step identity wizard, `VerificationCameraStep.tsx`, `LinkedInLogo.tsx`, `verificationStatus.ts`, frontend tests, the `/contributor/verification/data` route, and `AdminVerificationsPage` changes.
- Freebuff commit `83818f8` on `feature/oppsift-persistent-backend` added the first-party case backend integration, consent reference persistence, active-case resume, encrypted evidence upload and listing, Identity Data Centre at `/contributor/privacy/identity`, deletion receipts, and the initial Playwright spec.
- Branch `feature/oppsift-persistent-backend` merged `origin/main` and resolved the conflicts in `bun.lock`, `PlatformPage.tsx`, `PrivacyPage.tsx` and `VerificationPages.tsx`. Every valid change from both sides was preserved.

### Canonical components and routes
| Item | Canonical value |
| --- | --- |
| Camera component | `src/components/contributor/VerificationCameraStep.tsx` |
| Removed duplicate camera | `src/components/contributor/DocumentCapture.tsx` (deleted; it included a selfie step that was removed because authorized selfie/biometric verification is not implemented) |
| Verification Centre | `/contributor/verification` |
| First-party identity verification | `/contributor/verification/identity` |
| Identity Data Centre | `/contributor/privacy/identity` |
| Data Centre backwards-compatible alias | `/contributor/verification/data` → redirect to `/contributor/privacy/identity` |
| LinkedIn professional-profile verification | `/contributor/verification/linkedin` |
| LinkedIn logo | `src/components/logos/LinkedInLogo.tsx` (`#0A66C2` mark, used on Verification Centre, LinkedIn page, contributor profile and admin queue) |
| Admin identity review | `/admin/identity` and `/admin/identity/:caseId` (`AdminIdentityPages.tsx`) |
| Admin LinkedIn/organization review | `/admin/verifications` (`AdminCorePages.tsx`) |

Duplicate Identity Data Centre screens were consolidated into one `IdentityDataCentrePage`. The legacy `IdentityPrivacyCentrePage` export was removed. No references to `DocumentCapture` remain.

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
- `server/services/identityVerificationService.ts` — case lifecycle, signals, encrypted evidence, admin evidence metadata, reviewer decisions, deletion.

## Data model
Tables (migration 202612210017): identity_verification_cases, identity_verification_signals, identity_evidence_records, identity_reviewer_decisions, identity_deletion_receipts. Writes are service-role only; authenticated users have read-only access to own records.

## Storage
Dedicated private `identity-evidence` bucket is used only for encrypted identity evidence. General portfolio/dataset/deliverable buckets are never used for ID documents. Evidence metadata endpoints never return storage paths, raw bytes or decrypted content. Admin case detail returns evidence metadata only; raw images are not exposed in the admin browser UI.

## Biometrics
MediaPipe evaluation is gated; production activation disabled until DPIA and legal review completed. Non-biometric alternative always available. Selfie capture is not offered.

## Frontend route inventory and journeys
- **Contributor sidebar** includes `Verification` → `/contributor/verification`.
- **Verification Centre** (`/contributor/verification`) shows exactly three separate cards:
  1. OppSift Identity Verification → `/contributor/verification/identity`.
  2. LinkedIn Profile Verification (genuine LinkedIn logo) → `/contributor/verification/linkedin`.
  3. Identity Data Centre → `/contributor/privacy/identity`.
- **Settings** has an Identity Data Centre link to `/contributor/privacy/identity`. **Profile** shows the first-party case status for identity and the separate LinkedIn status with the LinkedIn logo.
- **Identity Data Centre** is reachable from the sidebar via Verification Centre, from the identity page action, from Settings, and from the direct route. Refresh on `/contributor/privacy/identity` keeps the authenticated session. `/contributor/verification/data` redirects to the canonical route.
- **Contributor identity journey** (nine steps in `VerificationPages.tsx`):
  1. Intro — loads the latest case through `getIdentityCaseContext()` (case + encryption availability), shows an active-case resume notice and truthful server-side handling status.
  2. Consent — three required consent statements, or the consent reference already recorded on the case.
  3. Country — searchable list from `INTERNATIONAL_COUNTRIES`; support level shown when the registry has a matching country profile. Locked while an active case has moved beyond `not_started`.
  4. Document — Passport (front only), National Identity Card (front + back), Driver's License (front + back). A country/document without a profile is still selectable for manual review and is not auto-rejected.
  5. Instructions — document-specific capture guidelines.
  6. Capture — `VerificationCameraStep`: camera permission states, front/back tabs, camera switching, document framing aspect classes (`1.42/1` passport, `1.586/1` ID-1), capture preview, retake/remove, device-upload fallback (JPEG/PNG/WebP up to 10 MB). When secure evidence upload is disabled, capture is replaced by an honest notice and the contributor can continue to manual information review.
  7. Preview — both required sides with real file metadata. No upload happens before the contributor confirms the final review step.
  8. Review — manual extracted information fields (given names, surname, document number, date of birth, expiry date), accuracy confirmation checkbox, and explicit submit. On submit the page: creates or resumes the case with the consent reference; converts captures to JPEG (max 1800 px, quality reduction to stay under 5 MB) and uploads only sides not already present on the case; submits extracted/corrected information; then shows the status step. Failures are shown and never reported as success.
  9. Status — current case status, case reference, country/document, assurance level, risk outcome, consent reference, active encrypted evidence count, links to update information, the Data Centre and the Verification Centre.
- **Contributor resumption**: navigating away and reopening `/contributor/verification/identity` loads the same case from the server, shows "Active case found" and a "View Current Status" action. `POST /api/v1/contributor/verification/identity/case` returns the existing active case with `resumed: true` and never creates a duplicate.
- **Identity Data Centre** (`/contributor/privacy/identity`) shows: identity data overview, browser storage scan (localStorage/sessionStorage identity keys), data categories held (including active encrypted evidence metadata with expiry), retention status (24-hour expiry; cleanup job not claimed active until verified), consent records, immediate identity-data deletion with confirmation, deletion receipt and history. Deletion removes storage objects first, then evidence metadata, signals and extracted/corrected fields, records a receipt, and leaves the OppSift account intact.
- **LinkedIn journey** (`/contributor/verification/linkedin`): genuine LinkedIn logo, separate professional-profile review statement, public `/in/` URL validation (client and server draft validator), ownership and review-consent checkboxes, submission to `/api/v1/contributor/verification/linkedin` with status `pending_review`. It never changes the government identity case status.

## Camera behaviour (canonical `VerificationCameraStep.tsx`)
- Requests `getUserMedia({ audio: false, video: ... })` only after the user presses **Enable Camera**.
- Handles permission denied, no camera, camera busy, unsupported browser and generic errors with messages and a retry path; file upload is always available as fallback.
- Enumerates video devices, offers **Switch Camera**, and stops the previous stream before starting another.
- Captures a frame to canvas as JPEG in memory and immediately stops all media stream tracks; creates an object URL for preview only.
- Stops all tracks on capture completion, when the user presses **Stop Camera**, when switching front/back or document type, on `visibilitychange` when the tab is hidden, on component unmount, and when leaving the capture step (back/continue).
- Object URLs are revoked when a capture is replaced/removed, when document type changes, when leaving the identity page, and after a successful submission.
- No `localStorage`, `sessionStorage` or `IndexedDB` writes occur for captured or uploaded images.
- File upload accepts JPEG, PNG and WebP up to 10 MB; invalid MIME types, oversized files and undecodable images are rejected with visible errors.

## Admin journey and backend alignment
- `/admin/identity` (`AdminIdentityPages.tsx`): real queue from `GET /api/v1/admin/identity/cases`, search by case/contributor/country/document, status filter, refresh, deletion receipts from `GET /api/v1/admin/identity/deletions`.
- `/admin/identity/:caseId`: case metadata, extracted fields, evidence metadata (side, content type, size, encryption status, expiry, deletion status — no raw images), validation/risk signals, reviewer decision history (`identity_reviewer_decisions` returned as `decisions`), and reviewer decision form (approve, request additional information, decline with reason code + notes, escalate) posting to `POST /api/v1/admin/identity/cases/:caseId/decision`.
- `/admin/verifications` (`AdminCorePages.tsx`): LinkedIn and organization queue only. Legacy `contributor_identity` rows are filtered out so identity decisions cannot target the legacy table. It links to `/admin/identity` for first-party identity cases. The deletion tab reads real receipts from `/api/v1/admin/identity/deletions`, shows counts, and provides an audited **Clean Up Expired Evidence** action calling `POST /api/v1/admin/identity/cleanup-expired`. No fabricated deletion records or "endpoint not configured" placeholder remain.
- Admin identity and verification endpoints require an authenticated admin role (`requireAuth`, `requireRole('admin')`); contributors receive 403.
- All admin pages use `sessionToken` from `usePlatformSession` (the Google commit's `previewToken` reference was invalid and was corrected).

## API integration inventory
First-party contributor routes (all require an authenticated session):

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/contributor/verification/identity/case` | Load the contributor's latest case and `encryptionAvailable`. Consumed by `getIdentityCaseContext()` in the adapter contract. |
| `POST /api/v1/contributor/verification/identity/case` | Start a case, or resume the active case instead of creating a duplicate (`resumed`). Accepts `consentReference`. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/extracted` | Submit or correct extracted information for review. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/structural` | Record structural validation. |
| `POST /api/v1/contributor/verification/identity/case/:caseId/evidence` | Upload encrypted evidence (`front`, `back`, `passport`, `other`; max 5 MB; signature checked). Disabled when the encryption key is unavailable. |
| `GET /api/v1/contributor/verification/identity/case/:caseId/evidence` | List own evidence metadata and encryption availability; ownership enforced (other contributors get 404). |
| `GET /api/v1/contributor/verification/identity/countries` | Load the country and document registry. |
| `GET /api/v1/contributor/verification/identity/deletions` | List own deletion receipts. |
| `POST /api/v1/contributor/verification/identity/delete` | Delete identity evidence, extracted fields and derived signals. The OppSift account remains. |
| `GET /api/v1/contributor/verification/linkedin` | Load LinkedIn review record. |
| `POST /api/v1/contributor/verification/linkedin` | Submit public LinkedIn `/in/` URL with ownership and consent; always `pending_review`. Never mutates identity cases. |

Admin routes:

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/admin/identity/cases` | List first-party identity cases for review. |
| `GET /api/v1/admin/identity/cases/:caseId` | Case detail + signals + evidence metadata + reviewer decisions. |
| `POST /api/v1/admin/identity/cases/:caseId/decision` | Audited reviewer decision (`approve`, `reject`, `request_info`, `escalate`) with reason code and notes. |
| `GET /api/v1/admin/identity/deletions` | List deletion receipts. |
| `POST /api/v1/admin/identity/cleanup-expired` | Audited cleanup of expired evidence. |
| `GET /api/v1/admin/verifications` | LinkedIn/organization queue (legacy identity rows excluded by the UI). |
| `POST /api/v1/admin/verifications/:id/decision` | Decision for LinkedIn/organization queue items. |

Adapter contract additions: `getIdentityCaseContext()` (production adapter reads `case` + `encryptionAvailable` from the real endpoint; preview adapters return in-memory data), plus the existing case, evidence, deletion and LinkedIn methods. No mocked success responses were added; failures surface as visible errors.

## Environment
- `IDENTITY_VERIFICATION_PROVIDER=oppsift_first_party` is the default Worker variable and `.env.example` value. `server/createApp.ts` also defaults the architecture endpoint to `oppsift_first_party`.
- Persona is not configured by default. `IDENTITY_VERIFICATION_API_KEY` and `IDENTITY_VERIFICATION_TEMPLATE_ID` stay empty and unused. Stale Persona references were removed from the admin commercial seed data and trust claims.
- `IDENTITY_EVIDENCE_ENCRYPTION_KEY` enables secure evidence upload. If it is missing or empty, upload stays disabled (fail closed) and the UI says so.

## Test results (2026-12-23)
- `bun run lint` (tsc --noEmit): pass.
- `bun run test`: 91/91 pass (includes Google's `tests/verification-ui.test.ts` and identity crypto/MRZ/name/risk tests).
- `bun run build`: pass.
- Playwright local preview (`e2e/contributor-verification.spec.ts`): 5/5 passed on the `chromium` project and 5/5 on the `mobile` (Pixel 5) project. Coverage:
  - nine-step identity flow with Chromium virtual camera (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`): consent, India unprofiled/manual-review country, National ID front capture, back capture after re-enabling camera, front retake, preview, review/submit, status, resume same case, data centre, alias redirect, deletion receipt, account intact, LinkedIn pending review with identity status unchanged;
  - device-upload fallback with synthetic PNG fixture and preview before upload;
  - unauthenticated redirect for identity and data centre routes;
  - 1440, 1280, 1024, 390 and 360 px viewports with no horizontal overflow, no broken images, and no console errors other than filtered development-preview shell 404 noise;
  - admin preview queue/search/filter/status and real deletion operations tab.
- Deployed staging Worker API checks (`scripts/staging-identity-check.mjs`, synthetic Supabase users, cleaned up after run): 23/23 passed. Covers health/encryption configured, auth, unauthenticated rejection, case creation + consent reference, resume without duplicate, extracted submission, encrypted front/back uploads, own evidence list without object path/base64, cross-contributor list/upload denial, LinkedIn pending review without identity status change, admin queue denial for contributor, invalid token 401, deletion, evidence unavailable after deletion, fields cleared, completed receipt, account intact.
- Deployed staging Worker browser checks (`scripts/deployed-browser-check.mjs`, synthetic Supabase user, cleaned up): 58/58 passed at 1440/1280/1024/390/360 px. Covers login on the deployed Worker, Verification Centre three cards, LinkedIn brand SVG, no legacy wording, identity wizard intro/consent/country, Data Centre sections, browser storage scan, alias redirect, browser refresh on canonical route, LinkedIn separation, no overflow, no broken images, no console errors, no HTTP ≥400 responses.
- Live bundle verification: staging and production serve asset `index-B86f8CF8.js` (same hash as local build for the reconciled commit) containing the consolidated Verification Centre strings and no legacy partner wording.
- Not verified: physical Android/iOS camera hardware. Chromium virtual camera and synthetic uploads passed; real device camera permission and capture remain a separate manual field test.

## Cloudflare deployment status
- GitHub Actions workflow `.github/workflows/deploy-cloudflare.yml` is the single authoritative deployment workflow. It runs for pushes to `feature/oppsift-persistent-backend` (staging) and `main` (production), plus manual dispatch (`deploy_target`: staging/production). It pins actions, checks out the triggering commit, runs a preflight credentials check with exact missing-secret annotations, typechecks, runs unit tests, builds, deploys with `bunx wrangler deploy` directly, and smoke tests `/api/health` and `/contributor/verification`.
- Workflow run `51242290384` on commit `642aba3` failed at the preflight step and reported annotations for both missing GitHub repository secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The earlier failure `51218885834` had the same root cause (missing repository secrets), not a Wrangler or build fault. The owner then added the secrets: **workflow run `51246283518` on commit `f378207` completed success** through preflight, install, typecheck, 91 unit tests, build, deploy staging Worker (version `1870c2f0-f7b8-409a-b8c6-2ccbbd284bce`) and staging smoke tests.
- Local authenticated Wrangler deployment from commit `f378207` also succeeded: staging Worker version `c70cb958-c6a7-4f28-bd49-8144b4d01ec2` and production Worker version `480ae5f4-06a4-49b9-9bd8-c963d4fff91d`. The validated release was merged into `main` at `af4788c` (PR #26). The `main` push triggered automated production deployment: workflow run `51248081274` completed **success** and production Worker `oppsift` serves version `9f9e0782-217f-4f4f-a3b1-42eee89c20e9`. Staging now serves version `c2468d16-d1b9-4407-b6de-e4f10c98268c` from `af4788c`. Live checks after merge: staging API 23/23, staging browser 58/58, production browser 58/58; production `/api/health` green and `/contributor/verification`, `/contributor/verification/identity`, `/contributor/privacy/identity`, `/contributor/verification/linkedin` return 200. Live production and staging asset `assets/index-CrSt6b-G.js` SHA-256 prefix `364c9233ab94cf5a0a2f` matches the local build; legacy partner hits 0. Playwright Demo run `51248081312` on `af4788c` also completed success.
- `https://oppsift-staging.brianm-haustin.workers.dev/api/health` and `https://getoppsift.com/api/health` both report `status: ok`, `supabaseConfigured: true`, `storageConfigured: true`, `identityEvidenceConfigured: true`, `previewEnabled: false`. `/contributor/verification`, `/contributor/verification/identity`, `/contributor/privacy/identity` and `/contributor/verification/linkedin` return 200 on both.
- GitHub repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are now present; automated staging (`51246283518`, `f378207`) and production (`51248081274`, `af4788c`) deployments succeeded. Never commit or paste secret values.
- External checks observed on the commit: a Cloudflare `Workers Builds: oppsift` check failed and a `Vercel Preview Comments` check is present. These are external GitHub app integrations, not repository workflows. Disable the Vercel integration and the Cloudflare Workers Builds Git integration (or configure only one) so only the reviewed GitHub Actions workflow deploys Workers.

## Future roadmap milestones (not part of current capability claims)
1. Physical Android camera verification (manual field test on real devices).
2. Real production-browser regression coverage in CI with synthetic Supabase accounts.
3. Global OCR integration with appropriate commercial licensing.
4. Document authenticity verification through trusted issuer mechanisms.
5. ePassport NFC validation.
6. Biometric liveness only after full privacy and legal assessment.
7. Further country/document coverage.
8. Identity retention scheduler execution monitoring.
9. Production monitoring and alerting.

## Remaining genuine blockers / limitations
- GitHub repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are missing, so GitHub Actions cannot deploy staging or production until the owner adds them. Local Wrangler deployments succeeded.
- `www.getoppsift.com` Custom Domain is not attached (owner action in Cloudflare dashboard).
- Render service still exists (`https://oppsift.onrender.com/api/health` 200, old version with `identityEvidenceConfigured:false`) and can now be deleted after cutover (Cloudflare production health is green with `identityEvidenceConfigured:true`); external Vercel integration still present as a GitHub check and must be disconnected in the dashboards.
- Automated 24-hour evidence cleanup is implemented as an Edge Function and admin-triggered endpoint, but the deployment's scheduled run is not claimed active until verified.
- OCR, issuer signature verification, ePassport NFC and biometric liveness remain unimplemented by design.
- Physical camera devices were not tested; Chromium virtual camera was tested.
