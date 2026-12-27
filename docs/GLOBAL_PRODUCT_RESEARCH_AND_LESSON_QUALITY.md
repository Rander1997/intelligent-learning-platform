# Global product research and Rander lesson quality workflow

**Research snapshot:** 27 December 2026  
**Scope:** curriculum-grounded lesson creation, AI-assisted question generation, teacher review, formative assessment, and spaced repetition.

This document translates public product documentation into implementation requirements. It does not claim that Rander already ships the proposed integrations, analytics, or persistence.

## Products studied

### Quizlet — connect understanding to practice

Public product material describes a conversational learning experience that can explain a concept and turn that interaction into flashcards and study modes. The product's strength is the short path from confusion to active recall. Its product direction emphasizes keeping explanation, study material creation, and practice in one flow.

Rander adaptation:
- Keep explanation, question drafting, and practice linked to the same lesson block.
- Each generated practice item must carry source-block and textbook citation lineage.
- A student who asks for clarification should be able to return to a question on the same concept without losing lesson context.

Reference: https://quizlet.com/blog/quizlets-new-conversational-experience

### Kahoot! — fast creation with explicit editorial responsibility

Kahoot documents AI-assisted creation from notes and files, question extraction, different generation modes, language and difficulty settings, and review/editing before adding generated questions. Its own help material warns that generated content can be inaccurate or biased and leaves responsibility for accuracy with the author. The product also documents PDF ingestion constraints (approximately 150 pages / 300k characters for the described question generator).

Rander adaptation:
- Keep fast draft generation, but make source traceability and answer evidence visible for every question.
- Offer a deliberate high-assurance review path rather than implying that a generated question is correct because it looks plausible.
- Chunk large books by page/section and process them with resumable jobs rather than relying on a single giant prompt.
- Keep question editing, evidence inspection, and approval in one workflow.

References:
- https://support.kahoot.com/hc/en-us/articles/40803785990675-How-to-generate-a-kahoot-with-AI
- https://support.kahoot.com/hc/en-us/articles/40988856361747-How-to-generate-Kahoot-questions-with-AI
- https://trust.kahoot.com/ai-powered-features-in-kahoot/

### Google Classroom — teacher feedback and work states

Google Classroom documents assignment status management, personalized feedback on multiple file types, reusable comment banks, and audio/video/screencast feedback.

Rander adaptation:
- Treat review as an explicit state machine, not a single "save" button.
- Keep reviewer identity, timestamp, notes, and approval separate from student attempt data.
- Reuse feedback templates while preserving per-student context.
- Later connect feedback to skill-level remediation, not just an overall grade.

Reference: https://support.google.com/edu/classroom/answer/16643267?hl=en

### Anki — durable review scheduling, with workload and sync trade-offs

Anki documents FSRS alongside SM-2, adjustable learning steps, media synchronization, and the possibility of large review workloads as new cards accumulate. Its sync documentation also describes safeguards and edge cases when multiple profiles share an account.

Rander adaptation:
- Add spaced repetition only after a concept/answer has a trustworthy source and a reliable skill mapping.
- Give students control over daily workload and show estimated review burden.
- Separate learning-stage mistakes from long-term retention scheduling.
- Make sync status, conflict resolution, and backups explicit before relying on cross-device review history.

References:
- https://faqs.ankiweb.net/what-spaced-repetition-algorithm
- https://docs.ankiweb.net/manual/deck-options
- https://github.com/ankitects/anki/blob/main/docs-site/manual/syncing.mdx

## Cross-product gaps and Rander's quality bar

| Common product strength | Risk or trade-off | Rander quality requirement |
|---|---|---|
| Fast AI question generation | Fluent output can still be inaccurate | Source citation, answer evidence, and human approval gates |
| Rich study modes | Activities can become detached from the exact lesson objective | Every activity links to a lesson block and measurable skill |
| PDF/document ingestion | Large or scanned files have extraction limits and OCR errors | Page-level extraction status, OCR confidence, review, resumable processing |
| Teacher grading and feedback | Feedback can become a grade-only workflow | Actionable misconception and skill-level feedback |
| Spaced repetition | Review workload can grow unexpectedly | Daily workload controls, transparent scheduling, and retention insights |
| Cross-device sync | Conflicts or media synchronization can surprise users | Visible sync state, conflict-safe revisions, and recoverable history |

## Product invariants

1. Official curriculum content is managed by platform administrators. Student uploads remain in a separate private workspace and never silently enter the official catalogue.
2. A generated explanation, question, example, answer key, or exercise must be grounded in the selected textbook lesson. External material may only be used as a clearly labelled analogy when explicitly allowed; it must not be represented as curriculum content.
3. Every generated question must point to a source block and a matching page/section citation from that same block.
4. Missing source, missing answer evidence, low-confidence OCR, ambiguous tables, duplicate prompts, or mismatched answer choices block approval.
5. AI-generated content remains a draft. A teacher's explicit approval is required before publication.
6. Publication is a separate transition after approval; neither generation nor review submission may publish content.
7. Subject engines remain specialized, but the lesson envelope and provenance contract remain subject-neutral.
8. The product must support all current and future school subjects, not only mathematics or English.
9. Student-facing learning should support accessible, responsive, low-bandwidth workflows and preserve work during interruptions.
10. No unsupported claim of AI correctness, OCR accuracy, sync completion, or successful build may be displayed.

## Implemented in this branch

- `lesson-evidence-review.ts`: deterministic report over lesson structure, textbook links, objectives, block IDs, citations, and question-to-block linkage.
- Question citation matching: every question citation must match the source block's source ID and page or section.
- Draft-to-review submission: only structurally complete, source-backed lessons can enter the teacher review queue.
- Teacher approval: requires the lesson to be in review, a reviewer identity, a valid timestamp, and a clean blocking-issue report.
- Publication: a separate transition that requires an approved lesson and recorded reviewer identity/time.
- Automated regression tests for source mismatch, missing evidence, duplicate block IDs, invalid transitions, and approval/publication gates.

## Not implemented yet

This is a pure domain module and test slice. It is not yet connected to the web UI, authentication/authorization, database transactions, immutable server-side audit logs, AI provider orchestration, official curriculum ingestion, or student analytics. Do not treat the in-memory return values as persisted approval records. Production implementation must enforce authorization and state transitions on the server and persist audit events transactionally.


## Community-reported friction signals (anecdotal, not prevalence estimates)

Public user discussions provide useful failure cases to design against, but Reddit threads are self-selected and should not be treated as statistically representative.

- Anki users describe media that appears missing or remains in a background-sync state, and confusion about whether a media sync has finished. Rander should show per-file/media sync progress, retryable failures, and a clear "safe to leave" completion state rather than a vague spinner. Examples: https://www.reddit.com/r/Anki/comments/1j2w8ld/ and https://www.reddit.com/r/Anki/comments/1reivp0
- Other Anki discussions describe long-running media checks, timeouts, and review history appearing inconsistent across devices. Rander should use revision-aware synchronization, explicit conflict detection, recoverable backups, and a visible last-confirmed-sync marker. Examples: https://www.reddit.com/r/Anki/comments/1e5mc40/ and https://www.reddit.com/r/Anki/comments/1unrm5y
- Teacher discussions distinguish game-like quizzes as useful consolidation but not a substitute for teaching; some teachers prefer teacher-authored questions to maintain quality. Rander should keep games optional and subordinate to the learning objective, and always allow teacher editing/approval. Example: https://www.reddit.com/r/TeachingUK/comments/1o89z20/

These signals reinforce a design principle: the platform must communicate uncertainty, progress, and failure states honestly. Never imply that a file is synced, a question is correct, or a learner has mastered a skill without sufficient evidence.


## Research refresh — December 27, 2026

The latest official product documentation reinforces three design choices:

- **Kahoot! AI question generation:** Kahoot! supports question generation from PDFs, URLs, slides, topics and other inputs, with controls for difficulty and generation depth. It presents suggested questions for review before insertion, and explicitly warns that AI-generated content can be inaccurate. Rander adopts the human-review step but raises the evidence bar: every generated question must resolve to the exact official textbook edition, page and lesson block. Topic/web generation is not treated as official curriculum evidence. Sources: https://support.kahoot.com/hc/en-us/articles/40803785990675-How-to-generate-a-kahoot-with-AI and https://support.kahoot.com/hc/en-us/articles/17152945038355-How-to-use-Kahoot-AI-tools
- **Google Classroom grading:** Classroom exposes work states such as To review, Assigned, Graded and Returned; supports reusable comment banks, inline comments, and audio/video/screencast feedback. Rander should preserve this useful teacher workflow while making feedback diagnostic: link each comment to the learner's objective, misconception, evidence and next action. Source: https://support.google.com/edu/classroom/answer/16643267?hl=en
- **Anki FSRS scheduling:** Anki exposes desired retention and explains the trade-off between higher recall probability and increased daily review workload. It also provides a simulator for estimating review counts and time. Rander should expose workload before changing review settings, keep the scheduler transparent, and avoid claiming FSRS-equivalent accuracy until a validated FSRS implementation and sufficient learner review history exist. Source: https://docs.ankiweb.net/manual/deck-options

### New Rander implementation: unified curriculum pipeline

apps/web/src/lib/curriculum-learning-pipeline.ts now composes the previously separate source-grounding, typed lesson, question-generation and lesson-review modules:

1. The selected subject, curriculum, grade, textbook edition and lesson must match the lesson metadata exactly.
2. Every cited source page must belong to a textbook linked to the lesson, and its edition and book role must match the citation.
3. Every lesson block must have a corresponding content unit with verbatim evidence from a reviewed official page.
4. Questions are generated from the lesson's typed blocks unless an explicit reviewed candidate set is supplied. Question evidence is checked against the same reviewed pages, and the editorial report independently checks question-to-block citation identity.
5. External material is permitted only as an explicitly labelled analogy; it cannot become a lesson block or assessed question.
6. Submission to the teacher review queue is refused if any scope, source, citation, verbatim-evidence or lesson-review gate fails.

This is still a deterministic domain boundary. It does not prove semantic entailment, replace teacher review, persist state, authorize users, or connect to a live AI provider/database/UI.


## Research refresh — learner practice and review workload

A second product review focused on what happens after a lesson is generated and studied:

- **Khanmigo teacher tools:** Khan Academy documents a teacher hub with 25+ activities, including lesson plans, exit tickets, rubrics, quizzes, assignment recommendations and a seven-day class snapshot. The strength is the breadth of the teacher workflow and progress context. The documented limitation is that direct classroom access for students is currently restricted to school/district implementations. Rander should combine the teacher workflow with direct student learning paths while preserving strict official-textbook provenance. Sources: https://support.khanacademy.org/hc/en-us/articles/14799047733645-What-teacher-tools-are-available-on-Khanmigo and https://www.khanmigo.ai/teachers
- **Quizlet practice tests:** Quizlet can turn uploaded notes, slides and readings into timed tests, supports multiple-choice and written formats, and provides feedback after submission. Its help documentation notes feature availability restrictions by subscription, language, age and subject. Rander's differentiator should be curriculum-scoped generation with page-level evidence, not just flexible uploads and formats. Sources: https://quizlet.com/features/ai-test-generator and https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests
- **Anki FSRS:** Anki makes desired retention and the review-load trade-off visible; its documentation warns that higher retention can rapidly increase daily workload. Rander should avoid overwhelming learners by planning sessions against a time budget and showing deferred due work. The new planner uses explicit per-activity time estimates and does not claim to implement FSRS. Source: https://docs.ankiweb.net/manual/deck-options

### New implementation: time-budgeted personal-PDF review sessions

Added `apps/web/src/lib/pdf-learning-review-plan.ts`:

1. Only valid, approved, due activities enter a session. Proposed or rejected activities never appear.
2. Learners can set a review time budget and a maximum activity count.
3. Default time estimates are explicit by activity type (multiple choice, short answer and flashcard), and can be overridden with validated bounds.
4. Overdue activities are prioritized first; ties use lapse count, lower ease factor and stable IDs.
5. The plan reports due/future/overdue counts, estimated time, remaining budget, deferred activity IDs and the next future due time.
6. The planner is pure and does not mutate activities or mark them reviewed. Actual review recording remains a separate operation.

The estimates are initial product heuristics, not measured timings or a psychometric scheduler. They should be calibrated against real learner interaction data before being treated as predictive.


### Cross-subject review sessions

The new `apps/web/src/lib/learning-review-session.ts` complements the personal-PDF activity planner by building one review session from the platform's existing evidence-derived skill progress across all subjects. It prioritizes skills flagged for human review, then older due reviews; supports a time budget, maximum skill count and per-subject duration estimates; and reports a subject breakdown, overdue count, deferred skills and next future review. It does not pull future reviews forward or modify learning attempts. This gives Rander a cross-curricular workload layer without pretending the current heuristic is FSRS or a calibrated prediction model.


Both planners also reject ambiguous duplicate identifiers from scheduling and expose their count rather than arbitrarily choosing one copy. This prevents a corrupted or merged queue from silently scheduling the same learning target twice.


## Research refresh — mastery pathways, practice access and workload

A current documentation review sharpened the product comparisons:

- **Khan Academy:** the student dashboard surfaces mastery and a due-date-sorted Learning Queue, including overdue assignments. Its Learning Paths recommendations are generated after an interim assessment and are currently documented for selected middle/high-school math and ELA grades, not every subject/grade. Rander should preserve the strong mastery-to-next-step loop while keeping the engine subject-neutral and curriculum/edition scoped. Sources: https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy and https://support.khanacademy.org/hc/en-us/articles/48645947195149-What-happens-after-students-take-the-Khan-Academy-Interim-Assessment-What-are-Learning-Paths
- **Quizlet:** Practice Tests can be generated from uploaded notes or flashcard sets, with question count, format and timer options; the official help page documents subject, language, subscription and age/region constraints. Its spaced-repetition study mode asks learners to rate recall, but the current help page says this mode is only available on the website. Rander should offer consistent multi-device access when its own product is connected, while grounding all official-curriculum questions in the approved textbook rather than treating arbitrary uploads as official curriculum. Sources: https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests and https://help.quizlet.com/hc/en-us/articles/48324742264077-Studying-with-Spaced-Repetition
- **Anki:** FSRS makes the desired-retention/workload trade-off explicit; its manual warns that review workload rises quickly above 90% and may become overwhelming above 97%. Rander's time-budgeted planner addresses workload visibility, but it remains a transparent heuristic and is not represented as a trained FSRS replacement. Source: https://docs.ankiweb.net/manual/deck-options
- **Google Classroom:** teacher grading supports status-based work queues, reusable comment banks, comments on student work, and audio/video/screencast feedback. Rander should adopt structured review states and rich feedback records while linking each teacher action to the relevant learning evidence. Source: https://support.google.com/edu/classroom/answer/16643267?hl=en

### New implementation: evidence-driven next learning steps

Added `apps/web/src/lib/learning-next-steps.ts`:

1. Converts each skill's validated progress and latest assessment into a small, explicit next action: teacher review, revisit the existing source lesson, guided practice, independent check, or due spaced review.
2. Teacher review takes precedence only when the current/latest assessment still requires human review. Historical review flags alone do not permanently block progress.
3. Reteaching recommendations use the latest incorrect attempt, not a historical error that the learner has since resolved.
4. Recommendations retain the existing lesson ID, exercise ID, attempt ID, curriculum and textbook edition. The engine does not invent lessons, examples, questions or answer keys.
5. Duplicate skill keys, invalid attempts and mismatched source scope fail closed.

### New implementation: unified learner study plan

Added `apps/web/src/lib/learner-study-plan.ts`, an orchestration boundary that filters attempts to the explicitly selected learner (and optional curriculum) before deriving progress, next steps and a cross-subject time-budgeted review session. It reports invalid evidence separately from valid attempts belonging to another learner or curriculum, so out-of-scope data is not misreported as corruption.


### Additional input-boundary hardening

The curriculum pipeline now validates the lesson envelope and required collections before reading nested curriculum fields. The editorial review report similarly rejects malformed lesson structures and malformed question/citation records as blocking findings rather than assuming generated JSON is trustworthy. This is important because AI output, imported curriculum metadata and browser-submitted review payloads must all be treated as untrusted input until validated.


The learner-study-plan boundary also excludes all copies of duplicated attempt IDs before mastery derivation. This prevents duplicate or replayed records from artificially satisfying independent-attempt and study-day thresholds.


Teacher approval now validates the decision object, question list, notes and timestamp type before accepting sign-off. The learner study-plan aggregator also rejects duplicate attempt IDs before mastery calculations, distinguishing duplicate, malformed and out-of-scope records.


The curriculum pipeline now validates question candidate records before inspecting their citations and handles malformed content-unit evidence as a blocking provenance issue. This closes a failure mode where untrusted AI/import payloads could crash the review path instead of being rejected cleanly.


## Research refresh — curriculum paths and mastery navigation

The latest official product documentation reinforces several useful patterns:

- **Khan Academy's 2026 student dashboard** combines a mastery snapshot with a due-date-sorted Learning Queue, including overdue work. Its current Learning Paths are generated from an interim assessment, require teacher approval, and are documented for selected middle/high-school math and ELA grade bands rather than every subject and curriculum. Rander adopts the visible mastery-to-next-action flow, but its path engine is subject-neutral and accepts explicit prerequisite relationships authored against the selected official curriculum and textbook edition. Sources: https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy and https://support.khanacademy.org/hc/en-us/articles/48645947195149-What-happens-after-students-take-the-Khan-Academy-Interim-Assessment-What-are-Learning-Paths
- **Khan Academy's Learning Queue** provides path and list views, but its own documentation says learners may choose assignments in any order. Rander's prerequisite graph makes the difference between a recommended order and a genuine pedagogical prerequisite explicit; it blocks only where the curriculum author has supplied prerequisite evidence. Source: https://support.khanacademy.org/hc/en-us/articles/38555649696397-How-is-a-student-s-learning-queue-organized-on-Khan-Academy-reimagined
- **Quizlet Practice Tests** allow learners to choose question count, type and timer from uploaded notes/sets, but official help documents access limits by subscription, language, subject and age/region. Its spaced repetition is currently documented as website-only. Rander should retain its own curriculum-source gate and make study planning consistent across clients once the UI is connected. Sources: https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests and https://help.quizlet.com/hc/en-us/articles/48324742264077-Studying-with-Spaced-Repetition
- **Anki FSRS** makes the retention/workload trade-off visible: the manual warns that workload rises quickly above 90% desired retention and can become overwhelming above 97%. Rander's bounded review sessions keep time budgets explicit; the current planner remains a transparent heuristic, not an FSRS implementation. Source: https://docs.ankiweb.net/manual/deck-options

### New implementation: curriculum-authored prerequisite learning paths

Added `apps/web/src/lib/curriculum-learning-path.ts` and connected it to `learner-study-plan.ts`.

- Accepts only explicit curriculum-owned skill keys, lesson IDs, textbook editions, order and prerequisite keys. It does not infer or invent prerequisite relationships.
- Unlocks a downstream skill only when every declared prerequisite has mastered evidence; provisional or assisted success is not enough.
- Preserves an in-progress skill as the next lesson ahead of unopened later lessons.
- Matches progress only when skill, subject, curriculum and textbook edition all match.
- Filters to the explicitly selected curriculum when the learner plan supplies one.
- Rejects duplicate skill keys, unknown prerequisites and cyclic graphs; invalid graph data is reported as blocked, not silently treated as an empty course.
- Returns the existing official lesson ID and title supplied by the curriculum catalogue; no lesson text, exercise, example or answer key is generated by this planner.

This design borrows the strongest parts of guided mastery paths while avoiding the assumption that one universal skill sequence fits every subject, edition or national curriculum.


### Community feedback signals — interpreted cautiously

A sample of public learner discussions is not a representative survey, but it highlights recurring usability risks worth designing against:

- Anki learners describe review backlogs that consume hours, rising daily queues, and uncertainty about how to reduce workload without losing prior progress. This aligns with Anki's own documented retention/workload trade-off. Rander therefore keeps due work visible while enforcing an explicit time budget, reporting deferred work, and leaving mastery evidence unchanged when a session is merely planned. Examples: https://www.reddit.com/r/medicalschoolanki/comments/1t4hr6l/how_many_due_cards_do_you_do_in_a_day_please_tell/ and https://www.reddit.com/r/Anki/comments/1kk8c6b/fsrs_daily_reviews_inevitably_increasing/
- Learners also report fatigue and anxiety around large backlogs, particularly near exams. The product implication is not to hide overdue work, but to show a realistic bounded session, explain what was deferred, and never punish the learner by erasing progress. Example: https://www.reddit.com/r/Anki/comments/1t9fcot/burned_out_from_anki_reviews_before_exams/
- These anecdotes should guide product hypotheses and usability tests, not be presented as statistically proven rates of dissatisfaction.

The new prerequisite path complements the bounded queue: it distinguishes a pedagogical prerequisite from a merely recommended ordering, and avoids presenting downstream lessons as ready when their curriculum-defined prerequisites are not mastered.
