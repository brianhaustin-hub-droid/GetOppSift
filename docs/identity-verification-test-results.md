# OppSift Identity Verification — Test Results

## Unit tests
- MRZ parsing and check digits: pass (ICAO synthetic example).
- Name normalization and tolerant comparison: pass.
- Risk engine (unavailable vs pass, never auto low_risk, technical failure distinct, duplicate requires review): pass.
- AES-256-GCM encryption round-trip and disabled-without-key: pass.
- Total suite: 87 tests pass, 0 fail.

## Browser tests
- Existing Playwright suites remain green (not re-run in this phase).
- Identity verification UI updated with privacy controls and delete action; not yet covered by dedicated Playwright spec.

## Live Supabase
- Migration 202612210017 applied to project yelrofltqtqopilosxqt.
- Identity tables created with RLS; writes service-role only.

## Outstanding
- Real-document OCR accuracy not validated (no real IDs used).
- NFC, issuer signature, barcode signature not implemented.
- Biometric production activation disabled pending DPIA.
