# Lesson Presentation Authoring Engine

**Status:** a reusable teacher-facing React editor and immutable domain command engine have been added and mounted inside the existing `/admin/lesson-factory` draft workflow. The factory's existing browser-local storage persists the draft on that device; server persistence and authorization are not connected.

## What is implemented

- Scene authoring: add, duplicate, rename, reorder and remove scenes while keeping at least one scene.
- Scene timing and transitions: bounded duration controls and cut/fade/slide/wipe transition selection. The authoring command validates the compiled timeline after each accepted edit.
- Visual authoring: add lesson-derived text, shapes, source-backed formulas and a staged triangle construction; duplicate, move, resize, reorder by layer and remove visuals.
- Animation editing: add fade, slide-in and scale-in presets; edit from/to values, start/duration and remove tracks. The underlying command contract supports every existing animation property.
- Narration cue authoring: add timed text/caption cues linked to an existing lesson block. This is not audio recording or playback.
- Evidence guard: every edit is checked against the lesson presentation schema; missing source-block IDs, malformed visual data, invalid geometry, overlapping/overlong animation tracks and invalid timeline transitions are rejected.
- Immutable edit commands: commands return a new presentation and never mutate their input.
- Undo/redo: bounded 60-step default history, configurable up to 200; new edits clear the redo stack.
- Connector integrity: duplicating a scene remaps connector endpoints to the duplicated visuals; deleting a visual also removes dependent connectors.
- Responsive workspace: scene navigator, central live preview, visual lane list and properties inspector. The preview reuses `LessonPresentationPlayer`.
- Integrated workflow: the editor is mounted inside the lesson factory while the lesson is still a draft. Its `onChange` updates the lesson lifecycle record and JSON export; the factory's existing local-storage effect saves the updated draft on the current device. Editing is disabled once the lesson leaves draft status, so a teacher must explicitly return it to draft before changing the presentation.
- Source-derived insertion: the text tool inserts text from an actual lesson block; it does not fabricate a sample explanation or use an unrelated topic.

## Competitive research and design response

### Genially

Genially documents drag-and-drop editing, layers, alignment aids, timed and click-triggered animations, transitions, preview, rich media and multiple publishing formats. Its accessibility tools include alt text, heading structure, reading order and keyboard/screen-reader support ([official feature overview](https://genially.com/features/), [design tools](https://genially.com/features/design-tools/), [accessibility](https://genially.com/features/accessibility/)).

Design risks worth addressing: an external university technology review notes that more complex Genially activities can require learning layers, navigation, triggers, animation, media and accessibility settings, and that behavior can vary by screen size and input method ([University of Saskatchewan LTE Toolkit](https://teaching.usask.ca/learning-technology/tools/genially.php)). Genially's own accessibility guidance emphasizes that creators still need to add alt text, meaningful hierarchy and reading order; these should not be left to a late cleanup phase ([accessibility guide](https://help.genially.com/en_us/how-to-make-your-geniallys-more-accessible-SychjvB2i)).

**Rander response:** the editor opens with a compact subject lesson workflow rather than a generic effects catalogue; source references are first-class, accessibility descriptions are required by the visual schema, and the same responsive preview is used while authoring.

### Nearpod

Nearpod combines interactive slides, formative assessment and dynamic media such as simulations. Teachers can create from existing slides or use ready-made material ([interactive slides](https://nearpod.com/interactive-slides), [how it works](https://nearpod.com/how-nearpod-works)). Its 2026 ISTE review describes onboarding, tooltips, a demo experience, central navigation, search/filtering and clear action hierarchy as strengths ([ISTE findings report](https://cms-live-media.iste.org/iste-seal/reports/Nearpod_ISTE_Seal_Findings_Report_2026.pdf)). However, individual user reviews describe difficulty understanding the teacher/editor interface and the time required to produce highly customized lessons ([G2 reviews](https://www.g2.com/products/nearpod/reviews), [Software Advice reviews](https://www.softwareadvice.com/lms/nearpod-profile/reviews/)).

**Rander response:** reduce the number of modes, keep editing controls grouped by scene and selected visual, and give immediate preview and undo/redo. Do not make lesson authoring depend on navigating several disconnected tools.

### Explain Everything

Explain Everything's whiteboard workflow supports drawing, imported documents, recording the explanation process and collaboration ([Google Play product description](https://play.google.com/store/apps/details?id=com.explaineverything.explaineverything)). Rander borrows the value of showing a concept being built, but uses a structured scene timeline and typed source-linked visuals rather than making every lesson a freeform canvas recording.

## Deliberate limits

- The editor is mounted in the existing lesson-factory page, but no server-side admin authorization or database persistence has been connected.
- The command engine is in-memory only; no autosave, database persistence, conflict resolution, multi-user collaboration or audit log is implemented.
- The current visual palette includes lesson-derived text, rectangles, formulas and a basic triangle construction. It is not yet a full drag-and-drop canvas with pointer handles, snapping, guides or alignment rulers.
- The geometry example is a teacher-authored starter construction, not an AI-generated proof or a claim that the selected textbook lesson teaches triangles. The teacher must verify that it is pedagogically appropriate and source-grounded before approval. The schema checks source-block identity and geometry validity, not semantic correctness of the diagram against the prose.
- Narration cues currently display synchronized text from lesson blocks. Audio capture, audio asset storage, playback, waveform editing and word-level synchronization are not implemented.
- The current player supports deterministic scene/element animation tracks. Click-triggered branching, interactive widgets, real-time scientific simulation and 3D remain future capabilities.
- The reusable component is not a replacement for server-side authorization. Draft editing, approval and publication must be protected by server permissions when connected to the admin workflow.

## Suggested integration

The editor is currently mounted in `apps/web/src/app/admin/lesson-factory/page.tsx`. It receives the current draft lesson and updates its lifecycle record through `onChange`; the existing browser-local storage effect saves the draft on that device. The next integration step is to replace or supplement local-only storage with the repository's verified server persistence and authorization model. Do not treat client-side local state as the authoritative publication record.

## Verification

The authoring test file currently contains 18 test declarations for immutable movement/resizing, source evidence, duplication, connector remapping, scene ordering/removal, animation timing, bounded history, undo/redo and summary output. These tests have not been executed in this environment. The component has not been typechecked or built.
