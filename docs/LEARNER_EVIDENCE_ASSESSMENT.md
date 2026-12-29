# Learner Evidence Assessment Bridge

The evidence-assessment bridge connects the immutable learner evidence ledger to per-skill assessment and curriculum-wide progress summaries.

## Data flow

1. Accept a ledger with the expected schema and authenticated learner identity supplied by the trusted caller.
2. Revalidate every stored event through the ledger append contract. Malformed events, duplicate event IDs, future timestamps, and invalid optional metadata fail the complete projection.
3. Group accepted events by curriculum-owned skill ID.
4. Assess every curriculum skill, including skills with no attempts (which remain `not-started`).
5. Produce a course progress summary using the complete curriculum skill list as the denominator.
6. Derive ranked next-action recommendations from each skill assessment and its own evidence-linked source blocks.
7. Report events for unknown curriculum skills without counting them toward course mastery.

## Safety properties

- The bridge does not infer skill IDs from question text or learner responses.
- Only evidence already linked to explicit skill, lesson, and source-block IDs is projected.
- Duplicate event IDs invalidate the ledger projection, even if a repeated event is otherwise an exact replay.
- Invalid injected clocks fail closed.
- Events outside the current curriculum skill list are excluded from mastery and reported.
- Recommendations are derived from the skill model, ordered by priority, and retain source-block IDs from that skill's evidence. They do not generate new lesson content or assessment items.
- Assessment results remain deterministic for a fixed ledger, curriculum list, options, and clock.

## Persistence and authorization boundary

This is a pure in-memory projection, not a persistence or authorization layer. A production adapter must authenticate the learner, enforce a unique `(learnerId, eventId)` constraint transactionally, derive trusted timestamps, verify that source blocks belong to the authorized lesson and curriculum version, and implement retention/export/deletion policy. Never use a browser-supplied learner ID as authorization.

## Input limits and fail-closed behavior

- The assessment bridge accepts at most 10,000 ledger events and 5,000 curriculum skill IDs per projection.
- Curriculum skill IDs must be unique, non-empty, and no longer than 200 characters.
- An explicitly supplied misconception-code allowlist must be an array of unique, non-empty strings no longer than 200 characters.
- Oversized or malformed inputs are rejected before any skill assessment or recommendation is returned. The bridge does not silently truncate evidence.
