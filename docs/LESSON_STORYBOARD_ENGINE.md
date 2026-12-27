# Lesson storyboard planner

## Purpose

The storyboard planner converts a typed, already-authored universal lesson into a pedagogical scene outline. It is the bridge between curriculum content and the visual presentation timeline.

It deliberately does **not** generate lesson content. It does not paraphrase explanations, invent examples, create exercises, add diagram labels, produce answer keys or import outside material. It only selects a presentation role for each existing lesson block and retains its exact source identity.

## Scene mapping

| Existing lesson block | Scene role | Teaching intent |
|---|---|---|
| explanation | concept explanation | Present the authored concept |
| vocabulary | vocabulary | Focus on the authored term and meaning |
| formula | formula walkthrough | Reveal the existing expression and variables |
| worked-example | worked example | Present the book-linked worked steps |
| experiment | experiment | Sequence the authored procedure and observations |
| timeline | timeline exploration | Explore the existing chronology |
| map | map exploration | Focus on the authored map and labels |
| diagram | diagram exploration | Explore the source-linked figure |
| table | table comparison | Compare the authored rows and columns |
| exercise | practice | Hand off to an existing curriculum exercise |
| media | media context | Present an existing lesson-linked asset |
| source-analysis | source analysis | Work with the authored source and prompts |
| custom | authored activity | Defer to a registered, validated renderer |

The registry is intentionally open to new block families. New types must be added explicitly and tested; unknown content is not silently interpreted as a generic visual.

## Provenance and readiness

Every scene retains:
- the original lesson block ID;
- the exact source/page citation key(s);
- a deterministic scene ID derived from the source block;
- a scene role and transition intent;
- whether the scene requires learner action.

A plan is not ready when a source block is malformed, a block ID is duplicated, or a citation is missing. The plan's readiness is a structural gate only; it does not prove semantic correctness, teacher approval or publication authorization.

## Pedagogical sequencing

The initial transition rules are deliberately simple and inspectable:
- practice uses an explicit hand-off;
- worked examples, formula walkthroughs and experiments use step-by-step sequencing;
- diagrams, maps and timelines use explain-then-show;
- a scene following a visual exploration can use show-then-explain;
- other scenes use a direct transition.

These are starting defaults for teacher review, not a universal instructional theory. Teachers must be able to reorder scenes and change transitions in the authoring studio.

## Pacing

The planner supplies initial duration suggestions by scene family. They are not reading-time predictions, learner-specific estimates or fixed playback requirements. A future adaptive pacing system should use actual interaction signals (pause, replay, seek, completion and independent response latency) and must preserve learner control.

## Safety boundaries

- No model-generated HTML, SVG or JavaScript is accepted by this planner.
- The planner does not fetch remote media.
- Source references are opaque IDs/citation keys, not arbitrary URLs.
- External analogies are not added to official lesson scenes by this function.
- Draft storyboard preview does not approve or publish a lesson.
- Student-owned PDF content remains outside the official curriculum catalogue.

## Current implementation and remaining work

Implemented:
- deterministic mapping for every current `LearningBlock` variant;
- stable source-block references and citation keys;
- explicit scene kind, transition intent, learner-action flag and pacing hint;
- duplicate/malformed/missing-citation reporting;
- readiness predicate;
- seven focused regression test declarations.

Not yet implemented:
- mounting the storyboard preview in the student lesson route;
- binding storyboard output into the authoring studio's visual timeline;
- teacher-editable scene ordering and pacing overrides persisted to a database;
- adaptive pacing validated against learner outcome data;
- server authorization, immutable audit events and published-version storage.

Tests are written but not executed in the current environment. Typecheck, lint and production build remain unverified. GitHub Actions were not invoked.
