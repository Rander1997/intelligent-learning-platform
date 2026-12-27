# Assessment server persistence contract

Status: architecture contract only. This document does not claim that a server endpoint or database has been implemented.

## Why this boundary exists

The web application currently uses Next.js static export. The learner attempt runtime, immutable snapshot builder, IndexedDB outbox, and sequential sync adapter are client-side/domain primitives. They are not an authenticated server persistence system. The browser-provided account scope, learner ID, approval metadata, timestamps, revision, or blueprint must never be treated as authority.

A future server adapter must own identity, approval, time, revision, persistence, and result disclosure.

## Required transaction boundary

Every accepted command must commit these changes in one database transaction:

1. Resolve the authenticated learner from the server session. Ignore learner/account identifiers supplied in the request body.
2. Load the attempt using both attempt ID and authenticated owner ID. Return a non-enumerating not-found/forbidden response for another learner's attempt.
3. Load the immutable approved attempt snapshot from server storage. Never rebuild questions from the current question bank during resume.
4. Check the unique idempotency key scoped to the attempt. If an identical command already committed, return its original receipt. If the same key is reused with different canonical payload, reject it as an idempotency conflict.
5. Canonicalize the allow-listed command payload and compute a server-side SHA-256 digest (with a versioned domain separator). Never trust a client-supplied digest. Compare expectedRevision to the stored attempt revision. Reject stale writes; never silently rebase learner answers.
6. Evaluate deadlines and release rules using server time and server-side policy.
7. Apply the pure attempt aggregate transition.
8. Persist the new attempt revision and command receipt atomically. A successful response is sent only after the transaction commits.

The outbox's expiring cross-tab lease reduces duplicate local dispatch. It is not a substitute for this transaction or server idempotency. Network retries are expected; the server must make them safe. The pure browser aggregate now uses a deterministic SHA-256 digest for local command receipts and final-answer consistency checks; this is tamper-evident bookkeeping, not proof of identity, approval, or server authority. The server must independently recompute and persist its own digest.

The PostgreSQL schema foundation is represented by migrations 0001–0003 under apps/web/db/migrations. Migration 0003 adds runtime/snapshot parity and lowercase 64-character SHA-256 checks as `NOT VALID`. PostgreSQL enforces them for new or changed rows without forcing immediate full-table validation that could reject legacy short checksums or cause an unplanned scan. Run the preflight queries below, remediate legacy rows explicitly, then validate each constraint in a controlled window. These migrations define constraints only; they do not provision authentication, row-level security, connection pooling, or HTTP handlers, and they have not been applied to a live database.

## Suggested storage model

A relational database can implement this contract with the following logical records (physical table names are implementation choices):

- assessment_attempts: id, owner_user_id, status, revision, snapshot_id, started_at, expires_at, submitted_at, updated_at.
- assessment_attempt_snapshots: id, attempt_id, schema_version, payload_json, integrity_digest, created_at. Snapshot rows are immutable after creation.
- assessment_attempt_commands: attempt_id, command_id, payload_digest, result_status, resulting_revision, receipt_json, committed_at. Unique constraint on (attempt_id, command_id).
- assessment_attempt_events (optional audit stream): append-only state transitions with actor, command, revision, and server timestamp; avoid duplicating sensitive response payloads unnecessarily.

The attempt row should be locked or updated with a compare-and-swap condition such as WHERE id = ? AND owner_user_id = ? AND revision = ?. A unique command constraint handles concurrent idempotent retries. If either write fails, the entire transaction rolls back.

## Transport contract

The browser sends a command envelope containing only:

- attemptId
- commandId (stable across retries)
- expectedRevision
- commandType
- allow-listed command payload

The browser does not send authoritative ownerUserId, approvedBy, approvedAt, serverAt, scoring policy, answer key, disclosure policy, or trusted blueprint content. Canonical JSON must reject non-JSON host objects, accessors, symbol keys, sparse arrays, non-finite numbers, excessive depth, and oversized payloads before hashing.

A successful receipt contains attemptId, commandId, outcome (applied or already-applied), acknowledgedRevision, and canonical server timestamp. A conflict receipt contains the same identifiers and a stable conflict code. Do not acknowledge/remove an IndexedDB outbox entry until the receipt identity and next revision have been validated.

## Server-owned attempt creation

Attempt creation must resolve the approved assessment blueprint from the trusted curriculum store, validate its review/approval metadata, select only approved question versions, and generate the immutable snapshot on the server. The exact selected question payload and version must be persisted before any learner projection is returned.

The learner projection must recursively remove scoring keys, accepted answers, answer explanations, general/specific feedback, rubrics, grading metadata, hidden hints, and any nested answer-bearing assets according to a versioned disclosure policy. The authoritative snapshot remains server-only.

## Result release

Result release is a separate server-authorized read, not a field toggle controlled by the client. The server evaluates the assessment's release policy and caller permissions before projecting correctness, marks, feedback, model answers, or rubric details. Teacher review and learner review must use distinct projections.

## Minimum acceptance tests before production

- Learner A cannot read, mutate, submit, or release Learner B's attempt.
- Same command ID + same canonical payload returns the original receipt without incrementing revision twice.
- Same command ID + changed payload is rejected and preserves the original command.
- Two simultaneous writes with the same expected revision cannot both commit.
- A lost HTTP response followed by a retry returns the original committed receipt.
- Snapshot contents remain byte-for-byte stable after question-bank edits or retirement.
- Client clock changes cannot extend an attempt or release feedback early.
- Hidden answer-bearing fields are absent from every learner projection, including nested metadata and assets.
- Outbox conflict stops later commands; no automatic rebase or data loss occurs.
- Resume returns the exact pinned questions, answers, revision, and server-authorized disclosure state.

## Deployment prerequisite

Before wiring an HTTP transport, replace the static-export-only deployment assumption with a supported server runtime or a separately deployed authenticated API. Keep static curriculum assets and the student UI if desired, but route attempt creation, command commits, ownership checks, and result release through the trusted server. Do not add a fake API route to the current static export and do not label IndexedDB as cloud persistence.


## Migration 0003 rollout checks

Run these read-only checks before deciding whether to validate the new constraints:

```sql
SELECT count(*) AS snapshot_mismatches
FROM rander.assessment_attempts
WHERE NOT (runtime ? 'snapshot' AND (runtime -> 'snapshot') = snapshot);

SELECT count(*) AS legacy_receipt_digests
FROM rander.assessment_attempt_command_receipts
WHERE request_digest !~ '^[0-9a-f]{64}$';

SELECT count(*) AS legacy_event_digests
FROM rander.assessment_attempt_events
WHERE event_digest !~ '^[0-9a-f]{64}$';
```

Only after each count is zero, validate separately:

```sql
ALTER TABLE rander.assessment_attempts VALIDATE CONSTRAINT assessment_attempt_runtime_snapshot_matches;
ALTER TABLE rander.assessment_attempt_command_receipts VALIDATE CONSTRAINT assessment_attempt_receipt_sha256_digest;
ALTER TABLE rander.assessment_attempt_events VALIDATE CONSTRAINT assessment_attempt_event_sha256_digest;
```

Do not rewrite legacy digests by hashing the old digest string. Recompute from the original canonical command/event payload using a documented digest version, or retain the record as explicitly versioned legacy evidence.


## Cross-tab lease expiry while a request is in flight

A browser lease is a best-effort coordination hint, not a distributed lock. A request can outlive its lease; another tab may reclaim the same command while the first request is still awaiting a response. The transport must therefore:

- Keep the same command ID and canonical payload across retries; server idempotency is mandatory.
- Treat a receipt as evidence that the server committed the command, but remove the local queue entry only if the current tab still owns the lease or another tab has already removed the entry.
- If lease ownership changed before a local retry/conflict/ack mutation, return a busy result, preserve the queue entry, and stop dispatching later commands. Do not turn a lease race into a destructive retry or a false local success.
- Never infer that a command is acknowledged merely because a request was sent; validate receipt identity and exact next revision first.
