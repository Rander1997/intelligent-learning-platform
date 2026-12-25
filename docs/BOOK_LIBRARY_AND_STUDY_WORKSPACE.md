# Book Library, Quality Enhancement, and Study Workspace

## Product intent

The platform has three connected student-facing capabilities:
1. **Smart lessons:** turn curriculum sources into structured explanations, summaries, examples, practice, and assessments.
2. **Book library:** let students browse and read complete textbooks at the best faithful quality available.
3. **Study workspace:** let students annotate imported or platform-provided PDFs with a notebook experience inspired by established note-taking apps.

These are complementary workflows. A student can learn a topic through a generated lesson, open the corresponding original book pages for reference, and write personal notes in the study workspace.

## 1. Curriculum and book catalogue

The catalogue hierarchy is data-driven:
Country → education system → stage → grade → academic year → subject → book type → edition → units/chapters → lessons.

A subject may have multiple related books. For example, English can have a Student Book and an Activity Book; Mathematics can have its course book and activity/workbook. Model each as a distinct book record with an explicit relationship, not as interchangeable files.

Every book record should retain title, subject, grade, book role/type, edition, academic year, language, publisher/source, rights status, file version, and publication status. Unit and lesson ordering must match the source curriculum.

## 2. Smart lesson generation

The Student Book (or primary course book) is the main source for lesson concepts and explanations. The Activity Book is a linked source for exercises and application tasks. The factory should:
- identify the exact unit and lesson in the source;
- preserve the source's topic, terminology, sequence, rules, and examples;
- produce an understandable explanation, organized notes, key points, and a concise revision summary;
- create practice and quiz items grounded in the lesson and linked activity-book exercises;
- distinguish faithful explanations from supplementary examples;
- attach source book, edition, page, and lesson references to generated blocks;
- flag missing, unreadable, ambiguous, or low-confidence source material instead of inventing it.

Generated material remains a draft until it passes validation and the required editorial approval.

## 3. Complete-book reader

The reader is a separate capability from lesson generation. It displays the complete book and supports:
- page navigation, thumbnails/table of contents, zoom, fit-to-width/page, and search when text is available;
- crisp rendering at multiple zoom levels, progressive page loading, and page caching;
- page rotation and accessible text where extraction is reliable;
- original-file download when rights and permissions allow.

The reader must not silently rewrite or replace the original source. Keep the immutable original PDF and create separate derived page images/renders and enhancement versions.

## 4. Scan and image quality enhancement

When an uploaded source is medium or low quality, an enhancement pipeline may improve readability through:
- deskewing and page-boundary detection;
- cropping, dewarping, and perspective correction;
- denoising, background cleanup, contrast and levels adjustment;
- resolution-aware upscaling and careful sharpening;
- OCR as a separate text-extraction layer, not as a replacement for the page image.

Preserve diagrams, symbols, Arabic shaping, punctuation, mathematical notation, colors, and page layout. Keep the original beside every enhanced derivative, label enhanced copies clearly, and allow comparison or reverting to the original. Do not claim to restore detail that is absent from the source; uncertain or damaged regions must be flagged. Human quality review is required before an enhanced edition becomes the default public copy.

## 5. Student study workspace

Students may open an eligible platform book or import their own PDF into a private study workspace. The workspace should support:
- pen, highlighter, eraser, lasso/selection, undo/redo;
- typed text, shapes, images, sticky notes, and blank pages;
- notebooks, folders, page organization, bookmarks, and search;
- Apple Pencil/stylus pressure and palm rejection where supported by the device/browser;
- autosave, recovery, export/print, and optional flattened or editable PDF export;
- responsive touch, mouse, keyboard, and stylus interaction.

Annotations should be stored as editable overlay data associated with document identity, page index, coordinate space, and tool properties. Do not permanently modify the original PDF. Keep the imported student's documents private and isolated from the public curriculum catalogue.

## 6. Storage, privacy, and rights

Separate:
- official curriculum source files and approved derivatives;
- student-imported PDFs;
- student annotations/notebooks;
- AI-generated lesson content and its provenance.

Use private storage, per-user authorization, encryption, quotas, deletion/export controls, and clear retention policies. Student uploads must not become public curriculum assets by default. Cloud sync is opt-in and disclosed; local-only drafts should be clearly identified. Check copyright and permission status before distributing, enhancing, or enabling downloads of platform-hosted textbooks.

## 7. Delivery sequence

1. Define curriculum/book metadata and the Student Book ↔ Activity Book relationship.
2. Build admin ingestion and extraction with page provenance and rights metadata.
3. Build lesson factory output for a single unit/lesson and its linked activity exercises.
4. Build complete-book reader for approved PDFs.
5. Add quality-enhancement derivatives and review/compare controls.
6. Build the study workspace with persistent editable annotation overlays.
7. Add cross-links: lesson ↔ source pages ↔ activity exercises ↔ student notes.

Do not present a placeholder upload button as a working cloud feature. Deliver each capability only after its storage, permissions, and persistence behavior exist.
