# Book Development Studio — Product and Engineering Contract

## Product outcome

The owner uploads one complete PDF, a chapter, or a selected page range. Rander studies the source as a versioned textbook, builds a correct curriculum structure, proposes lesson boundaries, and prepares every lesson as an editable, source-grounded draft. The studio is an editorial production environment, not a student PDF reader and not a one-click content generator.

The same pipeline supports a whole book, half a book, one chapter, or a single lesson. Scope is an inclusive page range and every output retains the exact source edition and page lineage.

## End-to-end production stages

1. **Book intake** — PDF signature and size checks, checksum, immutable original, book metadata, country/curriculum/grade/subject, book role, edition, language, rights and uploader identity.
2. **Page inventory** — page count, per-page render, native text extraction, image inventory, page geometry, tables/figures/equations hints. No page may disappear silently.
3. **OCR and extraction repair** — OCR only where native text is absent/poor; Arabic/English language selection; confidence and layout evidence per page; manual correction side-by-side with the source page.
4. **Book understanding** — propose table of contents, units/chapters/lessons/sections, page boundaries, repeated headers, glossary, definitions, examples, exercises, figures, tables and references. All proposed boundaries are editable and explicitly unconfirmed until an editor accepts them.
5. **Curriculum map** — editor confirms ordered units and lessons. Link companion Student Book and Activity Book editions without mixing their roles.
6. **Lesson preparation queue** — create a resumable task per confirmed lesson. One lesson can be prepared or regenerated without rebuilding the entire book. Stable IDs, source checksum, edition, page range, prompt/template version and provider version define the generation fingerprint.
7. **Lesson content** — objectives, explanation, summary, terminology, source examples, worked steps, exercises and question candidates. Each block has source page/region evidence and provenance. No external exercise, question, answer key or fabricated textbook claim. External analogies, if ever used, must be labelled supplementary and excluded from assessment.
8. **Visual presentation** — choose subject-appropriate explanation patterns and source-grounded diagrams, tables, timelines, maps, formulas, animations and transitions. Visual claims also retain evidence or are clearly marked as authored illustration derived from cited content.
9. **Quality gates** — extraction coverage, OCR quality, lesson boundary integrity, source coverage, citation integrity, duplicate detection, question evidence audit, visual consistency, accessibility and content completeness. A failed gate blocks only the affected page/lesson where safe; it never silently approves.
10. **Editorial review** — side-by-side source comparison, inline edits, reviewer notes, approve/return, immutable revisions and audit trail.
11. **Ready for publication** — lesson content and visuals are approved and packaged. Publishing is a separate explicit action, with versioning and rollback.

## Audio is deliberately outside this pipeline

Audio generation is not a prerequisite for a lesson to be prepared, reviewed or visually complete. The studio records narration requirements and timing anchors as metadata only. A separate Audio Factory will later generate voice assets through the chosen Gemini workflow when the owner begins the audio-production phase. A missing audio asset must not block text, diagrams, animations, lesson review or lesson readiness at this stage.

## Studio dashboard

The book workspace should show:
- book identity, edition, scope and rights status;
- page-processing progress with native/OCR/manual/failed counts;
- pages awaiting review and low-confidence warnings;
- proposed and confirmed unit/lesson tree;
- lesson queue with blocked / ready for drafting / draft / needs review / approved / published states;
- per-lesson source coverage, QA findings and revision history;
- resumable jobs, retry controls, cost estimates and generation versions;
- explicit separation between content readiness and audio readiness.

## Non-negotiable correctness rules

- Never infer that an OCR result is correct from confidence alone.
- Never accept an unconfirmed heading as an official lesson boundary.
- Never treat a missing page as an empty page or silently omit it.
- Never generate assessment items from external examples or from a different lesson.
- Never claim semantic correctness from structural validation alone.
- Never regenerate unchanged approved lessons just because another lesson changed.
- Never publish without rights approval and human editorial approval.
- Student uploads remain private and cannot be promoted into the official catalogue by student action.

## Implemented foundation in this branch

`apps/web/src/lib/book-development-studio.ts` is a pure, deterministic planner. It validates page inventories and structure, supports whole-book or selected-range scope, identifies missing/failed/low-confidence/unreviewed pages, and creates per-lesson readiness records with stable generation keys. It explicitly defers audio and never marks a plan publishable.

This is a domain engine, not yet a cloud upload service, persistent job queue, AI book-understanding model, or completed admin UI. The current `/admin/ingest` remains a browser-local extraction prototype. Those limits are intentional and must be surfaced in the UI rather than hidden behind a fake upload button.


## Competitive product research and design decisions

- **Diffit** documents attaching PDFs, articles, images or existing lessons, then adapting and aligning resources, asking follow-up questions, and exporting or saving editable teaching materials. Rander adopts the low-friction source-first entry and editable follow-up workflow, but extends it into a complete-book curriculum tree, page-by-page evidence review, immutable editions, lesson-level resumable production and explicit approval gates. [Diffit: getting started](https://support.diffit.me/hc/en-us/articles/21792858262157-How-to-get-started-on-Diffit) · [Diffit: creating resources](https://web.diffit.me/diffit-certified-educator-course/create)
- **Google Gemini Notebook** supports PDFs and multiple source formats, with private-by-default source notebooks and large source limits. Rander adopts source-grounded analysis and explicit source privacy, but must add curriculum-specific structure, editorial versioning, traceable lesson packages and publication controls rather than treating the book as a general research notebook. Google's product page also documents that chat history is not currently retained, reinforcing the need for Rander's own durable, auditable production history. [Google Gemini Notebook](https://workspace.google.com/products/gemini-notebook/)
- **Moodle Quiz statistics** exposes item facility, standard deviation, discrimination, response analysis and flags for potentially broken questions or inconsistent variants. This reinforces the need for Rander's later assessment QA to include evidence and statistical diagnostics rather than only checking whether a question object is structurally valid. Rander must suppress unreliable metrics for small samples and send suspicious items to a teacher instead of auto-deleting them. [Moodle Quiz statistics](https://docs.moodle.org/503/en/mod/quiz/statistics)

These are product-pattern inputs, not claims that competitors are universally inferior. Rander's differentiation is the end-to-end, curriculum-owner-operated production lifecycle with exact page lineage, subject-aware lesson presentation, strict assessment evidence and human-controlled publication.


## Updated competitor findings (December 2026)

- Diffit's current teacher onboarding emphasizes starting from an existing PDF or other source, combining adaptation and alignment, then iteratively refining the resource through follow-up chat and exporting editable outputs. Rander's design keeps that approachable source-first workflow but adds full-book inventory, confirmed curriculum structure, page evidence, revision lineage and per-lesson production jobs. [Diffit onboarding, updated July 2026](https://support.diffit.me/hc/en-us/articles/21792858262157-How-to-get-started-on-Diffit) · [Diffit resource creation](https://web.diffit.me/diffit-certified-educator-course/create) · [Diffit export](https://web.diffit.me/diffit-certified-educator-course/export)
- Google's Gemini Notebook now highlights source-grounded citations, mind maps, multiple source formats and privacy controls. Its official page notes that chat history is not retained, a useful product lesson: Rander must retain durable job history, editorial decisions and generated lesson versions in its own storage rather than depending on model chat history. [Gemini Notebook](https://workspace.google.com/products/gemini-notebook/) · [Google study features](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-student-features/)
- Moodle's current quiz statistics documentation shows item facility, discrimination, response analysis, and the need to inspect potentially broken items. Rander should combine structural source-evidence audits with later cohort statistics, but never treat small-sample statistics as proof or auto-remove a question. [Moodle Quiz statistics](https://docs.moodle.org/503/en/mod/quiz/statistics)



## Curriculum structure proposal engine

The current intake prototype calls the deterministic proposal engine after page extraction and shows a review-only hierarchy with exact page/line evidence. It recognizes Arabic and English structural labels, emits stable candidate IDs and provisional parent/page boundaries, and flags low-confidence OCR, unreviewed pages, duplicate headings and multiple boundaries on one page. All nodes remain unconfirmed. The exported extraction JSON includes the proposal for downstream review.

The engine is intentionally conservative: page-level ranges cannot represent multiple lesson boundaries on one physical page, and simple heading heuristics do not understand visual layout or semantics. Human review against the original PDF is mandatory. Only explicitly confirmed and corrected entries may be adapted into StudioStructureEntry and passed to the book planner; raw proposals must never be sent to the generation queue.


## Publisher-specific hierarchy and companion-book relationships

The planner accepts part, unit, chapter, topic, lesson and section nodes. A lesson can be nested beneath a part, unit, chapter or named topic; it is not required to be a direct child of a unit. This keeps the plan compatible with books that use chapters, parts or topic-first structures.

Cross-book activity matching is a separate review-only stage. See [Curriculum Relationship Map](./CURRICULUM_RELATIONSHIP_MAP.md). The planner itself does not infer Activity Book links or create exercises. Only confirmed relationships should be supplied to the later lesson package builder.
