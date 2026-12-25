# MVP Roadmap

## MVP objective

Validate that one Iraqi textbook can be transformed into accurate, reviewable, engaging lessons that measurably help students learn—before expanding to multiple books, subjects, or countries.

## Scope guardrails

**In scope:** one curriculum context, one textbook, a limited set of representative lessons, PDF ingestion, source references, structured text lessons, basic diagrams, sectioned narration, formative questions, human editorial approval, contextual text tutor, basic progress.

**Out of scope for first release:** autonomous publication, unrestricted textbook uploads by students, real-time 3D teacher, full AR/VR, every Iraqi grade/subject, multi-country rollout, high-stakes automated grading, and voice/camera tutoring unless later evidence justifies them.

## Phase 0 — Product and curriculum validation

Deliverables:
- Select a textbook with confirmed usage rights/permission.
- Identify grade, subject, edition, academic year, and representative chapters.
- Interview students, parents, teachers, and editors.
- Define measurable learning objectives and pilot assessment.
- Approve character direction and rights strategy.

Exit gate: one textbook and pilot scope are explicitly approved; source and character rights risks have owners.

## Phase 1 — Source ingestion foundation

Deliverables:
- Secure upload and immutable source storage.
- PDF text/image extraction and OCR fallback.
- Page-level provenance.
- Curriculum metadata and edition registry.
- Extraction review for low-confidence pages.

Exit gate: pilot pages can be traced from extracted content back to the original source.

## Phase 2 — Lesson authoring and editorial control

Deliverables:
- Structured lesson schema.
- Objective extraction and lesson outline generation.
- Subject-aware text explanation and question drafting.
- Source citations on lesson blocks.
- Admin review/edit/approve workflow and version history.

Exit gate: reviewers can identify and correct unsupported or incomplete content before publication.

## Phase 3 — Student learning experience

Deliverables:
- Responsive student lesson view.
- Clear lesson sections, diagrams, and summaries.
- Sectioned narration and sentence-level synchronization where feasible.
- Interactive formative questions with explanations.
- Progress persistence and resume.

Exit gate: students can complete a lesson on a phone/tablet and return to their progress.

## Phase 4 — Curriculum-aware tutor and revision

Deliverables:
- Lesson-grounded retrieval.
- Text-based question/answer interaction.
- Source-aware answer display and uncertainty behavior.
- Objective-linked assessment evidence.
- Basic spaced revision recommendations.

Exit gate: tutor answers are evaluated against a reviewed test set; unsupported answers are measured and reduced to an agreed threshold.

## Phase 5 — Pilot and iteration

Run a controlled pilot with teachers and students. Compare pre/post and delayed assessment performance where practical. Gather usability, accessibility, content-quality, and cost data.

Exit gate: evidence supports continuing, changing, or narrowing the product direction.

## Success metrics

- Source coverage and page traceability.
- Reviewer correction rate and time per lesson.
- Factual/unsupported claim rate.
- Student task completion and usability.
- Improvement on objective-aligned assessments.
- Delayed retention on selected objectives.
- Tutor answer quality and citation correctness.
- Cost per approved lesson and active learner.
- Performance on low-bandwidth devices.

## Release principles

Do not expand the number of subjects or countries until the ingestion, review, and publishing workflow is reliable. Do not add expensive character animation before the core learning loop demonstrates value.


## Expanded product roadmap: books and study workspace

The learning product also includes a complete-book reader and an annotation workspace. These are separate from, and connected to, the AI lesson pipeline.

### Book catalogue and lesson mapping
- Model the Student Book and Activity Book as distinct linked books for each subject/grade/edition.
- Preserve the exact unit and lesson order from the source.
- Map generated explanations to Student Book pages and exercises to relevant Activity Book pages.

### Complete-book reader and quality enhancement
- Render the complete approved PDF with page navigation, thumbnails, zoom, and search when extracted text supports it.
- Preserve the original PDF unchanged.
- Generate optional enhanced page derivatives using deskew, crop/dewarp, denoise, contrast correction, upscaling, and sharpening.
- Compare original and enhanced versions and require quality review before publishing enhanced pages as the default.

### Student study workspace
- Let students import private PDFs or open eligible platform books.
- Add editable annotation overlays for pen, highlighter, eraser, text, shapes, and images.
- Support notebooks, blank pages, autosave/recovery, and export.
- Keep documents and annotations private; implement account sync only with clear consent and retention controls.

These capabilities should be staged after the curriculum/book metadata and source-ingestion foundation. Do not block the first lesson-generation pilot on a full Notability-equivalent feature set; validate the core lesson loop first, then deliver the reader and annotation tools as distinct releases.
