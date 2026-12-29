# Learner Guidance Runtime

The learner guidance runtime is a narrow, source-safe bridge between the
curriculum-wide evidence assessment and the adaptive runtime for one lesson.

## Responsibilities

- Requires an accepted evidence assessment whose learner ID matches the
  authenticated learner supplied to the lesson runtime.
- Resolves exactly one assessment and one recommendation for the requested
  skill. Missing or duplicate matches are rejected.
- Requires every recommendation source block to exist in the current lesson
  and to retain valid source citations.
- Runs the existing adaptive learning runtime. A lesson that is not approved,
  has invalid citations, or otherwise requires teacher review is rejected.
- Selects only existing storyboard scenes that reference the recommendation's
  source blocks. It does not create explanations, diagrams, questions, answers,
  or other curriculum content.
- Recomputes the complete result in the safety predicate to detect tampering.

## Trust boundary

This module is a deterministic projection, not an authorization system.
A trusted server adapter must authenticate the learner, authorize access to
the lesson and evidence ledger, and load current approved lesson and assessment
records. The browser must not be trusted to supply authoritative identity,
approval, evidence, or source records.

## Fail-closed behavior

Cross-learner evidence, ambiguous skill matches, stale source-block references,
invalid source citations, unapproved lessons, and missing matching scenes
produce a rejected result with no runtime plan. The caller should route these
cases to a teacher or content-review workflow rather than silently falling
back to unrelated lesson content.

## Scope

Official curriculum and learner-upload content remain explicitly separated by
the underlying adaptive runtime's `contentScope`. The bridge only selects
existing scenes; it does not broaden the content scope or authorize external
questions, exercises, examples, or explanations.
