# Lesson Factory — source-grounded MVP

## Current behavior
The first vertical slice accepts the JSON export produced by `/admin/ingest` for a reviewed Student Book and, optionally, a reviewed Activity Book or Workbook. It validates the source role and page records, then emits a structured lesson draft with the original page text and page-level citations.

## Integrity rules
- Student Book is the required primary source.
- Activity Book / Workbook is optional and remains in a separate exercises collection.
- When a reviewStatus is present, it must equal `reviewed`; otherwise generation is blocked. Exports currently default to `draft-not-reviewed`, so a teacher/editor must explicitly review and mark the JSON as reviewed before using this stage.
- No explanations, examples, answer keys, or official lesson headings are invented.
- Each block retains book title, role, page number, extraction method, and OCR confidence when available.
- Output status is always `draft-needs-teacher-review`.

## Run
Open `/admin/lesson-factory`, paste the JSON export(s), and generate/download the lesson draft. Processing is browser-local; no PDF or pasted extraction JSON is uploaded. The generated review draft and teacher decisions are saved in this browser's localStorage on this device, and can also be downloaded as JSON.

## Known limitations
This is a source-preserving extraction and organization stage, not an AI pedagogy engine. It does not yet align activity questions to student-book concepts, segment lessons semantically, generate explanations, or persist approved curriculum records. OCR output remains subject to human verification.


## Cautious exercise-to-section alignment

- The draft now includes `exerciseAlignment`, one record per extracted Activity Book / Workbook page block.
- A transparent lexical Jaccard overlap compares normalized Arabic/English terms in each exercise block with Student Book page blocks. This is a baseline heuristic, not semantic AI or proof that a question belongs to a lesson.
- A suggestion is emitted only when overlap is at least 0.12 and at least two terms are shared. Otherwise the exercise remains `unmatched`; no forced mapping is made.
- Each suggestion preserves the exercise citation and matched Student Book page citation, the shared terms, a numeric overlap percentage, and an explicit teacher-review warning.
- Matching is currently page-block level, not individual question level. It does not understand diagrams, grammar equivalence, synonyms, or context beyond token overlap. Thresholds require validation on real, rights-cleared textbooks.


## Conservative exercise-item segmentation

- Activity/workbook page blocks are now additionally segmented into `exerciseItems` only when at least two explicit numbered/question-marker lines are detected (for example `Q1`, `1.`, Arabic-Indic numbered labels, or lettered subparts).
- If clear boundaries are not present, the entire page remains one `whole-page` item. The source page citation is copied to every derived item; no page number is fabricated.
- Lexical alignment now runs against these exercise items rather than the entire activity page, while comparing each item to Student Book page blocks. Alignment records identify the individual item and retain citations on both sides.
- This remains a conservative line-marker heuristic. Multi-column layouts, diagrams, continuation questions, and unnumbered questions may not segment correctly; teacher review is required.


## Teacher review controls

- The lesson factory UI now renders each proposed exercise-to-section match with its rationale, lexical overlap score, and source page numbers on both sides.
- A teacher can explicitly confirm or reject each suggestion. Confirm is disabled for unmatched items; rejecting an unmatched item is still available as a review decision.
- Decisions are included in the downloaded JSON under `teacherDecisions`, keyed by exercise item ID. They remain in browser component state only and are not persisted to a server or account; reloading the page clears them.
- This is a manual review/export step, not a permanent approval workflow or a guarantee that the source text itself is correct.
