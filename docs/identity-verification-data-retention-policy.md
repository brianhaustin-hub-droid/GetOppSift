# OppSift Identity Verification — Data Retention Policy

## Temporary evidence
- Default maximum retention target: 24 hours.
- Automatic server-side cleanup required (scheduled job).
- Immediate deletion available and idempotent.

## Retained after verification
- Minimal verification status, assurance level, country/document category where necessary, review timestamp, method/check categories, reviewer reference, minimal audit history.
- No full document number, ID images or face templates retained for a green badge.

## Deletion receipts
- Unique receipt reference, timestamp, categories deleted, residual retention disclosure, completion status.
- Backups: provider retention policy applies; cryptographic erasure documented where used.

## Backup limitation
- Provider backups may retain encrypted copies per provider retention policy; disclosed to user.
