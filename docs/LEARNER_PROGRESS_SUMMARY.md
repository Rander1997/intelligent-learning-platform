# Learner Progress Summary

This read-only projection summarizes a learner against a curriculum-owned list of skill IDs.

- Course mastery is the share of all unique curriculum skills currently Proficient or Mastered; unattempted skills remain in the denominator.
- Skills with duplicate or ambiguous assessment records are marked unverified and do not increase mastery.
- Assessments for skills outside the selected curriculum are ignored and reported.
- The summary exposes attempted, unattempted, unverified, proficiency, mastery and due-review counts.
- Empty courses return a null percentage instead of dividing by zero.

This is a deterministic projection, not a grade or psychometric score. It does not persist data, infer curriculum skills, or decide that an assessment is valid; upstream assessment and evidence gates remain mandatory. The caller must supply the authoritative curriculum skill IDs and current assessment snapshot.
