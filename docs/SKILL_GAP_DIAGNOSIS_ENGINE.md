# Curriculum-Grounded Skill Gap Diagnosis

**Updated:** 27 December 2026  
**Status:** Pure graph validation and learner-path recommendation engine. No curriculum authoring UI, authenticated graph registry, database adapter, student dashboard or teacher workflow is connected.

## Why this layer exists

A weak result in a lesson does not prove that the learner lacks a prerequisite. It may reflect an unfamiliar question, a temporary slip, reading difficulty, or a pending grading decision. Rander therefore treats prerequisite gaps as **risk signals** based on a curriculum-owner-authored graph, not as causal diagnoses inferred from a wrong answer.

## Competitive product study

| Product | Strengths observed in official product documentation | Design limitation to avoid / opportunity | Rander design response |
|---|---|---|---|
| Khan Academy Mastery and Readiness | Skill-level progression, unit/course views, recommended lessons, readiness exercises before new learning, and a learning queue. | Publicly documented mastery levels and readiness recommendations do not by themselves expose a curriculum-edition-specific prerequisite graph and exact source evidence for each recommended remedial step. | Keep prerequisite edges explicit, edition-scoped, and authored/approved by the curriculum owner; every path step carries exact lesson and source-block IDs. |
| Carnegie Learning MATHia | Step-level skill alignment, adaptive hints, tracking whether a step was correct independently or after help, and teacher-facing progress data. | MATHia is a mathematics-focused product; its public description is not a universal cross-subject curriculum model. | Reuse evidence-sensitive adaptation as a principle, but keep the graph and skills subject-neutral across language, sciences and humanities. |
| Moodle Competencies / Learning Plans | Competency frameworks, reusable learning-plan templates, evidence of prior learning and review/approval workflows. | The documented workflow is strong for competency administration and evidence review, but does not itself define Rander's lesson-level real-time prerequisite diagnosis policy. | Combine explicit teacher approval with learner event evidence and a deterministic next-step path. |

Sources:
- Khan Academy, [Student dashboard](https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy).
- Khan Academy, [Course and Unit Mastery](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery).
- Khan Academy, [Readiness Check](https://support.khanacademy.org/hc/en-us/articles/47686822980365-What-is-the-Readiness-Check).
- Carnegie Learning, [MATHia adaptive practice](https://www.carnegielearning.com/solutions/math/mathia).
- Carnegie Learning, [Mastery and Concept Builder workspaces](https://support.carnegielearning.com/help-center/math/teaching-strategies/educators/teaching-strategies/mathia/getting-started-in-mathia/article/understanding-mastery-and-concept-builder-workspaces-in-mathia/).
- MoodleDocs, [Learning plans](https://docs.moodle.org/501/en/Learning_plans).

## Graph contract and safety

`apps/web/src/lib/skill-gap-diagnosis-engine.ts` accepts a single graph bound to:
- Content scope: `official-curriculum` or `learner-upload`.
- Subject, curriculum and textbook edition.
- Unique skill nodes, each with an approved lesson ID and source-block IDs.
- Directed prerequisite edges, each marked `required` or `supporting`, approved and attributed to an author.

Validation rejects malformed nodes, missing source lineage, duplicate skills/edges, dangling edges, self-dependencies, unapproved relationships and cycles. A deterministic topological order is produced only for a valid directed acyclic graph.

## Diagnosis policy

1. The caller explicitly selects target skill IDs; the engine does not infer a skill from free-text question content.
2. Learner evidence is joined using the canonical composite identity: content scope + subject + curriculum + textbook edition + skill ID.
3. A demonstrated target is not given remedial work.
4. A target awaiting teacher review is routed to the teacher; no automated diagnosis is made.
5. A target with no evidence receives a baseline independent check, not a declaration of weakness.
6. A target with practice-needed/emerging evidence is checked against transitive prerequisites.
7. Unmet **required** prerequisites appear first and are distinguished from optional **supporting** prerequisites. Supporting gaps do not block work on the target.
8. The result explicitly sets `diagnosisIsCausal: false`. A prerequisite that is not yet demonstrated is a potential risk, not proof that it caused the target difficulty.
9. Every suggested step retains the approved lesson and source-block identifiers. The engine generates no lessons, examples, questions or external content.
10. Official curriculum and learner-upload graphs cannot be mixed.

## Outputs

Each recommendation contains:
- Target skill and current evidence status.
- Reason: prerequisite risk, direct practice, emerging skill, teacher review, or baseline assessment.
- A deterministic remediation path ordered by prerequisite dependencies.
- Required/supporting/target role for each path item.
- Exact lesson and source-block references.
- A next action: study the source lesson, practice its source exercises, take an independent check, or ask for teacher review.

## Test coverage added

`apps/web/tests/skill-gap-diagnosis-engine.test.mjs` contains 16 test declarations covering valid DAG ordering, cycles, missing provenance, unapproved/dangling/duplicate edges, transitive required prerequisites, supporting-only dependencies, evidence-based direct practice, teacher review, baseline assessment, demonstrated target handling, scope isolation, unknown targets, required-edge propagation, shared prerequisite branches and multiple target lineage.

Tests are written but have not been executed. Typecheck, lint and production build remain unverified.

## Production gates

- The curriculum-owner authoring and approval workflow must own the graph; a browser-provided `status: approved` field is not authorization.
- Graph versions must be immutable or versioned. A textbook edition change requires review of its skill IDs and prerequisite edges.
- The API must authorize the learner, graph, lesson IDs and source blocks server-side.
- The learner evidence projection must come from authenticated, validated progress ledgers.
- Supporting/required relationships need pedagogical review per curriculum and subject; do not assume one universal sequence across editions.
- No causal claim or predictive score is emitted. Any future probabilistic model requires calibration against real outcomes and transparent evaluation.
- This module does not yet schedule remediation sessions, load source lesson content, or render a student-facing path UI.

## Related modules

- `learner-skill-intelligence.ts`: evidence-based skill state.
- `learning-progress-ledger.ts`: append-only learner events.
- `adaptive-teaching-engine.ts`: lesson-level instructional action.
- `adaptive-practice-sequence-engine.ts`: selects existing approved assessment items.
- `adaptive-learning-runtime.ts`: composes the teaching and practice planners.


## Plan integrity and tamper resistance

The practice planner's safety predicate recomputes the full deterministic sequence from the same learner, lesson, approved-item registry, attempt history, planning time and item cap. It compares the complete output, not just the identity of selected questions. A modified due date, priority, reason code, selection order, exclusion count, issue list or spacing-policy description therefore fails validation. This is an integrity check on the planner output; it does not replace trusted server authorization or durable persistence.

Regression declarations cover altered priorities, due timestamps, recovery reasons, ordering and queue metadata. They are committed but not yet executed in this environment.
