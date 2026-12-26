# Question bank engineering research

**Date:** December 26, 2026  
**Scope:** A reusable, subject-neutral question bank and safe bulk transfer.

## Standards and specialist-platform lessons

- 1EdTech QTI 3.0 is designed to exchange assessment items, tests, usage data and results across authoring tools, item banks and delivery systems. Its metadata covers interaction types, adaptive behavior, feedback, model solutions and scoring methods. Rander's internal model therefore uses stable IDs, explicit interaction/scoring contracts, curriculum metadata and source references instead of relying on display text. Moodle's official documentation describes version history, draft status, comments, tags and usage visibility as core question-bank capabilities. Its 5.3 notes specifically improve remembered bank selection and bulk actions, confirming that reducing repeated selection and navigation friction is an active product concern. Sources: [Moodle question bank](https://docs.moodle.org/503/en/Question_bank), [Moodle 5.3 question-bank UI improvements](https://docs.moodle.org/503/en/question/edit).\n\nCanvas community discussions describe questions scattered among banks and tools, manual reuse and messy version control. These are practitioner reports, not measured prevalence. Source: [Canvas reuse workflow discussion](https://community.instructure.com/fr/instructure/discussion/664421/rethinking-how-we-build-and-reuse-question-banks-a-better-way).\n\nSources: [QTI 3.0 implementation guide](https://www.imsglobal.org/spec/qti/v3p0/impl/), [QTI assessment/item information model](https://www.imsglobal.org/sites/default/files/spec/qti/v3/info/index.html).
- QTI 3.0 also emphasizes accessibility and supports adaptive testing and portable custom interactions. Rander should preserve a subject-neutral extension path and should not assume every response can be automatically graded. Source: [QTI 3.0 overview](https://www.imsglobal.org/spec/qti/v3p0/oview).
- Canvas Item Banks are useful for reusing questions, but public instructor reports describe tedious one-at-a-time copying, selection state being reset, course migration friction, lost edits and duplicated items. Sources: [Canvas multi-question copy request](https://community.instructure.com/en/discussion/634825/item-banks), [Canvas bank export/import edits and duplicates](https://community.instructure.com/en/discussion/652811/item-bank-edits-are-not-preserved-with-canvas-exports/p1).
- Moodle community reports mention question/category duplication and version management concerns during bulk course-copy workflows. These are anecdotal reports, not representative prevalence data. Source: [Moodle question bank discussion, July 2026](https://www.reddit.com/r/moodle/comments/1uxtxir).

## Product requirements derived from these signals

1. A question has a stable ID and explicit version; content lifecycle is visible (draft, needs review, approved, retired).
2. Every question is aligned to subject, curriculum, textbook edition, grade, lesson, skill and learning objective.
3. Every question must cite one or more source references before it can pass the domain validator.
4. Scoring mode is explicit. Objective formats may have deterministic keys; essays, drawings and other complex interactions require manual/specialist review rather than a guessed key.
5. Choice options must have unique stable IDs and unique normalized text; the answer key must reference an existing option.
6. Bulk transfer accepts a selected set in one plan, preserves stable records, reports missing IDs and unapproved items, and identifies destination duplicates by a normalized content fingerprint scoped to the exact subject/curriculum/grade/edition.
7. The bank must be exportable to standards such as QTI in a later adapter; the internal domain model must not be coupled to a particular vendor's UI.
8. Item metadata should eventually support calibration from real response statistics; a manually assigned difficulty label is not a validated psychometric difficulty estimate.

## Implemented in this slice

- Added `apps/web/src/lib/question-bank.ts` as a subject-neutral versioned question contract.
- Added strict validation for curriculum alignment, skill/objective mapping, source traceability, interaction/scoring compatibility, option uniqueness and numeric tolerance.
- Added normalization for whitespace, Unicode compatibility, Arabic diacritics/tatweel and Arabic/Persian digits.
- Added scoped content fingerprints so duplicate detection is independent of item ID and option IDs but does not merge different textbook editions.
- Added immutable revision checks: approved questions keep a stable ID, revisions increment the version exactly once and return to review; approved records cannot be silently overwritten. Added an explicit lifecycle transition graph so drafts cannot jump directly to approval and retired items cannot be reopened through an ordinary transition. Authorization remains a separate server responsibility.\n- Added a pure bulk-transfer planner that selects many approved questions at once, prevents destination duplicates, and separately reports missing IDs, unapproved/draft items, and context mismatches. The destination subject, curriculum, textbook edition and grade are explicit inputs—even for an empty destination bank—so transfers fail closed instead of silently crossing curriculum boundaries.
- Added `apps/web/tests/question-bank.test.mjs` with regression coverage for validation, transfer boundaries, immutable versions and lifecycle transitions.

## Explicit limitations

- This is a domain layer and pure transfer planner, not a persistent database, bank-management screen, authorization service or live import/export implementation.
- The official bank must remain owner-managed. Student-uploaded material must not be able to publish or mutate official questions. The current module does not enforce identity/role permissions; a trusted server boundary must do so.
- Transfer requires an explicit destination subject/curriculum/grade/textbook-edition context and blocks any mismatch. Cross-curriculum adaptation needs a deliberate re-alignment and re-review workflow, not silent metadata rewriting.
- Difficulty is an editorial label, not psychometric calibration. Calibration needs sufficient anonymized response data and validated statistical methods.
- Tests were authored but not executed. Typecheck, lint and build were not run.
