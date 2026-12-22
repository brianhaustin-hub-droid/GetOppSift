# OppSift Testing Guide — Chunk 5

## Standard checks

```bash
bun install --frozen-lockfile
bun run lint
bun run test
bun run build
bun run supabase:check
```

`bun run test` runs the default suites. Live persistence suites are opt-in so normal test runs do not write to the hosted project.

## Live persistence suites

```bash
OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1 NODE_ENV=test node --import tsx --test tests/persistent-workflows.test.ts
OPPSIFT_RUN_LIVE_PERSISTENCE_TESTS=1 NODE_ENV=test node --import tsx --test tests/chunk5-workflows.test.ts
```

Both suites create temporary synthetic identities under the reserved `.invalid` domain (`@oppsift.invalid`), use unique run IDs and delete only records created during that run. They require server Supabase credentials and `SUPABASE_ACCESS_TOKEN` for safe cleanup of append-only audit rows through the Supabase Management API.

### Chunk 5 live suite coverage

- Part 5 workspace bootstrap and synthetic demo labelling.
- CRM organization, contact, note, opportunity update and follow-up persistence; invalid input denied.
- Discovery interview, evidence documentation gate and update.
- Server-side quotation financial calculation, version snapshots, legal checklist, self-approval denial and independent approval; approved quotation edit denied.
- Financial scenario validation (use-of-funds sum), hypothetical flag; funding readiness checklist and independent approval; readiness remediation terminal guard and internal review history.
- Managed pilot stage guard, milestone/risk/feedback/contributor records, self-approval denial, independent approval, closeout summary requirement and closure lock.
- Company task batch/task authoring, publish/archive, assignment, contributor visibility, cross-company denial.
- Company support ticket creation/reply and cross-company isolation; admin status transitions; company settings; billing settings tenant separation.
- Team invitation revoke, cross-tenant revoke denial, invitation acceptance atomic flow and `/auth/me` company role; member role change and self-change denial.
- Admin role listing, self-change denial, grant/revoke; non-admin denial on admin routes.
- Written assessment submission stays `under_evaluation` until admin decision; repeat decision denied; assessment publish and duplicate publish denied.
- Single opportunity create/edit/publish/archive and archived edit denial.
- Payout `paid` denial until payment provider exists; on-hold operational transition; dispute resolution-notes gate and terminal guard.
- Demo reset and public synthetic demonstrations payload.

### Cleanup verification

After the Chunk 5 live run, a read-only count check covered all touched tables and auth users. All counts returned to 0 and no `@oppsift.invalid` users remained.

## Not covered by automated tests

- No browser click-through of every connected screen or the full 224-route catalogue.
- No Google OAuth test (provider is disabled and credentials are absent).
- No payment provider, payout disbursement, cloud storage or external KYC provider test.
- `PATCH /api/v1/companies/invoices/:invoiceId/metadata` is implemented but not included in the live test.
- Hosted pgTAP execution remains deferred under the safety note in `docs/supabase-setup.md`.

## Cloudflare Worker runtime checks (2026-12-22)

- Node unit tests (`bun run test`), lint (`bun run lint`) and the Vite build (`bun run build`) are unchanged and run in CI.
- Local Worker runtime: `bun run worker:dev` (uses `.dev.vars`, git-ignored) serves the built frontend and API at `http://localhost:8787`.
- Browser suites can target the Worker with `E2E_BASE_URL=http://127.0.0.1:8787`.
- The GitHub Actions workflow `.github/workflows/deploy-cloudflare.yml` runs typecheck, unit tests, build and deploys `oppsift-staging` on pushes to the feature branch; production (`oppsift`) deploys only by manual workflow dispatch.
