# Assessment feedback disclosure policy

## Purpose
The policy engine controls when a learner may see feedback. It does not grade answers, author explanations, or return answer text. It returns IDs for already approved feedback assets; a trusted runtime resolves them only after authorization.

## Product research and Rander decisions
- Moodle quiz review controls demonstrate the value of separating reviewable dimensions: attempt, correctness, marks, specific/general feedback, and the correct response. Rander models these as separate permissions instead of one broad “show feedback” switch.
- Khan Academy mastery/practice flows reinforce that feedback and demonstrated mastery are different states. Rander therefore never treats hint use, answer-key exposure, or explanation viewing as independent mastery evidence.
- The design balances actionable feedback with productive retrieval: staged hints, explicit attempt thresholds, teacher-gated answer keys, and explanation timing are independent policy decisions.

This is a focused synthesis of documented product capabilities, not a claim that every competitor uses the same internal algorithm. The curriculum owner must review the policy selected for each assessment.

## Contract
The planner receives an authenticated learner ID, one lesson ID, an approved item registry, per-item disclosure policies, approved feedback assets pinned to exact item/lesson/source/citations, validated attempt history, and a trusted planning timestamp. It returns a disclosure projection and asset IDs only; it never returns feedback text.

## Safety rules
1. No disclosure before a submitted attempt.
2. The latest attempt determines current state; stable attempt IDs break equal-timestamp ties.
3. Ambiguous grading (needs-review) halts automated hints, correctness, explanation, and answer-key disclosure pending teacher review.
4. Hints are staged; only the next unused hint is recommended.
5. Correctness, explanation, and answer-key disclosure are independent policy dimensions.
6. Answer keys can be disabled, released after a bounded attempt threshold, or gated on explicit teacher review of the latest attempt.
7. Assets with mismatched item, lesson, source block, citation order, approval state, or registry membership are excluded.
8. The safety verifier recomputes the plan and rejects altered permissions.

## Boundaries and production requirements
- Pure policy engine only: no grader, authorization layer, UI, API, or durable attempt store.
- The caller must authenticate the learner, authorize the exact lesson, validate and persist attempts server-side, and supply a trusted registry.
- The engine returns asset IDs, not text or URLs. Resolve private assets only after server-side authorization.
- An asset stage is not proof that the learner viewed it. The attempt writer must persist hint exposure atomically and derive hintsUsed from trusted events.
- Teacher review must be an authenticated, auditable event. Never accept teacherReviewed from a learner client.
- Attempt thresholds count recorded attempts in the supplied lesson history; they are not fraud-resistant until stored and deduplicated transactionally.
- Feedback exposure and assisted success do not count as independent mastery.

## Validation
Eighteen focused Node test cases are authored for secrecy before submission, staged hint progression, correctness separation, attempt thresholds, teacher review, ambiguous grading, source lineage, learner isolation, and tamper detection. Tests have not been executed in this environment.

## Primary product references

- Moodle quiz review matrix and its review windows: https://docs.moodle.org/26/en/Quiz_settings
- Moodle question behaviours, including deferred feedback, manual grading, and interactive multiple tries with hints: https://docs.moodle.org/402/en/Question_behaviours
- Khan Academy learner workflow, practice, unit tests and personalized mastery challenges: https://www.khanacademy.org/resources/students/resources-for-students/a/getting-started-with-khan-academy

### Specific lessons from the comparison

Moodle's granular review controls are a strong foundation: it separates the submitted attempt, correctness, marks, specific feedback, general feedback and right answer across different time windows. Its documentation also notes dependencies between review controls and differences in how answer displays behave across question types. Rander's policy avoids a single coupled review matrix: each disclosure decision is represented independently, and every feedback asset must match the exact item/source lineage.

Moodle's interactive multiple-tries behaviour demonstrates the value of hints after incorrect attempts, while deferred/manual grading highlights the need to hold ambiguous or human-graded responses. Rander formalizes these as staged hint assets and a hard review hold.

Khan Academy's documented workflow combines practice, quizzes, unit tests and personalized mastery challenges. Rander adopts the separation between practice and evidence of mastery but does not copy a fixed challenge size; its assessment blueprint and learner evidence engines determine scope from the approved curriculum and skill registry.

Moodle also documents deferred feedback and manual grading as separate behaviours. Rander's hold state follows the same useful distinction: an unresolved response is not silently treated as incorrect, and no automated answer disclosure occurs while human grading is pending.

- Ambiguous asset registries fail closed: hint stages must be contiguous from stage 1, and duplicate stages, duplicate answer keys/explanations, or duplicate correctness variants are rejected rather than resolved arbitrarily.
