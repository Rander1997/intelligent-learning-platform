# Smart Drawing Engine — Design Specification

## Status and scope

This document defines the first implementation contract for the student study workspace's intelligent drawing tools. It is a design artifact, not a claim that the drawing engine is already implemented.

The engine converts rough freehand strokes into clean, editable geometry while preserving the learner's intent. It must work locally in the browser for low-latency interaction and must not require an AI/network request for ordinary shape recognition.

## Product behavior

1. The learner draws naturally with a pen, touch, or pointer.
2. While drawing, show the original stroke with responsive ink rendering.
3. After pointer release, analyze the stroke and show a short-lived clean-shape preview only when confidence is high.
4. Accept the preview automatically when the selected smart-shape mode is enabled; otherwise offer a clear convert action.
5. Keep the result editable as geometry, not as a flattened bitmap.
6. Preserve undo/redo semantics: one gesture is one history operation.
7. Never silently replace an ambiguous or expressive freehand drawing.

The feature must have a visible enable/disable control and a user-adjustable correction strength. The default should favor preserving intent over aggressive beautification.

## Supported geometry, staged

### Initial recognizers
- Straight line and polyline.
- Single- and double-ended arrows.
- Circle and ellipse.
- Rectangle and rounded rectangle.
- Triangle and regular/simple polygon.

### Next recognizers
- Quadratic and cubic Bézier curves.
- Circular arcs and elliptical arcs.
- Angle and perpendicular/parallel constraints.
- Dimension and alignment guides.

### Later, only after measured quality
- Multi-stroke diagrams and connectors.
- Diagram symbols and flowchart conventions.
- Handwriting-to-text, kept separate from shape recognition.

## Recognition pipeline

### 1. Capture
Store pointer samples in page-coordinate space with x/y, timestamp, pressure (when available), pointer type, and stroke identity. Normalize device pixel ratio at the rendering boundary; geometry must remain in document coordinates.

### 2. Preprocess
- Remove duplicate and near-duplicate points.
- Apply light noise filtering without erasing corners.
- Resample by arc length for stable feature extraction.
- Preserve the raw sample sequence for undo, replay, and fallback.
- Detect pauses and speed changes as supporting signals, not decisive rules.

### 3. Extract features
Compute path length, endpoint distance, bounding box, aspect ratio, closure gap, turning angles, curvature, stroke direction, point density, and fitting residuals. Use scale-independent normalized features so the same gesture behaves consistently at different zoom levels.

### 4. Generate candidates
Fit only plausible candidate families:
- Line: total least-squares fit and maximum perpendicular residual.
- Polyline/polygon: corner detection from smoothed turning angles and segment fitting.
- Circle/ellipse: least-squares fit with residual and axis-ratio checks.
- Rectangle: four dominant corners, near-right-angle checks, and opposite-side consistency.
- Arrow: shaft plus one or two converging head branches near an endpoint; validate direction and head symmetry without requiring perfect symmetry.
- Bézier: fit quadratic/cubic curves and compare residual against simpler line/polyline candidates.
- Arc: fit a circle/ellipse to a contiguous curved segment and verify angular coverage and radial residual.

### 5. Score and decide
Use a deterministic, explainable weighted score per candidate. Signals include geometric residual, topology, closure, corner count, symmetry where appropriate, and gesture duration. Apply minimum confidence thresholds and a margin over the second-best candidate. If candidates are too close, retain the freehand stroke.

No model should invent missing geometry or infer a diagram's meaning from a single ambiguous stroke.

### 6. Beautify
- Snap endpoints to nearby geometry only within a small, zoom-aware tolerance.
- Offer optional horizontal, vertical, 45-degree, parallel, and perpendicular constraints.
- Preserve the original approximate size, orientation, and placement.
- Use consistent stroke joins and caps.
- Do not force circles into ellipses or vice versa when the fit is ambiguous.
- Do not change the intended arrow direction.

### 7. Commit
Store a typed editable object plus the original stroke and recognition metadata. Suggested object kinds: line, polyline, arrow, circle, ellipse, rectangle, polygon, bezier, arc. Keep source samples, selected fit, confidence, and transform history so the learner can revert to the original ink.

## Interaction and editing

- Selection handles must be SVG-rendered and consistent with the platform's icon system.
- Lines expose endpoint handles; arrows expose shaft endpoints and head geometry.
- Curves expose start/end handles and Bézier control points.
- Arcs expose center/radius or ellipse axes and start/end angle handles.
- Polygons expose vertex handles; regular polygons may additionally expose rotation and radius controls.
- Provide free rotation, move, resize, duplicate, delete, outline color, and stroke width.
- A shape's hit area must be larger than its visible stroke for touch accessibility.
- Selection and handles must not obscure the underlying textbook page.
- Keyboard shortcuts are optional; all essential actions must remain usable on touch devices.

## Rendering and persistence

- Render editable geometry as SVG paths/shapes, not raster screenshots.
- Store annotations in document/page coordinate space, independent of zoom and viewport.
- Keep page content, annotation layers, and selection affordances separate.
- Persist changes locally first with debounced writes and crash recovery; synchronize only through an explicit authenticated sync layer.
- Export to PDF by compositing a rendering of the page and annotations while preserving the original source PDF.
- Store schema version and provide migrations for annotation objects.

## Performance targets

- Pointer-to-ink feedback should remain responsive and local.
- Candidate analysis should complete quickly enough not to interrupt the drawing flow; run expensive fitting off the critical pointer-move path.
- Avoid re-rendering the full document page for every pointer sample.
- Batch updates with requestAnimationFrame in the eventual client implementation.
- Keep recognition deterministic for the same input and engine version.

## Accessibility and safety

- Provide a setting to disable automatic conversion.
- Make conversion reversible with one undo action.
- Do not rely on color alone to communicate selection or confidence.
- Support reduced motion and touch-sized handles.
- Keep student annotations private by default.
- Do not send stroke content to external AI services for core shape recognition.

## Acceptance tests

1. A roughly drawn arrow becomes a clean arrow only when the shaft/head topology and confidence pass thresholds.
2. An ambiguous V-shaped mark remains freehand rather than becoming an arrow.
3. A roughly drawn circle and a deliberately drawn ellipse are distinguished by fit and aspect ratio.
4. A rectangle with imperfect corners becomes a clean rectangle without changing its overall proportions.
5. A smooth curve is not simplified into a straight line when the curve-fit improvement is significant.
6. An arc remains an arc and exposes editable center/radius/angle controls.
7. A polygon preserves its detected vertex count and does not add invented corners.
8. Undo restores the exact original freehand stroke; redo restores the recognized object.
9. Zooming and resizing the viewport do not change annotation placement on the page.
10. Disabling smart recognition leaves the original stroke untouched.
11. Saving, reloading, and exporting preserve geometry and page alignment.
12. Recognition remains local and works without network access.

## Implementation sequence

1. Define typed annotation geometry and coordinate transforms.
2. Implement capture, preprocessing, and raw-stroke persistence.
3. Implement line, arrow, circle, ellipse, rectangle, and polygon fitters with confidence thresholds.
4. Add reversible conversion and editable SVG handles.
5. Add Bézier and arc fitting plus their editing controls.
6. Add optional geometric constraints and snapping.
7. Add deterministic unit tests, pointer-level interaction tests, persistence tests, and PDF export tests.
8. Profile on a representative low-powered tablet before enabling automatic conversion by default.

## Explicit non-goals

- Replacing the complete textbook with a canvas.
- Flattening annotations into the original PDF during editing.
- Sending every stroke to a cloud model.
- Converting every freehand mark into a geometric shape.
- Using decorative emoji or inconsistent icon sets; interface symbols must be coherent SVG artwork.

## Implemented slice — 2026-12-26

A first browser-side ink-quality slice is implemented: display-only corner-aware smoothing, adjustable user strength, fine-grained pen width, finite/duplicate pointer sample filtering, a bounded point stream, and regression tests. See [INK_RENDERING_AND_PEN_QUALITY.md](INK_RENDERING_AND_PEN_QUALITY.md). This does not yet provide native PencilKit latency, pressure/tilt fidelity, palm rejection, or a dedicated live-ink rendering layer.

## Dedicated live-ink layer — 2026-12-26

The active pointer stroke is rendered on a separate transparent canvas in requestAnimationFrame batches. React no longer receives a state update for each pointer movement, and committed strokes are redrawn only after commit/settings changes. Coalesced pointer samples and pointer-up flush are supported. This is still main-thread browser canvas, not native PencilKit or worker rendering. See [INK_RENDERING_AND_PEN_QUALITY.md](INK_RENDERING_AND_PEN_QUALITY.md).
\n\n## Conservative geometry fitting — 2026-12-26\n\nThe local recognizer now requires both a plausible closure gap and sufficient path length before treating an open gesture as a closed shape. Closed-shape classification uses normalized elliptical radial-fit error; quadrilaterals must demonstrate opposite-side consistency before becoming rectangles/squares, and non-right-angled quadrilaterals are only accepted as diamonds when side lengths are sufficiently consistent. Pentagon/hexagon recognition also requires bounded radial and side-length variation. Ambiguous or irregular candidates remain freehand instead of being forced into a named shape.\n\nThis directly targets observed complaints about snap-to-shape changing intended geometry, crude rectangles being classified as arrows/trapezoids, right-angle triangles and perpendicular lines breaking, and shape recognition errors returning after correction. Recognition remains deterministic and local. Thresholds are initial engineering heuristics, not a measured accuracy claim; they require a labelled student-stroke benchmark and device testing before calibration.\n
Recognized polygonal geometry stores its detected normalized vertices as editable SVG control points. This preserves the learner's actual orientation and proportions for rotated rectangles, triangles, and irregular-but-valid polygons instead of replacing them with an axis-aligned default template. Ellipses simplified to five or six dominant points are distinguished from regular pentagons/hexagons using radial-fit and side-variation signals.


## Arrow geometry preservation — 2026-12-26

Arrow recognition now retains the actual shaft start, arrow tip, and both head-wing points as normalized editable SVG control points. The generated path follows the learner's captured orientation directly, rather than replacing the head with a generic template and rotating a horizontal arrow. This preserves asymmetry and the student's intended head shape while keeping the arrow editable. Tests cover the shaft/head path and a V-shaped false-positive guard. The recognizer remains single-stroke and heuristic; multi-stroke arrows, connectors, attachment targets, and diagram semantics are not implemented by this change.

Arrow recognition is direction-independent: the recognizer evaluates both the captured point order and its reverse, so students can draw the shaft first or begin at the arrowhead. The resulting SVG path is normalized to the arrow's local bounding box and keeps the detected head-wing geometry.
