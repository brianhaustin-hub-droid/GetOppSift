# OppSift Identity Verification — Country Coverage

## Support levels
- Level 0: Country selectable; no automated profile.
- Level 1: Data extraction (OCR).
- Level 2: Structural validation.
- Level 3: Integrity verification (signature/NFC/barcode).
- Level 4: Additional identity evidence (face/liveness where enabled).
- Level 5: Final reviewed outcome.

## Current coverage
- All 21 countries in the existing country registry are selectable (Level 0 minimum): AU, BR, CA, DE, ES, FR, GB, IN, IE, IT, JP, KE, MX, NG, NL, NZ, PH, PL, SG, US, ZA.
- Universal ICAO passport profile: Level 2 (MRZ check digits, dates, name normalization, cross-field consistency). Applies to all countries.
- Kenya national ID: Level 2 (OCR, ID number structure, dates, name normalization).
- All other national IDs, residence permits, driving licences: Level 0 selectable with manual review route.

## Status matrix (per country)
Each country: selectable = yes; OCR = passport only initially; structure = passport only; issuer authenticity = no (manual review); NFC = no; manual review = yes.

## Limitations
- No national document is marked fully authenticated.
- A Level 2 document is not presented as cryptographically verified.
- Unsupported documents are not auto-rejected; they route to manual review.
