# Permanent numeral policy

## Required output

Every number authored or displayed by Rander must use ASCII digits:

`0123456789`

Never use Arabic-Indic digits (`٠١٢٣٤٥٦٧٨٩`) or Eastern Arabic/Persian digits (`۰۱۲۳۴۵۶۷۸۹`). This applies to Arabic text just as much as English text, including RTL interfaces.

## Scope

The rule covers:

- Student and admin interfaces, buttons, labels, badges, counters and notifications.
- AI-generated explanations, transitions, summaries, examples, exercises, questions, answer choices, feedback and tutoring responses.
- Dates, times, grades, page numbers, units, measurements, formulas, scores and progress.
- Curriculum metadata, authoring forms, exports, backups, documentation, source code, comments, tests and fixtures.
- All future subject engines, ingestion/OCR pipelines, question generators and external AI coding agents.

## Implementation

Use `toAsciiDigits` from `apps/web/src/lib/numeral-policy.ts` to normalize learner-facing text at the presentation boundary. Use `containsNonAsciiDigits` to detect policy violations in validation and tests. Do not rely on the user's locale or RTL direction to choose a numeral system; locale-sensitive formatters must explicitly emit Latin/ASCII digits and have tests.

## Source fidelity exception

Official textbook evidence, OCR source captures, exact quotations, and immutable archival records must remain byte-for-byte faithful when their purpose is source traceability. Never silently rewrite source evidence. Convert a presentation copy before showing it to learners, and keep the original source reference intact.

## Required verification

Every new text-generation or display pipeline must include tests for both forbidden digit ranges and mixed Arabic/English text. The forbidden glyphs may appear in source only inside the conversion map, regression-test fixtures, or policy documentation that explicitly explains the prohibition. Review new or modified user-facing strings for non-ASCII digits before committing. This rule is mandatory for every human and AI agent, across current and future sessions, and must not be removed without explicit owner approval.


## Assessment and question-bank boundaries

Question-bank consumers should call `normalizeQuestionBankDisplayItem` when creating a learner-facing copy. Assessment feedback consumers should call `normalizeAssessmentFeedbackDisplay`. These helpers normalize display strings while preserving stable identifiers, source references, and numeric scoring values. Never normalize a numeric score, tolerance, timestamp, page index, or other typed number by converting it to a string.

Assessment-attempt snapshots and response grading share `toAsciiDigits` for text canonicalization. This allows legacy learner-entered numeral forms to be interpreted consistently without changing the canonical output policy: newly displayed prompts, choices, explanations, and feedback use ASCII digits. Keep immutable snapshots and source evidence unchanged.
