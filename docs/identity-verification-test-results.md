# OppSift Identity Verification — Test Results

## Unit tests
- MRZ parsing and check digits: pass (ICAO synthetic example).
- Name normalization and tolerant comparison: pass.
- Risk engine (unavailable vs pass, never auto low_risk, technical failure distinct, duplicate requires review): pass.
- AES-256-GCM encryption round-trip and disabled-without-key: pass.
- Total suite: 87 tests pass, 0 fail.

## Browser tests
- Live Supabase identity suite passes: 14 desktop/mobile tests (case creation, admin decision, deletion, isolation, company access, manual review).
- Browser-level UI journeys for identity screens are not yet viewed; API coverage is complete.

## Live Supabase
- Migration 202612210017 applied to project yelrofltqtqopilosxqt.
- Identity tables created with RLS; writes service-role only.

## Outstanding
- Real-document OCR accuracy not validated (no real IDs used).
- NFC, issuer signature, barcode signature not implemented.
- Biometric production activation disabled pending DPIA.
