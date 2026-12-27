# Personal PDF learning activities

## Scope and trust boundary

The activity generator consumes only one validated `personal-pdf` learning graph. It does not read the official curriculum library, access another student's document, persist generated activities, publish quizzes, or promote proposed content. Every generated item starts as `proposed` and carries document, page, source excerpt, OCR word indexes, confidence, and the IDs of the source nodes and relationships.

## Generation rules

Implemented in `apps/web/src/lib/pdf-learning-activities.ts`:

- Multiple choice requires a confirmed question, at least two confirmed options connected by confirmed `has-option` edges, and exactly one confirmed answer connected by a confirmed `answers` edge.
- The answer text must normalize to exactly one of the linked option texts. If it does not, generation is skipped instead of guessing or silently correcting the key.
- Short answer requires a confirmed question and a confirmed answer edge.
- Flashcards require a confirmed definition-to-term `defines` relationship.
- Explanations are attached only when a confirmed `explains` edge connects a confirmed explanation to the question or answer.
- Proposed, merely reviewed, and rejected nodes/edges are excluded. A manually confirmed item with unknown OCR confidence may be used; known confidence below the configurable threshold is excluded.
- Arabic diacritics, tatweel, punctuation, spacing and case are normalized for duplicate detection. IDs are deterministic for the same document, activity kind, prompt and answer.
- Source evidence remains separate from the display text and includes page number, exact excerpt, OCR word indexes, confidence, and graph provenance IDs.
- Invalid graphs and invalid confidence thresholds produce no activities.

The personal PDF review panel offers an on-demand preview, then allows the student to save candidates into a persistent activity bank belonging only to the selected personal PDF. The source knowledge graph must be saved before generation; editing that graph clears stale preview candidates. Existing activity IDs are idempotent and saving them again never resets a learner's review progress; an ID collision with different ownership, content or evidence aborts the batch. Each candidate stays proposed until a person approves or rejects it. Approved activities can be reviewed with Again / Hard / Good / Easy ratings; decisions and a bounded review history are stored locally in IndexedDB. The bank is removed atomically with its source PDF. The schema is isolated from the official curriculum library.

The first scheduling implementation is intentionally transparent and conservative, not FSRS: Again schedules a short retry and resets the repetition streak; Hard, Good and Easy increase intervals using a small ease factor with bounds. A default daily session limit of 20 overdue approved activities prevents the interface from presenting an unbounded backlog at once. The selector prioritizes the earliest due items and then lapse count. This is an initial policy to validate with learner data, not a claim of optimal retention. The schedule engine is isolated so it can later be replaced by a tested FSRS implementation without changing the activity provenance model.

## Competitive research and product decisions (December 2026)

- A 2026 quantitative usability study of Anki Desktop (20 participants; 75% had not previously used that desktop client) found cognitive overload, fragmented card-management views, hidden actions, terminology barriers and weak feedback. Rander therefore keeps the beginner workflow contextual and labels moderation and scheduling decisions in plain Arabic: https://quantux.telecom-paris.fr/2026/03/02/a-quantative-analysis-of-anki-desktop/
- A 2026 BMC Medical Education cross-sectional study of medical students reported that about 42.5% of Anki users encountered technical issues; creating cards, keeping up with reviews and managing large decks were recurring challenges, and card creation was time-consuming for about half of respondents. This is a specific student sample, not a universal rate: https://pmc.ncbi.nlm.nih.gov/articles/PMC13126877/
- Quizlet review pages include complaints about ambiguous duplicate answers, large-set synchronization, limited structure for longer content, and repetitive or poorly matched test choices: https://www.capterra.com/p/202775/Quizlet/reviews/ and https://www.g2.com/categories/study-tools
- A recent user report described AI-created questions with wrong answers; Quizlet's own help center acknowledges that user-created sets can contain typos or incorrect information: https://www.reddit.com/r/quizlet/comments/1x3tkga/ai_is_ruining_quizlet/ and https://help.quizlet.com/hc/en-us/articles/360030894831-Typos-or-incorrect-information

These reports informed safeguards rather than a claim that Rander is already better in measured outcomes: source-linked answers, human approval, duplicate-safe persistence, per-document ownership, visible review history, and a bounded default session. The daily cap is a usability guardrail; the student can still see total due volume and the scheduling policy should be tuned using future usability studies.

True/false generation is intentionally withheld in this schema version: there is no explicit assertion/negation or verified-false relationship. Converting arbitrary statements into false statements would require inventing or mutating facts. Add a dedicated, reviewed proposition model before supporting that activity type.

## Competitive research translated into safeguards

Public user reports describe AI-generated wrong answers or content being merged across flashcards, repeated questions, weak or unrelated multiple-choice distractors, and subscription/advert interruptions. These are individual reviews and discussions, not representative quality measurements:

- Quizlet users report wrong answers in AI-generated practice and accidental merging of content from separate cards: https://www.reddit.com/r/quizlet/comments/1x3tkga/ai_is_ruining_quizlet/ and https://www.reddit.com/r/quizlet/comments/1x4xaai/ai_audio_transcription_is_it_slop/
- A Trustpilot review describes repeated questions and unrelated distractors in a practice test: https://www.trustpilot.com/review/www.quizlet.com?page=2
- Capterra and Software Advice reviews mention duplicate/indistinguishable answers, large-set sync friction, and limited organization: https://www.capterra.com/p/202775/Quizlet/reviews/ and https://www.softwareadvice.com/product/486629-Quizlet/reviews/
- Anki community feedback highlights a steep learning curve and excessive review load when decks are overproduced: https://www.reddit.com/r/Anki/comments/1kbwsv7

Rander's response in this slice is deliberately conservative: no answer inference, no cross-card context mixing, answer-option matching, deterministic duplicate suppression, provenance on every candidate, and no automatic publication. A later scheduling layer should also cap daily workload and let students control session size.

## Verification status

Eleven regression tests were authored in `apps/web/tests/pdf-learning-activities.test.mjs`. They cover confirmed-only inputs, missing and ambiguous answers, option matching, low-confidence evidence, manually confirmed evidence without a confidence score, duplicate suppression, stable IDs, invalid graph scope, provenance, exclusion of unconfirmed options, and ambiguous short-answer rejection. Tests, typecheck, lint, build, browser testing and deployment have not been run in this environment.


## Persistence and regression coverage

The local PDF database is upgraded from schema version 6 to 7 with a separate `learning-activities` object store and indexes for document ownership and due date. Editable PDF archives are upgraded to version 4: the activity bank, approval decisions, due dates, interval state and review history are included in the SHA-256-protected payload. Import still accepts archive versions 1, 2 and 3; those older formats restore without an activity bank. The bank supports idempotent candidate saves, validated per-document listing, one-way proposed-to-approved/rejected decisions, review ratings and atomic cascade deletion with the source PDF. Activities cannot be stored across mixed document IDs or with evidence page numbers outside the source document.

Seven bank-domain tests and eight storage and archive lifecycle tests were added, in addition to the eleven generator tests (26 newly authored tests in these activity-related files). The suite now contains authored coverage for interval progression, failed recall, daily session limits, manual approval, document isolation, page bounds, idempotent saves and cascade deletion. These tests have not been executed in this environment.


## Storage integrity correction (December 26, 2026)

A repository audit found that the activity store was referenced by persistence, export, import and deletion paths but was not created during IndexedDB upgrades. The database schema now advances to version 7 and creates the dedicated activity object store with document-ownership and due-date indexes. This allows existing version-6 installations to migrate without clearing their PDF, OCR, annotation or knowledge-graph stores. The audit also corrected literal escaped-newline sequences that had entered TypeScript source and fixed Unicode normalization so Arabic diacritics, whitespace and punctuation are normalized as intended.

A regression test now mutates an activity answer after export and verifies that the archive checksum rejects the tampered backup before importing any document or activity. These changes are authored but have not yet been executed in this environment.


## Additional competitor findings and learning-flow implications

A 2026 study of medical students using Anki reported that some learners experienced the cards as fragmented revision rather than a complete way to understand a topic; other non-users described the daily review obligation as stressful or overwhelming. This is a specific educational cohort and qualitative feedback, not a universal result: https://pmc.ncbi.nlm.nih.gov/articles/PMC12961065/. A separate systematic review of Anki in medical education found mixed results across university assessments and noted that deck quality, consistency and context varied between studies: https://pmc.ncbi.nlm.nih.gov/articles/PMC13197492/.

Product implications for Rander:
- Keep source lesson context and explanation accessible alongside practice; flashcards should reinforce an understood topic, not replace the lesson.
- Make review workload visible and bounded by default, with an explicit way to see the full backlog rather than hiding it.
- Treat generated questions as drafts until reviewed against their cited source; AI output must never be treated as its own evidence.
- Evaluate learning outcomes and usability separately. A smooth interface or high completion rate is not proof of better retention.


## Human correction of proposed activities

Proposed activities can now be edited before approval. The editable fields are the prompt, answer options, expected answer and optional explanation. The source document ID, page evidence, OCR word indexes, graph node/edge references, activity kind and proposal state are immutable through this edit path. Multiple-choice edits are rejected unless options are unique after Arabic/Unicode normalization and exactly one option matches the expected answer. Once an activity is approved or rejected, the edit endpoint refuses further changes; this prevents silent mutation of a reviewed learning record. A storage regression test covers evidence preservation, invalid option rejection and the post-approval lock. The edit UI keeps the evidence panel visible beside the correction controls. The persistence layer rejects edits to approved or rejected activities and validates the full proposed record before writing it.


## Learner-controlled review sessions (December 26, 2026)

The review queue now offers 5, 10, 20 or 40 activities per session, with 20 as the default. The total due count remains visible, and activities beyond the selected limit stay due without being deleted, rescheduled or silently discarded. Future activities no longer show recall-rating controls before their due date. Overdue activities outside the selected session are identified as remaining queue items, so learners can distinguish "not selected today" from "not due yet". This responds to recurring complaints about overwhelming backlogs without hiding the size of the backlog or pretending it has disappeared.

A regression test checks that smaller session sizes select only the earliest due items, larger sizes reveal more of the same queue, and future items remain excluded. The session size is a workload control, not a claim that a particular daily number is pedagogically optimal.


The open reader refreshes its review clock every 30 seconds, so a card whose due time arrives while the student keeps the document open becomes eligible without requiring a reload. This affects only queue eligibility; it does not modify stored due dates or progress.
