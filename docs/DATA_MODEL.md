# Initial Data Model

This is a logical model for planning. It is not a finalized migration or database schema.

## Curriculum hierarchy

- **Country**: ISO-like country identifier and display names.
- **EducationSystem**: national, regional, or institutional system.
- **Language**: language code, script, and locale.
- **EducationalStage**: stage name and ordering within an education system.
- **Grade**: grade/year within a stage.
- **Subject**: localized subject identity.
- **Curriculum**: country + education system + language + academic structure.
- **Textbook**: title, subject, grade, publisher/owner, rights metadata.
- **TextbookEdition**: edition, academic year, publication date, source file, checksum, status.
- **Chapter / Lesson**: ordered hierarchy within an edition.
- **LearningObjective**: observable objective linked to lesson and curriculum context.

## Source and ingestion

- **SourceFile**: immutable original file metadata and storage key.
- **SourcePage**: page number, rendered asset, extraction status.
- **ExtractedBlock**: text/table/image/equation, page, region, confidence, extraction method.
- **IngestionJob**: state, progress, retries, warnings, timestamps.
- **SourceReference**: link from generated content to source page/block.

## Lesson content

- **LessonVersion**: draft/review/approved/published version and authoring metadata.
- **LessonBlock**: ordered typed block (explanation, definition, example, diagram, whiteboard, question, summary).
- **ObjectiveBlockLink**: relation between a block and one or more objectives.
- **GenerationRun**: provider/model/version, prompt-template version, cost, duration, input/output references.
- **Review**: reviewer, decision, comments, timestamps.
- **Publication**: immutable published version and availability state.

## Media

- **MediaAsset**: storage key, media type, MIME type, dimensions/duration, checksum, rights, accessibility metadata.
- **NarrationSegment**: text, audio asset, voice/language, order, timing metadata.
- **TimingCue**: sentence/word offset and timestamp where available.
- **TeacherCharacterAsset**: character version, pose, expression, animation/gesture asset.

## Learning and tutoring

- **LearnerProfile**: minimal account and learning preferences; avoid unnecessary sensitive data.
- **Enrollment**: learner and curriculum/course access.
- **Assessment**: objective-linked question set.
- **Question**: prompt, options, answer key, explanation, difficulty, objective links, provenance.
- **Attempt**: learner response, correctness, hints, timestamp, assessment version.
- **ObjectiveEvidence**: evidence events and estimated mastery state.
- **RevisionSchedule**: next review date and interval state.
- **TutorSession / TutorMessage**: context, messages, citations, safety metadata, retention policy.

## Governance

Every source-derived or AI-generated content item should carry provenance and version metadata. Student data should be isolated by authorization scope. Administrative actions and publication changes should be auditable.

## Important modeling rules

1. Do not identify a textbook only by title; editions and academic years matter.
2. Do not store only flattened lesson text; preserve typed blocks and source links.
3. Keep generated drafts separate from approved published versions.
4. Track learner evidence by objective, not only by course completion.
5. Make curriculum labels localizable; do not hardcode country-specific grade assumptions.
6. Store large files in object storage, not as database blobs.
