# Unified Lesson Readiness Pipeline

**Status:** deterministic orchestration layer added. It does not generate lesson content and does not grant approval or publication permission.

## Why this layer exists

Rander already has focused validators for lesson schema, source provenance, presentation structure and teaching-flow alignment. Calling them independently makes it easy for a caller to forget a gate or interpret one passing report as overall readiness. This pipeline creates one ordered, inspectable report.

## Gate order

1. **Lesson schema:** validate the universal, subject-neutral lesson contract. If it fails, downstream checks are not run.
2. **Source integrity:** confirm each content block cites an allowed textbook and usable page/section; check OCR confidence and the distinction between student-book concepts and activity-book practice/experiments.
3. **Editorial quality:** run existing quality checks and separate blocking approval issues from non-blocking observations.
4. **Presentation:** if a presentation is supplied, validate its structure, scene references, visual sources, geometry and timing through the existing presentation engine.
5. **Teaching flow:** if a teaching flow is supplied, require its matching presentation and verify scene/objective/source alignment.
6. **Human review:** always remains not-run by the machine. Owner/teacher approval and publication are separate authorized workflows.

## Important behavior

- Text-only lessons can be reviewed without a presentation; missing optional media is reported as `not-provided`, not treated as a failure.
- A teaching-flow plan without its presentation is blocked because the plan cannot be checked against scenes.
- The report carries gate-specific issue codes and relevant block/source/scene IDs for actionable correction.
- The pipeline always returns `readyForOwnerApproval: false` and `publishable: false`.
- A passing metadata check is not semantic proof that generated explanations are entailed by the textbook. Semantic evidence verification remains a separate requirement.

## Usage

Call `inspectLessonReadiness(lesson, { presentation, teachingFlow })` before placing a draft in the teacher/owner review queue. Persist the report against the exact lesson version and rerun it whenever source blocks, citations, objectives, presentation scenes or teaching-flow beats change.


## Batch safety limits

The curriculum lesson pipeline now rejects oversized untrusted batches before its repeated citation and evidence scans: at most 20,000 official pages, 10,000 content units, 500 supplied question candidates, 2,000 lesson blocks, and 100 citations per block. These are defensive ceilings, not recommended lesson sizes. Process a large textbook as bounded lesson/page batches and preserve the exact source edition and page identities between batches. The limits do not establish semantic correctness or replace OCR review and human approval.
