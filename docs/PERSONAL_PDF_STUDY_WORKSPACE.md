# Personal PDF Study Workspace

**Decision date:** 26 December 2026  
**Status:** Binding product requirement

## 1. Two independent content domains

### Official curriculum catalogue — platform-owner managed
- Only the platform owner and explicitly authorized editorial administrators can create, upload, classify, edit, approve, publish, archive or replace official curriculum records and textbook sources.
- Students can browse and study published curriculum content. They cannot add or alter official curricula, textbooks, units or lessons.
- Official content is organized by country/curriculum, academic year, grade, subject, book role/edition, unit and lesson. Student Book and Activity Book remain distinct linked sources.
- Official textbooks are source material for structured lessons and the future virtual teacher, not the student's personal annotation canvas.
- Student uploads must never enter the official catalogue automatically.

### Personal PDF workspace — student managed
- Students can upload personal PDF files into a private library.
- They can read, navigate, zoom, search where supported, write, draw, highlight, erase, add typed text and comments, create shapes and arrows, select/lasso and transform objects, manage pages, undo/redo, autosave, recover work and export annotated copies.
- Page operations include insertion, reordering, rotation, deletion, duplication and bookmarks.
- The uploaded original PDF remains immutable. The workspace supports both an annotation layer (handwriting, highlights, drawings, comments and placed objects) and a separate edited-document version for supported content edits such as correcting, inserting or removing text and images. Never overwrite the uploaded original; retain version history and allow export of the edited copy. Where a PDF's internal structure prevents safe direct editing (for example, scanned text or complex fonts/layout), explain the limitation and offer a visually aligned replacement/redaction workflow rather than silently corrupting the page.
- Personal documents, annotations and AI-derived materials remain private by default.
- Students can rename, organize, replace, export and delete their own files under clear recovery and retention rules.

## 2. AI study engine for personal PDFs

The AI can analyze the whole document, a selected page, a selected page region, a text selection or a student-selected range. The student can request:
- Explain this page in simple language, step by step.
- Explain a selected paragraph, diagram, table, equation or concept.
- Summarize one page, a range, a chapter or the whole document.
- Extract key ideas, definitions, terms, formulas, dates and relationships.
- Generate multiple-choice, true/false, short-answer, fill-in-the-blank and structured questions.
- Build flashcards, revision sheets, glossaries, concept maps and practice tests.
- Give hints, explain why an answer is wrong and generate a similar practice question.
- Compare sections or connect concepts across multiple PDFs owned by the same student, only when explicitly selected.

### Source-grounding contract
Every document-specific explanation, summary claim and generated answer must carry provenance to the source page and, when available, a text span or page region. The student can jump directly to the cited location.

If extraction is uncertain, the system must say so, show the affected page and request a clearer scan or confirmation. It must not invent missing text, formulas, labels, diagram details or page references. Clearly distinguish:
1. What the PDF explicitly says.
2. A simplified explanation derived from it.
3. Supplementary background knowledge not stated in the PDF.

Questions must be answerable from the selected source scope unless the student explicitly asks for outside knowledge. Generated quizzes retain source evidence and a short answer rationale; do not reveal answers before the student attempts the question.

## 3. Robust document-understanding pipeline

1. Validate file signature, size, page count, encryption state and resource limits; scan uploads before processing.
2. Store the original privately and immutably, with checksum, owner, access policy and version.
3. Render pages into safe, device-appropriate derivatives without modifying the original.
4. Extract embedded text and layout; detect scanned/image-only pages and route them through OCR.
5. Preserve page coordinates, reading order, text spans, tables, figures, captions and region references.
6. Detect language and script per page/region; support Arabic RTL, English LTR and mixed-language pages.
7. Use specialized extraction/verification for mathematics, chemistry notation, tables, charts and diagrams. Keep the page image available as visual evidence.
8. Assign confidence at page and region level; flag skew, blur, low resolution, missing pages, OCR disagreement and uncertain symbols.
9. Build a permission-scoped search index and document structure.
10. Generate requested study artifacts asynchronously, validate them against retrieved evidence, and store source references and model/prompt version.
11. Allow students to report incorrect extraction or answers; preserve original evidence and create reviewable corrections.

## 4. Annotation and editing reliability

- Use non-destructive overlays with stable document-version and page-coordinate references.
- Preserve original stroke points and pressure/timing where available; smoothing must not destroy source strokes.
- Autosave with visible state, debouncing, retry, conflict detection and recovery from interrupted sessions.
- Undo/redo must cover all object and page operations, not just pen strokes.
- Support stylus, touch and mouse; prevent accidental page movement while drawing and provide palm rejection where platform APIs permit.
- Use virtualization/lazy rendering for large PDFs without losing annotations when pages unload.
- Provide keyboard and screen-reader alternatives; never communicate tool state by color alone.
- Export a flattened annotated PDF and, where feasible, a portable editable project/sidecar. Explain which elements remain editable after export.

## 5. Failure modes and mitigations

| Failure mode | Required mitigation |
|---|---|
| Scanned PDF appears blank to text extraction | Per-page image detection, OCR fallback, visible OCR status and rescan guidance |
| Arabic or mixed RTL/LTR text is scrambled | Script-aware layout reconstruction and page-image verification |
| Math signs, exponents or chemical subscripts are misread | Preserve visual crop, confidence scoring, domain-aware parsing and explicit uncertainty |
| AI invents answers not supported by the file | Retrieval restricted to selected document scope, evidence validation and citations |
| Summary misses an exception or footnote | Coverage checks against headings, tables, captions and page regions |
| Generated questions have ambiguous or wrong answers | Answer-key validation, source rationale, ambiguity rejection and student feedback |
| Annotations disappear after refresh or network loss | Durable local draft, sync queue, visible save state, retry and recovery |
| Undo reverses only part of an action | Transactional command history with atomic undo/redo |
| Large files freeze mobile devices | Page virtualization, thumbnails, background processing and resource limits |
| Student file leaks into public curriculum | Separate ownership/storage boundaries, authorization checks and negative access tests |
| File is malicious, malformed or oversized | Signature validation, malware scanning, sandboxed parsing and quotas |
| AI output becomes stale after PDF replacement | Immutable document versions; derived artifacts bind to exact version and become stale when replaced |

## 6. Privacy, ownership and lifecycle

- Personal PDFs, annotations, chat history and AI-generated study artifacts are private to the owner by default.
- Authorization is enforced server-side for every upload, page, annotation, export, search result and AI job—not only hidden in the UI.
- Use short-lived signed URLs, encryption in transit and at rest, least-privilege workers, audit events for sensitive access, and clear retention/deletion controls.
- Never use private student files to train models by default. Any future optional data use requires separate informed consent and policy review.
- Deletion must define what happens to annotations, extracted text, embeddings, generated questions and backups; provide clear confirmation and retention disclosure.
- Do not log raw PDF content or student prompts by default.

## 7. Architecture boundaries

Recommended modules:
- official-curriculum: owner/editor-only writes; published read access for students.
- personal-documents: student-owned PDF metadata, versions and private storage.
- document-processing: isolated extraction, OCR, rendering and quality-assessment workers.
- document-understanding: page structure, region provenance and permission-scoped retrieval.
- study-generation: summaries, explanations, questions, flashcards and answer validation.
- pdf-annotations: versioned overlay objects, page operations and history.
- document-access: centralized ownership and role checks.

Conceptual endpoints (not implemented by this document):
- POST /v1/me/documents
- GET /v1/me/documents
- GET /v1/me/documents/{documentId}/pages/{pageNumber}
- POST /v1/me/documents/{documentId}/processing-jobs
- POST /v1/me/documents/{documentId}/study-jobs
- GET /v1/me/study-jobs/{jobId}
- PUT /v1/me/documents/{documentId}/pages/{pageId}/annotations
- POST /v1/me/documents/{documentId}/exports
- POST /v1/admin/curricula (admin authorization only)

These are design contracts, not claims that endpoints or services currently exist.

## 8. Delivery sequence and acceptance gates

1. Identity, role enforcement and private document storage.
2. Reliable PDF upload, validation, rendering and page navigation.
3. Non-destructive annotation overlays, autosave, undo/redo and export.
4. Text extraction, OCR, Arabic/English layout handling and confidence review.
5. Grounded page-level explanations and summaries with clickable citations.
6. Quiz generation with answer validation, source rationale and attempt feedback.
7. Flashcards, revision plans, multi-document study and advanced subject-specific parsing.

A phase is complete only when tested on native-text and scanned PDFs, Arabic RTL and mixed-language pages, tables, diagrams and formulas, large documents, interrupted connections, mobile touch/stylus, privacy boundaries and document-version changes. Measure extraction accuracy, citation correctness, unsupported-claim rate, save/recovery success, annotation latency, processing time and cost per page. Do not present mock or local-only behavior as production functionality.

## 9. Competitive product lessons

- NotebookLM demonstrates source-grounded study guides, quizzes and explanations; Rander should add explicit page/region navigation, private document ownership and robust editing.
- Adobe Acrobat AI demonstrates citations back to exact document locations; Rander should make verification a mandatory part of document-specific AI answers.
- Goodnotes demonstrates fluid annotation and asking AI about selected canvas content; Rander should combine this with durable versioned overlays, Arabic-first document understanding and stronger recovery.
- Do not optimize for one impressive AI response. Optimize for repeatable correctness, visible uncertainty, source coverage, low-friction editing and recovery from failure.


## 9. Current implementation status — 26 December 2026

Implemented in the web reader:
- Student-owned PDF import into browser-local IndexedDB (up to the current 100 MB product limit), local page rendering and navigation.
- Non-destructive handwriting/highlight overlays, typed notes, image placement, geometric shapes, selection/transformation, undo/redo and bounded page revision snapshots.
- Portable editable backup export and restore for the PDF bytes and associated page work.
- Embedded-text search across the document.
- A page-level text inspection preview that preserves source offsets, reports page number and extraction volume, flags empty/scanned or low-quality text, and presents extractive key-point candidates with self-review prompts.

Not yet implemented or not yet verified as production services:
- On-demand single-page OCR, resumable user-triggered whole-book OCR indexing, persistent local OCR page records, manual correction, word-level hOCR geometry and baseline Arabic/English line ordering are implemented. Automatic background scheduling, clickable word overlays, full region/column segmentation and cloud synchronization remain unimplemented.
- AI explanations, summaries, question generation, answer-key validation, flashcards or cross-document retrieval.
- Server-side private storage, multi-device synchronization, account-level ownership enforcement and cloud recovery.
- Direct editing of the PDF's original text/image objects, page insertion/reordering/rotation/deletion, and flattened annotated-PDF export.

The current page inspection preview is intentionally not called an AI explanation or a generated quiz. It is a local extraction aid with source offsets. A scanned or image-only page is flagged rather than silently treated as understood. Production AI must be introduced only after OCR, evidence retrieval, citation verification, subject-aware validation and private document authorization are connected.

## 10. Research-derived acceptance tests

Before calling the PDF study workflow production-ready, test at minimum:
- Native Arabic PDF, English PDF, mixed RTL/LTR pages, Arabic-Indic and Western numerals, and pages containing diacritics.
- Image-only scans at multiple resolutions, rotated/skewed pages, low contrast, two-column reading order, tables, footnotes, equations, chemical notation and diagrams; measure character error rate separately for Arabic, English and mixed-script pages.
- Page navigation while an analysis job is running; switching documents must cancel stale results and never show another file's text.
- Reload, tab crash, quota exhaustion, interrupted save, backup restore and duplicate-import conflict.
- AI answers with correct citations, deliberately misleading citations, unsupported claims, conflicting passages and insufficient evidence.
- Quiz distractors that are plausible but wrong, ambiguous questions, invalid answer keys and subject-specific calculation errors.
- Permission tests proving a student cannot read, overwrite, publish or enumerate another student's PDF, and cannot insert a personal file into the official curriculum catalogue.

## 11. OCR implementation update — 26 December 2026

The reader now offers on-demand Arabic + English OCR for the currently open page:
- PDF.js rasterizes the selected page into an in-memory canvas at a bounded scale; Tesseract.js recognizes that image in the browser.
- OCR is opt-in per page, not downloaded or initialized on every reader visit.
- The OCR result is passed through the existing page text inspection and extractive preview.
- Tesseract's 0–100 confidence is normalized to the platform's 0–1 scale. Missing, invalid, low and medium confidence are explicitly distinguished.
- Page changes invalidate the active OCR request and terminate its worker so an old page result cannot overwrite the current page's state.
- The original PDF bytes and its annotation layer are not modified by OCR.

Important limitations:
- This first OCR slice was initially page-triggered; later updates added user-triggered whole-book indexing and a separate searchable local sidecar. It still does not write an OCR text layer into the PDF itself.
- Tesseract.js processes images, not PDF files directly; PDF.js must render a page image first.
- OCR output is plain extracted text with page-level provenance at this stage; stable word/region bounding boxes and visual correction UI are not yet implemented.
- Arabic/English recognition quality varies with scan quality, fonts, skew, tables, mathematics and reading order. A high engine confidence is only a screening signal, never proof of correctness.
- The first OCR use may download the OCR engine and Arabic/English language data. The page image is processed in the browser; the PDF itself is not uploaded to an OCR service by this feature. Hosting and pinning worker/language assets locally is a later deployment-hardening task.

### Research notes informing this implementation

- Tesseract.js documentation explicitly says it wraps an OCR engine for images and does not parse PDF files; its guidance recommends reusing a worker for multiple images and lazy-loading OCR when only a subset of users need it. We therefore render a PDF page to a bounded image and only load OCR after an explicit action.
- Tesseract.js documentation notes language data can be a significant download and should remain cached; OCR is not initialized on normal page load.
- Adobe community support responses in 2025 stated Acrobat's built-in OCR did not officially support Arabic at that time, and users were still asking about Arabic OCR in 2026. This highlights the importance of Arabic-first testing rather than assuming global PDF OCR tools cover Arabic adequately.
- Goodnotes user reports in December 2026 describe disappearing/glitching strokes, sync/export failures and battery drain. This reinforces the rule that OCR runs as a separate operation and must never alter or replace the learner's original document or handwriting.

References:
1. Tesseract.js scope and worker lifecycle: https://github.com/naptha/tesseract.js/blob/master/README.md
2. Tesseract.js performance and lazy-loading guidance: https://github.com/naptha/tesseract.js/blob/master/docs/performance.md
3. Tesseract.js worker reuse guidance: https://github.com/naptha/tesseract.js/blob/master/docs/workers_vs_schedulers.md
4. Adobe community Arabic OCR support discussion: https://community.adobe.com/questions-9/ocr-for-arabic-text-1301988
5. Goodnotes user report about disappearing strokes, sync/export and battery issues (anecdotal): https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/

### Next OCR acceptance gates

- Verify Arabic and English separately and mixed on actual Iraqi schoolbook scans, including Arabic-Indic digits, tashkeel, punctuation, equations and RTL/LTR mixed lines.
- Store the recognized text with OCR engine/version, language set, confidence, document version and page number.
- Add word/line bounding boxes and a visual review/correction layer before exposing text as a source for AI answers.
- Compare OCR against manually transcribed samples and report character error rate by script and content type; do not use one global confidence score as the only quality measure.
- Test low-memory devices, first-use download cost, worker termination, page switching, repeated OCR and interrupted sessions.


## 12. OCR quality implementation tests

The new OCR quality helper has unit coverage for:
- Converting Tesseract's 0–100 confidence into the platform's 0–1 representation.
- Rejecting out-of-range, non-finite and missing confidence values.
- Marking high-confidence text as provisional, medium confidence as requiring review, and empty/unknown/low-confidence output as unreliable.
- Requiring manual review for suspiciously short OCR output even when the engine reports high confidence.

These tests are committed but have not yet been executed in a local environment. Do not treat the presence of tests as evidence that they pass.


## 13. OCR review and correction workflow

The page-level Arabic + English OCR workflow exposes recognized text for manual review before it is used to create study prompts. The student can correct recognition mistakes, rebuild the page study-point preview, copy text and save corrections in the persistent local OCR sidecar. The raw recognized text remains available as originalText; neither corrections nor geometry overwrite the PDF.

OCR text normalization preserves line boundaries and Unicode direction marks, removes non-printing control characters, and applies NFC normalization. It must not flatten mixed Arabic/English lines or claim that Unicode normalization repairs reading order. Confidence remains a review signal, not a correctness guarantee.

Acceptance gates still outstanding: persistent per-page OCR records bound to an immutable PDF revision; word/line bounding boxes and region navigation; explicit RTL/LTR reading-order reconstruction; correction history and durable save; whole-document background OCR and indexed search; specialist handling for tables, equations and diagrams.


## 14. Persistent OCR index and portable recovery

The personal PDF workspace now stores OCR text and its confidence/review metadata in a dedicated IndexedDB object store, separate from the original PDF bytes and page annotations. Records are keyed by document and page, validated before read/write, checked against source file size and page count, and removed with the document. The learner's corrected text replaces that page's OCR record without modifying the original PDF.

The editable backup format is version 2 and carries OCR page records under the same SHA-256 integrity envelope as the PDF and annotation data. The importer continues to accept version 1 archives (which have no OCR records) and imports version 2 OCR data atomically with the document and page annotations. A page-count/size match is a practical local revision guard, not a cryptographic fingerprint of PDF bytes; if file replacement under an identical ID and identical metadata becomes possible, a content fingerprint should be added.

The reader can search the OCR records already created for a book and jump to matching pages. This is a partial index: pages not yet OCR-processed are not included, and search results are page-level snippets rather than exact word highlights. Word-coordinate extraction, RTL-aware reading order and background processing remain separate acceptance gates.


## 15. OCR index backup compatibility

The personal PDF IndexedDB database is upgraded to schema version 4 with a dedicated `ocr-pages` store and a `documentId` index. Each OCR record includes the source document size/page count guard, page number, text, confidence band, warnings and update time. A corrected page overwrites only its OCR sidecar record. Deleting the source document removes its OCR records in the same IndexedDB transaction.

Portable editable backups now use version 2 and include OCR records inside the SHA-256 integrity payload. Import remains backward-compatible with version 1 backups; old archives simply restore without an OCR index. The index is local-only, covers pages OCR-processed by the learner, and is not a cloud sync feature.


## 16. Resumable whole-book OCR indexing

The reader now offers a sequential whole-book OCR operation that skips pages already present in the local OCR index. It creates one Tesseract.js worker for the run and reuses it across page images, renders each page at a bounded scale, saves each completed page before moving on, and releases the temporary canvas dimensions after recognition. A progress indicator reports saved/indexed pages, and the learner can stop the operation; pages already committed remain available and a later run resumes by skipping them.

This is an explicit user-triggered operation, not background processing. It may take substantial time and device resources for long books. The current source guard compares document ID, file size and page count; it is not a cryptographic content fingerprint. The OCR index is local to this browser/device and includes only completed pages. A cancelled or failed page is not marked complete unless its record was committed.


OCR page records retain both the first recognized text (`originalText`) and the learner-corrected searchable text (`text`). Restoring the raw recognition result therefore remains possible after a correction has been saved and the page is reopened. The UI distinguishes the last saved text from unsaved edits.


## 17. OCR word geometry and baseline RTL reading order

The OCR pipeline now requests hOCR from Tesseract.js and persists normalized word boxes (x, y, width, height), optional word confidence and a per-word direction marker. Geometry is kept in the OCR sidecar, validated before storage/import and covered by the existing version-2 backup checksum. The parser strips markup, limits the hOCR payload to 8 MB and the page to 20,000 words, rejects malformed boxes and clips coordinates to page bounds.

A baseline reading order groups tokens by vertical position and sorts majority-Arabic lines right-to-left and other lines left-to-right. This does not solve multi-column layouts, tables, complex mixed-direction lines or mathematical notation. Clickable word overlays and region-level correction remain future work. The implementation and known limits are documented in `docs/OCR_WORD_GEOMETRY_AND_READING_ORDER.md`.


## 18. Selectable OCR word overlay

When a page has stored word geometry, the learner can enable a page overlay, select a detected word, inspect its direction and confidence, and copy it. Individual tokens matching the current search query are highlighted. The overlay is opt-in, capped at 5,000 rendered controls per page, and is hidden while pen, annotation or geometry placement tools are active so it does not steal drawing gestures. This is a word-level selection layer, not yet a character-level text editor or a complete paragraph/column reconstruction engine.


## 19. Exact OCR phrase highlighting and page-safe overlays

OCR search highlighting now matches complete normalized words in contiguous reading order instead of highlighting any token that merely contains a query substring. Multi-word queries highlight every word participating in the phrase. Search normalization applies Unicode NFKC, case folding, Arabic tatweel/diacritic removal and edge-punctuation trimming; it does not rewrite the learner's stored OCR text. Unit cases cover English phrases, false partial matches, Arabic diacritics/punctuation, empty queries and word-order mismatches.

The word-geometry layer is now associated with an explicit document/page key. Rendering and word selection are permitted only when that key matches the currently displayed page, preventing a previous page's OCR rectangles from briefly appearing over a newly selected page while asynchronous storage reads are pending. OCR overlay remains opt-in and yields pointer interaction to handwriting, annotation and geometry tools.

Known limits: phrase matching follows the parser's current reading-order sequence and may still be imperfect on multi-column pages, tables or complex bidirectional lines. Search results remain based on OCR tokens, not character-level text ranges. The new unit tests are committed but have not been executed in this environment.


## 20. Conservative OCR structure navigation

The personal reader now derives a lightweight page structure from saved OCR word geometry:
- groups nearby word boxes into visual text lines using bounded vertical-center tolerance;
- orders words within each line according to the line's majority direction;
- groups adjacent lines into provisional paragraphs and short-line regions;
- marks a likely heading only as a heuristic, and flags regions for review when word confidence is missing or below the review threshold;
- exposes a compact region navigator so a learner can inspect a text segment and select its first OCR word on the page.

This is deliberately a conservative navigation layer, not a semantic document parser. It does not claim to reconstruct columns, tables, merged cells, footnotes, equations, or complex bidirectional inline runs. The OCR text and source PDF are not rewritten, and the region geometry is derived at read time rather than persisted as a competing source of truth. A region marked as a heading is only a candidate. Learners must verify the page image before using extracted structure as authoritative study content.
