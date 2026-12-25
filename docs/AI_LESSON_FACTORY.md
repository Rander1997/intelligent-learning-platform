# AI Lesson Factory

## Goal

Convert official textbook editions into reviewable, source-traceable lesson assets at scale without sacrificing accuracy or pedagogical quality.

## Pipeline

### 1. Intake and rights
Capture country, education system, stage, grade, subject, language, edition, academic year, source owner, permission/rights status, and uploader. Validate file signature, size, malware status, and checksum. Preserve the original file unchanged.

### 2. Extraction
Extract native PDF text, page images, embedded images, tables, equations, and headings. Detect scanned pages and route them through OCR. Keep page numbers and bounding boxes where possible. Store OCR confidence and extraction warnings.

### 3. Curriculum structure
Detect book, chapter, unit, lesson, section, definition, formula, example, exercise, caption, and glossary terms. Human correction must be possible when parsing is uncertain.

### 4. Curriculum intelligence
Propose learning objectives, prerequisites, key concepts, essential definitions, formulas, examples, exam-relevant information, and concept relationships. Every extracted item retains source references.

### 5. Lesson planning
Classify subject and concept types. Choose relevant teaching patterns and propose a lesson outline. Do not generate one generic lesson template for all subjects.

### 6. Content generation
Generate explanations, examples, worked steps, misconceptions, questions, summaries, and revision material as structured blocks. Require source references for textbook-derived claims. Supplementary explanations must be labeled.

### 7. Visual production
Create diagrams, illustrations, comparison tables, mind maps, and whiteboard sequences only where they improve comprehension. Visuals need captions, alt text, and source/creation metadata. Avoid unverified scientific or historical imagery.

### 8. Audio production
Generate narration in short segments. Store voice, language, pronunciation settings, timestamps, and asset versions. Allow one segment to be regenerated without rebuilding the whole lesson.

### 9. Assembly
Combine text, audio, visuals, interactive tasks, captions, and metadata into a versioned lesson package.

### 10. Automated quality assurance
Check schema validity, source coverage, unsupported statements, terminology, completeness, duplicate questions, answer keys, reading level, media availability, pronunciation, and timing alignment. Route low-confidence output to human review.

### 11. Editorial review
Reviewers compare lesson blocks against the original page references, edit content, approve or request revisions, and record reasons. Sensitive/complex topics require designated review.

### 12. Publication
Publish immutable approved versions. A new source edition or content change creates a new version and identifies affected lessons. Support rollback and unpublishing.

## Data contract for a lesson block

A block should include:
- Stable block ID and block type.
- Display order and section.
- Text/content payload.
- Learning objective IDs.
- Source references (document, edition, page, optional region).
- Content provenance: official excerpt, faithful explanation, supplementary, generated visual, or generated audio.
- Generation model/provider metadata where applicable.
- Review status and reviewer notes.
- Media asset references and accessibility text.

## Quality gates

**Gate A — extraction:** page coverage and OCR confidence are acceptable; missing pages are flagged.

**Gate B — curriculum mapping:** chapter/lesson boundaries and objective links are reviewable.

**Gate C — content:** source coverage is complete; unsupported claims are absent or clearly marked; required terminology is preserved.

**Gate D — media:** visuals are relevant and accurate; audio is intelligible; timing is usable.

**Gate E — publication:** human approval, version metadata, rights checks, and accessibility checks are complete.

## Scale and cost controls

- Queue page-level and lesson-level jobs with retries and idempotency.
- Cache deterministic extraction and embeddings by source checksum.
- Reuse approved media when licensing and context permit.
- Route simple tasks to lower-cost models and complex tasks to stronger models.
- Set per-book and per-lesson budgets.
- Require explicit approval before expensive full-book regeneration.
- Track cost per page, generated lesson, approved lesson, and published lesson.

## Failure handling

A failed OCR page should not silently disappear. A failed audio segment should not invalidate approved text. Generation should be resumable from the last successful stage. Preserve intermediate outputs and error reports for diagnosis.


## Current prototype boundary: local extraction

The first intake prototype is available at `/admin/ingest`. It uses PDF.js in the browser to extract the native text layer and preserve page numbers, then offers a draft JSON export for review. This is a local, temporary workflow only: it does not upload or persist the PDF, and it does not perform OCR on scanned pages.

The candidate heading list is heuristic and must not be treated as an authoritative table of contents. Before lesson generation, the next stages must add OCR/image analysis for scanned pages, human-correctable unit/lesson mapping, persistent source storage, rights and authorization controls, and source-grounded generation with page citations.
