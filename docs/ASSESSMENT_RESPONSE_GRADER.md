# Assessment response grading engine

## Purpose and competitive design review

Rander already has an immutable question-bank, attempt snapshot, autosave/submission runtime, and result-release policy. This engine closes the missing domain gap between a frozen submission and a structured grade; it does not duplicate those components.

Moodle documents distinct response behaviours: deferred feedback, interactive multiple tries with staged hints, and manual grading. Its quiz settings also allow correctness, the right answer and general feedback to have separate visibility windows. Rander retains those separations while grading only after the attempt is immutably submitted and leaving disclosure to the separate result-release and feedback policy layers.

Reference documentation:
- Moodle question behaviours: https://docs.moodle.org/405/en/Question_behaviours
- Moodle quiz settings and review windows: https://docs.moodle.org/403/en/Quiz_settings

## Supported machine grading

- Exact choice: matches the submitted choice ID against the immutable pinned question version.
- Numeric: checks approved accepted values and the explicitly configured tolerance. Arabic-Indic/Persian digits and the Arabic decimal separator are normalized. If the answer key specifies a unit, the learner must submit that unit; no unconfigured unit conversion is guessed.
- Accepted text: matches only pre-approved accepted answers, with Unicode/Arabic normalization and optional case sensitivity.

## Human review

Essay, drawing, matching, ordering and other manual-scoring interactions are not guessed by a text matcher. They become needs-review, which keeps the overall assessment provisional and suppresses a final total score until human grading is completed through a trusted workflow.

Unanswered items are represented separately from incorrect answers. Malformed response formats are held for review instead of being silently coerced into a wrong answer.

## Integrity and disclosure

- Grades are computed only from a submitted attempt.
- The grader validates the immutable attempt snapshot and final answer digest before using its pinned question versions.
- Every item result retains question ID/version and source references.
- The grader returns no correct answer, answer key, explanation text or feedback. Separate result-release and feedback-disclosure policies decide what the learner may see.
- Each machine-scored question is worth one normalized point in this initial contract. There is no partial credit for manual/constructed responses until a reviewed rubric result is supplied.
- This is a pure domain engine. It is not a server authorization layer, persistence adapter, teacher review UI, rubric grader or psychometric calibration system. The caller must invoke it in a trusted server context and store its result transactionally with the submitted attempt.

## Validation

Twenty focused test declarations cover exact choice, numeric tolerance, Arabic digits, required/mismatched units, accepted text, case sensitivity, unanswered responses, manual review, provisional aggregates, immutable snapshot tampering, final-answer tampering and source/version retention. Tests have been authored but not executed in this environment.

## Question schema hardening

The shared question-bank validator now rejects non-string or blank numeric unit labels and non-boolean accepted-text case-sensitivity flags. This prevents malformed scoring metadata from reaching the grader and makes unit/case handling explicit at authoring time. Two regression tests were added to the shared question-bank suite.

## Result-release integration safeguard

The existing result-release projection now accepts explicit partially-correct and needs-review states while preserving legacy boolean correctness payloads. A provisional grade automatically suppresses totals, per-item points, correctness for already-scored items, answer keys and feedback—even if the ordinary visibility policy says immediate. It may show a pending-review status for unresolved items and still show question text/student responses according to their independent visibility rules. A payload cannot claim to be final while any item remains marked needs-review.

## Additional comparison: Khan Academy

Khan Academy's current mastery documentation describes skill levels that can move up or down based on performance across exercises, quizzes, unit tests and challenges, with recommended lessons following activity summaries. Rander adopts the useful separation between item-level grading and skill-level learning decisions: this grader reports only evidence-backed item outcomes and does not itself promote/demote skills. Mastery remains the responsibility of the separate learner-skill evidence and adaptive-teaching systems, where independent unaided evidence and review requirements can be applied.

References:
- Course and Unit Mastery (updated 25 August 2026): https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery
- Mastery Challenges (updated 30 November 2026): https://support.khanacademy.org/hc/en-us/articles/360037127892-What-are-Mastery-Challenges

The competitor comparison is about documented learner-facing behaviour, not a claim about either platform's internal grading implementation.

## Trade-offs Rander deliberately does not copy

- Moodle's documented interactive-multiple-tries behaviour requires hints in the question definition and derives the number of tries from the number of hints plus one (with a minimum). Its manual-grading behaviour can hold the learner's result until all questions are graded. Rander separates retry/hint policy from grading and result disclosure, and can represent item-level pending review while withholding the assessment's final score.
- Khan Academy's documented Mastery Challenge format uses a fixed six-question, three-skill structure and a 12-hour completion window in the documented Library experience. Rander does not impose that fixed format across all subjects: its blueprint and learner-scoped practice selector determine size and skill coverage from approved curriculum evidence.
- These are product-design trade-offs, not claims that either platform is universally inferior. Rander's different choices still require learner testing and psychometric validation.

## Numeric tolerance safety boundary — 29 December 2026

The shared question-bank validator now rejects numeric tolerances that are negative, non-finite, or greater than 1,000,000. This mirrors the exported exercise runtime's defensive upper bound: a malformed or extreme tolerance must not silently turn a broad range of numeric responses into correct answers. Regression coverage includes negative, infinite, NaN, over-limit and exact-limit values.

The bound is a defensive input limit, not a claim that every subject should use a tolerance near that value. Curriculum authors should configure the smallest tolerance justified by the textbook's expected precision and units.

## Scientific unit symbol fidelity — 29 December 2026

Numeric answer grading now preserves case when comparing unit symbols. The previous general text normalizer lowercased unit labels, which could collapse distinct SI symbols (for example, `Pa` and `pA`) into the same normalized string. Unit comparison now applies Unicode compatibility normalization, removes directional controls and normalizes whitespace without changing letter case. No unit conversion is inferred; mismatched symbols remain incorrect or require review according to the response format.

A regression test confirms that an exact symbol is accepted and a case-different symbol is rejected.
