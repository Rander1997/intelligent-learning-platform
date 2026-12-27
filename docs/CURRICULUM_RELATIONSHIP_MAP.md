# Curriculum Relationship Map

Schema: `rander-curriculum-relationship-map/1.0`

## Purpose

Build a reviewable relationship graph across separately uploaded textbook files. The Student Book remains the primary lesson sequence. Activity Book / Workbook sections and exercises can be suggested as practice for a specific lesson, without assuming that the two books share page numbers, ordering, headings, or unit layouts.

This is a deterministic evidence-ranking baseline, not semantic AI. It deliberately produces suggestions only.

## Supported structural vocabulary

The map accepts `part`, `unit`, `chapter`, `topic`, `lesson`, `section`, `exercise`, and `review`. A book may use any subset or nesting pattern. The engine does not require units, chapters, or a fixed hierarchy.

Every node carries its own book role, book ID, page range, optional edition, parent, order, and human-confirmed state. Missing parents, cycles, duplicate IDs, invalid page ranges, and unconfirmed nodes are surfaced as issues.

## Matching signals

For each confirmed activity node, candidate Student Book lessons are ranked using:
- informative exact title-token overlap;
- shared named parent context (unit, chapter, part, topic);
- same ordinal within parent, only as a small supporting signal and never alone;
- source page references on both sides so a reviewer can inspect the original PDFs.

Page adjacency is intentionally not used across different books. The same page number in two books is not evidence of a relationship. The engine never treats a suggested link as approved. Low scores remain unmatched; near-ties remain ambiguous; every result requires owner approval.

## Runtime contract

A learner-facing lesson may expose only owner-approved relationships from a published curriculum release. The Student Book lesson opens first; its approved linked activities can then be offered as the directly related practice. Unmatched or ambiguous activities stay out of the learner path until reviewed. A missing Activity Book is valid and must not trigger fabricated exercises.

## Quality and safety boundaries

- Never generate new exercises as a substitute for a missing Activity Book.
- Never infer a link from page number alone.
- Never silently select one candidate when several are nearly tied.
- Preserve both source page ranges and edition IDs.
- Re-run matching when either book edition or confirmed structure changes.
- Approval is a separate editorial action; this engine has no persistence, auth, upload, AI provider, or publish integration.
- The matcher does not understand diagrams, OCR layout, synonyms, or semantic equivalence. Those require richer extraction/AI review later, with human approval still mandatory.

## Tests

`apps/web/tests/curriculum-relationship-map.test.mjs` covers source references, unit context, unmatched/ambiguous policy, unconfirmed structures, malformed IDs, parent cycles, role mismatch, and approval gates.
