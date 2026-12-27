# Curriculum navigation and source-grounded learning research

Research snapshot: 27 December 2026.

## Khan Academy — clear progression and mastery signals

Official learner guidance presents a course → unit → lesson → practice flow. It combines articles/videos with practice exercises and unit tests, then tracks progress and mastery. Its newer guided experience also emphasizes simplified navigation, visible progress and a next-work queue.

Rander should retain:
- low-friction movement from curriculum level to a specific lesson;
- a clear next learning action;
- progress signals based on demonstrated mastery, not simply opening a lesson;
- practice immediately after teaching.

Rander should improve on the fixed hierarchy:
- textbook publishers do not all use units; some use chapters, parts, named topics or mixed nesting;
- the catalogue must preserve the source book's actual structure instead of converting every book into artificial units;
- activity-book practice must be linked to the precise taught lesson, not merely offered as generic course practice.

## Diffit — source and curriculum alignment

Diffit describes workflows that attach source material, adapt the output and align it to a standard or selected book chapter. Its documentation says teachers can select chapters from a book and generate chapter-related comprehension resources and graphic organizers. It also supports curriculum/framework documents to keep created resources aligned as the source framework changes.

Rander should retain source-first workflows, chapter selection, coherent lesson kits and explicit curriculum alignment. It should be stricter about official textbook provenance: generated explanations and questions must retain exact edition/page evidence, and activity-book questions must not be invented or silently substituted.

## Moodle — teacher-controlled sequencing

Moodle's Lesson activity lets teachers determine the order of content/question pages and choose linear or non-linear navigation. This is useful for controlled progression and branching, but requires authoring decisions by the teacher.

Rander should automate extraction of the publisher's structure and proposed learning sequence, while keeping owner review, approval and publication explicit. Automation should not remove editorial accountability.

## Rander design decisions

1. Store the original hierarchy as nodes with explicit parent IDs and source evidence.
2. Keep a backward-compatible legacy units projection, but use canonical structure nodes when present.
3. Display full ancestor paths so similarly named lessons are distinguishable.
4. Expose only rights-approved books and approved lessons with exact page ranges.
5. Never fall back to stale legacy units when a canonical structure exists but contains no approved lessons.
6. Treat Activity Book matches as proposals until an owner approves a specific item, source and page range.
7. Keep lesson publication immutable and versioned.
8. Deliver a read-only release package to the learner runtime.
9. Resolve audio only from approved stored assets; missing audio falls back to visible text, never live synthesis.

## Limits

This is product/workflow research based on vendor documentation, not independent evidence of learning effectiveness. Rander still needs representative textbooks from multiple publishers and subjects, educator review, accessibility testing, and later classroom evaluation.
