# Explainable Learner Skill Model

**Status:** deterministic learner-state engine and focused tests added. It is not yet connected to the live student attempt pipeline and is not a calibrated psychometric or machine-learning model.

## Research synthesis

- Khan Academy exposes multiple mastery levels and allows skill states to move up or down as new performance evidence arrives. Rander adopts revisable skill states rather than a permanent pass/fail flag: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery
- Duolingo's teaching-method materials describe adaptive practice and spaced repetition; its published half-life regression work models recall over time. Rander adopts spaced review but makes the reason and evidence visible: https://blog.duolingo.com/duolingo-teaching-method/ and https://research.duolingo.com/papers/settles.acl16.pdf
- A 2026 paper revisits explainable half-life regression, supporting continued research into transparent retention models: https://proceedings.mlr.press/v339/ilidio26a.html
- OECD's 2026 Digital Education Outlook describes learning analytics and contextual, process-aware feedback: https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/generative-ai-for-human-skill-development-and-assessment-implications-for-existing-practices-and-new-horizons_7812941f.html

## Model behavior

Each attempt identifies a learner, skill, lesson, source block(s), timestamp, outcome, assistance level and assessment mode. Optional response time is context only, never a correctness proxy. Optional self-confidence is used only to surface reflection prompts.

Evidence weighting is explicit:
- Independent responses count fully.
- Hinted responses count at reduced weight.
- Solution-viewed responses count minimally and never prove independent mastery.
- Retrieval and transfer responses receive modestly higher weights than ordinary practice.

The current estimate uses a transparent Beta(1,1)-prior weighted score. It is **not a calibrated probability**. Mastery additionally requires at least five independent attempts, at least two retrieval attempts at least seven days old and separated from one another by at least seven days, a transfer attempt, consecutive independent success, and no recent independent failure. These are conservative product defaults to calibrate with Iraqi learner data.

## Skill states and next action

- not-started: begin the approved lesson.
- emerging / needs-review: reteach from cited lesson blocks and diagnose using teacher-reviewed misconception codes.
- developing: guided curriculum practice with hints gradually reduced.
- proficient: transfer check or spaced retrieval.
- mastered: maintain with less frequent retrieval, not endless repetitive drills.

Misconception codes are aggregated only when they appear in an explicit approvedMisconceptionCodes allowlist. Unapproved codes are ignored and reported. The list must come from a teacher-reviewed assessment rubric; this module never invents diagnoses from free-form text.

## Curriculum fidelity and safety

The model does not generate content, questions, explanations or examples. Recommendation outputs carry source block IDs so callers can select only approved lesson material and curriculum exercises. Unknown, duplicate, future-dated, malformed or source-less attempts are excluded and reported. An invalid injected validation clock fails closed: no attempts are assessed, an invalid-input issue is returned, and the engine does not silently substitute the machine clock. Callers may inject an ISO timestamp or epoch milliseconds for deterministic replay and tests. No external question should be used to fill a practice gap.

Progress summaries also fail closed when their injected clock is invalid: review-due flags remain false and an `invalid-clock` issue is emitted; the system does not substitute wall-clock time. Skill mastery counts remain separate from due-date evaluation.

## Integration required

1. Persist immutable attempt events with learner ID, skill ID, lesson version, question/criterion IDs, source block IDs, rubric version, assistance and timestamps.
2. Connect assessment finalization only after assessment-feedback validation and source traceability pass.
3. Map curriculum lessons to teacher-reviewed skill IDs and prerequisite relationships.
4. Store each derived assessment with model version, input event IDs and computation timestamp for reproducibility.
5. Build student and teacher views explaining why a skill state changed and allowing teacher correction.
6. Calibrate thresholds and review intervals with longitudinal Iraqi student data; do not claim predictive accuracy before that study.

## Tests

Node tests cover no evidence, assisted attempts, spaced mastery requirements, recent failure, invalid/duplicate/future attempts, misconception aggregation, confidence mismatch and recommendation ordering. Tests have been authored but not executed in the current environment.
