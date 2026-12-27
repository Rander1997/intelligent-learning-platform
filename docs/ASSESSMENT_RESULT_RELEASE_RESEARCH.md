# Assessment result release and student visibility

## Research signals

- Canvas documents separate controls for student responses and correct answers, including final-attempt and date-bounded release: https://community.instructure.com/en/instructure/kb/articles/660995-what-options-can-i-set-in-a-quiz
- A University of Wisconsin support article documents a Canvas New Quizzes issue where enabling automatic feedback could expose general, question-level and answer-specific feedback immediately, independently of grade posting policy or due date: https://kb.wisc.edu/luwmad/153907
- Queen's University explains how result-view settings and manual grade posting interact: https://blogs.qub.ac.uk/digitallearning/blog/student-results-view-new-quizzes/
- Cal Poly's guidance notes distinct defaults and controls for feedback and result visibility: https://canvassupport.calpoly.edu/new-quiz
- UW guidance notes that connectivity and autosave can make quiz logs misleading; release decisions should use authoritative server-side attempt state, not client logs: https://uwconnect.uw.edu/it?id=kb_article_view&sysparm_article=KB0036988

These are product documentation and institutional support reports, not representative prevalence measurements.

## Rander implementation

- Added a pure policy validator and allow-list projection.
- Score, question text, student response, correctness, correct answer and feedback each have independent visibility rules.
- Each rule supports never, immediate, after-final-attempt or scheduled release, with an optional exclusive hide time.
- Scheduled timestamps must be canonical UTC ISO-8601. Invalid policy, malformed result payload or mismatched attempt context fails closed.
- Hidden properties are omitted from the projected object, not returned as null values.

## Security and limitations

- This module is not authentication, authorization, persistence or a live exam integration.
- A trusted server must load the authoritative policy and derive learner identity, attempt number/finality, submission time and current time. Never trust client-supplied final-attempt or time values.
- Hiding fields in the browser is insufficient; the server response itself must omit unreleased fields.
- Gradebook posting and feedback release are distinct policies and need explicit precedence in a future integration.
- Tests were authored but not executed; typecheck, lint and build were not run.
## Learner-safe feedback projection and competitor review — 27 December 2026

### Verified competitor patterns

- Moodle exposes question navigation, temporary flagging, an attempt summary that identifies unanswered questions, and configurable timing for marks, correctness, specific feedback, general feedback and right answers. Its documentation also notes inconsistencies between question types when displaying answers: https://docs.moodle.org/501/en/mod/quiz/attempt and https://docs.moodle.org/501/en/Quiz_configuration
- Khan Academy's interim assessment experience documents one-question-at-a-time testing, multi-part items, multiple response formats (including numeric input, expressions, interactive graphs and short responses), and a slow-down prompt for implausibly fast responses. Its no-backtracking flow is a deliberate test-integrity choice, but should not be copied as a universal learning-mode restriction: https://support.khanacademy.org/hc/en-us/articles/48034028290573-What-do-interim-assessments-look-like
- Brilliant describes guided, visual, stepwise feedback intended to move learners toward an answer without simply revealing it. Its strongest published examples focus on math and coding, so Rander should generalize the pedagogy without inheriting the subject limitation: https://brilliant.org/faq/ and https://brilliant.org/about/

### Design decisions for Rander

1. Separate practice behavior from exam behavior. Practice may allow hints, retries and staged feedback; a formal assessment may defer feedback and lock navigation according to teacher policy.
2. Keep a learner-visible question navigator, flagged-for-review state and an unanswered summary as first-class assessment affordances. Do not force a one-question-at-a-time no-backtracking flow on every lesson.
3. Support multiple interaction families across subjects, but only expose a control when its response schema and grading/review path are actually implemented.
4. Stage feedback: first acknowledge save/receipt, then show criterion-level reasoning when permitted, and reveal answer keys only when the release policy authorizes them.
5. Do not leak choice-specific feedback while the attempt is in progress. Moodle supports configurable feedback timing; Rander must enforce that policy at the server/data projection boundary rather than merely hiding feedback visually.

### Implemented correction

`projectLearnerAttemptView` now removes both the question scoring object and each choice's feedback field while preserving those fields in the immutable snapshot for authorized review. A regression test verifies that the learner projection cannot reveal either a correct-choice ID or explanatory feedback text.

These competitor observations are product documentation, not independent comparative usability findings. Rander still requires student/teacher testing across Arabic RTL and the target school subjects.
