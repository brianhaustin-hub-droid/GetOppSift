# OppSift Identity Verification — Fraud Detection

## Implemented checks
- MRZ check-digit validation (document number, DOB, expiry, composite) per ICAO Doc 9303.
- Cross-field consistency (OCR vs MRZ where available, dates, name normalization).
- Date validation and expiry.
- Document profile/version matching (support level).
- Image quality signals (basic; capture issues recorded).
- Duplicate identity risk via keyed HMAC fingerprint (no raw numbers stored).
- Deterministic explainable risk engine with outcomes: low_risk, needs_additional_check, manual_review_required, high_risk_review, technical_failure.

## Not implemented / limitations
- Issuer signature verification: unavailable.
- NFC chip authentication: unavailable.
- Barcode/QR signature verification: unavailable.
- Advanced image tampering detection: limited to capture-quality signals.
- No counterfeit percentage claim; no unexplained AI predictions.
- A failed technical check is not classified as fraud.

## Human review
- Manual review route always available.
- High-risk and unsupported documents escalate to human reviewers.
- Reviewer decisions recorded with reason codes.

## Anti-fraud principles
- Multiple independent signals required before any authenticity statement.
- Thresholds not set from assumptions; documented limitations.
- No global identity blacklist without lawful basis and governance.
