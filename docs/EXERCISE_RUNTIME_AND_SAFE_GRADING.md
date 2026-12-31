# Exercise Runtime and Safe Grading

## Purpose

This is the first executable bridge between a lesson exercise block and the shared learning-attempt history. It is subject-neutral and intentionally conservative: only response formats with an explicit, deterministic answer rule are auto-graded.

## Exercise metadata

Exercise blocks may carry stable skill IDs for mastery aggregation, explicit accepted text answers for short responses with known equivalent forms, and numeric tolerance when the curriculum explicitly permits approximation. Existing lesson JSON remains backwards-compatible.

## Supported grading

- Multiple choice: normalized exact comparison against a listed choice and explicit answer key.
- Numeric: parse unambiguous numeric values, including Arabic-Indic and Persian digits; optional explicit tolerance.
- Short text: exact normalized comparison against teacher-authored accepted answers only.

## Deliberately not auto-graded

Free-form text without accepted answers, oral responses, drawings, and custom responses are routed to review. This is intentional: a generic string comparator or unverified LLM must not pretend to understand a diagram, proof, explanation, pronunciation, or historical argument.

The numeric parser rejects ambiguous thousands/decimal formatting rather than guessing. Units are not silently stripped or converted. A future subject-specific numeric verifier must explicitly define units and conversions.

## Evidence and persistence

The runtime creates criterion-level feedback with source references from exercise citations, then converts it into the common `LearningAttempt` schema. The existing local attempt store can persist the resulting attempt with idempotent attempt IDs. The runtime itself does not write storage, authenticate learners, or call an AI provider.

## User experience decisions from global evidence

- The 2026 Khanmigo school experiment found that access did not guarantee substantive use: students used the tutor on only a minority of practice days and rarely during mistakes. Therefore help should be offered contextually at the moment of difficulty, with short actionable next steps, rather than expecting learners to open a separate chatbot.
- Teacher feedback on Khan Academy's 2026 redesign highlighted difficulty finding scores, retry needs and assignment history. Attempt records therefore preserve verdict, evidence, assistance and source links for later teacher-facing views.
- Recent Duolingo user complaints describe interruptions, paywalls, compulsory game elements and perceived lesson-quality errors. The runtime never blocks retries behind a quota or a game mechanic; uncertain answers go to review rather than being confidently marked wrong.
- OECD guidance and recent systematic-review evidence warn that general LLM output may be ungrounded, uneven across dialects, and require teacher correction. The basic runtime therefore uses explicit keys only and fails closed for unsupported formats.

These research signals guide design; they do not establish that this runtime is a validated AI tutor or that its grading generalizes beyond the explicit answer rules.

## Integration boundary

Implemented:
- runtime functions for safe choice, numeric and accepted-answer grading;
- Arabic/Persian digit normalization and ambiguity rejection;
- source-linked conversion to the shared attempt model;
- visible unmapped-skill handling;
- review escalation for unsupported response types;
- automated tests across response modes.

## Learner interaction integration

Implemented:
- `apps/web/src/components/LearningExercise.tsx` is mounted inside `LessonPresentationPlayer` after the visual explanation scenes. The exercise area also renders when a lesson has no presentation or the presentation cannot be compiled, so the learner is not blocked from a valid exercise by a missing visual asset.
- Approved/published lesson playback creates a device-local learner identity and session context, then submits choice, numeric and supported short-text answers through `submitLearningExercise`.
- The dashboard mounts `LearningProgressPanel`, which reads the same local attempt history and exposes progress, due reviews, backup and recovery controls.
- The UI explicitly reports that submissions are saved on this device only. This is not cross-device account sync and must not be described as cloud persistence.

Still needed:
- mount the player from a trusted published-lesson delivery route backed by the official curriculum registry; the current curriculum picker is still a client-side catalog, not a server publication API;
- authenticated account sign-in, trusted identity derivation, transactional cloud persistence and cross-device recovery;
- subject-specific verifiers for mathematical working, grammar nuance, science explanations, diagrams, oral language and source analysis;
- a teacher review queue and benchmark against teacher-labelled real curriculum responses, including dialect and OCR error cases.

Drawing, oral and custom exercises continue to request a dedicated input tool rather than accepting a generic text box and claiming to assess it. Client-side deterministic answer keys are suitable only for practice, not high-stakes examinations.


## Approved question-bank projection

The lesson player accepts approved question-bank records and an activity blueprint only when supplied by a trusted content boundary. Before rendering, `question-bank-exercise-adapter.ts` verifies approved status, exact lesson scope, pinned item version, blueprint approval metadata, exercise ID, skill ID, learning mode, edition and student-book evidence. Choice and supported short-text items use the existing practice component. Unit-aware or multi-value numeric questions and manually-scored interactions are withheld from the deterministic grader until a subject-specific input and verifier are available.

The player does not fetch or authorize these records itself. The current static application still needs a trusted authenticated publication loader. Local answer keys remain visible in the browser and must never authorize secure examinations.


## Automatic approved question-bank export

After the lesson lifecycle is approved, the factory automatically rebuilds the review package with approved versioned question records and the corresponding activity blueprint. It uses the same reviewer identity and timestamp as the lesson approval event. Only accepted candidates with complete source, exercise and single-skill mapping are promoted; rejected or incomplete candidates never enter the approved item array.

The package remains a local authoring artifact, not a persistent bank or secure student delivery endpoint. Do not treat exported approval metadata as server authorization.
