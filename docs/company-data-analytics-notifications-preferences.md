# Company Datasets, Analytics, Notifications and Preferences

Last updated: 2026-12-20

Demo mode uses the in-memory development preview server. Preview state resets when the development server restarts. It is not durable database persistence. Live Supabase tests were not run because staging test accounts and credentials are not configured.

## Datasets

Route: `/company/data` and `/company/data/:datasetId`

APIs:
- `GET /api/v1/companies/datasets`
- `POST /api/v1/companies/datasets`
- `GET /api/v1/companies/datasets/:id`
- `PATCH /api/v1/companies/datasets/:id`

Data model: `CompanyDataset` in `src/types/platformExtended.ts`.

Fields: `id`, `organizationId`, `projectId`, `projectTitle`, `name`, `version`, `status`, `dataTypes`, `schemaSummary`, `itemCount`, `retentionDays`, `piiRedactionPolicy`, `createdByUid`, `createdByEmail`, `createdAt`, `updatedAt`.

Lifecycle: `registered_metadata` -> `schema_validated` -> `archived`.

Behavior:
- Datasets belong to an organization and may be associated with a project.
- Search by name, project, schema summary, data types and PII policy.
- Filter by project and status.
- Sort by created date, name or item count.
- Paginate with `page` and `pageSize`.
- Detail view shows ownership, project link, item count, retention, schema, PII policy, version and timestamps.
- Archived datasets are read-only.
- Cross-organization and cross-project access is rejected by the server.

Storage:
- Cloud file storage is not configured.
- The UI shows a storage-unavailable state.
- No upload, download or file URL functionality is faked.

Permissions:
- Company roles with dataset permission can list, create and update.
- Contributors cannot access company datasets.
- Unauthenticated requests are rejected.

Browser tests: `e2e/company-datasets.spec.ts` (Chromium desktop and mobile via Playwright projects).

## Analytics

Route: `/company/analytics`

API: `GET /api/v1/companies/analytics`

Data sources:
- Company projects.
- Company tasks.
- Contributor assignments.
- Submissions.
- QA reviews.
- Dataset records.

Metrics:
- Total, active and completed projects.
- Tasks created, in progress and completed.
- Contributor assignments.
- Submission and submitted deliverable counts.
- Approved deliverables.
- Pending reviews and revision requests.
- Dataset and archived dataset counts.
- Billable activity is intentionally `null` because no payment provider or usage ledger is configured.

Filters:
- Period: current, previous, custom, all.
- Custom `from` and `to` dates.
- Project.
- Project status.
- Domain/category.

Behavior:
- Aggregation runs on the server.
- Empty, loading and retry states are shown.
- No revenue, savings, forecast or fabricated usage values are shown.

Browser tests: `e2e/company-analytics.spec.ts`.

## Notifications

Route: `/company/notifications`

APIs:
- `GET /api/v1/companies/notifications`
- `POST /api/v1/companies/notifications/:id/read`
- `POST /api/v1/companies/notifications/read-all`

Data model: `CompanyNotificationItem` in `src/types/platformExtended.ts`.

Behavior:
- In-app notifications are persisted in the preview store or Supabase repository.
- Real events create notifications: support replies, team invitations, contributor invitations, invitation acceptance/decline, task submissions, review decisions and revision requests where the repository supports them.
- Unread count, unread filter, pagination, mark-read and mark-all-read are supported.
- Reading a notification updates the unread count.
- Opening a notification navigates to its related record.
- External email delivery is not configured and is reported honestly.

Preferences integration:
- When in-app notifications are disabled in personal preferences, the notification list is suppressed and the UI states that.

Browser tests: `e2e/company-notifications.spec.ts`.

## Preferences

Route: `/company/preferences`

APIs:
- `GET /api/v1/companies/preferences`
- `PUT /api/v1/companies/preferences`
- `GET/PUT /api/v1/companies/preferences/:uid` is not available to other users; ownership is enforced.

Supported personal preferences:
- In-app notifications.
- Email notification preference (stored only; delivery not configured).
- Notification categories: project, quality, talent, billing, system.
- Timezone.
- Date and time format: locale or ISO 8601.

Behavior:
- Preferences are personal to the authenticated user.
- Values persist through reload.
- Invalid timezone or unknown fields are rejected.
- One user cannot view or edit another user's preferences.
- Organization-wide settings are read-only for non-administrators.
- Platform security settings cannot be changed by company users.

Browser tests: `e2e/company-preferences.spec.ts`.

## Preview authentication rate limit

The preview authentication rate limit change is restricted to development/test preview authentication. Production authentication uses the unchanged production limiter. Preview handlers are disabled in production. Existing tests in `tests/supabase-security-hardening.test.ts` verify the production boundary.

## Live infrastructure

- Supabase project: `yelrofltqtqopilosxqt`.
- Live backend tests were not run because staging test accounts and credentials are not configured.
- Cloud file storage is not configured.
- Transactional email is not configured.
- No credentials were requested or invented.