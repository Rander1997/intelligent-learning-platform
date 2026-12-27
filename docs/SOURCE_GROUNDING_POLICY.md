# Textbook-Only Learning Content Policy

## Non-negotiable rule

For every official curriculum lesson, the selected and approved textbook material is the sole source of educational content. The selected context is exact and immutable for a generation request:

- subject
- curriculum / country
- grade
- textbook and edition
- unit and lesson
- selected lesson pages or approved sections

A generated item that cannot be traced to the selected source must not be presented as curriculum content.

## Content covered by the rule

The rule applies to every educational output, not only questions:

- explanations, definitions and summaries
- examples and worked examples
- exercises, questions, quizzes and exams
- answer keys, accepted answers, hints and feedback
- vocabulary, grammar, formulas, diagrams, tables and experiment instructions
- lesson objectives and skill mappings

Correctness in general knowledge is not sufficient. The content must be supported by the exact selected textbook scope.

## Permitted external material

An external analogy may be used only to make a textbook concept easier to understand. It must:

1. Be explicitly labelled as an external analogy.
2. Not introduce a new curriculum fact, definition, rule, formula or examinable detail.
3. Not replace or contradict the textbook's terminology or explanation.
4. Never be converted into a question, exercise, example-to-memorize, answer key or assessment criterion.
5. Be removable without changing the textbook-derived learning objectives or assessment content.

If the analogy risks adding a fact or changing the concept, omit it.

## Engine responsibilities

All subject engines (language, mathematics, experimental sciences, humanities and future subject engines) must use the same source-grounding contract. Subject-specific engines may choose the teaching method and content representation, but may not relax the source policy.

- **Curriculum ingestion engine:** preserve book identity, edition, page numbers, structure, extraction method and review state. Uncertain OCR must be corrected against the page image before approval.
- **Lesson factory:** generate only from the selected lesson's approved source pages. Never fill missing pages, examples or exercises from model memory.
- **Explanation engine:** simplify and reorganize supported ideas without adding new curriculum claims. Each meaningful unit needs evidence.
- **Example engine:** examples must be copied from, adapted faithfully from, or derived by a transparent transformation of a method/data/rule explicitly present in the selected source. Do not import a generic example merely because it is pedagogically common.
- **Question and exercise engines:** every stem, choice set, expected answer and scoring rule must be supported by the exact lesson source. A question may test an inference or application only when the required reasoning/data/rule is taught in that source. If the source does not support enough material, return fewer items and explain the shortage; never pad with outside questions.
- **Answer and feedback engines:** answer keys and explanations must follow the book's method and terminology. If the source does not establish an answer, mark it unresolved for teacher review instead of guessing.
- **Assessment assembly:** select only approved items for the exact subject, curriculum, grade, edition and lesson scope. Never relax scope or source filters to reach a requested question count.
- **Tutor/chat engine:** answer from the currently selected book/lesson context. If the answer is absent, say that the selected lesson does not provide it; ask the learner to select another source or request permission to use an external explanation. Do not silently answer from general knowledge.

## Provenance requirements

Every textbook-derived content unit must carry:
- exact curriculum scope identifiers
- one or more source IDs and page numbers
- a verbatim source excerpt for each evidence reference
- a distinction between source text and generated pedagogical wording
- review status and OCR confidence where applicable

Citations are not decorative metadata. A missing, unknown, out-of-scope or non-matching evidence reference blocks the item.

The deterministic gate in `apps/web/src/lib/source-grounding.ts` checks exact scope, source/page membership and whether evidence quotations occur in reviewed source text. This is a provenance check, not a semantic entailment proof: it cannot establish that a paraphrase logically follows from its quotation. Semantic entailment review and teacher approval remain mandatory before official publication.

## Fail-closed behavior

When a source is missing, unreadable, ambiguous, outside the selected lesson, or insufficient to support the requested output:

- do not invent or supplement;
- do not silently search the internet or use model memory;
- return a clear insufficiency message;
- identify the missing page/source when possible;
- request source correction, a different selected lesson, or teacher review.

The platform must prefer an incomplete but faithful lesson or question set over a complete set containing unsupported material.

## Acceptance tests

A compliant engine must prove that it:
- rejects cross-subject, cross-grade, cross-curriculum, cross-edition and cross-lesson material;
- rejects missing, unknown and non-verbatim evidence;
- prevents external analogies from entering assessment content;
- never expands a question set with outside material when the source is insufficient;
- preserves page-level provenance through generation, review, question-bank storage and assessment assembly;
- keeps official curriculum sources separate from student-owned personal files and their permissions.
