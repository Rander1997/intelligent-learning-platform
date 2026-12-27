# Competitive Learning Product Research — 27 December 2026

**Purpose:** convert current, directly checked product documentation and recent reporting into Rander product decisions. This is a focused desk-research snapshot, not a universal ranking or a claim that all users share the same experience.

## Findings and product decisions

| Reference | Verified strength | Limitation or risk signal | Rander response |
|---|---|---|---|
| PhET Interactive Simulations | Offline access for HTML5 simulations across its desktop and mobile apps; inclusive design includes alternative input, touch, highlights, pan/zoom, descriptions and language selection | PhET itself notes that some inclusive features are not available in every simulation; alternative input can add file size, require network loading, and run slowly on weaker devices | Build Rander visuals with accessible descriptions, touch and keyboard interaction, reduced-motion support, and offline-ready text/diagram fallbacks. Never make a core explanation depend on one heavy simulation |
| Amplify Classroom / Desmos | Live student-response visibility, teacher pacing/pausing/synchronization, and responsive feedback that explains mathematical meaning rather than only marking right/wrong | Real-time classroom tooling is not itself a personalized, curriculum-source-grounded explanation engine; teacher facilitation remains part of the experience | Reuse the insight model—surface learner thinking and meaningful feedback—but bind each activity to the exact Iraqi curriculum lesson and evidence blocks |
| Khan Academy | Practice, mastery progression, teacher insights and AI support across multiple subjects | Mastery indicators are summaries; Rander should not infer durable understanding from one interaction or opaque engagement | Track skill-level evidence, error patterns, confidence and delayed review separately. Show why a next-step recommendation is made |
| Duolingo (recent user reporting) | Habit-friendly short practice and clear progression can help learners return | A recent WIRED report documents complaints from some long-time users about intrusive game layers/ads and weak transfer to actual conversation despite extended practice. This is a reported sample, not a population estimate | Keep optional motivation subordinate to learning. Measure transfer and independent performance, not streaks, lesson opens or time-on-app |

## Primary sources checked

1. PhET offline access: https://phet.colorado.edu/en/offline-access
2. PhET inclusive design features: https://phet.colorado.edu/be/inclusive-design/features
3. PhET accessibility statement and 2026 rollout notes: https://phet.colorado.edu/si/inclusive-design/accessibility-statement
4. Amplify guide to Desmos Classroom and live teacher/student workflows: https://start.amplify.com/using-desmos-classroom/
5. Amplify Desmos responsive feedback and teacher dashboard: https://service.amplify.com/article/9269315-amplify-desmos-math-program-resources
6. Khan Academy teacher tools and mastery-oriented learning: https://www.khanacademy.org/teachers
7. Khan Academy mastery support article (updated 20 May 2026): https://support.khanacademy.org/hc/en-us/articles/360007253831-What-is-self-paced-Mastery
8. WIRED reporting on some Duolingo power-user complaints (December 2026): https://www.wired.com/story/duolingo-went-ai-first-some-power-users-are-rage-quitting/

## Rander acceptance criteria derived from this research

- **Visual pedagogy:** every animated or interactive visual has a text explanation, accessible description, touch-safe controls and a reduced-motion/static alternative.
- **Offline resilience:** approved lesson text, source excerpts and essential diagrams remain usable without a live connection; optional high-cost media is clearly marked.
- **Meaningful feedback:** feedback explains the concept or error category and points to a cited lesson block; a bare right/wrong signal is insufficient.
- **Visible adaptation:** recommendations disclose the skill, observed evidence and reason; learners can review or override them.
- **Transfer evidence:** include independent application and delayed retrieval checks where the curriculum and teacher review support them.
- **Healthy motivation:** streaks and rewards remain optional; no punitive energy gate, forced game detours or engagement metric as the primary success measure.
- **Curriculum fidelity:** unlike generic global course libraries, every official Rander lesson and assessment must remain anchored to the owner's approved textbook and exact lesson scope.

## Research boundary

This snapshot verifies product capabilities and selected complaint signals from the cited sources. It does not establish a complete comparative usability study, prove causal learning gains, or justify copying proprietary interfaces or content. The next research cycle should include structured hands-on task testing with Iraqi students and teachers, low-bandwidth device tests, and a transparent complaint taxonomy.


## Verified refresh — 27 December 2026

The following primary product pages were rechecked for this refresh:

- **PhET offline delivery:** official guidance confirms desktop apps for Windows/macOS and mobile apps for Android/iOS support offline HTML5 simulations. This makes offline-first lesson assets a realistic product expectation, not merely a future enhancement. Source: https://phet.colorado.edu/en/offline-access
- **PhET accessibility:** new simulations are built with alternative input, enhanced touch, interactive highlights, pan/zoom, basic sounds, core descriptions and in-simulation language selection. The project explicitly says coverage is not yet universal across the full catalogue. Rander should define an accessibility checklist for every new visual, rather than assume one accessible renderer makes every lesson accessible. Sources: https://phet-data1.colorado.edu/si/inclusive-design/accessibility-statement and https://phet.colorado.edu/be/inclusive-design/features
- **Amplify Desmos:** its official resources describe live teacher views of student thinking, pacing/pausing/sync controls and responsive feedback that explains mathematical meaning instead of merely marking answers right or wrong. Rander's opportunity is to extend this insight to every supported subject, with each feedback item attached to a textbook evidence block and misconception category. Source: https://service.amplify.com/article/9269315-amplify-desmos-math-program-resources
- **Khan Academy mastery:** its 2026 help documentation describes skill states from not-started through mastered, with levels able to move up or down as new evidence arrives; teacher tools include class snapshots and recommended assignments. Rander should preserve the useful skill-level view but disclose the evidence behind a recommendation and avoid treating a single quiz as permanent mastery. Sources: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery and https://support.khanacademy.org/hc/en-us/articles/14799047733645-What-teacher-tools-are-available-on-Khanmigo
- **Duolingo user feedback:** a December 2026 WIRED report documents complaints from a sample of long-time users about interruptions, game layers, subscription prompts and perceived gaps between app practice and conversational ability. This is qualitative reporting, not representative survey evidence. Rander should keep motivation optional and measure independent transfer, not streaks alone. Source: https://www.wired.com/story/duolingo-went-ai-first-some-power-users-are-rage-quitting/

### Additional Rander product requirements

1. Every interactive visual must provide a keyboard/touch route, meaningful accessible description, and a reduced-motion or static equivalent.
2. Downloaded lesson text and core diagrams should remain usable offline; network-dependent media must degrade gracefully.
3. Feedback should identify the likely misconception, cite the exact lesson block, and offer a relevant next action rather than only a correctness label.
4. Skill mastery should be revisable and evidence-based, with an explanation of what response history changed the learner's state.
5. Engagement systems must never obstruct lesson progression; streaks and rewards remain optional and secondary to learning transfer.
6. Live classroom insights should surface patterns across a class while preserving individual privacy and allowing the teacher to inspect the student's actual response.



## Adaptive learner modeling research — 27 December 2026

### What the strongest products demonstrate

- **Khan Academy mastery states:** the platform exposes Not Started, Attempted, Familiar, Proficient and Mastered states, and explicitly permits levels to move down when later evidence shows a gap. This is better than a one-time pass/fail badge. Its current documentation describes progression using exercises, quizzes, unit tests and course challenges: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery
- **Duolingo adaptive practice:** its teaching-method documentation describes adjusting exercise order and difficulty using learner strengths and weaknesses, while spaced repetition revisits material over time: https://blog.duolingo.com/duolingo-teaching-method/
- **Duolingo retention modeling:** the original half-life regression paper estimates how likely a learner is to recall an item over time. A 2026 workshop paper revisits the approach with emphasis on explainability: https://research.duolingo.com/papers/settles.acl16.pdf and https://proceedings.mlr.press/v339/ilidio26a.html
- **OECD 2026:** its Digital Education Outlook describes learning analytics and process-aware feedback that can be contextualized to a learner's task and study content: https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/generative-ai-for-human-skill-development-and-assessment-implications-for-existing-practices-and-new-horizons_7812941f.html

### Design weaknesses and Rander's response

1. **A mastery badge can hide how it was earned.** Rander records independent, hinted and solution-assisted attempts separately; solution-viewed answers cannot prove independent mastery.
2. **A correct answer today is not proof of durable learning.** Rander requires delayed retrieval and transfer evidence before the strongest mastery state is awarded.
3. **A fixed sequence can ignore prerequisite gaps.** Rander's curriculum-owned skill graph blocks a downstream skill until prerequisites have sufficient evidence.
4. **Opaque personalization can undermine trust.** Rander exposes evidence counts, reasons, review dates and source block references. Its current score is explicitly a heuristic, not a calibrated probability.
5. **Automated diagnosis can hallucinate misconceptions.** Rander aggregates only labels supplied by an approved teacher-reviewed misconception taxonomy; it does not infer a diagnosis from free-form text.
6. **Practice can drift outside the curriculum.** Rander's learner model and path planner do not generate questions or explanations; recommendations carry source block IDs and must resolve to approved curriculum material.

### Validation still required

The model's thresholds and review intervals are engineering defaults, not proven optimal values. Rander must run longitudinal studies with Iraqi students across subjects, grades and question types; compare delayed retention and transfer against a baseline; inspect fairness across device/network conditions; and allow teachers to correct mistaken skill mappings. No predictive-accuracy claim should be made before this validation.


## Learner dashboard and mastery measurement — 27 December 2026

### Current product evidence

- Khan Academy's 2026 student dashboard documents a dedicated mastery card, a learning queue ordered by due work, weekly and unit missions, and history views. This validates that learners need both a high-level mastery snapshot and a clear next action, not just a list of lessons: https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard
- Khan Academy's current mastery guidance states that skill levels can move up or down as students complete exercises, quizzes, unit tests and course challenges. Its course mastery percentage counts skills at Proficient or Mastered against all skills in the course: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery and https://support.khanacademy.org/hc/en-us/articles/48411237993357-How-is-my-mastery-percentage-calculated
- Khan Academy's Readiness Check is designed to identify prerequisite gaps before new material and can be paused without affecting mastery. This is a useful distinction between diagnostic assessment and graded mastery evidence: https://support.khanacademy.org/hc/en-us/articles/47686822980365-What-is-the-Readiness-Check
- Duolingo's research group publishes a spaced-repetition dataset with 13 million learner-word pairs, while the 2026 HLR paper revisits explainable personalized scheduling. These results support learning from longitudinal practice data, but the language-learning parameters must not be copied uncritically into science, mathematics or humanities: https://research.duolingo.com/ and https://proceedings.mlr.press/v339/ilidio26a.html

### Rander product decisions and safeguards

1. Show course mastery against the full curriculum skill inventory; do not inflate the percentage by dividing only by skills the learner attempted.
2. Keep unattempted, assessed, due-for-review and unverified/ambiguous skills visibly distinct.
3. Never resolve duplicate assessment snapshots by silently taking the first record. Mark the skill unverified until the application supplies an authoritative latest snapshot.
4. Keep a readiness/diagnostic check separate from graded evidence until its blueprint, scoring and teacher policy explicitly allow mastery updates.
5. Expose the learning queue's reason and exact curriculum source blocks. A recommended action must never become an excuse to generate out-of-book exercises.
6. Treat dashboards as a decision aid, not a gamified score. Avoid streak pressure and never equate time-on-task with learning.

Rander's new progress summary implements the full-curriculum denominator and ambiguity safeguards as a pure projection. It is not yet connected to a student dashboard, persistent event store or authenticated learner identity.


## Learning queue, readiness diagnostics and long-term retention — 27 December 2026

### Fresh product checks

- Khan Academy's 2026 student dashboard combines mastery, assignments, history and a due-date-sorted learning queue. Its path and list views make the next task visible, and the teacher reports expose skill-level evidence: https://support.khanacademy.org/hc/en-us/articles/46935588089997-How-do-I-use-the-student-dashboard and https://support.khanacademy.org/hc/en-us/articles/38555649696397-How-is-a-student-s-learning-queue-organized-on-Khan-Academy-reimagined
- Khan Academy's Readiness Check is explicitly diagnostic: it identifies prerequisite needs and does not itself change mastery, streaks or rewards; follow-up practice can contribute to progress. The current described Readiness Check is math-specific, so Rander should treat diagnostic assessment as a reusable design pattern, not copy its subject scope: https://support.khanacademy.org/hc/en-us/articles/47686822980365-What-is-the-Readiness-Check and https://support.khanacademy.org/hc/en-us/articles/47777700878605-Does-the-Readiness-Check-affect-my-students-mastery-streaks-or-Gems
- Duolingo's 2026 HLR paper revisits personalized spaced repetition and explainability. Its underlying prior work predicts recall of lexical items; that is a useful method reference, not a ready-made model for mathematics, biology, history or physics: https://proceedings.mlr.press/v339/ilidio26a.html and https://research.duolingo.com/papers/settles.acl16.pdf

### Product lessons and known trade-offs

1. A due-date-first queue is easy to understand but can confuse assignment urgency with learning need. Rander should display both separately: teacher deadline and evidence-based review priority.
2. Diagnostic checks should identify prerequisite gaps without automatically awarding mastery. Only approved follow-up learning evidence should change mastery.
3. A visual path helps orientation, but a list/table view is important for accessibility, filtering, and learners who prefer direct navigation.
4. Spaced repetition needs explicit task-type metadata and longitudinal evidence. Rander must not guess that a normal quiz was a delayed retrieval or transfer task.
5. Language-learning recall models should not be applied to other school subjects without subject-specific validation.

### Rander implementation in this update

The progress event contract now preserves explicitly authored learning mode, response time and learner confidence. The learner intelligence projection calls the conservative long-term mastery model only when the mode metadata is complete, teacher review is resolved, and at least two distinct approved questions have independent correct evidence. Missing metadata remains unavailable rather than being inferred. This is a domain-engine integration, not yet a dashboard or database integration.

## Assessment evidence pipeline benchmark — 27 December 2026

### Fresh competitor review

- Khan Academy's current teacher reporting separates activity overview, skill-level reports, mastery goals, assignment scores and individual learner reports. The class skills report supports course/unit/mastery filters and drill-down to individual learners. This is strong operational design: teachers can move from a class pattern to a specific learner and skill without losing context. Sources: https://support.khanacademy.org/hc/en-us/articles/360031129891-What-reporting-options-are-available-on-Khan-Academy-for-teachers and https://en.khanacademy.org/khan-for-educators/khan-for-educators-advanced-course/x2e5750eab575b791%3Ausing-ka-reports-to-personalize-learning/a/navigating-the-class-skills-report
- Khan Academy's 2026 materials emphasize progress monitoring, errors, growth trends and teacher intervention workflows. Rander should adopt the drill-down and actionable grouping pattern, but attach each flagged skill to verified textbook blocks and keep the teacher's evidence trail visible. Source: https://www.khanacademy.org/math/algebra-1-tx/x36b5a29ce1c3a684%3Aimra-2026/x36b5a29ce1c3a684%3Aimra-2026-evidence/a/imra-2026-evidence
- Duolingo's research program uses longitudinal practice data, including response times and repeated recall observations, and its 2026 HLR paper focuses on explainable personalized spaced repetition. This supports recording task mode and temporal evidence, but does not validate a universal forgetting model across school subjects. Sources: https://research.duolingo.com/ and https://proceedings.mlr.press/v339/ilidio26a.html

### Gaps Rander should avoid

1. A dashboard can show mastery levels while hiding how an answer became evidence. Rander must preserve the assessment event, activity mode, assistance, exact question identity and lesson block references behind every derived state.
2. A score or mastery badge can look more certain than its measurement model. Rander should expose why a state is unavailable or provisional, and avoid presenting heuristic estimates as calibrated probabilities.
3. A teacher dashboard can identify weak skills but still leave teachers to reconstruct the source manually. Rander should provide one-click drill-down from class-level pattern to learner attempt, criterion, exact textbook/activity block and teacher decision.
4. Language-learning repetition research is not a substitute for validation in other domains. Rander's review scheduling must remain conservative until longitudinal Iraqi student data supports subject-specific parameters.

### Implementation delivered in this branch

The new `assessment-ledger-bridge.ts` now joins finalizable, source-traceable feedback to the append-only progress ledger. Unlike a generic event append, it requires every assessment criterion to identify an exact lesson block, rejects citation-only references for mastery updates, carries explicit authored learning mode and assistance, checks learner/lesson/content scope, and supports idempotent retries. Its tests are authored but not executed. The bridge is still a domain layer: authentication, approved-activity verification, transactional persistence and teacher/class dashboards remain outstanding.

## Teacher class analytics and assessment provenance — 27 December 2026

### Current competitor patterns checked

- Khan Academy's 2026 teacher reporting exposes activity, skill, assignment, and individual-student drill-down views. The Class Skills report supports course/unit/mastery filters and links from a skill to the students' individual mastery details. Its individual student report includes an activity log and skill/assignment views. Sources: https://support.khanacademy.org/hc/en-us/articles/360031052391-How-do-I-use-reports-to-view-my-student-s-Mastery-and-Assignment-scores and https://support.khanacademy.org/hc/en-us/articles/7263187791373-How-do-I-use-the-Individual-Student-Report
- Google Classroom provides class insights for patterns such as consecutive missing assignments, grade trends, late submissions and completion changes; some class-level insights and practice-set analytics require paid Education editions. This is a useful reminder that teacher analytics can be operationally valuable but may be fragmented by product tier and activity type. Sources: https://support.google.com/edu/classroom/answer/18117192?hl=en and https://support.google.com/edu/classroom/answer/16643267?hl=en
- Khan Academy's newer interim assessment reporting adds class score distribution, domain performance, student growth and "explain your thinking" views. These help teachers see more than a single overall score, but Rander should go further by retaining exact source-block provenance for every criterion and attempt. Source: https://support.khanacademy.org/hc/en-us/articles/44936356368269-How-can-teachers-use-interim-assessment-performance-reports

### Rander's design response

1. Class-wide flags require both a minimum cohort and a configurable share of learners with a concern. Small cohorts are labelled insufficient rather than being described as a class problem.
2. Teacher-review cases are separated from repeated independent errors. A teacher's unresolved queue must not be hidden by later learner submissions.
3. Every class signal carries source block IDs and learner-level drill-down identifiers; class aggregation never generates a diagnosis or new exercise.
4. Official curriculum and learner-upload evidence stay separate.
5. The class layer does not rewrite learner mastery. It aggregates evidence into a teacher action view and leaves final pedagogical decisions to the teacher.

### Implementation delivered in this update

- Added `teacher-class-insights.ts`, a pure class-level aggregation engine with minimum-cohort and concern-ratio thresholds, content-scope isolation, duplicate-learner exclusion, source-linked support signals and a separate unresolved teacher-review queue.
- Added tests for small-cohort caution, concern thresholds, review queue provenance, scope isolation, duplicate identity exclusion and invalid configuration.
- Strengthened `assessment-ledger-bridge.ts`: a record now requires an approved/published lesson, a server-loaded approved activity blueprint, an item identity present in that blueprint, matching activity source exercise and learning mode, and criterion-level references to the selected exercise block.
- Tests are authored but have not been executed. Server-side class authorization, authoritative blueprint loading, transactional persistence and an actual teacher UI remain outstanding.

## Lesson motion and visual teaching research addendum — 27 December 2026

### Verified product patterns

- **Duolingo:** learners can disable lesson animations through account/device accessibility settings. Its design team describes animation as an attention-directing device, and Apple’s design feature describes character reactions as part of the lesson feedback experience. Rander should use motion to focus attention and communicate progress, while allowing a learner to reduce it.
- **Khan Academy:** accessibility settings include reduced motion and alternatives for visually dependent content. Rander should not make learning information available only through movement or color.
- **Brilliant:** its product description emphasizes step-by-step visual tutoring, sketching on a shared canvas, hints and adaptive learning plans. Rander can adopt the visual, interactive pacing principle without copying the product's content model; its own content remains bounded by the selected official textbook and activity-book evidence.

### Risks and product responses

| Risk to avoid | Rander design response |
|---|---|
| Motion becomes decoration and competes with the explanation | Animate only instructional events: reveal, sequence, transformation, comparison, focus and feedback |
| Learners cannot control pace | Keep pause, restart, scene navigation, seeking and selectable playback speed visible |
| Motion sensitivity or accessibility needs | Respect OS reduced-motion preferences and provide an in-player override; preserve equivalent information |
| Dense scenes overwhelm smaller screens | Use responsive reflow and eventually scene-specific compact layouts; do not simply shrink all text |
| Heavy animation harms low-powered devices | Prefer bounded CSS/SVG animation, avoid unnecessary continuous loops, and measure performance on representative tablets |
| Student loses their place | Display current scene, total scenes and overall progress; future student route must persist resumable progress server-side |

These are product design decisions derived from documented product features and accessibility guidance. They are not claims that user testing has already validated Rander's implementation. Iraqi student/teacher usability testing and device-performance measurements are still required.

Sources:
- Duolingo animation settings: https://duolingotest.zendesk.com/hc/en-us/articles/360058189572-How-do-I-enable-disable-animations
- Duolingo visual design and attention: https://blog.duolingo.com/shape-language-duolingos-art-style/
- Apple Developer, Behind the Design: Duolingo: https://developer.apple.com/news/?id=jhkvppla
- Khan Academy accessibility settings: https://support.khanacademy.org/hc/en-us/articles/360015623271-Khan-Academy-s-accessibility-settings
- Brilliant interactive tutoring product description: https://play.google.com/store/apps/details?id=org.brilliant.android

### Rander implementation follow-through

The reusable lesson player now includes 0.75×–1.5× playback speed, a learner-facing full/reduced motion override, restart, explicit scene position, and an immersive fullscreen presentation mode. The presentation editor continues to preview the same player, so teachers review the learner-facing timing rather than a separate approximation. Student-facing published lesson routing, server authorization, durable progress/resume, responsive scene reflow and device performance testing remain outstanding.


## Accessibility and learner control research addendum — 27 December 2026

### Newly checked product evidence

- Khan Academy Reimagined's accessibility guidance (updated 13 November 2026) documents reduced motion, screen-reader support, keyboard navigation, visually-independent content options, captions and playback speed controls. This supports treating accessibility and learner pacing as core lesson-player requirements, not optional polish: https://support.khanacademy.org/hc/en-us/articles/46935855939469-What-accessibility-features-are-available-in-Khan-Academy-Reimagined
- Desmos' accessibility conformance report documents pause control for motion animations, recognition of `prefers-reduced-motion`, accessible computational feedback and no flashing content. Rander should likewise make motion stoppable and keep status feedback available through accessible semantics: https://www.desmos.com/acr?lang=en
- Khan Academy's engineering account of rebuilding interactive graphs describes the need to make graph interactions visually distinguishable, keyboard-operable and screen-reader compatible. This is particularly relevant to Rander's future geometry and graph controls: https://blog.khanacademy.org/rebuilding-graphs-for-accessibility-inside-khan-academys-inclusive-designrebuilding-graphs-for-accessibility-inside-khan-academys-inclusive-design/
- A 2025 qualitative study of adaptive learning interfaces reported that learners sometimes failed to notice adaptive behavior, valued interactivity and immediate feedback, and criticized low-interactivity experiences. This is a research finding from that study, not a universal ranking of platforms: https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1672081/full
- A surfaced Khan Academy App Store review describes dissatisfaction with a retake lowering a previously higher score. This is one review, not proof of a widespread defect; it is nevertheless a useful design prompt for Rander to distinguish latest attempt, best attempt and long-term mastery rather than collapsing them into one number: https://apps.apple.com/us/app/khan-academy/id469863705?see-all=reviews

### Product decisions for Rander

1. Keyboard support must be present in the lesson player itself, not only in global navigation. The current player now supports Space (play/pause), arrows (five-second seek), Home and End when the player region is focused.
2. Announce scene changes to assistive technology, but do not announce frame-by-frame progress continuously. This avoids turning smooth animation into a stream of disruptive screen-reader announcements.
3. Motion settings, speed, captions and pause must remain learner-controlled. Essential learning content must never depend on color, sound or animation alone.
4. In future interactive diagrams, points, handles, sliders and graph values need keyboard equivalents and accessible textual descriptions, not pointer-only interaction.
5. Keep assessment history semantically separate: latest response, best result, independent retrieval evidence and mastery are distinct facts and should remain inspectable.

The keyboard player controls and limited scene announcements have been implemented in the reusable player. Full screen-reader validation, real device testing, interactive graph keyboard support and student-route integration have not yet been performed.
## Scene navigation, consistency and cognitive-load research addendum — 27 December 2026

### Verified patterns and limitations

- Khan Academy Reimagined documents learner-configurable reduced motion, captions, playback speed, keyboard navigation and screen-reader support. This reinforces that a rich lesson player should expose pace and accessibility controls together, rather than treating them as unrelated settings: https://support.khanacademy.org/hc/en-us/articles/46935855939469-What-accessibility-features-are-available-in-Khan-Academy-Reimagined
- Duolingo's 2026 design write-up describes redesigning its core tabs because independently evolved areas had inconsistent typography, alignment and spacing. Its team reports higher engagement across tabs after a more consistent design system. Rander should therefore apply one motion grammar, type scale and spacing system across explanation, worked examples and questions rather than styling each screen independently: https://blog.duolingo.com/core-tabs-redesign/
- A 2026 systematic evaluation of eight mobile language-learning applications found differences between popularity, design quality and pedagogical quality; the study reported that Duolingo's gamification strengths did not eliminate limitations in content and pedagogy, while Busuu scored strongly in content and pedagogy. This is a language-app evaluation, not a direct benchmark of school-curriculum presentation engines: https://www.emerald.com/aaouj/article/21/2/178/1370209/Evaluating-mobile-language-learning-apps-for
- OECD's 2025 review reports that interactive feedback can support engagement and responsive adjustment, but XR experiences may be overstimulating and have cost/equity barriers. Rander should use lightweight, optional motion and meaningful feedback rather than assuming more immersive effects always improve learning: https://www.oecd.org/content/dam/oecd/en/publications/reports/2025/09/the-impact-of-digital-technologies-on-students-learning_14095366/9997e7b3-en.pdf

### Product decisions implemented in this round

1. Add a scene/chapter navigator so learners can inspect the structure and revisit a particular explanation without dragging the timeline to an approximate position.
2. Pause playback when a learner deliberately selects a scene; navigation should not unexpectedly resume while they read or inspect it.
3. Keep scene navigation horizontally scrollable and keyboard-operable, with current/completed/upcoming states that do not rely on color alone.
4. Reduce avoidable render work by indexing visual states once per scene instead of repeatedly searching the same array for each visual.
5. Preserve source-linked scene order and content; navigation is only a presentation control, not a content-generation mechanism.

These are product design choices based on the cited product documentation and research. They do not establish that Rander outperforms those products; that requires controlled usability and learning-outcome evaluation with Iraqi students and teachers.


## Assessment delivery patterns translated into Rander — 27 December 2026

Moodle's current student quiz guidance documents question navigation, temporary flagging, an unanswered-question summary, autosave, resumable attempts and teacher-configured review visibility. Its review settings separate attempt content, correctness, marks, specific/general feedback and right answers. These are valuable controls, but the breadth of configuration can become cognitively heavy for learners and administrators. Rander's implementation direction is a simpler learner-first flow with explicit practice/exam modes and a single staged disclosure policy rather than scattering visibility switches across question UI. Sources: [Moodle student quiz workflow](https://docs.moodle.org/501/en/mod/quiz/attempt), [Moodle review options](https://docs.moodle.org/404/en/Quiz_configuration).

Rander now adds a concrete authored-provenance handoff: an exercise must explicitly name lesson evidence blocks and its learning mode before it can contribute long-term evidence. This is intentionally stricter than treating any scored response as mastery. It addresses a common integrity weakness in assessment analytics: a correct score alone does not establish which taught content or learning behavior the item measured. The change is a domain integration step, not a deployed server workflow or validated psychometric model.


## Student assessment UX follow-up

Moodle's student quiz workflow documents a useful combination of question navigation, temporary flagging, an unanswered-question summary, autosave, resume, and a review screen. Its review settings also expose separate switches for the attempt, correctness, marks, specific feedback, general feedback, and right answers. These patterns reduce lost work and help students revisit uncertain items, but broad configuration matrices can create setup complexity and the student can encounter different answer visibility across question types. Sources: https://docs.moodle.org/501/en/mod/quiz/attempt and https://docs.moodle.org/26/en/Quiz_settings.

Rander's current single-exercise card borrows the low-friction flag/review pattern and explicit completion state, while locking the submitted response and requiring a deliberate new-attempt action. It also makes device-local persistence visible instead of presenting it as account sync. This is a focused formative-practice component, not yet the full exam experience: whole-attempt navigation, unanswered summary, IndexedDB command queue integration, authenticated resume, and secure server-side question delivery remain future work. A usability study with Iraqi learners and teachers is still required before claiming the flow is better than established products.


## Assessment reliability benchmark: queue coordination and recovery

The current Moodle 5.2 student guide documents question navigation, temporary flags, an unanswered-attempt summary, resuming saved answers, and configurable autosave. It also documents a practical weak point: when a connection drops, the student may be prompted to note recent responses; autosave is configurable and its default interval is two minutes. This means an LMS autosave promise should not be confused with a guarantee that every keystroke is safely acknowledged under every network failure. Source: https://docs.moodle.org/502/en/Using_Quiz.

Canvas New Quizzes documentation describes a range of item types and accessibility support, while the student guide notes that question presentation and resume behavior depend on instructor configuration. The coexistence of Classic and New Quizzes can also mean different workflows inside one LMS. Sources: https://community.instructure.com/en/en/kb/articles/662768-what-is-new-quizzes and https://community.instructure.com/en/instructure/kb/articles/661351-how-do-i-take-a-quiz-in-new-quizzes.

Rander engineering decision: keep student interactions consistent and simple, distinguish a local pending save from a server-confirmed save, serialize local commands, and use an atomic expiring queue-head lease across tabs. The lease prevents routine duplicate dispatch within one browser profile; it is not a replacement for server idempotency because a request can outlive its lease. No claim of better overall product quality is made without learner usability tests and production reliability measurements.


## Assessment reliability refinement — 27 December 2026

Moodle's current quiz guidance documents question navigation, temporary flags, an unanswered-question summary, resume behavior, and autosave with an explicit connection-loss warning. Its configurable autosave interval is useful as a baseline, but a fixed interval alone does not communicate whether a specific response is locally queued, sent, or durably committed. Rander should expose those states distinctly and avoid presenting local persistence as server confirmation.

Engineering decisions for Rander:
- Keep free navigation and a review flag for practice; show unanswered and flagged counts before final submission.
- Persist edits locally immediately, serialize transport by attempt revision, and show the states queued locally, syncing, saved on server, offline, or conflict as distinct states.
- Do not silently rebase stale commands from another tab/device. Preserve the conflicting command and later commands for explicit reconciliation.
- Validate payloads as strict JSON before canonicalization. Non-JSON host objects and sparse arrays must fail closed rather than serialize ambiguously.
- Use SHA-256 for deterministic command payload and final-answer digests, but never treat a browser-generated digest as authentication or server proof.
- Keep answer keys and release policy server-only for secure assessments; browser-only practice remains explicitly formative.

Source: MoodleDocs, “Using Quiz” (Moodle 5.2), https://docs.moodle.org/502/en/Using_Quiz


## Assessment workflow review — current documentation checked 27 December 2026

Moodle 5.2's student workflow documents question navigation, temporary flags, a final unanswered-question summary, return-to-attempt behavior, and a connection-loss warning around autosave. Its documented default autosave interval is two minutes. Canvas New Quizzes supports one-question-at-a-time or all-at-once presentation depending on instructor configuration, and may support resuming an unfinished quiz. Canvas also documents accessibility conformance for New Quizzes, while Classic and New Quizzes can coexist and differ in workflow.

Rander should preserve these proven capabilities while avoiding ambiguity between local and remote persistence:
- Keep navigation, flagged-for-review, unanswered summary, and explicit return-to-attempt before finalization.
- Display per-answer persistence state, not a single generic "saved" indicator: local durable, queued, sending, server committed, offline, conflict.
- Keep one consistent interaction model across question presentation modes; make presentation a blueprint setting, not an unrelated second quiz engine.
- Make accessibility part of the question schema and interaction contract: keyboard operation, visible focus, screen-reader labels, non-color status cues, and predictable focus after navigation.
- Use server-authorized disclosure for feedback/results. Browser-side practice is explicitly formative, not a secure assessment.

Sources:
- MoodleDocs 5.2, Using Quiz: https://docs.moodle.org/502/en/Using_quiz
- Instructure, What is New Quizzes? (updated Sep 30, 2026): https://community.instructure.com/en/en/kb/articles/662768-what-is-new-quizzes
- Instructure, How do I take a quiz in New Quizzes?: https://community.instructure.com/en/instructure/kb/articles/661351-how-do-i-take-a-quiz-in-new-quizzes

These are product documentation sources, not independent usability tests. The comparison informs feature parity and architecture, not a claim that Rander has outperformed either platform.


## Community pain-point review — learner and instructor discussions

A small qualitative scan of public Canvas/Moodle discussions surfaced recurring friction reports. These posts are self-selected anecdotes, not representative survey data, so they are treated as hypotheses to validate rather than measured product-wide defects:

- Canvas users describe New Quizzes as clunky or buggy, and report confusion from the coexistence and migration between Classic and New Quizzes: https://www.reddit.com/r/canvas/comments/1tzff4b/what_could_be_better_about_canvas/ and https://www.reddit.com/r/canvas/comments/1u3znuc/how_is_new_quizzes_going_for_you/
- Some students report that pinned questions are harder to revisit than a clearly surfaced flagged-question list, and complain about timer time being consumed during slow quiz loading: https://www.reddit.com/r/uAlberta/comments/1nn167x/canvas_quizzes/
- Instructors report cumbersome question-bank workflows, missing/weak reporting, and clumsy quiz creation: https://www.reddit.com/r/canvas/comments/1tzff4b/what_could_be_better_about_canvas/ and https://www.reddit.com/r/canvas/comments/1ldg5j4/what_annoys_you_most_about_canvas/
- Instructors also describe losing rubric work when they navigate away without an explicit save: https://www.reddit.com/r/Professors/comments/1t365ps/why_dont_canvas_rubrics_have_autosave/

Rander product responses:
- Keep one coherent assessment engine and one shared question-bank workflow; do not fork the student experience into parallel "classic/new" engines.
- Make flagged questions directly filterable and reachable from a compact attempt navigator, with clear unanswered/answered/flagged state and a final review summary.
- Start the assessment timer from the server-authorized attempt start, not from client rendering or delayed asset loading. Expose loading separately from remaining assessment time.
- Make teacher authoring autosave explicit: show unsaved, saving, saved, offline and conflict states; preserve drafts and provide recovery after interrupted sessions.
- Build reporting around question/skill evidence and learner progress, not only login activity or grade totals. Every aggregate must drill down to reviewed evidence and source blocks.
- Validate these hypotheses with structured usability tests across students, teachers, mobile devices and low-bandwidth networks before claiming these changes eliminate the reported pain.



## Multi-question attempt navigation model

Moodle's documented learner flow provides question jumping, temporary flags, an unanswered-question summary, and a return-to-attempt step before final submission. It also warns about lost connectivity when autosave is enabled and supports resuming an unfinished attempt. This is a useful baseline, but a flag should remain a learner reminder rather than silently becoming a hard submission lock.

Rander's new pure navigation model (assessment-attempt-navigation.ts) derives, in immutable snapshot order:
- answered, unanswered, flagged, visited and unvisited counts;
- current question and previous/next availability;
- free navigation versus strict sequential navigation;
- unanswered and flagged question IDs for a final review screen.

Design distinction: unanswered questions are surfaced as incomplete; flagged questions are surfaced as reminders. A flagged-but-answered question does not block submission by itself. This avoids turning a review marker into an unexpected exam rule. The module does not persist flags or answers, authorize navigation on the server, or submit attempts; those remain responsibilities of the UI adapter and trusted attempt service.

Regression coverage includes numeric zero and boolean false answers, empty values, sparse/duplicate/out-of-order question lists, accessor-backed hostile objects, sequential navigation, and final review behavior.

Source:
- MoodleDocs 5.2, Using Quiz: https://docs.moodle.org/502/en/Using_Quiz


## Resumable learner navigation and safer exit — 27 December 2026

Current official product documentation confirms three useful interaction patterns:
- Moodle 5.2 exposes question navigation, temporary flags, a summary of unanswered questions, a return-to-attempt path, and resumption of unfinished attempts. Its documentation also warns students when autosave detects a lost connection.
- Canvas New Quizzes exposes a question navigator with answered/unanswered states and pinning questions for later review.
- Canvas release notes dated 21 November 2026 describe an explicit Save progress & exit confirmation. The safer default is to remain in the attempt (Never mind) unless the student confirms leaving; a timed attempt's clock continues while the student is away.

Rander implementation added in this iteration:
- Navigation checkpoints carry the attempt ID, immutable snapshot digest, runtime revision, current question, visited IDs, flagged IDs, and timestamp.
- Restore rejects checkpoints for another attempt or snapshot, malformed lists, accessor-backed fields, invalid timestamps, and revisions ahead of the trusted runtime revision.
- Checkpoint payloads are explicitly local navigation state; they are not server receipts, do not override the authoritative attempt runtime, and must not be used to extend deadlines.
- Pure session transitions support visit and toggle-flag actions; sequential mode prevents backward jumps while allowing the next question.
- Answered-state calculation now handles structured answers recursively: empty strings/null/empty nested structures are unanswered, while zero and false are valid answers. Unknown question IDs and unsafe draft shapes are rejected.

Product decisions for the upcoming UI integration:
1. Display the question navigator as a persistent, keyboard-operable region with textual status labels in addition to visual marks; never rely on color alone.
2. Use an explicit exit confirmation with the non-destructive stay action as default. Explain whether the timer continues before leaving.
3. Distinguish local draft saved, queued for sync, sending, server committed, offline, and conflict. A local checkpoint must never be labelled as cloud-saved.
4. On resume, reconcile the checkpoint against the pinned snapshot and latest trusted runtime revision before showing it; if stale, recover the authoritative answer state and retain only safe view-state fields.
5. A review pin is a reminder, not an implicit submission lock. Unanswered questions must be clearly surfaced before final submit.

Sources:
- MoodleDocs 5.2, Using Quiz: https://docs.moodle.org/502/en/Using_quiz
- Instructure, How do I take a quiz in New Quizzes?: https://community.instructure.com/en/instructure/kb/articles/661351-how-do-i-take-a-quiz-in-new-quizzes
- Instructure Canvas Release Notes, 21 November 2026: https://community.instructure.com/en/instructure/kb/articles/665154-canvas-release-notes-2026-11-21
