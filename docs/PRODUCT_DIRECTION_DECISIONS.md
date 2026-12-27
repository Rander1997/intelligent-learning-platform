# Product Direction Decisions

**Decision date:** 26 December 2026  
**Status:** Binding product direction unless the owner explicitly changes it.

## 1. Core product

This is a comprehensive curriculum-based teaching platform, not a mathematics-only tool, generic chatbot, PDF editor alone, or video-hosting site. It starts with Iraqi curricula and must be extensible to additional countries, education systems, grades, subjects, languages, and editions without redesigning the data model.

## 2. Official curriculum catalogue — owner-managed

- The platform owner is the source of truth for official curricula and textbooks. Only the owner and explicitly authorized editorial administrators may create, upload, classify, approve, publish, archive or replace them.
- Students may browse and study published curriculum content but may not add or alter official curricula, textbooks, units or lessons.
- Official books are organized by country/curriculum, academic year, grade, subject, book role/edition, unit and lesson. Student Book and Activity Book remain separate linked sources.
- Official textbooks are trusted sources for structured lessons and the future virtual teacher. They are not the student's personal annotation canvas.
- Student uploads must never enter the official curriculum catalogue automatically.

## 3. Personal PDF workspace — student-managed

Students can upload their own PDF files into a private personal library. They can read, navigate, zoom, search where supported, write, draw, highlight, erase, add text and comments, create shapes and arrows, select and transform objects, manage pages, undo/redo, autosave, recover work and export annotated copies.

The original PDF remains immutable. Editing is stored as a versioned, non-destructive annotation overlay. Personal documents, annotations and AI-derived study materials remain private to the student by default.

The personal PDF workspace is a first-class student capability, but it is a separate domain and journey from the official curriculum catalogue and structured curriculum lessons. See [Personal PDF Study Workspace](PERSONAL_PDF_STUDY_WORKSPACE.md).

## 4. AI analysis of student PDFs

The student can ask the engine to explain a page, selected region or topic; summarize a page, range or full document; extract key ideas and definitions; and generate quizzes, practice questions, flashcards, glossaries and revision materials.

Document-specific answers must cite the exact source page and, where possible, text span or visual region. The student must be able to jump to that evidence. The engine must distinguish source statements from simplified explanations and external background knowledge. Uncertain OCR, unreadable formulas and ambiguous diagrams must be disclosed rather than guessed. Generated questions require validated answer keys and source rationales.

## 5. Student learning experience

A curriculum lesson should be composed of pedagogically meaningful blocks, not a long unstructured AI response:

- lesson purpose and prerequisites;
- concept explanation in clear language;
- visual demonstration where it improves understanding;
- worked example with each step explained;
- common mistakes and misconception checks;
- guided practice with hints;
- independent practice;
- short formative assessment;
- summary and revision prompts;
- source references to the official book.

The teaching strategy must be subject-aware. A geometry lesson, grammar lesson, chemistry reaction, historical cause-and-effect lesson, and reading-comprehension lesson must not be forced into one identical template.

## 6. AI teacher and visuals

- The AI teacher should support the lesson, not become a distracting spectacle.
- A real-time 3D character is not a launch dependency.
- Generated visuals must be accurate, legible, age-appropriate, and linked to the concept.
- The smart drawing engine should convert rough intended shapes (including arrows) into clean editable SVG geometry only when confidence is high.
- Preserve the original stroke and make conversion reversible. Ambiguous gestures stay as drawn.
- Interface icons must use a coherent SVG system. No emoji in the UI.

## 7. Source, trust and privacy rules

- Keep original official books and personal PDFs immutable; store derived data separately.
- Keep extraction, OCR, corrections, generated explanations and approved lesson content as separate provenance layers.
- Attach page-level citations to curriculum-derived and document-derived statements.
- Flag uncertain OCR, missing pages and weak source alignment.
- Official lesson drafts are not published until a human reviewer approves them.
- Enforce role and ownership authorization in the API and data layer. Never rely on UI hiding.
- Personal PDFs and derived content are private by default and must never be silently uploaded to or exposed through the public curriculum catalogue.
- Never imply a feature is live if it is only documented or prototyped.

## 8. Definition of done

A feature is not done merely because a page exists. Its status must distinguish:

- implemented;
- connected to real data/services;
- reachable from the normal student/teacher journey;
- validated against the intended behavior;
- tested on mobile and low-bandwidth conditions;
- safe for student data;
- documented with known limitations.

A demonstration screen, mock curriculum record, local-only save, or unverified AI result must be labelled honestly.
