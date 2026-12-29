# Competitive Research Refresh — Visual Teaching, AI Tutoring, and Curriculum Trust

**Research date:** 27 December 2026  
**Purpose:** Convert current public product evidence into actionable Rander product and engineering decisions. This document is research and specification, not a claim that every capability is implemented.

## Executive decision

Rander should not compete by generating more AI text, more quizzes, or more animation. Its defensible product is a **curriculum-evidence-controlled teaching system**: it knows exactly which official book, edition, lesson and page are in scope; chooses a teaching representation appropriate to the subject; presents the explanation as a coherent sequence; checks what the learner actually understood; and uses the resulting evidence to choose the next action.

The strongest opportunity is to connect capabilities that competitors often expose as separate experiences:
- source-grounded lesson authoring and review;
- visual and animated explanation;
- interactive practice tied to the exact taught concept;
- step-aware assessment and misconception diagnosis;
- transparent, workload-bounded revision;
- teacher approval and learner progress evidence.

## Product study

### Khan Academy / Khanmigo

**Strengths to learn from**
- A tutoring interaction is designed to guide the learner rather than simply return an answer.
- Its broader learning platform connects instruction, practice, mastery signals and teacher workflows.
- Khan Academy has publicly described interactive diagrams that can be generated when a visual representation may help, including learner interaction with the diagram and tutor responses to those actions.
- Its published product experimentation emphasizes latency, subsequent independent correctness and engagement rather than relying only on satisfaction.

**Limitations and risks to design against**
- Khan Academy itself acknowledges that AI can be wrong or misleading and publishes safety, feedback and escalation measures.
- Independent implementation analysis notes friction such as teacher insights requiring multiple clicks, limited visibility into why a student reasoned incorrectly, and the need to coordinate AI use with teacher-led instruction. Treat these as contextual observations, not universal findings.
- A broad tutor can drift away from a selected national textbook unless the product deliberately constrains its evidence scope.

**Rander response**
- Every tutor turn must inherit a locked lesson scope and cite the exact lesson block/page used.
- Interactive diagrams must be generated from typed, validated visual specifications, not arbitrary executable model output.
- Record the learner's manipulation/answer as evidence, then ask a focused follow-up that tests whether the concept transferred.
- Teacher dashboards should expose actionable misconception and next-step summaries directly, with filters and saved views.

References:
- https://www.khanmigo.ai/learners
- https://support.khanacademy.org/hc/en-us/articles/14394814244365-What-safety-features-does-Khanmigo-have
- https://blog.khanacademy.org/new-ai-tools-bring-interactive-diagrams-and-targeted-practice-thanks-to-khan-academys-partnership-with-google-org/
- https://blog.khanacademy.org/how-khan-academy-is-building-a-better-ai-tutor-our-most-recent-learnings/
- https://ailearningtour.instructionpartners.org/products/khan-academy

### Quizlet

**Strengths to learn from**
- Short transition from explanation or study material to flashcards, practice modes and test-like practice.
- Learner control over practice format and a familiar, low-friction study loop.

**Limitations and risks to design against**
- Feature availability can vary by plan, language, age, region and client surface; core learning should not become unpredictable because a particular AI feature is unavailable.
- Quizlet's own historical announcement states Q-Chat was discontinued in June 2025. Rander should not base a strategic dependency on a competitor feature that has already been retired.
- Flexible user uploads are useful, but arbitrary uploaded material is not equivalent to an approved official curriculum source.

**Rander response**
- Keep practice generation inside the exact approved lesson scope.
- Make core explanation, source viewing, attempts and progress usable without a paid AI-only interaction.
- Clearly label personal-PDF study as learner-owned material and never silently promote it into the official catalogue.
- Preserve a direct route from a learner's confusion to the relevant explanation block and a new independent attempt.

References:
- https://quizlet.com/features/ai-test-generator
- https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests
- https://quizlet.com/blog/meet-q-chat/

### Anki

**Strengths to learn from**
- Transparent spaced-repetition controls and a documented FSRS option.
- Explicit explanation of the trade-off between desired retention and daily review workload.

**Limitations and risks to design against**
- A powerful review scheduler can still create an intimidating backlog if daily workload is not made understandable.
- Sync and media state must be explicit; a spinner is not proof that a learner's materials are safely available on another device.

**Rander response**
- Continue time-budgeted sessions and show due, overdue, deferred and next-due work separately.
- Never mark a planned activity as reviewed or increase mastery from scheduling alone.
- Do not claim FSRS equivalence unless the actual algorithm, data requirements and validation are implemented.
- Show last confirmed sync, per-item failure and a recoverable retry state when cloud sync is introduced.

References:
- https://docs.ankiweb.net/deck-options
- https://docs.ankiweb.net/syncing.html

### Kahoot! and Google Classroom

**Strengths to learn from**
- Kahoot! supports AI-assisted question drafting from source materials and presents generated questions for human review.
- Google Classroom provides recognizable work states and reusable, contextual teacher feedback.

**Limitations and risks to design against**
- AI-generated questions can be inaccurate; a review button alone does not prove curriculum alignment.
- Generic comments are less useful than feedback connected to a specific objective, student evidence and next learning action.

**Rander response**
- A question cannot pass merely because it is well-formed or plausible: it must trace to the same approved textbook edition and lesson block.
- Teacher feedback should attach to an objective, a cited evidence span, an identified misconception (or an explicit uncertainty), and a concrete next action.
- Preserve queue filters, sort, due dates, bulk operations, keyboard access and browser navigation.

References:
- https://support.kahoot.com/hc/en-us/articles/40803785990675-How-to-generate-a-kahoot-with-AI
- https://support.google.com/edu/classroom/answer/16643267?hl=en

## Rander's visual explanation system: product requirements

### 1. Choose the representation before drawing

The engine must select from a subject-neutral catalogue of visual strategies using the lesson objective and typed content:
- mathematics: number line, algebraic transformation, graph, geometric construction, proportion model;
- physics: labelled system diagram, vector/free-body diagram, graph, sequence of physical states;
- chemistry: particle model, molecular structure, reaction sequence, balanced equation and conservation view;
- biology: labelled structure, process cycle, classification tree, causal sequence;
- history: chronology, cause/effect map, source comparison;
- geography: map, spatial comparison, climate/landform diagram, data chart;
- languages: sentence structure, morphology, pronunciation/word relationship and dialogue sequence;
- other subjects: extensible registered visual strategy, never a hardcoded subject allowlist.

The strategy registry must be extensible. A subject without a specialized renderer should still receive a readable text-first explanation, not a fabricated visual.

### 2. Build explanations as teachable scenes

Each scene should have:
- one clear teaching purpose and one cognitive focus;
- a source-linked claim or concept;
- a short narration/caption segment;
- visual elements with stable IDs and typed properties;
- an ordered reveal/animation sequence;
- optional learner interaction with a defined expected observation;
- a transition that explains why the next scene follows;
- reduced-motion and static alternatives that preserve all information.

Avoid decorative motion. Animation is justified only when it explains change, order, direction, causality, comparison or construction.

### 3. Use safe, typed interaction

Never execute arbitrary code or SVG supplied by a model. The model proposes a constrained JSON-like domain structure; deterministic validators enforce:
- allowlisted element types and bounded counts;
- finite coordinates, dimensions, durations and keyframes;
- valid references and dependency order;
- no script, event handler, external resource fetch or unsafe markup;
- source provenance for curriculum claims;
- a static fallback for unsupported or invalid visuals.

### 4. Separate explanation from assessment

An analogy can clarify a concept but must be explicitly labelled as external context. It cannot be converted into a curriculum fact, worked example claimed to be from the book, answer key or assessed question. Assessed material must be generated only from approved source blocks and validated against the selected edition.

### 5. Accessibility and performance

- Arabic RTL, English LTR and mixed mathematical notation must be tested independently.
- Every animation must have pause, replay, seek/step and reduced-motion behavior.
- Diagrams need meaningful text alternatives and keyboard/touch-accessible controls.
- The lesson must remain understandable if images fail to load.
- Precompute static scene snapshots and load heavy assets lazily.
- Respect low-bandwidth mode, avoid autoplay audio, and preserve learner position after interruption.

## Release-quality benchmark

Do not use one aggregate AI accuracy score. Build a teacher-labelled benchmark stratified by curriculum, grade, subject, book edition, language/script, OCR condition and question type.

Minimum gates:
1. **Source fidelity:** every curriculum claim and assessed question resolves to a valid approved block/page in the selected edition.
2. **No external-question leakage:** adversarial tests attempt to inject outside facts, examples and answer keys; all must be blocked from official assessment.
3. **Visual correctness:** labels, units, directions, formulae, sequence and source alignment are checked by subject experts.
4. **Assessment validity:** final-answer and reasoning evidence are separately evaluated where the task asks for a worked solution.
5. **Learning value:** measure independent performance on a later aligned item, not only immediate success with hints.
6. **Reliability:** measure render latency, crash rate, save/restore success, offline behavior and interruption recovery.
7. **Accessibility:** test screen readers, keyboard, touch, reduced motion, contrast, zoom and mixed-script layout.
8. **Fairness:** report performance by dialect, language, device class, connectivity and OCR quality.

Every failure should become a versioned regression case. Human approval remains mandatory for publication until benchmark evidence supports a narrower, explicitly documented automation policy.

## Priority engineering sequence

1. Complete the typed presentation engine and scene player as a stable reusable domain/runtime.
2. Connect curriculum evidence IDs to every scene, caption, visual claim and question.
3. Add subject-specific visual strategy modules behind a common registry.
4. Add safe learner interactions with recorded observation evidence.
5. Add teacher authoring/review tools with preview, source inspection and immutable version history.
6. Add benchmark fixtures and deterministic adversarial tests before provider integration.
7. Connect narration/audio only after caption timing, asset rights and accessibility behavior are settled.
8. Integrate with durable persistence and authorization only after the storage and role model is approved.

## Explicit non-goals

- No free-form web research inside official lesson generation.
- No outside exercises or questions in official curriculum assessments.
- No decorative animation that slows learning or device performance.
- No automatic publication of AI drafts.
- No claim that model confidence is a calibrated probability.
- No claim that a diagram is correct merely because it renders.
- No claim that planned, assisted or hinted work demonstrates independent mastery.

## Evidence quality note

Official product documentation is strongest for describing a feature's existence and stated constraints. Vendor claims about efficacy are not independent validation. Third-party implementation reviews and public community discussions are useful for generating failure hypotheses, not for estimating prevalence. Rander should validate all major design decisions with Iraqi teachers and learners using representative textbooks, devices and network conditions.


## Fresh product-documentation review — 29 December 2026

A targeted review of current official product documentation reinforces three practical design patterns:

### Khan Academy: visible next action and low-pressure readiness

- The 2026 learner dashboard combines mastery progress with a Learning Queue sorted by due date; overdue work remains visible in daily/weekly missions. Learners can switch between a visual path and a list.
- The Readiness Check is framed as diagnostic rather than graded mastery evidence; it can be paused and resumed, and its purpose is to select useful prerequisite practice.
- Rander response: expose one clear next action plus a complete queue view; separate diagnostic checks from mastery evidence; never turn a missed day into a punitive streak or an unbounded catch-up list.

Official references:
- https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard-in-Khan-Academy
- https://support.khanacademy.org/hc/en-us/articles/38555649696397-How-is-a-student-s-learning-queue-organized-on-Khan-Academy-reimagined
- https://support.khanacademy.org/hc/en-us/articles/47686822980365-What-is-the-Readiness-Check

### Google Classroom: feedback attached to the actual work

- Current grading documentation supports work-status queues, comments anchored to student work, reusable comment banks, rubric feedback, and audio/video/screencast feedback.
- Rander response: feedback should identify the exact criterion and observed evidence, state what is correct or missing, and provide one actionable next step. Reusable teacher comments may speed review, but they must not replace learner-specific evidence or source traceability.

Official references:
- https://support.google.com/edu/classroom/answer/16643267?hl=en
- https://support.google.com/edu/classroom/answer/9335967?hl=en

### Product decisions carried into engineering

1. The practice planner's integrity check now recomputes its full deterministic output before accepting it, including priority, due date, recovery reason, order and workload metadata.
2. Keep the review queue bounded per session; recovery and overdue work take precedence, while the student can still see that additional items remain for later.
3. Keep readiness/diagnostic evidence distinct from independent mastery evidence.
4. Treat teacher feedback as criterion-linked evidence and a next action, not a generic correctness label.
5. Preserve a calm recovery experience after absence: no shame language, no streak loss messaging, and no automatic expansion into an impossible backlog.

These are product-design translations of documented features, not claims that vendor outcomes have been independently proven for Iraqi school curricula.


## Additional scheduler and feedback lessons — 29 December 2026

### Anki: protect learners from review overload

Anki's current documentation exposes daily new-item and review caps and explicitly warns that introducing too many new cards can create a much larger future review burden. Its FSRS documentation also explains that higher desired retention increases review workload sharply, so the retention/workload trade-off should be visible rather than hidden.

Rander response:
- Keep daily sessions bounded and show what remains deferred instead of silently dropping overdue work.
- Never increase the learner's workload simply because they missed a day.
- Show an understandable estimate of today's work and keep mastery separate from scheduling.
- Do not label the current transparent interval heuristic as FSRS or as a calibrated forgetting model.

Official references:
- https://docs.ankiweb.net/manual/deck-options
- https://faqs.ankiweb.net/frequently-asked-questions-about-fsrs.html

### Classroom: actionable criterion-level feedback

Google Classroom documents rubric-based grading and comments attached directly to student work, with reusable comment banks and multiple feedback modalities.

Rander response:
- Keep feedback tied to a specific criterion and observed learner evidence.
- State what was met, what remains incomplete, and the next actionable step.
- Reusable teacher feedback may improve speed, but never replace the evidence and source lineage for an individual learner.
- Preserve a review route for ambiguous or unsupported answer formats rather than inventing a grade.

Official references:
- https://support.google.com/edu/classroom/answer/9335428?hl=en
- https://support.google.com/edu/classroom/answer/16643267?hl=en


## Evidence and user-feedback refresh — 29 December 2026

### Classroom learning evidence: use the strategy only when its cognitive mechanism is present

A 2026 meta-analysis of 53 classroom studies (7,303 learners) found positive average effects for retrieval practice, distributed practice and interleaved practice, while also identifying meaningful moderators such as knowledge type, practice/test format, retention interval and feedback timing. A 2025 nationwide quasi-experiment involving 799 nursing students reported better examination outcomes among users of teacher-made spaced-retrieval flashcards, while noting that only a subset of the intervention group used them.

Rander response:
- Keep retrieval, spacing and interleaving available, but choose them according to the skill and assessment format rather than applying one fixed sequence to every subject.
- Preserve teacher-approved content and exact source lineage when assembling flashcards or review items.
- Evaluate later independent performance, not merely completion, immediate assisted correctness or engagement.
- Calibrate timing from real learner data before describing any interval as an optimized forgetting model.

References:
- https://link.springer.com/article/10.1007/s10648-026-10225-5
- https://onlinelibrary.wiley.com/doi/10.1002/acp.70086

### What current complaints tell us to avoid

A public analysis of 791 low-rated reviews across seven homework/study apps reported wrong answers as its largest coded complaint theme (30%), followed by paywalls/limits (16%) and scanning problems (12%). The same analysis noted that 41% of reviews did not fit its coded themes; these figures describe that sample, not all users or the whole market. Recent study-tool review summaries also praise adaptive repetition and easy study setup, while reporting complaints about price, inaccurate/incomplete materials, limited question formats, restrictive editing and organization friction.

Rander response:
- Treat source correctness, answer verification and recoverable uncertainty as release blockers, not optional quality polish.
- Do not hide essential study actions behind unpredictable AI-only gates or aggressive daily limits.
- Support varied assessment formats and accessible editing/organization workflows as the product surface matures.
- Measure OCR mismatch, wrong-source selection, answer correction, crashes and lost-work incidents as separate reliability signals.

References:
- https://learn.askpoppy.ai/research/homework-app-reviews-2026/
- https://www.g2.com/categories/study-tools

### Engineering change derived from this review

The learner dashboard previously used a shallow threshold—two distinct correct questions—to display `demonstrated`, even when the stronger learner model lacked learning-mode evidence or had identified a recent independent failure. This could make the summary look more confident than the underlying evidence.

The dashboard now uses the learner model's repeated independent-performance threshold before showing `demonstrated`, keeps legacy evidence without learning-mode metadata at `emerging`, and preserves a practice-needed state when a recent independent failure remains relevant. This aligns the visible summary with the actual evidence model rather than adding another mastery algorithm.

The cited review and research findings are directional product evidence. Rander must validate these decisions with Iraqi teachers and learners, representative national textbooks, and the devices/connectivity they actually use.


## AI feedback and grading reliability — 29 December 2026

A 2026 systematic review of 46 empirical studies on AI-supported formative assessment found potential for rapid diagnostic feedback, scaffolding reflection and personalization, but heterogeneous effects across disciplines and learners. It also reports factual errors in generated feedback and concludes that AI and teacher feedback are complementary, particularly for complex or higher-order judgments. A separate 2026 mathematics-assessment review found the strongest evidence around technical feasibility and task-specific scoring, with less consistent evidence that these systems improve learning or instructional decisions.

Rander response:
- Keep deterministic scoring for exact choice, explicitly accepted text and carefully bounded numeric answers.
- Keep essays, drawings, oral responses, ambiguous numeric formats and unsupported answer types provisional for human review instead of inventing confidence.
- Validate critical grading parameters again at the exported runtime boundary, even if authoring/import validation should already have checked them.
- Distinguish motivational progress signals from actual learning: a 2026 retrieval-practice experiment found points/progress displays improved reported enjoyment and competence but did not improve learning behavior or delayed recall.
- Avoid treating a model confidence number as a calibrated probability; require evidence consistency, source lineage and escalation for uncertain judgments.

References:
- https://www.mdpi.com/2673-2688/7/12/535
- https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2026.2025713/full
- https://www.sciencedirect.com/science/article/abs/pii/S0747563225003097
- https://www.nature.com/articles/s41539-026-00400-2

### New engineering response

The deterministic exercise runtime already validated numeric tolerances during lesson ingestion, but its exported grading function trusted the input object at call time. A direct caller could pass a negative, non-finite or above-policy tolerance. The runtime now independently rejects those values and routes the attempt to review. This closes a boundary gap without changing the authored lesson schema or loosening scoring rules.

## User complaint signals and assessment hardening — 29 December 2026

A 2026 analysis of 11,195 App Store reviews across 31 learning apps reported that 47% of sampled 1- and 2-star reviews mentioned money/paywalls/billing, while 13% mentioned AI or wrong answers. A separate 791-review analysis of seven homework/study apps coded wrong answers in 30%, paywalls/limits in 16%, and photo scanning problems in 12%. These are limited, method-dependent review samples, not population-wide prevalence estimates.

Product response for Rander:
- Treat deterministic grading parameters as untrusted at every boundary, not only during authoring.
- Keep essential learning and correction flows predictable; avoid surprise paywalls, punitive daily caps and hiding core explanations.
- When scan/OCR confidence is weak, show the source crop and ask for confirmation rather than silently grading a misread question.
- Keep disputed answers attached to the exact question version and route repeated independent reports to editorial review; never auto-change an official answer key from complaint volume alone.

Engineering change in this refresh: numeric question tolerance is now bounded consistently in the question-bank validator and exported exercise runtime. Regression tests cover malformed and extreme values; they remain unexecuted pending a local test environment.

### Numeric grading precision: preserve scientific unit case

A further correctness review found that numeric grading reused a case-insensitive text normalizer for unit labels. This is unsafe for scientific notation because unit symbol case can change meaning (for example, pascal `Pa` versus picoampere `pA`). Rander now compares unit labels with a dedicated case-preserving Unicode/whitespace normalizer and does not perform implicit conversions. A regression test covers both exact and case-mismatched symbols.

## Diagram correctness and learner trust — 29 December 2026

Recent 2026 review analyses of study and homework apps repeatedly identify incorrect answers and misread photo questions as high-friction failures. One analysis of 791 low-star reviews across seven apps coded wrong answers in 30% and photo-scanning issues in 12%; a separate multi-country analysis of 11,195 learning-app reviews also identified AI/wrong-answer complaints as a recurring theme. These datasets are review samples, not representative surveys, and their percentages should not be generalized to all users.

For Rander's visual lesson pipeline, a diagram that looks plausible but has invalid geometry is another form of a wrong answer. A bow-tie/self-intersecting polygon, repeated vertices, collapsed edges or zero-area shape can produce confusing highlights and connectors even when all coordinates fall within the page. The pipeline now shares one strict simple-polygon validator between direct compilation and provider extraction. Invalid shapes are held for review before semantic verification and cannot become ready-to-teach assets.

This preserves a product principle supported by the research: when the system is uncertain, it should explain the limitation and request review rather than silently presenting a confident-looking but unreliable result.

### OCR trust and bounded analysis

Photo-scanning complaints are especially damaging because a confident-looking solution to a misread question undermines trust. Rander's diagram OCR bridge now treats missing confidence on any word as unknown for that line and uses the weakest line as page confidence. It no longer averages away a weak label line or silently excludes missing scores. The extraction boundary also rejects excessive lesson-block counts, OCR word counts and page dimensions before invoking external vision or semantic providers.

## Assessment source-lineage gap closure — 29 December 2026

A further code-path audit found that lesson-level source traceability existed as a separate helper, but the standalone `canAutoFinalizeAssessmentFeedback` function could still accept a high-confidence criterion with no `sourceRefs` if a caller skipped the lesson-aware wrapper. That is unsafe for curriculum assessment: a polished feedback statement is not defensible unless the criterion is anchored to the approved lesson source.

Rander response:
- Require at least one source reference on every criterion before automatic finalization.
- Continue resolving the reference against the exact lesson edition through `canFinalizeAssessmentAgainstLesson`; merely supplying an arbitrary string is not enough for lesson-aware finalization.
- Keep missing or unresolvable references in human review rather than guessing which textbook passage the model intended.

This engineering change is consistent with the 2026 systematic review of 46 empirical studies on AI-supported formative assessment, which notes factual errors and recurring teacher correction, and with the 2026 mathematics-assessment review's distinction between technical scoring feasibility and valid educational judgments. The review samples and studies are evidence for caution, not proof of a specific failure rate in Rander.

References:
- https://www.mdpi.com/2673-2688/7/12/535
- https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2026.2025713/full
- https://snackiq.app/research/learning-app-complaints-2026

## Evidence-linked diagnosis and scaffold safety — 29 December 2026

The OECD Digital Education Outlook 2026 notes that students may find AI feedback clear and specific while still trusting human feedback more, and highlights feedback literacy and metacognitive judgement as important conditions for useful AI support. A 2026 quasi-experimental study of ChatGPT feedback strategies in programming education found that hint-only feedback supported stronger transfer than full-solution guidance in its study context, while combined hints and solutions supported immediate performance. These results are context-specific rather than universal rules.

Rander engineering response:
- A confirmed misconception must be anchored to an explicit source reference for the selected lesson; unsupported certainty cannot trigger targeted remediation.
- A tentative diagnosis may ask a clarifying question, but it cannot silently trigger a remedial practice path.
- Scaffold reduction must be based on an independently correct attempt. Malformed runtime inputs fail to maximum support rather than accidentally reducing hints.
- Keep a fresh independent retry and delayed transfer as the evidence of learning; immediate success after a hint is not mastery.

References:
- https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/generative-ai-for-human-skill-development-and-assessment-implications-for-existing-practices-and-new-horizons_7812941f.html
- https://www.nature.com/articles/s41599-026-08030-0
- https://www.mdpi.com/2673-2688/7/12/535

## Feedback agency and source-grounded diagnosis — 29 December 2026

A 2026 randomized study with 329 students compared directive, metacognitive and hybrid AI feedback. The hybrid condition prompted more revisions than either single-style condition, while confidence and final-work quality were similar across groups. A separate 2026 systematic review of 33 studies found that learners often choose to view computer-based feedback when given the option, although the review did not establish a reliable performance gain from choice alone. The OECD Digital Education Outlook 2026 warns that direct-answer dependence can reduce metacognitive engagement and recommends hybrid human/AI feedback rather than replacing teacher judgement.

Product response:
- Give learners a choice between a short direct explanation and a guided hint/reflection prompt when the task allows it; keep a clear teacher-defined default for younger learners or high-risk misconceptions.
- Combine precise correction with one reflective prompt and one concrete next action instead of producing long generic feedback.
- Keep feedback tied to the learner's actual response, criterion, and exact textbook source; never infer a misconception from a final answer alone when the task requires reasoning.
- Measure whether learners revise, retry independently and transfer the skill later. Feedback clicks, satisfaction and immediate answer correctness are not mastery.
- Preserve human review for ambiguous reasoning, OCR uncertainty, alternate valid methods and source conflicts.

Engineering response in this refresh: added a lesson-aware learner-diagnosis provenance gate. Confirmed diagnosis evidence must resolve to a block, cited source, or exact page reference in the selected lesson before an intervention can be automatically assigned. This closes the gap between merely requiring a non-empty sourceRef and proving that the reference belongs to the lesson currently being taught. Tentative diagnoses may still ask a clarifying question without pretending to establish a misconception.

Evidence limitations: the feedback trial is one course context; the learner-choice review found no consistent performance gain; OECD synthesis supports hybrid design but does not validate Rander's implementation. These findings guide product hypotheses and must be tested with Iraqi learners and teachers.

References:
- https://www.sciencedirect.com/science/article/pii/S2666920X26000147
- https://research.uni-hannover.de/en/publications/if-learners-have-a-choice-a-systematic-literature-review-on-feedb/
- https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/executive-summary_3693fd49.html

### Unit-aware question identity and duplicate prevention

The numeric answer grader already preserves SI unit case because unit symbols can be case-sensitive. A consistency audit found that question-bank duplicate detection still lower-cased units inside its content fingerprint. This could incorrectly merge otherwise identical questions whose unit symbols have different meanings (for example, `Pa` and `pA`). The fingerprint now uses a dedicated case-preserving Unicode and whitespace normalizer, and regression tests cover both distinct symbols and harmless spacing differences. This is a data-integrity correction, not a change to accepted answers or implicit unit conversion.

## Scaffolded correction loops and learner agency — 29 December 2026

A preregistered 2026 online experiment with 400 adults compared correct-answer reveal, generic explanations, personalized LLM error explanations, and Socratic tutoring with scaffolded practice. In that specific constraint-equation task, the Socratic group resolved 64% of its errors through dialogue and scored 0.24 SD higher on aligned post-test questions than the generic/personalized explanation groups; participants also reported less frustration and greater interest, although sessions took nearly twice as long. This is promising evidence for a correction loop, not a universal effect estimate for school-age learners or every subject. https://arxiv.org/abs/2611.20061

The OECD Digital Education Outlook 2026 describes scaffolded dialogue, adaptive question sequencing, and learner controls to request simpler explanations, another hint, or an independent attempt. It also warns that over-help can encourage passivity and that feedback trust and human judgement remain important. https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html

Product decisions:
- Do not equate a detailed AI explanation with learning. Prefer a short, source-grounded prompt followed by a learner action and retry.
- Let learners request bounded help, but do not reveal a full solution as the default.
- Distinguish assisted success from independent success and reserve mastery for the existing repeated/delayed evidence system.
- If the learner remains stuck after the configured hint budget, stop escalating AI verbosity and route to teacher review.
- Keep every hint and retry tied to the selected curriculum lesson; do not use external questions or examples as remediation content.

Engineering response:
- Added `scaffolded-error-recovery-engine.ts` as a subject-neutral recovery state machine.
- The plan carries only diagnosis evidence IDs and source references that resolve against the exact lesson. It does not generate questions or factual content.
- Tentative cases begin with clarification; confirmed cases begin with reflection. Hints are bounded, assisted success never counts as independent evidence, and an independent correct retry hands off to spaced verification rather than mastery.
- Eight regression tests cover source provenance, clarification, hint escalation, independent evidence, and invalid runtime state.

Evidence caveats: the 400-person study involved adults and one task family; OECD evidence combines multiple contexts and should guide design rather than be treated as validation of Rander. The recovery module still requires orchestration integration and evaluation with Iraqi school learners and teachers.


## Worked-solution evaluation research — December 29, 2026

- The 2026 feedback-agent benchmark (10,836 logic solution/feedback pairs) reports both over-rejection of valid but suboptimal reasoning and over-validation of incorrect reasoning. Product implication: evaluate candidate reasoning paths independently, represent uncertainty explicitly, and do not let a familiar canonical solution become the only accepted path. https://arxiv.org/abs/2605.16207
- A preregistered experiment with 400 adults found scaffolded Socratic error correction resolved 64% of errors during dialogue and improved a practice-aligned post-test by 0.24 SD against generic or personalized explanations in the studied constraint-equation task. This is promising but not proof of equivalent outcomes for school-age learners or other subjects. https://arxiv.org/abs/2611.20061
- Khan Academy's May 2026 product research describes continuous testing against response latency and next-item correctness, reinforcing that tutoring quality should be measured by the learner's next unaided attempt, not satisfaction or answer correctness alone. https://blog.khanacademy.org/how-khan-academy-is-building-a-better-ai-tutor-our-most-recent-learnings/
- A 2026 systematic review of AI-supported formative assessment reports hallucinations, fabricated citations, dependency concerns, and the continued importance of human feedback for complex or sensitive issues. Rander therefore keeps source traceability and teacher review as hard gates rather than treating fluent feedback as verified. https://www.mdpi.com/2673-2688/7/12/535
- Product design risks to avoid: over-reliance on hints, poorly calibrated adaptivity, platform complexity, and weak teacher readiness. Prefer short actionable turns, visible uncertainty, simple controls, and evidence of independent follow-up performance. https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2026.1813431/full

- Worked-solution assessment was hardened against OCR uncertainty: source-linked OCR evidence must have confidence >=0.85 and a structured human review trace (session/revision/page/region IDs). Missing or low confidence and missing review both force human review. This directly addresses documented risks of fabricated citations and confident factual errors in generated feedback; the gate intentionally treats confidence as necessary but not sufficient. Sources: OECD Digital Education Outlook 2026 (https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/exploring-effective-uses-of-generative-artificial-intelligence-in-education-an-overview_28c05d16.html); systematic review of AI-supported formative assessment (https://www.mdpi.com/2673-2688/7/12/535).

- Recovery-loop update: confirmed and tentative diagnoses now both begin with clarification. Before hints or retries, the student must restate their thinking and link that restatement to a source reference already present in the diagnosis. Unresolved or mismatched clarification escalates to teacher review. Rationale: a 2026 study of 13,000 first-grade pupils across two countries found clarification-oriented feedback was more common before successful retries, while question-only/directive patterns were more common before unsuccessful retries. This is an association in a single-session numeracy task, not a universal causal rule. https://onlinelibrary.wiley.com/doi/10.1002/jcal.70285
- Product feedback scan: learners value quick, focused practice, immediate feedback, and useful hints; complaints in 2026 public discussions repeatedly mention excessive ads/upgrade interruptions, too many post-lesson screens, and gamification clutter. Rander should protect uninterrupted study, keep post-answer transitions short, and make optional rewards subordinate to learning. Examples: https://www.reddit.com/r/duolingo/comments/1xgo1s8/having_to_click_through_14_screens_after_a_lesson/ ; https://www.reddit.com/r/duolingo/comments/1wtv8ic/came_back_after_a_couple_years_this_app_has/ ; https://www.reddit.com/r/quizlet/comments/1t36kqj/quizlet_is_trash/
- Positive benchmark: Khan Academy describes standards-aligned practice, immediate feedback, adaptive next-step support, and visible progress; Khanmigo adds tutoring that guides rather than simply revealing answers. Rander adopts the learning principles, while retaining strict textbook provenance and teacher review. https://www.khanacademy.org/ ; https://www.khanmigo.ai/learners
- Interactive diagrams are a promising way to make abstract ideas manipulable; Khan Academy reports early signs of higher engagement and next-item correctness from its interactive diagram work. Rander's diagram engine should therefore prioritize source-linked, student-manipulable visuals and verify learning with an unaided next item rather than counting clicks or time-on-screen. https://blog.khanacademy.org/new-ai-tools-bring-interactive-diagrams-and-targeted-practice-thanks-to-khan-academys-partnership-with-google-org/

- Implementation refinement: worked-solution assessment now reuses `inspectCurriculumOcrReviewEvidence`, the existing curriculum OCR provenance gate. It checks the actual review-session ledger, confirmation state, current revision, page identity, region existence, and teacher-excluded regions; fabricated or stale metadata cannot satisfy the gate. The caller must supply the real review sessions. OCR confidence <85% remains independently blocked.

## Learner review complaints and product implications — December 29, 2026

- A June 2026 systematic review of 44 adaptive-learning studies identifies system quality, information quality, learner preferences, and social interaction as engagement drivers. It reports disengagement linked to complicated/frustrating layouts, difficult navigation, hard penalties for minor errors, slow loading, long or irrelevant modules, inaccurate quiz content, and insufficient feedback. Rander should optimize for concise, relevant, fast feedback, forgiving retries, clear navigation, and teacher/peer support rather than adding more gamification by default. https://www.sciencedirect.com/science/article/pii/S2666557326000327
- A 2025 UX study comparing Khan Academy, Coursera, and Codecademy found the perceived impact of adaptive AI features was subtle and core interactivity dominated user experience in its 23-participant sample. Adaptive behavior should therefore be visible only when it improves the next learning action; avoid adding opaque personalization controls that do not help students. https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1672081/full
- A 2026 analysis of 11,195 app reviews across 31 learning apps reports frequent negative-review themes around money/paywalls and wrong AI answers. Its sampling method and capped review counts limit generalization, but it reinforces two product principles: never hide core learning behind interruption-heavy monetization, and treat correctness/source traceability as a trust requirement. https://snackiq.app/research/learning-app-complaints-2026
- December 18, 2026 WIRED reporting documents power-user complaints about Duolingo's AI-first shift, mandatory side quests, interruptions, ads, upsells, perceived content-quality decline, and loss of community discussion. Rander should make AI assistance unobtrusive, keep study flow under learner control, make gamification optional, and avoid replacing curriculum review with unverified AI-generated volume. https://www.wired.com/story/duolingo-went-ai-first-some-power-users-are-rage-quitting/
- Product translation: short step-specific feedback, optional hints, no retry quotas, no forced game detours, no surprise paywalls, transparent uncertainty, and source-linked explanations. These are design hypotheses to validate with Rander's own student and teacher testing, not universal claims about every learner.


## Fresh product-feedback and learning-efficacy scan — 29 December 2026

### What learners repeatedly value

- Step-by-step explanations and learning-oriented feedback, not just an answer. A 2026 review analysis of 58,281 sampled reviews across four homework-help apps found positive sentiment around learning and explanations; learning-oriented mentions were about three times as common as answer-getting mentions in the analysed sample. https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews
- Short, focused retrieval and spaced repetition. Recent Anki reviews praise reminders and efficient review scheduling, but also report setup complexity and stressful backlogs after missed days. The Rander response is an explainable daily workload, a simple default schedule, and advanced controls only when requested. https://www.g2.com/products/anki/reviews
- Clear, low-friction study flows. Review comparisons show users value simple study modes and easy access to personal study material, while navigation and setup complexity are recurring negatives. https://www.softwareadvice.com/lms/anki-profile/reviews/

### Complaints to actively design against

- Wrong answers and misleading feedback: a selected 791-review sample found 30% mentioning wrong answers; a separate much larger review analysis found answer accuracy to be among the strongest negative themes. These datasets use different methods and should not be combined into one prevalence estimate. https://learn.askpoppy.ai/research/homework-app-reviews-2026/ ; https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews
- Scan mismatch: the 791-review sample found 12% mentioning photo-scan problems, including matching the wrong question. Rander must bind any scanned answer to the visible crop and exact extracted text, with explicit confirmation when ambiguous. https://learn.askpoppy.ai/research/homework-app-reviews-2026/
- Paywalls, interruptions and advertising: the same sample found 16% mentioning paywalls/limits; Quizlet Trustpilot reviews also report locked study features, ads, slowness and billing frustration. Avoid disrupting core lesson, explanation, retry, and review flows with monetization prompts. https://learn.askpoppy.ai/research/homework-app-reviews-2026/ ; https://www.trustpilot.com/review/www.quizlet.com
- Difficult navigation and performance: unitQ's November 2026 Khan Academy feedback themes include difficult navigation, launch failures, login trouble and slow performance. Preserve fast loading, stable sessions, simple recovery and visible save state. https://www.unitq.com/unitq-scorecards/khanacademy/
- Steep learning curves: Anki reviews praise spaced repetition but report confusing settings and onboarding. Rander should provide safe defaults and progressive disclosure rather than exposing scheduler complexity to every learner. https://www.g2.com/products/anki/reviews

### Research guardrails for the tutor engine

- Stanford's 2026 randomized trials found that access to an AI tutor alone did not ensure meaningful use; human engagement support increased usage but did not produce reading achievement gains in that study. Product implication: make teacher/parent facilitation easy, but do not claim efficacy from usage metrics. https://nssa.stanford.edu/studies/access-not-enough-human-support-improves-engagement-ai-tutoring
- The OECD's 2026 review discusses a crutch effect where unrestricted AI help improved practice performance but reduced later independent exam performance in a cited study. Prefer hints, learner attempts, explanation checks, and delayed unaided retrieval over answer-first behavior. https://www.oecd.org/content/dam/oecd/en/publications/reports/2026/01/oecd-digital-education-outlook-2026_940e0dd8/062a7394-en.pdf
- A September 2026 APA report emphasizes that engagement and immediate on-screen performance do not establish learning; independent transfer and durable knowledge should be measured. https://www.apa.org/news/press/releases/2026/09/education-technology-engagement
- A July 2026 systematic review of AI tutoring/assessment in mathematics found generally positive results in some settings but noted heterogeneous interventions and limited robust achievement evidence for generative AI tools. Keep claims modest and validate by subject, age, curriculum, and teacher-labelled benchmarks. https://link.springer.com/article/10.1007/s44217-026-01872-5

### Rander engineering change in this refresh

- Added `source-grounded-assessment-service.ts` to connect deterministic submitted-attempt grading with exact lesson provenance. It blocks score disclosure for foreign or missing source references, unapproved lessons, low-confidence OCR, and OCR evidence lacking the actual teacher-confirmed review ledger.
- Added regression tests for valid source-linked grading and fail-closed behavior. This is a domain orchestration boundary, not yet a production UI/server integration and not a proof that a grader's semantic judgement is correct.
- Next integration work must connect this service inside the trusted student submission endpoint, persist grade and progress events atomically, and provide a teacher-review queue for blocked/manual items.


## Additional evidence scan — 29 December 2026

### Accuracy is a product requirement, not a tutor personality trait

Cambridge University Press & Assessment reported a small AS-level mathematics comparison in December 2026: the AI tutor's responses were mathematically accurate 93% of the time, but its assessment of student answers and reasoning was accurate 88% of the time. Students valued AI speed, access and a low-pressure environment, while human tutoring was generally clearer and better at interpreting what students meant. The sample involved 24 students and 48 sessions, so treat it as a warning signal rather than a universal benchmark. https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts

**Rander decision:** distinguish answer generation from answer evaluation. Do not automatically praise a student or finalize a score when the reasoning evidence is ambiguous. Use subject validators, explicit criteria, source traceability, and teacher review when the validator cannot decide.

### What complaint datasets reinforce

- A selected 791-review sample across seven homework apps found wrong answers in 30% of negative reviews, paywalls/limits in 16%, and photo-scan problems in 12%. The sample is limited and 41% of reviews did not match the coded themes. https://learn.askpoppy.ai/research/homework-app-reviews-2026/
- A separate analysis of 11,195 reviews across 31 apps in four countries found AI/wrong-answer complaints particularly prominent among negative reviews for AI homework helpers. It is a keyword-coded review sample, not a controlled user study. https://snackiq.app/research/learning-app-complaints-2026
- A Stanford-hosted sentiment analysis reports positive perceptions around speed, accuracy and personalization, alongside recurring complaints about paywalls, inaccuracies, ads and glitches. Its app and review sample should not be generalized to every learner segment. https://scale.stanford.edu/ai/repository/unveiling-user-perceptions-generative-ai-era-sentiment-driven-evaluation-ai-educational-apps-role-digital-transformation-e-teaching

**Rander decision:** avoid quotas that block normal retries, surprise paywalls in the learning path, scan-to-answer without confirming the matched question, and unsupported confidence claims. Keep core study flows reliable and explain why an item is sent to review.

### Human support and implementation matter

Stanford's 2026 randomized trials found that adding in-person engagement support increased use of an AI literacy platform, but did not improve reading achievement in that study. The brief emphasizes integration with teachers and families, safety, and the limits of treating AI-led tutoring as a substitute for high-impact human tutoring. https://nssa.stanford.edu/briefs/ai-tutoring-not-a-monolith

**Rander decision:** expose concise teacher-review signals and shareable progress evidence; do not claim that engagement or AI availability proves learning gains.

### Engineering work added in this refresh

- Added `source-grounded-adaptive-practice-service.ts`. It validates each approved practice candidate's exact source block and citation keys against the currently approved lesson before scheduling it. A non-empty but fabricated citation string no longer suffices.
- Added regression tests for valid lesson-bound selection, foreign block/citation rejection, lesson mismatch, unapproved lesson, draft candidates, malformed item metadata, and malformed service input.
- The existing adaptive selector still owns cooldowns, retrieval intervals, workload caps, skill balancing and deterministic ordering. The new service adds a source-lineage gate; it does not replace the selector or generate questions.
- The new service is now invoked by `adaptive-learning-runtime.ts` whenever it creates a practice sequence, so source-block and citation verification is part of the pure learner-step orchestration. A trusted student practice endpoint must still call the runtime with authenticated learner identity, the actual approved lesson and server-owned candidate bank; this is not a deployed server integration.


## Independent research refresh — 29 December 2026

### Large-scale learner review signals

A 2026 study analysed 331,469 Google Play reviews for Gauth, Photomath, Question.AI and Brainly, using a stratified weighted sample of 58,281 English reviews. It found learning/understanding and step-by-step explanations were positively discussed, while price/subscription and answer accuracy attracted mainly negative sentiment. The analysis also reported that positive mentions of learning combined with explanations were associated with high ratings. These findings describe the study's sampled reviews and should not be treated as universal market shares.

A separate review of 791 recent low-rated App Store reviews across seven homework/study apps identified wrong answers, paywalls/limits, scanning problems, bugs, and weak explanations as recurring complaints. Its sample is smaller and selected specifically for low ratings; it is useful for failure-mode discovery, not population-level prevalence.

### Tutor accuracy and human oversight

Cambridge University Press & Assessment reported on 1 December 2026 that an AI mathematics tutor's own mathematical responses were accurate 93% of the time, while its assessment of students' answers and reasoning was accurate 88% of the time in a study involving 24 AS-level students and 48 sessions. Some cases involved inaccurate praise of incorrect reasoning. Students valued speed, accessibility and a low-pressure environment, while human tutors were seen as clearer, more interactive and better at understanding student intent.

Stanford's National Student Support Accelerator argues that current AI tutoring should augment educator capacity rather than be treated as a replacement for human-led tutoring. A 2026 systematic review in *Studies in Educational Evaluation* found stronger evidence for alignment and teacher augmentation than for high-stakes assessment validity.

### Rander engineering decisions

1. Keep response generation and learner-answer evaluation as separate quality metrics and separate validation pipelines.
2. For worked solutions, score the final answer and reasoning independently. A correct final value must not conceal invalid transformations.
3. Do not let a model's confidence or its self-declared "valid" label act as proof. Subject-specific deterministic checks and teacher-labelled benchmarks remain necessary.
4. Treat scan matching as a critical trust boundary: show the recognized prompt/source region and ask for correction when identity or OCR confidence is uncertain.
5. Keep step-by-step explanations, but make them concise by default and progressively reveal deeper detail.
6. Preserve teacher escalation for ambiguous reasoning, low-confidence OCR, unfamiliar notation, dialect variation and non-text responses.
7. Do not place core practice, resume, or learner-owned work behind arbitrary paywalls or intrusive promotions.
8. Measure later independent performance and successful correction, not session length or raw message count.

### Sources

- Review analysis of 58,281 sampled Google Play reviews (2026): https://rsisinternational.org/journals/ijriss/view/learning-or-answer-getting-in-ai-homework-help-applications-revealed-through-aspect-based-sentiment-analysis-association-rules-and-k-modes-segmentation-of-user-reviews
- 791 low-rated homework-app reviews (2026; selected sample): https://learn.askpoppy.ai/research/homework-app-reviews-2026/
- Cambridge AI mathematics tutor study (1 December 2026): https://www.cambridge.org/news-and-insights/AI-mathematics-tutors-weaker-than-human-counterparts
- Stanford National Student Support Accelerator (20 August 2026): https://nssa.stanford.edu/briefs/ai-tutoring-not-monolith
- Systematic review, *Studies in Educational Evaluation* (September 2026): https://www.sciencedirect.com/science/article/pii/S0191491X26000994
- OECD Digital Education Outlook 2026: https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/generative-ai-for-human-skill-development-and-assessment-implications-for-existing-practices-and-new-horizons_7812941f.html
