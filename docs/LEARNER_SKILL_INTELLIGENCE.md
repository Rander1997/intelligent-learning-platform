# Learner Skill Intelligence

**Updated:** 27 December 2026  
**Status:** Pure evidence projection and tests added. No student dashboard UI, database persistence, authenticated API, or production data adapter is connected.

## Purpose

Turn validated learning-progress events into an explainable view of what a learner has demonstrated, what needs more practice, and what is waiting for a teacher. The projection is subject-neutral and can cover English, mathematics, sciences, humanities, and future curriculum areas without hard-coded subject logic.

## Competitive product study

| Product / approach | Useful strengths | Design risks / limits to avoid | Rander response |
|---|---|---|---|
| Khan Academy Mastery | Skill-level progression, unit/course views, clear mastery levels, visible activity history, recommended lessons and readiness work. Its current student dashboard brings mastery, assignments and learning queue together. | A single course percentage can hide why a skill is or is not mastered; a level alone is not a source audit trail. Readiness recommendations are useful only when prerequisite relationships are trustworthy. | Keep per-skill evidence, question IDs, source blocks, edition and review state visible in the domain model. Never infer prerequisites; use only curriculum-authored paths. |
| Moodle Competency Frameworks / Learning Plans | Competencies are organized in frameworks and assigned through learning plans; completion can be linked to course evidence or reviewed portfolio evidence. | Completion flags alone do not explain the evidence quality, whether help was used, or which exact source/question supports the decision. | Preserve assessment attempts and teacher decisions as separate immutable events, then derive the learner view from the event history. |
| Anki FSRS | Makes the retention/workload trade-off explicit and allows review scheduling to adapt to learner history. | A retention target is a modeling choice, not proof of subject understanding. Increasing the target sharply increases workload; recall ratings must be honest for the scheduler to behave well. | Do not convert this dashboard into a false probability or universal percentage. Keep scheduling separate from demonstrated curriculum skill, and label any future interval model as calibrated or heuristic. |

## Evidence rules

1. The caller supplies an authenticated learner ID, an explicit content scope, validated ledgers and a trusted registry of approved assessment items.
2. Every attempt must match a registered item for the exact lesson and scope, and its source block IDs must exactly match the approved item's source mapping.
3. A skill identity is composite: content scope + subject + curriculum + textbook edition + skill ID. Similar skill IDs across editions or subjects are not silently merged.
4. Only assessment attempts contribute to skill evidence. Scene views, hints and lesson-step completion never create mastery.
5. Assisted answers are counted separately and do not count as independent correctness. Assisted incorrect/partial answers still trigger a practice recommendation without being mislabeled as independent failure.
6. A skill is marked **demonstrated** only after two distinct approved question IDs have been answered correctly without assistance. This is a conservative initial evidence rule inherited from the adaptive teaching baseline, not a statistically calibrated mastery probability.
7. Any unresolved teacher-review decision takes precedence. Independent incorrect or partially-correct evidence routes the learner back to the source lesson. One or more successful attempts without enough distinct independent evidence remain emerging.
8. A teacher's later review decision is projected without deleting the original attempt.
9. Invalid, duplicate, cross-learner, cross-scope and tampered ledgers fail closed and are counted or reported; they are not silently blended into the learner's record.

## Output

`apps/web/src/lib/learner-skill-intelligence.ts` returns:

- Dashboard summary counts (registered, started, demonstrated, teacher-review, practice-needed).
- Per-skill status and a next action.
- Counts for independent/assisted/correct/incorrect attempts and distinct question IDs.
- Exact source block IDs and assessment event IDs supporting the current view.
- Lesson, subject, curriculum and textbook-edition lineage.
- Rejected ledger and unmapped attempt counts plus human-readable issues.

Statuses intentionally avoid a fabricated percentage or probability: `not-started`, `needs-teacher-review`, `practice-needed`, `emerging`, and `demonstrated`.

## Test coverage added

`apps/web/tests/learner-skill-intelligence.test.mjs` contains 13 test declarations covering approved registry setup, two distinct independent items, assisted evidence, incorrect evidence, teacher review precedence, tampered/cross-learner/duplicate ledgers, unmapped questions/source mismatch, separation of personal uploads, invalid scope and passive activity exclusion.

**The tests are written but have not been executed in this environment.** Typecheck, lint and production build are also unverified.

## Production gates

- The assessment registry must come from server-controlled approved curriculum records; client payloads are not authorization.
- The learner ID and teacher role must come from authenticated server identity, not caller-supplied fields.
- Ledger persistence needs atomic append/sequence control, durable idempotency, access control and audit retention.
- The skill taxonomy and item-to-skill mappings require curriculum-owner review and versioning.
- The projection is not yet mounted in a student route and is not a dashboard UI.
- The two-question threshold must be evaluated with real curriculum assessments before being described as validated mastery.
- No external content is used to fill gaps in official curriculum evidence; learner-upload records remain a separate scope.

## References

- Khan Academy, [Student dashboard](https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy), updated 29 June 2026.
- Khan Academy, [Course and Unit Mastery](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery), updated 25 August 2026.
- Khan Academy, [Where to view skill progress](https://support.khanacademy.org/hc/en-us/articles/47078681852045-Where-can-I-view-my-skill-progress-in-Khan-Academy-Reimagined), updated 28 August 2026.
- MoodleDocs, [Learning plans](https://docs.moodle.org/501/en/Learning_plans).
- MoodleDocs, [Competency-based education](https://docs.moodle.org/dev/Competency_Based_Education).
- Anki Manual, [Deck options and FSRS desired retention](https://docs.ankiweb.net/manual/deck-options.html).



## Long-term mastery integration — 27 December 2026

The existing progress-event contract now accepts optional, explicit assessment metadata:

- `learningMode`: `retrieval`, `practice`, or `transfer`, assigned by the authored activity/assessment blueprint. The platform must not infer this from response text or learner behavior.
- `responseTimeMs`: validated as a non-negative finite number.
- `selfConfidence`: validated in the inclusive 0..1 range.

These fields survive the validated ledger projection. Existing events remain backward compatible because the fields are optional.

When a skill has complete mode metadata, no unresolved teacher-review events, and at least two distinct independently correct approved question IDs, the intelligence projection also invokes the explainable long-term learner model. This adds delayed retrieval, transfer, assistance, and review scheduling evidence alongside the existing distinct-question dashboard status.

The model is deliberately unavailable when:
- any relevant attempt is still awaiting teacher review;
- old events lack explicit learning-mode metadata;
- the skill has not yet been demonstrated across at least two distinct independent questions.

Unavailable is not a failure state; it means the available event contract does not justify a durable mastery estimate. Legacy events are never silently relabelled as retrieval or transfer.

### Important integrity correction

An unresolved teacher-review event remains pending even if the learner later submits another answer to the same item. Only an explicit teacher decision resolves that review. A later student response cannot erase a human-review requirement.

### Limitations

- The model remains a deterministic heuristic, not a calibrated probability or grade.
- Learning mode must be authored and supplied by the trusted activity pipeline.
- The ledger remains a pure reducer/projection. This change does not add authenticated server persistence, database transactions, or cross-device sync.
- The richer mastery projection is not yet wired into the student-facing dashboard.
