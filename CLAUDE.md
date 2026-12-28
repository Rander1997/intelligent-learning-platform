# Repository Instructions

## Permanent Rule: Top Editor Toolbar

The reference implementation is `apps/web/public/notes-editor/index.html`.

This toolbar is a permanent product requirement and must remain visually and behaviorally unchanged:

- It appears at the top of every notebook, whether new or existing.
- It appears at the top of every opened or imported file, including PDFs and images.
- Never move, redesign, restyle, replace, or remove it.
- Preserve its two frames:
  - Fixed frame: Back, Undo, Redo.
  - Scrollable, reorderable tools frame.
- Preserve the existing interaction model:
  - First tap selects a tool.
  - Second tap on the selected tool opens its options.
  - The user's saved button order is retained.
- New tool buttons may be added only inside the existing tools frame and must follow its current style.
- Refactoring into components is allowed only when the rendered appearance and behavior remain exactly the same.
- Bug fixes and feature improvements are allowed, provided they do not violate these constraints.
- If a requested task would require changing the toolbar's position or design, stop and ask the repository owner for approval before making that change.

Before changing notebook, PDF, image, editor-shell, or toolbar code, inspect the reference implementation and verify that the change preserves this rule. Do not treat this instruction as optional or override it with general design preferences.

## Permanent Rule: ASCII Numerals Only

Every number written or displayed anywhere in Rander must use ASCII digits `0123456789` only, including Arabic-language and RTL content. Never author Arabic-Indic digits `٠١٢٣٤٥٦٧٨٩` or Eastern Arabic/Persian digits `۰۱۲۳۴۵۶۷۸۹`.

This applies to all UI text, AI-generated explanations, summaries, examples, exercises, questions, answers, dates, counters, metadata, code comments, documentation, and exports. The forbidden glyphs may appear only in the conversion map and regression-test fixtures that verify normalization, or in policy documentation explaining the rule. All future AI coding agents and future ChatGPT sessions must follow this rule. Use `toAsciiDigits` and `containsNonAsciiDigits` from `apps/web/src/lib/numeral-policy.ts` for learner-facing text normalization and validation. Do not allow locale-sensitive formatting to emit non-ASCII digits; explicitly request Latin numbering and test it.

Preserve immutable official-source evidence and exact quotations when source fidelity is required. Normalize only the learner-facing presentation copy; never rewrite the original source artifact or falsify a source quotation. See `AGENTS.md` and `docs/NUMERAL_POLICY.md`. This rule is mandatory and must not be weakened or removed without explicit owner approval.


## Lesson presentation engineering rules

- Keep presentation payloads declarative, typed, bounded, and source-linked. Do not introduce executable HTML, JavaScript, CSS, or raw SVG content.
- Geometry step narration bindings must reference a geometry visual in the same scene, an in-range integer construction step, and a lesson block included in that visual's source evidence.
- Scene duplication must remap geometry cue visual IDs; visual removal must clean dependent cues. Preserve compatibility for older scenes that use progress-driven geometry reveal without explicit step cues.
- Add regression tests for validation, playback-time lookup, and authoring lifecycle changes. Never claim speech synthesis, automatic audio alignment, or accessibility parity unless those features are actually implemented.


## OCR and textbook diagram safety

- Never average away missing OCR confidence. Missing word confidence makes that OCR line unknown; use the weakest known line for diagram page confidence.
- Keep text-recognition confidence distinct from layout confidence. High OCR text confidence does not establish correct layout, figure association, or semantic correctness.
- All diagram polygons must pass the shared `isSimpleDiagramPolygon` validation. Reject zero-area, repeated-vertex, collapsed-edge and self-crossing geometry.
- Bound all untrusted OCR and vision inputs before invoking expensive providers. Preserve abstention and manual-review paths whenever evidence is incomplete.
- Require page evidence, selected lesson-block mapping and independent semantic approval for every diagram node and relation.


## PDF OCR and table extraction safeguards

- Use conservative minimum confidence aggregation. If any required OCR word/cell score is missing or invalid, the aggregate confidence is null; never average away missing or weak evidence.
- Provisional table candidates retain exact OCR word indexes and per-cell confidence. Candidate confidence is the weakest cell only when every cell has a known score; otherwise expose unknown-cell count and require source-image review.
- Never infer header semantics, merged/empty cells, wrapped-cell joins or cross-page table continuation from geometry alone.
- Keep public OCR page-structure analysis bounded to 20,000 words and provisional table detection to 4,000; reject oversized inputs explicitly.
- Flag short algebraic expressions as formula-review candidates even when they contain no equals sign. OCR confidence does not validate mathematical symbols or relationships.


## Provider-neutral OCR evidence contract

- Route provider page output through `normalizePdfOcrProviderPageEvidence` before downstream semantic use.
- Preserve independent nullable text, layout and combined confidence; never calculate a missing component from another score.
- Keep region identity, page, geometry, parse status, fallback reason and source-image reference attached to each region.
- Retain figure-caption, footnote, heading and containment edges only when explicitly present in provider data. Do not infer semantic relationships from proximity.
- Reject duplicate identifiers, invalid relationship endpoints, malformed confidence and unbounded payloads; expose rejection counts and review warnings.
- Do not claim a provider adapter is integrated until a real provider-specific mapping and its fixtures are implemented.

## Immutable OCR teacher review

- Preserve the first normalized OCR page as immutable source evidence. Never replace its recognized text, confidence components, geometry, page number, parse/fallback status or image reference with teacher edits.
- Store teacher decisions as append-only events with unique IDs, contiguous revisions, actor, timestamp, reason and accepted/rejected status. Rejected proposals are validated and logged but never applied.
- Build the corrected page by deterministic replay of accepted events. Revalidate the complete event history before appending.
- Bound edits to region text/type, same-page hierarchy and explicit relation add/remove operations. Reject cycles, duplicate IDs, missing endpoints and malformed audit metadata.
- Mark provider links as provider-explicit and teacher-created links as teacher-reviewed; do not blur the two evidence sources.
- Human-reviewed OCR is not automatically publishable curriculum content. Keep source-integrity, owner authorization and semantic review gates in place.

## Native Mathpix OCR mapping

- Map only documented v3/pdf lines.json fields: page/image identity, page dimensions, line ID/type/subtype/text, parent_id, pixel region, confidence components, parse_status and fallback_reason.
- Normalize pixel geometry only with valid positive page dimensions and in-bounds boxes. Preserve source page identity and image-fallback references from text_display.
- Keep parent_id as hierarchy only. Never infer caption/footnote relationships from a line type or spatial proximity.
- Keep missing or malformed confidence unknown, preserve warnings, and let the neutral evidence validator reject oversized or malformed regions.

## Mathpix source-field fidelity

- Use the documented native image_id page field, never the invented image-id alias.
- Keep page_confidence text/layout/combined scores independent and nullable, just like region confidence.
- Preserve image-fallback crop URLs represented by text_display, including Mathpix LaTeX includegraphics syntax; never manufacture a crop URL.
- Test against provider-native fixture shapes and field names.

## OCR region geometry corrections

- Allow teacher geometry corrections only as normalized x/y/width/height within the page bounds; reject zero/negative dimensions and out-of-page rectangles.
- Store geometry changes as review events and preserve the original provider bbox.
- Do not manufacture a bbox when the source crop cannot be verified. Keep it null.

## Curriculum OCR provenance linkage

- Every OCR citation in a curriculum lesson must pin `ocrReview.sessionId`, the exact final `revision`, and unique `regionIds` supporting the cited block.
- Require an accepted `confirm-review` event as the final event in the OCR review ledger. Edits alone and rejected proposals do not complete review.
- The curriculum pipeline must receive and validate the referenced sessions and block OCR citations if sessions are missing, stale, unconfirmed, page-mismatched or point to absent regions.
- Generated questions must retain the exact source block extraction method and OCR review provenance. Block questions that alter or drop the reviewed source reference.
- This is a provenance/human-review gate only; it does not prove semantic entailment or authorize publication.

- OCR citations must also retain the exact official page image `sourcePageRef`; the pipeline checks that this matches both the official page record and the reviewed OCR session, not merely the page number.

## Region-complete OCR review workflow

- A page may be confirmed only after every source OCR region has an accepted `review-region` event (`verified` or `excluded`). Page confirmation must fail while any region is pending.
- Rejected review-region events never count. Accepted edits to a region or its structural relationships invalidate the affected region's prior review marker.
- Excluded regions are explicitly reviewed but must never support curriculum lesson citations or generated questions. Keep this restriction in the curriculum OCR gate.
- Expose reviewed-region dispositions and pending IDs from the deterministic review projection for a future teacher-facing workbench.

- Build OCR teacher UI from `buildPdfOcrReviewWorkbenchModel`, not from ad hoc event-log parsing. Preserve the source image identity, original/corrected text pair, region bounds, confidence/fallback evidence, and region dispositions.
- Confidence ranking is only a review-priority hint; never treat confidence as correctness or auto-confirm a region.

- Do not confirm OCR pages when the neutral evidence contract reports rejected source regions or relationships. Surface these unresolved counts and require reprocessing or explicit resolution before completion.

- Validate OCR audit chronology: every event timestamp must be at or after session creation and must not move backwards relative to the previous revision. Revision sequence remains canonical.
- Use `buildPdfOcrReviewAuditTimeline` for the audit panel. Display rejected proposals as well as accepted changes with actor, timestamp, reason and affected regions.

- The `/admin/ocr-review` page is a local-only review workbench, not a durable or authenticated approval service. State this boundary clearly and keep exported JSON as the user's portable audit artifact.
- Never show OCR region overlays over a PDF until the reviewer confirms that the uploaded PDF is the exact source edition. Page number equality alone is not proof of source identity.
- Preserve original OCR text for provenance; apply ASCII-digit normalization to reviewer-authored text and metadata while leaving the original source snapshot untouched.

- Keep the ingestion-to-review handoff evidence honest: Tesseract line confidence is retained only when valid; layout and combined confidence remain unknown; absent or invalid line boxes stay null. Do not manufacture per-line confidence from a page-level score.

- Local ingestion must export OCR review payloads through `createTesseractPdfPageEvidence`. Keep each line's own confidence and normalized bounding box; do not derive line confidence from page confidence or infer layout confidence.

- Reading order is part of OCR evidence, not a presentation-only sort. Use `move-region` to change it and reopen every affected region for review. Keep source order distinct from the workbench's priority ordering.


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
