# Learner error diagnosis: product and evaluation guide

## Purpose

The diagnosis layer turns a student attempt into a cautious, evidence-linked hypothesis and a next learning action. It must not turn every wrong answer into a confident claim about a misconception.

The implementation contract lives in `apps/web/src/lib/learner-error-diagnosis.ts`.

## Cross-subject taxonomy

| Category | What it describes | Example evidence (illustrative) | Appropriate first response |
|---|---|---|---|
| conceptual | A mistaken model of how an idea works | Student explanation contradicts a textbook concept | Clarifying question, then micro-lesson if confirmed |
| procedural | An invalid sequence or operation | A transformation breaks a stated rule | Worked example with one parallel step |
| calculation | Arithmetic or numerical execution error | Correct method, incorrect arithmetic result | Short targeted practice |
| reading | Misread prompt, source, or instruction | Student cites a sentence that does not support the claim | Ask the student to point to the relevant wording |
| representation | Difficulty moving between diagram, table, graph, symbols, or words | Correct idea represented with a mismatched diagram | Switch representation and ask for a new translation |
| units | Incorrect or inconsistent units/dimensions | Numerical magnitude is plausible but unit does not match quantity | Unit check and dimensional reasoning |
| recall | Missing or confused fact, term, or convention | Cannot retrieve a required term after a neutral prompt | Retrieval practice |
| language | Grammar, vocabulary, syntax, or language-form issue | Incorrect irregular past-tense form | Focused micro-lesson and contextual reuse |
| strategy | Ineffective plan or choice of method | Student applies a method that does not fit the task | Compare two strategies and justify selection |
| omission | Required part of an answer is absent | Explanation omits a requested reason or evidence | Checklist / prompt to complete the missing part |
| other | Not covered by current taxonomy | Novel subject-specific issue | Human review until a safe mapping exists |

Subject engines may add their own fine-grained labels, but must map them to this shared cross-subject category for shared analytics and interventions. The taxonomy is deliberately open; it is not a closed list of subjects or curricula.

## Evidence and confidence rules

1. Store the observed student work, the expected evidence, and the relevant criterion or source reference.
2. Do not diagnose from a final answer alone when the skill requires reasoning, explanation, or interpretation.
3. A confirmed diagnosis requires evidence, confidence at or above the current provisional threshold (0.85), and no unresolved competing hypothesis.
4. If evidence is ambiguous, label the result tentative and ask a clarifying question; do not automatically prescribe remedial practice from a tentative diagnosis.
5. If evidence is absent or confidence is low, ask for another attempt or route for review.
6. Never infer motivation, intelligence, effort, disability, or a stable learner trait from a single mistake.
7. A diagnosis validator checks structure and consistency. It does not prove that the subject-specific interpretation is true.

The 0.85 threshold is a provisional engineering policy, not a calibrated probability. It must be validated against teacher-labelled examples before production use.

## Intervention loop

1. **Notice:** identify the precise observable mismatch.
2. **Check:** ask a low-cost clarifying question when multiple explanations fit.
3. **Teach:** choose the smallest intervention aligned with the confirmed skill gap.
4. **Practice:** give a fresh, parallel item rather than repeating the exact answer.
5. **Withdraw support:** lower hint level only after an independently correct response.
6. **Verify transfer:** later test the skill in a changed context and without hints.

Hints are scaffolding, not proof of mastery. A correct response after the maximum hint level must be followed by an independent retry.

## Evaluation benchmark

Build a teacher-labelled dataset stratified by:

- country, curriculum, grade, subject, and skill;
- language and dialect (including Arabic MSA and Iraqi Arabic where relevant);
- response mode (typed, handwritten/OCR, drawing, oral/transcribed);
- error category and severity;
- valid-but-suboptimal, incorrect, incomplete, ambiguous, and correct reasoning;
- single-turn and multi-turn tutoring trajectories.

Track at minimum:

- per-category precision, recall, and macro-F1;
- false-confirmed-diagnosis rate;
- rate of valid reasoning incorrectly labelled as an error;
- rate of incorrect reasoning incorrectly accepted;
- percentage of diagnoses with traceable evidence;
- percentage of interventions completed independently;
- transfer performance on delayed, unseen questions;
- teacher override rate and disagreement by subject/language;
- OCR mismatch rate separately from reasoning diagnosis.

Do not optimize only for classification accuracy. An intervention is successful only when the learner can solve a new, related task independently.

## Current implementation boundary

Implemented: typed diagnosis contract, evidence and alternative-hypothesis checks, review gates, intervention-kind mapping, progressive hint-level helper, and automated unit tests.

Not yet implemented: live answer-attempt integration, actual model or deterministic diagnosis, textbook-grounded subject validators, OCR/handwriting evidence extraction, persistent mastery history, teacher dashboard, or production benchmark dataset. These must be delivered and validated before claiming that the platform already diagnoses students in live lessons.

## Runtime source and scaffold guards — 29 December 2026

A confirmed diagnosis must now link every evidence record to a source reference in the selected lesson. A high confidence value and an observed mismatch alone are not enough to confirm a curriculum misconception. Lesson-aware callers must still resolve the reference against the exact approved lesson; this module only enforces that the reference is present.

The exported scaffold helper also validates runtime inputs rather than relying on TypeScript types. Malformed levels or non-boolean outcome/independence flags fail to the maximum hint level (3), preserving the requirement for a later independent retry instead of accidentally reducing support based on corrupted input.

## Lesson-aware diagnosis source gate — 29 December 2026

A new companion contract, `apps/web/src/lib/learner-diagnosis-source-traceability.ts`, resolves every supplied diagnosis evidence reference against the exact lesson passed to the gate. It accepts stable lesson-block IDs, cited source IDs, and exact page references. It rejects references from another lesson or edition, and confirmed diagnoses cannot pass when any evidence record lacks a source reference.

Use `canAutoAssignInterventionAgainstLesson` at the lesson-aware orchestration boundary before routing a diagnosis into an intervention. The lower-level `canAutoAssignIntervention` remains a structural/evidence gate only; it cannot know which lesson is active. Tentative diagnoses may remain unlinked while they ask a clarifying question, but they cannot silently become confirmed misconceptions.

The new tests cover valid block/source/page references, cross-lesson references, missing references, malformed inputs, and the tentative clarification path. This helper validates provenance, not the truth of the subject-specific interpretation; subject validators and teacher review remain necessary.


## Clarification-first recovery

A diagnosis is not immediately converted into a stream of hints. The student first restates their interpretation, and that restatement must point to an existing source reference from the selected lesson. Only then may the recovery flow move to reflection, hints, and retry. If the restatement is missing, unresolved, or untraceable, the flow requests teacher review. This avoids turning an uncertain diagnosis into confident but irrelevant tutoring.
