# Personal PDF learning activities

## Scope and trust boundary

The activity generator consumes only one validated `personal-pdf` learning graph. It does not read the official curriculum library, access another student's document, persist generated activities, publish quizzes, or promote proposed content. Every generated item starts as `proposed` and carries document, page, source excerpt, OCR word indexes, confidence, and the IDs of the source nodes and relationships.

## Generation rules

Implemented in `apps/web/src/lib/pdf-learning-activities.ts`:

- Multiple choice requires a confirmed question, at least two confirmed options connected by confirmed `has-option` edges, and exactly one confirmed answer connected by a confirmed `answers` edge.
- The answer text must normalize to exactly one of the linked option texts. If it does not, generation is skipped instead of guessing or silently correcting the key.
- Short answer requires a confirmed question and a confirmed answer edge.
- Flashcards require a confirmed definition-to-term `defines` relationship.
- Explanations are attached only when a confirmed `explains` edge connects a confirmed explanation to the question or answer.
- Proposed, merely reviewed, and rejected nodes/edges are excluded. A manually confirmed item with unknown OCR confidence may be used; known confidence below the configurable threshold is excluded.
- Arabic diacritics, tatweel, punctuation, spacing and case are normalized for duplicate detection. IDs are deterministic for the same document, activity kind, prompt and answer.
- Source evidence remains separate from the display text and includes page number, exact excerpt, OCR word indexes, confidence, and graph provenance IDs.
- Invalid graphs and invalid confidence thresholds produce no activities.

The personal PDF review panel now offers an on-demand, temporary preview of generated candidates, displays answer keys and source evidence behind a disclosure, and resets the preview when the selected document changes. The preview is intentionally not persisted or published in this slice; a durable review decision and activity bank require a separate storage/audit design. The preview never writes to the official curriculum.

True/false generation is intentionally withheld in this schema version: there is no explicit assertion/negation or verified-false relationship. Converting arbitrary statements into false statements would require inventing or mutating facts. Add a dedicated, reviewed proposition model before supporting that activity type.

## Competitive research translated into safeguards

Public user reports describe AI-generated wrong answers or content being merged across flashcards, repeated questions, weak or unrelated multiple-choice distractors, and subscription/advert interruptions. These are individual reviews and discussions, not representative quality measurements:

- Quizlet users report wrong answers in AI-generated practice and accidental merging of content from separate cards: https://www.reddit.com/r/quizlet/comments/1x3tkga/ai_is_ruining_quizlet/ and https://www.reddit.com/r/quizlet/comments/1x4xaai/ai_audio_transcription_is_it_slop/
- A Trustpilot review describes repeated questions and unrelated distractors in a practice test: https://www.trustpilot.com/review/www.quizlet.com?page=2
- Capterra and Software Advice reviews mention duplicate/indistinguishable answers, large-set sync friction, and limited organization: https://www.capterra.com/p/202775/Quizlet/reviews/ and https://www.softwareadvice.com/product/486629-Quizlet/reviews/
- Anki community feedback highlights a steep learning curve and excessive review load when decks are overproduced: https://www.reddit.com/r/Anki/comments/1kbwsv7

Rander's response in this slice is deliberately conservative: no answer inference, no cross-card context mixing, answer-option matching, deterministic duplicate suppression, provenance on every candidate, and no automatic publication. A later scheduling layer should also cap daily workload and let students control session size.

## Verification status

Eleven regression tests were authored in `apps/web/tests/pdf-learning-activities.test.mjs`. They cover confirmed-only inputs, missing and ambiguous answers, option matching, low-confidence evidence, manually confirmed evidence without a confidence score, duplicate suppression, stable IDs, invalid graph scope, provenance, exclusion of unconfirmed options, and ambiguous short-answer rejection. Tests, typecheck, lint, build, browser testing and deployment have not been run in this environment.
