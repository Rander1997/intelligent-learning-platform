# System Architecture

## Architectural principles

- Start with a modular monolith and background workers.
- Separate curriculum truth, generated teaching content, and learner evidence.
- Keep AI providers behind replaceable adapters.
- Make long-running generation jobs asynchronous, observable, retryable, and idempotent.
- Store immutable source versions and versioned lesson publications.
- Enforce authorization at the API and data layers.
- Design for low-bandwidth clients and progressive media loading.

## Logical components

```text
Student Web / Tablet / Mobile Web       Admin & Editorial Web
                 |                                |
                 +------------ API ---------------+
                              |
       +---------------- Modular Application ----------------+
       | Identity & Roles | Curriculum Registry | Library     |
       | Lesson Authoring | Publishing          | Assessment  |
       | Tutoring         | Learner Progress    | Analytics   |
       +----------------------+-------------------------------+
                              |
                 Job Queue / Background Workers
                              |
  +---------------------------+-------------------------------+
  | PDF/OCR | Curriculum Parser | Lesson Generation | QA       |
  | TTS/Timing | Visual Assets | Search Indexing | Packaging   |
  +---------------------------+-------------------------------+
                              |
       Relational DB | Object Storage | Search/Vector Index
                              |
       Model Providers / OCR / TTS / Media Processing
```

## Suggested implementation stack (provisional)

| Layer | Candidate | Reason / caveat |
|---|---|---|
| Web client | Next.js + TypeScript | Responsive student and admin experiences; validate team familiarity |
| UI | Accessible component system + design tokens | Consistency and maintainability |
| API | TypeScript service (e.g. NestJS) | Typed domain modules and validation |
| Database | PostgreSQL | Relational curriculum, workflow, and learner data |
| ORM | Prisma or Drizzle | Choose one after a small schema spike |
| Queue | Redis-backed queue (e.g. BullMQ) | Retryable background jobs; avoid queueing synchronous requests |
| Object storage | S3-compatible storage | PDFs, audio, images, generated packages |
| Search | PostgreSQL full-text initially; vector extension when needed | Avoid premature separate search infrastructure |
| Observability | OpenTelemetry-compatible logs, metrics, traces | Monitor jobs, latency, cost, and failures |
| Deployment | Container-based managed platform | Keep operations small until usage validates scale |

These are recommendations, not existing dependencies or deployed services. Final selection depends on cost, availability in target regions, data handling terms, and team capability.

## Domain modules

### Identity and access
Accounts, roles, guardian/teacher relationships where required, sessions, and permissions. Student access must be separated from editorial/admin access.

### Curriculum registry
Country, education system, language, educational stage, grade, subject, academic year, textbook edition, chapters, lessons, and learning objectives.

### Source library
Original files, checksums, page renderings, extracted text, OCR confidence, page-level references, and rights/usage metadata.

### Lesson authoring
Structured lesson documents, blocks, questions, source links, generation runs, editorial comments, and revisions.

### Media
Image/diagram assets, narration segments, captions/timing, formats, storage metadata, and processing state.

### Tutoring
Lesson-context retrieval, conversation state, question classification, answer generation, safety checks, and source citations.

### Assessment and progress
Question banks, attempts, objective-level evidence, misconceptions, mastery estimates, and revision scheduling.

### Publishing
Approval state, immutable published versions, visibility rules, and rollback.

## Key workflows

### Textbook ingestion
1. Create upload record and verify file type/size.
2. Store immutable original and checksum.
3. Extract embedded text and images.
4. Detect scanned pages and run OCR where needed.
5. Parse structure and preserve page/region provenance.
6. Flag low-confidence pages for manual correction.
7. Create a versioned curriculum source record.

### Lesson generation
1. Select source range and curriculum metadata.
2. Retrieve relevant source passages.
3. Extract objectives and key concepts.
4. Create a subject-aware lesson plan.
5. Generate structured content with citations.
6. Validate schema, coverage, and unsupported claims.
7. Generate optional visuals and narration.
8. Submit draft to editorial review.

### Student tutoring
1. Resolve active curriculum and lesson context.
2. Retrieve only authorized source and approved lesson material.
3. Generate answer with distinction between official content and supplementary explanation.
4. Attach relevant source references.
5. Run safety and uncertainty checks.
6. Record minimal interaction metadata needed for quality and progress.

## API boundary examples

These are conceptual endpoints, not implemented routes:

- `POST /v1/admin/textbooks`
- `POST /v1/admin/textbooks/{id}/ingestion-jobs`
- `GET /v1/curricula`
- `GET /v1/lessons/{id}`
- `POST /v1/lessons/{id}/generation-jobs`
- `POST /v1/lessons/{id}/reviews`
- `POST /v1/lessons/{id}/publish`
- `POST /v1/tutor/sessions`
- `POST /v1/tutor/sessions/{id}/messages`
- `POST /v1/assessments/{id}/attempts`
- `GET /v1/learners/me/progress`

## Reliability and security

- Use signed, short-lived upload/download URLs.
- Validate file signatures, not only extensions.
- Apply rate limits and per-user/provider budgets.
- Keep secrets in a secret manager; never commit API keys.
- Encrypt traffic and storage; define backup and restore tests.
- Use least-privilege service identities.
- Log administrative changes and publication events.
- Avoid logging raw student prompts or source documents by default.
- Use idempotency keys for expensive jobs and payment-like operations.
- Define retention/deletion rules before collecting student data.

## Scalability path

Scale stateless web/API replicas first; scale workers by queue depth and job type. Split a module into a separate service only when independent scaling, reliability, deployment ownership, or security boundaries justify the operational cost.


## Book library and study workspace domains

Add three explicit domain areas alongside the lesson factory:

- **Book catalogue:** curriculum hierarchy and distinct book roles/editions. A Student Book and its Activity Book are separate records linked by curriculum context and relationship metadata.
- **Book reader and enhancement:** immutable original PDF, page extraction/render derivatives, enhancement versions, OCR text, page index, and quality-review state. Rendering and enhancement must never overwrite the source file.
- **Study workspace:** private imported documents, notebooks, pages, and editable annotation overlays. Overlay records are tied to document version and page coordinate space; the original PDF remains unchanged.

### Additional conceptual endpoints (not implemented)

- `GET /v1/books/{id}`
- `GET /v1/books/{id}/pages/{pageNumber}`
- `POST /v1/admin/books/{id}/enhancement-jobs`
- `POST /v1/me/study-documents`
- `GET /v1/me/notebooks/{id}`
- `PUT /v1/me/notebooks/{id}/pages/{pageId}/annotations`
- `POST /v1/me/study-documents/{id}/exports`

### Data and access boundaries

Official source files, approved enhanced derivatives, student-imported PDFs, student annotations, and generated lessons require separate ownership/provenance and authorization rules. Student uploads are private by default and must never enter the public curriculum catalogue automatically. Cloud sync requires transparent disclosure and appropriate user consent. Rights metadata gates public display, redistribution, and download.
