# Assessment-to-Learning-Ledger Bridge

## Purpose

The assessment pipeline previously had two useful but separate pieces: source-aware assessment finalization and an append-only learner progress ledger. This bridge connects them without allowing unverified feedback or loose book/page references to become mastery evidence.

## Contract

`appendFinalizedAssessmentToLedger` accepts only:

- Feedback that passes the existing assessment quality gate and exact-lesson traceability check.
- A valid lesson and a valid ledger scoped to the same learner, lesson, and content scope.
- A trusted activity context with explicit item ID, assistance level, learning mode, event time, and server-recorded time.
- A direct lesson block reference for every assessed criterion. A citation to a book or page alone is insufficient.

It emits one assessment event containing the final verdict, exact source block IDs, activity-authored learning mode, assistance, and optional response metadata. The bridge does not grade answers, invent skill mappings, infer learning mode from response behavior, or establish user authorization.

## Retry and conflict behavior

The attempt ID is the ledger event ID. An identical retry preserves the original sequence and is returned as a duplicate. Reusing that ID with a different event payload is rejected by the ledger's conflict check. This makes client retries safe at the pure reducer boundary; durable idempotency still requires a database uniqueness constraint and transaction at the server boundary.

## Security and production boundary

This is a pure domain bridge, not a persistence or authorization implementation. Production integration must derive learner identity and recorded time on the server, authorize the learner against the lesson and content scope, validate the activity item against the approved lesson blueprint, and append under a transaction or compare-and-swap sequence check. Never trust a browser-supplied learner ID, actor role, timestamp, source block ID, or learning mode as authoritative.

The bridge deliberately requires all criteria to resolve to actual lesson block IDs. The existing general traceability checker also permits citation IDs for explanatory purposes; those citation-only references cannot independently update progress.

## Tests

`apps/web/tests/assessment-ledger-bridge.test.mjs` covers accepted projection, citation-only rejection, uncertain grading rejection, scope mismatch, identical retry, and conflicting attempt reuse. The tests have been authored but have not been executed in this environment.


## Approved activity blueprint binding

The bridge now also requires a server-loaded `assessment-activity-blueprint/1.0` with approved status, approving teacher identity and approval time. The selected item ID must exist exactly once in that blueprint, and its source exercise block and learning mode must match the attempt context. The approval time cannot be later than the server recording time. The referenced lesson block must actually be an exercise, the lesson must be approved or published, and every assessment criterion must cite that exact exercise block.

This validates consistency between the assessment event and the trusted activity definition. It does not cryptographically prove that a browser did not forge the blueprint: the production caller must load it from the authoritative server-side curriculum/activity store and must never accept a client-submitted blueprint as trusted input.


## Activity blueprint generation from reviewed lesson content

`buildApprovedAssessmentActivityBlueprint` now derives the approved activity allow-list from the reviewed lesson itself. It accepts only approved/published lessons with reviewer identity and review timestamp, and includes only exercise blocks with an explicitly authored `learningMode` plus non-empty `evidenceBlockIds` resolving to other blocks in the same lesson. Legacy exercises are excluded rather than assigned an inferred learning mode. The blueprint item identity is the exercise block ID, and its activity source is that same exact block.

The exercise content contract now supports optional `learningMode` and `evidenceBlockIds`. When present, `exercise-runtime` carries those exact IDs into `LearningAttempt.sourceBlockIds` and criterion `sourceRefs`, together with the exercise block ID. Bibliographic page citations remain present but are not substituted for lesson block evidence. This creates a concrete provenance path from authored exercise → learner attempt → approved activity blueprint → progress ledger.

Important boundary: the builder is deterministic domain logic, not approval authority. Production must load the reviewed lesson and its review metadata from the trusted server store; never accept a browser-supplied lesson or blueprint as proof of approval. Exercises without explicit evidence remain usable for local practice but cannot claim long-term learning-mode mastery evidence.


## End-to-end exercise feedback identity

`submitLearningExercise` now replaces the pure grader's placeholder feedback attempt ID with the same stable attempt ID used by the persisted `LearningAttempt`, before returning feedback to the caller. This allows the finalized exercise feedback to retain a stable idempotency identity when passed to a trusted result-release/ledger workflow. Blank attempt IDs are rejected. The browser-local submission store remains a prototype persistence adapter and is not a trusted ledger store.

The bridge now requires each assessed criterion to reference both the approved exercise block and at least one distinct taught-content block. Referencing only the exercise itself is insufficient: it proves which activity was answered but not which lesson content supports the criterion. This closes an evidence-quality gap that a simple membership check would otherwise miss.

The evidence contract is intentionally stricter than a generic block reference: an exercise cannot cite itself or another exercise as its conceptual evidence. Evidence IDs must resolve to non-exercise lesson blocks, such as explanation, worked-example, formula, diagram, table, or source-analysis content. This prevents the activity from being treated as proof of the concept it is supposed to assess.


## Learner exercise interaction states and disclosure limits

The learner exercise card now has explicit completion behavior: after a response is submitted, answer controls are locked to prevent accidental mutation of the recorded attempt; a deliberate "new attempt" action clears the draft and creates a fresh attempt ID on the next submission. Learners can place a temporary review marker on the current page, with accessible pressed state and visible keyboard focus. Reduced-motion preferences suppress choice transitions.

The UI explicitly says that the attempt is stored on the current device and has not been synchronized to the learner account. This wording is intentional: the current app is configured with Next.js static export, and the component still uses the browser-local storage adapter. The IndexedDB outbox and sequential sync transport are infrastructure primitives only; no authenticated assessment endpoint is currently configured.

Security boundary: current local practice content is delivered to the browser, including the deterministic answer key used by the client grader. Therefore this mode must not be represented as a secure/high-stakes examination. Secure exam delivery requires server-side question selection, answer-key isolation, authenticated ownership checks, transactional attempt writes, server-issued receipts, and result-release enforcement. Never treat an accountScope string or browser-generated approval metadata as authorization.

The submit handler also uses a synchronous re-entry guard. It is set before local grading/storage begins, reset only when the storage operation fails or the learner explicitly starts a new attempt, and keeps callback/rendering failures distinct from persistence failures.


## Curriculum-generated question and exercise integration

The activity blueprint now has a strict question-bank mode. It accepts only question records that are already approved in the question bank, match the lesson's subject/curriculum/grade/edition, refer to the exact activity-book exercise citation, and carry a teacher-selected skill that is declared on the question. Every linked exercise must point to one or more distinct, source-cited student-book teaching blocks. Question version and skill mapping are pinned in the blueprint and checked again when a learner attempt is appended.

The curriculum-question projection is intentionally a draft-conversion step only. It emits QuestionBankItem records in `needs-review`; it does not approve them, publish them, or make them selectable by a learner. Choice lists, numeric keys and accepted text must match the source candidate; essay, matching, ordering and drawing are manual-scored only unless a subject-specific verifier is separately implemented and approved.

The new `completeLearnerAssessmentPipeline` orchestrates a finalized immutable attempt, exact approved question-version matching, source-grounded grading, activity mapping, append-only ledger writes and adaptive runtime planning. It is a pure domain operation. The caller must load all trusted records and persist the returned ledger atomically; it does not authenticate the browser or perform a database write.

The local student UI remains a practice surface only. The application is currently statically exported, and the configured Supabase project has no application tables or Edge Functions yet. Do not treat local storage, browser-generated learner IDs or a client-provided approval record as a trusted cross-device learner store or secure exam authority.


## Approved question-bank practice projection

`projectApprovedQuestionBankItemsToLearningExercises` validates approved question records against the exact lesson and approved activity blueprint before creating the exercise blocks rendered by `LessonPresentationPlayer`. The blueprint pins the question version, activity block, teacher-selected skill and learning mode. The question source refs must resolve to the exercise source and at least one linked student-book teaching citation. The blueprint reviewer identity and timestamp must exactly match the approved lesson review record.

This is a local practice projection. It does not authenticate its caller, unlock a secure exam or replace the immutable server-authorized attempt pipeline. The player accepts the records only as optional inputs from a trusted loader; the current static app does not yet contain an authenticated published-question delivery endpoint.


## Teacher approval and versioned question-bank handoff

The lesson-factory approval transition now promotes only explicitly accepted candidates to approved version-1 QuestionBankItem records. The mapping is revalidated at the point of approval and must pin a single skill, a specific activity exercise, the linked student-book teaching block, the exact source edition and an exact source-derived scoring key. Rejected candidates are excluded; missing, stale or unknown accepted decisions fail closed.

The activity blueprint is created with the same reviewer identity and timestamp as the approved lesson. It pins the question version, activity block, skill and learning mode. The automatic lesson-review package includes both the approved records and the blueprint after a successful approval, including when the saved workspace is reloaded.

This is still a local review/export package, not a persistent authoritative bank or secure delivery service. The approved records must pass through a trusted, owner-authorized server ingestion boundary before student delivery.
