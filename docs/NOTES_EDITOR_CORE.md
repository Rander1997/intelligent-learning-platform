# Notes Editor Core

**Branch:** `feat/notebook-editor-core`  
**Depends on:** `feat/notes-home-mvp`  
**Scope:** first working notebook-page editor slice. It does not add PDF import, audio, AI-generated notes, collaboration, or cloud sync.

## Interaction contract

- Opening a subject notebook loads its own document, isolated by stable subject ID.
- The text tool is active by default. One tap on an empty page creates a text box and synchronously focuses its input so the tablet keyboard can open from the same user gesture.
- New text boxes start at 40% of the page width and one line in height.
- Text areas grow vertically as text wraps or more lines are entered.
- Selecting a text box exposes a dedicated move grip and four resize handles. Moving and resizing use normalized page coordinates so placement survives tablet and phone resizing.
- Text can be formatted with the repository typography presets (title, heading, body, caption), bold/italic/underline, alignment, 12–36px size and 1.25–2.00 line spacing without rasterizing it into the page.
- The ink tool reuses the platform stroke-processing pipeline: coalesced pointer samples, bounded duplicate filtering, display-only smoothing, pressure-aware widths, animation-frame live-canvas rendering, and optional finger-touch filtering. Original vector samples remain stored for replay and later recognition. Recognized shapes are editable SVG paths with draggable control points and whole-shape movement; their untouched source strokes are embedded for exact restoration.
- The local shape-recognition engine is connected to the pen workflow. With the smart-conversion toggle enabled, a stroke is converted only when the deterministic recognizer exceeds a conservative confidence threshold; ambiguous marks remain freehand. The learner can also select a raw stroke and request conversion manually.
- Pages can be added, navigated, duplicated with fresh IDs for every element/source stroke, and safely deleted while retaining at least one page. Page backgrounds include dotted, ruled, grid, plain and night modes. The active page can be printed to A4/PDF without editor controls or selection handles.

## Document engine

- Documents are schema-versioned and separated by subject ID.
- IndexedDB is the primary persistence engine. Guarded localStorage is the fallback; if both are unavailable, the current session remains editable and the save status reports the limitation.
- Writes are debounced, with a page-hide flush, to reduce data loss during navigation.
- Restored documents are normalized: at most 250 pages, 1,000 elements per page, 5,000 elements per document, 200,000 stored stroke samples, 10,000 characters per text box and 1 MB of text per document, alongside bounded typography, validated colors, clamped geometry and validated vector control points/source strokes. The editor enforces the same budgets before accepting new content or duplicating a page.
- Undo/redo reuses the shared grouped edit-history engine so a continuous typing or pointer gesture is grouped rather than creating a history item for every sample.

## Quality boundaries

- No user document is mixed into the official curriculum library.
- No automatic cloud upload or deployment is introduced.
- PDF rendering/import, OCR, handwriting recognition, AI explanation, audio, and collaborative editing remain separate future engine slices and must be designed with privacy, quota, failure recovery, and accessibility controls before implementation.

## Verification

- Geometry tests cover one-tap 40% width creation, one-line initial height, page-bound clamping, move/resize behavior and normalized pointer coordinates. Stroke-processing tests cover tiny remaining sample budgets so point caps cannot create invalid samples.
- Storage tests cover empty document creation, independent page IDs, deep page duplication, malformed document normalization, subject isolation, pressure-aware stroke restoration, and reversible shape persistence. Shape tests cover editable control points, movement transforms and original-stroke recovery.
- Run repository checks from the repository root: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- Verify on iPad Safari in portrait and landscape: tap-to-type, Arabic/English input, keyboard opening/closing, long text growth, selection, move grip, all four resize handles, autosave after reload, page navigation and pen strokes.


## Smart shape recognition — 2026-12-26

The notebook pen now calls the existing offline recognizer when a stroke is committed. The default confidence gate is 0.86; ambiguous strokes remain untouched. The learner can turn automatic conversion off, or select a freehand stroke and request a lower-threshold manual conversion. Recognized lines, arrows, arcs, curves, circles, ellipses and polygon families render as editable SVG vector paths. Shapes can be selected, moved, and adjusted through their detected control points. Every converted shape carries a bounded copy of the exact source ink so “restore original drawing” and undo/redo remain lossless. The stored document schema remains backward-compatible with existing version-1 notebooks.

This is a deterministic heuristic, not a claim of human-level understanding. The confidence score is an internal fit score, not a calibrated probability; the threshold should be measured against a labelled set of real student gestures and tested with Apple Pencil and touch on iPad before being treated as production accuracy.

## Precision eraser

- The eraser is a first-class pointer tool with an adjustable circular diameter, a live cursor preview and pixel-accurate hit testing that stays circular on the portrait A4 page.
- It clips freehand strokes at exact segment-circle intersections, interpolates pressure at the cut boundary, accounts for the rendered stroke thickness, and preserves untouched fragments as independent editable strokes.
- Erasing a recognized vector shape uses its retained source stroke, so the erased area is genuine and the untouched remainder returns to editable ink rather than deleting the entire shape.
- Text objects are removed only when the eraser intersects their measured box. Eraser gestures pass through the visual layers without activating text editing or shape handles.
- Regression tests cover middle-of-stroke fragmentation, complete removal, untouched paths, single-point marks, stroke-width hit testing, interpolated cut points and fragment IDs.

## Selection geometry engine

The next editor slice adds a reusable, document-model-level selection engine without changing the persisted notebook schema:

- Lasso samples are sanitized, clamped to the normalized page and de-duplicated before hit testing.
- Polygon hit testing includes boundary contact and selects text boxes and vector shapes against their true rotated quadrilateral footprints (not their wider axis-aligned envelopes); ink strokes use their physical padded bounds. Elements crossing the lasso boundary are included without selecting empty corner regions around rotated objects.
- Group translation is immutable and page-bounded. Ink pressure samples remain intact, and recognized shapes move together with their retained source stroke.
- Group duplication creates fresh element IDs and fresh retained-source IDs while preserving formatting, geometry and vector control points.
- A dedicated budget predicate prevents callers from duplicating a selection beyond the document element limit.

The notebook page now exposes a dedicated freehand lasso tool. The gesture captures pointer samples, renders a lightweight SVG preview, selects intersecting text/ink/shape bounds, and supports group duplication and deletion. Single-element selections continue to feed the existing text/shape editing controls. Switching back to the standard selection tool reveals a group boundary that can be dragged to move the entire selection as one unit. The translation is computed from the gesture's original snapshot and clamped against the aggregate selection bounds, preserving relative spacing and keeping every selected object on the page. A proportional resize handle is now attached to the lower-right of the group boundary. It scales the selected text boxes, ink samples, stroke widths, vector-shape bounds and retained source ink from a shared top-left anchor; page-edge constraints are applied by the geometry engine. Group rotation uses a persisted, backward-compatible rotation field for text and vector objects, rotates freehand samples and retained shape-source ink around one shared group pivot, and computes visual bounds from rotated corners. Validate lasso pointer capture, dense and sparse paths, touch, Apple Pencil, copy/delete undo/redo, and all document budgets on iPad Safari before production release.

### Group resize safeguards

- Resize gestures use a snapshot of the selected elements, so repeated pointer events do not compound rounding drift.
- The geometry engine applies a shared scale to preserve relative positions and proportions; text font size and stroke thickness scale with the group.
- The selection is clamped at the page's right and bottom edges with one shared scale factor, so edge constraints never distort the group's aspect ratio.
- Pressure samples and source-stroke identity are retained during transformation.
- Keyboard users can move the selected group with arrow keys and resize it from the focused handle; Shift applies larger movement/scale increments.
- Regression coverage includes mixed text/ink/shape groups, immutable originals, edge clamping, and invalid scale inputs.

## Duplicate-page identity integrity

A duplicated recognized shape receives two independent stable identifiers: one for the visible vector object and a separate one for its retained original-ink payload. The retained source geometry is deep-copied, so edits or erasure restoration on the duplicate cannot alias the original page's data. A regression test verifies identifier separation and nested-array independence.


## Group rotation

- Multi-selection rotation is performed around the aggregate visual center. Text and vector-object centers orbit the shared pivot while their own orientation is updated; freehand ink and retained source strokes rotate sample-by-sample with pressure preserved.
- Rotated text and vector shapes render from their persisted angle, and selection bounds use the rotated visual envelope, while lasso intersection uses the exact rotated quadrilateral rather than that envelope.
- A touch-sized rotation handle supports pointer capture and live preview from an immutable gesture snapshot. Keyboard users can rotate with left/right arrows; Shift applies a larger angular step.
- The rotation engine clamps the resulting visual group to the page as one unit, preserving relative placement and preventing off-page content.
- Existing schema-version-1 documents remain compatible: missing or malformed rotation values normalize to zero degrees.
- Regression tests cover mixed text/ink/shape rotation, source-stroke integrity, pressure preservation, rotated bounds, invalid input, edge clamping and immutable originals.


### Precision lasso geometry

- Rectangular text and vector objects expose a four-corner visual footprint calculated from their persisted rotation angle.
- Lasso intersection checks containment in both directions and edge crossings, including boundary contact. This prevents a rotated object's empty axis-aligned corner regions from being selected accidentally.
- Freehand ink retains a padded physical bounding footprint for predictable selection around thin strokes.
- Regression tests cover both a false-positive region inside a rotated object's broad envelope and a true visible intersection.


### Precision tap selection

- The selection engine now provides point hit testing in normalized page coordinates. It measures distance to ink segments and recognized-shape source paths, and uses rotated quadrilaterals for text boxes.
- Touch tolerance is supplied in page-space units by the canvas, so a small finger-target radius remains consistent in screen pixels across different page sizes.
- When multiple elements overlap at the same hit distance, tie-breaking follows the editor's actual paint layers (ink, vector shapes, then text), and then document order within each layer.
- Tapping near an element while the selection tool is active can select it even when the pointer lands just outside its visible edge; tapping empty space still clears selection.
- Tests cover overlapping objects, rotated text, thin ink paths, recognized vector paths, invalid pointer coordinates and touch tolerance.

### Recognition input resilience

- Shape conversion now derives its editable bounds and fallback endpoints from the same finite coordinate samples accepted by the recognizer. A malformed pointer sample can no longer turn otherwise valid shape geometry into non-finite coordinates.
- The retained source-ink payload remains an exact copy of the original stroke, including samples excluded from geometric fitting, so restoration does not silently rewrite the learner's original input.
- Regression coverage verifies finite editable control points and exact source-payload retention when interrupted or malformed samples are present.

### Shape conversion metadata guards

- Recognized control points are accepted only as a complete finite set; partial or malformed geometry falls back to safe endpoints rather than leaking invalid coordinates into the editor.
- Recognition confidence thresholds are bounded to the supported range, and non-finite thresholds revert to the conservative default so malformed settings cannot bypass the automatic-conversion gate.
- Stroke width and confidence metadata are normalized before the shape is persisted.
