# Assessment Blueprint and Balanced Selection Engine

**Status:** Deterministic selection from existing approved question-bank items. It does not generate questions or publish assessments.

## Purpose

A test should not be a random pile of questions. Teachers need to specify what the assessment measures, how much coverage each skill/objective requires, and the intended mix of cognitive demand, difficulty and response format. The engine then selects a balanced set from the approved bank while preserving exact lesson and textbook-edition scope.

## Blueprint dimensions

- Exact scope: subject, curriculum, grade, textbook edition and lesson.
- Required skill and learning-objective coverage.
- Minimum counts for remember/understand/apply/analyze/evaluate/create.
- Minimum counts for introductory/developing/proficient/advanced difficulty.
- Minimum counts for choice/numeric/short-text/essay/drawing/matching/ordering.
- Assessment size and maximum reuse of any source reference.

## Selection rules

1. Reject malformed blueprints.
2. Admit only structurally valid, approved question-bank items in the exact selected scope.
3. Exclude duplicate IDs and duplicate question fingerprints.
4. Greedily prioritize unmet skill coverage, then objectives, cognitive demand, difficulty and interaction variety; ties are deterministic.
5. Respect the maximum items per source reference.
6. Return an explicit partial plan and every unmet quota when the bank is insufficient. Never fabricate a replacement question.
7. Preserve original bank records unchanged. The result always has `publishable: false`.

## Why this improves on generic quiz builders

Khan Academy demonstrates skill-level mastery and course/unit progress; Quizlet Learn varies response formats as familiarity improves; Brilliant uses short interactive problem-solving sequences. Rander combines these assessment-design ideas with an explicit blueprint, but only selects questions already approved for the exact curriculum lesson and edition. This prevents adaptive selection from silently crossing into another textbook or importing generic practice.

## Boundaries

- The blueprint is a teacher-authored assessment specification, not an AI-inferred target.
- Cognitive-demand and difficulty labels must be assigned and reviewed by a qualified curriculum editor; the engine does not infer Bloom level from question wording.
- The selection score is a deterministic heuristic, not a psychometric calibration.
- The engine does not grade answers, generate distractors, or grant access to the question bank. Server authorization and publication workflow remain separate.

## Tests

Eleven focused test declarations cover schema validation, coverage conflicts, exact scope, approval state, prioritization, partial plans, duplicate IDs/fingerprints, source reuse limits, malformed records, extensible subject identifiers and source preservation. They are authored but have not been executed in this environment.
