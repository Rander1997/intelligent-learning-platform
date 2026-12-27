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
