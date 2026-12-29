# Adaptive Teaching Engine

## Purpose
`adaptive-teaching-engine.ts` is a deterministic decision layer between assessment evidence, the lesson storyboard, and the next learner-facing action. It is subject-neutral and does not generate lesson text, examples, hints, or questions.

## Decision contract
- Accepts only approved/published lesson content with source blocks carrying citation keys.
- Every attempt must point to blocks in that exact lesson and to an explicitly declared assessment item on an exercise block; unknown or external block/question references fail closed.
- Tracks assistance provenance (`none`, `hint`, `guided`). A correct answer after support is assisted evidence, never independent mastery.
- Mastery requires at least two independent correct attempts on distinct assessment items and evidence across at least two distinct UTC study dates by default. Same-session success alone is insufficient; repeating one item cannot inflate the evidence count, and a newer result supersedes an older result for that item. Both thresholds are configurable within safe bounds. This is a conservative product policy, not a psychometrically calibrated threshold.
- Error categories are accepted only as explicit rubric/teacher diagnoses. A wrong answer alone never proves a misconception.
- Ambiguous grading routes to teacher review.
- Output includes reason codes, source block IDs, attempt IDs, and counts.

## Actions
| Action | Meaning |
|---|---|
| `independent-check` | Gather initial or additional evidence without help. |
| `guided-reteach` | Revisit a source-linked explanation/example after explicit diagnosis. |
| `visual-revisit` | Revisit an authored diagram/map tied to a diagnosed representation issue. |
| `targeted-practice` | Offer existing source-linked practice when the error cause is unknown. |
| `independent-recheck` | Verify a success previously achieved with assistance. |
| `mastered` | Record repeated independent success for this lesson scope. |
| `teacher-review` | Stop automated progression when evidence is invalid or uncertain. |

## Design study
Khan Academy's mastery system exposes progression states and recommends next steps from exercise, quiz, and challenge performance. Its adaptive readiness assessment adjusts question difficulty and creates follow-up practice. Duolingo describes sequencing, resurfacing missed concepts, and adapting difficulty from learner responses. Rander adopts those strengths but adds stricter provenance: supported success is not independent mastery, every destination must be within the approved lesson source set, and an unexplained wrong answer is not labeled as a misconception.

The engine is deterministic. It does not claim calibrated learner knowledge, infer emotional state, estimate mastery probability, or autonomously change curriculum scope.

## Not implemented by this module
Student attempt persistence, identity/sync, analytics, teacher dashboards, runtime UI, calibrated psychometrics, automatic misconception diagnosis, AI tutoring/content generation, or server authorization. Callers must enforce learner access and lesson publication permissions.

## Validation
Companion tests cover supported success, repeated independent success, rubric-only diagnosis, unknown errors, unapproved lessons, citation gaps, duplicate attempts, out-of-lesson references, unregistered question IDs, and later failure superseding earlier success. Tests are authored but have not been executed in this change.


## Review-state resolution

For each assessment item, only its latest recorded result determines whether teacher review is still required. A newer resolved result clears an older `needs-review` state for that item; an item whose latest result remains unresolved still escalates. This prevents stale review flags from blocking a learner indefinitely without silently discarding a current unresolved result.


## Spaced mastery evidence

The planner now separates the number of independent correct items from the number of distinct UTC study dates represented by those successes. By default, both thresholds must be met before mastery is declared. This prevents a learner from appearing to have durable mastery after completing several items in one short session. The policy is deliberately transparent and conservative; it is not a validated forgetting-curve model.
