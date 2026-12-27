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
