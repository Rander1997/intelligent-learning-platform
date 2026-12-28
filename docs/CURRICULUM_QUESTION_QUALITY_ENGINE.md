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

## Editorial policy

All candidates remain `review-required` even when deterministic checks pass. The engine never publishes questions, invents distractors, fabricates an answer key, or claims that a low-confidence OCR result is reliable. Teachers must verify wording, curriculum fit, ambiguity, and the answer rationale before approval.

## Validation

The Node test suite covers exact source-derived generation, missing citations, low OCR confidence, unsupported blocks, table and timeline evidence, missing answer keys, duplicate prompts, inspection, and resource limits.

Run:

```bash
pnpm --filter @ilp/web test
pnpm --filter @ilp/web typecheck
pnpm --filter @ilp/web lint
pnpm --filter @ilp/web build
```

Do not report checks as passing unless they have actually executed successfully in a local runtime or CI run.


## Adversarial hardening — December 27, 2026

- Runtime guards now fail safely when the generator receives a malformed block collection, null block entries, malformed nested formula/timeline/exercise collections, or a null options object.
- Prompt de-duplication normalizes Unicode compatibility forms, Arabic diacritics/tatweel, bidi controls and whitespace before comparison.
- Table header and row-label ambiguity is checked after normalization, not only by raw string equality.
- Stable candidate identifiers include a deterministic hash of the original block ID, reducing collisions caused by sanitizing different source IDs to the same display-safe string.
- Independent candidate inspection now checks the candidate ID, kind, lifecycle state, generation rule, primary citation, citation uniqueness, accepted answer variants and normalized choice uniqueness. It does not treat a candidate's own empty issue list as proof of source validity.
- Multiple accepted answers for choice questions are checked individually against the available options.

These checks are deterministic integrity controls. They do not establish semantic correctness, cognitive demand, item fairness or psychometric validity. Approved assessment items still require expert review and real learner-response analysis.
