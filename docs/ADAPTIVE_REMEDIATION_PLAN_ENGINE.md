# Adaptive Remediation Plan Engine
**Updated:** 27 December 2026  
**Status:** Deterministic pure planner; no persisted registry, authenticated API or learner UI integration.

## Purpose
Converts a curriculum-grounded skill-gap signal into an ordered intervention plan without generating teaching content. It selects only existing curriculum-owner-reviewed assets and registered independent-check IDs.

## Behavior and invariants
- Confirms learner, graph, analysis and content-scope identity; validates the prerequisite graph.
- Binds every asset and question to the graph's exact content scope, subject, curriculum and textbook edition.
- Requires each asset/question to belong to the skill node's declared lesson and source block.
- Supports authored explanations, worked examples, diagrams, vocabulary supports and exercises; orders assets by author-defined sequence and stable ID, with a bounded per-skill cap.
- Preserves prerequisite-first order from the graph analysis and adds an independent-check item after each skill.
- Baseline assessment gets a check without unnecessary reteaching; teacher review blocks automated treatment.
- Missing approved assets or checks create a partial plan, never fabricated substitutes.
- A safety recheck detects altered lineage. It is not authentication.

## Global product study
Khan Academy documents skill mastery, readiness checks and learning queues. Carnegie Learning MATHia describes step-level feedback, adaptive hints and teacher visibility. Moodle Learning Plans offers competency frameworks, templates and evidence/review workflows. Rander combines these useful patterns with an explicit, edition-bound asset registry and source-block traceability. This describes the public product documentation, not undocumented competitor internals or proof that competitors lack provenance.
- Khan Academy: [Course and Unit Mastery](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery), [Readiness Check](https://support.khanacademy.org/hc/en-us/articles/47686822980365-What-is-the-Readiness-Check).
- Carnegie Learning: [MATHia adaptive practice](https://www.carnegielearning.com/solutions/math/mathia).
- MoodleDocs: [Learning plans](https://docs.moodle.org/501/en/Learning_plans).

## Tests
12 test declarations cover prerequisite ordering, source lineage, baseline assessment, teacher-review blocking, missing assets, edition/scope/approval checks, duplicate IDs, identity mismatch, bounded selection, tamper detection and published assets. Tests have not been executed.

## Production gates
Build a versioned owner-managed registry; authenticate approvals and learner identity server-side; integrate selected assets with the lesson presentation player; deliver independent checks through the safe assessment runtime; append results to the validated progress ledger; collect teacher overrides and outcome evidence. This module is not an AI tutor, database, scheduler, API, authoring interface or production integration.
