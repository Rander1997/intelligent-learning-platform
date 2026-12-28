# Immutable assessment-attempt snapshots

**Date:** December 26, 2026  
**Scope:** Pinning the exact question content and order when a learner begins an assessment.

## Research and product signals

- 1EdTech QTI 3.0 models tests, sections, items, response processing, scoring, metadata and results as interoperable assessment data. This supports preserving the complete item payload and test structure rather than storing only question IDs that must later be resolved against a mutable bank. Sources: [QTI 3.0 overview](https://www.imsglobal.org/spec/qti/v3p0/oview/), [QTI 3.0.1 information model](https://www.imsglobal.org/sites/default/files/spec/qti/v3/info/imsqti_asi_v3p0p1_infomodel_v1p0.html).
- 1EdTech's QTI guidance emphasizes portability across authoring tools, item banks, test construction and delivery systems, including content, scoring and result data. A pinned, versioned payload is a better foundation for later QTI adapters than a reference to the latest mutable bank record. Sources: [1EdTech QTI](https://www.1edtech.org/standards/qti), [QTI implementation guide](https://www.imsglobal.org/spec/qti/v3p0/impl/).
- Instructure's 2026 New Quizzes FAQ documents that importing the same quiz again creates additional copies rather than updating an existing quiz. Its New Quizzes documentation also distinguishes bank-based question management from the student delivery experience. These product behaviors reinforce the need for stable identities and explicit snapshot semantics rather than assuming that a bank reference always means the same content. Sources: [New Quizzes FAQ](https://community.instructure.com/en/en/kb/articles/664245-faq-new-quizzes), [What is New Quizzes?](https://community.instructure.com/en/en/kb/articles/662768-what-is-new-quizzes).
- Public Canvas instructor discussions report item-bank migration friction, lost bank links or question groups, duplicated imported content and edits that do not survive export/import. These are anecdotal practitioner reports, not representative prevalence estimates. See [bank edits and duplicates](https://community.instructure.com/en/discussion/652811/item-bank-edits-are-not-preserved-with-canvas-exports/p1) and [migration discussion](https://community.instructure.com/en/instructure/discussion/663837/new-quizzes-surveys-in-canvas).

## Design implemented

- An attempt snapshot stores its own schema version, attempt and blueprint IDs, deterministic seed, canonical UTC creation timestamp, exact curriculum context, requested question count, ordered question payloads and an integrity digest.
- Every item pins the stable question ID, exact question version, objective assignment, order, existing domain fingerprint and a full-payload content digest.
- Snapshot creation accepts only a complete selected set of approved, structurally valid questions in the exact subject/curriculum/textbook-edition/grade context. Duplicate question IDs and incomplete plans are rejected.
- Validation checks the embedded question payload, identity/version agreement, context, ordering, duplicates, per-question content digest and whole-snapshot digest.
- Retrieval reads the pinned payload only after the entire snapshot validates. It does not resolve IDs against the current question bank, so a later bank revision cannot silently change an in-progress attempt.

## Critical boundaries

- The snapshot module is a pure domain capability. It does not write to a database, reserve bank questions, authenticate a learner, enforce instructor/owner permissions, start a timer, or deliver an exam.
- Production must atomically persist the snapshot and attempt-start receipt on the trusted server before returning questions to the browser. Use a transaction and a uniqueness constraint on the attempt ID; retries must return the same stored snapshot, never rebuild it from the latest bank.
- The integrity digest is a deterministic corruption/tampering checksum, not a cryptographic signature. A hostile client can recompute it. Server-side access control, immutable storage/append-only audit, and optionally a keyed signature are required for adversarial integrity.
- Keep correct answers and scoring keys server-side when the assessment policy requires secrecy. This snapshot is a domain model and must not be serialized wholesale into an untrusted learner response without a server-side projection.
- Accessibility, QTI XML import/export, accommodations, autosave, resume, offline conflict resolution and the live submission/finalization path remain separate integration work.
- Tests were authored but not executed; typecheck, lint and build were not run.

- The snapshot also stores the blueprint's exact objective quotas and optional difficulty quotas. Creation and later validation recount the pinned items and reject any distribution that does not satisfy those exact targets.


## Runtime lifecycle

The immutable snapshot is now complemented by a pure attempt runtime in `apps/web/src/lib/assessment-attempt-runtime.ts`. It provides revision-checked answer saves, idempotent command receipts, stale-tab conflict detection, deadline transitions, immutable final submission and a learner projection that removes scoring keys. See [autosave, resume and final submission research](./ASSESSMENT_ATTEMPT_AUTOSAVE_AND_RESUME.md).

The runtime is not persistence or delivery. The trusted server must validate the complete snapshot, atomically store state and receipts, and return only the learner-safe projection.
## Learner projection privacy rule

The immutable attempt snapshot may retain authorized teacher-review metadata such as choice-specific feedback. The learner projection must not expose either the scoring object or per-choice feedback before the configured result-release policy allows it. In particular, a `QuestionChoice.feedback` string can reveal the correct answer or explain why a distractor is wrong, so it is stripped from every choice in `projectLearnerAttemptView`. The stored snapshot is left unchanged for authorized review.

This projection is a data-minimization safeguard, not an authorization boundary. The trusted server must still authorize the learner, return only that learner's attempt, and apply the result-release policy before exposing any feedback or answer keys.


## Recursive learner-question projection hardening

The learner projection now recursively removes policy-controlled and answer-bearing question metadata, including scoring/grading payloads, correct or accepted responses, model answers, solutions, rubrics, marks/points, response-processing rules, feedback variants, and embedded hint assets. Key matching tolerates common camelCase, snake_case, and kebab-case spellings. Ordinary prompt text, choice labels, and unrelated presentation metadata remain available.

This is intentionally conservative: a future question type must explicitly separate learner-visible prompt content from answer-bearing metadata. Hint delivery and feedback disclosure must go through the dedicated staged disclosure policy, not by embedding private assets in the question payload. The immutable server-side snapshot is not mutated.

This remains a projection-level safeguard, not an authorization boundary or a replacement for server-side learner ownership checks, policy evaluation, and post-submission asset resolution. A new regression test exercises nested metadata and confirms that source snapshot content remains intact.
