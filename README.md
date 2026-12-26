# Intelligent Learning Platform

An AI-powered learning ecosystem that transforms official textbooks into structured, interactive, personalized learning experiences—starting with Iraq and designed for international curricula.

> **Project status:** Strategic foundation  
> **Current phase:** Product definition and architecture  
> **Implementation policy:** Do not begin production application coding until the MVP scope, educational methodology, architecture, and quality gates are approved.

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
- [MVP roadmap](docs/MVP_ROADMAP.md)
- [Initial data model](docs/DATA_MODEL.md)
- [Safety, privacy, and intellectual property](docs/SAFETY_AND_IP.md)
- [Smart drawing engine](docs/SMART_DRAWING_ENGINE.md)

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


## Three connected student experiences

The product includes three complementary areas:

1. **Smart lessons:** choose a curriculum, subject, book, unit, and lesson; generate a source-grounded explanation, organized notes, summary, examples, and questions. The Student Book is the primary source for concepts; a linked Activity Book supplies related exercises.
2. **Complete-book library:** read the entire textbook with high-quality page rendering, navigation, zoom, and search where text extraction permits. Original files remain preserved; improved scans are separate derivatives.
3. **Study workspace:** import an eligible PDF or open a platform book and annotate it with pen, highlighter, eraser, text, shapes, images, blank pages, notebooks, autosave, and export—an experience inspired by digital note-taking apps.

A medium-quality scan may be deskewed, denoised, contrast-corrected, upscaled, and sharpened, but enhancement must preserve the original and must not claim to recover missing detail. Student-imported PDFs and annotations remain private and separate from official curriculum sources.

See [Book Library and Study Workspace](docs/BOOK_LIBRARY_AND_STUDY_WORKSPACE.md) for requirements and delivery sequence.


## Textbook intake prototype

The development branch includes a local PDF text-extraction/review prototype at `/admin/ingest`. It extracts embedded/native PDF text page by page in the browser and can export a JSON draft for downstream review. It does not upload or persist the source PDF, does not OCR scanned-image pages, and does not yet generate lessons. See [implementation status](docs/IMPLEMENTATION_STATUS.md).
