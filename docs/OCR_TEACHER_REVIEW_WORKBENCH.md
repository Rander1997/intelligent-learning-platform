# OCR Teacher Review Workbench

## Purpose

The OCR review workbench is a local-first human verification surface between document recognition and official curriculum ingestion. It is not an OCR provider, authenticated teacher service, semantic verifier, or publication approval system.

## Comparative product evidence

- Mathpix exposes text, layout, and combined confidence separately. Its documentation explicitly cautions that confidence estimates can miss omitted content, repeated text, and incorrect reading order. Rander therefore uses confidence only to prioritize review; it never treats a high score as proof or auto-accepts a region.
  - https://docs.mathpix.com/reference/post-v3-pdf
  - https://docs.mathpix.com/reference/post-v3-text
- Articulate's accessibility guidance recommends predictable layouts, clear feedback, keyboard operation, visible focus, descriptive labels, and not relying on color alone. Rander keeps textual state labels beside colored states, exposes search and filters, and keeps the audit history visible.
  - https://www.articulatesupport.com/article/Storyline-360-How-to-Design-an-Accessible-Course
- Adobe Acrobat's OCR workflow emphasizes visually checking recognition against the original scan. Rander keeps the original provider snapshot immutable and shows source-page overlays only after the reviewer explicitly confirms the PDF source identity.

These references document vendor guidance and limitations; they are not independent benchmark results or claims that Rander outperforms those products in measured accuracy.

## Current workbench behavior

- The teacher UI consumes `buildPdfOcrReviewWorkbenchModel`; it does not derive review state by parsing the event log itself.
- Regions can be searched by identifier, type, recognized text, and fallback reason; filtered by pending, verified, or excluded state; and sorted by priority or original reading order.
- The quality strip distinguishes critical/high priority, missing geometry, unknown combined confidence, image fallback, and hard OCR failure.
- Provider warnings and rejected source region/relationship counts are surfaced. A page cannot be confirmed while rejected source evidence remains unresolved.
- A missing or invalid bounding box stays absent. The UI explicitly states that it will not invent geometry.
- Original OCR text remains visible beside the corrected projection.
- The source PDF is loaded in the browser only. PDF.js document resources are cancelled/destroyed when the page changes or the component unmounts.
- Session storage and export remain browser-local. The audit actor is a generic `local-reviewer` label, not a verified identity.

## Audit impact semantics

The audit timeline resolves affected region IDs against the state immediately before each event:

- Text, kind, and geometry edits identify the edited region.
- Parent changes identify the edited region, its previous parent, and its proposed new parent.
- Relationship additions/removals identify both endpoints. Removal resolves endpoints from the active relationship before applying the event.
- Reading-order moves identify every region in the inclusive range whose relative order changes.
- Rejected proposals remain visible with their proposed impact, but do not mutate relationship, hierarchy, or reading-order context for later events.

This makes the timeline useful for understanding which region reviews were invalidated without changing the immutable audit ledger or its deterministic replay semantics.

## Explicit limitations and next gates

- Source-PDF matching is a manual reviewer confirmation. It is not a cryptographic comparison against an ingestion-time PDF fingerprint, and it does not prove book/edition identity.
- Browser localStorage is not durable server persistence, not cross-device synchronization, and not a trusted append-only database.
- `local-reviewer` is not authentication or authorization.
- A confirmed OCR page is only a human OCR-review checkpoint. It does not establish semantic entailment, curriculum-owner approval, or permission to publish generated explanations or questions.
- No component-level visual/accessibility test or browser PDF rendering test has been executed in this environment. Regression test declarations have been added, but tests must be run in a suitable local checkout before release.


## Bounded ledger replay

- The review engine rejects event arrays larger than 20,000 entries before replay.
- Replay uses an indexed loop and rejects sparse arrays / missing revision entries instead of silently skipping holes through `Array.prototype.forEach`.
- Appending beyond the ledger bound is rejected before replay work. Export and archive the session before starting a new bounded session.
- This is a resource-exhaustion guard, not a cryptographic tamper-evident hash chain. A user-controlled localStorage JSON file can still be modified outside the application.

## PDF.js resource ownership

The page-count-only PDF.js document opened during file selection is destroyed immediately after reading `numPages`. The display document is a separate instance and is destroyed on page change/unmount; render tasks are cancelled. This avoids retaining a redundant document worker while the visible page is rendered.
