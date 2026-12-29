# AI Tutor Quality Standard

**Status:** Product and engineering standard — December 26, 2026  
**Scope:** All subjects, grades, curricula, lesson generation, student tutoring, assessment, and teacher review.

This document turns external evidence and known product complaints into acceptance criteria. It is not a claim that every capability described here has already been implemented.

## 1. Evidence translated into product decisions

| Evidence | Observed risk | Required product response |
|---|---|---|
| A 2026 review analysis of 791 low-rated homework-app reviews found wrong answers in 30%, paywalls/limits in 16%, and photo-scanning mismatch in 12%. The sample covers seven apps and is not representative of all learners. [Source](https://learn.askpoppy.ai/research/homework-app-reviews-2026/) | A confident answer may refer to the wrong question or be incorrect; core study can be interrupted by monetization. | Match the uploaded question to a visible crop and extracted text; ask for confirmation when uncertain; keep core lesson access and review tools predictable. |
| A 2026 analysis of 58,281 sampled reviews from four homework-help apps found accuracy and price/subscription among the strongest negative factors; step-by-step explanations and learning-oriented feedback were positively associated with reviews. [Source](https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews) | Answer-only behavior undermines learning and trust. | Default to guided reasoning, worked steps, misconception diagnosis, and student attempts before revealing full solutions. |
| Cambridge's December 2026 report on a small controlled mathematics comparison found 93% mathematical response accuracy but 88% accuracy in judging students' answers and reasoning. [Source](https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts) | Producing a correct solution is not the same as correctly evaluating a student's reasoning. | Evaluate the student's intermediate steps independently; do not infer correctness from a final numeric match alone. Keep teacher review and escalation available. |
| A 2026 randomized study found that access alone did not guarantee meaningful AI-tutor use; human engagement support increased usage, while reading achievement did not improve in that study. [Source](https://scale.stanford.edu/ai/repository/access-not-enough-human-support-improves-engagement-ai-tutoring) | A technically available tutor can still be ignored or fail to improve outcomes. | Add teacher-led onboarding, short guided first sessions, clear next actions, and outcome measurement; never use time-in-app as a proxy for learning. |
| User feedback about Khan Academy's redesigned assignment workflow mentions extra clicks, missing filters/sort, hidden due work, and lost teacher workflow affordances. [Source](https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined?page=2&sort_by=votes) | Redesign can regress high-frequency teacher tasks even when the UI looks modern. | Preserve keyboard access, filters, sort, due dates, bulk assignment, saved views, and browser navigation; test workflows with teachers before release. |
| Reviews of Quizlet mention feature paywalls, ads, bugs, and subscription confusion. [Source](https://www.trustpilot.com/review/www.quizlet.com) | Monetization and interruptions can erode trust. | Avoid surprise paywalls; clearly distinguish free and paid features, disclose renewal terms, and keep core learning, progress export, and account controls accessible. |

## 2. Tutor interaction contract

1. **Ask before telling:** begin with a diagnostic question or a small hint when the learner is solving a problem.
2. **One cognitive step at a time:** short prompts, wait for the student's attempt, then respond to the exact step.
3. **Explain the why:** every correction identifies the misconception or missing rule and demonstrates a valid next step.
4. **Do not fabricate:** if the textbook, question crop, or source is ambiguous, state the uncertainty and ask for clarification.
5. **Cite curriculum content:** source-grounded claims identify book, edition, page, and section when available.
6. **Separate modes:** distinguish a hint, a worked example, a direct answer, and an assessment response.
7. **Protect assessment integrity:** do not silently reveal answer keys during a graded attempt; make the learning mode explicit.
8. **Escalate appropriately:** unresolved ambiguity, high-stakes grading, or repeated failure routes to teacher review.

## 3. Subject-aware verification

A single generic answer checker is not sufficient. Use pluggable verifiers:

- **Mathematics:** symbolic equivalence, units, domain restrictions, operation order, intermediate-step validity, and multiple valid methods.
- **Physics:** dimensional analysis, sign conventions, assumptions, significant figures, and diagram consistency.
- **Chemistry:** atom/mass balance, charge, stoichiometry, reaction conditions, and notation.
- **Biology:** terminology, causal relationships, classification boundaries, and diagram labels.
- **Languages:** accepted variants, grammar, meaning, pronunciation variants, and context-sensitive answers.
- **History/geography:** source attribution, date/place consistency, chronology, map scale, and contested interpretations.
- **Other subjects:** schema-based rubrics with explicit teacher-approved criteria.

A model-generated answer key is not itself a verifier. High-impact scoring should use deterministic checks where possible and teacher-reviewed rubrics where not.

## 4. Source and OCR trust

- Preserve original source files as immutable evidence; corrections are separate, attributable records.
- Store extraction method, source role, edition, page, text region, and OCR confidence.
- Never interpret missing confidence as high confidence.
- Confidence scores are triage signals, not calibrated probabilities of correctness.
- Do not rely on a page-level OCR score alone for mathematical notation, tables, diagrams, or mixed Arabic/Latin content.
- Require visual review of low-confidence regions and all answer-critical formulas, numbers, signs, exponents, and units.
- Keep student annotations and generated explanations separate from official textbook content.
- Teacher approval and publication must re-run the same quality blockers.

## 5. Experience and reliability acceptance criteria

- Arabic RTL and mixed Arabic/English/math layouts remain readable at phone and tablet widths.
- Core lessons remain usable on unstable connections; drafts and attempts are saved with visible sync state.
- No silent data loss: recoverable drafts, explicit conflict handling, export, and restore.
- Assignment lists support search, filters, sort, due-date visibility, and low-click bulk actions.
- Accessibility: keyboard operation, screen-reader labels, visible focus, scalable text, and non-color-only status.
- Errors explain what happened, what was saved, and how to recover.
- AI uncertainty and source limitations are visible to teachers and students.

## 6. Release gates and evaluation

Before a capability ships, evaluate a versioned benchmark set per grade, subject, curriculum, language, and input modality.

Track at minimum:

- source-to-answer factual accuracy and citation correctness;
- question/image matching precision and false-match rate;
- step-level reasoning evaluation accuracy;
- OCR character/word error rate, with separate scores for digits, operators, superscripts, tables, Arabic, and mixed-script pages;
- rubric agreement with qualified teachers;
- hint usefulness and student independent success after help;
- learning gain on delayed, unseen transfer questions;
- task completion, abandonment, and teacher workflow time;
- sync conflict, recovery, crash, and latency rates;
- subgroup performance across devices, connectivity levels, and language varieties.

Set release thresholds from a teacher-labelled baseline and report confidence intervals. Do not publish a single overall accuracy number that hides weak subjects or modalities. Every release must include regression tests for known failure cases and a rollback path.

## 7. Non-goals and integrity

- No claim of perfect accuracy.
- No automatic publishing of AI-generated lessons.
- No replacing teachers or making high-stakes decisions without human accountability.
- No gamification that rewards time or clicks instead of demonstrated mastery.
- No requirement that a student write on the PDF itself; the primary experience remains a structured, accessible lesson with separate practice and notes.


## 8. Assessment feedback must be evidence-first

The December 2026 Cambridge comparison found a gap between mathematical answer generation (93% accuracy) and judging student answers/reasoning (88% accuracy) in a small study of 24 AS-level students. Some incorrect student work received unwarranted praise. The sample is small and should not be generalized to every subject or age group, but it demonstrates why answer generation and student-work evaluation require separate validation. [Cambridge, 1 Dec 2026](https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts)

The OECD's 2026 review warns that a false premise in Socratic dialogue can derail a student's reasoning and that language/dialect performance gaps are a fairness concern. It recommends trusted-source grounding and evaluating learning gains beyond immediate assisted performance. [OECD Digital Education Outlook 2026](https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html)

The new `apps/web/src/lib/assessment-feedback.ts` contract enforces a structured, subject-neutral record of evidence per criterion. It flags conflicting verdicts, missing student evidence, duplicate criteria, unassessed criteria, and low-confidence feedback without human review. Only internally consistent, high-confidence feedback can pass the automatic-finalization gate. This is a validation boundary, not a grading model: it cannot prove that the underlying AI judgement is factually correct. Subject-specific verifiers and teacher-labelled benchmark evaluation remain required.

Multiple-choice lesson exercises must also include at least two distinct non-empty options and an answer key matching one of those options before approval. This prevents structurally incomplete choice questions from being published as ready-to-grade activities.


## 9. Detect the correct-answer trap

A 2026 UCL/Eedi study describes the “correct answer trap”: models can miss misconceptions when flawed reasoning happens to produce the correct numerical answer. In that dataset, 71% of observed failures clustered in two question types sharing this structure. This is a study-specific finding, not a universal prevalence estimate. [UCL Discovery, 2026](https://discovery.ucl.ac.uk/id/eprint/10232074/)

For assessments marked `worked-solution`, the structured feedback contract now requires separate evidence criteria for the final answer and reasoning steps. A matching final answer cannot override flawed reasoning; the system flags the result and prevents automatic finalization. Answer-only tasks remain a separate mode, so a reasoning rubric is not imposed on simple recall questions.

The validator is a fail-closed consistency gate. It does not independently verify mathematics or prove the model's observed-evidence description is true; subject-specific deterministic checks, source-grounded rubrics, and teacher-labelled evaluation remain necessary.


## 10. Evidence-led diagnosis and scaffolded error recovery

The platform must distinguish diagnosing an error from merely explaining an answer. Every diagnosis must cite observable student work, name the target skill, keep competing explanations visible, and separate confirmed findings from tentative hypotheses. If evidence is insufficient or confidence is low, the system asks a clarifying question or escalates; it must not label a misconception as fact.

A diagnosis should lead to a learning action, not a longer lecture: a targeted question, a small concept lesson, a worked example, a representation change, or focused retrieval/practice. Hints should be graduated and withdrawn only after an independently correct retry. Hint-assisted success is not mastery evidence.

Research basis:
- Yasir et al. (May 2026), 10,836 logic solution-feedback pairs: LLM tutors often over-reject valid but suboptimal reasoning and over-validate incorrect reasoning; accurate diagnosis also did not guarantee actionable teaching feedback. https://arxiv.org/abs/2605.16207
- Asher, Cao & Carvalho (Nov 2026), preregistered experiment with 400 adults: scaffolded Socratic correction resolved 64% of errors in-dialogue and improved practice-aligned post-test performance by 0.24 SD versus generic or personalized explanations in that task. This adult constraint-equation study is promising but not proof of identical effects for school-age learners or every subject. https://arxiv.org/abs/2611.20061
- OECD Digital Education Outlook 2026 describes adaptive tutoring as diagnosing misconceptions and adjusting practice, while warning about hallucinations, dialect fairness, and over-scaffolding. https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/exploring-effective-uses-of-generative-artificial-intelligence-in-education-an-overview_28c05d16.html

Engineering guardrails: no diagnosis without student evidence; no automatic final diagnosis when alternatives or low confidence remain; interventions must have a target, action, and success signal; high hint levels require an independent retry; subject-specific validators and teacher-labelled evaluation remain authoritative.

### 11. Assessment-to-lesson source integrity

Every assessment criterion must resolve to stable evidence in the exact lesson being assessed. A criterion may reference a stable lesson-block ID or a source-document ID cited by a block. Display titles, page labels, and fuzzy text matches are not identifiers. Missing or dangling references prevent source-traceable finalization; the system must never silently attach feedback to a similarly named lesson or a different textbook edition.

This gate complements, rather than replaces, the existing criterion-level observed-evidence and verdict-consistency checks. A resolved ID proves that the reference exists in the selected lesson; it does not prove the grader interpreted the student's work correctly. Subject-specific verification and teacher review remain required where uncertainty or risk warrants them. See `docs/ASSESSMENT_TRACEABILITY_RESEARCH.md`.

## 7. Engagement, usability and trust safeguards

Recent evidence should change the product's defaults, not merely add another feature:

- A 2026 systematic review of 44 adaptive-learning studies reports disengagement associated with complicated layouts, difficult navigation, hard penalties for minor mistakes, slow loading, long or irrelevant modules, inaccurate quiz content and insufficient feedback. Rander should favor short, relevant learning steps, responsive loading, forgiving retry, clear navigation and actionable feedback. Source: https://www.sciencedirect.com/science/article/pii/S2666557326000327
- A 2025 UX study of Khan Academy, Coursera and Codecademy (23 participants) found that core interactivity dominated user experience and the perceived impact of adaptive AI features was subtle. Personalization should be discoverable through a better next action, not opaque controls or extra configuration. Source: https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1672081/full
- A 2026 analysis of 11,195 app reviews across 31 learning apps reports that negative reviews often mention price/paywalls and wrong AI answers. This is a multi-market review sample with capped app/country subsets, not a representative population survey. Source: https://snackiq.app/research/learning-app-complaints-2026
- December 2026 reporting on Duolingo documents user complaints about forced side quests, ads, upsells, interruptions, content-quality decline and AI voices. The lesson is not to reject AI, but to keep AI assistance unobtrusive, optional where possible, and visibly accountable to course quality. Source: https://www.wired.com/story/duolingo-went-ai-first-some-power-users-are-rage-quitting/

Acceptance criteria:
1. The student can retry a learning question without losing access because of an arbitrary mistake quota.
2. Gamification, streak prompts and optional challenges never interrupt the core lesson or hide the next learning action.
3. Feedback identifies the first actionable issue, gives one relevant next step, and offers more detail only when requested.
4. A personalization change must reduce effort or improve the next learning decision; otherwise it should remain invisible.
5. Question/image matching must expose the selected crop and extracted text whenever confidence is insufficient for silent matching.
6. Loading, saving and sync states are visible; a slow or failed request must not erase the student's work.
7. Evaluate engagement through successful task completion, retry quality, delayed unaided performance and learner/teacher feedback—not time-in-app or streak length alone.


## 12. Grade only against the selected approved lesson

The assessment response grader now has a source-grounded orchestration boundary. A submitted attempt may expose a score only when every pinned question's lesson, subject, curriculum and grade match the exact selected lesson, every source reference resolves to that lesson, and the lesson is approved or published. A foreign-book reference, missing source, or unapproved lesson blocks score disclosure and routes the result to review.

OCR-backed sources additionally require the actual teacher-confirmed OCR review ledger, exact current revision, page identity, and supporting regions through the curriculum OCR review gate. A confidence number or citation metadata alone is not a review record. This protects provenance; it does not prove that the answer key or semantic judgement is correct.

## 13. Product trust: accuracy, friction, and learning transfer

A 2026 sample of 791 recent low-rated homework-app reviews found wrong answers (30%), paywalls/limits (16%), and photo-scan problems (12%) among the most common complaints. The sample is limited to seven apps and selected storefronts, so it is a signal for failure-mode design, not a population estimate. https://learn.askpoppy.ai/research/homework-app-reviews-2026/

A separate 2026 analysis of 58,281 sampled reviews from four homework-help apps found that users positively associated learning-oriented explanations with higher ratings, while price/subscription, scanning, and answer accuracy were strong negative factors. https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews

The OECD Digital Education Outlook 2026 describes a risk where unrestricted AI assistance can improve practice performance while weakening later independent performance; Socratic scaffolding can mitigate this crutch effect in the cited study. The OECD also warns that false premises and language/dialect gaps can derail tutoring. https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/01/oecd-digital-education-outlook-2026_940e0dd8/062a7394-en.pdf

The APA's September 2026 report stresses that engagement and immediate performance are not equivalent to durable learning; transfer and unaided application matter. https://www.apa.org/news/press/releases/2026/09/education-technology-engagement

Product requirements:
- Never silently substitute a visually similar question when scan matching is uncertain; show the crop and extracted text and ask for confirmation.
- Keep explanations, retries, and core practice in the normal study flow; do not use surprise paywalls, ads, or upgrade prompts as interruptions.
- Let students retry after mistakes; use targeted hints and independent follow-up checks rather than punitive attempt quotas.
- Measure delayed, unaided transfer and error recovery, not just completion, clicks, streaks, or time-on-app.
- Make the next useful learning action obvious and short; keep teacher support and escalation accessible.
