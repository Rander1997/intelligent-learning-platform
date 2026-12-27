# OCR product research and reliability decisions

Updated: 2026-12-26

## Product patterns reviewed

### Adobe Acrobat
Adobe's current OCR workflow lets users choose a page range and language, create a searchable text layer, and review/correct recognition results. Its documentation recommends retaining a backup of the original scan and visually reviewing OCR output. Rander adopts the safety principles (keep the original untouched, preserve raw OCR, allow correction, expose confidence) while keeping the learner's PDF private and the OCR index local to the browser.
- https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html

### Goodnotes
Goodnotes' own support documentation explains that imported image-only PDFs are not searchable until OCR is available, defective OCR layers can produce garbled search results, and export may strip OCR layers in some PDF encodings. It also recommends waiting for indexing to finish when search is incomplete. These are product-documented limitations, not proof that every user experiences them. Rander's separate OCR sidecar avoids mutating or depending on the original PDF's embedded text layer; page-level records are committed incrementally and survive reopening on the same browser profile.
- https://support.goodnotes.com/hc/en-us/articles/7353695209743-I-can-t-search-my-notes

### Tesseract.js and Scribe.js
Tesseract.js v6 disables non-text outputs by default; hOCR must be requested explicitly. It processes images rather than PDFs, so the reader uses PDF.js to render pages first. Its maintainers recommend reusing a worker for multi-image recognition. Scribe.js describes broader PDF and OCR capabilities, with additional download/runtime costs and an AGPL-3.0 license. The current Rander implementation keeps the lighter Tesseract.js path and PDF.js rendering; Scribe.js may be evaluated separately if product needs justify its runtime and licensing implications.
- https://github.com/naptha/tesseract.js
- https://github.com/scribeocr/scribe.js/blob/master/docs/scribe_vs_tesseract.md

## Failure modes and product safeguards

| Known failure mode | Product safeguard |
| --- | --- |
| Image-only PDFs are not searchable through embedded text extraction | Explicit, resumable OCR indexing; clearly distinguish native text from OCR |
| Defective OCR can return incorrect or garbled words | Preserve original recognition text, allow corrections, show confidence as a signal rather than truth |
| Export can strip or alter embedded OCR layers | Keep OCR geometry and corrected text in a separate backup-covered sidecar |
| Search can appear incomplete while indexing is still running | Incremental per-page commits, progress and cancellation |
| Multi-column reading order can be reconstructed incorrectly | Treat current RTL/LTR order as a baseline; keep page geometry and disclose limitations |
| Word-level boxes can be too numerous for a smooth UI | Render at most 5,000 interactive word controls per page and keep overlay opt-in |
| OCR overlays can interfere with handwriting | Disable overlay hit targets while drawing, annotating or placing geometry |
| Handwriting recognition is not equivalent to printed-text OCR | Do not claim handwriting recognition; handwriting ink remains a separate layer |

## Implementation status

Implemented:
- page-level and resumable whole-book Arabic/English OCR;
- persistent per-page OCR text and word geometry;
- raw text retention and manual text correction;
- RTL/LTR baseline ordering;
- selectable word boxes with copy, direction and confidence;
- query-token highlighting in the overlay;
- local backup support and validation of word coordinates.

Not yet implemented:
- character-level boxes and in-place character correction;
- robust column/table/footnote segmentation;
- full phrase highlighting across multiple adjacent words and search-result auto-scroll to the exact word;
- OCR language selection and scan preprocessing profiles;
- handwritten text recognition.

## Evidence quality

Vendor documentation is used for documented product behavior and limitations. User complaints should be treated as anecdotal unless supported by representative measurements. No claim is made that the listed limitations occur for every user or that Rander has benchmarked OCR accuracy against these products.


## Community-reported pain points considered

The following public discussions are examples of individual reports, not representative measurements:
- Goodnotes users describe missing search results for some text-based PDFs and indexing settings that are difficult to discover: https://www.reddit.com/r/GoodNotes/comments/rep0ls
- Users report search snippets that do not align with the visible word location, often in documents with problematic OCR layers: https://www.reddit.com/r/GoodNotes/comments/1676nax
- Users describe imported annotations becoming flattened or non-editable across PDF applications: https://www.reddit.com/r/GoodNotes/comments/1e33fyk
- A recent PDF workflow discussion highlights the practical difficulty of combining OCR, cross-device annotation sync and large-file storage; participants recommend testing smaller files and maintaining a single canonical file: https://www.reddit.com/r/pdf/comments/1yjtqa3

Product implications: make OCR status visible, preserve word geometry independently from the source PDF, keep annotation data separate, and avoid implying that device-local data is automatically synchronized. Rander's current personal PDF workspace remains local to the browser profile; cross-device synchronization is a separate future architecture decision.


## 4. Product response: safer OCR overlays and phrase matching

A 2026 Goodnotes feedback report describes oversized automatic text-recognition regions blocking manual text-box and hyperlink interactions. This is a single user report, not a prevalence estimate: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/suggestions/51696460-bug-report-faulty-pdf-text-data-recognition-block

A 2026 Adobe community thread similarly records user frustration with inaccurate or abstract text boundaries in PDF editing: https://community.adobe.com/questions-9/bounding-boxes-1272720

Rander response implemented in the personal reader:
- OCR geometry is a separate, opt-in overlay; it is not injected into or used to rewrite the source PDF.
- Empty overlay space does not capture pointer events, and the overlay is hidden while pen, annotation or geometry tools are active.
- Overlay geometry is keyed to the active document and page, so asynchronous page changes cannot display stale word boxes on the new page.
- Search highlights exact normalized contiguous words and all words in a matched phrase, rather than substring matches that can highlight unrelated tokens.

This reduces interaction conflicts and obvious false-positive highlights, but it does not guarantee perfect OCR geometry or reading order. Multi-column, table, formula and complex mixed-direction pages still require specialized segmentation and validation against the page image.


## 5. Layout reconstruction research and product response

Additional research reinforces that OCR text extraction is not equivalent to document understanding:
- The University of Delaware's PDF workflow guidance states that OCR output needs review and that headings, lists, tables and reading order remain separate accessibility tasks: https://www.udel.edu/home/accessibility/how-to-guides/documents-pdfs/pdf-accessibility-workflow/
- The West Virginia Department of Education notes that tables and multi-column layouts often need substantial manual correction after OCR, and that OCR alone does not make a PDF accessible: https://wvde.us/about-us/communications/digital-publishing/document-accessibility/special-accessibility-cases
- The DAISY Consortium's PDF conversion framework evaluates text fidelity, reading order, headings/lists, tables and math as distinct quality dimensions: https://daisy.org/activities/projects/ai-special-interest-group/pdf-conversions-put-to-the-test/
- A 2023 survey of PDF remediators records recurring complaints about inconsistent reading-order controls, manual table tagging and difficult interfaces. These are reported practitioner experiences, not a universal ranking of products: https://www.karlencommunications.com/adobe/PDF-RemediatorsSurvey2023.pdf

Product decision:
- Rander now derives visual lines and provisional paragraph/short-line regions from OCR geometry, with a review signal for low or missing word confidence.
- Region labels remain explicitly provisional. Geometry-based grouping must not be represented as verified semantic structure.
- Table reconstruction, column segmentation, merged-cell relationships, equations and footnotes remain unimplemented until they can be evaluated against labelled page samples. Guessing these structures would risk assigning a number or answer to the wrong question.
- The structure navigator is an aid for locating and reviewing text, not a source of truth for AI-generated explanations.

Quality gate before expanding structural claims:
1. Build a manually labelled Arabic/English corpus with single-column, two-column, mixed RTL/LTR, tables, footnotes, diagrams and low-quality scans.
2. Measure line grouping precision/recall, reading-order accuracy and region boundary overlap separately.
3. Report failure rates by layout and script; do not collapse them into a single OCR confidence value.
4. Require visual confirmation for low-confidence or structurally ambiguous regions before they feed authoritative learning answers.


## 6. Multi-column and Arabic reading-order safeguards

Recent comparative review:
- Google Document AI's layout parser preserves hierarchy and table context for retrieval, but its documentation explicitly notes that tables spanning multiple PDF pages may be split. Its language documentation lists Arabic support, while some form/key-value extraction features can have lower quality for certain languages than Latin-script documents. These are documented product constraints, not a general claim that Arabic OCR is poor: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk and https://docs.cloud.google.com/document-ai/docs/form-parser
- Microsoft Azure Document Intelligence exposes separate page, paragraph, line, word, table, figure, selection-mark and section structures. Table cells can include row/column spans, bounding regions and references to recognized words: https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/concept-layout
- A public MarkItDown issue reports reversed Arabic reading order and incorrect associations between RTL table headers and values. This is an individual reproducible issue report, not a broad benchmark: https://github.com/microsoft/markitdown/issues/2336

Rander change:
- Same-baseline OCR words are split into separate visual line fragments when a wide horizontal gutter indicates a likely column boundary.
- Repeated gutters observed across at least two baselines now define provisional column lanes. Lines are emitted column-major, with the logical first column selected leftmost for majority-LTR pages and rightmost for majority-RTL pages.
- Region grouping breaks at column transitions and can combine adjacent lines within the same detected column.
- This is a conservative geometry heuristic, not a full document-layout model. It does not reconstruct tables, associate RTL table headers with values, or reliably handle spanning headings, sidebars and irregular layouts.
- Regression tests now cover separate-column safeguards plus two-column English and Arabic reading order.

Known limitation:
- The column heuristic depends on repeated, sufficiently wide gutters and can misclassify sparse pages, uneven columns, sidebars or large indents. Mixed Arabic/Latin runs inside one sentence and RTL table cell relationships still require more sophisticated bidi and table-structure handling. The page image remains the verification source.

Next quality gate:
- Add labelled Iraqi textbook pages with Arabic paragraphs, English examples embedded in Arabic explanations, side-by-side exercises, tables with RTL headers, and rotated/scanned pages.
- Score column assignment, logical reading order, and header-to-cell association separately. Do not use a single overall OCR confidence score to hide layout failures.


## 21. Repeated-gutter column ordering safeguard

Research reviewed for this iteration:
- Google's Gemini layout parser preserves document hierarchy and can identify paragraphs, tables, figures, lists and headings; its documentation explicitly notes that PDF tables spanning pages may be split. This demonstrates why OCR token order alone is not document structure: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk
- Public issue reports in MarkItDown and PDF parsing libraries describe Arabic RTL text being emitted in visual rather than logical order, including table header/value reassociation risks. These are concrete bug reports, not representative benchmarks: https://github.com/microsoft/markitdown/issues/2336 and https://github.com/jsvine/pdfplumber/issues/794
- A Tesseract issue reports inconsistent Arabic word ordering, particularly around numerals, reinforcing that engine confidence alone cannot validate sequence: https://github.com/tesseract-ocr/tesseract/issues/4544

Implemented safeguard:
- The structure analyzer now records unusually wide horizontal gaps between same-baseline text segments.
- A gutter is treated as a column boundary only when it recurs across at least two distinct baselines; one-off gaps are not sufficient evidence.
- Lines are assigned a logical column index and emitted column-major: left-to-right for majority-LTR pages and right-to-left for majority-RTL pages.
- Region grouping now breaks at column transitions, allowing adjacent lines within a column to remain together instead of interleaving both columns row by row.
- Regression cases cover two-column English and Arabic examples and assert the expected first column and column-major order.

Limitations and safeguards:
- This is a deterministic geometric heuristic, not a general layout model. Irregular columns, sidebars, spanning headings, tables, marginal notes, mixed-direction columns and pages with sparse text can still defeat it.
- A two-baseline recurrence is a conservative minimum, not a calibrated confidence threshold. The output remains provisional and should be checked against the rendered page.
- No table cells, row/column headers, merged cells, footnotes, equations or semantic relationships are inferred by this change.
- The tests are committed as regression coverage but have not been executed in a local checkout in this environment. Do not treat them as passing until run.


## 22. Conservative table-candidate detection

Comparative research:
- Google Gemini layout parsing describes table extraction with merged headers and complex layouts, while explicitly documenting that PDF tables spanning pages can be split. The vendor's examples also emphasize that misaligned cells can cause incorrect values to be attributed to the wrong columns: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk
- Azure Document Intelligence represents tables as indexed cells with row/column spans, bounding polygons and header flags, including rotated tables: https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout
- PaddleOCR PP-StructureV3 offers separate layout and table-structure modules and recommends analyzing the failing module and fine-tuning on domain-specific data when default weights are insufficient: https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/PP-StructureV3.html
- Community issue reports include whitespace-separated financial tables whose columns merge, and multi-page PDFs where text columns disappear under certain orientation settings. These are individual reports, not representative accuracy measurements: https://github.com/PaddlePaddle/PaddleOCR/discussions/17301 and https://github.com/PaddlePaddle/PaddleOCR/issues/18397

Rander implementation:
- Added a geometry-only table-candidate detector. It groups words into visual rows, groups same-row words into cell-like fragments, and looks for recurring horizontal cell centers across multiple rows.
- Candidate columns are ordered according to the dominant script direction; Arabic-majority pages place the rightmost column first.
- Candidate cells preserve normalized bounding geometry, source OCR confidence when available, and row/column indexes.
- Every candidate is explicitly marked provisional and requires visual review. The detector does not label header rows, infer merged cells, fill missing cells, join multi-page tables, or claim semantic relationships.
- Regression tests cover a simple two-column table, rejection of a single-column paragraph, and Arabic right-to-left column order.

Important limits:
- This first detector is a high-precision-oriented heuristic, not a production-grade table parser. Borderless tables, uneven column widths, wrapped multi-line cells, blank cells, nested tables and irregular row baselines need a labelled textbook corpus and further validation.
- Table candidates must not feed automatic answer generation as trusted facts until reviewed or corroborated against the page image.
- A candidate is not proof that the region is a table. The UI integration and confidence calibration are deliberately deferred until the detector is measured on real Iraqi textbook pages.


## 23. In-reader provisional table review

Comparative product evidence:
- Goodnotes documents that image-only PDFs without an OCR layer are not searchable in its workflow, and that defective or stripped OCR layers can prevent reliable search. Its support guidance recommends checking the original PDF and the copied text rather than assuming the OCR layer is correct: https://goodnoteseducation.zendesk.com/hc/en-us/articles/13939203101967-I-can-t-search-my-notes
- Goodnotes' 2026 product comparison describes its annotation-first model and distinguishes existing-PDF-text search from Acrobat's scanned-document OCR workflow: https://www.goodnotes.com/blog/goodnotes-vs-adobe-acrobat
- User feedback on the Goodnotes suggestion forum asks for integrated OCR and PDF conversion to avoid exporting to a separate tool and re-importing. This is a community request, not a representative survey: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/category/523196-new-features/filters/new?page=7
- G2 reviews of Acrobat include complaints about paid feature gates, slow handling of large files and navigation complexity. These are individual hosted reviews and should not be interpreted as prevalence estimates: https://www.g2.com/products/adobe-acrobat/reviews

Rander implementation:
- The existing geometry-only table-candidate detector is now connected to the personal PDF reader and runs only against the current page's OCR word layout.
- A separate review panel displays candidate row/column geometry as a provisional grid, with neutral column labels rather than invented header names.
- Missing detected cells remain visibly empty; the UI does not fill values or infer merged cells.
- The panel states that candidates are not verified tables and instructs the learner to compare the preview with the original page image before using any values.
- The preview is derived at render time from the active page's OCR layout. It does not modify the source PDF, the saved OCR text, official curriculum, or the student's other documents.

Safeguards and remaining gaps:
- The panel is a review aid, not a confirmation workflow. There is no persistent accept/reject decision, no cell correction editor, and no verified table representation yet.
- The current detector can still miss irregular or wrapped cells and can propose false positives on aligned multi-column text. Header roles, merged cells, cross-page continuation and semantic question/answer links remain unsupported.
- No candidate is sent to an AI answer generator as authoritative content. A later integration must preserve page provenance and require explicit review or independent corroboration.
- Responsive horizontal scrolling and keyboard focus are provided for wide tables; the preview remains text-first and does not overlay or intercept the PDF annotation canvas.


## 24. Conservative OCR table assignment and traceability

Additional product evidence reviewed:
- Microsoft Azure AI Document Intelligence exposes table row/column indexes, cell polygons, row/column spans, header flags and references to recognized text; it also explicitly notes the need to post-process tables spanning pages. This informs the data-contract direction, not a claim that our local heuristic matches its model: https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/concept-layout
- Google's Gemini layout parser describes preserving relationships among tables, figures, lists, headers and paragraphs instead of flattening document text. This supports keeping structure and context as separate evidence-bearing objects: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk
- Goodnotes' own support guidance explains that image-based PDFs without a searchable OCR layer require external processing, and defective or stripped OCR layers can make visible text unsearchable: https://support.goodnotes.com/hc/en-us/articles/7353695209743-I-can-t-search-my-notes
- Community requests and Reddit discussions describe the friction of exporting scanned PDFs or screenshots to external OCR tools and importing them again. These are individual user reports, not representative prevalence data: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/suggestions/50848508-pdf-conversion-ocr-and-batch-utility-converter and https://www.reddit.com/r/GoodNotes/comments/1sqr9eb/can_we_please_get_ocr_support_for_images/

Code hardening:
- Column clusters now accept at most one cell from a visual row. This prevents two separate fragments in the same row from being merged into one logical column merely because their centers are close.
- Each cell is assigned to one unique recurring column. An unmatched or ambiguous fragment rejects the candidate instead of being silently forced into a nearby column.
- Every emitted cell now retains the original OCR word indexes that contributed to it, preserving a path back to the recognized word boxes and their page coordinates.
- Candidates surface warnings when recognized cell confidence is low, when text direction is mixed, or when some visual rows were excluded.
- Added regression cases for source-word traceability, unmatched one-off fragments, low-confidence cells and mixed Arabic/English direction.

Known limitations:
- This remains a geometry heuristic. It does not detect ruled lines, infer semantic headers, reconstruct merged/blank cells, join wrapped cells, or link tables across pages.
- OCR confidence is a signal for review, not a calibrated probability that the cell text is correct.
- A bilingual table can legitimately contain mixed direction; the warning is deliberately conservative and does not reorder text within a cell beyond the OCR word layout.
- No local test, typecheck, lint, or production build was run in this change session. The regression tests were added but remain unexecuted.

## Mathematical notation needs a separate OCR review gate — December 27, 2026

General page-level OCR confidence is not a reliable proxy for mathematical symbol accuracy. A page can score highly while a superscript, minus sign, decimal point, fraction bar, radical, or variable has been misread. The PDF OCR quality assessment now flags likely mathematical notation independently of the overall confidence band.

- Candidate detection is intentionally heuristic and only signals that the text may contain mathematical notation; it does not claim to recognize or parse an equation.
- Every flagged candidate requires visual comparison with the original page before it can be trusted. High prose confidence never auto-approves an equation.
- The assessment reports separate reasons so review interfaces can distinguish general OCR quality from symbol-level mathematical risk.
- This is a review gate only. It does not yet provide a dedicated equation OCR model, semantic MathML reconstruction, or symbol bounding boxes.

Regression cases cover English and Arabic mathematical notation, high overall page confidence with equation review still required, and ordinary prose that should not be flagged.

## 24. Region-complete teacher review workbench and audit impact

Comparative evidence reviewed:
- Mathpix documents independent text/layout/combined confidence and warns that confidence estimates can miss omitted content, repeated text and incorrect reading order. Confidence is therefore a triage signal, not a probability of error-free extraction: https://docs.mathpix.com/reference/post-v3-pdf and https://docs.mathpix.com/reference/post-v3-text
- Articulate's Storyline accessibility guidance recommends predictable layouts, clear feedback, keyboard navigation, visible focus, descriptive labels, and not relying on color alone: https://www.articulatesupport.com/article/Storyline-360-How-to-Design-an-Accessible-Course
- Adobe's OCR workflow guidance emphasizes comparing recognition output with the original scanned page: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html

Rander implementation:
- Added search by region ID/type/text/fallback reason, status filtering, and a choice between confidence-priority order and original source order.
- Added explicit quality counts for critical/high-priority regions, missing geometry, unknown confidence, image fallback and hard OCR failure.
- Provider warnings and rejected source region/relationship counts are now surfaced in the workbench instead of remaining only in the model.
- Regions without valid geometry remain in the list and can be reviewed; the UI states that no guessed overlay is created.
- Audit impact tracking now resolves relationship-removal endpoints, old/new hierarchy parents, and every region in the interval affected by a reading-order move. Rejected proposals display their proposed impact but do not mutate the context used by later events.
- PDF.js document resources are destroyed on effect cleanup, including a late load that resolves after cancellation.
- The UI labels its actor as a generic local reviewer rather than implying a verified teacher identity.

Limits remain explicit: the source-PDF checkbox is manual confirmation, not a cryptographic edition fingerprint; sessions are stored in localStorage, not a trusted server ledger; OCR review does not establish semantic correctness or curriculum-owner publication approval. Regression tests were authored but not executed in this environment.


## 25. Audit-ledger resource bounds and human-review workflow

Fresh official product documentation reviewed:
- Adobe Acrobat describes a suspect-word workflow that overlays unclear recognized text on the scanned image, lets the reviewer correct the text, accept it, and continue to the next suspect word. It also recommends reviewing OCR output for accuracy and completeness: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html and https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html
- Mathpix exposes separate text/layout/combined confidence and warns that scores can miss omissions, repetitions and reading-order errors. Its newer SuperNet-201 release notes discuss preserving malformed tables as images rather than dropping them: https://docs.mathpix.com/reference/post-v3-pdf and https://mathpix.com/blog/supernet-2.1
- Google Document AI describes a processor pipeline for OCR, layout and structured extraction, and provides an ad-hoc human-review request workflow: https://docs.cloud.google.com/document-ai/docs/overview and https://docs.cloud.google.com/document-ai/docs/samples/documentai-review-document

Rander design decisions:
- Keep provider output normalized into one provider-neutral evidence contract, so the review workflow is not locked to one OCR vendor.
- Preserve failed/image-fallback structures for human review instead of dropping them when extraction cannot parse their internals.
- Keep source-page evidence visible beside recognition, and allow region-by-region correction and review. Confidence prioritizes attention but never auto-accepts.
- Add a 20,000-event replay bound and reject sparse audit arrays, so malformed or oversized local session files cannot trigger unbounded event replay or silently skip missing revision slots.
- Destroy the temporary PDF.js document used only to read the page count; retain only the separate viewer document for the active page and release it on cleanup.

Product distinction: Adobe's suspect-word UX is a useful interaction pattern, Mathpix contributes structured region/confidence evidence, and Google demonstrates a managed human-review pipeline. Rander combines provider-neutral evidence with a curriculum-specific review gate. This is an architectural direction, not a measured claim that Rander's OCR accuracy or throughput exceeds those products.

Remaining gaps: local browser storage and a generic actor are not authenticated, durable human review; there is no cryptographic tamper-evident ledger or server-side approval workflow yet.
