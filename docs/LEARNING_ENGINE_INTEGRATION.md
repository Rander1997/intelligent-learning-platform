# Learning Engine Integration

Updated: 31 December 2026

## Content creation and source integrity

The lesson factory accepts a student book and an optional activity/workbook source. A teacher selects the page ranges used for the lesson. Each page citation carries a stable textbook registry ID when one is available; display titles are not used as the primary source key. The converter preserves those IDs in `curriculum.textbookIds` and each lesson citation.

An activity exercise is not automatically treated as taught content. The teacher must map it to one or more exact explanation blocks from the student book and assign an authored learning mode: `retrieval`, `practice` or `transfer`. The curriculum pipeline rejects missing, duplicate, unknown, exercise-to-exercise or non-student-book links.

## Curriculum and lesson quality gates

The factory orchestrator validates the extraction draft and universal lesson before running the official-page scope check, exact citation/evidence grounding, question grounding, the second question-evidence audit, OCR review validation and lesson readiness. OCR-derived citations are blocked until the exact confirmed review session, source-page reference, review revision and referenced regions match.

The readiness report is a review report, not an approval. The lesson lifecycle remains separate:
1. The author submits a source-complete draft.
2. A teacher reviews every generated question candidate and explicitly accepts or rejects it.
3. Approved lesson content closes the review gate and records reviewer identity/time.
4. Publication is a separate explicit transition.
5. Returning or revising the lesson reopens review and invalidates old approval metadata.

## Question bank and learner assessment

The curriculum-question bridge converts only explicitly reviewed candidates to QuestionBankItem drafts. The output lifecycle is `needs-review`; it is not approved for assessment assembly or student delivery. The mapping must name existing curriculum skills and learning objectives and must preserve source citations, choice order and explicit answer keys. Unsupported response types remain manually scored.

The strict activity blueprint binds an approved question version and selected skill to a specific activity-book exercise and its student-book teaching evidence. A finalized attempt is accepted only when its immutable pinned question matches that exact approved version. The learner assessment pipeline then:
- grades only after final submission and exact lesson-source checks;
- blocks provisional, unanswered and manually scored responses from mastery evidence;
- appends the final result to the scoped append-only ledger;
- projects ledger history into the adaptive runtime;
- selects only existing approved practice items with source links.

## Current learner-facing behavior

The reusable `LearningExercise` component is mounted in `LessonPresentationPlayer` and renders beneath explanation scenes. The same exercise section remains available if the visual presentation is absent or fails compilation. The player now has optional inputs for approved question-bank records and the matching activity blueprint. `question-bank-exercise-adapter.ts` checks approval metadata, exact item version, lesson scope, activity citation, student-book evidence, edition and skill mapping before projecting those records into local practice exercises. Unsupported/manual formats remain outside the deterministic grader. The current static curriculum route does not yet load these records through a trusted publication endpoint, so this is a validated delivery hook, not a claim that the approved question bank is already live to students. The player uses the existing local attempt store and device-local learner identity. `LearningProgressPanel` is displayed on the dashboard and reads this local attempt history.

The interface says when a practice result is stored only on the current device. It does not claim account synchronization.

## Production boundaries still open

The project uses Next.js static export for GitHub Pages. The configured `rander-production` Supabase project is active and healthy, but its public schema currently has no application tables, its migration list is empty, and no Edge Functions are deployed. The APP does not yet provide authenticated sign-in, a trusted published-lesson delivery endpoint, a server-side question selection/grading endpoint, or transactional learner-progress persistence.

Therefore:
- browser-saved attempts are device-local practice data, not a trusted cross-device ledger;
- client-visible answer keys must not be used for high-stakes exams;
- learner IDs, teacher approvals, source maps and timestamps supplied by the browser cannot establish server authority;
- the pure assessment pipeline is ready to be called from a trusted server boundary, but must be paired with authenticated identity, ownership checks, atomic storage and server-issued receipts before production cloud sync or secure exams.

## Verification

The repository contains focused Node regression suites for the changed engines and integrations. Run from the repository root:

```bash
pnpm --filter @ilp/web test
pnpm --filter @ilp/web typecheck
pnpm --filter @ilp/web lint
pnpm --filter @ilp/web build
```

These commands were not run during the source-editing session; do not infer passing status from the presence of test files.


## Question-bank approval handoff

When the teacher approves a lesson, the factory now uses one shared reviewer timestamp for the lesson lifecycle and the generated activity blueprint. The factory re-runs the question-bank projection and applies every current candidate decision. Only accepted candidates that have an exact activity exercise, one stable skill, matching student-book evidence, source edition and answer-key contract are promoted to versioned approved QuestionBankItem records. Rejected candidates stay out of the bank.

The automatic review-package builder includes the approved question records, their approval metadata and the matching activity blueprint whenever the approved lesson is restored or updated. This keeps the exported records reproducible without depending on the download button's in-memory state.

This remains a local authoring/export handoff. It is not a persistent authoritative question bank, authenticated teacher authorization service or student publication endpoint. Server-side owner authorization and durable ingestion remain required before the bank can be trusted for production delivery.
