# Lesson Teaching Flow Quality Gate

**Status:** deterministic editorial gate added to the lesson domain. It is not an AI generator, semantic fact checker, teacher approval, or publication permission.

## Purpose

The presentation engine validates scene timing and source-block references. This additional gate validates the teaching narrative that connects those scenes: why a scene exists, which lesson blocks support it, and which learning objectives it serves.

## Contract

- Every presentation scene must have exactly one teaching beat.
- Every beat names one or more existing, unique lesson block IDs.
- Every visual in a beat must cite only the source blocks assigned to that beat.
- Every declared learning objective must be covered by at least one beat.
- Worked-example beats must cite a worked example or experiment block.
- Guided-practice and knowledge-check beats must cite an exercise block.
- Visual-demonstration beats must contain at least one visual.
- A recap, when present, must be the final beat.
- Missing recap and comprehension-check beats are warnings, not blockers, because some lesson formats legitimately differ.

## Why this is better than a generic video timeline

The gate distinguishes a visually valid presentation from a pedagogically coherent lesson. It catches orphan scenes, objectives that never appear in the explanation, visuals that drift to unrelated source blocks, and practice scenes without a source-backed exercise. It is subject-neutral: the underlying lesson block types and source references determine the evidence.

## Trust boundary

A passing report means only that the declared structure is internally aligned. It does not prove semantic entailment, explanation quality, mathematical correctness, or suitability for a grade. The existing source-grounding, question evidence audit, presentation validator, owner review, and publication authorization remain independent required gates. The report always returns `publishable: false`.

## Integration

Run `inspectLessonTeachingFlow` after the lesson and presentation are assembled and before the draft enters teacher review. Persist the exact report alongside the lesson version and rerun it whenever the lesson blocks, objectives, or presentation changes.
