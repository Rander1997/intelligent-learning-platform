# Intelligent Learning Platform

An AI-powered learning ecosystem that transforms official textbooks into structured, interactive, personalized learning experiences—starting with Iraq and designed for international curricula.

> **Project status:** Core application and learning-engine integration  
> **Current phase:** Source-grounded curriculum ingestion, teacher review, learner practice, progress and adaptive planning. Authenticated cloud synchronization and trusted published-lesson delivery remain open.  
> **Implementation policy:** Work directly on `main`; verify the application before publishing GitHub Pages. Routine source updates do not depend on GitHub Actions.

## Vision

Turn every textbook into an intelligent learning experience guided by a consistent AI teacher: clear explanations, visual demonstrations, synchronized narration and text, interactive practice, and adaptive support.

The platform is not intended to be a PDF summarizer or a video generator. It is a curriculum-grounded teaching and learning system.

## First principles

1. Curriculum fidelity: preserve the meaning and essential content of the official source.
2. Teach for understanding: measure demonstrated learning, not watch time.
3. Subject-aware instruction: choose teaching methods based on the concept and learning objective.
4. Traceability: every curriculum-derived claim should link to its source page or passage.
5. Human oversight: generated lessons remain drafts until reviewed and approved.
6. Accessibility and affordability: optimize for phones, tablets, low bandwidth, and downloadable learning.
7. Global by design: model country, education system, language, grade, subject, edition, and academic year as data—not hardcoded assumptions.
8. Responsible engagement: rewards support mastery and healthy study habits, not compulsive use.

## Strategic documents

- [Strategic blueprint](docs/STRATEGIC_BLUEPRINT.md)
- [System architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Educational methodology](docs/EDUCATIONAL_METHODOLOGY.md)
- [AI Lesson Factory](docs/AI_LESSON_FACTORY.md)
- [Curriculum Question Quality Engine](docs/CURRICULUM_QUESTION_QUALITY_ENGINE.md)
- [Curriculum Question Evidence Audit](docs/CURRICULUM_QUESTION_EVIDENCE_AUDIT.md)
- [Assessment Blueprint Engine](docs/ASSESSMENT_BLUEPRINT_ENGINE.md)
- [MVP roadmap](docs/MVP_ROADMAP.md)
- [Initial data model](docs/DATA_MODEL.md)
- [Safety, privacy, and intellectual property](docs/SAFETY_AND_IP.md)
- [Smart drawing engine](docs/SMART_DRAWING_ENGINE.md)
- [Competitive research and product gaps](docs/COMPETITIVE_RESEARCH_AND_PRODUCT_GAPS.md)
- [Competitive UX reliability backlog](docs/COMPETITIVE_UX_RELIABILITY_BACKLOG.md)
- [AI tutor quality standard](docs/AI_TUTOR_QUALITY_STANDARD.md)
- [Lesson presentation and motion engine](docs/LESSON_PRESENTATION_ENGINE.md)
- [Lesson teaching flow quality gate](docs/LESSON_TEACHING_FLOW_QUALITY_GATE.md)
- [Curriculum source integrity gate](docs/CURRICULUM_SOURCE_INTEGRITY_GATE.md)
- [Semantic evidence verification](docs/SEMANTIC_EVIDENCE_VERIFICATION.md)
- [Competitive research update — 27 December 2026](docs/COMPETITIVE_RESEARCH_UPDATE_2026-12-27.md)
- [Unified lesson readiness pipeline](docs/LESSON_READINESS_PIPELINE.md)
- [Explainable learner skill model](docs/LEARNER_SKILL_MODEL.md)
- [Assessment-to-learner evidence adapter](docs/LEARNER_ASSESSMENT_ADAPTER.md)
- [Prerequisite-aware learner path planner](docs/LEARNER_PATH_PLANNER.md)
- [Learner progress summary](docs/LEARNER_PROGRESS_SUMMARY.md)
- [Learner evidence event ledger](docs/LEARNER_EVIDENCE_LEDGER.md)
- [Lesson presentation authoring studio](docs/LESSON_PRESENTATION_AUTHORING.md)
- [Learner error diagnosis and evaluation guide](docs/LEARNER_ERROR_DIAGNOSIS_GUIDE.md)
- [Binding product direction decisions](docs/PRODUCT_DIRECTION_DECISIONS.md)
- [Personal PDF Study Workspace](docs/PERSONAL_PDF_STUDY_WORKSPACE.md)
- [Notes Home MVP](docs/NOTES_HOME_MVP.md)
- [Notes Editor Core](docs/NOTES_EDITOR_CORE.md)

## Proposed MVP

Prove the complete learning loop with one approved Iraqi textbook and a deliberately narrow subject/grade scope:

1. Admin uploads and classifies a textbook PDF.
2. The ingestion pipeline extracts text, page references, tables, and images, with OCR for scanned pages.
3. AI proposes structured lesson drafts and learning objectives grounded in the source.
4. An editor reviews, corrects, and approves the lesson.
5. The student reads and studies a lesson with sectioned narration, synchronized text, visuals, and formative questions.
6. The student asks curriculum-contextual questions and receives source-grounded help.
7. Progress records mastery evidence and recommends revision.

The MVP should use a 2D/limited-motion original teacher presentation rather than making real-time 3D animation a launch dependency.

## Important character rights note

The project brief names Stewie Griffin as the intended character, while also acknowledging that he is copyrighted. No commercial use should proceed without a suitable license. The product architecture should support a legally independent original character so development is not blocked by third-party rights.

## Repository structure

```
docs/                 Product, learning, architecture, and delivery decisions
apps/                 Future student web app and admin application
services/             Future curriculum, lesson, tutoring, and media services
packages/             Shared types, UI, and domain contracts
infra/                Deployment and infrastructure definitions
tests/                Unit, integration, and end-to-end tests
```

Implementation choices remain proposals until validated against the MVP requirements, team skills, operating budget, and deployment constraints.

## Decision log

- Begin with a modular monolith and clear domain boundaries; split services only when scale or team ownership justifies it.
- Treat the textbook as the source of truth and retain page-level provenance.
- Keep lesson generation, review, publication, and student delivery as separate states.
- Keep the teacher character replaceable and independent from the tutoring intelligence.
- Prefer measurable learning outcomes over visual novelty.

## Contributing

All product and technical changes should preserve curriculum traceability, accessibility, privacy, and reviewability. See the strategic documents before proposing implementation work.


## Core student experience

The primary student journey is curriculum-first:

1. **Curriculum selection:** choose country/curriculum, grade, subject, book type, unit, and lesson.
2. **Structured smart lesson:** learn from a source-grounded explanation, worked examples, subject-appropriate diagrams, guided practice, and checks for understanding.
3. **Practice and mastery:** solve linked exercises, receive explanatory feedback, revisit weak concepts, and track evidence-based progress.

The Student Book is the primary conceptual source; a linked Activity Book supplies aligned practice where available. The official textbook is a source for teaching—not a PDF canvas on which students are expected to write or draw as the main learning experience.

PDF ingestion, OCR, page rendering, and source review support both owner-managed official textbook preparation and a distinct student-owned personal PDF workspace. The student workspace is a first-class capability alongside structured curriculum lessons; it must not be confused with, or write into, the official curriculum catalogue.

See [binding product direction decisions](docs/PRODUCT_DIRECTION_DECISIONS.md) and [competitive research and product gaps](docs/COMPETITIVE_RESEARCH_AND_PRODUCT_GAPS.md).

## Textbook intake prototype

The development branch includes a local PDF text-extraction/review prototype at `/admin/ingest`. It extracts embedded/native PDF text page by page in the browser and can export a JSON draft for downstream review. It does not upload or persist the source PDF, does not OCR scanned-image pages, and does not yet generate lessons. See [implementation status](docs/IMPLEMENTATION_STATUS.md).

## Learning attempts and mastery

See [Learning Attempts, Feedback and Mastery](docs/LEARNING_ATTEMPTS_AND_MASTERY.md) for the subject-neutral attempt contract, independent-mastery policy, review scheduling, local persistence safeguards and integration boundaries.

## Safe exercise runtime

See [Exercise Runtime and Safe Grading](docs/EXERCISE_RUNTIME_AND_SAFE_GRADING.md) for deterministic choice/numeric/accepted-answer grading, source-linked attempt creation, skill mapping metadata, and explicit review routing for unsupported response formats.

## Learner progress and mastery

See [Learner Progress and Mastery](docs/LEARNER_PROGRESS_AND_MASTERY.md). The dashboard now reads validated local attempt records and distinguishes independent mastery, assisted success, review-needed skills, and due review. It explicitly labels device-local storage and preserves recovery warnings.

Notebook typography and formatting rules are documented in [NOTEBOOK_TYPOGRAPHY_STANDARD.md](docs/NOTEBOOK_TYPOGRAPHY_STANDARD.md), including stable presets, custom line spacing, backward compatibility and rendering limitations.

Pen rendering and handwriting behavior are documented in [INK_RENDERING_AND_PEN_QUALITY.md](docs/INK_RENDERING_AND_PEN_QUALITY.md), including adjustable smoothing, fine pen sizing, source-point preservation, performance limits and competitive research.


## Personal PDF study workspace

Students can upload their own PDFs into a private workspace, annotate them without altering the original file, and use page-level study tools. This is a separate product domain from the official curriculum catalogue, which remains owner-managed. The current reader supports local PDF storage, page rendering, annotation layers, editable backups, and a conservative page-text inspection preview. The preview detects empty/scanned or low-quality extraction and preserves page offsets; it is not yet an AI tutor, OCR service, or validated quiz generator.

The next implementation stages are OCR with per-page quality review, structured Arabic/English extraction, evidence-grounded AI explanations and summaries, and validated question generation. Never label a heuristic preview as AI-generated learning content.

## Development and verification without GitHub Actions

GitHub Actions is not a required development dependency. Commits on the active feature branch use the `[skip ci]` marker to avoid push-triggered workflows. Run unit tests, TypeScript, lint and production builds in a local development environment when available; report which checks were actually executed. Direct GitHub code commits and review do not, by themselves, prove a build or deployment is healthy.


The personal PDF reader includes on-demand Arabic + English OCR and resumable whole-book indexing in the browser. Per-page OCR text and manual corrections are persisted in a private local index and included in portable backups. Word-level hOCR geometry and a baseline Arabic/English reading order are also stored as a sidecar; clickable visual word overlays, full multi-column reconstruction, cloud sync, and source-grounded AI study generation remain future work.


### OCR review and correction

The personal PDF reader exposes page-level Arabic/English OCR text for manual correction and copying before rebuilding the page study preview. Corrections are saved in the local OCR sidecar while preserving the original recognition text and never altering the original PDF. Word coordinates are persisted, while direct coordinate-aware selection remains future work.


Personal PDF OCR now has a persistent per-page text index, editable corrections, page-level OCR search, and portable version 2 backups that include OCR records. Version 1 backups remain importable. The index covers only pages that the learner has explicitly OCR-processed.


The reader also supports resumable whole-book OCR indexing: one reused OCR worker processes only pages not already indexed, saves each page incrementally, displays progress, and allows stopping without losing completed pages. This remains a user-triggered, device-local process.


### OCR word-level geometry — 26 December 2026

OCR now requests Tesseract.js hOCR output and persists validated word-level page-relative boxes, per-word confidence and basic Arabic RTL / English LTR reading order. Geometry remains a separate OCR sidecar and is included in the existing version-2 backup integrity checksum. The parser enforces input/word limits, strips markup rather than rendering it, and validates normalized coordinates. Clickable visual word overlays and full multi-column/table layout reconstruction are not yet implemented. See `docs/OCR_WORD_GEOMETRY_AND_READING_ORDER.md`; tests are committed but have not been executed locally.


Selectable OCR word geometry is now exposed in the PDF reader: enable the word overlay on an OCR-indexed page, select a word at its detected page position, inspect direction/confidence, and copy it. Matching individual words are highlighted when a search query is entered. The overlay is capped at 5,000 rendered controls per page and yields to drawing/annotation tools to avoid intercepting pen input. See `docs/OCR_PRODUCT_RESEARCH_AND_FAILURE_MODES.md`.


Personal PDF OCR now includes a conservative page-structure navigator derived from stored word geometry. It groups visual lines and provisional text regions for review without modifying the original PDF. It does not yet claim reliable table, column, equation or footnote reconstruction; see `docs/PERSONAL_PDF_STUDY_WORKSPACE.md` and `docs/OCR_PRODUCT_RESEARCH_AND_FAILURE_MODES.md`.


## Network-aware experience

The global app shell now displays an accessible offline notice based on the browser's online/offline hint. It does not claim backend availability or cloud synchronization. See [Network-aware learner experience](docs/NETWORK_AWARE_UX.md) for limitations and acceptance criteria for future reliable uploads and synchronization.


## Lesson quality and review workflow

- [Global product research and Rander lesson quality bar](docs/GLOBAL_PRODUCT_RESEARCH_AND_LESSON_QUALITY.md)
- [Competitive research refresh: visual teaching and AI tutoring](docs/COMPETITIVE_RESEARCH_REFRESH_DEC_2026.md)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)


## Curriculum evidence pipeline

The curriculum workflow is designed as a strict chain: selected curriculum scope → official textbook pages → typed lesson blocks → source-grounded question candidates → teacher review → approval → publication. Every generated question is linked to its originating lesson block and checked against the same official page evidence. External analogies are explicitly labelled and cannot be assessed as curriculum content. Student-owned PDFs remain a separate personal workspace and are not promoted into the official curriculum catalogue.


## Personal study review planning

Personal-PDF activities can be organized into review sessions bounded by a learner-selected time budget and activity count. The planner prioritizes overdue approved activities, excludes future or unapproved material, estimates session duration transparently, and reports what remains due without mutating review history.


The platform also provides a cross-subject review-session planner that groups due skills into a learner-selected time budget, prioritizes human-review cases and older due work, and reports deferred skills without altering learning history.


Duplicate review-task identifiers are excluded rather than arbitrarily selected, and the planner reports how many duplicate records were found.


## Evidence-driven learner study plans

The learner study-plan engine scopes attempts to the selected learner and optional curriculum before deriving progress, recommended next actions, and a time-budgeted cross-subject review session. Recommendations retain existing lesson, exercise, attempt, curriculum and textbook-edition references; they do not invent curriculum content. Human-review cases are escalated, resolved historical errors do not cause permanent reteaching, and malformed evidence is counted separately from valid records outside the selected learner/curriculum scope.


The curriculum and teacher-review gates validate imported/generated lesson structures and malformed question/citation records before inspecting nested data, failing closed rather than relying on trusted AI output.


Duplicate attempt IDs are excluded from learner progress aggregation so repeated records cannot falsely increase mastery evidence.


Teacher approval payloads and timestamps are validated before state changes; duplicate attempt IDs are excluded from mastery aggregation and reported separately.


Malformed question candidate and block-evidence payloads are rejected or reported as blocking provenance issues before review processing.


## Curriculum-aware learning paths

Rander can evaluate a curriculum-authored prerequisite graph against one learner's evidence-derived progress. A lesson is unlocked only when its explicitly declared prerequisites are mastered in the same subject, curriculum and textbook edition. The planner preserves existing official lesson references, rejects duplicate or cyclic graph data, and does not invent prerequisite relationships or curriculum content.


## Source-grounded lesson presentation and motion

Universal lessons can now carry an optional typed presentation sequence. The domain engine validates source-linked visual elements, timed narration cues, bounded animation tracks, connectors, and scene transitions, then compiles a deterministic seekable timeline with reduced-motion support. Current visual primitives include text, image references, formulas, geometric shapes, connectors, charts, tables and timelines. This now includes a responsive React player with scene transitions, timed visual animation, semantic progress reveals for charts/tables/timelines, source-block caption fallback, pause/play, seeking, scene navigation and reduced-motion support. The teacher authoring UI, audio playback, asset registry and persisted publication workflow remain future work. See [Lesson Presentation and Motion Engine](docs/LESSON_PRESENTATION_ENGINE.md).


## Deterministic lesson storyboard planning

Rander now includes a subject-neutral storyboard planner that maps existing lesson blocks into a pedagogical scene sequence while preserving exact source-block and citation references. It never invents explanations, examples, exercises or answer keys. See [Lesson storyboard planner](docs/LESSON_STORYBOARD_ENGINE.md).


## Evidence-led adaptive teaching

The adaptive teaching planner selects the next instructional action from approved, cited lesson blocks and recorded assessment evidence. It separates assisted success from independent success, requires repeated unaided correctness before marking mastery, uses explicit rubric diagnoses rather than guessing misconceptions, and fails closed when an attempt references content outside the lesson. See [Adaptive Teaching Engine](docs/ADAPTIVE_TEACHING_ENGINE.md).


## Adaptive practice and spaced retrieval

The adaptive practice sequence engine selects existing approved assessment items for one learner and one lesson. It prioritizes recovery after errors or assisted answers, then due spaced retrieval, then unseen items; balances skills within priority tiers; and preserves source block/citation references. Its 1/3/7/14/30-day intervals are transparent initial heuristics, not calibrated memory predictions. See [Adaptive Practice Sequence Engine](docs/ADAPTIVE_PRACTICE_SEQUENCE_ENGINE.md).


## Adaptive learning runtime orchestration

Rander now has a pure adaptive-learning runtime that composes the cited lesson storyboard, evidence-led next-teaching decision, and approved-question practice scheduler for one learner and one lesson. It routes explicit diagnosed visual difficulties back to source-linked scenes, selects independent checks only from the lesson's approved item bank, rejects cross-learner/future/out-of-scope evidence, and keeps official-curriculum and learner-upload scopes explicit. It does not generate content or claim persistence/server authorization. See [Adaptive Learning Runtime](docs/ADAPTIVE_LEARNING_RUNTIME.md).


## Learner progress event ledger

Rander now includes a pure append-only learning-progress event ledger for learner-scoped lesson activity, assessment attempts, hint usage, scene views, completed steps and teacher review decisions. It supports idempotent retries, sequence validation, explicit teacher grading outcomes, and projection of assessment evidence into the adaptive teaching engine. It does not provide database persistence, authentication or concurrent-write guarantees. See [Learning Progress Event Ledger](docs/LEARNING_PROGRESS_EVENT_LEDGER.md).


## Evidence-based learner skill intelligence

A pure learner-skill projection now derives per-skill progress from validated append-only learning events and a trusted registry of approved, source-linked assessment items. It separates independent from assisted answers, escalates unresolved teacher reviews, rejects unregistered questions and mismatched source blocks, and keeps subject, curriculum, textbook edition and official-vs-personal content scope distinct. It deliberately reports evidence counts and statuses instead of an uncalibrated mastery percentage. This is a domain engine only; it is not yet connected to an authenticated API, persistent storage or student dashboard UI. See [Learner Skill Intelligence](docs/LEARNER_SKILL_INTELLIGENCE.md).


## Curriculum-grounded skill gap diagnosis

The skill dependency and gap diagnosis engine validates curriculum-owner-authored prerequisite graphs, rejects cycles and unapproved/dangling relationships, and derives source-linked remediation paths from learner skill evidence. Required prerequisites are distinguished from supporting knowledge; missing prerequisites are risk signals, not causal diagnoses. No lessons, questions or external content are generated. See [Skill Gap Diagnosis Engine](docs/SKILL_GAP_DIAGNOSIS_ENGINE.md).


## Adaptive remedial teaching plans

The skill-gap analysis can be compiled into a prerequisite-first remediation plan. It selects only curriculum-owner-approved explanations, worked examples, diagrams, vocabulary supports and exercises, then appends registered independent-check IDs. Missing assets are reported rather than replaced with generated content. See [Adaptive Remediation Plan Engine](docs/ADAPTIVE_REMEDIATION_PLAN_ENGINE.md). This is a pure planner, not yet a persisted or student-facing workflow.


## Book Development Studio

The owner-facing Book Development Studio foundation plans the transformation of a complete PDF or selected page range into a reviewed curriculum structure and lesson-by-lesson preparation queue. It tracks page extraction/review gaps, confirmed lesson boundaries, rights blockers and stable per-lesson generation keys. Audio is deliberately deferred to a separate future factory and does not gate lesson readiness. See [Book Development Studio](docs/BOOK_DEVELOPMENT_STUDIO.md). The current browser-only `/admin/ingest` prototype is not yet persistent or cloud-backed; the new planner does not claim to upload, generate or publish books.


## Resumable Book Studio production queue

Confirmed, source-reviewed lessons can now be mapped into independent job records through `book-studio-job-queue.ts`. The pure transition engine supports deterministic claiming, expiring worker leases, bounded retries, terminal failure, cancellation, idempotency keys and durable-result references. It is not a database-backed queue or worker runtime; production persistence and server-side lease authorization remain required. See [Book Studio Job Queue](docs/BOOK_STUDIO_JOB_QUEUE.md).


## Curriculum structure proposal engine

The Book Development Studio now includes a deterministic Arabic/English curriculum-structure proposal engine. It detects candidate units, chapters, lessons, sections, exercises and reviews while preserving exact page/line evidence, provisional hierarchy, confidence and review warnings. Proposals remain unconfirmed and cannot enter lesson drafting until an editor verifies them. See [Curriculum Structure Proposal Engine](docs/CURRICULUM_STRUCTURE_PROPOSAL_ENGINE.md).


## Product policies

- [Numeral policy](docs/NUMERAL_POLICY.md) — ASCII digits in all newly authored learner-facing text.


## Evidence-to-lesson guidance runtime

The learner guidance runtime bridges a validated learner-skill assessment to one currently approved lesson. It checks learner identity, requires a unique skill assessment and recommendation, rejects stale or uncited source-block references, and selects only existing storyboard scenes linked to the recommendation's sources. It never generates curriculum content or questions. This remains a pure orchestration boundary: trusted authentication, authorization, and persistence are still required. See [Learner Guidance Runtime](docs/LEARNER_GUIDANCE_RUNTIME.md).


## Integrated learner remediation runtime

Rander now has a deterministic orchestration boundary that turns selected learner skill gaps into a source-verified remediation plan. It validates learner identity and content scope, diagnoses only curriculum-owner-approved prerequisite relationships, and selects only approved assets and independent checks from the exact curriculum edition. Malformed recommendation paths, unknown skills, and oversized registries are rejected; missing approved material is reported as partial readiness rather than replaced with generated content. See [Learner Remediation Runtime](docs/LEARNER_REMEDIATION_RUNTIME.md).


## Personalized daily review scheduler

Rander includes an explainable daily review queue that prioritizes overdue and due skills, respects a configurable workload, reports deferred items, and preserves approved curriculum source references. It avoids forced streaks, artificial urgency, popups and generated practice filler. See [Learner Review Scheduler](docs/LEARNER_REVIEW_SCHEDULER.md).


## Progressive curriculum hint ladder

Rander can reveal one increasingly specific, pre-approved hint at a time for a
single assessment item. Each hint is tied to the item's lesson, skill, source
block and citation keys; skipped levels and unapproved or mismatched hints are
rejected. The engine does not generate questions, hints or answers. See
[Curriculum Hint Ladder Engine](docs/CURRICULUM_HINT_LADDER_ENGINE.md).


## Learning engine integration

See [Learning Engine Integration](docs/LEARNING_ENGINE_INTEGRATION.md) for the source-to-lesson gates, OCR and question evidence, question-bank projection, learner assessment pipeline, local practice UI, and production boundaries.
