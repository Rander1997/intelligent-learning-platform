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
- Assessment size, minimum distinct source references and maximum reuse of any source reference.

## Selection rules

1. Reject malformed blueprints.
2. Admit only structurally valid, approved question-bank items in the exact selected scope.
3. Exclude duplicate IDs and duplicate question fingerprints.
4. Greedily prioritize unmet skill coverage, then objectives, cognitive demand, difficulty and interaction variety; ties are deterministic.
5. Respect the maximum items per source reference.
6. Prefer new source pages/sections among otherwise comparable candidates, while preserving skill/objective priority and per-source caps. Enforce the minimum number of distinct source references.
7. Return an explicit partial plan and every unmet quota when the bank is insufficient. Never fabricate a replacement question.
8. Preserve original bank records unchanged. The result always has `publishable: false`.

## Why this improves on generic quiz builders

Khan Academy demonstrates skill-level mastery and course/unit progress; Quizlet Learn varies response formats as familiarity improves; Brilliant uses short interactive problem-solving sequences. Rander combines these assessment-design ideas with an explicit blueprint, but only selects questions already approved for the exact curriculum lesson and edition. This prevents adaptive selection from silently crossing into another textbook or importing generic practice.

### Learner-reported usability risks considered

Public community discussions are anecdotal, not controlled evaluations, but they reveal friction worth designing around. Anki users describe FSRS settings and presets as confusing, and some report unexpectedly long review intervals or uncertainty about how to rate "Hard" versus "Again". Rander should therefore keep advanced scheduling settings behind a clear guided setup, explain the next review in plain language, and never let a self-rating alone count as demonstrated curriculum mastery.

References:
- Anki users discussing FSRS complexity and rating misconceptions: https://www.reddit.com/r/Anki/comments/1fhe1nd/
- Anki users describing preset/settings confusion: https://www.reddit.com/r/Anki/comments/1cbf2o3/
- Anki users discussing unexpectedly long intervals and workload: https://www.reddit.com/r/medicalschoolanki/comments/1stewos/

## Boundaries

- The blueprint is a teacher-authored assessment specification, not an AI-inferred target.
- Cognitive-demand and difficulty labels must be assigned and reviewed by a qualified curriculum editor; the engine does not infer Bloom level from question wording.
- The selection score is a deterministic heuristic, not a psychometric calibration.
- The engine does not grade answers, generate distractors, or grant access to the question bank. Server authorization and publication workflow remain separate.

## Tests

Fifteen focused test declarations cover schema validation, coverage conflicts, exact scope, approval state, prioritization, partial plans, duplicate IDs/fingerprints, source reuse limits, malformed records, extensible subject identifiers and source preservation. They are authored but have not been executed in this environment.


## Evidence-bearing activity handoff

Approved lesson exercises can now declare exact `evidenceBlockIds` and an authored `learningMode`. These declarations are passed through the existing exercise runtime into attempt evidence; they are not guessed from textbook page citations. The approved activity allow-list is derived separately from reviewed lesson metadata by `buildApprovedAssessmentActivityBlueprint` in `assessment-ledger-bridge.ts`. The caller must load that lesson from a trusted server store.
