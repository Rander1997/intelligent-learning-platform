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


## Primary product documentation reviewed

- Khan Academy learner navigation: https://www.khanacademy.org/resources/students/students/resources-for-students/a/getting-started-with-khan-academy
- Khan Academy course and unit mastery: https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery
- Khan Academy guided learning paths: https://support.khanacademy.org/hc/en-us/articles/48645947195149-What-happens-after-students-take-the-Khan-Academy-Interim-Assessment-What-are-Learning-Paths
- Diffit chapter and source workflows: https://web.diffit.me/diffit-certified-educator-course/create
- Diffit curriculum alignment: https://web.diffit.me/aligned-resources
- Moodle Lesson authoring and sequencing: https://docs.moodle.org/26/en/Lesson_questions


## Practice, feedback and recommendations research (27 December 2026)

### Khan Academy
Its learner guidance connects course/unit selection to lessons, practice exercises, quizzes and unit tests. Its mastery model tracks a progression from not started through attempted/familiar/proficient/mastered, and can recommend lessons after activity results. Rander should adopt the clear next action and evidence-based progression, while retaining exact textbook provenance for every official exercise. Sources: https://www.khanacademy.org/resources/students/resources-for-students/a/getting-started-with-khan-academy and https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery.

### IXL
IXL describes recommendations that update with diagnostic and practice evidence, including introductory skills, prerequisite building blocks, continued practice and next skills. Rander should borrow the idea of explaining *why* an item is recommended, but not import generic recommendations that drift outside the selected curriculum lesson. Sources: https://www.ixl.com/diagnostic and https://au.ixl.com/help-centre/article/2956951/what_are_ixl_recommendations.

### Moodle
Moodle exposes granular review controls for whether a learner sees their response, correctness, marks, specific feedback, general feedback and the right answer. It also supports saving an attempt and returning later. Rander should provide similarly clear review states and resumable progress, but avoid exposing answer keys before the intended review moment. Sources: https://docs.moodle.org/501/en/Quiz_configuration and https://docs.moodle.org/502/en/Using_Quiz.

### Quizlet
Quizlet offers multiple study modes and practice tests based on uploaded notes or sets, with configurable question counts/types and post-test review. The useful principle is flexible practice and review; the risk for Rander is that AI-generated material can diverge from an official book's exact question inventory. Rander's official-curriculum pathway therefore consumes only human-approved activity items with source/page evidence; it does not generate replacements. Sources: https://help.quizlet.com/hc/en-us/articles/25946589648013-Studying-with-Practice-Tests and https://help.quizlet.com/hc/en-us/articles/360030841732-Studying-on-Quizlet.

### Rander product decision
The new activity pathway keeps the strengths of immediate practice, transparent progress, resumability and a recommended next item. Its stricter distinction is that source authenticity and owner approval are hard gates, not optional alignment hints. The pathway is a pure engine contract at this stage; learner UI, durable event storage and answer submission are not connected yet.

These pages describe product capabilities, not independent evidence that one product produces better learning outcomes.
