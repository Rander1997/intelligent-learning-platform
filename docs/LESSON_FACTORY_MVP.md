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
Open `/admin/lesson-factory`, paste the JSON export(s), and generate/download the lesson draft. Processing is browser-local; no PDF or JSON is uploaded or persisted by this route.

## Known limitations
This is a source-preserving extraction and organization stage, not an AI pedagogy engine. It does not yet align activity questions to student-book concepts, segment lessons semantically, generate explanations, or persist approved curriculum records. OCR output remains subject to human verification.
