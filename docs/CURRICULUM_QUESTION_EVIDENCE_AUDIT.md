# Curriculum Question Evidence Audit

**Status:** Deterministic second-line provenance and answer-integrity gate. It does not publish or approve questions.

## Global product research translated into design decisions

| Product | Proven strength from public product documentation | Rander decision |
|---|---|---|
| Khan Academy | Skill-level mastery, unit/course progress, practice, and personalized next-step recommendations. | Keep progress tied to specific skills and lessons, but require independent evidence and exact textbook edition lineage before marking mastery. |
| Quizlet Learn | Adaptive sessions, several response formats, and harder response formats as recall improves. | Vary response format only when the selected source supports it; do not invent distractors or transform a textbook lesson into ungrounded flashcards. |
| Quizlet Spaced Repetition | Learner self-ratings drive repeat/hard/okay/easy scheduling. Its current help page says this mode is website-only. | Keep the learner workflow cross-device in Rander and distinguish self-rated familiarity from objectively checked mastery. |
| Anki FSRS | Memory-model scheduling with explicit desired retention and workload trade-offs. | Treat FSRS as a later, evidence-backed scheduling option; do not pretend the current 1/3/7/14/30-day heuristic is equivalent. Teach rating semantics clearly if an FSRS-style scheduler is adopted. |
| Brilliant | Visual intuition, one concept at a time, pretesting, hands-on manipulation and immediate feedback. | Bring visual teaching and guided problem-solving into each subject, while binding every curriculum-derived claim and exercise to the selected schoolbook. |

The product research supports adopting learning patterns, not copying the products' content libraries. Public documentation also reveals practical design constraints: Quizlet's spaced-repetition experience is currently documented as web-only, and FSRS scheduling quality depends on users rating recall correctly. These are concrete integration/usability risks to avoid, not claims that the products are generally poor.

### Research references

- Khan Academy mastery and practice: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery
- Quizlet Learn: https://quizlet.com/features/learn
- Quizlet spaced repetition availability and self-rating: https://help.quizlet.com/hc/en-us/articles/48324742264077-Studying-with-Spaced-Repetition
- Anki FSRS configuration and rating guidance: https://docs.ankiweb.net/deck-options.html#fsrs
- Brilliant visual and interactive learning: https://brilliant.org/about/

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

Twelve focused test declarations cover exact evidence, invented answers/distractors, foreign citations, OCR confidence, ambiguous source IDs, duplicate prompts/IDs, upstream blocks, table lookup, and missing answers. They are authored but have not been executed in this environment.
