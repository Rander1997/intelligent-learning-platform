# Strategic Blueprint

## 1. Product vision and positioning

**Product category:** Curriculum-grounded intelligent learning platform.

**Promise:** Upload or select an official textbook and turn it into a complete learning journey in which a student can understand, practice, ask questions, receive feedback, and revisit weak concepts.

**Initial market:** Iraqi school curricula, with expansion to other Arab and international curricula after the ingestion, localization, and quality workflows are proven.

**Differentiation:** The product combines source-linked curriculum content, subject-specific teaching strategies, synchronized multimedia lessons, interactive tutoring, and evidence-based personalization. A consistent teacher character is the interface and personality—not the source of educational truth.

## 2. Target users and jobs to be done

- **Student:** Understand a lesson, practice it, ask questions without embarrassment, and know what to revise.
- **Parent/guardian:** Understand progress and areas needing support without intrusive surveillance.
- **Teacher/editor:** Review and improve lesson drafts, confirm curriculum alignment, and identify common misconceptions.
- **Curriculum administrator:** Manage countries, editions, textbooks, content versions, approvals, and publishing.
- **Platform operator:** Monitor reliability, safety, quality, usage, and production cost.

## 3. Product pillars

1. Curriculum library and version management.
2. AI Lesson Factory for textbook ingestion and lesson drafting.
3. Educational explanation engine with subject-specific strategies.
4. Student lesson player with synchronized text/audio and interactive visuals.
5. Curriculum-aware AI tutor.
6. Assessment and personalized revision.
7. Admin/editorial quality-control workspace.
8. Consistent virtual teacher and media system.
9. Analytics, safety, accessibility, and offline delivery.

## 4. Learning methodology

Every lesson begins with explicit learning objectives and prerequisite knowledge. It then uses an appropriate combination of explanation, worked examples, visual representation, guided practice, retrieval practice, feedback, and spaced review.

The platform must distinguish:
- Official textbook content.
- Faithful paraphrase or explanation of that content.
- Supplementary examples and analogies.
- AI-generated hypotheses or uncertain material, which must not be presented as official fact.

A lesson is not complete merely because the student watched it. Mastery requires evidence from answers or tasks aligned to the learning objectives.

## 5. Standard lesson structure

A lesson may contain:
1. Curriculum identity and source references.
2. Learning objectives and prerequisites.
3. Short orientation and relevance.
4. Core explanation, divided into sections.
5. Definitions, rules, formulas, or key facts.
6. Worked examples or demonstrations.
7. Visuals, diagrams, timelines, maps, or whiteboard steps as appropriate.
8. Misconceptions and corrective explanations.
9. Guided practice with feedback.
10. Independent formative assessment.
11. Summary and key takeaways.
12. Revision prompts and links to prerequisites/next lessons.

Not every subject uses every block. The teaching engine chooses blocks based on subject, concept type, age/grade, and objective.

## 6. Subject-specific teaching strategies

| Subject | Preferred instructional patterns |
|---|---|
| Mathematics | Worked solutions, step validation, equations, geometry, visual fractions, progressive practice |
| Physics | Motion/force diagrams, conceptual models, simulations where useful, real-world experiments |
| Chemistry | Molecular representations, reaction demonstrations, equation balancing, safe virtual lab activities |
| Biology | Labeled diagrams, structures and processes, system relationships, process animations |
| Arabic | Grammar, parsing/I'rab, morphology, vocabulary, reading comprehension |
| History | Narratives, timelines, maps, cause-and-effect, source context |
| Geography | Maps, climate and landform visualizations, spatial comparisons |
| English/languages | Vocabulary, pronunciation, listening, grammar, dialogue, speaking practice |

The platform should add subject templates through configuration and reusable content blocks, not a separate hardcoded application for every subject.

## 7. AI Lesson Factory

The production pipeline is: upload → extraction/OCR → structural analysis → curriculum mapping → objective extraction → lesson planning → content generation → visual/audio production → automated validation → human review → approval → publication.

Every generated block should retain references to source pages and, where feasible, source regions. The system should preserve the original source and generated versions so reviewers can compare them.

## 8. Virtual teacher and character strategy

The teacher provides continuity, gestures, emotional tone, and lesson navigation. It must not be coupled to the reasoning model or lesson data.

MVP: a consistent original 2D/limited-motion character with a small set of reusable poses, expressions, and gestures. Later: lip synchronization, richer animation, and real-time interaction if they improve learning and are economically justified.

The named Stewie Griffin concept requires licensing. In the absence of explicit rights, use an original character with independent visual design, voice, name, and personality.

## 9. Synchronized narration and text

Store narration as short section/paragraph segments. Each segment contains text, audio asset reference, duration, language/voice metadata, and word/sentence timing where supported. The player supports play/pause, speed, replay, section navigation, text sizing, captions, and automatic progress saving.

Do not require word-level synchronization for launch if reliable sentence-level timing is achievable first.

## 10. Student experience

The student journey: choose curriculum → select grade/subject → open course → study a lesson → interact with explanation → answer questions → receive feedback → see progress → follow revision plan.

Prioritize responsive web/tablet/phone layouts. Low-bandwidth behavior includes compressed media, progressive loading, resumable downloads, and text-first fallback.

## 11. Admin and editorial workspace

Administrators manage curriculum metadata and source files. Editors review generated explanations, visuals, questions, citations, and narration. Review states should include draft, needs revision, approved, published, archived. Every revision records author, timestamp, source version, and change summary.

## 12. Technical architecture

Use a modular monolith initially, with distinct modules for identity, curriculum, ingestion, lesson authoring, media, tutoring, assessment, progress, and administration. Separate background workers handle expensive and retryable jobs such as OCR, generation, transcription/timing, and media processing.

See [System Architecture](SYSTEM_ARCHITECTURE.md).

## 13. Data architecture

Core entities include curriculum, education system, grade, subject, textbook edition, source file, page, chapter, lesson, objective, lesson block, source citation, media asset, assessment item, attempt, learner progress, review, and publication version.

See [Data Model](DATA_MODEL.md).

## 14. AI model and service strategy

Use provider adapters rather than binding the product to one model vendor. Evaluate models on Arabic quality (including Iraqi curriculum terminology), factuality, structured output reliability, latency, cost, privacy terms, and tool support.

Candidate capabilities: OCR/document understanding, text generation, embeddings/search, text-to-speech, speech alignment, image/diagram generation, and tutoring. The project brief mentions Gemini as one possible narration option; it is not a fixed dependency.

## 15. Production workflow and quality assurance

Automated checks should cover schema validity, source coverage, missing sections, unsupported claims, duplicate questions, answer-key consistency, language quality, media availability, and audio/text alignment. Human reviewers approve sensitive, complex, or low-confidence content.

Track correction rate, reviewer time, source coverage, factual issue rate, student assessment outcomes, and generation cost per approved lesson.

## 16. MVP roadmap

1. Product and curriculum discovery; choose one textbook and representative lessons.
2. Build ingestion and source traceability.
3. Build lesson authoring schema and editor review workflow.
4. Produce text-first lessons and question sets.
5. Deliver student player with basic synchronized narration.
6. Add contextual tutoring with source-grounded retrieval.
7. Add learning progress and revision recommendations.
8. Pilot with real students/teachers; iterate based on learning evidence.

Detailed gates are in [MVP Roadmap](MVP_ROADMAP.md).

## 17. Operational cost model

Do not invent a single budget before workload and provider selection are known. Model costs per textbook page, OCR page, generated lesson, audio minute, stored media GB-month, tutor request, active learner, and bandwidth GB. Track both generation cost and human-review labor. Apply quotas, caching, batch jobs, and regeneration controls.

## 18. Monetization

Potential models: free foundational access, affordable student subscription, family plans, premium tutoring/revision, school/institution licenses, and partnerships. Validate affordability and payment behavior in Iraq before choosing prices. Keep core learning access usable on low-cost devices and constrained networks.

## 19. Global expansion

Add a country/curriculum only after its metadata, textbook rights, terminology, academic structure, language QA, and editorial workflow are supported. Do not assume curricula share the same grade or subject structures.

## 20. Five-to-fifteen-year technology roadmap

**Buildable now:** structured AI content generation, OCR, retrieval, TTS, synchronized captions, interactive web lessons, basic 2D character animation, analytics, and adaptive practice.

**Later/experimental:** high-fidelity real-time animated teachers, immersive 3D classrooms, AR/VR labs, complex simulations, wearable interfaces, and fully autonomous multimodal instruction. Invest only when user research and learning outcomes justify cost.

## 21. Risks and mitigations

- Curriculum hallucination → source grounding, citations, automated checks, human approval.
- Copyright infringement → rights register, licensing review, original character/assets.
- Child privacy and safety → data minimization, age-appropriate design, access controls, retention policies.
- High inference/media cost → usage budgets, caching, batch generation, model routing.
- Poor Arabic or dialect quality → curriculum glossary, expert review, localized evaluation sets.
- Low bandwidth → text-first fallback, compressed assets, resumable offline packages.
- Overengineering → modular monolith and staged roadmap.
- Engagement without learning → objective-aligned assessment and mastery metrics.

## 22. Competitive differentiation and success metrics

The defensible value is the combination of verified curriculum mapping, high-quality Arabic teaching content, source traceability, review operations, and learner outcome data—not simply a chatbot or animated avatar.

North-star measure: **learning objectives mastered per active learner**, measured through valid assessment evidence. Supporting metrics: lesson completion, delayed retention, question quality, source coverage, error/correction rate, tutor helpfulness, accessibility, latency, and cost per mastered objective.


## 23. Complete-book library and student study workspace

The student product also provides a complete-book reader and a private annotation workspace. These complement, rather than replace, the AI lesson journey.

- Model the Student Book and Activity Book as distinct, linked sources for each subject/grade/edition. The Student Book grounds explanations; the Activity Book supplies related practice.
- Display complete books with high-quality rendering, navigation, zoom, and search where text extraction permits.
- Preserve original PDFs. Quality improvement (deskew, crop/dewarp, denoise, contrast, upscaling, sharpening, OCR) produces separate derivatives with review and comparison; it must not invent missing details or silently alter source content.
- Allow students to import private PDFs or annotate eligible platform books using editable pen/highlighter/eraser/text/shape/image overlays, notebooks, blank pages, autosave, and export.
- Separate official curriculum assets, enhanced derivatives, student-owned files, student annotations, and AI-generated lessons in storage, permissions, rights, and retention policies.

Detailed requirements and staged delivery are defined in [Book Library and Study Workspace](BOOK_LIBRARY_AND_STUDY_WORKSPACE.md).
