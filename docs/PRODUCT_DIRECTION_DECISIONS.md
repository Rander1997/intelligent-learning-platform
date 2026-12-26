# Product Direction Decisions

**Decision date:** 26 December 2026  
**Status:** Binding product direction unless the owner explicitly changes it.

## 1. Core product

This is a comprehensive curriculum-based teaching platform, not a mathematics-only tool, generic chatbot, PDF editor, or video-hosting site. It starts with Iraqi curricula and must be extensible to additional countries, education systems, grades, subjects, languages, and editions without redesigning the data model.

## 2. Official textbook workflow

The official textbook is a trusted source for creating structured lessons. The student should:

1. Select country/curriculum.
2. Select grade and subject.
3. Select the correct book type (for example Student Book or Activity Book).
4. Select unit and lesson.
5. Open a structured teaching experience generated from the approved source.
6. Learn through explanation, examples, diagrams, guided practice, and assessment.

The platform must not turn the official textbook into a PDF page on which the student is expected to write or draw as the main learning experience. Do not expand the PDF annotation reader as the core student workflow. PDF ingestion/rendering may exist as an internal source-processing or book-viewing capability, but it must serve curriculum understanding and lesson creation—not replace the structured lesson experience.

## 3. Student learning experience

A lesson should be composed of pedagogically meaningful blocks, not a long unstructured AI response:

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

## 4. AI teacher and visuals

- The AI teacher should support the lesson, not become a distracting spectacle.
- A real-time 3D character is not a launch dependency.
- Generated visuals must be accurate, legible, age-appropriate, and linked to the concept.
- The smart drawing engine should convert rough intended shapes (including arrows) into clean editable SVG geometry only when confidence is high.
- Preserve the original stroke and make conversion reversible. Ambiguous gestures stay as drawn.
- Interface icons must use a coherent SVG system. No emoji in the UI.

## 5. Source and trust rules

- Keep the original source immutable.
- Keep extraction, OCR, teacher corrections, generated explanations, and approved lesson content as separate provenance layers.
- Attach page-level citations to curriculum-derived statements.
- Flag uncertain OCR, missing pages, and weak Activity Book alignment.
- AI drafts are not official until a human reviewer approves them.
- Never imply a feature is live if it is only documented or prototyped.

## 6. Student work and privacy

Student notes and practice attempts are separate from the official textbook. They are private by default. Do not silently upload student documents or annotations to a public curriculum catalogue. Any cloud sync must clearly disclose what is stored and provide recovery/export controls.

## 7. Scope correction

Earlier planning documents describe a PDF annotation workspace as a core student experience. That direction conflicts with the product owner's clarified intent. Treat this decision as the override: prioritize the curriculum selector, lesson factory, lesson player, tutoring, assessment, and mastery loop. Keep PDF annotation work out of the critical path unless the owner explicitly requests it again.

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
