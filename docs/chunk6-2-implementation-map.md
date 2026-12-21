# OppSift Part 7 Chunk 6.2 — Contact Submission Security and Persistence Hardening

Date: 2026-12-19

Branch: `feature/oppsift-persistent-backend`

## Changes

- `/api/contact` no longer uses an in-memory fallback. Missing Supabase configuration returns 503. DB failures return 500. Every 201 corresponds to a committed `contact_submissions` row.
- Reference IDs use 12 random bytes (96 bits) with retry on unique violation.
- Rate limiting moved to a database-backed atomic counter (`contact_rate_limits` + `increment_contact_rate_limit` RPC), hashed IP, 10/hour.
- Admin review mutations write audit logs with throwOnError so failures surface.
- Status transitions enforced: new→reviewed, reviewed→closed, reopen via dedicated endpoint. Optimistic concurrency via `expectedUpdatedAt` (409 conflict).
- Admin page handles load errors, expired sessions, authorization errors, in-flight guards, refresh, status badges.

## Migration

- Added `202612190009_chunk6_2_contact_rate_limit.sql` (additive). Applied to `yelrofltqtqopilosxqt`. Total migrations: 9.

## Tests

- `tests/chunk6-contact.test.ts` (local + opt-in live).
- Updated `tests/supabase-security-hardening.test.ts` migration inventory.