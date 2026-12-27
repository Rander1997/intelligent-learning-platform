# Book Studio Resumable Job Queue

## Purpose

A book is not one long request. Each confirmed lesson becomes an independently retryable job, tied to an immutable book edition, source fingerprint and generation key. This prevents a failed lesson from forcing the owner to reprocess an entire book and gives the studio truthful progress.

## Job lifecycle

`queued → leased → completed` or `queued → leased → queued` on a retryable failure, ending in `failed` after the bounded attempt count. Queued or leased jobs may be cancelled. A lease expires and can be reclaimed by another worker; the former worker's token can no longer commit a result.

## Safety and correctness

- Unique job IDs and idempotency keys prevent duplicate lesson tasks in a snapshot.
- Every job is bound to book ID, edition ID, lesson ID, generation key and source fingerprint.
- Claims are deterministic and select the oldest available job.
- Lease duration is bounded; completion and failure require the current lease token and an unexpired lease.
- Completion requires a durable result reference; this prevents a worker from claiming success without saving output.
- Retry count is bounded (default three), with explicit retry delay and a retained last error.
- Completed and cancelled jobs are terminal; a new generation requires a new generation key/revision.
- Queue snapshots are validated before transitions.

## Production adapter requirements (not implemented here)

This pure engine is not a database-backed queue. A production adapter must use a transaction or compare-and-swap on queue revision, server-generated unguessable lease tokens, authenticated worker identity, durable object storage before completion, idempotent provider calls where available, dead-letter monitoring, structured logs, cancellation propagation and retention controls. Never persist this queue only in a browser if multiple workers or admins can act on it.

## Integration contract

The Book Development Studio planner emits a stable generation key per lesson. `createStudioJobQueueFromBookPlan` now creates one job per lesson whose planner readiness is `ready-for-drafting`, and reports skipped lessons explicitly. The server adapter must recompute the plan from trusted records and create jobs only after the lesson boundary, all required source pages, review state and rights policy pass. A changed PDF checksum, edition, page range, generation template or model/provider configuration must create a new generation fingerprint; unchanged approved lessons should not be regenerated.

Audio is deliberately not part of this job type. Audio Factory jobs will be a separate future pipeline.
