# Learner Evidence Event Ledger

This pure module defines an immutable, idempotent append operation for learner evidence events.

- Validates event identity, skill/lesson references, exact source block IDs, outcome, assistance, learning mode, timestamp and optional response metadata.
- Exact replays of the same event ID and content are accepted as duplicates without adding a second event.
- Reusing an event ID with different content is rejected; the prior event is never overwritten.
- Future-dated events, malformed events and ledger-limit overflow are rejected.
- Returned snapshots are immutable copies and ordered by event time with a stable ID tie-break.

**Persistence boundary:** this is not a database and does not provide cross-device storage, authentication or concurrency safety. A production IndexedDB/server adapter must enforce a unique `(learnerId, eventId)` key transactionally, authenticate the learner on the server, derive timestamps server-side, and apply retention/export/deletion policy. Do not trust a browser-supplied learner ID as authorization.
