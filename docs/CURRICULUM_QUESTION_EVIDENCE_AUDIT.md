# Curriculum Question Evidence Audit

**Status:** Deterministic second-line provenance and answer-integrity gate. It does not publish or approve questions.

## Why this layer exists

The question generator creates conservative drafts from typed learning blocks. This audit independently reopens the original block and checks the generated candidate against it. It is designed to catch a particularly dangerous failure: a question can carry a plausible-looking citation while its answer, distractor, or evidence excerpt actually comes from somewhere else.

## What it checks

- The source block exists exactly once in the selected lesson data.
- Candidate IDs and normalized prompts are unique within the audit batch.
- Every citation matches one of the original block's exact source/page/section references.
- OCR-derived citations meet the configured confidence threshold (default 0.80).
- Evidence excerpt fragments can be found in the original typed source block.
- Every answer-key value appears in that same block.
- Every multiple-choice option is present in the source block; the gate does not permit invented distractors.
- Any candidate already marked with quality issues by the generator remains blocked.

Arabic text normalization applies Unicode NFKC, removes diacritics/tatweel and bidi controls, normalizes Arabic/Persian digits, and collapses whitespace.

## Status semantics

- `ready-for-teacher-review`: deterministic evidence checks passed. This is **not** an approval or publication state.
- `blocked`: at least one provenance, integrity, duplication, OCR, or upstream quality issue exists.
- The report always returns `publishable: false`.

## Important limits

- Matching text proves provenance presence, not semantic entailment, correctness, ambiguity, or pedagogical quality.
- A source block may contain a wrong statement; a human subject expert must still review the answer.
- It does not generate questions, answers, examples, or distractors.
- It does not authorize access to curriculum records. The trusted server must load the selected lesson and source blocks after authorization.
- It does not replace the existing lesson evidence review, question-bank validation, or publication lifecycle.

## Integration point

Run this audit immediately after `generateCurriculumQuestionCandidates` and before a candidate enters the editorial queue. Persist the audit result with the exact lesson version and source-block version; rerun it whenever either changes.

## Tests

Ten focused test declarations cover exact evidence, invented answers/distractors, foreign citations, OCR confidence, ambiguous source IDs, duplicate prompts/IDs, upstream blocks, table lookup, and missing answers. They are authored but have not been executed in this environment.
