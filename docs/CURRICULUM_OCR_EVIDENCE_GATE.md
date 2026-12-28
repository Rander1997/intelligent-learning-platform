# Curriculum OCR Evidence Gate

## Purpose

OCR output is a transcription candidate, not an authoritative curriculum source. An OCR-derived citation cannot enter the official lesson review pipeline until a teacher has reviewed the exact source page and explicitly confirmed the reviewed revision.

## Evidence model

- Provider output is normalized into provider-neutral page evidence.
- Every page retains a stable page reference, provider identity, page number, per-region text/layout confidence, parse status, optional normalized bounds, parent-region identity and provider-declared relationships.
- Invalid or duplicate region identities and invalid relationship endpoints are rejected. Unresolved parent links and cycles are cleared with warnings rather than silently inferred.
- The normalizer does not infer semantic relationships from visual proximity.

## Review ledger

A review session is an append-only sequence of accepted/rejected review events. Each event has a stable ID, revision, actor, timestamp and reason. The projection is derived from the original evidence plus the accepted events.

The teacher can correct region text, region kind, parent links and bounds; review or exclude regions; reorder regions; and explicitly confirm the final review. Review confirmation is not implied by saving corrections.

## Curriculum gate

Every OCR citation must pin:

1. The exact review session ID.
2. The exact source-page reference.
3. The exact confirmed revision.
4. One or more unique region IDs supporting that citation.

The gate rejects missing sessions, invalid sessions, duplicate session IDs/citations, stale revisions, page mismatches, missing regions, excluded regions and sessions without explicit final confirmation.

Native-text citations do not need an OCR review session. OCR citations do.

## Pipeline behavior

`createCurriculumLessonPipelineReport` combines official-book scope, page/edition/role matching, source-grounding checks, independent question-to-source-block audit, and OCR review evidence. A failure in any gate prevents the lesson from becoming ready for teacher review. A successful deterministic report is not publication approval.

## Important limitations

- A teacher-confirmed OCR transcript is evidence of reviewed transcription, not proof that every generated paraphrase is semantically entailed by the page.
- OCR confidence is not a substitute for visual review.
- Provider-declared layout relationships are preserved as explicit metadata; the engine does not invent reading order, table structure, diagram meaning or causal relationships.
- The review session and pipeline modules are domain logic. Durable storage, actor authentication/authorization, audit-log retention and the admin review UI must be wired separately before treating the workflow as a production service.

## Validation

The tests cover normalization of provider evidence, malformed region/relationship rejection, review-ledger revisions, explicit confirmation, page and region identity, excluded regions, duplicate sessions, and pipeline blocking behavior.