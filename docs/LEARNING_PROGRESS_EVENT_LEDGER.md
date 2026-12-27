# Learning Progress Event Ledger

## Purpose

A typed, append-only domain ledger for one learner, one lesson and one content scope. It captures assessment attempts, hint usage, scene views, completed lesson steps and teacher review decisions. A projection converts assessment events into the existing adaptive teaching engine's evidence contract.

This is a pure domain reducer, not a database, audit service or authentication system.

## Integrity rules

- Events have stable IDs, contiguous sequence numbers, learner/lesson/scope identity, actor role and both occurrence and recording timestamps.
- Retries with the same event ID and identical content are idempotent. Reusing an ID with different content is rejected.
- Events outside the ledger's learner, lesson or content scope are rejected.
- Future timestamps, invalid chronology, duplicate source IDs, sequence gaps and backwards server-recording clocks are rejected.
- Learners cannot forge teacher diagnoses or unresolved grading decisions. Teacher-review events require a teacher actor, must target an earlier assessment event in the same ledger, and must include the teacher's explicit resolved outcome. A generic 'resolved' flag never fabricates a score.
- Review decisions append new events; they do not rewrite or delete original assessment evidence.
- Only assessment-attempt events are projected into adaptive evidence. Navigation, hint and completion events remain available for analytics without inflating mastery.

## Competitive design synthesis

- ADL xAPI defines learning statements around actor, verb, object, optional result/context and timestamps, supporting interoperable records of learning experiences. Rander uses a compact typed event vocabulary today and preserves explicit learner, activity, outcome and timing semantics; a future adapter can map these events to xAPI without coupling the core engine to one vendor.
- Moodle's event/log subsystem captures granular course interactions and supports course/site reports. Rander adopts the audit trail idea but separates learning evidence from navigation analytics so merely viewing a scene cannot count as demonstrated mastery.
- Khan Academy exposes skill-level mastery progression, activity history and the ability for skills to move up or down as new evidence arrives. Rander keeps the evidence trace and makes latest item outcomes authoritative.
- Anki FSRS exposes the trade-off between desired retention and review workload. Rander does not claim FSRS calibration; its simple spacing policy remains a replaceable strategy.

The differentiator is not more tracking for its own sake: each learning decision can be traced to the learner's evidence, approved lesson scope and source-backed item IDs.

## Integration contract and limitations

- The caller must authenticate the learner and authorize the lesson, item bank, actor role and content scope on a trusted server.
- The storage adapter must atomically append events, enforce unique event IDs and sequence numbers, and use server-recorded timestamps. The pure reducer cannot prevent concurrent writers or malicious clients.
- Event payloads intentionally omit raw answer text and personal data. Store richer responses separately under an explicit privacy/retention policy if required.
- The ledger currently models one lesson at a time; cross-lesson and course mastery should be derived by a separate aggregate projection.
- No database, API route, browser persistence, analytics dashboard or student UI is wired by this change.


## Focused regression coverage

The companion Node test file contains 18 declarations covering event validation, idempotency, conflicting IDs, scope isolation, teacher review, safe projection, malformed snapshots and timestamp/sequence integrity. These tests are authored but have not been executed in this environment.
