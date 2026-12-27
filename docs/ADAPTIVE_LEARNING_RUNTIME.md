# Adaptive Learning Runtime

## Purpose

The runtime is a pure orchestration boundary for one learner and one approved lesson. It connects the existing lesson storyboard, evidence-led teaching planner, and approved-item practice scheduler into one deterministic next-step descriptor.

It does not persist attempts, authenticate learners, authorize curriculum records, generate questions, author explanations, or render a student route. The caller must supply the authenticated learner identity and already-authorized lesson and item records from a trusted server.

## Decision flow

1. Reject malformed, unapproved, uncited, duplicate, cross-learner, future-dated, or out-of-lesson evidence.
2. Build a storyboard from the exact lesson's existing blocks.
3. Run the evidence-led teaching planner using the same lesson blocks and explicit exercise-to-assessment-item links.
4. For independent checks, independent rechecks, and targeted practice, select only pre-approved assessment items in that lesson.
5. For a rubric/teacher-diagnosed representation issue, return the corresponding source-linked visual scene(s); for other diagnosed issues, return the linked source scene(s).
6. When mastery is established, surface due spaced-review items if available; otherwise return a mastered state.
7. Recompute the complete output in the safety validator so a changed/tampered plan is rejected.

## Source and ownership guarantees

- Every lesson block must have valid citations.
- Every assessment item must be approved, belong to the exact lesson, and point to an existing exercise block.
- Each item's citation keys must be a subset of the source exercise block's citation keys.
- Every attempt must belong to the requested learner, reference a registered assessment item, include that item's exercise block, and not be future-dated relative to the supplied clock.
- Official curriculum and learner-upload study scopes are explicit and remain distinct in the output. The caller still owns authorization and storage isolation.
- No question, explanation, analogy, answer key, or external curriculum material is created by this runtime.

## Competitive design synthesis

The design combines several proven patterns while addressing their fit limitations for a multi-subject local-curriculum platform:

- Khan Academy's personalized Mastery Challenges and Learning Paths use prior skill work and review needs to guide practice. Rander adopts evidence-led sequencing but binds every item to the exact approved lesson and textbook edition supplied by its caller.
- Quizlet Learn adapts question formats and revisits difficult material; its AI Practice Tests can transform uploaded study material into tests. Rander's runtime deliberately does not generate new questions at this orchestration stage: it selects only teacher-approved items already linked to the chosen lesson.
- Anki's FSRS supports desired-retention tuning and workload-aware scheduling. Rander currently retains a transparent 1/3/7/14/30-day starter heuristic; it is not FSRS and must not be presented as an individually calibrated forgetting model.
- Brilliant emphasizes visual, interactive, stepwise learning and tutor guidance. Rander routes learners back to the source-linked visual scenes already authored for their textbook lesson rather than substituting generic off-curriculum content.

The result is a curriculum-grounded composition of these patterns, not a claim that this first pure runtime is empirically superior. Calibration, learner studies, and comparative outcomes are still required.

## Tests and limitations

The focused Node test file currently declares 14 cases for the runtime boundaries, mastered-state routing and orchestration paths. These tests have not been executed in this environment. Typecheck, lint and production build have not been run. No GitHub Actions were invoked.

Persistence, server authorization, authenticated session wiring, item-bank/database adapters, live student route integration, teacher authoring UI and empirical scheduling calibration remain future work.
