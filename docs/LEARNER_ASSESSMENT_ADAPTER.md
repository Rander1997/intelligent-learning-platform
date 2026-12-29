# Assessment-to-Learner Evidence Adapter

This adapter is the guarded bridge between assessment finalization and the learner skill model.

- It accepts only assessments that pass the existing feedback consistency checks and lesson-source traceability gate.
- It requires an explicit teacher-reviewed mapping from criterion IDs to curriculum skill IDs.
- It requires each criterion to cite an exact lesson block, not merely a book title or display label.
- It converts criterion outcomes into learner evidence events and preserves the attempt timestamp, assistance mode and assessment mode.
- It rejects review-required, malformed, future-dated, unmapped or weakly sourced assessments.

The adapter does not infer skills from natural-language questions and does not create learning content. This prevents an AI guess from silently changing a learner's mastery state.

The adapter is a callable module only. Persisting its events and connecting it to the production assessment lifecycle remain integration work. Time validation is deterministic when the caller supplies `now` as an ISO timestamp or epoch milliseconds. If omitted, the adapter uses the system clock. An invalid injected clock rejects the context rather than falling back silently. The injected clock is validation metadata and is not copied into the learner evidence event. Production ingestion should inject a trusted server timestamp and enforce idempotency at the database boundary.

The focused Node test covers finalizability, missing skill mappings, missing block evidence, future timestamps and injected-clock boundary cases. Run it locally with:

```sh
node --test apps/web/tests/learner-assessment-adapter.test.mjs
```

This update does not invoke GitHub Actions. Typecheck, lint and production build still require a local development environment.
