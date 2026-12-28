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


## Assessment assembly and item-quality analytics — December 26, 2026

### Additional external evidence

- 1EdTech's QTI accessibility guidance supports alternative text, WAI-ARIA, MathML and HTML5 accessibility features, but explicitly cautions that a format's capability does not itself make an item accessible: authors and delivery applications must implement and review those features. Source: [1EdTech QTI 3 Accessibility](https://www.1edtech.org/standards/qti/accessibility).
- 1EdTech describes QTI as a portable format for item/test content, scoring, response processing and metadata, and recommends conformance certification when procuring compatible products. Sources: [QTI overview](https://www.1edtech.org/standards/qti), [QTI implementation guide](https://www.imsglobal.org/spec/qti/v3p0/impl/).
- Canvas community reports describe imported quizzes becoming disconnected from their item banks, edits not surviving export/import, duplicate questions, and lost question groups. These are concrete practitioner reports, not population-level estimates. Sources: [bank edits/duplicates after export-import](https://community.instructure.com/en/discussion/652811/item-bank-edits-are-not-preserved-with-canvas-exports/p1), [bank links and question groups lost in migration](https://community.instructure.com/en/instructure/discussion/663837/new-quizzes-surveys-in-canvas), [question groups missing after copying](https://www.reddit.com/r/canvas/comments/1v9xf6g).
- Instructure's own 2026 FAQ says a second import creates additional copies rather than updating an existing quiz. Source: [New Quizzes FAQ](https://community.instructure.com/en/en/kb/articles/664245-faq-new-quizzes).

### New product safeguards

- Blueprint-based assembly now requires exact objective quotas summing to the requested test size, and optionally exact difficulty quotas.
- Selection uses a capacitated matching/flow model rather than greedy selection, so a flexible item cannot consume the only candidate needed for another learning objective or difficulty band.
- The planner filters to approved, structurally valid questions in the exact subject/curriculum/textbook-edition/grade context; it can exclude previously used IDs and constrain interaction types.
- Selection is deterministic for a given seed, making a generated form reproducible for audit and review.
- If the bank cannot satisfy the blueprint, the planner reports objective shortages and returns an incomplete plan. It never silently relaxes requirements or invents questions.
- Added classical item-analysis signals: proportion correct (difficulty index), upper/lower 27% discrimination, and point-biserial correlation. The output warns about small samples, duplicate learner rows, extreme facility, negative discrimination and absent score variance. These are review signals only, not automatic item approval or rejection.

### Limitations and interpretation

- Assessment assembly is a pure planner; it does not create a persisted exam, reserve questions, enforce permissions or deliver a test.
- Item analysis expects one observation per learner per item and a meaningful total test score. Point-biserial interpretation is weak for small samples or tests measuring multiple unrelated constructs; human review is required.
- Difficulty labels remain editorial labels. The empirical difficulty index is calculated from actual responses and must not overwrite the editorial label automatically.
- Accessibility metadata, QTI XML packaging/import/export, alternative-text authoring UI and assistive-technology validation are not implemented yet. QTI support must be end-to-end, not merely a file extension.
- The official bank remains owner-managed. Client-side logic is not an authorization boundary.
- Tests were authored but not executed; typecheck, lint and build were not run.


## Immutable attempt boundary

A question-bank revision must never change an assessment already in progress. Rander now has a separate attempt-snapshot domain module that copies the complete approved question payload and pins its ID, version, objective assignment and order. It validates the embedded snapshot independently of the current bank, so the current bank can continue evolving without rewriting historical or active attempts. See [Immutable assessment-attempt snapshots](./ASSESSMENT_ATTEMPT_SNAPSHOTS.md).

This does not yet provide database persistence or delivery. Production must persist the snapshot atomically on the trusted server, keep scoring keys private when policy requires it, and use an append-only attempt receipt/unique attempt ID to make retries return the same snapshot. The checksum is not a cryptographic signature.


## Validation hardening — December 27, 2026

- Bank validation rejects duplicate skill IDs, objective IDs and source references, as well as normalized duplicate tags.
- Numeric scoring rejects repeated accepted values; accepted-text scoring rejects answers that differ only by whitespace, Unicode normalization or Arabic diacritics.
- Item analysis trims learner IDs before duplicate detection and safely reports malformed observation batches/rows rather than treating them as valid evidence.
- These controls reduce accidental inflation of coverage and response counts. They do not replace psychometric calibration or fairness analysis on representative learner samples.
