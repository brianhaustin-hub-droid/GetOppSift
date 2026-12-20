# Admin Assessment Operations

Last updated: 2026-12-20

## Scope

This document covers the Admin Phase 1 assessment operations implemented in the
OppSift feature branch. It describes the assessment, attempt, grading, result
publication, question-bank, access-control and audit behavior that is currently
implemented and tested in demo mode.

Demo mode uses the in-memory development preview server. Preview state resets
when the development server restarts. It is not durable database persistence.
Live Supabase paths exist for the same routes in `server/api/v1/persistentRouter.ts`
and `server/repositories/supabasePlatformRepository.ts`, but they were not
executed in this subchunk because staging test accounts are not configured.

## Assessment lifecycle

- Assessments are stored in the development preview store and in Supabase.
- An assessment has a status: `draft`, `published` or `archived`.
- Only `published` assessments are returned to contributors.
- Creating an assessment drafts a new versioned assessment using approved
  question-bank items.
- Publishing or archiving an assessment changes only its status.
- Published assessments cannot be silently rewritten to invalidate historical
  attempts; attempts keep their submitted answers.

## Attempt lifecycle

- A contributor starts an attempt through the supported assessment workflow.
- Attempts store the original submitted answers.
- Administrators cannot edit contributor answers as part of grading.
- Attempts have statuses such as `in_progress`, `under_evaluation`, `passed`,
  `not_passed`.
- The preview store seeds one submitted attempt (`att-prev-1`) for the
  seeded assessment (`adm-assm-prev-1`) so the grading queue is non-empty.

## Grading lifecycle

- The grading queue lists assessment attempts with assessment name, category,
  contributor reference where available, attempt id, status and grading status.
- An administrator opens an attempt to review the assessment instructions,
  questions and submitted answers.
- The administrator records a decision: `passed`, `not_passed` or
  `under_evaluation`.
- An optional score (0-100) and feedback text are accepted.
- The decision is submitted to the server; the UI shows success only after the
  server confirms it.
- Grading records are written to the audit log.

## Automatic scoring

- The existing automatic scoring behavior is preserved.
- This subchunk does not change scoring algorithms.

## Manual grading rules

- Score must be within 0-100.
- Feedback is optional but recommended.
- Draft evaluation is represented by `under_evaluation`.
- Final decisions are `passed` or `not_passed`.

## Result publication and contributor visibility

- Grading updates the assessment result record.
- `scoreReleased` becomes true when the decision is not `under_evaluation`.
- Contributors see only their own results through the contributor assessment
  endpoints.
- Draft or unapproved results are not presented as final outcomes.
- The preview contributor route returns published assessments and results.

## Question-bank operations

- Questions can be listed, searched by domain, created and activated through
  the existing question-bank screens.
- Creating a question requires a prompt of at least 10 characters.
- Questions store domain, format, difficulty, prompt, rubric notes and tags.
- Historical attempts keep their question references.

## Access control

- Only users with the `admin` role can access `/admin/assessment-reviews`,
  `/admin/question-bank`, `/admin/assessment-builder` and related APIs.
- Contributors and company users cannot access admin grading routes.
- Unauthenticated users are redirected to login.
- Server-side authorization guards all grading endpoints.
- Hidden buttons are not used as a security mechanism.

## Audit events

- `admin_assessment_graded` is recorded with actor, target attempt, decision
  and request id.
- Assessment creation and status changes are recorded where supported.

## Preview-mode limitations

- Preview state is in-memory and resets on server restart.
- Live Supabase grading, storage and email remain unconfigured and unverified.
- The seeded preview attempt is synthetic and is not tied to a real contributor
  account.

## Associated browser tests

- `e2e/admin-assessment-grading.spec.ts`
- `e2e/admin-assessment-question-bank.spec.ts`
