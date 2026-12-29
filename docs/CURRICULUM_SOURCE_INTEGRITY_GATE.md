# Curriculum Source Integrity Gate

**Status:** deterministic source-policy gate added; semantic entailment and teacher approval remain separate.

## What it checks

- Every citation belongs to the exact allow-list of books registered for the lesson.
- Every content block has a citation; block identifiers are unique.
- Citations carry a page or section locator by default.
- OCR citations carry a confidence score and meet the configured threshold (85% by default).
- Student-book sources can support conceptual explanation; activity/workbook sources are restricted to exercise blocks so practice material cannot silently become the conceptual authority.
- The report is always non-publishable and does not claim that a citation semantically supports the text.
- External analogies are rejected by default. A caller must explicitly pass `allowExternalAnalogies: true`; even then, only unassessed content typed as `analogy` is allowed, and it never supplies curriculum facts, examples, exercises, questions, distractors or answer keys.

## Why this matters

A citation that merely names a book is not enough. Rander needs to preserve the relationship between the lesson, its registered source documents, the exact page or section, extraction reliability, and the role of each book. This gate helps prevent cross-book contamination, unsupported blocks, and activity-book content being used as if it were the student textbook explanation.

## Integration boundary

Run this gate after extraction/normalization and before lesson teaching-flow review. A passing report means only that provenance metadata is internally consistent. It does not prove that the lesson paraphrase is faithful, that an answer is correct, or that the teacher has approved it. Keep semantic evidence checks, lesson validation, question audits, and owner/teacher approval independent.
