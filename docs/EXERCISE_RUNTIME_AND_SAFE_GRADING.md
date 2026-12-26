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

Still needed:
- render exercise blocks in a learner lesson route;
- bind lesson/curriculum/book/edition identity from a real published lesson record;
- subject-specific verifiers for mathematics working, grammar nuance, science explanations, diagrams, oral language and source analysis;
- save attempts through authenticated cloud persistence when account infrastructure exists;
- teacher review queue and student feedback UI;
- benchmark against teacher-labelled real curriculum responses, including dialect and OCR error cases.
## Learner interaction component

A reusable client component, `apps/web/src/components/LearningExercise.tsx`, renders choice, numeric and short-text inputs, submits through `submitLearningExercise`, displays the result and next step, and reports device-local persistence. Drawing, oral and custom exercises deliberately display that a dedicated input tool is required rather than pretending a text box is an equivalent interface. The component is reusable but is not yet mounted on a published lesson route because the current curriculum selector still has demo data and no published lesson delivery endpoint.
