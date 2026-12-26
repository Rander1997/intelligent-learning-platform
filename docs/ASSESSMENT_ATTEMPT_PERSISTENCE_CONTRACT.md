# Assessment-attempt persistence and transaction contract

**Date:** December 26, 2026  
**Status:** database schema foundation authored; no database is provisioned or connected by this change.

## Why this layer is necessary

The domain runtime already provides immutable question snapshots, revision-checked answer mutations, retry idempotency, finalization and expiry. Those guarantees only survive process restarts, multiple application instances and devices when the state transition and its command receipt are committed atomically by a trusted persistence layer.

Canvas and Moodle product guidance repeatedly emphasizes answer autosave, visible save state, resume and reconnect behavior. Public student reviews and community reports also describe confusing navigation, failed uploads, crashes, delayed notifications and lost work. These reports are qualitative signals, not representative prevalence measurements. Rander's design response is to make the persistence protocol explicit: no optimistic "saved" claim before server acknowledgement, no silent last-write-wins, and a durable receipt for every accepted command.

## Additional product-friction findings

- An Instructure community thread documents a particularly damaging authoring failure: saving a quiz did not save an unsaved nested question or its answer comments, and the author had to remember several separate save actions in the correct order. This is a first-person support-community report, not a system-wide incident rate. Source: [Canvas unsaved quiz questions](https://community.instructure.com/en/discussion/581247/why-doesnt-canvas-auto-save-unsaved-quiz-questions).
- A verified G2 review describes inconsistent autosave behavior between different Canvas areas and difficulty troubleshooting features delivered through separate integrations. Source: [Canvas reviews on G2](https://www.g2.com/products/canvas-lms/reviews?page=6&qs=pros-and-cons).
- A 2026 instructor discussion mentions clunky quiz authoring, reporting gaps, and confusion between older and newer quiz experiences; a separate review notes that rich feature sets can make navigation and mobile layouts harder. Sources: [Canvas instructor discussion](https://www.reddit.com/r/canvas/comments/1tzff4b/what_could_be_better_about_canvas/), [Capterra review](https://www.capterra.com/p/127214/CANVAS/reviews/?page=23).
- Rander's product response: one durable command queue, stable retry IDs, strict per-attempt order, explicit server receipts, and a visible distinction between local storage and server acknowledgement. This reduces the burden on learners to remember multiple nested save actions. It does not eliminate the need for a clear UI and a real server integration.

## Included migration

`apps/web/db/migrations/0001_assessment_attempt_persistence.sql` defines:

- `rander.assessment_attempts`: one aggregate per tenant, learner and attempt; immutable question snapshot; current runtime JSON; status and revision; timestamps.
- `rander.assessment_attempt_command_receipts`: unique command identity, request digest, outcome, resulting revision and response. The composite primary key prevents two concurrent app instances from accepting the same command twice.
- `rander.assessment_attempt_events`: append-only event metadata with unique aggregate revision and an UPDATE/DELETE rejection trigger.
- indexes for learner attempt lists, active deadlines, receipt history and attempt timelines.
- database checks tying the persisted runtime's attempt ID, status and revision to their relational columns.

The schema deliberately does not invent a foreign key to a user table because this repository has no identified authentication or learner schema. It also does not enable RLS or create application roles. Those must be added only after the actual identity provider and tenant model are selected.

## Required server transaction

All commands must execute through one trusted server service. The service derives `tenantId` and `learnerId` from the authenticated session, loads the attempt under that ownership scope, uses database/server time, validates the complete pinned snapshot with `inspectAssessmentAttemptSnapshot`, validates the runtime with `inspectAssessmentAttemptRuntime`, then calls the pure domain transition.

### Create attempt

1. Authenticate learner and resolve tenant membership on the server.
2. Build and fully validate the immutable snapshot from approved questions and the requested blueprint.
3. Start a database transaction.
4. Insert the attempt row at revision 0 and an `attempt-created` event at revision 0.
5. Commit before returning the learner-safe projection. A duplicate attempt ID must return a conflict or the previously created attempt according to the product's explicit retry contract; it must never replace the snapshot.

### Save answer / submit / expire

1. Authenticate the request and verify ownership using the tenant + learner + attempt composite key.
2. Begin a transaction and lock the attempt row with `SELECT ... FOR UPDATE`, or use a single compare-and-swap update with `WHERE revision = expectedRevision`.
3. Look up `(tenant_id, learner_id, attempt_id, command_id)` in the receipt table.
   - Same command ID and same canonical request digest: return the stored receipt without applying again.
   - Same command ID and different digest: return an idempotency conflict; preserve the original answer and receipt.
4. For a new command, validate current state and expected revision. Ignore client-provided learner IDs, timestamps and snapshots. Use trusted server time and the stored snapshot.
5. Run the pure domain transition. Do not weaken revision, deadline or lifecycle checks to make a request succeed.
6. If applied, update runtime + status + revision + timestamps using the expected old revision. Insert the command receipt and one event row in the same transaction.
7. Commit all three writes together. If any write fails, roll back all of them.
8. Return a learner-safe projection and a server-issued receipt containing attempt ID, command ID, acknowledged revision, server timestamp and outcome.

The row lock is the straightforward implementation. Compare-and-swap is also valid, but a zero-row update must be treated as a revision conflict and reconciled by reloading state. Never acknowledge a write before commit.

## Client save-state contract

The future UI should distinguish these states in plain Arabic text, not just a spinner or a generic "saved" label:

- **محفوظ على هذا الجهاز:** local durable queue accepted the edit; the server has not acknowledged it.
- **جارٍ الحفظ:** request is in flight.
- **تم الحفظ:** server receipt confirms the revision and timestamp.
- **بانتظار الاتصال:** queued locally while offline; the learner can continue only if the attempt policy permits offline work.
- **توجد إجابة أحدث:** server revision advanced elsewhere; reload/merge is required. Never overwrite silently.
- **تعذر الحفظ:** retain the local draft, explain the retry action, and do not imply that the server has it.
- **تم التسليم:** final server receipt exists. Show its identifier and timestamp.

A last-saved indicator must display the last server-acknowledged time, not the last keystroke time. For long-form answers, use a debounce for network efficiency but persist local drafts promptly. Flush pending writes before navigation where possible, while never relying on page-unload handlers as the only save mechanism.

## Offline and multi-device reconciliation

- Store offline commands in IndexedDB with stable command IDs, immutable request bodies, creation order and attempt scope.
- Replay commands in order per attempt after reconnect. Do not reorder commands from the same attempt.
- The server remains authoritative. If a queued command's expected revision is stale, stop that attempt's queue, fetch the latest learner-safe state and present a conflict/recovery path.
- Do not use last-write-wins for answer changes. A stale device must not erase a newer answer.
- Keep local drafts until a matching server receipt is confirmed. A network timeout is an unknown outcome, not proof of failure; retry the same command ID and payload.
- Offline deadline behavior must be an explicit assessment policy. A browser clock cannot decide whether a timed attempt is still valid.

## Security, privacy and operations

- Keep scoring keys and correct-answer metadata on the trusted server. Learner projections are not authorization.
- Apply row-level ownership/tenant isolation at the database boundary once the real auth provider is integrated. Use separate least-privilege database roles for migrations and runtime traffic.
- Encrypt transport and backups; consider application-level encryption for sensitive free-text answers and define key rotation before storing real learner work.
- Keep audit event metadata bounded and free of raw answer content. Define retention, deletion, export and legal-hold policies before production.
- Add metrics for save acknowledgement latency, pending queue age, retry rate, idempotency conflicts, revision conflicts, failed submissions and recovery success. Alert on sustained save failures, not merely HTTP availability.
- Back up the database and test restore procedures. A successful backup job without a restore test is insufficient.
- Rate-limit command endpoints and bound payload sizes. Validate JSON shape and schema version at every trust boundary.

## Explicit non-claims

This change adds a PostgreSQL schema migration and a documented transaction contract only. It does **not** add or connect PostgreSQL, choose a database host, provision secrets, implement authentication, define RLS policies, create HTTP routes, add IndexedDB outbox code, connect UI autosave, or enable cross-device resume. The migration must be reviewed and applied in the chosen database environment before any API can use it. No deployment or GitHub Actions workflow is part of this work.

## Research references

- [Canvas student quiz safeguards and save behavior — UW–Madison](https://kb.wisc.edu/luwmad/101386)
- [Canvas student app listing and verified user reviews](https://play.google.com/store/apps/details?id=com.instructure.candroid)
- [Canvas learner app — App Store release notes and reviews](https://apps.apple.com/us/app/canvas-by-instructure/id480883488)
- [Canvas LMS user reviews — G2](https://www.g2.com/products/canvas-lms/reviews)
- [Moodle quiz attempts](https://docs.moodle.org/501/en/mod/quiz/attempt)
- [Moodle quiz usage and autosave guidance](https://docs.moodle.org/503/en/Using_Quiz)
- [PostgreSQL MVCC and transaction isolation](https://www.postgresql.org/docs/15/mvcc-intro.html)
- [MDN IndexedDB transaction model and limitations](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology)
- [MDN storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [web.dev persistent storage guidance](https://web.dev/articles/persistent-storage)
- [Canvas community report on nested quiz save failures](https://community.instructure.com/en/discussion/581247/why-doesnt-canvas-auto-save-unsaved-quiz-questions)
- [Canvas verified user reviews on autosave consistency](https://www.g2.com/products/canvas-lms/reviews?page=6&qs=pros-and-cons)

Review findings are qualitative and product-specific. Rander should validate the proposed flows with Iraqi students and teachers across low-bandwidth mobile networks before claiming production reliability.


## Database invariant hardening — December 26, 2026

A second migration, `apps/web/db/migrations/0002_assessment_attempt_immutability.sql`, adds database-enforced protections beyond the initial schema:

- Attempt tenant/learner/attempt identity, blueprint, lifecycle timestamps, creation time, top-level snapshot and embedded runtime snapshot cannot be rewritten.
- Every accepted aggregate update must advance the revision exactly once; stale writers receive a serialization-style conflict.
- Closed attempts cannot be changed again.
- Submission timestamps must fall within the attempt's permitted time window; an attempt without a deadline cannot be marked expired.
- The database assigns `updated_at` using its own clock rather than accepting a client-provided timestamp.
- Command receipts are append-only and cannot be updated or deleted.

This hardening is intentionally a database guardrail, not a substitute for the documented authenticated service. The application still needs a trusted identity provider, tenant membership checks, a database connection, transaction orchestration, RLS/least-privilege roles and API integration. Neither migration has been applied to a live database in this repository workflow.

The additional regression file `apps/web/tests/assessment-attempt-immutability-migration.test.mjs` checks the migration's critical invariants. Tests have been authored but not executed here.
