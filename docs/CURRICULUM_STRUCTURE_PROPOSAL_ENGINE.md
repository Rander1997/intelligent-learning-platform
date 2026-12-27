# Curriculum Structure Proposal Engine

## Purpose
Converts extracted page text into an editable, review-only outline for the owner-operated Book Development Studio. It is deterministic and provider-independent; it is not an AI semantic parser and never approves boundaries.

## Capabilities
- Recognizes explicit Arabic and English labels for units, chapters, lessons, sections, exercises and reviews.
- Preserves exact page, line and source heading text for every candidate.
- Produces stable IDs, provisional parent links and page-level end boundaries.
- Reduces confidence for OCR pages and unreviewed pages.
- Flags duplicate pages/headings, weak OCR, unreviewed pages, missing structure and multiple headings on one page.
- Caps candidate count to bound resource use.

## Critical limitations
1. Prefix heuristics cannot understand every textbook layout, including decorative headings, mixed RTL/LTR columns, tables of contents and image-only headings.
2. Page numbers cannot represent two boundaries on one physical page. Such cases are flagged; do not treat the page-level ranges as precise.
3. Parent links and end boundaries are provisional hints, not verified curriculum truth.
4. OCR confidence is a noisy recognition signal, never proof of correctness.
5. No candidate is confirmed or publishable. An editor must compare it with the original rendered PDF.

## Contract
Input pages contain pageNumber and text, with optional extraction method, OCR confidence and review status. Output schema is rander-curriculum-structure-proposal/1.0, status review-required, with exact evidence and permanently false approval flags.

## Integration gate
Display candidates as a proposed outline with evidence links to original pages. After an editor explicitly corrects and confirms entries, map them to StudioStructureEntry and call createBookStudioPlan. Never send raw proposals directly to the lesson drafting queue.

## Competitive product implications
Source-first tools such as Diffit reduce friction when adapting source material; NotebookLM emphasizes source-grounded research and visual understanding. Rander should differentiate through an auditable bridge from source pages to a confirmed curriculum hierarchy: expose the exact evidence behind every node, preserve the original source, communicate uncertainty, and require approval before generation. This avoids the generic document-chat failure mode where a plausible outline appears authoritative despite incomplete extraction.


## Expanded structural vocabulary

The proposal engine now recognizes additional publisher structures: parts (`part`) and named topics (`topic`), in addition to units, chapters, lessons, sections, exercises and reviews. The nesting ranks are provisional hints only. Exact headings and page/line evidence remain visible, and every candidate remains unconfirmed and non-publishable. Visual/table/image-based boundaries still require OCR/layout-aware extraction and owner review.
