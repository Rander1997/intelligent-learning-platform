# Learning Attempts, Feedback and Mastery

## Purpose

This layer defines a reusable record of learner work across every subject and curriculum. It is separate from any single UI, subject engine, AI provider or storage vendor.

The intended flow is:

1. A lesson supplies an exercise with a stable exercise ID and skill IDs.
2. A subject-aware verifier evaluates the response against explicit criteria and trusted source references.
3. The assessment is validated before storage.
4. Assistance is recorded separately from correctness.
5. Skill progress is derived from the attempt history; hints and revealed answers never count as independent mastery.
6. A transparent review date is calculated for later retrieval practice.

## Attempt contract

The learning-attempt/1.0 record stores learner, curriculum and textbook-edition context; lesson, exercise, subject and skill IDs; response kind; assistance level; verdict, score, confidence, review flag and criterion-level observed/expected evidence; timestamp and session ID.

The record is append-only in the local adapter. attemptId is an idempotency key: retrying the same save does not create a second attempt. The browser adapter is device-local only; it is not authentication, cross-device sync, a server backup or a security boundary.

Do not store raw audio/video blobs or sensitive learner profile data in this record. Keep large drawing/audio artifacts in a separately managed, access-controlled asset store and reference them with artifactRef.

## Assessment safeguards

- Raw responses are not graded by this module. A subject-specific verifier must create the assessment.
- A correct verdict requires every criterion to be met.
- An incorrect verdict requires at least one explicit unmet criterion.
- Partial and unassessed criteria cannot silently become a fully correct result.
- Low-confidence, unassessed or ambiguous feedback must be flagged for review.
- Source references are carried with criterion evidence so feedback can be traced to lesson/book evidence.
- Structural validity is not proof that the verifier's judgment is factually correct.

## Independent mastery

The default policy is intentionally conservative and provisional:

- at least 3 independent correct attempts;
- on at least 2 distinct calendar days;
- the most recent 3 independent attempts are all correct;
- no hint, worked-example use or answer reveal in an attempt counted as independent.

The policy is configurable. These values are product defaults, not validated psychometric cut scores. Before production claims, calibrate thresholds against teacher-labelled examples, grade/subject/curriculum cohorts and delayed-transfer outcomes. A mastery label must always be explainable by the evidence shown in the progress record.

Assisted success remains useful learning evidence, but is reported separately and does not inflate independent mastery. A later independent error removes the mastered state until the evidence threshold is met again.

## Review scheduling

The first transparent schedule uses one day after an incorrect/review-required/assisted attempt and 1, 3, 7, 14 and 30 days for consecutive independent success. It is a scheduling heuristic, not an assertion that these intervals are optimal for every subject or learner. Future calibration should consider difficulty, forgetting curves, age, curriculum pacing and actual delayed recall.

## User and teacher experience principles

Competitive research and user feedback point to recurring product risks:

- Duolingo users criticize ads, upgrade prompts, energy/heart limits, forced game elements, repetitive content and perceived AI quality regressions. The platform must never ration a learner's ability to correct a mistake or make successful study consume a learning quota.
- Khan Academy teachers have reported that interface changes can make assignments, learner scores and course mastery harder to find. Progress views must keep a stable, searchable course-level summary alongside skill-level evidence and retain clear views of what needs attention.
- Gamification should be optional and subordinate to learning. Streaks, points or badges must not substitute for mastery evidence.
- Teachers and parents need actionable evidence: which skill, what the learner did, what criterion was missed, whether help was used, and what to assign next.

These are reported user experiences, not universal findings about every user or every release.

## Current implementation boundary

Implemented:
- subject-neutral attempt contract and strict validation;
- criterion-level evidence and assessment consistency checks;
- independent-versus-assisted distinction;
- conservative skill progress derivation and explainable mastery evidence;
- deterministic review scheduling;
- device-local append-only storage, duplicate-submit protection, backup and malformed-data recovery;
- automated tests across language, science and humanities subject identifiers.

Not yet integrated:
- student exercise submission UI;
- subject-specific grading/verifier implementations;
- live connection to published lesson exercise blocks and their skill metadata;
- teacher/parent dashboard and assignment workflows;
- authenticated cloud persistence and cross-device sync;
- real-world benchmark calibration and delayed-transfer evaluation.

Do not describe this as a live student assessment pipeline until those integrations exist.

## Research references

- WIRED, December 18, 2026, on user criticism of Duolingo's AI-first changes, forced game elements, ads, upgrade prompts and Energy restrictions: https://www.wired.com/story/duolingo-went-ai-first-and-some-power-users-are-rage-quitting/
- Khan Academy teacher community, August 2026, on difficulty finding scores, retry needs and assignments after the redesigned experience: https://support.khanacademy.org/hc/en-us/community/posts/48147627629965-Teachers-what-do-you-think-of-the-changes-in-Khan-Academy-Reimagined
- Khan Academy teacher community, August 2026, requesting a course-level mastery percentage for monitoring growth and reassessment readiness: https://support.khanacademy.org/hc/en-us/community/posts/47997843680141-Course-Mastery
- Duolingo Google Play reviews, including both positive learning reports and user-reported grading bugs: https://play.google.com/store/apps/details?hl=en&id=com.duolingo


## Learner-visible history protection

The dashboard progress panel now exposes a JSON recovery archive containing the current attempt snapshot, the previous validated backup snapshot, and any preserved recovery snapshot. This gives learners a way to export their device-local history before changing devices or troubleshooting browser storage.

When the current attempt log is malformed, the panel keeps new submissions blocked and offers two explicit actions:
- Download the current, backup and recovery snapshots for safekeeping.
- Restore the latest validated backup when one exists.

A damaged current snapshot is copied to the dedicated recovery slot before restoration. The previous backup is not silently discarded. If the browser refuses the write because storage is unavailable or full, the operation reports failure instead of claiming recovery.

This remains device-local protection. The JSON archive is an export, not yet an import/synchronization format; it does not create cloud backup, account identity, or cross-device restore. The archive may contain learner work and should be stored privately.


## Progress isolation across learning contexts

A skill identifier is not globally unique. The progress projection therefore scopes each mastery series by learner, subject, curriculum and textbook edition, in addition to the skill ID. Identically named skills in Biology and History, or in two editions of a curriculum, must never pool attempts or transfer mastery evidence between contexts. The learner panel shows the subject and available curriculum/edition context and supports searching those identifiers.

This is a data-integrity boundary, not merely a display grouping. The lower-level progress derivation accepts an optional scope filter so existing subject-neutral callers remain backwards compatible while scoped callers can request isolated evidence. Regression tests cover cross-subject and cross-edition collisions.


Scope matching is exact for curriculum and textbook edition when the projection supplies those fields: an older attempt with no edition metadata is kept separate from a named edition. Learner identity is also part of every progress-record key, preventing data from separate learner profiles from being pooled even when their skill identifiers match. Regression coverage includes cross-learner and versioned-versus-unversioned records.


## Explicit learning-mode evidence

The event ledger and adaptive attempt contract support optional activity metadata:

- `retrieval`: an authored task designed to require recall without immediately presenting the answer;
- `practice`: an authored task designed for skill rehearsal;
- `transfer`: an authored task designed to apply a skill in a meaningfully different context.

The trusted assessment/activity blueprint must assign this field. It must never be inferred from a student's wording, response time, confidence, or the fact that a question happened later. Legacy events without this field remain valid for the older evidence projection, but are not eligible for the delayed-retrieval/transfer mastery model.

Optional response time and self-confidence are range-validated metadata. They are descriptive signals only: neither can turn an incorrect answer into a correct one or independently award mastery.

The learner-intelligence projection now invokes the long-term skill model only when every relevant attempt has explicit mode metadata, no attempt is waiting for teacher review, and at least two distinct approved questions have independent correct evidence. Otherwise the long-term model is marked unavailable with a reason rather than guessing.
