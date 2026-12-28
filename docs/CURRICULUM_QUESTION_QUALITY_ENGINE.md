# Curriculum Question Quality Engine

**Status:** Implemented deterministic draft-generation module; human review remains mandatory.

## Purpose

Generate question candidates only from structured, typed learning blocks that already carry textbook citations. This is a conservative source-to-question adapter, not an LLM and not an authority for publishing assessments.

## Supported source structures

- Vocabulary: term and explicitly stored meaning → short-answer recall.
- Formula: exact expression and its recorded variables/conditions → formula recall.
- Worked example: source prompt and explicit answer → reviewable worked-example question.
- Table: a specific row/column lookup → table question with the original row as evidence.
- Timeline: event sequence → ordering question.
- Existing exercise: preserves the original prompt, choices and answer key without rewriting them.
- Source analysis: preserves a source question but blocks automatic grading when no answer key exists.

Unstructured explanation text, diagrams, maps, media and custom payloads do not produce guessed questions.

## Non-negotiable provenance gates

Every candidate must retain source ID, source title, and a page number or section. OCR-derived candidates below the configured confidence threshold are blocked. Missing answer evidence, malformed table rows, duplicate prompts, and oversized content are flagged. A blocked candidate must not enter an automatic grading or publication path.

## Independent source-block audit

A second deterministic audit rechecks each candidate against the exact typed source block. It verifies that the answer key is present in that block, every choice is source-backed, all citations are linked to that block, and candidate/source identities are unambiguous. It also rejects malformed candidate batches and malformed source registries. The curriculum pipeline blocks any candidate that fails this second audit, even if the first generator marked it reviewable.

This audit is still lexical and structural: it cannot prove semantic entailment of every paraphrase. Ambiguous or semantically uncertain items must remain blocked or be corrected by the owner/editor; passing the audit only permits teacher review.

## Editorial policy

All candidates remain `review-required` even when deterministic checks pass. The engine never publishes questions, invents distractors, fabricates an answer key, or claims that a low-confidence OCR result is reliable. Teachers must verify wording, curriculum fit, ambiguity, and the answer rationale before approval.

## Validation

The Node test suite covers exact source-derived generation, missing citations, low OCR confidence, unsupported blocks, table and timeline evidence, missing answer keys, duplicate prompts, independent source-block audits, fabricated distractors, malformed input, inspection, and resource limits.

Run:

```bash
pnpm --filter @ilp/web test
pnpm --filter @ilp/web typecheck
pnpm --filter @ilp/web lint
pnpm --filter @ilp/web build
```

Do not report checks as passing unless they have actually executed successfully in a local runtime or CI run.
