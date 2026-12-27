# Teacher Class Insights

## Purpose

This domain projection aggregates individual learner skill reports into a teacher-facing class summary. It is deliberately separate from student mastery calculation: the class layer describes patterns and review workload; it does not rewrite any learner's mastery state.

## Safeguards

- Reports must match the requested content scope and must not be future-dated.
- Duplicate learner identities invalidate all reports for that identity in the aggregation. The engine never chooses an arbitrary "latest" report.
- Learner report schema versions, skill-key identity tuples, status values and non-negative integer evidence counters are validated. Conflicting metadata for the same skill key is not merged.
- Class-wide concern is shown only after a configurable minimum cohort (default 3) and a configurable concern ratio (default 30%) are both met.
- Small cohorts are labelled `insufficient-cohort`, not "class struggling".
- Unresolved teacher-review cases have a separate queue, preserving learner, skill, lesson and source-block references.
- Official-curriculum and learner-upload evidence are never mixed.
- Recommendations identify existing lesson source blocks; the engine does not generate questions, diagnoses, or new curriculum content.

## Output

The projection reports per-skill learners needing practice, learners awaiting teacher review, independent correct/incorrect evidence totals, exact source block IDs, and a cautious class-pattern state. The review queue is a separate operational workload from class-wide reteaching signals.

## Limits

This is a pure aggregation function, not an authenticated teacher dashboard or class-membership authorization layer. The server must supply the roster and learner reports only after checking teacher-to-class permissions. The cohort threshold and concern ratio are initial product policy, not validated educational cut scores. They require field validation with Iraqi teachers and students before being treated as pedagogically optimal.

## Tests

`apps/web/tests/teacher-class-insights.test.mjs` covers class concern thresholds, small-cohort caution, evidence-linked review queue, content-scope isolation, duplicate learner exclusion and invalid configuration. Tests have been authored but not executed.
