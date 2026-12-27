# Assessment-to-Learner Evidence Adapter

This adapter is the guarded bridge between assessment finalization and the learner skill model.

- It accepts only assessments that pass the existing feedback consistency checks and lesson-source traceability gate.
- It requires an explicit teacher-reviewed mapping from criterion IDs to curriculum skill IDs.
- It requires each criterion to cite an exact lesson block, not merely a book title or display label.
- It converts criterion outcomes into learner evidence events and preserves the attempt timestamp, assistance mode and assessment mode.
- It rejects review-required, malformed, future-dated, unmapped or weakly sourced assessments.

The adapter does not infer skills from natural-language questions and does not create learning content. This prevents an AI guess from silently changing a learner's mastery state.

The adapter is a callable module only. Persisting its events and connecting it to the production assessment lifecycle remain integration work. Its timestamp is validated against the current server clock; production ingestion should inject a trusted server timestamp and enforce idempotency at the database boundary.
