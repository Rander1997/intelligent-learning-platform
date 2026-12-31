# Instructions for AI coding agents

## Mandatory numeral policy

- Write every numeric digit with ASCII digits only: `0123456789`.
- Never emit Arabic-Indic digits `\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669` or Eastern Arabic/Persian digits `\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9` in learner-facing text, generated explanations, summaries, examples, questions, answers, labels, dates, counters, filenames, or ordinary newly authored content. The only permitted source-code occurrences are the explicit conversion map and regression-test fixtures that prove the conversion; policy documentation may name the forbidden forms when explaining the rule.
- This rule applies even when the surrounding language is Arabic and the layout is RTL. Language direction must never change the digit system.
- Normalize learner-facing/generated text with `toAsciiDigits` from `apps/web/src/lib/numeral-policy.ts` at the presentation boundary. Validate authored data and add tests when introducing a new content pipeline.
- Preserve immutable raw source evidence exactly when required for curriculum traceability or legal/audit fidelity. Convert digits only in its learner-facing presentation copy; never rewrite the original source artifact or falsify an evidence quotation.
- Do not rely on locale-sensitive number formatting that can emit non-ASCII digits. Explicitly request Latin numbering where a formatter is used, and test its output.
- Before completing a change, scan newly added/modified user-facing strings and tests for forbidden digits. Tests must prove both Arabic-Indic and Eastern Arabic/Persian digits normalize to ASCII.

This is a permanent cross-agent rule. It applies to every human or AI contributor, including future ChatGPT sessions and external coding agents. It must not be weakened or silently removed.


## Lesson presentation and diagram synchronization

- Keep lesson presentation data declarative and typed. Never execute authored HTML, JavaScript, CSS, or arbitrary SVG.
- Every visual must retain valid `sourceBlockIds`; geometry construction elements must retain their own source evidence.
- If a narration cue controls a geometry step, its `geometryStep.visualId` must resolve to a geometry visual in the same scene, its integer `stepIndex` must be within the construction's declared step count, and the cue's `blockId` must be included in that visual's source links.
- Preserve geometry-step targets when duplicating scenes by remapping visual IDs. Remove dependent cues when their geometry visual is removed. Add regression tests for both lifecycle operations.
- Keep legacy scenes without geometry-step cues working through the existing progress-track behavior. Do not imply that authored cue timing is automatic speech recognition or audio alignment.
- Study relevant global products, but translate their strengths into Rander's curriculum-grounded model; do not copy a generic whiteboard workflow that loses textbook provenance.


## OCR and diagram extraction quality gates

- Treat missing OCR confidence as unknown, never as a value to omit from an average. For diagram labels, a line is unknown if any of its words lacks a valid confidence score; the page confidence is the weakest line, not the mean.
- Keep OCR text confidence separate from layout/structure confidence when providers expose both. A high text score does not prove correct reading order, table structure, figure association, or diagram semantics.
- Only compile textbook diagram shapes that are simple, non-degenerate polygons: reject repeated vertices, zero-area shapes, collapsed edges, and self-intersections. Reuse the canonical `isSimpleDiagramPolygon` guard in both direct compilation and extraction pipelines.
- Bound provider inputs, page dimensions, OCR word counts, lesson block counts, and proposal sizes before expensive work. Preserve fail-closed review/abstention behavior.
- A provider confidence score is not a guarantee of correctness. Every diagram node, relation, and explanation mapping must pass evidence validation and independent semantic review before becoming ready for teaching.


## PDF OCR and provisional table safeguards

- For OCR confidence aggregation, unknown is not zero and must never be omitted from an average. Use `minimumKnownOcrConfidence`: return null if any required score is missing, malformed or outside 0..1; otherwise use the weakest score.
- Provisional table cells must retain source word indexes, per-cell confidence and page-image review warnings. Table confidence is the weakest cell only when every cell has known confidence; otherwise it is null and the unknown-cell count must remain visible.
- Geometry-based table detection must remain provisional. Do not invent headers, merged cells, empty cells, wrapped-cell relationships, semantic column names or cross-page continuation.
- Keep OCR page structure bounded to 20,000 word boxes and provisional table detection to 4,000. Reject oversized inputs explicitly rather than silently truncating or entering unbounded grouping work.
- Formula detection must recognize short algebraic expressions such as `a + b` and `x - 2`, not only equations containing equals signs. Any formula-like OCR requires symbol-level comparison against the source image.


## Provider-neutral OCR evidence contract

- Normalize provider page output through `normalizePdfOcrProviderPageEvidence` before downstream use. Keep text, layout and combined confidence as separate nullable values; never derive a missing score from another component.
- Preserve region IDs, page numbers, normalized geometry, parse status, fallback reason, and source image references. A failed or image-fallback region remains review-required; do not silently replace it with generated text.
- Preserve figure-caption, footnote, heading and containment relationships only when the provider explicitly supplies their endpoints. Never infer semantic links from visual proximity alone.
- Reject duplicate region/relation IDs, invalid endpoints, cross-page references, malformed confidence, invalid geometry, and oversized page payloads. Keep rejected counts and actionable warnings.
- The normalized contract is not a provider integration by itself. Provider-specific adapters must map native payloads explicitly and retain source provenance before this normalizer is called.

## Immutable OCR teacher-review ledger

- Keep the normalized provider OCR page as an immutable original snapshot. Teacher corrections must be append-only review events; never overwrite original OCR text, confidence, page identity, geometry, parse status or fallback references.
- Record every review decision with a unique event ID, contiguous revision, actor ID, timestamp, reason and accepted/rejected decision. Rejected proposals remain auditable and must not affect the projected page.
- Replay accepted events deterministically to produce the reviewed projection. Revalidate the full event log on every append; fail closed on duplicate IDs, skipped revisions, malformed metadata or invalid changes.
- Support bounded text/kind corrections, same-page parent corrections and explicit relationship add/remove operations. Reject missing endpoints, duplicate relation IDs and parent cycles.
- Distinguish provider-declared relationships (provider-explicit) from teacher-created relationships (teacher-reviewed). Never relabel human review as provider evidence.
- A reviewed OCR projection is still not proof of semantic correctness or authorization to publish official curriculum content. It must pass the existing source-integrity and teacher/owner publication gates.

## Native Mathpix OCR adapter

- Map only documented Mathpix v3/pdf lines.json fields. Preserve page image identity, page number, pixel dimensions as normalized geometry only when dimensions and boxes are valid, parent_id hierarchy, native region type/subtype, separate text/layout/combined confidence, parse_status and fallback_reason.
- Keep Mathpix image-fallback references from its documented text_display image reference. Do not fabricate crop URLs or convert ordinary text_display into OCR text.
- Mathpix parent_id is hierarchy, not proof of caption-of or footnote-of semantics. Do not infer semantic relation edges from type names or proximity; leave them empty unless the provider explicitly supplies a typed relation.
- Pass malformed/oversized source evidence to the neutral validator for explicit rejection; preserve warnings and unknown confidence rather than substituting values.

## Mathpix native page confidence and image references

- The documented PDF lines.json page identity field is image_id (not image-id). Preserve it exactly as the source page reference.
- Preserve page_confidence.text_confidence, page_confidence.layout_confidence and page_confidence.confidence independently and as nullable values; never derive one from another.
- For image_fallback/failed regions, preserve the source crop reference found in Mathpix text_display, including documented LaTeX includegraphics references. Do not fabricate URLs or crop references.
- Fixture tests must use the provider's documented native field names and representative output forms, not adapter-invented aliases.

## OCR teacher geometry review

- Teacher-reviewed region geometry may be corrected only as normalized page coordinates with positive width/height and bounds fully inside the page.
- Geometry corrections are append-only review events. Preserve the original provider bbox and never alter confidence scores as a substitute for correcting geometry.
- A null corrected bbox explicitly means the reviewer could not verify a usable region box; it must not be replaced with a guessed rectangle.

## OCR review provenance must reach curriculum and assessment

- OCR-derived LearningCitation entries must carry an `ocrReview` reference containing the exact review session ID, final revision and one or more unique supporting region IDs.
- A review session is not complete merely because it contains accepted or rejected edits. Require an explicit accepted `confirm-review` event as the final event; any later mutation invalidates that completion.
- Curriculum pipeline input must include the referenced review sessions. Fail closed for missing sessions, unconfirmed sessions, stale revisions, page mismatches, missing/duplicate regions or duplicate review session IDs.
- Generated assessment questions must inherit the exact extraction method and OCR review session/revision/region references from their source block citations. Do not allow a question to swap, weaken or omit source provenance.
- Review confirmation is a human review checkpoint, not semantic entailment or publication approval. The final official-curriculum owner approval gate remains separate.

- For OCR citations, bind the review reference to the exact official page image identity (`sourcePageRef`) as well as source ID, page number, session ID, revision and supporting regions. A matching page number alone is insufficient.

## OCR review must be region-complete

- Before an OCR page can receive `confirm-review`, every normalized region in the immutable source snapshot must have an accepted `review-region` event with disposition `verified` or `excluded`.
- A rejected region-review proposal does not count. Accepted OCR text, kind, geometry, hierarchy or relationship changes invalidate the affected region review markers; require the affected regions to be reviewed again before page confirmation.
- A region marked `excluded` is not a valid source for any curriculum citation or generated assessment item. The curriculum OCR gate must fail closed if a citation points to an excluded region.
- Keep per-region disposition in the replay projection so the future teacher workbench can show verified, excluded and pending states without interpreting event logs independently.

- The teacher-facing OCR workbench must consume the deterministic `buildPdfOcrReviewWorkbenchModel` projection: show the immutable source-page reference, original and corrected text, region geometry, confidence, parse/fallback state, and verified/excluded/pending disposition. Do not let the UI infer review state by scanning raw events.
- Confidence-based priority is triage only. It must never auto-accept a region or replace comparison with the original page image.

- Page confirmation must also remain blocked when the provider-neutral normalizer rejected any source region or explicit relationship. Surface those rejected counts in the workbench; a UI must not hide or silently discard them.

- OCR review event timestamps must be valid and non-decreasing from the session creation time. Preserve revision order as the canonical audit order; reject events that predate the session or move backwards in time.
- The teacher workbench should render the audit timeline from `buildPdfOcrReviewAuditTimeline`. Show accepted and rejected proposals distinctly, including actor, time, reason, revision and affected region IDs; never hide rejected proposals.

- The `/admin/ocr-review` workbench is a local-first teacher review surface. It accepts normalized provider page evidence or an exported review session, optionally renders the matching source PDF page with region overlays, and stores the active session only in browser localStorage. Always make this local-only boundary explicit; do not imply server persistence, authenticated teacher identity or publication approval.
- OCR region overlays must stay hidden until the reviewer explicitly confirms that the selected PDF is the matching book/edition source. Never silently align a page number from an unrelated PDF.
- Keep original OCR text visible and unchanged as provenance. Normalize edited display/input metadata to ASCII digits; preserve original source text as captured.

- Textbook ingestion exports the selected page as provider-neutral OCR evidence for `/admin/ocr-review`. Preserve Tesseract line-level normalized boxes when valid; keep missing line confidence, layout confidence and combined confidence null. Never copy page confidence into every line or invent line geometry.

- Use `createTesseractPdfPageEvidence` for local ingestion-to-review handoff. Keep the source page reference, Tesseract line geometry and per-line confidence separate; never fabricate combined/layout confidence. If the OCR engine omits line geometry or confidence, preserve null and show a warning.

- Preserve OCR reading order as editable evidence. Use the append-only `move-region` event with a bounded target index; invalidate review dispositions for every region whose relative order changed. Expose source order separately from confidence-prioritized workbench order.


## OCR teacher workbench audit and triage

- Build the teacher UI from `buildPdfOcrReviewWorkbenchModel`; do not derive dispositions from raw event-log scans.
- Keep pending/verified/excluded states textually distinguishable; color is supplementary only.
- Confidence is triage evidence, never a probability of correctness or automatic acceptance. Surface missing geometry, unknown confidence, image fallback, hard failure and provider warnings separately.
- Never fabricate a bounding box for a region without valid geometry. Keep it selectable from the region list and explain why no overlay exists.
- Audit affected-region IDs must be resolved against the state immediately before each event: parent changes include old/new parents; relationship removal includes both prior endpoints; reading-order moves include every region in the moved interval. Rejected proposals may show proposed impact but must not mutate context for subsequent events.
- PDF.js documents and render tasks must be cancelled/destroyed when the source page changes or the workbench unmounts. Keep original PDF bytes browser-local unless an explicit upload workflow is approved.
- The current OCR review page is local-first. The generic `local-reviewer` actor label is not authenticated identity; localStorage is not durable server persistence; manual source confirmation is not cryptographic edition matching. State these limits clearly.
- A confirmed OCR review is not semantic approval, curriculum-owner approval, or publication authorization. See `docs/OCR_TEACHER_REVIEW_WORKBENCH.md`.

- Bound OCR audit replay to 20,000 events. Reject sparse event arrays and missing revision slots; do not use array iteration methods that silently skip holes for audit replay. Reject over-limit appends before replay.
- PDF.js page-count inspection must destroy its temporary document immediately; active viewer documents and render tasks must be released on cleanup.
