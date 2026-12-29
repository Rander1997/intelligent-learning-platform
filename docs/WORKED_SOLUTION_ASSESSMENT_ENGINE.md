# Worked-solution assessment engine

## Purpose

A subject-neutral contract evaluates a student's reasoning path separately from the final answer. This is a validation and decision layer, not a symbolic solver or proof that a model's judgement is factually correct.

## Safeguards

- Candidate methods are assessed independently. A valid alternative is not rejected because it differs from a canonical worked example or has a different number/order of steps.
- A flawed candidate path does not cancel a separate valid path.
- Every assessed step and path must point to stable block IDs or citations from the exact lesson.
- Dependencies must point backward within the same path; indexes must be contiguous.
- Ambiguous, incomplete, conflicting, or untraceable work requires human review.
- Partial credit is provisional. Uncertain step judgements cannot become an automatic final grade.
- Answer-only tasks do not require a reasoning path.
- Validation-basis metadata records lesson-explicit, teacher-approved alternative, or subject-validator. This declaration is provenance, not proof of correctness.

## Subject adapters

The shared contract does not hard-code mathematical rules. Future adapters can validate domain-specific semantics for mathematics, physics, chemistry, languages, and humanities. OCR uncertainty and handwritten-symbol ambiguity should be surfaced as uncertain, never guessed into valid or invalid.

## Tests

Coverage includes valid alternate methods, mixed valid/invalid alternatives, partial credit, ambiguity, foreign lesson references, dependency/order errors, answer-only mode, answer/reasoning conflicts, and missing step provenance.

## Evidence and limitations

Research on AI feedback finds both over-rejection of valid but suboptimal reasoning and over-validation of incorrect reasoning. A 2026 benchmark reports both failure modes. A preregistered 2026 experiment found scaffolded Socratic correction beneficial in one constraint-equation task with adult participants; school-age and cross-subject generalisation still require validation.

References:
- https://arxiv.org/abs/2605.16207
- https://arxiv.org/abs/2611.20061
- https://www.oecd.org/en/publications/2026/01/oecd-digital-education-outlook-2026_940e0dd8/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html


## OCR evidence gate

Worked-solution assessment now inspects the extraction provenance behind every cited lesson reference. OCR-backed evidence is blocked from automatic assessment when confidence is missing or below 0.85, or when the citation lacks a teacher-review trace containing a session, revision, page reference, and reviewed region IDs. High-confidence OCR is not treated as verified by confidence alone. This is a conservative gate; uncertain handwriting must be escalated rather than guessed.


## Related recovery-loop behavior

The companion scaffolded recovery engine now requires a learner restatement tied to one of the diagnosis's lesson source references before hints or retries can proceed. Confirmed and tentative diagnoses both begin with clarification; an unresolved or untraceable restatement escalates to teacher review. This follows evidence that clarification-oriented feedback after incorrect multimodal math attempts was associated with more successful retries than question-only or directive prompts in a large 13,000-pupil study. Association is not proof of causality and the finding is limited to the studied age group/task.


The OCR safeguard reuses the existing `inspectCurriculumOcrReviewEvidence` gate rather than treating citation metadata as proof. Callers must pass the actual OCR review sessions used by the curriculum pipeline. The gate checks confirmed review status, exact revision, page identity, region existence, and excluded regions. Missing session data therefore fails closed. Confidence below 0.85 is independently blocked.

## OCR review ledger is an explicit decision input

The decideWorkedSolutionAssessment(value, lesson, rawOcrReviewSessions) API accepts the actual OCR review-session ledger and forwards it to the shared curriculum OCR review gate. A citation's ocrReview metadata is only a pointer; it is not proof that the teacher actually confirmed the exact revision and regions. Callers that omit the ledger fail closed for OCR-backed evidence. Typed/native evidence continues through the ordinary source-reference path. The helper lessonReferenceCitations indexes each block ID, source ID, and exact page reference to the citation records used by the confidence and OCR checks.

The assessment engine is still a validation/decision boundary, not a subject-matter theorem prover. Its caller must obtain the review ledger from the trusted curriculum workflow and must not synthesize review sessions from citation metadata.
