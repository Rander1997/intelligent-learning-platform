# Competitive Research and Product Gap Register

**Research snapshot:** 26 December 2026  
**Scope:** curriculum-grounded, multi-subject learning platform for Iraq first, designed for additional countries and curricula.  
**Purpose:** translate documented strengths and recurring user complaints in established learning products into testable product requirements. This is a desk-research synthesis, not a claim that every complaint is universal.

## Executive conclusion

The opportunity is not to combine every feature of a classroom LMS, flashcard app, video library, PDF editor, and AI homework solver. The opportunity is to deliver a more trustworthy learning loop:

**official curriculum → structured lesson → understandable teaching → active practice → useful feedback → retained mastery → targeted revision.**

The platform should win on curriculum fidelity, explanation quality, teacher oversight, transparent progress, low-bandwidth access, and reliability—not on the number of AI buttons or the amount of time a student spends in the app.

## Reference products and what to learn

| Product / category | Strength worth learning from | Publicly documented weakness or user complaint | Product response |
|---|---|---|---|
| Khan Academy / structured learning | Short instructional sequences paired with practice; clear mastery-oriented progression | A 2025 UX study found that learners did not always notice or perceive adaptive features as useful; interactivity and intuitive quizzes mattered | Make adaptation visible and explain why a recommendation appears; let the learner see the skill being practiced and the next step |
| Google Classroom / school workflow | Centralized materials, flexible access, organization | A 2025 study identified connectivity, data costs, technical difficulty, limited interaction, isolation, and workload concerns; App Store reviews also report mobile limitations, sync errors, and assignment overload | Low-data/offline modes, explicit submission confirmation, mobile-first workflows, workload prioritization, and a real question/feedback path |
| Duolingo / language learning | Habit formation, approachable progression, immediate feedback | Research on user reviews identifies technical issues, lack of explanations, repetitive exercises, shallow depth, weak transfer to real-life use, and frustration with paid limits | Do not confuse streaks with learning; teach the reason behind an answer, vary question types, and test transfer/application |
| Notability / Goodnotes / digital study tools | Responsive handwriting, flexible notes, page organization | Public user discussions describe sync/data-loss fears, slow rendering, lag, disappearing strokes, and regressions after updates | Treat autosave, recovery, export, and performance as core features; never ship a feature that risks silent loss of student work |
| AI homework helpers / answer engines | Fast access to help and worked solutions | Recent review analyses identify wrong answers, mismatched photo questions, paywalls, and answers without sufficient explanation as recurring complaints | Source-grounded answers, confidence/uncertainty labels, step-by-step reasoning, and a refusal to invent textbook citations |

### Evidence and limits

1. A 2025 Frontiers study of Google Classroom at a resource-constrained university reported moderate satisfaction and highlighted connectivity/data costs, technical difficulty, limited interaction, isolation, and workload. It is context-specific, not a universal ranking: https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2025.1742339/full
2. A 2025 study of adaptive learning interfaces across Khan Academy, Coursera, and Codecademy found that participants often did not notice adaptive features or did not perceive them as meaningfully adaptive; interactivity and intuitive quizzes were important themes: https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1672081/full
3. A 2024 NLP-enhanced analysis of Duolingo reviews found positive value in enjoyable learning, alongside technical issues, lack of explanations, and frustrating features: https://www.tandfonline.com/doi/full/10.1080/10447318.2024.2427361
4. A 2025 mixed-methods mobile language-learning study reported complaints about repetitive exercises, limited progression/depth, weak real-world transfer, and paid interruptions. Treat its percentages as that study's sample, not all app users: https://hrcak.srce.hr/file/497866
5. A recent 2026 review sample of homework apps reported wrong answers, paywalls, photo-question mismatches, and insufficient explanations. Its dataset and classification method are specific to the publisher; use it as a complaint signal, not a definitive industry census: https://learn.askpoppy.ai/research/homework-app-reviews-2026/
6. Public App Store reviews of Google Classroom describe mobile response limitations, sync errors, unclear task prioritization, and workload congestion: https://apps.apple.com/gb/app/google-classroom/id924620788?see-all=reviews
7. Public Notability and Goodnotes user discussions describe lost notes, sync/rendering delays, lag, and update regressions. These are anecdotal reports and should trigger our own reliability testing, not be treated as measured prevalence: https://www.reddit.com/r/notabilityapp/comments/1o357au/whats_the_upsides_and_downsides_of_notability/ and https://www.reddit.com/r/GoodNotes/comments/1o8zy78

## Product requirements derived from the evidence

### P0 — trust, correctness, and data safety

- Every curriculum-derived lesson block must retain book edition and page/region provenance.
- Distinguish: faithful explanation of the official source, official excerpt, teacher-added note, and supplementary AI explanation.
- Never fabricate a quotation, page number, formula, answer key, or curriculum fact.
- If the source is missing, unreadable, contradictory, or low-confidence, show the limitation and route it to review.
- Require human approval before a generated lesson is published as official platform content.
- Use versioned lesson publication with rollback and visible change history.
- Every student edit must have recoverable history; autosave must expose its state and failures.
- Provide export and restore paths before multi-device sync is advertised.
- No silent destructive migration, overwrite, or deletion of learning content.

### P0 — curriculum and teaching quality

- Model country, education system, grade, subject, language, academic year, book type, edition, unit, lesson, and source page as data.
- Support all subjects, not just mathematics or English. Subject-specific pedagogy is selected by concept type.
- Student Book is the primary conceptual source; its linked Activity Book supplies aligned exercises where available.
- Teach the concept, not merely summarize it: prerequisites, clear explanation, worked example, misconception check, guided practice, independent practice, and recap.
- Answers must include the method and the reason, with alternative explanation paths when the learner remains confused.
- Assess understanding and transfer, not only recall or video completion.

### P0 — equitable mobile and low-bandwidth access

- Design for phone and tablet first, including narrow screens and touch interaction.
- Provide text-first lesson delivery and downloadable approved lesson packages.
- Make network-dependent actions explicit; preserve drafts during disconnection and retry safely.
- Compress media, lazy-load nonessential assets, and let learners choose lower data modes.
- Never make a learner lose progress because a connection dropped during an answer or upload.
- Keep core study flows usable without continuous animation, video, or high-end hardware.

### P1 — personalization that is understandable

- Recommendations must name the skill, evidence, and reason for the next step.
- Adapt the explanation style and practice difficulty based on observed errors, not opaque engagement scores.
- Allow a learner or teacher to override a recommendation.
- Use spaced revision and interleaved practice; avoid repetitive question templates.
- Track confidence separately from correctness where appropriate.
- Show mastery as provisional and evidence-based, not as a permanent label after one quiz.

### P1 — healthy engagement and workload

- Rewards should reinforce effort, persistence, and mastery—not compulsive daily opens.
- No punitive hearts/energy system that blocks learning after mistakes.
- Provide a calm task list with priorities, due dates, estimated effort, and a manageable daily plan.
- Avoid excessive notifications and duplicate reminders.
- Include a visible path to ask for help and receive useful feedback.

### P1 — reliability and accessibility

- Test on lower-powered Android devices and iPads, slow networks, interrupted sessions, and long lessons.
- Use accessible contrast, keyboard/touch alternatives, scalable text, captions, readable math, and screen-reader labels.
- Respect reduced-motion preferences.
- Keep icons in one coherent SVG visual system; no emoji in the interface.
- Measure crashes, data loss, save latency, page-render latency, OCR error rate, and failed submissions as first-class quality metrics.

## Quality scorecard and release gates

A feature is not complete because it renders. It is complete only when it is correct, safe, discoverable, usable, and recoverable.

| Dimension | Release gate |
|---|---|
| Curriculum correctness | 100% of published curriculum-derived blocks have traceable source references and approved review state |
| AI honesty | Unsupported claims are flagged; low-confidence output cannot silently publish |
| Student learning | Pilot assessments show improvement in delayed recall and transfer, not just completion |
| Recovery | Forced reload, browser crash simulation, and interrupted-network tests recover the last confirmed save |
| Mobile usability | Core lesson and practice flows pass on narrow screens and touch-only devices |
| Performance | No unbounded full-page rerender on pointer movement; establish and enforce device-based performance budgets |
| Accessibility | Keyboard, screen reader, contrast, text scaling, and reduced-motion checks pass |
| Privacy | Student work is private by default; collection, retention, export, and deletion are documented |
| Affordability | Core learning path has no mandatory paid AI dependency; cost controls and graceful fallback exist |

## Instrumentation to add before optimization

Collect only what is needed, with appropriate consent and retention controls:

- lesson block source coverage and reviewer correction rate;
- OCR confidence and manual correction rate by language/subject;
- question correctness, misconception category, and explanation usefulness;
- delayed retention and transfer performance;
- autosave success/failure and recovery success;
- page/lesson load times on device/network classes;
- offline completion and safe sync conflict rate;
- learner-reported confusion and teacher-reported correction burden.

Do not optimize time-on-app as the primary success metric.

## Prioritized implementation sequence

1. Freeze product boundaries and correct contradictory documentation.
2. Build a source-grounded lesson contract and review/publish lifecycle.
3. Build one complete end-to-end lesson from one approved textbook unit, including aligned Activity Book exercises.
4. Add student practice, feedback, mastery evidence, and spaced revision.
5. Add reliability, export/recovery, low-bandwidth, and accessibility tests.
6. Pilot with teachers and students; measure learning and correction burden.
7. Expand curriculum coverage and subjects only after the vertical slice passes quality gates.

## Non-goals

- Copying the full feature set of any competitor.
- Using gamification to maximize compulsive engagement.
- Publishing unreviewed AI output as authoritative curriculum.
- Treating the personal PDF annotation workspace as a replacement for the structured, owner-managed curriculum teaching experience.
- Making expensive 3D avatars or generated video a prerequisite for proving learning value.


## December 2026 evidence update — AI reliability and textbook extraction

The additional review round reinforces that the main competitive risk is not missing features; it is loss of trust when the product confidently produces a wrong answer or silently mishandles a learner's source material.

### New evidence signals

- A 2026 review sample of 791 low-rated homework-app reviews found wrong answers as its largest coded complaint theme (238 reviews, 30%); paywalls/limits and photo-question mismatch were also recurring themes. This is a publisher-curated sample of seven apps and should not be generalized to all users: https://learn.askpoppy.ai/research/homework-app-reviews-2026/
- A separate 2026 review analysis of 11,195 reviews across 31 learning apps found AI/wrong-answer complaints were prominent among low-rated AI homework-helper reviews. It is an independent sample with its own sampling and classification limitations: https://snackiq.app/research/learning-app-complaints-2026
- The OECD Digital Education Outlook 2026 discusses AI tutoring prototypes and notes practical issues including latency and hallucinated facts. This supports grounding, uncertainty handling, and fast response design rather than assuming conversational fluency equals correctness: https://www.cedefop.europa.eu/files/062a7394-en.pdf
- A 2025 study of AI-enabled learning interfaces found that adaptive features were not always noticed by participants, while interactive exercises and immediate feedback were valued. The study is small (N=23) and should be interpreted as a usability signal, not a market-wide estimate: https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1672081/full
- A 2025 study of an AI mathematics learning environment documented failures in drawing recognition, image parsing, answer verification, and complete solution handling. This directly supports testing handwritten and diagram-based input against adversarial examples before relying on it for assessment: https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2025.1669360/full

### Engineering controls now required

1. Normalize OCR confidence at the extraction boundary and store it in a single documented 0–1 range. Never mix percentage and normalized scales.
2. Preserve book role, edition, page number, extraction method, and OCR confidence in lesson citations.
3. Treat missing OCR confidence as unknown—not as high confidence.
4. Block teacher approval when OCR confidence is below 0.85 or missing. The extracted text must be corrected and re-imported as manually verified before approval.
5. Keep the original source immutable and distinguish machine extraction from manual correction.
6. Test image-to-question matching, handwritten math, Arabic diacritics, mixed Arabic/English text, tables, superscripts, and low-resolution scans independently.
7. Display response latency and uncertainty honestly; never fabricate a source reference or claim that an answer was checked when it was not.

### Implementation note

The current branch now carries OCR confidence and source-role/edition provenance through the lesson contract, centralizes approval blockers, and normalizes Tesseract's 0–100 confidence output to the 0–1 scale expected by lesson metadata. Automated tests cover these boundaries. This is a code-level improvement, not a claim that the entire ingestion or lesson-generation workflow is production-ready.


## December 26, 2026 — fresh evidence: tutor accuracy, engagement, and workflow regressions

This review adds newer evidence to the earlier app-complaint register. Findings are not interchangeable: some are controlled studies, some are review samples, and some are individual community comments.

### New findings

- A December 2026 Cambridge report on a small controlled mathematics comparison reports that the AI tutor's mathematical responses were accurate 93% of the time, while its judgements of student answers and reasoning were accurate 88% of the time. Students valued speed and accessibility but described human tutoring as clearer and more interactive. This distinction matters: answer generation and assessment of student reasoning are separate capabilities. https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts
- A June 2026 randomized study from the Brown/Stanford research group found access alone did not ensure meaningful use of an AI literacy platform; nearly half of control students never used it, and human engagement support increased platform use by 71–80%, without improving reading achievement in that study. Do not infer universal effects from this population or intervention. https://scale.stanford.edu/ai/repository/access-not-enough-human-support-improves-engagement-ai-tutoring
- A December 2026 review analysis of 58,281 sampled reviews across four AI homework-help apps found accuracy and subscription/price among the strongest negative factors, while step-by-step explanations and learning-oriented feedback were associated with positive sentiment. The dataset uses a stratified English-language sample and automated aspect/sentiment classification; it is not a census of all users. https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews
- Teacher feedback on Khan Academy's redesign illustrates workflow regression risks: users report extra navigation, loss of filters/sorting, weaker visibility of due work, and removed assignment affordances. These are community reports, not independently measured product-wide rates. https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined?page=2&sort_by=votes
- Recent Quizlet user reviews mention feature paywalls, ads, bugs, and subscription/account confusion. Review platforms are self-selected and should be used as qualitative signals, not representative satisfaction estimates. https://www.trustpilot.com/review/www.quizlet.com

### Product decisions added

1. Measure student-answer evaluation separately from model answer generation. A tutor can solve correctly and still grade a learner's reasoning incorrectly.
2. Use short, Socratic turns: ask a diagnostic question, wait for an attempt, respond to that exact step, and reveal full solutions only in an explicit learning mode.
3. Add teacher-supported onboarding and first-session guidance. Availability alone is not evidence of engagement or learning.
4. Preserve teacher workflow affordances across redesigns: due work at login, search, filters, sorting, saved views, bulk actions, and predictable navigation.
5. Keep the core learning journey free of surprise interruption and explain feature limits, subscriptions, renewals, and export rights clearly.
6. Report accuracy by subject, grade, curriculum, script, and modality. Never hide poor performance in a single aggregate score.

See [AI Tutor Quality Standard](AI_TUTOR_QUALITY_STANDARD.md) for acceptance criteria and release gates.


## December 26, 2026 — assessment accuracy and evidence-backed feedback

### New evidence

- Cambridge University Press & Assessment's December 1, 2026 report describes a small controlled comparison involving 24 AS-level students and 48 tutoring sessions. The AI tutor's mathematical responses were accurate 93% of the time, but its judgements of student answers and reasoning were accurate 88% of the time. Researchers also observed cases of unwarranted praise when student reasoning was wrong. Treat these as study-specific results, not universal benchmark scores. https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts
- OECD's 2026 Digital Education Outlook explains that a false premise inside Socratic dialogue can derail a learner's reasoning; it also identifies language and dialect performance gaps as fairness risks. It recommends grounding responses in trusted sources and evaluating delayed learning outcomes, not only immediate task performance. https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html
- A 2026 systematic review of AI-supported formative assessment reports that the evidence on hallucination frequency and teacher correction burden remains fragmented; some reviewed systems missed complex logical errors, and teachers routinely checked or corrected generated content in multiple studies. https://www.mdpi.com/2673-2688/7/12/535

### Engineering response

1. Separate answer generation from evaluation of student work. They are distinct model tasks and need separate benchmarks.
2. Require criterion-level evidence: expected evidence, observed evidence from the learner, and a criterion outcome.
3. Reject contradictory verdicts (for example, "correct" while one required criterion is not met).
4. Route low-confidence, unassessed, or internally inconsistent evaluations to human review; never silently finalize them.
5. Avoid praise that implies correctness until the evidence supports it. Feedback should identify what is correct, what is missing, and one actionable next step.
6. For choice questions, require distinct non-empty options and an answer key that matches one option before publication.
7. Measure agreement with qualified teachers by subject, grade, curriculum, language, and task type. Report correction rates and false-positive praise, not only answer accuracy.

Implemented validation boundary: `apps/web/src/lib/assessment-feedback.ts`. This validates structure and internal consistency only; it does not prove the AI's underlying judgement is correct. See `docs/AI_TUTOR_QUALITY_STANDARD.md`.


## December 26, 2026 — correct-answer trap and multi-turn pedagogical safety

### Additional research

- UCL/Eedi's 2026 paper “Catching The Correct Answer Trap” studies cases where students reach a correct numerical answer through flawed reasoning. The authors report that 71% of the model failures in their dataset concentrated in two question types with this structure. This demonstrates that answer correctness and reasoning validity need separate labels; it is not a general population rate. https://discovery.ucl.ac.uk/id/eprint/10232074/
- The EMNLP 2026 SafeTutors benchmark evaluates 11 harm dimensions and 48 sub-risks across mathematics, physics, and chemistry. It reports that pedagogical failures can rise substantially in multi-turn interaction and vary by subject. The key implication is that single-turn helpfulness/safety checks do not establish tutoring safety over a full lesson. https://aclanthology.org/2026.findings-emnlp.1917/
- A 2026 study of 10,836 logic solution-feedback pairs found LLM tutors can over-reject valid but suboptimal reasoning and over-validate incorrect solutions; diagnosis quality and actionable teaching feedback are distinct. https://aclanthology.org/events/bea-2026/

### Engineering response

1. Distinguish answer-only questions from worked-solution assessment.
2. For worked solutions, require separate final-answer and reasoning-step evidence criteria.
3. If the final answer is correct but any reasoning criterion is flawed or partial, flag the “correct-answer trap” and block automatic finalization.
4. Evaluate multi-turn tutor sessions, not only isolated prompts; include subject-specific safety and pedagogy regressions.
5. Keep the assessment contract as a consistency gate, not a substitute for deterministic subject validators or teacher-labelled benchmarks.

Implemented in `apps/web/src/lib/assessment-feedback.ts`, with regression tests for correct-answer/flawed-reasoning cases.


## December 26, 2026 — learner error diagnosis and recovery

### Research synthesis

- A 2026 benchmark of seven LLM feedback agents on 10,836 propositional-logic solution/feedback pairs found over-rejection of valid but suboptimal reasoning and over-validation of incorrect reasoning. It also found that diagnosis quality and actionable feedback are separate capabilities. https://arxiv.org/abs/2605.16207
- A preregistered 2026 experiment with 400 adults found scaffolded Socratic error correction resolved 64% of errors during dialogue and improved a practice-aligned post-test by 0.24 SD compared with generic or personalized explanations in the studied constraint-equation task. Generalization to school-age learners and other subjects requires validation. https://arxiv.org/abs/2611.20061
- OECD 2026 recommends adaptive tutoring that identifies misconceptions and adjusts practice, while highlighting hallucinations, dialect fairness, and over-scaffolding as risks. https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/exploring-effective-uses-of-generative-artificial-intelligence-in-education-an-overview_28c05d16.html
- A 2026 sample of 791 low-rated homework-app reviews found wrong answers (30%), paywalls/limits (16%), and photo-scan mismatch (12%) among coded complaints. This is a sample of negative reviews, not a market-wide error-rate estimate. https://learn.askpoppy.ai/research/homework-app-reviews-2026/

### Implemented foundation

- Added subject-neutral `learner-error-diagnosis.ts` with evidence records, target skill, primary category, alternative hypotheses, confidence, review gates, and an actionable intervention contract.
- Categories cover conceptual, procedural, calculation, reading, representation, units, recall, language, strategy, omission, and other errors; subject engines can map these categories to subject-specific taxonomies.
- Low-confidence, insufficient-evidence, duplicate-evidence, unsupported alternatives, and unsupported confirmation are explicitly flagged.
- Added intervention patterns (clarifying question, micro-lesson, worked example, targeted practice, retrieval practice, representation switch, teacher review).
- Added hint scaffolding progression that reduces hints only after independently correct work; maximum hinting requires an independent retry.
- Added regression tests for evidence sufficiency, competing hypotheses, actionable intervention, review escalation, and hint withdrawal.

This is a reusable validation and intervention-planning foundation, not yet wired into the live student attempt pipeline or a production mastery ledger. It does not itself infer error categories from raw handwriting, audio, or answers.

## December 26, 2026 — learner progress UX and monetization friction

### Recent product and user-feedback signals

- WIRED reported on December 18, 2026 that long-time Duolingo users complained about AI lesson quality, distracting mandatory game elements, ads and upgrade prompts, and the Energy model interrupting free study. The company said it uses AI to expand content and speaking practice. These are reported experiences and do not establish that every learner has the same experience. https://www.wired.com/story/duolingo-went-ai-first-and-some-power-users-are-rage-quitting/
- Khan Academy's 2026 teacher community feedback on its redesigned experience included difficulty locating student scores, identifying what needs retrying, finding assignments, and seeing course-wide mastery at a glance. https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined
- A Khan Academy community request in August 2026 specifically asked for a course mastery percentage because teachers used it to monitor weekly growth and identify students ready for reassessment. https://support.khanacademy.org/hc/en-us/community/posts/47997843680141-Course-Mastery
- Duolingo's Google Play reviews also include reports of incorrect grading and bugs, alongside positive reports of vocabulary and language exposure. Individual reviews are anecdotal, not a measured product-wide defect rate. https://play.google.com/store/apps/details?hl=en&id=com.duolingo

### Product decisions applied

1. Keep course-level overview and skill-level evidence visible together; never force teachers to open each skill separately to understand class progress.
2. Keep the student correction loop uninterrupted. No energy/hearts cap on correcting mistakes, no paywall in the middle of a required lesson, and no forced mini-game detours.
3. Gamification remains optional; progress is based on evidence of independent learning, not XP, streaks or lesson clicks.
4. AI feedback must be auditable against criteria and source references. If evidence is incomplete or confidence is low, ask for another response or route to review rather than confidently marking the learner wrong.
5. Preserve stable navigation and provide search, filters, export and clear retry/next-action states for teachers.

These findings informed the new attempt history and mastery foundation. They do not imply that the learner submission UI, teacher dashboard or production AI verifier has been integrated.

## December 26, 2026 — engagement, feedback integrity and teacher visibility

A two-year cluster randomized experiment in 18 Tennessee middle schools found that access to Khanmigo did not translate into sustained substantive use: students messaged the tutor on only about one-third of their practice days and used it in only 17% of exercise sessions where they made a mistake. The authors identify engagement, not mere availability, as a binding constraint. This motivates contextual help at the point of difficulty rather than a detached chatbot destination. The study does not establish that the same usage pattern applies to every age, subject or country. https://www.nber.org/papers/w35620

Teacher comments on Khan Academy's 2026 redesign described difficulty finding assignment scores, retry needs, and older assignments. We therefore preserve criterion-level attempt evidence and stable lesson/exercise identifiers as the basis for future searchable teacher views. These are user reports in a community thread, not a representative survey. https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined

A December 18, 2026 WIRED report documented complaints from some Duolingo users about interruptions, upsells, mandatory game detours, perceived course-quality errors and limits on free learning. These complaints motivate uninterrupted retries and non-coercive progress mechanics; they do not establish a universal experience across all users. https://www.wired.com/story/duolingo-went-ai-first-and-some-power-users-are-rage-quitting/

The OECD's 2026 guidance and a recent systematic review of AI-supported formative assessment emphasize grounding, language/dialect fairness, hallucination risk, human review and delayed unaided assessment. The exercise runtime therefore uses explicit deterministic rules for the narrow cases they can safely cover and escalates unsupported response formats rather than pretending a generic model can judge them. https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html https://www.mdpi.com/2673-2688/7/12/535

## December 26, 2026 — mastery evidence, independent learning and engagement

An August 2026 NBER randomized field experiment with more than 6,000 middle-school students compared AI support and mastery-based progression in math practice. Students receiving AI support progressed more slowly and attempted fewer questions, but were more accurate conditional on attempting; the clearest mechanism appeared after mistakes, where AI improved next-attempt correctness and reduced attempts needed to recover. The experiment is specific to the platform, population and studied math topics; it does not prove general effects across all subjects. Product response: evaluate recovery after mistakes and independent retry, not just speed or volume. https://www.nber.org/papers/w35621

The OECD Digital Education Outlook 2026 summarizes evidence that GenAI can improve immediate outputs while weakening metacognitive effort when students become dependent on direct answers. Product response: distinguish assisted success from independent mastery, require repeated independent evidence, and preserve teacher oversight. https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/executive-summary_3693fd49.html

Stanford's National Student Support Accelerator brief (August 2026) argues that AI-led tutoring should be treated as supplemental rather than equivalent to human-led high-impact tutoring, and emphasizes integration, relationships, privacy and student safety. Product response: build progress visibility that supports teachers and families rather than claiming to replace them. https://nssa.stanford.edu/briefs/ai-tutoring-not-monolith

A systematic review of 46 empirical studies on AI-supported formative assessment found heterogeneous results and recurring issues including hallucinations, learner dependency, and the need for human oversight. Product response: uncertain assessments remain explicitly review-required and do not award mastery. https://www.mdpi.com/2673-2688/7/12/535

The Khan Academy 2026 redesign community thread contains teacher reports of difficulty finding scores, retries and older assignments. This is anecdotal user feedback rather than a representative survey, but it reinforces the need for transparent attempt history and searchable progress views. https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined

The December 18, 2026 WIRED report records some Duolingo power users' complaints about ads, upsells, game detours and perceived course-quality errors. Product response: do not block retries behind engagement mechanics and keep the learner's next educational action visible. https://www.wired.com/story/duolingo-went-ai-first-and-some-power-users-are-rage-quitting/

## December 26, 2026 — note typography consistency and text editing

Notability's release history shows continued attention to mixed font-size rendering and page/text movement. Recent community reports describe excessive line spacing, text box resizing instability, default font changes, inconsistent text-to-ink sizing and web/iPad ink alignment drift. These are anecdotal reports, not representative survey results. Product response in Rander: persist per-annotation style and line height; provide intermediate line-spacing choices; allow custom sizing; keep preset selection non-destructive; retain the existing workspace recovery path; and do not claim cross-device fidelity before it is implemented and tested. Sources: https://apps.apple.com/sk/app/notability-ai-notes-study/id360593530?platform=ipad ; https://www.reddit.com/r/notabilityapp/comments/1ybc71w/line_spacing/ ; https://www.reddit.com/r/notabilityapp/comments/1j8sotb ; https://www.reddit.com/r/notabilityapp/comments/1rr3fnr ; https://www.reddit.com/r/notabilityapp/comments/1qzjzq5 ; https://www.reddit.com/r/notabilityapp/comments/1wpve0g

## December 26, 2026 — ink rendering and pen control

Competitive reports from Goodnotes and Notability repeatedly describe input delay, over-straightened handwriting, sharp/flicked stroke endings, palm-rejection misses and coarse pen-size steps. Rander now keeps original pointer samples intact while deriving a corner-aware display-only smoothing path; users can choose 0–100% smoothing, with a conservative 25% default, and fine-tune pen width from 1.0–8.0 in 0.2 increments. Coalesced samples are filtered and bounded to 12,000 points. These are client-side geometric improvements, not a native PencilKit replacement; pressure/tilt rendering, palm-rejection parity and dedicated live-ink rendering remain unimplemented. Evidence and references: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple?category_id=523211 ; https://www.reddit.com/r/notabilityapp/comments/1ufgu1h ; https://www.reddit.com/r/GoodNotes/comments/1qlnqv9 ; https://www.reddit.com/r/GoodNotes/comments/1us5oyb ; https://www.reddit.com/r/GoodNotes/comments/1yo3o51

## December 26, 2026 — live ink rendering

Rander now separates in-progress ink from committed annotations using a transparent live canvas. Pointer movement is buffered and rendered in requestAnimationFrame batches, avoiding React state updates and full historical-stroke redraws on every movement. Coalesced Pointer Events are used where supported and pointer-up samples are flushed before commit. The design is based on W3C Pointer Events and MDN guidance; API availability varies across browsers. Remaining gaps: main-thread rendering, no pressure/tilt width, no native palm rejection, and no measured iPad latency. References: https://www.w3.org/TR/pointerevents/ ; https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents ; https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Using_Pointer_Events . User reports also continue to highlight disappearing strokes, latency and palm rejection failures in note-taking apps: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/ ; https://www.reddit.com/r/GoodNotes/comments/1qlnqv9 ; https://www.reddit.com/r/GoodNotes/comments/1yo3o51 .


## December 26, 2026 — live eraser preview

The live drawing overlay now previews erasing rather than showing only a cursor ring. It blits the committed canvas to a temporary overlay, cuts the entire active eraser path with `destination-out`, and leaves the persistent stroke model untouched until pointer-up. Cancel therefore drops the preview without committing an erase. This addresses user feedback about imprecise/slow eraser workflows while keeping the edit atomic. Remaining validation: test long eraser paths and canvas resizing on real iPad Safari; the overlay is still main-thread canvas work. References: Goodnotes user feedback on eraser precision and gestures https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/suggestions/49857327-feedback-on-usability-limitations-in-goodnotes-for ; Notability Apple Pencil gesture workflow review https://apps.apple.com/tw/app/notability-%E7%AD%86%E8%A8%98%E8%88%87%E5%AD%B8%E7%BF%92/id360593530?platform=ipad ; Goodnotes palm contact reports https://www.reddit.com/r/GoodNotes/comments/1yo3o51/disappearing-pen-strokes-when-resting-palm-on-the/ .


## December 26, 2026 — pointer ownership and touch filtering

A new failure mode was identified in the pointer pipeline: move/up/cancel handlers were acting on the single active stroke without verifying that the event came from the pointer that began it. Concurrent contacts could therefore append to or end a different pointer's stroke. Rander now tracks the active pointer ID and rejects secondary pointer events for that gesture. An opt-in touch filter can ignore touch contacts while leaving pen and mouse input enabled; it defaults off to preserve finger-drawing workflows. This is application-level filtering, not hardware palm rejection. The design reflects documented user reports of third-party stylus/palm interference and requests for configurable palm handling: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/suggestions/50046909-palm-rejection-big-issue-with-3rd-party-stylus ; https://www.reddit.com/r/GoodNotes/comments/1yo3o51/disappearing-pen-strokes-when-resting-palm-on-the/ ; https://support.goodnotes.com/hc/en-us/articles/7353727026959-Configure-palm-rejection-for-comfortable-writing .


## December 26, 2026 — pressure-aware pen rendering

Added normalized pressure metadata to pointer samples, preserved it through point filtering and display smoothing, and introduced matching variable-width segment renderers for live and committed strokes. Width is clamped to 0.55×–1.45× base width, with 0.5 as neutral. This intentionally avoids the failure mode of treating missing pressure as zero and rendering a faint line on non-pressure hardware. The feature uses the Pointer Events API, not native PencilKit, so hardware/browser pressure exposure must be tested on actual iPads. User reports document USB-C Apple Pencil pressure limitations, weak default pencil opacity, and ongoing lag/disappearing-stroke problems: https://support.gingerlabs.com/en-us/articles/16300204-writing-with-apple-pencil ; https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/filters/hot?page=3 ; https://www.reddit.com/r/GoodNotes/comments/1yo3o51/disappearing-pen-strokes-when-resting-palm-on-the/ .
\n\n## December 26, 2026 — smart shape false-positive reduction\n\nCompetitor feedback repeatedly highlights shape snapping that changes the intended drawing, unreliable arrows/rectangles, broken right-angle geometry, and regression after app updates. A Notability review reports crude rectangles being recognized as arrows or unrelated quadrilaterals; Goodnotes reviews mention inaccurate snap-to-shape and lines failing to attach or remain perpendicular; Nebo feedback describes arrow/line corrections reappearing after users fix them. We therefore tightened local recognition rather than adding more shape types: closure now also requires sufficient path length, ellipse/circle candidates must pass normalized radial-fit checks, rectangles must pass right-angle and opposite-side checks, and diamonds must pass side-consistency checks. Ambiguous candidates fall back to the student's original ink.\n\nSources:\n- Notability shape-recognition inconsistency: https://justuseapp.com/en/app/360593530/notability-notes-audio-pdf/reviews\n- Goodnotes inaccurate snapping / line and right-angle complaints: https://apps.apple.com/nz/app/goodnotes-ai-notes-docs-pdf/id1444383602?platform=iphone&see-all=reviews\n- Nebo recurring line/arrow correction issues: https://beingpaperless.com/nebo-the-best-handwriting-recognition-app-for-your-ipad/\n- Goodnotes reliability and disappearing strokes complaint: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/\n
A further false-positive safeguard preserves each recognized polygon's normalized vertex geometry in editable SVG control points, so rotated rectangles and triangles are not silently reset to axis-aligned defaults. Elongated ellipses that simplify to five or six dominant vertices receive a separate radial-fit/side-variation check to avoid confusing them with regular polygons.


## December 26, 2026 — arrow snapping and shape intent complaints

Recent Goodnotes reviews report inaccurate snap-to-shape and unfinished arrow tools. Customer suggestions specifically complain that connector arrows attach automatically to nearby shapes with no reliable way to detach, selection is inconsistent, and users want snap-to-shape/connector behavior to be optional. Another STEM review asks for wave-graph recognition, while Notability users report shape recognition that misses curves or converts gestures to unrelated arrows. These findings argue for explicit intent preservation and opt-in attachment rather than aggressive snapping. We improved single-stroke arrow conversion to preserve the actual shaft, tip, and both arrowhead wings as editable geometry. This does not yet implement diagram connectors, target attachment, or a UI toggle for attachment; those remain separate follow-up work.

Sources:
- Goodnotes App Store review on inaccurate shape snap and unfinished arrow tool: https://apps.apple.com/nz/app/goodnotes-ai-notes-docs-pdf/id1444383602?platform=iphone&see-all=reviews
- Goodnotes Customer Suggestions: connector arrows attaching to nearby shapes and difficulty detaching: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes?filter=top&page=164
- Goodnotes request for wave-graph recognition and STEM workflows: https://apps.apple.com/ua/app/goodnotes-ai-notes-docs-pdf/id1444383602?platform=iphone&see-all=reviews
- Notability shape-recognition complaints about missed curves and false arrow conversion: https://www.reddit.com/r/notabilityapp/comments/16tex2k
- Notability selection accuracy and grid-shift complaints: https://www.reddit.com/r/notabilityapp/comments/1v0qgym


## December 26, 2026 — focused research: personal PDF study workspaces

This review covers products that let a learner or knowledge worker import their own documents, annotate them, and ask AI to interpret them. Public help pages establish intended product behavior; review sites and community threads reveal failure signals. Individual complaints are not prevalence estimates.

### Competitor strengths worth adopting

| Product | Useful capability | Design lesson for Rander |
|---|---|---|
| Adobe Acrobat AI Assistant | Answers and summaries can cite a source location and jump back into the PDF; scanned pages can be OCR-processed | Every generated explanation must carry a page-level citation and open the exact source location |
| Goodnotes | Natural stylus writing, PDF markup, handwriting recognition and shape cleanup | Keep drawing and annotation latency low; preserve editable handwriting and make shape correction reversible |
| Kami | Classroom-oriented annotation, comments, language and accessibility tools | Design annotation tools for learners with different input and accessibility needs |
| NotebookLM | Source-based study guides, questions and summaries across uploaded material | Keep generated learning artifacts tied to a selected source set and let learners inspect evidence |

### User complaint signals and failure patterns

- Goodnotes users report lost work after sync/backup, disappearing or glitching strokes, export/rendering regressions, battery/performance problems, difficult organization, and inconsistent handwriting recognition. Treat these as reliability risks to test, not as proof that all users experience them.
- Acrobat reviewers complain about subscription cost, heavy performance on large PDFs, cluttered controls, intrusive upgrade prompts, and AI summaries that miss technical nuance.
- Adobe's own AI usage disclosure warns that an answer can be unhelpful or inaccurate and that a citation can occasionally point to an unrelated section. A citation UI alone is therefore insufficient; provenance must be checked against the cited source.
- Kami reviewers mention limited or missing specialist tools, confusing discoverability, awkward text-box interaction, and imperfect output quality.
- NotebookLM community discussions describe study guides becoming less structured after workflow changes, shallow or unreliable synthesis on logic-heavy subjects, and hallucinated cross-references when large source sets are not carefully organized. Community reports are anecdotal and should inform adversarial tests, not be treated as controlled evaluations.

### Source register

1. Adobe Acrobat AI Assistant: source citations and navigation to cited document locations: https://helpx.adobe.com/acrobat/desktop/use-acrobat-ai/generative-ai-features/ai-get-answers.html
2. Adobe's AI usage disclosure: attributions can be incorrect or unrelated and users should verify generated answers: https://helpx.adobe.com/acrobat/desktop/use-acrobat-ai/understand-usage-policies/user-disclosures.html
3. Adobe OCR guidance: image-only scanned PDFs need OCR; review extracted text and keep an original backup: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html
4. Goodnotes user complaints about data loss, sync, disappearing strokes and battery drain (anecdotal community report): https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/
5. Goodnotes reviews mentioning performance, organization, sync and handwriting recognition: https://www.g2.com/products/goodnotes/reviews
6. Acrobat reviews mentioning price, large-file lag, clutter and weak technical summaries: https://www.capterra.com/p/251329/Adobe-Acrobat-DC/reviews/?page=14
7. Kami reviews mentioning missing specialist tools, text-box friction and file quality: https://www.capterra.com/p/187679/Kami/reviews/
8. NotebookLM community discussion about subject-specific reasoning limitations: https://www.reddit.com/r/notebooklm/comments/1o1dhc9/beware-of-relying-on-notebooklm-for-schoolwork/
9. NotebookLM community discussion about unstable study-guide structure: https://www.reddit.com/r/notebooklm/comments/1xdc2zc/notebooklm_ruined_my_study_workflow_looking_for/

### Rander requirements derived from the research

1. **No silent data loss:** visible save state, durable local save, portable backup, recoverable page history, and fault-injection tests before cloud sync is advertised.
2. **Original-first editing:** never overwrite the uploaded source. Store annotations and supported edits as versioned layers with deterministic export.
3. **Evidence before fluency:** each AI statement must resolve to a page and text span or visual region. Validate that the cited evidence actually supports the statement; if not, withhold the answer or mark it unverified.
4. **Scanned-page honesty:** distinguish embedded text from OCR output. A page with no extractable text must not be described as analyzed. OCR confidence is per page and region, with manual correction available.
5. **Subject-aware validation:** use different validators for language, mathematics, chemistry, diagrams, tables and historical timelines. Do not assume one generic question generator is reliable across all subjects.
6. **Large-document performance:** virtualize page rendering, cache only bounded derivatives, process pages incrementally, and cancel stale work when a learner changes documents.
7. **Quiet, discoverable tools:** keep core reading and writing controls visible; move specialist tools into contextual groups; do not force AI features into a learner's workflow.
8. **Honest study outputs:** label extractive previews, model-generated explanations, teacher-reviewed content and student notes as different artifact types.
9. **Export portability:** provide flattened PDF export plus a restorable editable archive, and explain that flattened exports no longer preserve independent annotation objects.
10. **Private-by-default boundaries:** personal files, extracted text, embeddings and generated study materials must be owner-scoped and must never become official curriculum records.

### Current implementation boundary

The reader already stores personal PDFs locally, renders pages, supports annotation overlays and page revision snapshots, and exports/restores editable backups. This change adds a conservative page-text inspection utility and a reader panel that preserves page offsets, reports empty/low-quality extraction, and produces transparent self-review cues. It is not an OCR engine, a hosted AI model, or a validated quiz generator. The next production step is a private document-processing API with OCR and a source-grounded generation/validation pipeline.


## December 26, 2026 — Arabic OCR and annotation reliability review

### Findings

- Tesseract.js is an image OCR wrapper, not a PDF parser. Its official documentation explicitly recommends rendering PDF pages to images in the host application, reusing workers for multiple images, and avoiding loading OCR assets for users who do not need OCR.
- OCR language models can be a material first-use download. Eagerly loading them on every reader visit would penalize students who only want to read or annotate.
- Arabic OCR support remains uneven across mainstream PDF workflows. An Adobe community support response in 2025 stated that Acrobat's built-in OCR did not officially support Arabic at that time; users were still asking about Arabic OCR in 2026. This is a dated support/community signal, not a guarantee of current Acrobat behavior across every plan or release.
- A December 2026 Goodnotes community report describes disappearing/glitching pen strokes, sync/export failures and battery drain. This is one user's experience, not a prevalence statistic, but it is a high-impact failure mode for any student annotation product.

### Product and engineering response

1. OCR is explicitly user-triggered and page-scoped; the worker is not initialized during ordinary reading.
2. PDF.js renders the page into a bounded-resolution in-memory canvas; Tesseract.js receives an image, not the PDF.
3. OCR confidence is normalized once to 0–1 and never interpreted as proof of correctness.
4. Empty output, missing confidence, low confidence and medium confidence have distinct outcomes and review warnings.
5. Switching page/document invalidates the old request and terminates its worker; stale output must never appear under a different page.
6. OCR does not modify original PDF bytes, handwriting, annotation overlays or page snapshots.
7. First-use engine/language downloads and the current lack of word-level region mapping are disclosed; do not imply the PDF itself is uploaded to an OCR provider.

References:
- Tesseract.js scope and worker lifecycle: https://github.com/naptha/tesseract.js/blob/master/README.md
- Tesseract.js performance and lazy loading: https://github.com/naptha/tesseract.js/blob/master/docs/performance.md
- Tesseract.js worker reuse: https://github.com/naptha/tesseract.js/blob/master/docs/workers_vs_schedulers.md
- Adobe Arabic OCR support discussion: https://community.adobe.com/questions-9/ocr-for-arabic-text-1301988
- Goodnotes reliability complaint (anecdotal): https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/

### Remaining risks

This implementation is a first OCR slice, not a full document understanding system. It does not yet persist OCR text, create a PDF text layer, map recognized words to visual coordinates, correct RTL reading order, understand tables/diagrams/equations, or provide durable correction history. A single global engine confidence cannot replace script-specific character error rate and human review. A session-only correction UI is now implemented, but corrections are not yet persisted.


## 2026-12-26 — OCR usability and trust gap

A concrete weakness in the first page-level OCR slice was that it reported confidence and generated a small study preview but did not expose the recognized text itself for inspection or correction. That made it difficult for a learner to catch a wrong Arabic letter, English term, number or mathematical symbol before downstream use.

The reader now presents the recognized text in an editable review area, lets the learner copy it, restore the raw OCR output, and rebuild the study-point preview from the corrected text. Corrections are explicitly session-only; no durable correction store or searchable text layer is claimed yet.

The implementation follows Tesseract.js documented image-first scope: the PDF page is rendered by PDF.js before OCR, and Tesseract.js recognizes the rendered image. Tesseract.js documents optional structured outputs such as blocks/HOCR/TSV, which are candidates for the next coordinate-preserving extraction slice. Worker lifecycle and lazy language loading remain important performance considerations.

Competitive complaint signals reviewed: individual Goodnotes users have reported disappearing or corrupted handwriting, synchronization/export failures, and notes becoming blank. These are anecdotal reports, not prevalence measurements. They reinforce a product rule for Rander: preserve source files, make OCR corrections reviewable, clearly label persistence/sync state, and never imply that a derived result is safely saved unless it has been durably committed.


## Cross-product patterns and design response

Official product documentation reviewed in this cycle highlights several useful patterns: Notability combines handwriting, PDF annotation, handwriting search, cross-device synchronization, and study outputs such as flashcards/quizzes; Adobe Acrobat supports OCR over selected page ranges and can create searchable text layers, while its mobile workflow can expose recognized text for editing. These are useful capability references, not proof that every feature is available in every plan or region.

The corresponding user-risk signals are also important. Public user discussions about Goodnotes and Notability include individual reports of missing notes, unstable updates, sync delays, battery drain, and proprietary-format lock-in. These posts are anecdotal and may not represent typical experience. Rander's product response should be structural rather than promotional: keep the original PDF immutable; maintain recoverable versioned sidecar data; expose explicit save/sync state; offer portable export; let users inspect and correct OCR before AI use; and test interruption/recovery, page switching, large files, and mixed Arabic/English text.

Sources reviewed: Notability feature/plan documentation; Adobe Acrobat OCR workflow documentation; user reports in Goodnotes and Notability communities. Product claims should be rechecked before launch because feature availability and pricing change.


## Additional competitive evidence — December 2026

Adobe's current Acrobat documentation describes a recognized-text review workflow in which uncertain words are marked as suspects and can be corrected against the source page, and a searchable text layer can be created from scanned pages. This informed the Rander choice to preserve the original PDF while persisting a separate editable OCR text record. Sources:
- https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html
- https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html

Tesseract.js v6 disables non-text output formats by default; hOCR or block output must be explicitly requested. It also documents worker reuse for multiple images and states that the library itself does not process or modify PDF files. Rander therefore renders pages with PDF.js and stores page-scoped OCR results separately. Source:
- https://github.com/naptha/tesseract.js/blob/master/README.md

User complaint signals reviewed:
- A Goodnotes user report described disappearing handwriting strokes, sync/export problems and battery drain (Dec 3, 2026): https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/
- A separate report described lost work after a backup/sync event (Oct 8, 2026): https://www.reddit.com/r/GoodNotes/comments/1x0glwd/this_is_the_worst_note_app_ever/
- G2 review summaries mention sync lag, performance degradation with large PDFs and handwriting-recognition errors: https://www.g2.com/products/goodnotes/reviews?page=2&qs=pros-and-cons

These reports are individual/user-review signals, not representative reliability statistics. Product response: preserve source bytes, save OCR/annotations as sidecar records, include them in portable checksummed backups, reject malformed records, and keep the original document untouched. The new OCR page index is local to the browser/device; cross-device sync is not implemented.


## Whole-book processing and worker lifecycle

Tesseract.js documentation recommends reusing one worker across multiple images and terminating it after the batch, rather than repeatedly creating a worker per image. The new Rander whole-book indexing action follows that pattern, skips previously indexed pages, saves incrementally, and allows cancellation without discarding already committed pages. This also addresses the first-use worker/language initialization overhead noted in the library documentation. It remains user-triggered and sequential to limit memory pressure; parallel schedulers are intentionally not enabled for this browser workflow.


## Lesson presentation, animation and visual teaching — December 27, 2026

Official product documentation reviewed for this slice:

- **Desmos** documents shared variables, movable points, sliders, and animation modes that can loop, reverse, play once or run continuously. Rander should adopt controllable parameter-driven visuals, but add lesson sequencing and source traceability rather than expecting a graphing canvas to teach the whole concept. https://help.desmos.com/hc/en-us/articles/202529069-Sliders-and-Movable-Points-in-a-Graph and https://help.desmos.com/hc/en-us/articles/202529279-Desmos-Graphing-Calculator-User-Guide
- **PhET** describes research-based simulations built around inquiry, interactivity, making invisible phenomena visible, multiple representations and immediate feedback. Rander should use the same explanatory principle while constraining controls to the learning objective and offering static/reduced-motion alternatives. https://phet.colorado.edu/en/about
- **Remotion** provides deterministic frame/time interpolation, easing/spring timing and reusable scene transitions (fade, slide, wipe, flip). Rander adopts time-based tracks and transitions but adds student seeking, captions, lesson-block evidence and curriculum review. https://www.remotion.dev/docs/interpolate and https://www.remotion.dev/docs/transitions/
- **Khan Academy** documents lesson playback with subtitles, playback-speed changes and rewind. Rander should synchronize visual scenes and text/narration cues and connect the presentation to practice rather than treating watch time as mastery. https://www.khanacademy.org/resources/students/students/resources-for-students/a/getting-started-with-khan-academy
- **W3C** documents the `prefers-reduced-motion` technique for allowing users to reduce interaction-triggered motion. Rander's timeline compiler therefore supports reduced-motion mode without deleting lesson scenes or information. https://www.w3.org/WAI/WCAG22/Techniques/css/C39

These references describe documented capabilities and design principles; they do not establish comparative superiority or prove that Rander has implemented equivalent end-user experiences.

Product gaps translated into implementation: avoid a passive slideshow, avoid uncontrolled visual effects, avoid device-heavy animation as a requirement, preserve static alternatives, make playback seekable, keep every visual connected to lesson evidence, and never treat a media asset reference as proof of rights or availability. The current implementation is a typed presentation/timeline domain engine plus a reusable responsive React player. The player includes seek/play controls and reduced-motion handling; authoring, asset delivery, audio synchronization and persistence remain explicit follow-on work.
