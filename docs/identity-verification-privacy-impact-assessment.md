# OppSift Identity Verification — Privacy Impact Assessment

## Purpose
Verify Contributor and Company representative identity for marketplace trust and compliance.

## Data processed
- Country and document type selection.
- Extracted document fields (name, DOB, expiry, nationality, document number) — minimized.
- Temporary evidence images only where human review requires them, encrypted, short-lived.
- Optional biometric data only with separate consent and DPIA approval (currently disabled).

## Sensitive information
- Government ID numbers and images; biometric data (gated/disabled).

## Storage location
- Supabase project yelrofltqtqopilosxqt (existing). Private `identity-evidence` bucket only when encryption key configured.

## Retention
- Default maximum 24 hours for temporary evidence.
- Immediate deletion available via "DELETE MY ID DATA NOW".
- Minimal verification status and audit record may be retained where lawful.

## User rights
- Access, correction, deletion, appeal, manual review request, non-biometric alternative.

## Risks and mitigations
- Raw image leakage: mitigated by local processing, encryption, short retention, deletion, RLS.
- Over-collection: mitigated by data minimisation and purpose limitation.
- Biometric risk: mitigated by gating production activation until DPIA and legal review.

## Outstanding decisions
- DPIA approval before biometric activation.
- Legal review for Kenya Data Protection Act 2019, GDPR, and other jurisdictions.
