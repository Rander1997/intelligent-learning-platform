# Competitive UX Reliability Backlog — 2026-12-26

## Purpose

Turn recurring failure reports from established whiteboards and tutoring tools into explicit product safeguards for the Rander learning workspace. This is a design and test backlog, not a claim that every safeguard is already implemented.

The product is a curriculum-first, multi-subject learning platform. The drawing workspace is a supporting study tool; it must never replace structured lessons sourced from textbooks. The interface remains Arabic-first/RTL where appropriate, uses SVG iconography, and contains no emoji.

## Research snapshot

The following are concrete, publicly documented user reports and institutional comparisons. Individual reports are signals, not proof that every user experiences the same issue.

| Observed product/problem | User-visible failure | Product safeguard |
| --- | --- | --- |
| Excalidraw: arrows attach or reposition unexpectedly while shapes move/resize | A connector changes in ways the learner did not request | Keep free arrows independent by default. Make attachment an explicit, visible, reversible mode; never silently re-route an arrow. |
| Excalidraw: undo/redo can alter arrow geometry | Undo restores a visually different diagram | Store immutable geometry snapshots per gesture; test move/resize/undo/redo sequences against exact coordinates. |
| Excalidraw: touch/mobile polyline and arrow input can behave differently from desktop | A basic diagram gesture becomes unusable on a tablet | Treat touch, stylus, and mouse as first-class input paths; test tap, drag, pointer capture, cancellation, and multi-touch separately. |
| Excalidraw: inability to cancel an in-progress drawing consistently | Accidental gestures require draw-then-undo | Escape and pointer cancellation discard the uncommitted gesture without adding a history entry. |
| Excalidraw: large boards and long iPad strokes can lag | Ink appears late or the canvas becomes sluggish | Keep pointer feedback out of React's per-sample render loop; batch rendering; profile large documents and long strokes. |
| Excalidraw: eraser removes a whole path when the learner expects only a segment | A small correction destroys too much work | Offer clearly distinguished object eraser and stroke-segment eraser; preview the exact affected area before commit. |
| Lessonspace: reports of intermittent bugs where tutor and learner do not see the same writing | A live lesson loses trust because participants see different states | Treat collaboration as a versioned operation stream with acknowledgements, reconnect recovery, and a visible sync state; do not imply real-time sync until it exists. |
| Microsoft Whiteboard / other boards: accessibility varies by platform and canvas interactions can be difficult for assistive technology | Keyboard and screen-reader users cannot complete essential tasks | Provide keyboard-operable object actions, labels, non-color status cues, adequate hit targets, and an accessible structured alternative to visual diagrams. |
| Comparative university guidance: export and import capabilities differ substantially between products | Work becomes trapped in a platform or must be rebuilt manually | Make export/import, source preservation, and portable structured data explicit acceptance criteria—not a late enhancement. |

## What to build differently

### A. Drawing interaction contract

1. A gesture has a strict lifecycle: idle → drawing → committed or idle → drawing → cancelled.
2. Only the pointer that started a gesture may update or finish it.
3. pointercancel, lost pointer capture, page/tool switch, and Escape cancel the active preview safely.
4. A cancelled gesture creates no object and no undo entry.
5. A completed gesture creates exactly one history transaction.
6. The raw stroke is retained alongside any recognized geometry so the learner can revert to original ink.
7. Smart recognition is local, deterministic, optional, and conservative. Low-confidence or ambiguous input remains unchanged.
8. Recognition preview must not block pointer feedback. Expensive fitting runs after pointer-up, not on every pointer-move.
9. Free arrows do not attach to shapes automatically. Optional snapping/attachment must have a clear toggle and an immediate detach action.
10. Every operation must work with touch and stylus without relying on hover.

### B. Editing and history contract

- Undo/redo operates on semantic transactions, not incidental React state updates.
- One drag, one resize, one shape conversion, one delete, and one paste each equal one history step.
- Undo restores exact position, dimensions, control points, style, z-order, and attachment state.
- Redo restores the same committed result.
- Switching page/document scopes history; it must never replay edits onto another page.
- A new edit after undo clears the redo branch.
- History is bounded and reports when older edits are no longer available.
- Multi-selection operations are atomic: undo restores all selected objects together.
- Import/open is one transaction and undo restores the complete previous document, not a mixture of both documents.

### C. Ink and eraser contract

- Preserve original pointer samples, pressure when available, and document coordinates.
- Smooth only the display/derived path; never destroy the raw source.
- Provide a visible smoothing control with a zero/off setting.
- Distinguish whole-object erase from partial stroke erase.
- Eraser preview must show exactly what will be removed; cancellation restores the unmodified content.
- Keep committed ink separate from the live preview layer.
- Avoid full-page redraw for every pointer sample; use frame batching and dirty-region updates where practical.

### D. Reliability, persistence, and portability

- Local draft save status must distinguish saving, saved on this device, syncing, synced, and failed.
- Never label device-local data as cloud-saved.
- Autosave must be debounced but crash-resilient; use a recoverable journal or atomic snapshot strategy.
- Quota errors, private browsing restrictions, and storage failures must produce actionable messages and preserve in-memory work.
- Export a portable format containing document metadata, editable objects, source strokes, and schema version.
- Export student notebooks and notes as separate files; never turn official textbook pages into an annotation canvas or modify the source textbook.
- Import must validate file type, size, schema version, and resource limits before replacing the current document.
- Large documents need virtualization or page-level loading and must not instantiate every page's heavy content at once.

### E. Accessibility and teaching workflow

- All essential tools are operable without hover and without color-only meaning.
- SVG icons have accessible names; controls expose state and keyboard focus.
- Selection handles have touch-sized hit areas and remain visible at high zoom.
- Provide undo/redo, delete, duplicate, move, and resize through keyboard-accessible controls.
- For every important visual diagram, support a text description or structured representation.
- Do not use animation as the only way to communicate state; respect reduced-motion preferences.
- The official textbook remains read-only in the lesson flow. Student notes and practice belong in a separate workspace.
- Student Book and Activity Book stay separate linked sources; generated lessons must preserve page-level provenance.

## Priority implementation gates

### P0 — Prevent loss and accidental edits
- [ ] Pointer cancellation and Escape cancel active drawing without committing.
- [ ] Atomic history transactions for ink, shapes, text, images, move, resize, delete, and import.
- [ ] Regression tests for arrow geometry across undo/redo and shape transforms.
- [ ] Clear local-save status and storage failure recovery.
- [ ] No automatic connector attachment or geometry mutation without explicit user action.

### P1 — Tablet-quality editing
- [ ] Touch/stylus/mouse interaction matrix on iPad Safari and Android Chrome.
- [ ] Partial stroke eraser plus object eraser.
- [ ] Multi-selection with atomic move/resize/delete.
- [ ] Large-document performance benchmark and long-stroke benchmark.
- [ ] Keyboard and screen-reader audit of essential operations.

### P2 — Collaboration and portability
- [ ] Portable versioned document format and round-trip tests.
- [ ] Notebook export/import tests preserving exact geometry and notebook-page coordinates.
- [ ] Collaboration operation log, acknowledgements, reconnect and conflict recovery—only when collaboration is implemented.
- [ ] Cross-device sync with explicit conflict handling—only after authenticated account storage exists.

## Required regression matrix

| Scenario | Expected invariant |
| --- | --- |
| Draw, cancel with Escape | No committed object; history unchanged |
| Draw, trigger pointercancel | No committed object; pointer capture released |
| Draw arrow, move nearby shape | Arrow remains unchanged unless explicit attachment is enabled |
| Resize shape, undo, redo | Exact geometry restored at each step |
| Edit arrow control point, undo, redo | All four arrow points restored exactly |
| Erase middle of stroke | Only selected segment disappears in segment mode |
| Undo after import | Entire pre-import document returns |
| Switch page during active gesture | Gesture cancels; no edit leaks to next page |
| Draw with finger/stylus/mouse | Equivalent document-space geometry within defined tolerance |
| Reload after autosave | Last acknowledged local snapshot restores |
| Storage quota failure | Work remains in memory and user sees a clear recovery path |
| Export then import notebook | Object count, styles, geometry, coordinates, and notebook-page mapping round-trip |

## Measurement plan

Do not claim “perfect” or “faster than competitors” without measurements. Track:
- Pointer-to-visible-ink latency (p50/p95) on representative iPad and Android devices.
- Recognition precision and false-conversion rate on a labelled, diverse student-stroke set.
- Undo/redo exactness across randomized edit sequences.
- Save recovery rate after forced reload/crash tests.
- Export/import round-trip mismatch rate.
- Task completion rate for essential operations using touch only and keyboard only.
- Collaboration divergence duration and recovery rate after reconnect, once collaboration exists.

Release gates should be based on measured thresholds agreed before testing. Recognition should remain opt-in until the false-conversion rate is acceptably low.

## Evidence and references

- Excalidraw arrow binding concerns: https://github.com/excalidraw/excalidraw/issues/4797
- Excalidraw undo/redo arrow regression: https://github.com/excalidraw/excalidraw/issues/9194
- Excalidraw touch/mobile polyline and arrow report: https://github.com/excalidraw/excalidraw/issues/9929
- Excalidraw cancel in-progress drawing request: https://github.com/excalidraw/excalidraw/issues/11176
- Excalidraw partial eraser behavior report: https://github.com/excalidraw/excalidraw/issues/10725
- Community discussion of arrow repositioning, lag, editing, and undo frustrations: https://news.ycombinator.com/item?id=47571376
- University of Miami digital whiteboard accessibility observations: https://academictechnologies.it.miami.edu/explore-technologies/technology-summaries/collaborative-digital-whiteboards/index.html
- University of Melbourne comparison of whiteboard export and accessibility: https://lms.unimelb.edu.au/staff/guides/zoom/digital-whiteboard-and-collaboration-tool-comparison-guide
- Lessonspace user review excerpts about intermittent sync/bugs and clunky workflows: https://www.capterra.com/compare/203470-214057/Microsoft-Whiteboard-vs-Lessonspace

## Scope and honesty

This backlog does not assert that collaboration, cloud sync, secure textbook ingestion, PDF annotation, or production-grade accessibility are already shipped. It records the safeguards required before those features can be described as production-ready.
