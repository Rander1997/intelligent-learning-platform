# Curriculum Hint Ladder Engine

The hint ladder reveals one progressively stronger hint at a time for a specific
assessment item. Hints are pre-authored and approved; this engine selects and
discloses them but never generates instructional or assessment content.

## Safety and learning behavior

- Every hint is bound to one learner request context, assessment item, skill,
  lesson, curriculum scope, source block and approved citation keys.
- Levels must be complete and sequential: 1, 2, then 3. A caller cannot skip
  unrevealed levels by forging the progress counter.
- Only approved or published hints are eligible.
- Duplicate IDs, duplicate levels, missing levels, foreign sources, mismatched
  scope, invalid citation keys and oversized registries are rejected.
- Only one next hint is returned per call; answer keys and answer text are not
  part of the hint contract.
- The result can be recomputed against trusted input to detect tampering.

## Integration boundary

The caller must authenticate the learner, load the approved assessment and
hint registry from trusted storage, and persist the learner's revealed level
server-side. Never accept `currentLevel`, learner identity, hint text or
approval state directly from an untrusted client as authoritative.

For official curriculum, the approved hint authoring process must ensure the
hint is derived from the selected book lesson and the exercise's own cited
source. Learner-upload scope remains separate from official curriculum.
