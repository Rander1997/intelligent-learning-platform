# Assessment-to-Learning-Ledger Bridge

## Purpose

The assessment pipeline previously had two useful but separate pieces: source-aware assessment finalization and an append-only learner progress ledger. This bridge connects them without allowing unverified feedback or loose book/page references to become mastery evidence.

## Contract

`appendFinalizedAssessmentToLedger` accepts only:

- Feedback that passes the existing assessment quality gate and exact-lesson traceability check.
- A valid lesson and a valid ledger scoped to the same learner, lesson, and content scope.
- A trusted activity context with explicit item ID, assistance level, learning mode, event time, and server-recorded time.
- A direct lesson block reference for every assessed criterion. A citation to a book or page alone is insufficient.

It emits one assessment event containing the final verdict, exact source block IDs, activity-authored learning mode, assistance, and optional response metadata. The bridge does not grade answers, invent skill mappings, infer learning mode from response behavior, or establish user authorization.

## Retry and conflict behavior

The attempt ID is the ledger event ID. An identical retry preserves the original sequence and is returned as a duplicate. Reusing that ID with a different event payload is rejected by the ledger's conflict check. This makes client retries safe at the pure reducer boundary; durable idempotency still requires a database uniqueness constraint and transaction at the server boundary.

## Security and production boundary

This is a pure domain bridge, not a persistence or authorization implementation. Production integration must derive learner identity and recorded time on the server, authorize the learner against the lesson and content scope, validate the activity item against the approved lesson blueprint, and append under a transaction or compare-and-swap sequence check. Never trust a browser-supplied learner ID, actor role, timestamp, source block ID, or learning mode as authoritative.

The bridge deliberately requires all criteria to resolve to actual lesson block IDs. The existing general traceability checker also permits citation IDs for explanatory purposes; those citation-only references cannot independently update progress.

## Tests

`apps/web/tests/assessment-ledger-bridge.test.mjs` covers accepted projection, citation-only rejection, uncertain grading rejection, scope mismatch, identical retry, and conflicting attempt reuse. The tests have been authored but have not been executed in this environment.


## Approved activity blueprint binding

The bridge now also requires a server-loaded `assessment-activity-blueprint/1.0` with approved status, approving teacher identity and approval time. The selected item ID must exist exactly once in that blueprint, and its source exercise block and learning mode must match the attempt context. The approval time cannot be later than the server recording time. The referenced lesson block must actually be an exercise, the lesson must be approved or published, and every assessment criterion must cite that exact exercise block.

This validates consistency between the assessment event and the trusted activity definition. It does not cryptographically prove that a browser did not forge the blueprint: the production caller must load it from the authoritative server-side curriculum/activity store and must never accept a client-submitted blueprint as trusted input.
