# Semantic Evidence Verification and Curriculum Claim Control

**Decision date:** 27 December 2026  
**Status:** Required engineering contract; this document specifies the next verification layer and does not claim that a semantic verifier or production AI pipeline is already connected.

## 1. Purpose

The existing source-integrity gate validates provenance metadata. It cannot prove that a sentence, worked step, diagram label, answer key, or question is actually supported by the cited passage. Rander therefore needs a separate semantic evidence layer between generation and editorial review.

The verifier must answer a narrow question for every curriculum-derived claim:

> Does the cited, permitted source evidence support this exact claim at the level of certainty and specificity used?

A citation attached to a paragraph is not sufficient when the paragraph contains several independent claims. Verification operates on atomic claims and retains the exact supporting evidence span.

## 2. Source authority and allowed use

| Source role | May support | Must not silently support |
|---|---|---|
| Official Student Book | Concepts, definitions, explanations, terminology, worked examples, diagrams and lesson facts | Claims absent from the selected lesson or a different edition |
| Linked Activity Book | Exercises, prompts, activity instructions, answer evidence when explicitly supplied, and practice aligned to the mapped lesson | Replacing the Student Book as the conceptual authority |
| Student-owned PDF | Only the student's private document analysis and study materials | Official catalogue entries or another student's content |
| External reference | Clearly labeled optional clarification/background, only when the product owner enables it | Official curriculum claims, required examples, exercises, question stems, distractors or answer keys |

Every source must be checked against the exact selected curriculum, book role, edition, academic year, lesson scope and permitted page/section set. A source from another grade, edition, lesson or student workspace is not interchangeable.

## 3. Atomic claim model

Split generated output into independently verifiable claims before review. A claim record should carry:

- Stable claim ID and parent block ID.
- Exact claim text or structured payload path.
- Claim kind: definition, paraphrase, explanation, formula, condition, worked step, answer, question premise, distractor, diagram label, chart value, timeline event or summary point.
- Source document ID, edition ID, page, section and optional text span / visual region.
- Source role and permitted-use classification.
- Evidence excerpt or extracted region identifier, extraction method and OCR confidence.
- Relation: direct support, faithful paraphrase, necessary derivation, contradiction, insufficient evidence or not applicable.
- Verifier method/version, confidence band, issue codes and reviewer disposition.

Do not collapse several claims into one confidence score. A block is only as trustworthy as its weakest material claim.

## 4. Verification outcomes

Use explicit outcomes rather than a single opaque score:

- `supported`: the cited evidence directly states or clearly entails the claim.
- `supported_with_derivation`: the result follows through valid, inspectable steps from cited source facts; each step and assumption is recorded.
- `partially_supported`: only part of the claim is evidenced; split or rewrite it.
- `unsupported`: the source does not establish the claim.
- `contradicted`: the source states an incompatible fact or condition.
- `ambiguous_source`: multiple readings or unclear references prevent a reliable decision.
- `low_extraction_quality`: OCR, layout, formula or image extraction is too uncertain.
- `out_of_scope`: evidence belongs to another lesson, book role, edition or document owner.
- `not_verifiable_automatically`: requires qualified human interpretation.

A model-generated confidence value is not proof. Preserve the evidence and reason that justify the outcome; route uncertain cases to human review.

## 5. Claim-specific rules

### Explanations and summaries
- Preserve the textbook's meaning, conditions, exceptions, terminology and scope.
- Simplification may change wording, not the underlying proposition.
- Split sentences containing multiple factual assertions.
- Mark optional external clarification as supplementary and visually distinct; never blend it into the official explanation.
- A summary must not introduce new facts simply because they are commonly known.

### Examples and worked solutions
- Official examples must trace to the source example.
- Newly authored worked steps may use only source-provided facts, definitions, formulas, conditions and task data unless a separate derivation is explicitly validated.
- Every transformation must be inspectable; never invent missing givens or silently assume a condition.
- If the source does not provide enough information for a unique answer, stop and flag the gap.

### Questions, distractors and answer keys
- Each question premise, required fact, expected answer and rationale must be supported by the selected lesson or its explicitly linked activity source.
- Distractors must be plausible but must not depend on external knowledge or introduce facts that were not taught. Their misconception rationale must be reviewable.
- Never fabricate an answer key. Missing or ambiguous source answers require human resolution.
- Keep assessment scope narrow: the selected topic, not merely the same subject or grade.
- Reject duplicate or near-duplicate questions that test the same evidence in the same way unless intentional repetition is documented.

### Visuals, diagrams and animation
- Every factual label, number, formula, relationship and narrated statement must have claim-level evidence.
- A visual can reorganize source information but cannot add unsupported scientific, historical, geographic or mathematical facts.
- Animation frames must preserve the same validated facts; motion must not imply an unsupported causal relationship.
- Static, reduced-motion and accessible descriptions must communicate the same verified meaning.

## 6. Generation and verification pipeline

1. Resolve the exact lesson, book editions, source roles and allowed pages.
2. Extract text, tables, equations and visual regions with page coordinates and quality metadata.
3. Build a source evidence index; preserve original extraction and reviewed corrections separately.
4. Generate structured lesson blocks with claim IDs and source-span references.
5. Atomize claims and validate source scope and source-role policy.
6. Run deterministic checks first: IDs, page bounds, edition match, OCR thresholds, formula token consistency, answer-key presence, table coordinates and duplicate detection.
7. Run semantic entailment checks against only the allowed evidence bundle. Do not let the verifier retrieve unrelated web material or other books.
8. Run subject-specific checks where applicable: arithmetic/symbolic consistency, grammar/linguistic correctness, chronology, units, terminology and diagram consistency.
9. Produce an inspectable evidence report with excerpts, claim outcomes, reasons and unresolved questions.
10. Route all failures and uncertain claims to an editor; preserve edits and dispositions in an immutable audit trail.
11. Rerun affected gates after any source, claim, answer, diagram, narration or scene change.
12. Allow publication only through the separately authorized owner-review and release workflow.

A verifier must not repair unsupported content by silently adding outside facts. It may propose a rewrite constrained to the evidence, but the rewrite is a new draft and must be checked again.

## 7. Blocking policy

The following must block automatic approval:

- Any material claim is unsupported, contradicted, out of scope or linked to a disallowed source role.
- Missing page/section evidence for a curriculum-derived claim.
- OCR or extraction quality below the configured threshold for a critical fact, formula, answer or diagram label.
- Unresolved answer-key ambiguity or an unverified multi-step derivation.
- A question tests facts outside the selected lesson.
- A visual or narration contains claims not present in its validated claim set.
- Source edition, page mapping or activity-book relationship is unresolved.

Non-blocking observations may include stylistic repetition, optional visual polish or an alternate explanation that is fully supported. The report must distinguish warnings from blockers.

## 8. Auditability and versioning

Store verification against immutable source and lesson versions. Record:

- Source file checksum, edition, extraction version and page map.
- Exact generated block and claim versions.
- Evidence spans and source-role decision.
- Verifier configuration and model/provider version, if used.
- Deterministic check results and semantic verdicts.
- Human reviewer identity, decision, timestamp and reason.
- Reverification triggers and superseded reports.

A changed textbook edition must invalidate evidence references that cannot be mapped and re-open affected lessons. Never overwrite the original PDF, extraction, generated draft or previous review record.

## 9. Required adversarial test matrix

The test suite must include positive and negative cases, not only happy-path metadata:

1. Correct citation but a claim that is not stated or entailed by the cited page.
2. A paragraph with four claims where one is unsupported.
3. A true fact cited to the wrong edition or wrong lesson.
4. Activity-book exercise content incorrectly used as the Student Book's conceptual authority.
5. A question whose stem is supported but whose answer key is not.
6. A distractor requiring knowledge not taught in the selected lesson.
7. A summary that adds a familiar but absent fact.
8. A formula with one changed sign, exponent, unit or condition.
9. OCR confusion between visually similar Arabic/Latin characters or mathematical symbols.
10. A table value attached to the wrong row or column.
11. A diagram whose labels are supported but whose arrows imply an unsupported causal claim.
12. An animation that reveals a value or relationship absent from the source.
13. A valid derivation with every intermediate step traceable.
14. A source excerpt that is genuinely ambiguous and must abstain.
15. A personal PDF claim that attempts to enter the official curriculum release package.
16. A source or lesson edit that invalidates an earlier passing report.

For every negative case, assert that the verifier abstains or blocks; it must never convert uncertainty into a confident answer.

## 10. Operational metrics

Track quality by subject, source type, extraction method and lesson version:

- Material-claim support rate after human review.
- Unsupported-claim escape rate (the most important safety metric).
- False-block rate and reviewer overturn rate.
- OCR-related failure rate by page and script.
- Question validity, answer-key correction and duplicate rates.
- Time from draft to approved lesson.
- Reverification cost after a source edition change.

Do not optimize for pass rate alone. A system that approves everything is not a quality system.

## 11. Competitive product lesson

Desmos and PhET demonstrate the value of manipulable representations and visible relationships; Khan Academy demonstrates the importance of connecting instruction to practice and mastery. Rander should combine these strengths with a stronger curriculum-specific trust layer: every educational assertion, question and visual must be inspectable against the exact approved book. Interactivity is valuable only when the underlying claim is correct, accessible and teachable.

This document complements, rather than replaces:

- `CURRICULUM_SOURCE_INTEGRITY_GATE.md` — provenance metadata and source-role policy.
- `CURRICULUM_QUESTION_QUALITY_ENGINE.md` — deterministic candidate generation.
- `LESSON_PRESENTATION_ENGINE.md` — typed scenes, visuals and motion.
- `LESSON_READINESS_PIPELINE.md` — ordered readiness orchestration.
- `PRODUCT_DIRECTION_DECISIONS.md` — binding product and ownership rules.

## 12. Implementation order

1. Add claim/evidence types and a deterministic report schema.
2. Implement claim atomization adapters for lesson blocks, questions and presentation visuals.
3. Add a rule-based source-scope and source-role validator.
4. Add a pluggable semantic verifier interface with strict evidence-only inputs and mandatory abstention.
5. Add the adversarial fixtures above and regression tests.
6. Integrate the report as a distinct gate before owner review; keep human approval separate.
7. Persist immutable reports and invalidate them on source or content version changes.

Until those steps are implemented and verified, this document is a required design contract—not evidence that semantic verification is live.
