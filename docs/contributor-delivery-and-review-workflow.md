# Contributor Delivery and Company Review Workflow

Last updated: 2026-12-20

This document describes the development-preview task delivery lifecycle shared between Company and Contributor preview sessions.

## Task lifecycle

1. Company creates a task with `POST /api/v1/companies/tasks`. Status starts as `draft`.
2. Company publishes it with `PATCH /api/v1/companies/tasks/:taskId` using `status: "published"`.
3. Only published tasks can be assigned.

Status transitions:
- `draft` -> `published` or `archived`
- `published` -> `archived`
- `archived` -> no further transitions

## Assignment lifecycle

1. Company assigns an eligible contributor with `POST /api/v1/companies/tasks/:taskId/assign`.
2. The assignment is stored in the shared development-only preview store.
3. Assignment status starts as `available`.
4. Contributor accepts with `POST /api/v1/contributor/tasks/:taskId/accept`, changing status to `accepted`.
5. Saving a draft changes assignment status to `in_progress`.
6. Submitting changes assignment status to `awaiting_review`.

Contributor listing uses `GET /api/v1/contributor/tasks` and returns only assignments for the authenticated contributor.

## Draft lifecycle

- Contributor saves a draft with `POST /api/v1/contributor/tasks/:taskId/draft`.
- Drafts are stored with status `draft`.
- Drafts are not shown as finally submitted.
- A draft can be updated while the effective submission status is `draft` or `revision_required`.
- While work is `awaiting_review`, `approved`, or `rejected`, draft updates return HTTP 409.

## Submission lifecycle

- Contributor submits with `POST /api/v1/contributor/tasks/:taskId/submit`.
- Submission status becomes `awaiting_review`.
- Submission records include a reference, version, response payload, timestamp, and status.
- A company QA review item is created for the company workspace.
- Submitting does not auto-approve work.

## Review lifecycle

- Company reads its QA queue from `GET /api/v1/companies/workspace`.
- Company records a decision with `POST /api/v1/companies/quality/:reviewId/decision`.
- Supported decisions: `approved`, `revision_requested`, `rejected`, `escalated`.
- Company can only review records belonging to its own organization.
- Contributors cannot approve their own submissions.

## Revision and resubmission lifecycle

- When company requests revisions, the contributor submission maps to `revision_required`.
- Contributor sees reviewer feedback in `/contributor/submissions` and `/contributor/workspace/:taskId`.
- Contributor edits and resubmits.
- Resubmission increments the submission version and creates a new QA review item.
- The company quality queue keeps the older review item as history and shows the new pending review item.
- Company can approve, request revision again, or reject the updated submission.
- Final status and feedback are visible to the contributor in both submission list and workspace.

## Contributor API routes

- `GET /api/v1/contributor/tasks`
- `GET /api/v1/contributor/tasks/:taskId`
- `POST /api/v1/contributor/tasks/:taskId/accept`
- `POST /api/v1/contributor/tasks/:taskId/draft`
- `POST /api/v1/contributor/tasks/:taskId/submit`
- `GET /api/v1/contributor/tasks/:taskId/submission`
- `GET /api/v1/contributor/submissions`

## Company API routes

- `POST /api/v1/companies/tasks`
- `PATCH /api/v1/companies/tasks/:taskId`
- `POST /api/v1/companies/tasks/:taskId/assign`
- `GET /api/v1/companies/tasks/:taskId/submissions`
- `GET /api/v1/companies/workspace`
- `POST /api/v1/companies/quality/:reviewId/decision`

## Permissions and isolation

- Contributor endpoints require an authenticated contributor role.
- Company task and review endpoints require company permissions and organization matching.
- Assignment ownership is checked on the server for contributor read, accept, draft, submit, and submission status routes.
- Unassigned contributors receive HTTP 403 for private task operations.
- Unauthenticated requests receive HTTP 401.
- Company review endpoints reject contributors with HTTP 403.

## Preview-mode limitations

- Shared assignment, submission, and review state is in memory on the development server.
- It is shared across browser contexts while the development server process stays alive.
- It is not durable database persistence and resets when the server restarts.
- Preview authentication is disabled in production.

## Production Supabase limitations

- Live Supabase lifecycle testing was not run because configured staging test accounts were not available in this environment.
- The production Supabase-backed workflow remains separate from the development preview store.
- External file storage is not configured. Text and structured payloads are supported. No uploaded files or download URLs are fabricated.

## Automated tests

- `e2e/company-contributor-cross-role.spec.ts`
  - Full task assignment, contributor acceptance, draft save/edit, submission, company revision request, contributor feedback visibility, resubmission, company approval, and contributor final status.
  - Security and invalid transition checks for unauthenticated access, unassigned task access, contributor self-review attempt, and locked draft overwrite.
- `e2e/company-task-lifecycle.spec.ts` covers task authoring, publishing, assignment, and practice submission flows.
- `e2e/company-quality` is not a separate file; company review actions are covered in the cross-role spec.
