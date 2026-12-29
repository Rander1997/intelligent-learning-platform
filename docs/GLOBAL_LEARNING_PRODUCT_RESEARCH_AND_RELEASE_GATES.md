# Global Learning Product Research and Rander Implementation Decisions

Updated: 2026-12-29

## Purpose

Translate proven patterns from established learning products into Rander-specific product and engineering decisions. This is not a feature-copy list. Rander's differentiator is a curriculum-owner-controlled library whose explanations, examples, exercises, questions, answer keys and feedback remain traceable to the exact selected textbook lesson and edition.

## Research observations

### Khan Academy / Khanmigo

Public product materials describe a tutor that prompts learners to think rather than immediately supplying answers, keeps help contextual to the lesson, and offers hints and stepwise reasoning. Teacher-facing materials include class snapshots, assignment recommendations, lesson planning, exit tickets, rubrics and student-work summaries.

Rander decision:
- Make the default learner help mode diagnostic and Socratic: ask what the learner tried, offer a bounded hint, then a guided step, and reveal a worked solution only when the learning flow permits it.
- Every hint and explanation shown during official curriculum study must carry the selected lesson scope and source evidence.
- Build teacher review and class-level insight from verified learner attempts, not from unverified AI-generated labels.
- Keep assessment mode separate from tutoring mode so assistance cannot silently contaminate a scored attempt.

Sources: https://www.khanmigo.ai/learners ; https://support.khanacademy.org/hc/en-us/articles/14799047733645-What-teacher-tools-are-available-on-Khanmigo ; https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy

### Duolingo

Duolingo describes personalized mistake explanations that use the learner's actual error, and conversation practice followed by feedback on accuracy and complexity. It has also made its Explain My Answer feature free for learners in supported courses.

Rander decision:
- Feedback must explain the specific misconception visible in the submitted response, not display a generic correctness message.
- Separate the feedback into: what was correct, the exact point of divergence, the textbook evidence/rule, and one next action.
- Support short, repeated retrieval practice and spaced review, but only draw assessed material from the selected official curriculum.
- Treat spoken conversation/roleplay as a future subject-specific mode, not a generic feature bolted onto every curriculum.

Sources: https://blog.duolingo.com/explain-my-answer-now-free/ ; https://blog.duolingo.com/duolingo-max/

### OECD Digital Education Outlook 2026

The OECD review highlights hallucination and false-premise risks in dialogue-based AI tutoring, including the possibility that learners reproduce AI-introduced errors. It discusses grounding in trusted corpora and fairness gaps across languages and dialects.

Rander decision:
- Provenance checks are necessary but not sufficient: a verbatim citation proves that evidence exists, not that the generated claim is entailed by it.
- Keep deterministic source validation, semantic review, teacher approval and publication as distinct gates.
- For Arabic and Iraqi curriculum material, test dialect, spelling, OCR noise, mixed Arabic/English, mathematical notation and right-to-left layout independently.
- When evidence is insufficient or conflicting, the tutor must abstain and request review rather than invent a plausible completion.

Source: https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html

## Additional 2026 evidence: process feedback and assessment validity

The OECD Digital Education Outlook 2026 executive summary warns that improved task output can coexist with weaker metacognitive engagement when learners outsource too much thinking. It highlights structured tutoring, learner agency and teacher involvement as stronger design directions than answer-first chatbots. The report also recommends evaluating durable learning with delayed, unaided checks rather than relying only on immediate task completion. Its assessment chapter notes that unsupervised take-home work is weaker evidence of independent capability in an AI-rich environment, and recommends a mix of assessment conditions and formats.

Rander decisions:
- Record learning process evidence where it is pedagogically useful: hint level, retries, learner explanation, confidence reflection and independent follow-up. Do not turn surveillance or raw time-on-task into a mastery score.
- Distinguish assisted practice performance from independent evidence. A correct answer after hints can guide instruction but cannot alone establish mastery.
- Add delayed, unaided retrieval checks to the mastery model and report assisted and independent performance separately.
- Use AI grading as formative support with explicit confidence and review escalation. High-stakes or disputed outcomes require teacher judgment and an auditable rubric.
- Combine short-answer, worked-solution, oral/practical or supervised checks where the subject and age group warrant them; do not claim a single online quiz certifies competence.

Sources: https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/executive-summary_3693fd49.html ; https://www.oecd.org/en/publications/assessing-students-in-an-age-of-ai_880142bc-en/full-report.html ; https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html

## Rander quality principles

1. Exact scope: subject, curriculum, grade, textbook edition and lesson must match throughout generation, practice, feedback and assessment.
2. Evidence lineage: every assessed item and every factual teaching claim links to reviewed source blocks/pages. An analogy may clarify only; it cannot become an exercise, answer key or scored item.
3. Abstention: unknown OCR confidence, missing citations, conflicting source content, unsupported block types and ambiguous answer evidence block publication.
4. Human control: official curriculum publication remains owner-controlled. Teacher review is required where OCR, semantics, diagrams or answer validity are uncertain.
5. Assessment integrity: freeze the question, answer key, rubric and source snapshot at attempt start; keep answer keys server-side; record immutable attempts and release results only through the approved workflow.
6. Learning evidence: mastery requires repeated independent evidence over time, not one correct answer or time-on-task.
7. Accessibility and resilience: keyboard/touch support, readable Arabic RTL, clear focus states, responsive tablet-first layouts, autosave and resumable attempts.
8. Privacy and cost: do not introduce paid providers or create cloud resources without explicit approval; minimize student data and enforce server-side ownership checks.

## Engineering gap register

The repository already contains substantial deterministic foundations for curriculum structure, OCR review, source-grounded question generation, adaptive practice, remediation, assessment snapshots and lesson presentations. The following items remain release-critical and must not be described as complete merely because a library module exists.

| Area | Required production proof |
|---|---|
| Official curriculum ingest | Owner-only upload, edition identity, structural extraction, OCR review, source integrity and publish/revoke lifecycle end to end |
| Lesson generation | Explanation, examples, diagrams, narration and transitions linked to exact lesson blocks; semantic review separate from citation matching |
| Question generation | No invented distractors/answers; item-level evidence; duplicate and ambiguity review; subject-specific validation |
| Student assessment | Authenticated server route, ownership checks, server-only answer keys, immutable attempt snapshot, autosave/resume and controlled result release |
| Adaptive learning | Verified attempt events, repeated independent mastery evidence, spaced checks and explainable remediation decisions |
| Student files | Private object storage, signed access, quotas, deletion/export policy and malware/content validation |
| Identity and persistence | Supabase Auth, PostgreSQL schema, row-level security and tested authorization policies |
| Operations | Structured logs without student secrets, rate limits, backups, restore drills, budget alerts and incident handling |
| Quality assurance | Local typecheck, lint, unit tests, integration tests, browser/device checks and accessibility checks; no reliance on GitHub Actions |

## Prioritized implementation sequence

### P0 — Safety and correctness before wider rollout
- Complete authenticated server-side assessment submission and retrieval.
- Prove answer-key isolation from browser bundles and learner APIs.
- Enforce exact source/lesson scope at every server boundary.
- Add semantic entailment review and explicit abstention states to the generation workflow.
- Add authorization tests for student, teacher and owner roles.

### P1 — Trustworthy curriculum-to-lesson pipeline
- Make ingestion a versioned state machine: uploaded → parsed → OCR reviewed → structure reviewed → content audited → approved → published/retired.
- Preserve original source artifacts and append-only correction/review events.
- Link student-book and activity-book items only through reviewed curriculum relationships.
- Require every presentation scene, visual, narration cue and exercise to retain source-block lineage.

### P2 — Learner experience that improves learning
- Contextual hints that progress from recall cue to guided step to worked solution.
- Error-specific feedback and misconception diagnosis.
- Short practice sets with clear progress, optional confidence reflection and spaced review.
- A distraction-free assessment mode with no tutor hints.
- Reliable offline-tolerant autosave and explicit sync state.

### P3 — Teacher and owner operations
- Class snapshot based only on verified attempts.
- Review queue for low-confidence OCR, ambiguous diagrams, generated questions and disputed answers.
- Curriculum edition comparison and controlled replacement/retirement.
- Teacher override with reason, actor and audit history.

## Release decision rule

A capability is production-ready only when its user flow is reachable, authenticated, persisted, authorized, observable, tested and recoverable. A pure engine or documentation contract is a foundation, not proof of a complete product feature.

Do not create a parallel D1 database for the same relational responsibilities assigned to the dedicated Rander Supabase project. Do not bind Rander to unrelated existing Cloudflare Workers, D1 databases or secrets. Cloudflare Worker/R2 provisioning remains blocked until R2 is enabled in the account dashboard and the user has confirmed that no paid service is being activated.


## Latest product review — December 2026

### Guided learning queues and classroom workflow

Khan Academy's 2026 classroom experience emphasizes a learning queue, unit-level missions, visible progress, simplified navigation and teacher workflows. Its teacher tools include class snapshots, assignment recommendations, exit tickets, rubrics and lesson planning. The platform also explicitly separates tutoring support from quiz and mastery-test contexts where help would compromise the assessment.

Rander decisions:
- Make the next recommended learning action explicit: continue lesson, revisit a prerequisite, complete a short practice set, or take an independent mastery check.
- Preserve a clear assessment focus mode in which hints and tutor assistance are unavailable.
- Give teachers a review-first class overview with assignment completion, skill evidence and unresolved review cases. Never infer mastery from activity time alone.
- Keep teacher tools attached to the exact class, curriculum edition and lesson context.

Sources: https://support.khanacademy.org/hc/en-us/articles/46056261189773-What-s-changing-for-students-on-the-reimagined-Khan-Academy ; https://support.khanacademy.org/hc/en-us/articles/14799047733645-What-teacher-tools-are-available-on-Khanmigo ; https://support.khanacademy.org/hc/en-us/articles/13982530363533-Where-can-I-access-Khanmigo-while-working-on-Khan-Academy

### Personalized error explanations

Duolingo's 2026 product update continues to highlight Explain My Answer as a way to explain why a learner's own answer was right or wrong, with personalized guidance based on the error pattern.

Rander decisions:
- Build feedback from the learner's actual response and rubric evidence, not from a generic template.
- Show the misconception and the relevant textbook rule or worked example, then offer one focused retry.
- Allow learners to request an explanation without forcing it after every response.
- Keep explanation and remediation content within the selected textbook lesson; no external question or exercise may be introduced.

Sources: https://blog.duolingo.com/2026-year-in-review/ ; https://blog.duolingo.com/explain-my-answer-now-free/

### Research-to-code update

The source-grounded assessment service now rejects oversized grade payloads, empty graded item sets, excessive per-item source references and excessive OCR review-session collections. The adaptive-practice source gate now bounds candidate counts, citation counts and identifier/reference lengths before planning. Regression tests were added for these rejection paths.

These are defensive validation improvements, not proof of a deployed server endpoint or a complete student assessment workflow. The release gates above remain in force.


### Curriculum question engine hardening — December 2026

The question candidate generator now bounds source-block and citation traversal, limits nested formula/timeline/table/exercise collections, and safely skips malformed nested entries rather than dereferencing them. When source citations exceed the accepted cap, generated candidates are explicitly blocked with an oversized-content issue so truncation cannot silently appear as complete provenance. Candidate inspection also bounds citation and choice collections.

Regression coverage includes malformed formula variables, malformed timeline events, and oversized block/citation collections. This is a defensive reliability improvement; it does not replace editorial review or prove that generated candidates are pedagogically suitable.
