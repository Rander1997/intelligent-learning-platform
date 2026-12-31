# Implementation Status

## Completed in this branch

- Created a pnpm workspace.
- Added a Next.js App Router web application using TypeScript.
- Added an Arabic RTL learning workspace with a Notability-inspired notebook layout.
- Added a minimal health endpoint at `/api/health`.
- Added an environment-variable template and ignore rules.
- Added an interactive drawing canvas supporting pointer/touch input, pen colors, translucent highlighting, erasing, and undo.
- Added page-scoped local autosave for notebook drawings using browser localStorage. Drawings are keyed by note ID and page number, restored on reload, and retained when switching between notebooks/pages in the same browser profile.
- Added local notebook management: create a notebook, rename the selected notebook, and delete a notebook with its associated drawing data. The notebook list is persisted in localStorage.
- Added a visible local-save status indicator.

- Added a subject-neutral lesson presentation engine with bounded scene timelines, typed text/formula/shape/chart/table/timeline/geometry visuals, deterministic transitions and animation tracks, seekable playback, reduced-motion handling and source-block attribution.
- Added a typed geometry construction compiler and progressive SVG rendering for source-linked points, paths, circles, angles, polygons and derived parallel/perpendicular constructions.
- Added a teacher-facing presentation editor inside the admin lesson-factory draft workflow: scene/visual management, duration and transition controls, animation presets and keyframe timing, timed source-linked captions, live preview, and bounded undo/redo.
- Presentation edits are currently retained by the lesson factory's browser-local draft storage on the current device. Submitting a lesson with a presentation now checks its structure and compiled timeline first.

## Important current limitations

- Local drawings are stored only in the current browser profile on the current device. They are not synced to an account or another device.
- The three original lesson examples and three-page lesson structure remain demonstration content. New notebooks are personal blank notebooks with a generic writing page; sharing and server-side notebook records are not implemented.
- The drawing layer stores strokes only. Text insertion, shapes, image/PDF placement, handwriting recognition, and object selection are not implemented.
- Browser storage can be cleared by the user/browser and is subject to browser quota. The UI reports storage errors but does not provide cloud backup.
- The virtual teacher is a visual placeholder; no real avatar animation, speech, or motion engine is implemented.

## Not implemented yet

- General application database provisioning, authentication, or role-based access. Assessment-only PostgreSQL schema migrations now exist under apps/web/db/migrations; they are not an application database connection or deployed persistence service.
- PDF upload/storage, malware scanning, OCR, or extraction workers.
- Curriculum registry and textbook edition management.
- AI generation, retrieval, tutoring, or provider integrations.
- Audio generation, synchronization, or animated character runtime.
- Student assessment persistence and progress analytics.
- Production deployment, monitoring, and automated test pipeline.

## Local development

Requirements: Node.js 20.9+ and pnpm 10+.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

Useful checks:

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Health check: `GET http://localhost:3000/api/health`.

## Next engineering gate

Before adding AI or PDF processing, approve the storage/database design and textbook rights workflow. The next product slice should introduce real notebook/page records and a migration path from browser-local drafts to authenticated server storage. After that, implement the admin-only textbook ingestion pipeline:

1. Admin-only textbook upload with strict file validation.
2. Private object storage and upload metadata.
3. Background ingestion job and page-level extraction records.
4. OCR fallback and extraction confidence.
5. Reviewable extracted text linked to original page numbers.

Do not expose an upload control that appears functional until the server-side upload, storage, validation, and authorization path exists.


## Product direction clarified

The intended product has three connected experiences, not just a notebook canvas:

1. **Smart lesson factory:** select subject, book type, unit, and lesson; use the Student Book as the primary conceptual source and the linked Activity Book for related exercises; generate explanation, notes, summary, examples, and questions with source traceability.
2. **Complete-book library:** display the whole book with crisp page rendering, navigation, zoom, and search where supported. Preserve the original file and keep enhanced scan derivatives separate.
3. **Study workspace:** allow private PDF import and editable annotation overlays (pen, highlighter, eraser, text, shapes, images, blank pages, notebooks, save, and export).

A detailed specification was added at `docs/BOOK_LIBRARY_AND_STUDY_WORKSPACE.md`.

## Current implementation status after this clarification

- The existing web app still has its prototype notebook/drawing canvas and local notebook management described above.
- The current canvas is **not** a PDF annotation system and does not yet provide a complete-book reader or Notability-level editing tools.
- No scan-enhancement pipeline, OCR, textbook catalogue, Activity Book mapping, lesson-generation backend, or cloud document storage has been implemented yet.
- The new requirements are documented only; they must not be described as shipped functionality.

## Revised next engineering priorities

1. Curriculum and book catalogue schema, including separate linked Student Book and Activity Book records.
2. Source ingestion, rights metadata, page extraction, and traceability.
3. A working lesson-generation vertical slice for one unit/lesson and its linked activity exercises.
4. Complete-book PDF reader and page-render pipeline.
5. Scan enhancement with original/derivative comparison and review.
6. Private student PDF import and persistent editable annotation workspace.


## Curriculum catalogue vertical slice added

- Added typed curriculum catalogue records in `apps/web/src/lib/curriculum.ts`.
- Added a responsive selection screen at `/curriculum` for curriculum, grade, subject, book, unit, and lesson.
- Added separate Student Book and Activity Book demo records with explicit companion-book links.
- Added a navigation link from the existing study workspace to the catalogue.
- The screen is explicitly marked as demo data. Its unit/lesson names are placeholders, not verified textbook content or a claim that official Iraqi books have been loaded.
- No database, admin ingestion, actual PDF files, source page mappings, or AI lesson generation are connected yet.


## Local textbook PDF intake prototype added

- Added `/admin/ingest` with book metadata fields (title, grade, subject, book role).
- Added browser-side PDF text extraction using Mozilla PDF.js 4.10.38, retaining extracted text by page number and showing page-by-page review.
- Added basic candidate heading detection and JSON export of the extraction draft, metadata, page text, and candidate headings.
- Added navigation from the curriculum catalogue to the intake screen.
- The selected PDF is processed in the browser only. It is not uploaded or persisted; closing/reloading the page loses the imported file and extracted draft unless the user downloads the JSON export.
- Native PDF text only is extracted. Scanned image pages return empty text; OCR, visual page analysis, true table/math reconstruction, unit/lesson confirmation, database storage, and AI lesson generation are not implemented.
- This is a prototype intake/review tool, not a secure production admin workflow. Authentication, role authorization, malware scanning, server-side storage, and copyright approval are still required before accepting official books into a shared platform catalogue.


## Textbook heading review improvements

- Fixed candidate-heading matching so Arabic labels (الوحدة، الدرس، الفصل، تمارين، مراجعة) are detected using explicit following whitespace/end-of-line checks rather than relying on the Latin-oriented word-boundary token.
- Candidate headings can now be edited by an administrator in the browser and individually marked as reviewed.
- JSON export preserves each candidate's page number, edited text, and a boolean `confirmed` review flag. Unreviewed suggestions remain explicitly unconfirmed; this does not create an authoritative curriculum index.
- Review edits remain in page state only until export; there is still no server persistence, OCR, or automatic semantic classification.


## Browser OCR prototype added

- Added Tesseract.js 6.0.1 as a browser-side OCR dependency.
- The intake screen now offers OCR for pages whose native PDF text layer is empty, using Arabic and English recognition models (`ara+eng`).
- Each scanned page is rendered by PDF.js to an in-memory canvas and passed to Tesseract.js; recognized text is added to that page's extracted text and included in JSON export.
- OCR runs only after the user explicitly starts it. The original PDF bytes remain in browser memory; the PDF is not uploaded to the platform server.
- The browser may download OCR engine assets and language traineddata from the configured Tesseract.js distribution source when OCR is first used. This requires a network connection and should be reviewed before production deployment; OCR output is probabilistic and must be checked by a human.
- This is a client-side prototype, not a scalable ingestion worker. Large books can consume substantial memory and processing time. There is no OCR confidence review UI, page-image retention, background queue, server persistence, or automated tests yet.


## OCR visual review improvements

- Added a side-by-side review workspace for the selected PDF page: the rendered source page is shown next to its extracted text.
- Extracted text can be edited manually before JSON export; each page records whether its text came from the native PDF layer, OCR, manual correction, or remains empty.
- Tesseract's page-level confidence value is retained in the extraction JSON and displayed as an approximate OCR confidence indicator. It is a machine estimate, not a guarantee of correctness.
- The original PDF remains in browser memory only. The preview is rendered on demand for the selected page; there is still no server upload, persistent review database, or OCR background queue.
- Build/typecheck and a real scanned-book OCR run have not yet been executed, so runtime compatibility and recognition quality remain unverified.


## PDF preview lifecycle correction and CI setup

- Corrected the page-preview effect so it waits until the extraction view is mounted; this avoids attempting to draw into a canvas before the review panel exists.
- Reset the previous PDF/OCR state when a new file is selected and delayed revoking the JSON download object URL to improve browser download reliability.
- Added GitHub Actions checks for typecheck, lint, and production build. The first runs exposed workflow configuration issues (duplicate pnpm version declaration, then pnpm cache requiring a lockfile that is not yet committed); both workflow configuration issues were corrected in the branch.
- The workflow has not yet completed a successful run. Typecheck, lint, and build results remain unverified until a run executes with the latest workflow revision.


## TypeScript validation follow-up

- A GitHub Actions run reached TypeScript and exposed invalid newline escaping in the PDF ingestion page. The source had literal line breaks inserted inside string and regular-expression literals.
- Corrected the newline handling in heading detection and PDF text line reconstruction to use explicit escaped newline sequences.
- A fresh workflow run was queued for the corrected revision. Its final TypeScript, lint, and production-build results are pending; do not treat the build as passing until GitHub reports success.


## Exercise alignment baseline added

- Lesson draft generation now returns a separate `exerciseAlignment` list for Activity Book / Workbook blocks.
- The current matching baseline uses normalized token overlap (Jaccard) between each exercise page block and Student Book page blocks. It requires at least two shared terms and a minimum overlap threshold; weak matches remain explicitly unmatched.
- Suggested matches retain both sides' page citations, overlap percentage, shared terms, and a teacher-review warning. This is a transparent lexical heuristic, not semantic AI, and must not be presented as verified lesson mapping.
- Matching is page-level and browser-local. Per-question segmentation, multilingual semantic matching, teacher approval UI, database persistence, and real-textbook validation remain future work.


## Numbered exercise segmentation added

- Added `exerciseItems` to the lesson draft. It splits activity/workbook text only when multiple explicit question or numbering markers appear at line starts; otherwise it preserves the full page as one item.
- Each item retains its parent page-block ID and original page citation. Lexical candidate matching now evaluates each item separately against Student Book page blocks.
- Segmentation is heuristic and does not infer boundaries from layout, images, or meaning. It requires teacher verification; unnumbered and multi-column questions may remain grouped.


## Provider-neutral account and sync foundation

- Added `apps/web/src/lib/account-data.ts` with provider-neutral types for internal learner accounts, external identity links, learner-owned records, learning progress, sync operations, sync states, and a repository contract.
- This is a domain-contract foundation only. It does not add Google OAuth, sign-in UI, a database, API endpoints, cloud storage, or cross-device synchronization.
- Google account linking is intentionally deferred. When implemented later, the external identity will map to an internal learner ID; learner records will remain keyed to that internal ID rather than an email address.
- Existing notebook and lesson-factory data remain browser-local until a later persistence migration. No current data is being represented as cloud-backed.


## Page annotation data model foundation

- Added typed, page-scoped annotation records for text and geometric shapes (rectangle, ellipse, and line), stored separately from freehand pen strokes.
- The learner workspace snapshot now has a version-compatible `annotations` map; older snapshots without that field load with an empty map and remain readable.
- Save calls that have not yet been updated to supply annotations safely persist an empty annotation map.
- The study UI can add text by clicking a page, edit selected text, add a rectangle/ellipse/line at a clicked position, select annotation objects, drag text and shapes with the cursor tool (mouse or touch), resize selected shapes using the corner handle, and delete the selected object. Dragged positions and resized dimensions are stored relative to the page and autosaved with the learner workspace. The initial shape choice uses a simple prompt; freehand shape drawing and multiple resize handles are not implemented yet. Images can be inserted from the device, downscaled to a maximum 1600-pixel edge and JPEG-compressed before being stored as page annotations. Images can be selected, moved, resized from the corner handle, and autosaved locally. Large source images above 8 MB are rejected; image data remains in browser storage and may be limited by available localStorage quota.
- Data remains browser-local under the device-local learner workspace. No cloud sync, database, or Google sign-in is added.

## Learner-scoped local workspace and notebook progress

- Added `apps/web/src/lib/local-learner-store.ts` with a device-local internal learner ID and a versioned learner workspace snapshot.
- Notebook metadata, page drawings, selected notebook, current page, and per-notebook reading progress are now stored together in the learner workspace.
- Per-notebook progress records the last page, visited page numbers, and last-opened timestamp. The workspace shows the visited-page count for the selected notebook.
- Added a one-time compatibility read for the previous notebook and drawing localStorage keys. Existing data is loaded into the new workspace snapshot when no new snapshot exists.
- The learner ID is a local device identifier only. It is not authenticated, portable to another device, or a security boundary. Browser storage remains clearable and quota-limited.
- This change does not add a database, server-side authorization, Google sign-in, cloud backup, or cross-device sync. Those remain deferred.
- GitHub Actions checks for the latest workspace changes are pending; do not claim typecheck, lint, or build success until the runs complete.


## Local PDF reader
- Added `/reader` as a local PDF library and reader. PDF files are stored as binary data in IndexedDB, separate from the learner workspace's localStorage snapshot.
- Supports importing PDF files up to 100 MB, listing and deleting imported files, page navigation, and zoom controls. PDF.js renders pages on demand in the browser.
- Files remain on the current browser/device; there is no server upload, account sync, or cloud backup. The reader is currently a separate reading surface; annotation overlays and linking imported books directly to curriculum notebooks remain future work.

- The PDF reader now supports per-page pen, highlighter, eraser, and undo overlays. Ink coordinates are normalized to the page and stored separately in IndexedDB, preserving the original PDF bytes.
- PDF pages also support text notes (double-click to edit), rectangle/ellipse markers, image insertion (up to 8 MB source, resized and JPEG-compressed), selection, and deleting a selected object. These objects and freehand ink are stored together per page in IndexedDB and remain local to the browser/device. Selected PDF text, shape, and image objects can now be dragged with pointer/touch input; selected shapes and images expose a corner resize handle. Text objects can be moved but are not resizable. These interactions are stored in normalized page-relative coordinates.

- PDF documents can be associated with an existing local learner notebook from the reader toolbar. The association is stored in the local PDF IndexedDB record and references the notebook ID from the learner workspace; it does not upload or duplicate the PDF and remains device/browser-local. This is an initial organizational link, not yet a unified PDF-backed notebook canvas.

## Linked textbook pages inside the learner notebook

- The study workspace now looks up locally imported PDF documents associated with the selected notebook.
- When a linked document exists, its original PDF page is rendered directly as the notebook page surface; page navigation follows the PDF's actual page count.
- Existing notebook drawing strokes and text/shape/image annotations remain separate overlays above the rendered PDF. The PDF source bytes are not modified.
- Page-specific work continues to save through the existing local learner workspace. The PDF itself and its link remain in IndexedDB on the current browser/device.
- This is the first visual integration slice: PDF page rendering and notebook overlays share one study surface, but PDF-reader ink/annotations are still stored in the reader's separate page-ink records rather than automatically migrated or merged into notebook annotations. Unlinking or deleting a PDF and storage lifecycle handling need additional safeguards before production.
- No Google OAuth, database, server upload, or cloud synchronization has been introduced.

## PDF full-text search and deletion cleanup

- Added an in-reader search field that extracts text page-by-page with PDF.js and finds case-insensitive phrase matches in the imported PDF's text layer.
- Results show the matching page number and a short surrounding excerpt; selecting a result navigates directly to that page.
- Search progress is reported during long scans. Search works only where the PDF contains an extractable text layer; scanned image-only pages still require OCR and will not be found by this search.
- Deleting a PDF now also deletes its page ink and annotation records from the local IndexedDB store. If the deleted PDF was open, the reader clears its active page, overlays, and search results.
- All search and deletion behavior is local to the browser. No document is uploaded and no cloud service is used.

## Interface redesign inspired by modern note-taking workflows

- Reworked the study workspace visual system with a tablet-first layout, calmer neutral canvas, clearer typography, larger touch targets, refined paper surface, and consistent spacing, borders, and elevation.
- Added persistent primary navigation for Study Space, Curriculum Library, and PDF Books.
- Refreshed the PDF reader and curriculum selection screens to use the same visual language.
- Existing notebook drawing, annotation, PDF reading, search, and local persistence behaviors are retained; this change is primarily a presentation and navigation redesign.
- The design takes inspiration from common productivity patterns observed in Notability's public product materials, but does not copy its branding or proprietary assets.
- This is not feature parity with Notability. Audio recording/transcription, handwriting recognition, side-by-side documents, AI study tools, and cloud sync remain separate future capabilities; no such functionality is claimed by this redesign.


## SVG-first interface policy
- The platform interface uses a shared inline SVG icon component at `apps/web/src/components/icon.tsx`.
- Navigation, editing tools, file actions, upload, search, paging and decorative interface marks use consistent SVG artwork rather than emoji or Unicode icon substitutes.
- Icons are decorative to assistive technology; controls retain explicit accessible labels.
- This is an interface iconography rule. Student freehand ink and PDF page annotations remain user-created drawing data and are not replaced by icons.


## Linked PDF split study view
- A notebook linked to a local PDF can switch between a single-page reading view and a side-by-side study layout.
- Split view keeps the source PDF page and the learner's note page visible together, with a shared page selector so both panes follow the same page number.
- The PDF pane is read-only in this layout; handwriting, text, shape and image annotations remain on the notebook surface. The original PDF remains unchanged.
- The layout is responsive: two columns on larger screens and stacked panels on narrow screens.
- This is a local-device workflow; it does not introduce account sync or cloud storage.


## Pen and highlighter controls
- Added adjustable pen colors (blue, black, red, green) and four pen widths.
- Added three translucent highlighter colors and three highlighter widths.
- Settings are applied to new strokes while preserving the exact color and width on each saved stroke, so changing the active tool settings does not restyle previous writing.
- Color and width previews are inline SVG artwork; no emoji or Unicode icon substitutes are used.
- The four drawing preferences are saved under a versioned browser-local key and restored when the workspace opens. They remain device/browser-local and are not synchronized across devices.


## Smart freehand geometry recognition
- Added an offline, on-device geometry recognizer in `apps/web/src/lib/shape-recognition.ts`; it uses stroke simplification, closure detection, corner counting, straightness, and arrowhead geometry checks. It does not send handwriting to a cloud AI service.
- With Smart Shapes enabled, a completed pen stroke can be converted immediately into an editable vector annotation: line, arrow, ellipse/circle, rectangle/square, triangle, diamond, pentagon, or hexagon.
- Recognized geometry is stored as a normal page annotation, selected automatically, and can be moved and resized with the existing selection tool. SVG renders the final geometry cleanly.
- Ambiguous or unsupported strokes remain untouched as freehand ink; recognition is heuristic and intentionally avoids forcing a shape when confidence is low.
- Smart Shapes can be switched off from the toolbar; the preference is stored with the local drawing-tool settings.
- This first pass is active in the notebook workspace. PDF-reader ink recognition and advanced per-vertex editing/rotation handles remain follow-up work.


## Smart geometry recognition in PDF reader
- Extended the same offline freehand recognizer to the PDF annotation layer.
- Pen strokes on PDF pages can now snap to editable SVG geometry; highlighting and erasing remain freehand operations.
- Recognized PDF shapes are saved with the page annotations in IndexedDB, and can be selected, moved, and resized like other PDF objects.
- The smart conversion switch shares the notebook preference and can be disabled from the PDF toolbar.


- Added a distinct circle classification in addition to ellipses. Resizing recognized circles and squares preserves their equal physical width and height, so they do not accidentally become ovals or rectangles.


## Direct vector geometry editing
- Selected recognized lines, arrows, rectangles, squares, triangles, diamonds, pentagons, and hexagons expose SVG control points.
- Dragging an individual control point reshapes that segment or vertex directly; arrow shaft and arrowhead points can be adjusted independently.
- Control-point coordinates are stored with the annotation, so edits persist with the learner's local notebook snapshot.
- Circle and ellipse remain resizeable as complete curves; vertex editing is not applied to smooth curves.
- The same direct control-point editing is available in the PDF reader; edited points are stored with the PDF page annotations in IndexedDB.


## Selected-shape finishing controls
- Notebook and PDF annotations now expose a dedicated rotation grip on a selected vector shape. Drag around the shape centre to rotate it continuously; the rotation angle is persisted with the annotation.
- Selected shapes expose an inline palette and four stroke-width presets. Changes update the SVG vector stroke without changing the geometry.
- Notebook style and rotation settings persist in the learner workspace snapshot. PDF style and rotation settings persist in the IndexedDB page-annotation record.
- Controls are SVG-based and support pointer/touch interaction; they do not introduce emoji or rasterized shape artwork.


## Smooth curve and arc recognition
- Smart shape recognition now detects smooth open strokes as either a quadratic arc or cubic Bézier curve, while leaving sharp or ambiguous strokes as freehand.
- Arc editing exposes start, curvature-control, and end points. Cubic curves expose two endpoints and two tangent/control handles.
- Bézier control handles are stored in local shape coordinates, including valid control positions outside the visible bounds where required by the curve geometry.
- The same curve recognition and direct handle editing work in the notebook and PDF reader. The SVG construction guides are visible only while the curve is selected.
- Recognition remains a fast offline heuristic; it does not claim machine-learning accuracy. Curves with strong corners or ambiguous geometry are intentionally not converted.


## Polygon angle measurements and geometry marks
- Added a shared geometry measurement utility for closed polygons: triangle, rectangle, square, diamond, pentagon, and hexagon.
- Selecting a supported polygon exposes independent controls for degree labels and geometric angle marks in both the notebook and PDF reader.
- Degree labels are calculated from the editable vertices, so they update when a student drags a vertex or changes the shape.
- Right angles display a square-corner marker; matching angles within a small tolerance receive matching double-arc marks. Other angles receive a single arc.
- Measurement overlays are SVG and are saved as display preferences on the annotation. The underlying source drawing remains unchanged.


## Interactive geometry instruments
- Added a shared SVG geometry-instrument panel to both the notebook study page and PDF reader.
- Ruler: draggable and rotatable visual scale guide; the action creates a straight editable vector line on the page. The instrument panel stops pointer clicks from triggering the underlying page annotation tool.
- Protractor: draggable and rotatable semicircular degree scale for visual angle reading.
- Compass: adjustable radius control and circle creation. The resulting circle is a regular editable annotation, so it can be selected, moved, resized, recolored, and retained with the page.
- Instrument overlays are transient UI guides; created line/circle annotations are stored with the existing local notebook/PDF annotation data.
- All instrument artwork is inline SVG; no emoji or raster icons are used.


## Three-point angle measurement
- The geometry instrument panel now offers a three-point angle measuring tool in both notebook and PDF reader.
- User taps the first ray endpoint, vertex, and second ray endpoint; the app computes the smaller included angle in degrees.
- The result is a persisted SVG angle annotation with two editable rays, a measured arc, and a degree label.
- Control points can be dragged to refine the rays; the degree label and arc recalculate from the updated geometry.
- The PDF remains unchanged; the measurement is stored as a separate page annotation in IndexedDB. Notebook annotations remain in the existing local workspace store.


## Direct geometry placement on notebook and PDF
- Ruler line placement is now a direct pointer gesture: choose the ruler action, press on the page, drag to set the line direction and length, then release.
- Compass circle placement is now centered on the exact page point chosen by the user; dragging from the center to the circumference sets the radius.
- The compass radius slider remains as a fallback radius for a tap-only gesture and is bounded to the page edges.
- Placement supports pointer input (mouse, touch, and stylus), captures the pointer during the gesture, and can be cancelled from the instrument panel.
- Both tools save ordinary editable SVG shape annotations in the existing local notebook store or PDF page annotation store. The original PDF is not modified.
- New line endpoints are stored as editable control points; circles retain a circular physical diameter on non-square pages by storing width and height in page-relative units.


## Polygon side, perimeter, and area measurements
- Closed editable polygons expose separate controls for side lengths and area/perimeter measurements in the notebook and PDF reader.
- Side lengths account for the rendered shape aspect ratio rather than treating the SVG coordinate grid as square.
- Measurements are shown in relative drawing units (u and u²), not centimeters or square centimeters; physical units require a known calibration reference.
- Measurements update live as polygon vertices are edited and their display preferences are saved with each annotation.


## Direct polygon construction tools
- The geometry instrument panel can now create triangle, rectangle, square, diamond, pentagon, and hexagon shapes by dragging a bounding area directly on notebook or PDF pages.
- Each generated polygon is stored as an editable SVG shape annotation with draggable control points, resize/rotation controls, and the existing angle and side/area measurement overlays.
- Square creation uses the physical page bounds to preserve equal width and height in rendered pixels.


## Real-unit calibration for polygon measurements
- Closed polygon annotations in notebooks and PDF pages can be calibrated by entering the real length of the first side with a unit (mm, cm, or m).
- Side lengths and perimeter are then displayed in the selected real unit; area is scaled quadratically and displayed in the corresponding square unit.
- Calibration is stored with the individual shape annotation and survives local workspace or IndexedDB reloads.
- Calibration can be cleared to return to the relative drawing-unit display. Invalid or non-positive inputs are rejected without changing the shape.
- Geometry remains based on the editable polygon control points; measurements recalculate as vertices are adjusted.


## Polygon classification and worked analysis
- The notebook and PDF reader now expose an on-demand "تحليل الشكل" panel for selected closed polygons.
- Triangles are classified by side equality and angle type (equilateral/isosceles/scalene, acute/right/obtuse).
- Quadrilaterals are checked for right angles, equal sides, and parallel opposite sides to identify squares, rectangles, rhombi, parallelograms, trapezoids, or irregular quadrilaterals.
- Regular-looking pentagons and hexagons are identified by vertex count and approximate side equality; other polygons are named by side count.
- The analysis displays side lengths, measured angles, the expected interior-angle sum, perimeter, and area as ordered Arabic steps.
- Analysis respects page-rendered aspect ratio and any real-unit calibration attached to the shape. It is calculated from current editable control points and is not a general-purpose symbolic geometry solver.

## Geometry validation and reflex-angle accuracy
- Polygon analysis now validates finite coordinates, minimum edge length, non-zero area, and non-adjacent edge intersections before calculating classifications or measurements.
- Invalid, self-intersecting, or degenerate polygons display an Arabic explanation instead of a potentially misleading classification in both the notebook and PDF reader.
- Interior-angle measurement now distinguishes reflex angles on simple concave polygons using polygon winding, while preserving ordinary convex-angle results.
- Validation runs against the current editable control points, so moving a vertex immediately updates whether analysis is safe to display.

## Worked triangle and quadrilateral solutions
- Triangle analysis now expands into a worked solution using the measured side lengths: semiperimeter and Heron's area formula, with a comparison against the coordinate-based area.
- For a triangle whose measured angle is within the right-angle tolerance, the panel identifies the longest side as the candidate hypotenuse and checks the Pythagorean relation using squared side lengths.
- If the angle appears nearly right but side lengths do not agree with the theorem within tolerance, the explanation warns the learner to review the drawing or calibration instead of presenting the theorem as confirmed.
- Convex quadrilaterals now show an area decomposition into two triangles using a diagonal and Heron's formula for each triangle. Concave quadrilaterals explicitly retain coordinate-based area to avoid choosing a diagonal outside the polygon.
- Calculations respect the selected mm/cm/m calibration, including squared units for area. The original polygon geometry remains editable and all results update from its current vertices.

## Polygon triangulation and composite area explanations
- The geometry engine now uses ear-clipping triangulation to decompose validated simple polygons (convex or concave) into non-overlapping triangles while preserving original vertex indices.
- Each triangle's area is calculated with Heron's formula from its three measured side lengths; the panel lists the component triangle areas and their sum.
- The decomposed total is compared with the coordinate-based polygon area. A verification note is shown only when the two methods agree within tolerance; otherwise the coordinate result is retained with a warning.
- If a safe triangulation cannot be found, the panel explains that it is falling back to coordinate-based area rather than inventing a decomposition.


## Interactive geometry problem builder
- Added a reusable guided problem builder to both the notebook workspace and PDF reader.
- Learners can construct a new exercise by selecting Pythagoras (solve for the hypotenuse or a missing leg), triangle area, or rectangle area/perimeter; enter the known values and units; and edit the problem statement.
- The panel validates positive inputs and impossible right-triangle relationships before showing a result.
- Worked solutions display the known data, formula, substitution, arithmetic, units, and a verification step. Triangle area explicitly reminds learners that height must be perpendicular to the base.
- The builder is client-side and does not upload or persist learner-entered problem data; closing/reloading resets the example. This is an initial guided solver for these three formula families, not a general symbolic algebra engine.

## Algebra equations and structured word-problem solver
- Added a reusable algebra builder to the notebook workspace and PDF reader, alongside the geometry problem builder.
- One-variable linear equations support the form ax + b = cx + d, including unique-solution, no-solution, and infinitely-many-solutions cases.
- Two-variable systems support two linear equations in x and y. Cramer's rule displays the determinants, computed values, and substitution checks; singular systems are classified as consistent or inconsistent, including the all-zero coefficient case.
- Structured word problems support four explicit templates: an unknown plus a known amount, an unknown minus a known amount, a known multiple of an unknown, and twice an unknown plus a known amount. The learner can edit the natural-language statement and see the corresponding equation, transformations, result, and substitution check.
- The solver validates incomplete input and uses a numerical tolerance for zero determinants. It is a deterministic local solver for the listed equation forms; it does not parse arbitrary natural-language word problems or solve general nonlinear/multi-variable algebra.
- Entered examples are held in component state only; no server, external AI service, account, or cloud persistence is involved.

## Arabic word-problem text analysis (conservative first pass)
- The algebra panel now accepts a multi-line Arabic word-problem statement and offers an explicit "analyze and suggest equation" action.
- Added a local parser that normalizes Arabic-Indic and Persian digits, common hamza/alif variants, diacritics, and a small supported vocabulary of number words.
- It recognizes a limited set of explicit templates for addition, subtraction, multiplication/multiples, and twice-a-number-plus-a-constant. It proposes the equation and fills the editable numeric fields; the learner must review the suggestion before the solution is used.
- Ambiguous or unsupported wording is reported instead of silently generating an equation. The parser is rule-based, not a general Arabic language model; it does not claim to understand arbitrary prose, multi-step stories, ratios, ages, rates, or hidden assumptions.
- All parsing runs locally in the browser. No text is sent to a server or external AI service.

### Applied word-problem templates (expanded)
- Extended the local Arabic rule parser with bounded templates for:
  - speed × time = distance, when speed, duration, and requested distance are explicitly named;
  - quantity × unit price = total cost, when quantity and unit price are explicitly identified;
  - profit/loss from an explicitly ordered purchase price followed by a sale price;
  - two ages from their sum and difference;
  - two ages when one is explicitly twice the other and their sum is given;
  - two values from a stated ratio and their total.
- Each recognized template produces a displayed equation/law, extracted values, arithmetic steps, and a result in the algebra panel.
- The parser rejects missing or invalid values and reports ambiguity rather than guessing. These are phrase-pattern templates, not general natural-language understanding. Word order and explicit cue words matter; unsupported phrasings should be reworded or solved with the manual tools.
- All processing remains local in the browser; no external AI or server upload is involved.

## Multi-unknown Arabic word problems
- Expanded the local word-problem parser to recognize two bounded relationship patterns involving two unknown values:
  - the sum and difference of two numbers;
  - the sum of two numbers when one is explicitly twice the other.
- For these patterns, the parser extracts and displays the known data, names the unknowns, writes the two-equation system, solves by elimination/substitution, and verifies the resulting values against the original relationships.
- The result view separates givens, unknowns, equation system, worked steps, and final values.
- Ambiguous, invalid, or unsupported wording is rejected with a clarification message. This remains a deterministic phrase-pattern parser; it does not infer arbitrary relationships or claim unrestricted multi-step language understanding.
- The parser and solver run locally in the browser without external AI calls or uploading student text.

### Three-unknown ratio problems
- Added an additional explicit Arabic pattern for a three-part ratio written numerically (for example: "النسبة \u0662 إلى \u0663 إلى \u0664 ومجموعها \u0669\u0660").
- The parser extracts all three ratio parts and the total, calculates the unit share, derives each of the three unknown values, and verifies their sum.
- The result panel identifies three unknowns and displays the ratio and total equations before the worked arithmetic.
- The accepted format is deliberately explicit; other wordings are not silently interpreted.

## Subject-agnostic multi-curriculum architecture
- The platform's core learning-content model is no longer designed around mathematics or a fixed list of school subjects.
- Added `apps/web/src/lib/learning-content.ts` with a versioned `UniversalLesson` envelope and extensible typed learning blocks for explanations, vocabulary, formulas, worked examples, experiments, timelines, maps, diagrams, tables, exercises, media, source analysis, and custom renderers.
- Learning capabilities are independent of subject names. A curriculum subject can declare an open `domain` identifier and any combination of capabilities; new subject identifiers do not require changing a closed subject enum.
- Added capability profiles for language learning, mathematical reasoning, experimental sciences, humanities, and a general fallback. These are reusable teaching/assessment capabilities, not a closed catalogue of subjects. A subject may combine multiple profiles or use custom blocks.
- Curriculum ingestion now accepts a free-form subject name with suggestions rather than restricting the editor to a hardcoded dropdown. This allows entering any current or future school subject.
- The existing curriculum browser still contains only clearly marked Iraqi demo seed data; this change does not claim that all countries, grades, subjects, textbooks, or official lesson content have already been imported. Full coverage requires loading and verifying the relevant curricula and editions.
- The intended hierarchy remains country/curriculum → stage/grade → subject → textbook/edition → unit/chapter → lesson, with page-level source citations and teacher review across every subject.


## تجربة الرئيسية الجديدة (Dashboard)
- إضافة `/dashboard` كمدخل واضح للمنصة قبل الدخول إلى أدوات التدوين.
- ترتيب الواجهة حول إجراء أساسي واحد (فتح مساحة الدراسة)، ثم وصول سريع للمناهج والكتب والدفاتر.
- عرض مجموعات المواد بشكل شامل: اللغات، الرياضيات، العلوم الطبيعية، العلوم الإنسانية، التقنية، والفنون والمهارات؛ وكلها تقود إلى مكتبة المناهج العامة دون افتراض أن بيانات جميع المناهج قد أُدخلت بالفعل.
- تصميم متجاوب RTL، مع حالات تركيز مرئية، ودعم تقليل الحركة، وأيقونات SVG من مكتبة المنصة فقط.
- لا توجد بيانات تقدم أو إنجازات وهمية في لوحة الطالب. وتظل حدود الحفظ المحلي الحالية موضحة بوضوح.


## إعادة تصميم مكتبة المناهج
- تحويل اختيار المنهج إلى تجربة إرشادية واضحة: شريط تقدم، مراحل اختيار مرئية، وحقول مترابطة تتحدث تلقائياً عند تغيير الصف أو المادة أو الكتاب.
- إضافة بطاقة ملخص جانبية تعرض الدرس والمسار الدراسي والكتاب المرتبط، مع بيان أن بيانات الكتالوج الحالية تجريبية.
- حذف بطاقات الشرح التقنية غير الضرورية من مسار الطالب، والإبقاء على تنبيه صريح بشأن حالة البيانات.
- واجهة RTL متجاوبة مع الهاتف واللوحي، وتركيز لوحة المفاتيح، وأيقونات SVG من مكوّن المنصة.

- توحيد رأس قارئ PDF مع تنقل المنصة، وتخفيف ازدحام أدوات القراءة عبر وضع أدوات الحل الهندسي والجبرية داخل مجموعة اختيارية مطوية لا تظهر إلا عند طلب الطالب.


## هوية راندَر البصرية — مساحة الدراسة
- اعتماد نظام بصري مميز لمساحة الدراسة: لوحة جانبية ليلية عميقة، تدرجات نيليّة هادئة ولمسات فيروزية، ورقة دافئة للقراءة، وشريط أدوات زجاجي خفيف.
- إضافة شبكة هندسية دقيقة وخلفية ضوئية منخفضة التباين لإحساس استوديو رقمي متطور دون تشتيت الانتباه عن المحتوى.
- توحيد الحالات النشطة والتنقل والأزرار والورقة ومؤشرات الحفظ تحت ألوان وهوية راندَر، مع استجابة خاصة للهاتف واحترام إعداد تقليل الحركة.
- لم تتغير آليات الرسم أو التخزين أو بيانات الطالب؛ التحديث بصري أساساً.

- توحيد هوية راندَر عبر لوحة الطالب ومكتبة المناهج وقارئ PDF، وإضافة علامة تطبيق SVG خاصة بالمنصة وربطها ببيانات metadata وtheme color للمتصفح.

## تحسين التفاعل في مساحة الدراسة
- إضافة اختصارات لوحة مفاتيح للأدوات الأساسية: V للتحديد، P للقلم، H للتمييز، E للممحاة، T للنص، S للأشكال، وCtrl/Cmd+Z للتراجع عن آخر خط مرسوم.
- مفتاح Escape يلغي وضع إنشاء الأشكال الهندسية أو قياس الزوايا ويعيد أداة التحديد، مع تجاهل الاختصارات عند الكتابة داخل حقول الإدخال.
- شريط الأدوات أصبح قابلاً للتمرير أفقياً على الشاشات الصغيرة، وثابتاً أعلى مساحة العمل أثناء التمرير، مع حالات تركيز مرئية ودعم تقليل الحركة.


## أدوات سياقية للعناصر المحددة
- عند تحديد نص أو شكل أو صورة في صفحة الدفتر، تظهر لوحة إجراءات صغيرة داخل الصفحة فقط أثناء وجود عنصر محدد.
- النص يتيح التعديل، وجميع الأنواع تتيح إنشاء نسخة مستقلة مزاحة قليلاً أو حذف العنصر، مع زر لإغلاق اللوحة وإلغاء التحديد.
- نقل إجراءات التعديل والحذف من شريط الأدوات العام يقلل ازدحام الشريط ويجعل الأوامر مرتبطة مباشرة بالعنصر المقصود.
- اللوحة تدعم RTL واللمس والشاشات الصغيرة، وتستخدم مكوّنات SVG المعتمدة دون رموز تعبيرية.


## تحسين الكتابة بالقلم وسجل التراجع والاستعادة
- أضيف محرك رسم مشترك يستخدم منحنيات تربيعية لتنعيم المسارات بين نقاط القلم، مع الحفاظ على نقاط البداية والنهاية والتوافق مع القلم والتمييز والممحاة.
- يستخدم الدفتر وقارئ PDF محرك الرسم نفسه لتقليل اختلاف الإحساس بين مساحتي الكتابة.
- أضيف سجل إعادة مستقل لكل صفحة في الدفتر؛ التراجع ينقل آخر خط إلى سجل الإعادة، والإعادة تسترجعه، وأي خط جديد يمحو سجل الإعادة لتلك الصفحة فقط.
- أضيف لقارئ PDF تراجعاً وإعادة لخطوط الحبر والتظليل والممحاة على الصفحة الحالية، ويُصفّر سجل الإعادة عند تحميل صفحة أو بياناتها.
- اختصارات الدفتر: Ctrl/Cmd+Z للتراجع، وCtrl/Cmd+Shift+Z أو Ctrl/Cmd+Y للإعادة.
- نطاق التراجع الحالي هو خطوط الرسم الحرة؛ لا يشمل بعد كل عمليات تحرير الكائنات الهندسية أو النصوص والصور.
- التخزين يبقى محلياً: بيانات الدفتر في مساحة الطالب المحلية، وحبر PDF في IndexedDB.


## توحيد إجراءات العناصر في قارئ PDF
- أصبحت إجراءات الكائن المحدد في قارئ PDF تظهر داخل صفحة الكتاب، لا كأمر حذف عام في شريط الأدوات.
- النص المحدد يتيح التعديل، وجميع أنواع العناصر (نص/شكل/صورة) تتيح النسخ المستقل والحذف وإغلاق التحديد.
- أزيل زر الحذف العام من شريط الأدوات لتقليل احتمالات حذف عنصر غير مقصود، وتوحّدت تجربة الإجراءات السياقية مع مساحة الدفتر.
- تبقى عناصر التعليقات منفصلة عن ملف PDF الأصلي ومحفوظة في IndexedDB المحلي.

- يستفيد إدخال القلم الآن من عينات Pointer Events المجمّعة (coalesced events) عندما يوفرها المتصفح، ما يحافظ على تفاصيل حركة القلم السريعة بدلاً من الاكتفاء بعينة واحدة لكل حدث.
- يدعم قارئ PDF أيضاً اختصارات التراجع والإعادة عبر Ctrl/Cmd+Z وCtrl/Cmd+Shift+Z أو Ctrl/Cmd+Y، مع تجاهلها عند الكتابة داخل الحقول.


## تحديد العناصر كمجموعة
- مساحة الدفتر وقارئ PDF يدعمان الآن تحديد عدة تعليقات وعناصر باستخدام `Shift` مع النقر.
- يمكن سحب أي عنصر ضمن التحديد لتحريك المجموعة كلها مع الحفاظ على المسافات النسبية بين العناصر.
- شريط الإجراءات يعرض عدد العناصر المحددة، ويدعم نسخ المجموعة إلى نسخ مستقلة أو حذفها دفعة واحدة.
- يبقى تحرير النص متاحاً عند تحديد عنصر نصي واحد فقط، وتظل مقابض تعديل الأشكال وتدويرها وتغيير حجمها مرتبطة بالعنصر النشط.
- التحديد مؤقت في الواجهة ولا يغيّر نموذج التخزين؛ تحركات المجموعة تحفظ عبر آليات الحفظ المحلية الحالية.

- وضع التحديد المتعدد له مفتاح تشغيل ظاهر في شريط إجراءات العنصر، ليعمل بالنقر واللمس على الأجهزة اللوحية والهواتف دون الحاجة إلى لوحة مفاتيح؛ ويظل `Shift` اختصاراً إضافياً على أجهزة الكمبيوتر.


## سجل التعديلات الموحد (Undo / Redo)
- أضيفت أداة مشتركة `apps/web/src/lib/use-edit-history.ts` لإدارة سجل التعديلات حسب الصفحة أو المفتاح النشط، بحد أقصى افتراضي 100 خطوة.
- تجمع الأداة تغييرات المؤشر المتتابعة ضمن عملية واحدة بعد توقف قصير؛ لذلك لا تتحول حركة القلم أو سحب العنصر إلى مئات خطوات التراجع.
- سجل مساحة الدفتر يشمل الآن خطوط القلم والتظليل والممحاة والعناصر النصية والأشكال والصور، بما في ذلك الإضافة والحذف والنسخ والتحريك وتغيير الحجم وتعديل خصائص الأشكال.
- سجل قارئ PDF يشمل حبر الصفحة وعناصرها النصية والهندسية والصور والتعديلات عليها، ويحفظ الاستعادة عبر مخزن IndexedDB المحلي الموجود.
- اختصارات Ctrl/Cmd+Z للتراجع وCtrl/Cmd+Shift+Z أو Ctrl/Cmd+Y للإعادة تعمل مع السجل الموحد، وأزرار الشريط تتعطل عندما لا توجد خطوة متاحة.
- السجل مؤقت في ذاكرة جلسة الصفحة ويُصفّر عند تغيير الصفحة/المستند أو إعادة تحميل التطبيق؛ أما محتوى الصفحة المستعاد فيُحفظ تلقائياً في التخزين المحلي المعتاد.
- لا يشمل السجل حالياً تغييرات إعدادات الأدوات العامة أو عمليات إدارة الدفاتر والملفات؛ كما أن المزامنة بين الأجهزة غير متاحة في المرحلة المحلية الحالية.


## بحث المقارنة المرجعي لتجربة المكتبة والدفاتر والصفحات
تمت مراجعة المصادر الرسمية المتاحة في Goodnotes وNotability وMicrosoft OneNote وMyScript Notes (Nebo سابقاً) وFlexcil قبل تصميم نظام الصفحات. المراجعة ركزت على نماذج تنظيم المحتوى والتنقل، لا على نسخ واجهات أو أصول بصرية.
- OneNote: هيكل الدفاتر والأقسام والصفحات والصفحات الفرعية، مع البحث والوسوم والصفحات الحرة.
- Goodnotes: مكتبة الدفاتر والمجلدات، البحث في الكتابة اليدوية، أدوات تنظيم الصفحات والوثائق.
- Notability: المكتبة والمجلدات المتداخلة، إدارة المحتوى والتنقل إلى الصفحات المعلّمة أو المشروحة.
- MyScript Notes: فصل أنواع المحتوى إلى دفاتر ووثائق ولوحات وملفات PDF، معاينات الصفحات، المجلدات والمجموعات، الفرز والبحث الشامل، ونقل/نسخ الملاحظات.
- Flexcil: جعل PDF والملاحظات والمراجع مرتبطة ضمن مساحة دراسة واحدة، مع روابط مرجعية وعرض صفحات متعددة.
- اتجاه راندَر: إضافة طبقة تنظيم تعليمية أعلى من الملفات التقليدية، بحيث يمكن ربط الدفتر بالمادة والمنهج والكتاب والوحدة والدرس، مع الحفاظ على أدوات الدراسة الحرة.
- لا ندّعي أن راندَر تتفوق حالياً على جميع هذه التطبيقات؛ المقارنة توجه خارطة الطريق وتساعد في اختيار تحسينات قابلة للاختبار.

## إدارة صفحات الدفاتر المحلية
- أضيفت `apps/web/src/lib/notebook-pages.ts` لعمليات آمنة على بيانات الصفحات، مع إبقاء الرسومات والتعليقات مرتبطة بصفحتها.
- أصبح لكل دفتر `pageCount` و`pageTitles` اختياريان ومتوافقان مع البيانات القديمة؛ الدفاتر القديمة تحتفظ افتراضياً بالثلاث صفحات التجريبية، والدفاتر الجديدة تبدأ بصفحة واحدة.
- إزالة القيد التجريبي الثابت من تنقل صفحات الدفتر، مع حد حماية محلي قدره 500 صفحة للدفتر الواحد.
- إضافة صفحة جديدة، ونسخ الصفحة الحالية بما فيها الرسومات والتعليقات، وإعادة تسمية الصفحة، وحذف الصفحة مع ضغط أرقام الصفحات، ونقل الصفحة للأمام أو الخلف مع محتوياتها.
- إضافة شريط تنقل مصغر يعرض صفحات الدفتر، عنوان كل صفحة، وعدد عناصرها، مع الانتقال المباشر لأي صفحة.
- تحديث سجل التقدم عند حذف الصفحات أو إعادة ترتيبها.
- هذه المرحلة محلية على الجهاز؛ لم تتم إضافة مزامنة سحابية أو حسابات أو قاعدة بيانات.

- البحث في مكتبة الدفاتر يطابق الآن عناوين الصفحات أيضاً، ويعرض الصفحة التي تطابق البحث مع الانتقال المباشر إليها عند فتح الدفتر.

- أضيفت مجلدات محلية للمكتبة: إنشاء مجلد، إعادة تسميته، حذفه مع إبقاء دفاتره دون تصنيف، عرض عدد الدفاتر، تصفية المكتبة حسب المجلد أو جميع الدفاتر أو غير المصنف، ونقل الدفتر من محدد المجلد في رأس الدفتر.
- أضيفت بيانات المجلدات إلى snapshot المحلي مع ترحيل تلقائي للنسخ السابقة التي لا تحتوي على حقل folders.
- المجلدات حالياً مستوى واحد؛ لا توجد مجلدات متداخلة أو مجموعات عليا بعد.


## المجلدات المتداخلة والمفضلة والإشارات المرجعية
تم توسيع تجربة المكتبة بعد مراجعة نماذج Goodnotes وOneNote وNotability وMyScript Notes:
- `LocalFolder.parentId` يدعم المجلدات الهرمية، مع طي/فتح الفروع وإظهار مستوى كل مجلد.
- إنشاء مجلد فرعي داخل المجلد المحدد، مع الحفاظ على الدفاتر والمجلدات الفرعية عند حذف مجلد أب.
- نقل الدفتر إلى أي مجلد فرعي من قائمة المجلدات.
- تصفية محتويات المكتبة حسب المجلد، وتشمل دفاتر المجلدات التابعة له.
- إضافة/إزالة الدفتر من المفضلة، وقائمة مفضلة مستقلة.
- إضافة/إزالة إشارة مرجعية للصفحة الحالية؛ تنتقل الإشارات مع إعادة ترتيب الصفحات وتُعاد فهرستها عند حذف صفحة.
- تظهر علامات الإشارات المرجعية في معاينات الصفحات.
- الحقول الجديدة اختيارية ومتوافقة مع snapshots السابقة؛ لم تتغير هوية الطالب المحلية أو آلية التخزين.
- المجلدات لا تزال تنظيماً محلياً في مستوى هرمي مفتوح، ولا يوجد حتى الآن سحب وإفلات للمجلدات أو مزامنة بين الأجهزة.

- أضيف تحديد متعدد لصفحات الدفتر من معاينات الصفحات، مع تمييز الصفحات المختارة وحذفها دفعة واحدة.
- الحذف الجماعي يعيد ترقيم الصفحات ويحافظ على تطابق الرسومات والتعليقات وعناوين الصفحات والإشارات المرجعية والتقدم، مع حماية تمنع حذف كل صفحات الدفتر.
- تحديد الصفحات ينتهي عند تبديل الدفتر؛ ولا يشمل هذا الإجراء صفحات PDF الأصلية.

- أضيف مرشح سريع في شريط الصفحات لعرض الصفحات المحفوظة في الإشارات المرجعية فقط، مع الرجوع إلى جميع الصفحات بنقرة واحدة.


## ربط الدفاتر بالمنهج ومصدر الدرس
- أضيف نموذج اختياري NotebookCurriculumLink إلى بيانات الدفتر المحلية، ويحتفظ بمسار المنهج/الدولة والمرحلة والصف والمادة والكتاب والطبعة والوحدة والدرس وصفحات المصدر.
- أضيف محرر سياقي داخل مساحة الدراسة لربط الدفتر بالدرس أو تعديل بيانات الارتباط، مع ملخص ظاهر لمسار الدراسة ومراجع صفحات الكتاب.
- الحقول نصية مفتوحة عمداً؛ لا تُقيّد المنصة بالكتالوج التجريبي الحالي ولا تفترض أن جميع المناهج قد أُدخلت. يمكن ربط أي مادة أو منهج حاضر أو مستقبلي.
- إزالة الارتباط لا تحذف الدفتر أو ملاحظاته. البيانات تحفظ ضمن snapshot الطالب المحلي وتظل متوافقة مع الدفاتر القديمة التي لا تحتوي على هذا الحقل.
- هذا يضيف طبقة وصف وربط منهجي للدفتر، لكنه لا ينشئ بعد روابط عميقة تلقائية إلى صفحات PDF ولا يستورد محتوى الدرس أو يثبت صحة بيانات الطبعة؛ يجب إدخال بيانات المصدر ومراجعتها.
- استُلهمت أنماط الروابط الداخلية في Goodnotes وOneNote، والربط المرجعي بين PDF والملاحظات في Flexcil، ثم وُسّعت لتشمل سياق المنهج الدراسي ومراجع صفحات الكتاب.


## الإحالة المباشرة من الدرس إلى صفحات PDF
- توسع NotebookCurriculumLink ليحتفظ بمعرّف ملف PDF المرتبط ورقم صفحة البداية والنهاية داخل الملف، منفصلة عن أرقام الصفحات المطبوعة في الكتاب.
- محرر ارتباط المنهج يعرض ملف PDF المرتبط وعدد صفحاته، ويتيح تعيين نطاق الصفحات الفعلي مع التحقق من الأعداد الصحيحة والحدود المتاحة.
- يظهر ملخص الدفتر أرقام الصفحات المطبوعة وأرقام صفحات PDF كلٌ على حدة، ويتيح زر «فتح مصدر الدرس» فتح نطاق البداية مباشرة.
- في العرض المقسوم أصبح ترقيم صفحات PDF مستقلاً عن صفحة دفتر الملاحظات؛ أضيفت أزرار تنقل خاصة بصفحات الكتاب، حتى لا يؤدي الانتقال في أحد الجانبين إلى تغيير موضع الجانب الآخر.
- إذا تغيّر ملف PDF المرتبط عن الملف الذي سُجل عليه المرجع، لا يفتح النظام موضعاً قد يكون خاطئاً؛ يعرض تنبيهاً لتحديث الارتباط.
- استُلهمت روابط المستندات والصفحات الداخلية في Goodnotes، وعرض PDF والملاحظات معاً وإدارة الصفحات في Flexcil، ثم أضيف التمييز بين الصفحة المطبوعة ورقم صفحة الملف الفعلي.
- لا تزال بيانات الارتباط محلية على الجهاز، ولا توجد مزامنة سحابية. كما أن أرقام الصفحات المطبوعة لا تُستخرج تلقائياً من PDF؛ يحددها المستخدم، ويجب مراجعة موضع PDF الصحيح.


## مدير مكتبة المناهج والكتب
- أضيفت صفحة إدارة جديدة على المسار /admin/curriculum-library، مع رابط من مكتبة الطالب ومن شاشة إدخال الكتب.
- أضيف نموذج مفتوح متعدد المستويات: دولة/منهج ← صف ← مادة ← كتاب ← وحدة/فصل ← درس. يمكن إضافة العناصر وإعادة تسميتها وحذفها مع حذف العناصر التابعة من الفهرس فقط.
- أضيفت إحصاءات تلقائية لعدد المناهج والصفوف والمواد والكتب والوحدات والدروس، مع تحديد سياق العنصر الحالي.
- يمكن ربط سجل الكتاب بملف PDF موجود في مخزن الكتب المحلي IndexedDB دون نسخ الملف أو حذفه عند تغيير الارتباط.
- لكل كتاب حقول الطبعة واللغة ونوع الكتاب وحالة حقوق الاستخدام (بانتظار التحقق/مصرّح/مقيّد). اختيار «مصرّح» هو تسجيل قرار بشري ولا يمنح ترخيصاً قانونياً تلقائياً.
- لكل درس رقم صفحة PDF البداية والنهاية وحالة مراجعة (بانتظار المراجعة/تمت المراجعة/معتمد من المعلم). النطاق يُتحقق منه كأرقام صحيحة موجبة ومتسلسلة.
- أضيف تصدير واستيراد JSON لمشاركة بنية الفهرس أو الاحتفاظ بنسخة احتياطية، مع تحقق من schemaVersion وتفرّد المعرّفات وصحة العلاقات ونطاقات الصفحات قبل الاستيراد.
- تخزين الفهرس محلياً بإصدار rander.curriculum-registry.v1؛ لا توجد قاعدة بيانات أو مشاركة تلقائية بين الأجهزة، وملفات PDF الثنائية لا تدخل في JSON.
- استُلهم التنظيم الهرمي وإدارة الأقسام والمصادر وتتبع التقدم من بنية Moodle الرسمية للدورات والأقسام والموارد، مع تحويلها إلى شجرة مناهج وكتب ودروس ومراجع صفحات ملائمة لمسار المدرسة. راجع وثائق Moodle حول إدارة الدورات والأقسام المخصصة.
- هذه الصفحة لا تنشر الكتب للطلاب ولا تستورد المحتوى النصي آلياً ولا تعتمد الدرس تلقائياً. لا تزال عملية استخراج الكتاب ومراجعة OCR والمحتوى وإثبات الحقوق خطوات مستقلة.

- رُبط محرر ارتباط دفتر الطالب بمدير مكتبة المناهج؛ يستطيع الطالب/المعلم اختيار المنهج والصف والمادة والكتاب والوحدة والدرس من الفهرس، فتُملأ بيانات الدفتر ونطاق صفحات PDF المسجل في الدرس تلقائياً.
- يتحقق المحرر من اختلاف معرّف ملف المصدر عن PDF المرتبط بالدفتر ويعرض تنبيهاً بدلاً من حفظ مرجع مضلل. يجب ربط ملف الكتاب نفسه بالدفتر قبل فتح مصدر الدرس.

## Smart drawing interaction refinement

- The study workspace now reports the recognized shape in Arabic after a high-confidence conversion (confidence threshold 0.82), so the learner receives immediate confirmation that a rough stroke became editable geometry.
- Pointer cancellation now discards the unfinished stroke instead of committing a partial drawing. Normal pointer release retains the existing local, offline recognition flow.
- Recognition remains conservative: strokes below the threshold or without a recognized candidate stay as freehand ink. This is a deterministic geometric baseline, not semantic diagram understanding; real-device gesture evaluation and automated recognition tests are still required.

## Learner data integrity and universal lesson validation

- Device-local workspace loading now validates notebook identifiers and metadata, bounds drawing stroke sizes and coordinates, validates annotation variants, and sanitizes progress records.
- Recovery is granular for drawings and annotations: malformed entries are skipped while valid pages and the rest of the learner workspace remain available.
- Added a subject-neutral runtime validator for all universal lesson block types, including citation metadata, structured tables, experiments, media, exercises, and custom blocks.
- Added non-blocking editorial quality checks for missing objectives, empty lessons, uncited content, and teacher review requirements.
- These checks are data-integrity and editorial safeguards; they do not imply cloud backup, authenticated accounts, or automated fact verification.


## Lesson source validation and multilingual alignment hardening

- Hardened the lesson factory's extraction JSON boundary: validates source metadata types, supported book roles, optional schema/review metadata, page-count bounds, maximum page batch size, duplicate page numbers, per-page text size, extraction-method values, character counts, and OCR confidence range.
- Validation preserves the original extracted page text; it rejects malformed metadata rather than silently rewriting source content. Existing optional metadata remains optional for compatibility with earlier exports.
- Fixed multilingual token normalization and newline parsing in exercise segmentation. Unicode letter/number matching now works for Arabic and English, and explicit question markers are split on actual line boundaries rather than escaped backslash sequences.
- Fixed TypeScript narrowing in the universal lesson validator so table column counts and nested curriculum/review fields are checked safely.
- GitHub Actions previously failed in TypeScript on the validator's unknown nested fields. A corrective run was triggered; latest status must be checked before treating the branch as green.
- These changes strengthen validation and lexical alignment only. They do not provide semantic AI matching, automatic correctness verification, cloud persistence, or textbook rights clearance.


## Teacher-facing lesson draft integrity and quality review

- Added a structural integrity validator for generated lesson drafts before accepting newly generated output and when restoring saved drafts from browser storage.
- The validator checks unique source block IDs, non-empty source text, valid page citations and book roles, exercise parent references, unique exercise item IDs, valid alignment targets, bounded confidence values, and one alignment record per exercise item.
- Saved teacher decisions are restored only when their exercise IDs still exist in the validated draft. Unknown or malformed decisions are discarded.
- Added a teacher-facing quality panel to the lesson factory with source-page counts, exercise counts, suggested alignment counts, and editorial warnings for low-confidence OCR or unspecified extraction methods.
- The review interface now shows the actual source exercise text beside each proposed Student Book match so a teacher can judge the suggestion in context.
- Corrected the explicit numbered-question marker expression so segmentation recognizes actual digits and whitespace in Arabic/English line starts. Segmentation remains intentionally conservative and does not infer question boundaries from paragraph meaning.
- Quality checks are advisory. They do not verify factual correctness, replace review against original textbook page images, publish lessons, or provide server-side persistence.

## Universal lesson approval lifecycle foundation

- Added a provider-neutral lifecycle service for the subject-neutral `UniversalLesson` model: draft → needs-review → approved → published.
- Review submission and publication are explicit transitions; approval requires a named reviewer and a valid timestamp, while publication is blocked until the lesson is approved and has no blocking editorial issues (missing objectives, missing content, or uncited blocks).
- Every transition appends an immutable-style audit event containing actor, timestamp, previous/new status, lesson version, and optional note. The service validates the lifecycle envelope before accepting it.
- Added a controlled revision operation: revised content receives a new version, returns to draft, clears stale approval metadata, and preserves the prior audit trail.
- The lifecycle service is a domain foundation and is not yet connected to a database, authenticated teacher identity, or a student-facing publish endpoint. Callers must supply the actor and timestamp; production authorization and server-side persistence remain required.
- This lifecycle applies to all subject IDs and capability profiles; it does not hard-code a subject or curriculum.

## Lesson factory integration with teacher review workflow

- Connected source-grounded factory drafts to the universal lesson model through `convertGeneratedDraftToUniversalLesson`. Source text is carried into typed lesson blocks without inventing explanations or answers; page-level citations retain source title, role-derived source identity, and page number.
- Added teacher-provided subject identifier, language, and learning objectives before conversion. Objectives are deliberately not fabricated; the approval quality gate blocks approval when none are supplied.
- Connected the lesson factory UI to the lifecycle service: create draft, submit for review, approve, publish, or return to draft. Each transition requires a named actor and appends an audit event.
- The UI displays lifecycle state, version, curriculum metadata, and review history, and exports a package containing the source draft, universal lesson, and lifecycle record.
- Lifecycle records are persisted in browser local storage on the current device only. This is a functional local workflow, not server persistence, authenticated authorization, multi-device sync, or a public student publication endpoint.
- Existing exercise-alignment decisions remain teacher-controlled and are included in the exported package.


## Immutable published lesson version history

- Added `apps/web/src/lib/lesson-versioning.ts` to separate a published lesson release from its next editable draft.
- A version series starts only from a structurally valid, published lifecycle record. Each release stores its own lesson snapshot, content version number, publication timestamp, and publishing actor.
- Starting the next version creates a separate draft with the same stable lesson ID, clears stale reviewer metadata, and leaves every prior published snapshot intact.
- Publishing the draft appends a new snapshot; it never edits or replaces the earlier published release. The series validator checks ordered unique version progression, lesson identity, publication metadata, and draft/lifecycle consistency.
- Tightened lifecycle audit validation: only an explicit `revised` event may increment the workflow version, and it must increment it by exactly one. All other transitions must retain the current version. Optional event notes are type-checked.
- This is a domain-layer versioning capability. It is not yet wired to a database, authenticated permissions, concurrent-write protection, or the student-facing release API. The series must be persisted atomically by a future server-side repository before production use.


## Curriculum registry integrity and recovery hardening

- Strengthened `apps/web/src/lib/curriculum-registry.ts` with actionable registry issue reporting, globally unique stable IDs, positive and unique ordering at each hierarchy level, strict country-code and timestamp checks, capability validation, source-page range validation, and linked-book consistency checks.
- Added a publishing gate helper: a textbook source is eligible for published lessons only when its rights status is explicitly approved. Pending and restricted sources are surfaced as warnings during registry inspection.
- Damaged or invalid local registry JSON is now copied untouched to a separate recovery key before the loader falls back to an empty working registry. Added APIs to retrieve and clear the recovery payload after an administrator exports or reviews it. The original key is not overwritten by the loader.
- Import errors now include the first actionable validation findings rather than a generic schema mismatch.
- This remains browser-local storage, not a central authoritative curriculum service. Recovery storage is subject to browser quota and may not be writable when storage is full; the loader never claims a cloud backup exists.


## Learner workspace recovery safeguard

- The device-local learner workspace loader now preserves the untouched raw snapshot under a separate recovery key when JSON parsing or structural validation fails, before falling back to legacy or starter data.
- Added read and clear functions for the recovery payload so a future recovery UI can let the learner export the original bytes before attempting repair.
- Valid workspace snapshots are not copied into the recovery slot. The original workspace key is not overwritten by the loader.
- This is a best-effort browser-local recovery safeguard. If browser storage is full or unavailable, the recovery copy may not be writable; it is not a substitute for tested external backup or cloud replication.


## Local workspace overwrite protection — December 2026

- Added a separate previous-snapshot safety key for the learner workspace. On a subsequent save, the current committed JSON is copied to the safety key before the new snapshot is written.
- If the safety copy cannot be written (for example, storage quota exhaustion), the save is rejected and the current workspace is not overwritten.
- If the new workspace write fails, the previous workspace and its safety copy remain available.
- Added runtime validation for folders, drawings, annotations, progress, learner scope, and the current page before saving. Invalid payloads are rejected with actionable Arabic errors rather than serialized.
- Exposed the previous snapshot through `getLocalWorkspaceBackup()` and added `restoreLocalWorkspaceBackup()`, which validates the snapshot and preserves the current copy before restoring.
- Restore rejects malformed snapshots, snapshots belonging to another local learner, and broken notebook/folder references.
- This is a one-generation, same-browser safety copy, not cloud backup, cross-device sync, a transactional database, or a guarantee against browser data clearing. Large image annotations can still exhaust browser quota; users need an export workflow and external backup before production.


## Data integrity hardening — December 26, 2026

- Workspace loading now validates a normalized candidate before returning it. Older snapshots receive defaults only for fields absent in their historical schema; malformed fields that are present cause the untouched raw JSON to be preserved in the recovery slot instead of being partially sanitized and silently accepted.
- Workspace validation now checks active notebook references, notebook-to-folder links, folder parent links and cycles, progress references, page bounds, and timestamp validity.
- PDF storage validates file metadata, binary length, page count, and timestamps before writing; reads reject malformed stored records rather than treating them as empty files.
- IndexedDB connections close on version changes and report blocked upgrades. Quota failures return an actionable Arabic message. PDF annotation and stroke writes validate coordinates, sizes, types, IDs, and collection limits before committing.
- IndexedDB read/write transactions remain the atomic unit for each PDF or page-record write. This does not yet provide cross-device sync, multi-version document history, or a user-facing export/recovery center.
- No automated unit-test runner is currently configured in the web package; CI typecheck/lint/build is the current automated gate. Add a dedicated test runner and browser quota/fault-injection tests before production claims.


## Learner recovery controls — December 26, 2026

- Added a recovery panel to the study workspace when damaged raw data or a prior safety snapshot exists.
- Learners can export the untouched recovery payload as JSON, and the UI requires a successful export action plus explicit confirmation before clearing that recovery copy.
- Learners can export the previous safety snapshot or restore it after a confirmation prompt. Restore validates the snapshot and preserves the current workspace in the safety slot first.
- Automatic saving is paused while an unrepaired recovery payload exists. This prevents starter/default state from overwriting the original damaged workspace before the learner exports or reviews it.
- Save failures now surface the actual storage/validation error instead of a generic quota-only message.


- PDF page reads now validate the complete stored ink/annotation record before returning content. Malformed records raise an explicit recovery error instead of appearing as empty pages; shape metadata, measurement fields, IDs, and geometry are validated as well.


- Added a manual export action for the current validated workspace as JSON. It is disabled while damaged source data awaits export so the fallback workspace cannot be mistaken for the original damaged data.

## PDF page-record overwrite protection — December 26, 2026

- Page ink and annotation updates now validate the existing IndexedDB record inside the same read/write transaction before changing either field.
- If the stored record is malformed, the transaction is aborted. Saving new strokes can no longer silently erase unreadable annotations, and saving annotations can no longer silently erase unreadable ink.
- The existing record remains untouched for manual recovery/export or a future explicit repair workflow. This protects against destructive partial updates; it does not automatically repair damaged records or create an external backup.

## Automated regression tests added — December 26, 2026

- Added a Node.js built-in test runner for deterministic regression coverage without adding a new runtime dependency.
- Added learner-workspace tests for valid save/load round trips, rejection of invalid saves without replacing the committed snapshot, preservation of malformed raw workspace data, and validated backup restore while retaining the displaced current snapshot.
- Added curriculum-registry tests for subject-neutral hierarchy validation, globally duplicated IDs, invalid source-page ranges, publication rights gating, and missing companion-book references.
- Added `pnpm test` at the workspace root and integrated the test suite into GitHub Actions before type checking, lint, and production build.
- The TypeScript modules are transpiled in-memory by the test helper using the existing TypeScript dev dependency; no generated files or extra test framework are required.
- These tests cover domain validation and localStorage lifecycle behavior. IndexedDB browser behavior, quota fault injection, crash interruption, Apple Pencil latency, and real iPad performance still require browser/device-level test coverage.

### Test-runner correction

- The first CI execution of the new regression suite correctly failed before running assertions because the test fixtures used an incorrect relative path to the TypeScript source modules.
- Corrected both fixture paths to resolve from `apps/web/tests` into `apps/web/src/lib`. The failing run is retained as evidence; the corrected suite must pass in a subsequent CI run before the test gate is considered green.

- Expanded the regression suite with PDF persistence validator tests: binary size must match metadata, page counts must be valid, stroke coordinates must be finite, and annotation IDs/geometry must pass validation. The validators are exported for deterministic testing; IndexedDB transaction behavior still needs a real browser-backed integration suite.
- The first regression CI attempt exposed a missing `order` value in the system fixture. The fixture now reflects the registry's ordered-hierarchy contract. Subsequent CI must confirm all tests, type checking, lint, and build together.


## IndexedDB integration coverage — December 26, 2026

- Added `fake-indexeddb` as a development-only test dependency and a separate Node test suite that exercises the actual PDF-store API against an IndexedDB-compatible in-memory implementation.
- Added end-to-end storage checks for PDF binary round trips, document listing, notebook linking, deletion, independent ink/annotation transactions, invalid-write non-mutation, damaged-record preservation, and document-key isolation.
- Fixed an abort-path defect in annotation persistence: aborted transactions now always settle the returned promise, close the database connection, and report a useful Arabic error. The ink path now reports the same explicit corruption reason instead of an empty transaction error.
- This materially improves coverage beyond pure validators, but fake-indexeddb is not Safari/WebKit, does not model iPadOS quota eviction, filesystem durability, app suspension, or Apple Pencil event latency. A real-browser and real-device matrix remains required.


## PDF library lifecycle integrity — December 26, 2026

- PDF library listing now validates every stored document before presenting it as healthy; malformed records raise a visible recovery error rather than being silently displayed as normal metadata.
- Updating a PDF-to-notebook link now rejects missing or damaged source records and settles the abort path with a specific error, preserving the original stored bytes.
- Deleting a PDF and all of its page-ink/annotation records now happens in one IndexedDB read/write transaction. This prevents orphaned page data and partial deletion if the transaction aborts.
- Added integration tests for atomic document-plus-page deletion, prefix-safe document isolation, damaged-document link protection, and corruption detection during library listing.


## Corruption-safe PDF replacement and read transaction completion — December 26, 2026

- Saving/importing a PDF with an existing ID now reads the current record in the same read/write transaction. A healthy record may be replaced, but a damaged record causes an explicit abort so the only recoverable original is not silently overwritten.
- Read paths for PDF documents, page ink, and annotations now handle transaction error and abort events explicitly, close database connections, and reject instead of relying on request events alone.
- The standalone page-ink deletion helper now also handles transaction aborts and reports a useful error.
- Added tests for refusing replacement of a damaged document, allowing replacement of a healthy document, and confirming reads remain usable after an aborted transaction.


## Runtime validation of malformed IndexedDB values — December 26, 2026

- Hardened the PDF document validator to accept unknown runtime input and return `false` for null, undefined, primitives, or malformed objects instead of throwing while processing damaged IndexedDB rows.
- Added regression tests for malformed values in both the library listing and single-document read paths. The goal is a surfaced recovery error, not an uncaught callback exception that leaves a UI operation unresolved.
- This remains corruption detection rather than automatic repair: malformed source records are preserved for recovery and are not rewritten as empty documents.


## Curriculum registry resource and metadata hardening — December 26, 2026

- Added a bounded traversal policy for curriculum hierarchy collections: each collection is limited to 5,000 entries and the complete hierarchy to 50,000 visited items; oversized arrays/registries produce explicit `collection-too-large` or `registry-too-large` validation issues rather than being fully traversed.
- Added field-size and normalization limits for stable IDs, titles, system/book metadata, subject domains, capabilities, and linked-book references. This reduces malformed-import risk and prevents oversized strings from being accepted as valid catalogue metadata.
- Subject capability lists are limited to 100 unique, non-empty values; source page references are limited to a documented safe upper bound of 1,000,000; ordering values must be safe positive integers.
- Added regression tests for oversized collections, excessive metadata, unsafe page references, and imprecise numeric order values.
- These are input-integrity and resource-bound safeguards, not a claim that localStorage is secure, that the registry is centrally administered, or that official curriculum content has been ingested.


## Curriculum import and persistence resource safeguards — December 26, 2026

- Capped serialized curriculum-registry payloads at 2,000,000 JavaScript characters before JSON parsing, import acceptance, or local persistence. Oversized imports fail with an actionable Arabic message; oversized locally stored data is copied to the recovery key when possible and the original key is left untouched.
- Added a pre-parse guard to local registry loading so an unexpectedly large payload is not parsed and traversed on the main thread.
- Refused oversized local saves before calling localStorage.setItem; browser quota errors remain visible to the caller rather than being represented as a successful save.
- Fixed companion-book validation bookkeeping so it only retains the bounded subset of books that can actually be traversed under the remaining registry item budget. This avoids a multiplicative allocation pattern when many subjects each contain a large book list.
- Added regression tests for oversized imports, preservation of oversized local data, and rejection of oversized saves without mutating storage.
- The local recovery key is best-effort browser storage, not a durable backup: it can still be unavailable when quota is exhausted, browser data is cleared, or the device is lost. A versioned export/restore system and server-side durable backup remain separate work.


## Curriculum editor save-path consistency and legacy migration — December 26, 2026

- Found and fixed a contract mismatch: the validator required a positive order at every hierarchy level, while the admin editor did not create order values for systems, grades, subjects, or books. New records now receive deterministic one-based order values, and their TypeScript types require the field.
- Added a safe v1 compatibility migration for imported and locally loaded registries: only absent order fields are backfilled from existing array positions. Explicit invalid values are never silently repaired.
- Bounded migration traversal with the same per-collection and total-item limits as validation, so compatibility handling cannot become an unbounded pre-validation walk.
- Added regression coverage for successful legacy migration and rejection of explicitly invalid order metadata.


## Managed-to-learner curriculum publication flow — December 26, 2026

- Connected the learner curriculum page to the locally managed curriculum registry instead of always reading only the static demo seed.
- Added a learner-catalogue projection that exposes only rights-approved books and lessons marked approved with explicit source page ranges. Pending/restricted sources and unreviewed or untraceable lessons remain in administration and are not shown as published learning content.
- Added selection of the education system/curriculum when multiple managed systems exist, with dependent grade/subject/book/unit/lesson selections reset when the parent changes.
- Added an explicit empty publication state that directs administrators to review and approve content rather than presenting unapproved material as a finished lesson.
- Added regression coverage for rights gates, lesson review gates, and source-page traceability.
- This remains a same-browser local registry integration. It does not yet provide authenticated multi-user publishing, server-side authorization, or cross-device distribution.


## Learner publication wiring and administrator recovery controls — December 26, 2026

- Replaced the learner catalogue's permanent demo-only source with the managed local registry when one exists. Multiple education systems can now be selected, and downstream selections reset with their parent.
- Learner-facing data is projected through strict publication gates: only rights-approved books and lessons marked approved with a source-page range are displayed. If a managed registry exists but contains no publishable lesson, the learner sees an explicit empty state linking back to curriculum administration rather than a misleading demo lesson.
- Added administrator controls to download a preserved recovery payload and separately delete that copy only after an explicit confirmation. The recovery copy is no longer silently hidden behind a library helper.
- Added an 8 MB file-size guard before reading imported curriculum files into memory, in addition to the serialized-character guard in the parser.
- Local browser storage remains a single-device editing store. These changes do not implement server authorization, shared publication, or cloud synchronization.

- Follow-up hardening: new items now receive `max(existing order) + 1`, not `array.length + 1`, so deleting an item cannot cause a duplicate order value and block the next save.


## Versioned editable page recovery — December 26, 2026

- Upgraded the local PDF IndexedDB database from schema version 2 to 3 and added a dedicated page-snapshot object store indexed by page ID.
- Every distinct successful page-ink or page-annotation update now checkpoints the previous validated editable page record in the same IndexedDB read-write transaction as the new page write. If the checkpoint cannot be read or written, the page update aborts rather than silently overwriting the previous state.
- Retains the newest 12 snapshots per page. Snapshot history has deterministic timestamp ordering, validates every stored revision, and refuses to continue if the history itself contains a damaged record.
- Added APIs to list validated revisions and restore a selected revision. Restore first checkpoints the current page so the displaced state remains recoverable.
- Deleting a source PDF also deletes its page ink and page snapshots in the same transaction, preventing orphaned revision data.
- Added automated tests for editable revision round-tripping, restoration, bounded retention, and damaged-current-record protection.

### Scope and remaining limits

- These revisions are local to the current browser profile/device. They are not cloud backups, do not sync across devices, and can still be lost if browser site data is cleared or the device is lost.
- The 12-version cap is per page; large image annotations can still consume substantial browser quota. A quota failure intentionally aborts the page write and leaves the prior committed version intact.
- A learner-facing revision-history panel is now available in the PDF reader; an exportable full-notebook editable archive remains to be built.
- fake-indexeddb tests validate IndexedDB transaction logic in Node, not Safari/WebKit lifecycle behavior, real iPadOS quota pressure, crashes, battery impact, or Apple Pencil latency. Those require physical-device testing.


### Learner-facing revision history panel

- The PDF reader now loads the current page's validated revision list alongside its editable ink and annotations.
- Added a page-toolbar control that opens a compact revision panel showing local timestamp, stroke count, and annotation count for each version.
- Learners can restore a selected editable version. The displaced current page is retained as another revision, and the panel refreshes after restoration.
- The panel resets on page/document navigation and is disabled when no PDF is open.
- Revision history remains per-page and device-local; no cross-device restore or account-level history is implied.


### Portable editable PDF backup and atomic restore

- Added a versioned `rander-editable-pdf-backup` JSON archive for one selected local PDF.
- The archive contains the original PDF bytes, validated current page ink and annotations, and the page's retained editable revision history. It is distinct from flattened PDF export.
- Export refuses to produce a partial archive if the source document, a page record, or a revision is invalid.
- Import validates format/version, SHA-256 archive integrity, metadata types, base64 structure, PDF signature, page/snapshot schemas, document ownership prefixes, duplicate record IDs, and configured size/count limits before writing.
- The reader also parses the embedded PDF with PDF.js and checks its actual page count before import is allowed to commit. The import then writes the document, page records, and snapshots in one IndexedDB read-write transaction. Existing document IDs are never overwritten; any collision aborts the import.
- Added learner-facing export and restore controls in the PDF library, with local-storage disclosure and size limits.
- The archive includes a SHA-256 checksum over its canonical JSON payload; altered or truncated content is rejected before database writes. This is corruption/tampering detection, not encryption or a signature proving who created the file.
- This is a portable per-document archive, not cloud backup, background backup, account sync, or conflict resolution. Large archives are memory-intensive because the current JSON/base64 representation temporarily holds encoded and decoded data in memory.

## PDF archive memory and page-integrity hardening — December 26, 2026

- Changed single-document backup export from `getAll()` over the complete page-ink and snapshot stores to cursor-based traversal. The exporter now retains only records belonging to the selected document instead of materializing every other book's potentially large image/ink payload in memory.
- Export now verifies that each included page and snapshot has a canonical `<documentId>:<1-based-page-number>` identifier within the source PDF's declared page count. Corrupt/out-of-range page records stop export rather than being silently packaged.
- Import applies the same page-number ownership check after checksum validation and before opening the write transaction. A correctly checksummed but structurally inconsistent archive is rejected.
- Added regression tests for export and import rejection of out-of-range page identifiers.
- This reduces unnecessary peak memory from unrelated library records; it does not yet make the archive streaming. The selected document's PDF bytes, its own annotations/revisions, JSON payload, and final Blob still require memory. The 160 MB archive ceiling and 100 MB source-PDF ceiling remain.
- No cloud backup or sync is implied. Real Safari/iPadOS memory, quota, and suspension behavior still requires physical-device validation.

## Product scope correction — December 26, 2026

- The binding product direction is now recorded in `docs/PRODUCT_DIRECTION_DECISIONS.md`.
- Earlier planning sections describing a student PDF annotation workspace as a core experience are superseded. The core student journey is curriculum selection → structured, source-grounded lesson → guided/independent practice → feedback and mastery-based revision.
- Existing PDF reader, annotation, archive, and local notebook code remains prototype code in the branch; its presence does not make it the core product direction or production-ready functionality. Do not expand this work as the default next step.
- PDF tooling may continue only where it supports textbook ingestion, OCR, source verification, or an explicitly requested secondary workflow. Student notes and practice attempts remain separate from official textbook source content.
- The next product-critical vertical slice is one approved multi-block lesson, with page-level provenance, teacher review, linked Activity Book exercises, student practice, and persisted mastery evidence.


## Source provenance and OCR approval hardening — December 26, 2026

- Lesson citations now retain source book role, edition, page number, extraction method, and normalized OCR confidence.
- Tesseract confidence is normalized from its 0–100 percentage scale into the lesson contract's 0–1 scale at the ingestion boundary; the reviewer UI converts it back to a percentage for display.
- Missing OCR confidence is treated as unknown. OCR confidence below 0.85 or missing confidence blocks teacher approval until the extracted content is corrected and re-imported as manually verified.
- Approval blockers are centralized in `getLessonApprovalBlockers` so the editor and lifecycle share the same readiness policy.
- Added regression coverage for source metadata preservation, invalid confidence values, missing/low confidence, manual verification, and confidence normalization.
- Added a December 2026 evidence update to the competitive research register, including documented concerns about wrong AI answers, source mismatch, adaptive-feature discoverability, and tutor hallucinations/latency.
- CI runs triggered by the latest commits were still queued at the time of this update. Do not treat the changes as fully validated or deployed until the final branch run completes successfully.


## AI tutor quality and publication gate hardening — December 26, 2026

- Added `docs/AI_TUTOR_QUALITY_STANDARD.md` with evidence-based tutor interaction, subject-specific verification, source integrity, accessibility, teacher workflow, and release acceptance criteria.
- Updated competitive research with December 2026 evidence on AI answer accuracy versus student-reasoning evaluation, teacher-supported engagement, app-review complaints, and teacher workflow regressions.
- Fixed a CI type-check regression: lesson publishing had retained a reference to the old quality inspector after approval checks were centralized.
- Approval and publication now call the same `getLessonApprovalBlockers` policy. Incomplete choice exercises are also included in the blocker list.
- Added lifecycle regression tests for low-confidence OCR rejection, missing-confidence rejection, successful reviewed publication, and rechecking quality at publish time.
- Latest test run must be checked before claiming validation. Earlier run `51942682648` passed all 57 automated tests but failed TypeScript because of the stale inspector reference; that compile error has been corrected in subsequent commits.


## Evidence-first assessment feedback and exercise integrity — December 26, 2026

- Added `apps/web/src/lib/assessment-feedback.ts`, a subject-neutral contract for evidence-backed assessment feedback. It requires criterion-level expected and observed evidence, validates normalized confidence values, detects verdict/evidence conflicts, flags unassessed criteria, and routes low-confidence or incomplete results to human review.
- Added `apps/web/tests/assessment-feedback.test.mjs` covering safe finalization, invalid confidence, contradictory verdicts, low-confidence escalation, missing evidence, duplicate criteria, and unassessed criteria.
- Strengthened lesson quality checks: multiple-choice exercises now require at least two distinct, non-empty options and an answer key that exactly matches one of those options. This is a publication gate, not a general answer grader.
- Research basis: Cambridge's December 2026 small controlled comparison reported different accuracy for answer generation and student-reasoning evaluation; OECD 2026 identifies hallucination and language fairness risks in dialogue-based tutors.
- The assessment contract validates structure and internal consistency only. It does not establish factual grading accuracy or replace subject-specific verification and teacher oversight.
- Latest CI runs for these changes are queued/in progress; do not claim the new tests, typecheck, lint, or build have passed until the run for the latest commit completes.


## Correct-answer trap and sustained tutoring safety — December 26, 2026

- Extended the assessment feedback contract with explicit assessment modes: `answer-only`, `worked-solution`, and `explanation`.
- Worked-solution assessments now require separate evidence criteria for final-answer correctness and reasoning-step validity. A correct final answer with flawed reasoning triggers `correct-answer-flawed-reasoning` and cannot be automatically finalized.
- Added regression tests for correct-answer/flawed-reasoning, missing reasoning criteria, missing final-answer criteria, and a valid fully supported worked solution.
- Research basis: UCL/Eedi's 2026 correct-answer-trap study; EMNLP 2026 SafeTutors benchmark; BEA 2026 evidence that valid-but-suboptimal reasoning and incorrect reasoning are often misclassified.
- These rules validate the completeness and consistency of assessment feedback. They do not independently prove factual correctness; subject validators and teacher-labelled evaluation are still required.
- CI for the newest code commits must be checked before declaring the current branch green.


## Learner error diagnosis foundation — December 26, 2026

- Added `apps/web/src/lib/learner-error-diagnosis.ts`: a subject-neutral contract for observable evidence, skill-linked diagnosis, confidence, alternative hypotheses, human-review gates, and targeted intervention.
- Added categories spanning conceptual, procedural, calculation, reading, representation, units, recall, language, strategy, omission, and other errors.
- Added safe intervention routing and progressive hint withdrawal; only independently correct attempts reduce the hint level, and maximum hinting requires an independent retry.
- Added `apps/web/tests/learner-error-diagnosis.test.mjs` for valid evidence-backed diagnosis, missing evidence, low confidence, competing explanations, unsupported alternatives, over-scaffolding, and intervention routing.
- Research notes added from the 2026 LLM feedback benchmark, scaffolded correction experiment, OECD Digital Education Outlook, and negative homework-app review sample.
- Scope limitation: this module is not yet connected to live answer capture, OCR/handwriting interpretation, subject-specific verifiers, or longitudinal mastery storage. Those integrations are required before describing it as an active adaptive tutoring feature.

## Learning attempts and mastery foundation — 26 Dec 2026

Implemented on feat/mvp-foundation:
- Subject-neutral learning-attempt/1.0 contract covering learner, curriculum/edition, lesson, exercise, subject, skill, response type, assistance, criterion evidence, assessment confidence/review state, session and timestamp.
- Strict structural and verdict/evidence consistency validation. A correct verdict requires every criterion to be met; incorrect requires an explicit unmet criterion; low-confidence or unassessed work requires review.
- Independent-versus-assisted attempt distinction. Hints, worked examples and answer reveals never count toward independent mastery.
- Explainable skill-progress derivation with a configurable, explicitly provisional threshold: three independent correct attempts, across two study days, with the latest three independent attempts correct.
- Deterministic spaced-review heuristic (1/3/7/14/30 days for independent success; earlier review after incorrect, assisted or escalated work).
- Device-local append-only attempt storage with attemptId idempotency, backup snapshots and malformed-data recovery protection.
- Tests covering evidence validation, mastery, assistance, cross-subject identifiers, review dates, duplicate submissions and damaged-storage recovery.

Not yet integrated: student answer submission UI, subject-specific verifiers, live lesson/skill binding, teacher dashboard, authenticated cloud sync, and calibrated mastery thresholds. The local adapter is not a cross-device or server backup. See docs/LEARNING_ATTEMPTS_AND_MASTERY.md.

## Safe exercise runtime — 26 Dec 2026

Implemented on feat/mvp-foundation:
- Added optional exercise skill IDs, teacher-authored accepted text answers and explicit numeric tolerance to the universal lesson block schema, preserving backwards compatibility.
- Added a deterministic exercise runtime for exact normalized multiple-choice grading, unambiguous numeric grading (including Arabic-Indic/Persian digits), and exact matching against teacher-authored accepted answers.
- Ambiguous numeric formats, free text without accepted answers, oral answers, drawings and custom responses fail closed into review instead of being guessed by a generic model.
- Converts exercise results into source-linked LearningAttempt records; unassigned skills are visibly recorded as unmapped rather than fabricated.
- Added tests for choice ambiguity, Arabic/Persian digits, numeric tolerance, safe text matching, unsupported response modes, source traceability and attempt conversion.

Not yet integrated into a learner-facing lesson execution page. The current curriculum selector still contains demo content unless a managed published registry is loaded. No production AI grader, teacher review UI, authenticated persistence or cross-device sync is claimed. See docs/EXERCISE_RUNTIME_AND_SAFE_GRADING.md.

### Learner exercise interaction — follow-up

- Added reusable client component `apps/web/src/components/LearningExercise.tsx` for choice, numeric and short-text responses.
- The component submits through `submitLearningExercise`, shows a clear result/next step, and reports that the record is device-local.
- Drawing, oral and custom formats are not represented by a misleading text field; the component explicitly states that a dedicated input tool is required.
- The component is not mounted on the curriculum route yet because the current catalogue does not deliver published UniversalLesson records. The runtime and component are ready to be embedded by that future lesson route.

### Learner progress and mastery overview — 26 Dec 2026

- Added pure projection layer `learning-progress.ts` over validated learning attempts.
- The learner dashboard now shows mastered skills, skills in progress, review due, total attempts and independent attempts, plus per-skill evidence.
- Mastery requires repeated independent correct work across distinct days and a clean recent window; hints, worked examples, answer reveals and review-required answers cannot count as independent mastery.
- Review queue prioritizes review-required or overdue skills. Unmapped skill placeholders remain visible in total attempts but are not misrepresented as named mastery skills.
- Dashboard labels storage as device-local and preserves the existing recovery-required state without overwriting damaged attempt history.
- Added deterministic tests for mastery thresholds, assisted answers, unsupported responses, unmapped skills, due reviews and invalid records.

Limits: current skill labels are derived from IDs until a localized skill registry exists; records remain local to one browser/device; no authenticated learner identity, cloud sync, teacher/parent access or delayed transfer test is implemented. Current mastery thresholds and review intervals are provisional product policy, not validated psychometric standards.

### Notability-inspired typography — 26 Dec 2026

- Added shared typography tokens in apps/web/src/app/globals.css and unified UI/control font inheritance.
- On Apple devices, native system text faces are preferred; IBM Plex Sans Arabic remains the cross-platform Arabic fallback.
- Notebook typed content, text annotations and PDF text annotations use a consistent 16px (12pt CSS reference) regular-weight note size with a 1.85 line-height. Compact controls and metadata retain their smaller hierarchy.
- Removed the lesson factory's isolated Arial override so it follows the shared application font stack.
- The system is Notability-inspired, not a claim to reproduce Notability's proprietary font binaries or exact native point rendering. Browser CSS pixels and native app points can vary by device, OS and display scale.
- Research-informed guardrails: Notability's official help supports text font/size styles and up to three quick favorite styles; community feedback reports frustration with forced title font changes, inconsistent defaults, line spacing and text-to-ink size. Rander therefore uses a stable default scale and shared inheritance rather than changing type styles unpredictably. References: https://support.gingerlabs.com/en-us/articles/16300260-text-and-text-boxes ; https://www.reddit.com/r/notabilityapp/comments/1rmiqxm/ ; https://www.reddit.com/r/notabilityapp/comments/1rr3fnr/ ; https://www.reddit.com/r/notabilityapp/comments/1qzjzq5/

### Notebook typography and text consistency — 26 Dec 2026

- Added named typography presets (title, heading, body, caption) and bounded custom font-size/line-height helpers.
- Text annotations now store optional style preset, line height and font weight; legacy annotations remain valid and receive stable body defaults.
- Selected text annotations expose direct preset, size and line-spacing controls. Size/spacing edits switch to custom style rather than unexpectedly changing unrelated formatting.
- Workspace validation bounds optional typography metadata; existing recovery and backup logic remains unchanged.
- Added unit tests for presets, clamping, line-height normalization and workspace persistence/backward compatibility.
- Research and limitations are documented in `docs/NOTEBOOK_TYPOGRAPHY_STANDARD.md`.

Limits: font metrics vary by OS/browser; no proprietary Notability font assets are copied; text annotations remain plain text rather than rich-text spans; local workspace remains device-only; cross-device synchronization and ink/text coordinate parity are not implemented.

### Ink rendering and pen quality — 26 Dec 2026

- Added display-only corner-aware stroke smoothing; raw samples remain unchanged for recognition, history and persistence.
- Added adjustable smoothing (0–100%, default 25%) and fine pen-width control (1.0–8.0 in 0.2 increments); both preferences persist locally and old settings remain compatible.
- Added finite/duplicate sample filtering and a 12,000-point cap for long gestures.
- Added unit coverage for endpoint preservation, corner preservation, raw mode, invalid samples, bounded samples and preference normalization.
- Competitive findings and limitations: docs/INK_RENDERING_AND_PEN_QUALITY.md.

Limits: browser digitizer latency, Apple Pencil pressure/tilt and palm rejection are outside this geometric renderer; the current canvas still redraws its annotation layer when React stroke state changes. Dedicated live-ink rendering and iPad Safari hardware testing remain necessary.

### Dedicated live-ink rendering — 26 Dec 2026

- Added a transparent live canvas above the committed annotation canvas.
- Pointer movement now mutates an in-progress stroke ref and queues samples for requestAnimationFrame; it no longer triggers React state updates per movement.
- Coalesced Pointer Events are consumed when supported, with defensive fallback; pointer-up samples are flushed before commit.
- Historical strokes are redrawn on the persistent layer only when committed strokes/settings change, not on every pointer movement.
- Live layer handles device-pixel-ratio sizing and replays the active stroke after resize.
- Automated coverage added for coalesced-event fallback, coordinate mapping, invalid samples, incremental segments and tap dots.

Limits: main-thread canvas remains; committed smoothing can subtly differ from raw live ink; no pressure/tilt or hardware palm rejection. Eraser preview is a temporary canvas composite and requires real iPad/Pencil latency and long-stroke profiling. See docs/INK_RENDERING_AND_PEN_QUALITY.md.

- Pointer ownership now binds every stroke to its initiating pointer ID; secondary pointers cannot hijack or end the active stroke. Optional touch filtering lets users ignore finger contacts while retaining pen/mouse input. This is not a substitute for OS-level palm rejection.

- The optional ignore-touch-during-drawing preference is saved locally and remains available after reload; storage failure does not disable drawing.

- Pen strokes now preserve PointerEvent pressure metadata and replay bounded variable-width segments on live and committed canvases. Neutral/missing pressure preserves the chosen base width, so pressure-insensitive styluses remain legible; legacy strokes retain their original renderer.

- Smart-shape recognition now uses stricter closure/path-length checks and geometric fit tests for circles, ellipses, rectangles, squares, diamonds, pentagons and hexagons; ambiguous quadrilaterals remain freehand. Dedicated shape-recognition regression tests added. Thresholds are provisional pending a labelled real-stroke benchmark.

- Polygonal shape conversions now retain their detected normalized SVG vertices, preserving rotation and approximate proportions rather than forcing default axis-aligned templates. Ellipse recognition also handles elongated curves that simplify to five or six dominant vertices.

- Arrow conversion now preserves the detected shaft start, tip, and both head-wing points as editable SVG control points, maintaining the drawn arrowhead shape and orientation rather than substituting a generic arrow template. Regression tests cover arrow geometry and V-mark false positives. Multi-stroke connectors and shape attachment remain future work.


## Learner progress history safeguards

- The dashboard learning-progress panel now offers a JSON archive download containing the current attempt log, previous backup, and preserved recovery snapshot.
- When the current attempt log is malformed, the UI blocks further writes and offers restoration from the last validated backup when available.
- Recovery preserves the damaged raw snapshot before replacing the active log; restoration is refused if that preservation cannot be verified.
- The archive is export-only at this stage. Import, account-level storage, cloud backup, and cross-device synchronization remain unimplemented.
- Added regression coverage for successful backup recovery, archive export, and failure to preserve a damaged log. These tests are authored but have not been executed in this environment.

- The progress panel also supports searching skills by display name, identifier, or status, and expanding beyond the initial eight priority-ranked results. This avoids hiding older skills behind a fixed short list.


### Mastery evidence isolation — 26 Dec 2026

- Fixed a cross-context data-integrity risk: the same skill ID can occur in different subjects, learners, curricula or textbook editions and must not share mastery evidence.
- Added optional learner/subject/curriculum/edition scope filters to the mastery derivation API without breaking existing unscoped callers.
- The progress projection now creates distinct skill records for each learning context, derives review dates from that context only, and sorts deterministically.
- The learner panel uses stable composite keys, displays the subject and available curriculum/edition context, and includes those identifiers in search.
- Added regression tests proving that three Biology successes cannot mark a same-ID History skill as mastered, and that one textbook edition cannot inherit another edition's mastery.
- Tests were added to the repository but were not executed in this session; typecheck, lint and build remain unverified.


### Learner experience research and scope hardening — 26 Dec 2026

- Added `docs/LEARNER_EXPERIENCE_RESEARCH.md` to preserve evidence-based product guardrails from Canvas, Google Classroom, Moodle and Anki user feedback and research.
- Translated reported pain points into concrete requirements: consistent curriculum hierarchy, contextual search, restrained notifications, explainable mastery, catch-up review, mobile task completion, accessibility and offline/data-safety clarity.
- Hardened scope matching so records with missing curriculum or textbook-edition metadata cannot inherit evidence from a named curriculum/edition.
- Added regression cases for cross-learner, cross-subject, cross-edition and versioned-versus-unversioned isolation.
- Progress search now includes textbook edition as well as skill, subject, curriculum and status.
- No test, typecheck, lint or build command was run. The new tests are committed but remain unexecuted.



## Lesson-bound assessment source traceability — December 26, 2026

- Added `apps/web/src/lib/assessment-source-traceability.ts` to resolve every assessment criterion's source references against the exact lesson under assessment.
- Stable lesson block IDs and source-document IDs cited by that lesson are accepted. Missing references and dangling references are reported explicitly; title-based or fuzzy matching is deliberately not used.
- Added `canFinalizeAssessmentAgainstLesson`, which requires both the existing evidence-consistency finalization gate and successful lesson-source resolution.
- Added `apps/web/tests/assessment-source-traceability.test.mjs` for valid block/source IDs, missing references, dangling references, and invalid input.
- Added `docs/ASSESSMENT_TRACEABILITY_RESEARCH.md` with Canvas course-design guidance, 1EdTech QTI 3.0 interoperability principles, 2026 assessment research, and anecdotal user complaints about inconsistent navigation and cumbersome quiz workflows. Findings are directional, not prevalence estimates.
- This is a pure validation capability and is not yet wired into a live student submission or persistent grading service. A valid source ID does not establish factual grading accuracy.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or Actions workflow was triggered.


- Follow-up compatibility fix: the exercise runtime emits page-level source references as `sourceId:page:pageNumber`; the resolver now recognizes that exact form and rejects incorrect page numbers. Added regression tests for both cases.
- The resolver remains an explicit validation API and is not yet invoked by the existing browser-local `submitLearningExercise` path; integration into a trusted server-side grading/finalization boundary is future work.


## Subject-neutral question bank foundation — December 26, 2026

- Added `apps/web/src/lib/question-bank.ts` with a versioned question contract, lifecycle states (draft / needs-review / approved / retired), subject/curriculum/edition/grade/lesson alignment, skill and objective mapping, difficulty and cognitive-demand labels, source references, tags, and optional estimated time.
- Added strict validation for supported interaction/scoring combinations. Choice items require unique option IDs and normalized option text plus an answer key that points to an existing option. Numeric items require finite accepted values and nonnegative tolerance. Short-text items require accepted answers. Essay, drawing, matching and ordering are manual-scored unless a future specialized engine is explicitly introduced.
- Added Arabic-aware Unicode normalization and a content fingerprint scoped to subject, curriculum, grade and textbook edition.
- Added immutable revision validation: stable question ID, exactly incremented version, and mandatory return to `needs-review` after an approved item changes. Added an explicit lifecycle transition graph that prevents draft-to-approved shortcuts and reopening retired items. Authorization remains a trusted server responsibility.
- Added a pure bulk-transfer planner: multi-select approved questions, report missing/unapproved/context-mismatched IDs, and prevent duplicates in the destination bank. Destination subject, curriculum, textbook edition and grade are explicit even when the destination is empty. It does not mutate persistence.
- Added `apps/web/tests/question-bank.test.mjs` covering validation, scoring contracts, Arabic normalization, edition isolation, bulk transfer, duplicate detection and fail-closed cross-curriculum/edition/grade protection, immutable revision checks and lifecycle transitions.
- Added `docs/QUESTION_BANK_RESEARCH_AND_DESIGN.md` based on 1EdTech QTI 3.0 guidance and public Canvas/Moodle user reports. Reports are anecdotal, not prevalence estimates.
- Boundaries: no live bank UI, database persistence, server authorization, QTI importer/exporter or psychometric calibration is implemented in this slice. Official bank owner-only permissions must be enforced by a trusted server boundary; student personal content remains separate. Cross-curriculum transfer requires explicit re-alignment/re-review; the planner now blocks context mismatch by default.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or GitHub Actions workflow was triggered.


## Assessment blueprint assembly and item analysis — December 26, 2026

- Extended `apps/web/src/lib/question-bank.ts` with `assembleAssessmentFromBlueprint`: deterministic seeded assessment assembly using a capacitated matching/flow network, exact objective quotas, optional exact difficulty quotas, allowed interaction filters, prior-question exclusions and strict subject/curriculum/edition/grade alignment.
- The planner only selects approved and valid items, removes duplicate content, reports why candidates were rejected, and returns objective-level shortages when a complete form cannot be built. It never silently weakens blueprint constraints. The algorithm is a pure plan and does not persist or deliver an exam.
- Added `analyzeQuestionResponses` for empirical difficulty index, upper/lower 27% discrimination and point-biserial correlation, with warnings for small samples, duplicate learners, extreme facility, negative discrimination and zero score variance. Statistics are diagnostic signals and never auto-approve or retire an item.
- Added eight test cases for overlapping objective matching, difficulty quotas, deterministic seed behavior, exclusions and candidate rejection, shortage behavior, invalid quota totals, item analysis and small-sample handling.
- Expanded research with 1EdTech QTI accessibility requirements and Canvas migration/import reports: bank links and question groups can be lost, duplicate imports can create copies, and edits may not survive exports. See `docs/QUESTION_BANK_RESEARCH_AND_DESIGN.md`.
- Limitations: no exam persistence/delivery, question reservation, server authorization, QTI package implementation or accessibility authoring/review UI yet. Point-biserial requires meaningful total scores and sufficient sample size. Official-bank permissions remain a trusted server responsibility.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or GitHub Actions workflow was triggered.


## Assessment result release policy — December 26, 2026

- Added `apps/web/src/lib/assessment-result-release.ts`: independent visibility rules for score, question text, student response, correctness, correct answer and feedback.
- Each channel supports never, immediate, after-final-attempt or scheduled release with an optional exclusive hide time.
- The projection validates canonical UTC timestamps and attempt context, rejects malformed payloads, and omits hidden properties entirely rather than returning hidden answer data as null fields.
- Added regression tests for immediate/never release, final-attempt gating, schedule boundaries, invalid policies, attempt mismatch and answer-field non-disclosure.
- Research documents Canvas result-visibility controls and institutional reports of feedback-release behavior that can diverge from grade posting settings. Sources and limitations are in `docs/ASSESSMENT_RESULT_RELEASE_RESEARCH.md`.
- Important boundary: this is a pure domain projection, not a live exam integration or authorization boundary. Production must load policy and authoritative attempt state on the server; client-provided final-attempt/time values must never be trusted.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or GitHub Actions workflow was triggered.


## Learning-attempt retry integrity — December 26, 2026

- Hardened `local-learning-attempt-store.ts`: the same attemptId is considered an idempotent retry only when the complete validated attempt payload is equivalent.
- Reusing an attemptId with a changed response, score, evidence or metadata now throws a typed `LearningAttemptIdempotencyConflictError`; the original current and backup snapshots are not overwritten.
- Canonical comparison recursively sorts object keys, avoiding false conflicts from property insertion order while preserving array order.
- Added regression cases for changed-answer conflicts, changed-grading conflicts, property-order invariance and snapshot preservation.
- Research added on autosave/log ambiguity, attempt/gradebook divergence and save-progress-and-exit patterns. See `docs/LEARNING_ATTEMPT_RETRY_INTEGRITY_RESEARCH.md`.
- Limitation: localStorage is not transactional across tabs or devices. Production needs a server-side unique constraint and transactional immutable submission receipt. Tests were authored but not executed; typecheck, lint and build were not run.


## Immutable assessment-attempt snapshots — December 26, 2026

- Added `apps/web/src/lib/assessment-attempt-snapshot.ts`: a complete attempt snapshot pins the exact approved question payload, question ID/version, objective assignment, item order, curriculum context, blueprint ID, deterministic seed and canonical UTC start timestamp.
- Snapshot creation rejects incomplete plans, duplicate question IDs, unapproved/invalid questions, objective assignments absent from the question, and subject/curriculum/textbook-edition/grade mismatches.
- Snapshot validation checks each embedded question, identity/version, context, order, full question-content digest and whole-snapshot integrity digest. Pinned retrieval validates the complete snapshot and returns the stored payload without resolving against the mutable question bank.
- Added regression tests for immutable retrieval after bank revision, stem/scoring-key tampering, duplicate/reordered items, invalid context/date, wrong objective mapping, and unapproved or cross-edition questions.
- Research and production boundaries: `docs/ASSESSMENT_ATTEMPT_SNAPSHOTS.md`. The integrity digest is a non-cryptographic corruption checksum, not a signature. This is a pure domain layer; it does not persist attempts, authenticate learners, hide answer keys, or deliver exams. Production must atomically persist the snapshot server-side and project only permitted fields to the learner.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or GitHub Actions workflow was triggered.
Added exact objective quotas and optional difficulty quotas to the persisted snapshot contract; both creation and validation verify that the pinned items satisfy the blueprint distribution, not merely the total question count.


## Assessment attempt autosave, resume and finalization runtime — December 26, 2026

- Added `apps/web/src/lib/assessment-attempt-runtime.ts`: a pure aggregate for in-progress, submitted and expired attempts around a pinned assessment snapshot.
- Answer saves use unique command IDs and an expected aggregate revision. Identical retries return already-applied; reusing an ID with different content conflicts; stale tabs cannot overwrite a newer answer.
- The runtime rejects answers for IDs outside the pinned question set, invalid JSON payloads, writes after submission and writes at/after the configured deadline.
- Final submission freezes the answer map, records a submission receipt ID and answer digest, rejects stale revisions, and recognizes identical retries. A later mutation invalidates the final digest.
- Expiry is a separate transition requiring trusted server time. The learner projection strips the scoring object from every question.
- Added tests for autosave, retry idempotency, changed retry conflict, stale tabs, unknown question IDs, finalization, stale submission, expiry, answer-key non-disclosure and post-submit tampering.
- Research and production requirements: `docs/ASSESSMENT_ATTEMPT_AUTOSAVE_AND_RESUME.md`. This remains a pure domain layer, not a live UI, server endpoint, database transaction, offline queue or cross-device resume implementation. The trusted service must fully validate the snapshot before runtime creation, persist state and receipts atomically using compare-and-swap plus a unique (attemptId, commandId) constraint, and keep scoring keys server-side.
- Tests were authored but not executed; typecheck, lint and build were not run. No deployment or GitHub Actions workflow was triggered.


## Assessment-attempt database persistence foundation — December 26, 2026

- Added `apps/web/db/migrations/0001_assessment_attempt_persistence.sql` with PostgreSQL tables for immutable attempt snapshots/current aggregate state, idempotency receipts and append-only audit metadata.
- Composite ownership keys scope attempts by tenant + learner + attempt. Composite receipt keys enforce one durable command receipt per command ID. Revision/status/snapshot identity checks tie JSON aggregate state to relational columns; indexes support learner attempt history and active deadline scans.
- Audit events reject UPDATE and DELETE through a database trigger. Event metadata is explicitly designed to avoid storing raw answer text.
- Added `docs/ASSESSMENT_ATTEMPT_PERSISTENCE_CONTRACT.md` with transaction sequencing for create/save/submit/expire, compare-and-swap or row-lock strategy, exact retry semantics, offline replay ordering, user-visible save states, security, privacy, operations and recovery expectations.
- Research references include Canvas save/resume guidance, Moodle quiz autosave documentation, user reviews describing navigation/upload/crash/notification friction, and PostgreSQL MVCC. User reports are qualitative signals, not prevalence estimates.
- Critical boundary: this is a PostgreSQL schema foundation and integration contract only. The repository currently has no identified learner-authentication schema or connected database provider; no RLS policy, DB roles, API endpoints, local IndexedDB outbox, UI autosave indicator or cross-device sync was added. The migration has not been applied to a live database.
- Migration consistency checks were tightened to bind attempt, blueprint, status and revision identifiers and to require expiry metadata for expired attempts.
- No tests, SQL migration, typecheck, lint or build were run. No deployment or GitHub Actions workflow was triggered.

- Follow-up runtime hardening: command IDs are bounded to the same 200-character limit as the persistence schema, expected revisions must be safe integers, and expiry retries are idempotent only for the exact same trusted timestamp. A conflicting expiry timestamp cannot rewrite the recorded terminal state. Added a regression test for both retry paths; test not executed.

## Assessment-attempt IndexedDB offline outbox — December 26, 2026

- Added `apps/web/src/lib/assessment-attempt-outbox.ts`: versioned IndexedDB command store with transactional enqueue, auto-increment FIFO sequence, unique (attemptId, commandId) index, canonical payload retry comparison, bounded JSON payload validation and attempt isolation.
- Added queue-head dispatch contract: later commands cannot leapfrog earlier commands. Transient network failures can increment retry metadata without deleting the command.
- Added conflict containment: a server revision conflict marks the command and blocks every later command for that attempt. No automatic last-write-wins, rebasing or silent deletion is performed.
- Acknowledgement deletes a pending command only when the supplied server revision is exactly the expected next revision. The future sync layer must validate the server-issued receipt before calling this method.
- Added storage diagnostics and an explicit persistent-storage request helper. These are advisory only; IndexedDB remains subject to quota, browser eviction and user-cleared site data.
- Added `apps/web/tests/assessment-attempt-outbox.test.mjs` with nine regression cases for retry identity, FIFO ordering, exact acknowledgement, conflict blocking, retry metadata, invalid/oversized payloads, attempt isolation and storage capability fallbacks.
- Research: MDN documents IndexedDB transactions, same-origin storage and the fact that IndexedDB does not synchronize with a server; MDN/web.dev document best-effort storage eviction and the optional persistent-storage request. Rander must never label a local queue entry as cloud-saved.
- Boundary: this is not a network worker, API route, UI integration or cross-device sync. The repository has no identified assessment endpoint/authentication/database connection. No tests, typecheck, lint or build were run.

## Assessment-attempt outbox transport adapter — December 26, 2026

- Added `apps/web/src/lib/assessment-attempt-outbox-sync.ts`: a sequential flush adapter with an injected authenticated transport. It sends only the current queue head, preserves retry identity after unknown network outcomes, validates receipt attempt/command identity, canonical server timestamp and exact expected-next revision, then acknowledges the local item.
- Server conflicts/rejections block the command and all later commands for that attempt. Malformed receipts remain queued and stop the flush; the adapter never reports them as saved.
- Flushes are bounded (1–100 commands; default 20) to avoid monopolizing a foreground interaction. It is explicit-call driven and does not depend on Background Sync, timers or unload events.
- Added five tests for sequential success, network failure retention, conflict blocking, malformed receipt handling, empty queue and bounded batches.
- Boundary: the transport is injected and no API URL, HTTP implementation, authentication, server endpoint, UI lifecycle integration or background registration exists yet. No tests, typecheck, lint or build were run.

- Follow-up hardening: local outbox indexes and all read/write operations now require an opaque account scope plus attempt ID, preventing accidental cross-account queue visibility on shared browser profiles. This is local data partitioning only, not server authorization. Quota and IndexedDB transaction failures now surface typed errors; failed queue writes do not remove existing pending commands.
- The sync adapter validates conflict receipt reasons before changing queue state; malformed conflict responses remain pending and stop the flush rather than being trusted.
- Final authored regression coverage for this stage: 9 IndexedDB outbox tests and 6 transport-adapter tests. These have not been executed.


## Assessment persistence hardening — December 26, 2026

- Added PostgreSQL migration `0002_assessment_attempt_immutability.sql` to freeze attempt identity and both copies of the pinned question snapshot, enforce one-step revision increments, prohibit edits after submission/expiry, validate submission/expiry transitions, assign update timestamps from the database clock, and make command receipts append-only.
- Added `assessment-attempt-immutability-migration.test.mjs` with five regression checks for the new database invariants.
- This is a schema-level guardrail only. No database is provisioned or connected; migrations are not applied; there is no authenticated API, tenant-membership check, RLS policy, or UI wiring yet.
- Tests were authored but not run. No typecheck, lint, build, GitHub Actions, or deployment was run.


## Network-aware learner experience — December 26, 2026

- Added a global accessible offline notice that listens to browser online/offline events and cleans up its event listeners.
- The notice explicitly distinguishes the browser's network hint from Rander backend availability and does not claim synchronization.
- Added `docs/NETWORK_AWARE_UX.md` with competitive review signals, current limitations, and acceptance criteria for future upload/sync workflows.
- No upload retry engine, backend health probe, cloud synchronization, or new persistence behavior was added.
- No tests, typecheck, lint, or build were run.


## Curriculum question quality engine — December 27, 2026

- Added `apps/web/src/lib/curriculum-question-engine.ts`, a deterministic question-draft generator for typed, cited learning blocks.
- Supported source structures: vocabulary definitions, formulas, worked examples with explicit answers, table-cell lookups, timeline ordering, existing textbook exercises, and source-analysis prompts.
- Every candidate retains its originating block, exact evidence excerpt, and textbook citation. A source page or section is required; low-confidence OCR is blocked by default (80% threshold).
- The engine does not invent distractors, answers, examples, or content from unstructured explanations/visual-only blocks. Missing answer evidence, duplicate prompts, malformed table rows, and oversized content are flagged.
- Even passing candidates remain in `review-required`; the module does not publish or automatically certify questions.
- Added `apps/web/tests/curriculum-question-engine.test.mjs` covering provenance, OCR quality, supported/unsupported block types, table/timeline evidence, missing answer keys, duplicate prompts, inspection, and resource limits.
- Added `docs/CURRICULUM_QUESTION_QUALITY_ENGINE.md`.
- Integration boundary: this is a standalone generation/quality module. It is not yet connected to the lesson editor, official curriculum admin workflow, AI provider, database, or publication queue.
- Verification: tests, TypeScript, lint, and production build have not been executed in a local runtime. Do not describe this slice as build-verified.


- Follow-up review hardening: repeated question drafts from the same source block now merge all page/section citations instead of creating duplicate prompts; duplicate prompts across different blocks are blocked. The editorial inspector independently rechecks source/page provenance, OCR confidence and choice-answer membership. Choice sets with missing/duplicate options or a key absent from the listed choices are blocked.
- Additional regression cases cover missing citations, invalid choice keys, multi-page provenance merging, and independent OCR/answer-option revalidation. These tests remain authored but unexecuted.


## Lesson evidence review workflow — December 27, 2026

- Added `apps/web/src/lib/lesson-evidence-review.ts`, a deterministic review report over lesson identity, curriculum subject, linked official textbooks, learning objectives, block identifiers, source citations, and question provenance.
- Added exact question-to-source-block citation matching. A candidate cannot pass if its citations do not match the page/section evidence attached to its originating block.
- Added a validated draft-to-review transition; incomplete source-backed lesson structures cannot enter the teacher review queue.
- Added explicit teacher approval requiring review state, reviewer identity, a valid timestamp, and a report with no blocking defects.
- Added a separate publication transition that requires approved status and recorded reviewer/time.
- Added `apps/web/tests/lesson-evidence-review.test.mjs` for clean reports, missing source data, duplicate block IDs, question/source mismatch, blocked questions, invalid transitions, and publication gates.
- Review warnings (e.g. a question still awaiting teacher approval) are distinguished from structural blocking defects; the approval function remains the explicit human decision.
- Added `docs/GLOBAL_PRODUCT_RESEARCH_AND_LESSON_QUALITY.md` with current public product research on Quizlet, Kahoot!, Google Classroom, and Anki, and translated strengths/trade-offs into Rander product invariants.
- This remains a pure domain/test slice: no UI, database persistence, server-side authorization, immutable audit log, or AI provider is wired yet. Test execution and build/typecheck are pending; no green result is claimed.
- Strengthened approval after review: the teacher must explicitly provide the IDs of every reviewed question; lesson approval is rejected if even one generated question was not individually acknowledged. Regression tests cover missing per-question sign-off.


## Unified curriculum evidence pipeline — December 27, 2026

- Added apps/web/src/lib/curriculum-learning-pipeline.ts to compose official textbook page validation, exact curriculum scope, typed lesson blocks, verbatim source evidence, question generation, question-to-block provenance and editorial review.
- Official pages are checked against the lesson's linked textbook IDs, selected edition and book role. Every lesson block needs a corresponding source-grounded content unit.
- Question candidates are generated only from the lesson's typed blocks by default. Their evidence excerpts are checked against the reviewed official pages, while the lesson review engine checks that question citations match their originating block.
- External analogies remain separate, explicitly labelled and unassessed. The pipeline rejects them if used as assessed content or represented as official lesson blocks.
- Added apps/web/tests/curriculum-learning-pipeline.test.mjs for successful end-to-end domain gating, teacher-review submission, edition mismatch, non-verbatim evidence, external-analogy misuse, missing block evidence, scope mismatch and unlinked textbooks.
- Boundary: the pipeline is pure domain logic. No UI, AI provider orchestration, server authorization, database persistence or immutable audit log is connected.
- Verification: the preceding revision passed all 434 regression tests. TypeScript checking exposed issues in existing modules and the OCR changes; strict-type fixes are committed, but the current full CI run has not yet completed. Lint and production build remain unverified.


## Time-budgeted review-session planning — December 27, 2026

- Added `apps/web/src/lib/pdf-learning-review-plan.ts` to convert the approved personal-PDF activity queue into a bounded review session.
- Added a hard time budget, maximum activity count, transparent per-activity estimates, overdue-first priority, deterministic tie-breaking, and explicit deferred queue reporting.
- Future and unapproved activities are excluded; malformed records are counted and excluded; the planner does not mutate the source queue or claim that an item was reviewed.
- Added `apps/web/tests/pdf-learning-review-plan.test.mjs` for due filtering, budget enforcement, priority, count caps, malformed records, immutability, invalid settings and empty queues.
- Default time estimates are provisional heuristics and require calibration from real usage.
- Competitor research refreshed for Khanmigo teacher tools, Quizlet AI practice tests and Anki FSRS workload trade-offs.
- GitHub Actions were intentionally not used. Current changes have not yet been verified by a local test/typecheck/lint/build run in this environment.


## Cross-subject learner review sessions — December 27, 2026

- Added `apps/web/src/lib/learning-review-session.ts` to build a single bounded study session from existing skill progress across all subjects.
- Human-review-required skills take priority, followed by oldest due review; future-due skills are not pulled forward.
- Supports learner time budget, maximum skill count, per-subject time estimates, subject workload breakdown, overdue count and explicit deferred skill IDs.
- Added `apps/web/tests/learning-review-session.test.mjs` for cross-subject ordering, human-review priority, time budgets, per-subject estimates, count caps, malformed inputs, immutability and empty/future queues.
- The time estimates are provisional heuristics, not measured durations. No UI or persistence is connected.


- Both review planners now fail closed on duplicate activity IDs or skill keys: every copy of an ambiguous duplicate is excluded and the duplicate count is surfaced, preventing duplicated workload or inconsistent queue selection.


## Evidence-driven next steps and unified learner plan — December 27, 2026

- Added `apps/web/src/lib/learning-next-steps.ts`: maps latest validated evidence to teacher review, source-lesson revisit, guided practice, independent check or due spaced review.
- The planner preserves existing lesson/exercise/attempt IDs and curriculum/edition scope; it does not fabricate content or source references.
- Fixed two important policy edge cases in the new planner: an old review-required attempt no longer permanently forces teacher review after later evidence, and a historical incorrect answer no longer forces reteaching after a later correct attempt.
- Added `apps/web/src/lib/learner-study-plan.ts`: filters to the requested learner before deriving mastery, recommendations and review sessions; optional curriculum filtering is explicit.
- Reports invalid records separately from valid out-of-scope attempts to avoid misleading corruption counts.
- Added tests for next-step selection, teacher-review priority, latest-vs-historical evidence, assisted success, provisional mastery, due review, source lineage, duplicate identifiers, curriculum scope and cross-learner isolation.
- Refreshed research on Khan Academy Learning Paths, Quizlet Practice Tests and spaced repetition, Anki FSRS workload, and Google Classroom teacher feedback.
- No UI/database/server integration is implied; current-head local tests and typecheck remain unverified, and GitHub Actions remain unused.


- Hardened `curriculum-learning-pipeline.ts` to validate the complete lesson envelope, scope, and input collections before dereferencing untrusted generated/imported data.
- Hardened `lesson-evidence-review.ts` so malformed lesson structures and malformed question/citation payloads produce blocking review findings instead of runtime crashes; approval and publication transitions now validate the lesson envelope before reading its status.
- Added regression cases for malformed pipeline and editorial-review payloads.


- Learner-plan aggregation now rejects every copy of a duplicated attempt ID before deriving mastery; duplicate records are reported separately so repeated or conflicting submissions cannot inflate independent-correct counts.


- Hardened teacher approval payloads: malformed decision objects, non-array question sets, invalid notes and non-string timestamps are rejected before approval logic runs.
- Added duplicate-attempt-ID protection to learner study planning so replayed/conflicting submissions cannot inflate mastery; duplicate, malformed and out-of-scope records have separate counts.


- Hardened the curriculum pipeline's question-candidate and content-evidence boundaries: malformed candidate objects are rejected before dereferencing, and malformed block evidence produces blocking provenance findings.


## Curriculum prerequisite learning paths — December 27, 2026

- Added `apps/web/src/lib/curriculum-learning-path.ts`, a subject-neutral prerequisite graph planner using explicit curriculum-authored skill keys and official lesson references.
- A lesson unlocks only after all declared prerequisites reach mastered status; provisional/assisted success does not unlock dependent lessons.
- Preserves active learning work as the next recommended lesson and returns only existing curriculum lesson IDs.
- Progress matches require exact skill, subject, curriculum and textbook-edition identity.
- Selected-curriculum filtering is passed through the learner study-plan orchestrator.
- Duplicate keys, unknown prerequisite references, malformed nodes and cycles fail closed; invalid graphs are reported as blocked.
- Added 12 focused path-planner tests and one integrated learner-study-plan path test. They are declarations only until run locally.
- Research refreshed against official 2026 Khan Academy Learning Queue/Learning Paths docs, Quizlet Practice Tests/spaced repetition docs and Anki FSRS workload docs.

- Invalid prerequisite references are propagated to every downstream dependent lesson, so an incomplete graph cannot leave apparently valid but permanently blocked descendants.

- Prerequisite graph cycle detection now uses iterative depth-first traversal (avoiding recursive call-stack growth), and invalid prerequisite propagation uses a linear-time dependent queue.

- Malformed progress cards cannot unlock lessons; the path planner validates progress state and scope before using mastery as prerequisite evidence.


## Source-grounded lesson presentation and motion — December 27, 2026

- Added `apps/web/src/lib/lesson-presentation-engine.ts` as a subject-neutral presentation contract, validator, timeline compiler and deterministic seek-state evaluator.
- Added optional typed `presentation` to `UniversalLesson` without changing the required lesson block model.
- Typed visual families: text, image asset references, formulas, geometric primitives, connectors, charts, tables and timelines. Each visual must cite existing lesson block IDs.
- Added bounded scene/visual/animation limits, normalized responsive geometry, narration cue checks, connector endpoint checks, duplicate identity checks and strict rejection of arbitrary executable markup.
- Added fade/slide/wipe/cut scene transitions, transition overlap, deterministic easing and reduced-motion compilation.
- Added `apps/web/tests/lesson-presentation-engine.test.mjs` with 17 focused test declarations. They have not been executed.
- Added competitive design synthesis based on official Desmos, PhET, Remotion, Khan Academy and W3C documentation.
- At the initial domain-engine stage, the React player and editor were not yet implemented. The player was added in the subsequent presentation-player stage below; teacher editor, asset registry/storage, actual audio playback, interactive simulation runtime, persistence, server authorization and publication integration remain unimplemented. Typecheck/lint/build remain unverified; GitHub Actions were not used.


## Lesson presentation and visual teaching player — December 27, 2026

- Added a responsive React player at `apps/web/src/components/LessonPresentationPlayer.tsx` with a dedicated CSS module.
- The player renders typed text, image references, formulas, geometric primitives, connectors, bar/line/pie charts, tables and timelines. It never executes arbitrary lesson-provided markup.
- Added deterministic scene playback, pause/resume, ±10-second seeking, previous/next scene navigation, a progress timeline, and timed text/caption cues.
- Added fade, slide and wipe transition presentation, plus `prefers-reduced-motion` support that retains the lesson content.
- Image identifiers are resolved only through a trusted `assetUrls` mapping supplied by the caller; unsafe/unresolved URLs display an unavailable-asset placeholder.
- Student playback is gated to approved/published lesson states in the component; draft preview requires an explicit prop. This is a UI guard, not server authorization.
- The component is reusable but has not yet been wired into a student lesson route or teacher authoring workflow.
- Added optional typed presentation data to `UniversalLesson`, a deterministic timeline compiler/validator, and 32 focused test declarations. Tests are not executed; typecheck/lint/build remain unverified.
- Audio generation/playback, automatic visual authoring, persistent assets, teacher scene editor, server authorization, immutable audit logging and database publication integration remain unimplemented. GitHub Actions were not used.


### Presentation engine progression — December 27, 2026

- Extended animation tracks with a bounded `progress` property (0–1), evaluated by the same deterministic timeline and reduced-motion policy.
- Line charts now draw progressively; bar charts grow with the timeline; pie segments reveal proportionally without shifting their angular positions; tables reveal rows; timeline events appear at their authored positions.
- Corrected line-chart scaling to represent negative and positive values around a shared data range instead of clipping negative values at the baseline.
- Timed narration cues can display a text fallback extracted from their linked official lesson block when no caption is authored. This keeps the fallback anchored to the selected lesson content rather than inventing a new explanation.
- Added three focused test declarations for progress interpolation, range validation and default static state. Presentation test declarations now total 32; not executed.


## Textbook diagram understanding and visual teaching — December 27, 2026

- Added apps/web/src/lib/textbook-diagram-teaching-engine.ts: a typed, subject-neutral contract for official textbook diagrams, with diagram families for anatomy, maps, circuits, chemistry, physical models, processes, graphs and geometry.
- Every extracted node and relation must carry source ID, exact page number, normalized page region, literal page quotation and a confidence score. Labels unsupported by page text, cross-page evidence, missing references and extraction confidence below 0.75 block compilation.
- Added deterministic teaching progression: whole-diagram overview, one-part focus while preserving context, evidence-backed relationships, full reconstruction and active recall with labels hidden.
- Added page-relative vector marks, anchors, connector endpoints and page aspect-ratio preservation.
- Added apps/web/src/components/TextbookDiagramTeacher.tsx and CSS: a reusable Arabic RTL student-facing player with step controls, lesson-block explanations, source-page attribution and optional trusted source-page image overlay.
- Added 15 test declarations for provenance, confidence, label grounding, relation integrity, teaching progression, recall masking, map/science subject neutrality and page geometry. Tests remain unexecuted in this environment.
- Competitive study included BioDigital, Visible Body, PhET and Interactive Image. Rander adopts guided spatial exploration, interactive relationships and touch-friendly diagram hotspots, but grounds each diagram in the exact selected curriculum page and adds reconstruction/recall.
- Explicit limitation: this slice validates structured vision/OCR analysis; it does not yet detect figures in PDFs, run image segmentation or vision inference, or mount the player in a student lesson route. OCR/layout primitives already exist in the repository, but their integration into a diagram-region extraction adapter remains next work.
- Typecheck, lint, production build and tests remain unverified. GitHub Actions were not invoked.


- Added apps/web/src/lib/textbook-diagram-ocr-bridge.ts to reuse existing OCR line geometry as page-local evidence anchors, preserve source/page identity and surface low-confidence or missing OCR. It does not infer diagram shapes from text.
- Added 5 OCR-bridge test declarations. Combined diagram-engine and OCR-bridge declarations: 20; all remain unexecuted.


## Diagram engine follow-up — 27 December 2026

- Added apps/web/src/lib/textbook-diagram-extraction-pipeline.ts: provider-neutral orchestration from an authorized official curriculum page through OCR anchors, vision proposals, geometry/evidence checks, independent semantic verification and deterministic teaching compilation.
- Added a mandatory OfficialCurriculumDiagramPageResolver contract. It must enforce server-side lesson/source/page authorization, return only official curriculum assets and reject personal PDF uploads. The resolver is an interface only; no production adapter or DB permission enforcement has been wired.
- Added a DiagramVisionProvider contract for figure-region detection, component polygons, labels and relationships. No real vision model provider or API key is configured yet.
- Added a separate DiagramSemanticVerifier gate. Every node and relation must be confirmed; uncertain, rejected or incomplete outputs cannot become a ready-to-teach diagram. No production verifier is connected yet.
- Each diagram part and relation must now map to explicit explanation blocks from the selected lesson. The teaching plan uses those mappings rather than attaching generic lesson text to every part.
- Reconstruction is now progressive: nodes are introduced in stable order and relation connectors appear only after both endpoints are present.
- Student player now supports cropping the original page image to the detected diagram region.
- Added 11 extraction-pipeline test declarations; the diagram-engine suite now has 16 declarations and OCR bridge 5. Total: 32 focused declarations, all unexecuted.
- Competitive research documented in docs/TEXTBOOK_DIAGRAM_TEACHING_ENGINE.md: BioDigital Human/Studio, Visible Body Suite/Courseware, PhET, Esri MapMaker and Google Document AI layout parsing. Design response: preserve the exact textbook diagram and edition, explain source-supported relationships, progressively reconstruct and test recall; avoid substituting generic external model libraries.
- Current limitation remains explicit: the repository now has the orchestration contracts and gates, not a connected vision model. Automatic figure detection and production student teaching remain unavailable until the official asset resolver, vision provider, semantic verifier and student route are implemented.
- Typecheck, lint, build and tests remain unverified. GitHub Actions were not invoked.


- Added accessible tap/keyboard SVG hotspots that display only the selected component's lesson-mapped explanation; hotspots are disabled during active recall.
- Added a distinct answer-review stage after hint-free active recall so the learner is not shown explanations while trying to remember the diagram.
- Diagram connector anchors now use detected component polygon centroids rather than OCR line centers, avoiding collapsed connectors when several labels share one OCR line.
- Tightened lesson mapping validation: node/relation mappings must be unique, non-empty IDs belonging to the selected lesson; added regression declarations for out-of-lesson mappings.
- Current focused test declarations: 18 diagram-domain + 5 OCR bridge + 12 extraction pipeline = 35. Not executed.


- Added dual-modality evidence for diagram relationships: textual evidence tied to exact OCR lines, or visual evidence tied to a normalized region inside the detected figure. This allows map routes, boundaries, arrows and circuit connections to be verified even when no explanatory phrase is printed beside them. Nodes still require literal text evidence for their displayed labels.
- The student player now hides the original labeled page image during reconstruction and active recall, preventing the textbook's printed labels from leaking answers; the original source returns in the separate answer-review stage.
- Focused diagram tests now total 37 declarations (18 domain, 5 OCR bridge, 14 extraction pipeline). Not executed.


- Critical lesson-grounding hardening: the official-page resolver must now return the actual trusted explanation blocks for the selected lesson in exact requested order. Missing, duplicate, reordered or foreign blocks are rejected before vision inference.
- Vision and semantic verification receive the actual lesson block text, not only opaque IDs. The independent verifier must explicitly approve every node/relation-to-block mapping; missing, duplicate or extra mapping approvals block teaching publication.
- Diagram test declarations now total 40: 18 domain, 5 OCR bridge, 17 extraction pipeline. None have been executed.
- Research update: recent technical-diagram extraction surveys identify hallucinated labels, missed arrows, grouping and hierarchy as persistent failure modes; the design now treats relations and explanation mappings as separately verified objects. See the diagram engine research references and the cited 2026 survey.


- Semantic verifier output is now strict-set validated: duplicate node/relation approvals, duplicate explanation mappings, malformed entries and extra approvals cannot be silently filtered into an apparently valid result.
- Diagram focused test declarations: 41 total (18 domain, 5 OCR bridge, 18 extraction pipeline). Not executed.


## Lesson storyboard engine — 27 December 2026

- Added `apps/web/src/lib/lesson-storyboard-engine.ts`, a deterministic mapping from existing subject-neutral lesson blocks to teaching scene roles.
- Supports explanations, vocabulary, formulas, worked examples, experiments, timelines, maps, diagrams, tables, existing exercises, media, source analysis and custom authored blocks.
- Each scene preserves original block IDs and citation keys; the planner does not generate instructional text, examples, questions, labels or answers.
- Adds transition intent, learner-action flags and transparent initial pacing hints. Pacing is heuristic and not represented as a measured reading-time estimate.
- Missing citations, malformed blocks and duplicate block IDs prevent the plan from being marked ready.
- Added 7 focused regression test declarations in `apps/web/tests/lesson-storyboard-engine.test.mjs`. Tests have not been executed; typecheck/build/lint remain unverified. GitHub Actions were not invoked.
- This is a domain planning primitive, not yet connected to the student lesson route, durable database, server authorization or automated scene authoring provider.


## Evidence-led adaptive teaching engine — 27 December 2026

- Added `apps/web/src/lib/adaptive-teaching-engine.ts`, a subject-neutral deterministic planner that selects the next teaching action from approved lesson source blocks and recorded attempts.
- Supported actions: independent check, guided reteach, visual revisit, targeted practice, independent recheck, mastered, and teacher review.
- Each attempt must reference cited blocks from the same lesson. Unknown/out-of-lesson references, duplicate IDs, malformed timestamps, and unapproved lesson content fail closed.
- Assistance provenance is explicit. Hint/guided success is never counted as independent mastery; default mastery requires at least two independent correct attempts on distinct assessment items; repeating one item cannot inflate mastery evidence, and the latest result for each item supersedes older results. This is a conservative product rule, not a calibrated psychometric threshold.
- Misconception-specific intervention is selected only when a validated rubric/teacher explicitly supplies a diagnosis. An unexplained incorrect answer remains undiagnosed.
- Added 12 focused regression test declarations in `apps/web/tests/adaptive-teaching-engine.test.mjs`. Tests are authored but have not been executed.
- This is a domain decision engine only. Student attempt persistence, runtime student UI, analytics, calibrated learner model, AI tutoring, and server authorization are not implemented by this module.
- No GitHub Actions were invoked. Typecheck, lint, build and tests remain unverified.


## Adaptive practice sequencing and spaced retrieval — 27 December 2026

- Added `apps/web/src/lib/adaptive-practice-sequence-engine.ts` to select existing approved assessment items for one learner and one lesson; no questions or instructional content are generated.
- Prioritizes recovery after incorrect/partial or assisted attempts, then due spaced retrieval, then unseen approved items. Unresolved grading is withheld.
- Uses a deterministic skill-balancing selection policy, bounded item count, source-block/citation preservation, and strict learner scoping.
- Uses transparent 1/3/7/14/30-day unaided-success intervals as initial heuristics only; no calibrated forgetting model or psychometric claim is made.
- Rejects malformed/duplicate item definitions, duplicate attempt IDs, cross-learner evidence, and future-dated attempts.
- Added 11 focused test declarations in `apps/web/tests/adaptive-practice-sequence-engine.test.mjs`. Tests are authored but have not been executed.
- This is a domain selector; persistence, authenticated server identity, item-bank adapters, runtime student UI and empirical calibration remain outstanding.
- No GitHub Actions were invoked. Typecheck, lint, build and tests remain unverified.


## Adaptive learning runtime orchestration — December 27, 2026

- Added `apps/web/src/lib/adaptive-learning-runtime.ts` as a deterministic composition layer across the lesson storyboard, adaptive teaching planner and adaptive practice sequence engine.
- The runtime requires an approved/published lesson, valid citations on every lesson block, unique block IDs, exact learner scoping, non-future attempts, and assessment items already approved for the exact lesson.
- Assessment items must point to an exercise block and their citation keys must match that block's source citations. Attempt records must reference a registered item and its originating exercise block.
- Independent checks, assisted-answer rechecks and targeted practice select from the existing approved item bank. Explicitly diagnosed representation difficulties route to the corresponding source-linked visual scene. Mastered learners receive due review if available.
- Official-curriculum and learner-upload scopes are explicit in the runtime result; authorization and storage separation remain the caller/server's responsibility.
- Added 11 focused Node test declarations. They are authored but not executed. Typecheck, lint and build remain unverified. No GitHub Actions were invoked.
- This remains a pure planner: no database persistence, authenticated server integration, student route wiring, item-bank adapter or empirical calibration is implemented.
- Competitive research synthesis: Khan Academy personalized mastery/review, Quizlet adaptive question formats and source-material practice tests, Anki FSRS retention/workload controls, and Brilliant's visual stepwise tutor. Rander's differentiation is strict lesson-level source lineage and approved-item selection; empirical superiority is not claimed.


## Learner progress event ledger — December 27, 2026

- Added `apps/web/src/lib/learning-progress-ledger.ts`, a pure append-only event model scoped to one learner, lesson and content ownership domain.
- Models assessment attempts, hint usage, scene views, completed learning steps and teacher review decisions.
- Enforces stable event IDs, idempotent identical retries, conflict rejection, contiguous sequence numbers, learner/lesson/content-scope isolation, timestamp chronology and teacher-only review/diagnosis semantics.
- Teacher resolution requires an explicit result (`correct`, `partially-correct` or `incorrect`); a generic resolved flag never invents a score. Review events append to the log and preserve the original assessment event.
- Projects assessment events into the existing adaptive evidence contract while excluding navigation/hint/completion events from mastery calculations.
- Added 20 focused test declarations. They are authored but not executed.
- Also fixed adaptive runtime routing so a mastered learner with no currently due items remains in the mastered state, and due spaced retrieval is distinguished from new/recovery practice.
- Made same-timestamp assessment ordering deterministic using stable event IDs; added regression declarations.
- Competitive synthesis: ADL xAPI's actor/verb/object/result/timestamp model, Moodle granular activity logs, Khan Academy's skill mastery/history, and Anki FSRS's explicit retention/workload trade-off. Rander's key distinction is evidence lineage and keeping passive activity separate from demonstrated mastery.
- No database/API persistence, authentication, authorization, atomic concurrent appends, UI integration or analytics dashboard is implemented. Typecheck, lint, build and tests remain unverified. GitHub Actions and deployment were not used.


## Evidence-based learner skill intelligence added

- Added `apps/web/src/lib/learner-skill-intelligence.ts`, a subject-neutral projection from validated progress ledgers and a trusted approved-assessment registry.
- Per-skill identity retains content scope, subject, curriculum, textbook edition and skill ID, preventing accidental cross-edition or cross-subject aggregation.
- Every assessment attempt must match an approved question in the exact lesson and its exact source-block mapping. Unregistered items and source mismatches are excluded and counted.
- Independent and assisted attempts are separated. Hints, scene views and lesson-step completion cannot create mastery evidence.
- Two distinct independently correct approved question IDs produce a conservative `demonstrated` status; this is an initial deterministic rule, not a calibrated probability.
- Unresolved teacher review takes precedence; independent incorrect/partial evidence recommends returning to the source lesson.
- Added 13 test declarations in `apps/web/tests/learner-skill-intelligence.test.mjs`.
- Added competitor analysis and production gates in `docs/LEARNER_SKILL_INTELLIGENCE.md`.
- This is a pure domain projection, not a connected dashboard UI, authenticated API, database, or durable event store. Tests, typecheck, lint and build have not been executed in this environment.


## Curriculum-grounded skill gap diagnosis added

- Added `apps/web/src/lib/skill-gap-diagnosis-engine.ts` and exported the canonical composite skill identity from learner skill intelligence.
- Added validation for curriculum-scoped prerequisite DAGs, skill/source lineage, approved edge authorship, duplicate/dangling/self edges and cycle detection.
- Added deterministic transitive remediation paths with required vs supporting prerequisite distinction.
- Learner evidence is joined by content scope, subject, curriculum, textbook edition and skill ID. Official curriculum and personal uploads remain isolated.
- Teacher-review cases are escalated; not-started targets receive a baseline independent check; demonstrated targets are not assigned remediation.
- The output explicitly marks prerequisite gaps as non-causal risk signals and retains lesson/source block IDs for every path step.
- Added 15 test declarations in `apps/web/tests/skill-gap-diagnosis-engine.test.mjs` and competitor study/production gates in `docs/SKILL_GAP_DIAGNOSIS_ENGINE.md`.
- Pure domain engine only: no authenticated curriculum graph registry, database, teacher authoring workflow, remediation scheduler or student UI is connected. Tests, typecheck, lint and build have not been executed.


## Adaptive remediation plan engine — 27 December 2026

- Added a deterministic planner that converts curriculum-grounded skill-gap recommendations into prerequisite-first remedial sequences.
- Selects only approved/published explanation, worked-example, diagram, vocabulary and exercise assets registered to the exact skill, lesson and source block.
- Validates content scope, subject, curriculum and textbook edition; rejects foreign lineage, duplicate IDs and unapproved registry records.
- Adds registered independent-check item IDs after each skill; baseline cases receive a check without unnecessary reteaching, and teacher-review cases halt automated treatment.
- Missing assets or checks produce an explicitly partial plan rather than generated substitutes. A safety function rechecks selected provenance.
- Added 12 test declarations. Tests, typecheck, lint and build have not been executed. No GitHub Actions or deployment was run.
- This remains a pure planner; trusted server-side registry, authorization, persistence, safe assessment runtime integration and learner UI are not connected.


## Independent curriculum-question evidence audit added

- Added `curriculum-question-evidence-audit.ts` as a second-line integrity gate after deterministic question drafting.
- Reopens the exact typed source block and checks source-block uniqueness, exact citation linkage, OCR confidence, evidence excerpt fragments, answer-key values, and every multiple-choice option against that block.
- Rejects duplicate candidate IDs/prompts, foreign citations, invented answer values/distractors, missing answers, ambiguous source-block IDs, weak OCR and any candidate already blocked by the original generator.
- Added `generateAuditedCurriculumQuestionCandidates` as a safe orchestration entry point. It returns separate teacher-review-ready and blocked collections; the audit always reports `publishable: false`.
- This is a provenance/integrity check, not semantic entailment, subject-expert approval, server authorization, or publication. It is not yet wired to the lesson-factory server workflow because the current authoring flow remains browser-local.
- Added 12 focused test declarations across source matching, answer/distractor integrity, citations, OCR, duplicate detection, table evidence and orchestration. Tests are authored but not executed in this environment.


## Balanced assessment blueprint engine added

- Added `assessment-blueprint-engine.ts` to construct a teacher-defined assessment plan from existing approved question-bank items.
- Blueprint dimensions include exact subject/curriculum/grade/textbook-edition/lesson scope, skill and learning-objective coverage, cognitive demand, difficulty, interaction type, assessment size and source-reference reuse limits.
- The deterministic selector prioritizes unmet skill coverage, then objectives and assessment variety; it rejects invalid, draft, out-of-scope, duplicate-ID and duplicate-fingerprint records.
- If the approved bank cannot meet the blueprint, it returns a partial plan with explicit missing quotas rather than generating substitute questions.
- Original question records are preserved; every plan is marked `publishable: false`. Cognitive-demand/difficulty labels still require qualified editorial review; the selector is a heuristic, not psychometric calibration.
- Added 11 focused test declarations. They are authored but not executed.


## Assessment source-diversity control added

- Extended the assessment blueprint with `minimumDistinctSourceRefs`, defaulting to one and bounded by the requested assessment size.
- The selector now gives secondary preference to candidates that introduce a new page/section while keeping skill and objective coverage at higher priority.
- Assessment completeness now requires the configured number of distinct source references; otherwise the result is explicitly partial and reports the exact diversity shortfall.
- Removed an unused diagnostic import from the selector.
- Added 3 regression test declarations for source diversity, insufficient diversity and invalid minimums. Total blueprint-engine tests: 15 authored, not executed.


## Book Development Studio planning foundation — 27 December 2026

- Added `book-development-studio.ts`, a deterministic planning contract for whole-book intake or an inclusive selected page range (for example, one chapter or half a book).
- Validates book/curriculum/edition metadata, page inventory, duplicate/missing/failed/empty pages, per-page review state, OCR confidence, confirmed structure boundaries, lesson parent links and overlapping lesson ranges.
- Produces a lesson-by-lesson readiness queue with exact page ranges, blockers/warnings and stable generation keys so unchanged lessons can later be resumed independently.
- Rights-pending books remain review-only; restricted rights block lesson drafting. Publication is never marked ready by this planner.
- Audio is explicitly deferred and is not required for lesson content or presentation readiness. A separate Audio Factory can be added when narration production begins.
- Added 14 focused test declarations covering whole-book/range planning, missing and low-confidence pages, editorial boundaries, rights, duplicate records and stable generation keys. They are authored but have not been executed. No GitHub Actions, deployment or cloud upload was run.
- This is a pure domain planner only. The current `/admin/ingest` remains browser-local; authenticated PDF upload, private object storage, malware scanning, persistent jobs, AI book understanding, lesson generation, visual asset production and editorial UI remain future implementation work.


## Resumable Book Studio job orchestration — 27 December 2026

- Added `book-studio-job-queue.ts`, a pure state-transition engine for per-lesson production jobs generated only from lessons that pass the Book Development Studio readiness gate.
- Supports unique idempotency keys, source fingerprints, deterministic oldest-first claims, bounded worker leases, stale-worker rejection, lease recovery, bounded retry/backoff, terminal failures, cancellation and completion only after a durable result reference is supplied.
- Expired final-attempt leases are transitioned to failed instead of remaining stuck indefinitely. Queue snapshots are validated before transitions and the pure API does not mutate caller-owned snapshots.
- Added 16 focused test declarations, authored but not executed.
- This is not a persistent queue, distributed lock, authenticated worker service or AI provider integration. A production adapter still needs transactional storage/CAS, server-generated lease tokens, PDF checksum calculation, object storage, worker execution, observability and dead-letter handling.
- Audio jobs remain intentionally excluded; the future Audio Factory will have its own job type and lifecycle.


## Book Studio readiness hardening — 27 December 2026

- Invalid extraction/review states and OCR confidence values outside the normalized 0–1 range now fail closed at page level.
- Duplicate page records no longer count as successfully supplied pages.
- Whole-book drafting readiness now requires a clean book-wide issue report, so overlapping lesson boundaries or other structural defects cannot be bypassed merely because individual lesson rows look ready.
- Added 3 regression test declarations. The Book Development Studio planner now has 17 authored tests; the queue engine has 16 authored tests. None have been executed.


## Curriculum structure proposal engine

- Added a deterministic Arabic/English structural-heading proposal engine for units, chapters, lessons, sections, exercises and reviews.
- Every proposal preserves exact source page, line and heading text; candidates receive stable IDs, provisional parent links, confidence and explicit review reasons.
- OCR confidence and unreviewed source pages reduce confidence and create review issues. Duplicate headings/pages, missing structure and multiple boundaries on one physical page are surfaced.
- All candidates remain unconfirmed and non-publishable. The engine is a conservative structural heuristic, not semantic book understanding; editor approval and source-page comparison are mandatory.
- The admin ingestion prototype now displays the proposed hierarchy and source evidence and includes it in the downloadable extraction JSON.
- This remains browser-local. There is no server upload, durable source storage, authenticated review, AI semantic extraction or persisted editorial approval. Tests have been authored but not executed in this environment.


## Curriculum hierarchy and cross-book relationship foundations

- Expanded the deterministic structure proposal vocabulary to recognize parts and named topics in addition to units, chapters, lessons, sections, exercises and reviews. Parent links and page ranges remain provisional evidence, not approved curriculum truth.
- Extended the book-development planner's accepted structural parents so lessons may sit under parts, units, chapters or topics, rather than assuming only unit/chapter containers.
- Added `curriculum-relationship-map.ts`: a subject-neutral, source-locatable contract for mapping confirmed Activity Book / Workbook exercises to Student Book lessons. It considers title terms, optional extracted content, named parent context and order only as a minor supporting signal. It never matches by cross-book page adjacency.
- The relationship map surfaces suggested, ambiguous and unmatched links. All links require owner approval; unconfirmed structural nodes cannot be used; no unmatched exercise is replaced with invented practice.
- Added focused Node test files for cross-book matching and expanded structure detection. These tests have been authored but **not executed**.
- The cross-book matcher is a deterministic lexical baseline, not semantic AI. It does not yet understand diagrams, layout, synonyms, or full educational meaning. It must remain review-only until validated against representative textbooks.
- Corrected a literal escaped-newline defect in the admin ingestion structure-proposal mapping.


## Structure-aware learner catalogue and internal tool boundary

- Extended the managed registry with optional `structureNodes` for part/unit/chapter/topic/section/lesson hierarchies. Legacy `units[].lessons[]` remains valid and is used as a fallback for older registry data.
- Registry validation checks node kinds, global IDs, parent existence, parent rank, page ranges, review state and hierarchy cycles.
- The learner catalogue projects only approved, source-located lessons under their real structural ancestors. The learner can see meaningful publisher headings and their hierarchy path instead of invented generic unit labels.
- Removed the curriculum-management link and admin shortcut from the learner-facing catalogue navigation. This is a navigation separation only: **the current application has no server-side authentication/authorization layer for these admin routes**, so direct URL access is not yet secure. Do not deploy admin tools to an untrusted public environment until server-side owner authentication and authorization are implemented.
- Current registry and lesson review records are browser-local storage. They are prototypes, not shared durable owner-controlled publishing. A later release service must persist approved, versioned content on the server before it can safely serve all students.


## Publisher hierarchy, release contracts and speech preparation

- Added optional canonical `structureNodes` to the curriculum registry while preserving legacy `units[].lessons[]` imports. Supported nodes now include part, unit, chapter, topic, section, lesson, exercise and review.
- Added structural validation for node IDs, parent existence, hierarchy rank, cycles, review state and source page ranges.
- Updated the learner catalogue projection to show approved lessons under actual publisher headings, with the complete ancestor path. If the source book has only root-level lessons, the projection provides a clearly identified navigation grouping without inventing a publisher unit. When canonical structure exists but no lesson is approved, the catalogue does not fall back to potentially stale legacy units.
- Removed admin curriculum-management entry points from the public learner catalogue navigation. This does not secure direct admin URLs; server-side owner authentication and authorization are still absent.
- Added `lesson-speech-manifest.ts` to extract learner-facing text from typed lesson blocks and register supplemental feedback, hint, retry and completion lines. Answer keys are excluded. Text changes create new asset keys and stale old audio; runtime resolves approved stored assets only and otherwise uses text fallback. No TTS provider or audio factory is called.
- Added `curriculum-release-package.ts` as a future Studio-to-runtime contract. It requires a published lesson, reviewer metadata, exact source/page/edition/book-role evidence, approved source rights, human-approved activity links, and a matching speech manifest. It emits a read-only package with on-demand synthesis disabled. It does not persist or publish to a server.
- Added tests for nested curriculum projection, legacy compatibility, speech extraction and invalidation, release evidence, rights, activity links and runtime audio policy. These tests are authored but have not been executed.
- Research comparison: Khan Academy provides a clear course → unit → lesson → practice sequence and mastery feedback; Diffit supports source/document alignment and chapter-linked resources; Moodle offers teacher-controlled sequencing and branching. Rander's differentiator is preserving each publisher's actual hierarchy and tying practice back to exact source pages, with human approval before publication.


## Lesson-to-Activity Book pathway and release integrity (27 December 2026)

- Added `apps/web/src/lib/lesson-activity-pathway.ts`. It projects only explicitly approved activity links from a validated published lesson release, preserves Activity Book source ID, edition and page range, orders items by source page, resumes started/completed state, and recommends the next unfinished item.
- Empty approved activity list is represented as `no-approved-activities`; the pathway never invents replacement questions.
- Progress projection rejects malformed or duplicate progress rows, ignores rows belonging to other release IDs, and does not infer completion from opening an activity. The reducer prevents timestamp regression and only increments attempt count on a start event.
- Hardened `validateCurriculumReleasePackage`: it now rechecks lesson quality gates, source rights, exact page/edition/book-role citations, exact activity item inventory, page coverage, owner approval, speech manifest shape, runtime policy, bounded collection sizes, and the deterministic package fingerprint/release ID.
- Cross-book links now pin the exact Student Book ID and exact approved Student Book source revision ID. The Activity Book / Workbook source must declare `linkedBookId` to that Student Book. This prevents similarly named or wrong-edition source records from being silently mixed.
- Added tests for source-ordered pathway projection, no-invention empty state, next unfinished item, progress state, duplicate/malformed progress, release tampering, exact book pairing and source revision, source/page inventory and audio integrity.
- Added `docs/LESSON_ACTIVITY_PATHWAY.md` and expanded competitor research for Khan Academy, IXL, Moodle and Quizlet practice/feedback workflows.
- Important boundary: this is a deterministic engine and release contract only. There is still no learner lesson route consuming these packages, no answer submission UI, and no durable learner progress integration. Browser local storage is not a substitute for authenticated server-side progress.
- Tests are authored but have not been executed. No GitHub Actions, deployment or merge was performed.


## Assessment feedback disclosure policy added — 27 December 2026

- Added feedback-disclosure-policy.ts, a deterministic planner that separates correctness, staged hints, explanations and answer-key release.
- Feedback assets are usable only when approved and pinned to the exact assessment item, lesson, source block and ordered source citations. Mismatched assets are excluded.
- No feedback is exposed before submission. Ambiguous grading blocks automated disclosure pending teacher review. Answer keys can be disabled, released after a bounded attempt threshold, or gated on explicit teacher review.
- Latest attempt wins with stable ID tie-breaking; cross-learner, future, duplicate and unregistered attempts fail closed.
- Added 18 focused test declarations covering disclosure timing, hint progression, teacher review, source integrity and tamper detection.
- Competitive synthesis is documented in FEEDBACK_DISCLOSURE_POLICY.md: Moodle's granular quiz-review controls and Khan Academy's distinction between practice feedback and mastery evidence inform Rander's separate disclosure dimensions.
- This is a pure policy engine. It does not grade answers, authenticate users, persist attempts, render feedback, or resolve private asset IDs. Trusted server-side attempt validation, atomic hint-exposure events, teacher audit records and asset authorization remain required. Tests are authored but not executed.

- Follow-up hardening: correctness feedback can now reference a source-approved asset for the exact outcome (correct, partially correct, or incorrect); partial correctness is preserved as its own state rather than collapsed into incorrect.
- Registry ambiguity hardening: staged hints must be contiguous from stage 1; duplicate hint stages, answer keys, explanations, or same-outcome correctness assets fail closed instead of being selected arbitrarily.

## Immutable assessment response grading engine added — 27 December 2026

- Added assessment-response-grader.ts to close the gap between the existing immutable assessment attempt runtime and the existing result-release/feedback policies.
- Grades only a submitted attempt after validating both the attempt aggregate and the full immutable snapshot/final-answer digest. It scores the pinned question version, never a later mutable question-bank revision.
- Supports exact choice IDs, numeric accepted values with explicit tolerance, and approved accepted-text variants. Arabic-Indic/Persian digits and the Arabic decimal separator are normalized.
- Unit-bearing numeric keys require an explicit matching learner unit. The engine never performs unconfigured unit conversion.
- Essay, drawing, matching, ordering and manual scoring are routed to human review. A single ungraded response keeps the whole assessment provisional and withholds a final total.
- Unanswered responses are distinct from incorrect answers; malformed payloads are held for review rather than silently coerced.
- Grade evidence retains question ID/version and source references. No answer key or feedback text is returned; existing disclosure policies remain separate.
- Added 20 focused test declarations in assessment-response-grader.test.mjs and documented Moodle comparison in ASSESSMENT_RESPONSE_GRADER.md.
- This is a pure grading engine, not an authorization boundary, database transaction, teacher review UI, rubric grader or psychometric calibration. Tests are authored but not executed.

- Follow-up schema hardening: the shared question-bank validator now rejects malformed numeric unit labels and non-boolean accepted-text case-sensitivity flags. Added two regression tests to the existing question-bank suite (23 declarations currently present).
- The grader's gradedCount counts machine-scored correct/incorrect responses only; unanswered and needs-review counts remain separate.

- Result-release hardening: explicit partially-correct and pending-review states are supported alongside legacy boolean correctness. Provisional grades suppress totals, points, correctness for already-scored items, answer keys and feedback regardless of immediate display settings; pending-review may be shown without leaking the answer. A finalized payload containing unresolved manual grading is rejected.
- Added four regression tests to assessment-result-release.test.mjs for partial correctness, provisional secrecy, contradictory verdicts and unresolved-final rejection.

- Competitive research expanded: documented Khan Academy's performance-driven skill-level movement and lesson recommendations. Rander intentionally keeps item grading separate from mastery promotion/demotion; learner-skill intelligence remains responsible for interpreting independent, unaided evidence.


## Lesson teaching flow quality gate — 27 December 2026

- Added `apps/web/src/lib/lesson-teaching-flow.ts`, a subject-neutral editorial gate for the instructional narrative layered over the timed lesson presentation.
- Requires every presentation scene to have one teaching purpose; verifies source-block IDs, keeps each visual inside its beat's evidence scope, and checks that every learning objective is represented.
- Requires worked-example beats to reference a worked-example or experiment block, practice/check beats to reference an exercise block, and visual-demonstration beats to contain a visual. A recap must be last when present.
- Missing recap or comprehension-check beats are warnings, not blockers, so legitimate lesson formats are not forced into one rigid template.
- Added focused Node test declarations in `apps/web/tests/lesson-teaching-flow.test.mjs` and documentation in `docs/LESSON_TEACHING_FLOW_QUALITY_GATE.md`.
- The report always sets `publishable: false`; it does not prove semantic entailment, content correctness, teaching quality, teacher approval, or publication authorization.
- Tests, TypeScript, lint and production build have **not** been executed locally: this environment has no checked-out repository or pnpm installation. No GitHub Actions or deployment was triggered.


## Curriculum source integrity gate — 27 December 2026

- Added `apps/web/src/lib/curriculum-source-integrity.ts` to verify lesson citations against the exact registered textbook allow-list.
- Every content block must be cited; citations must resolve to a registered book and, by default, a page or section locator.
- OCR provenance must include a confidence score and meet the configurable 85% default threshold.
- Student-book citations may support conceptual blocks; activity/workbook citations are limited to exercise blocks to protect the Student Book as the conceptual authority.
- Duplicate block IDs and duplicate registered textbook IDs are blocked.
- Added focused Node tests and documented the trust boundary. Passing metadata checks do not prove semantic entailment or authorize publication.
- Local test/typecheck/lint/build execution remains outstanding; no Actions or deployment triggered.


## Competitive research refresh — 27 December 2026

- Added `docs/COMPETITIVE_RESEARCH_UPDATE_2026-12-27.md` with current source-checked findings from PhET, Amplify/Desmos, Khan Academy and recent WIRED reporting on selected Duolingo user complaints.
- Translated findings into Rander acceptance criteria: accessible and reduced-motion visuals, offline fallbacks, feedback that explains the misconception, transparent mastery recommendations, transfer evidence, healthy motivation, and strict official-curriculum provenance.
- Research is explicitly labeled as desk research; hands-on Iraqi learner/teacher usability and low-bandwidth testing remain future validation work.


## Unified lesson readiness pipeline — 27 December 2026

- Added `apps/web/src/lib/lesson-readiness-pipeline.ts` to orchestrate the existing lesson schema, source integrity, editorial quality, presentation and teaching-flow validators in one deterministic order.
- Invalid lesson schemas stop downstream checks. Optional presentation and teaching-flow packages are reported as not provided for text-only lessons; a teaching flow without its matching presentation is blocked.
- The report returns actionable gate-specific issue codes and block/source/scene references. Human review remains explicitly not-run, and the pipeline always returns `readyForOwnerApproval: false` and `publishable: false`.
- Added focused Node test declarations in `apps/web/tests/lesson-readiness-pipeline.test.mjs` and design notes in `docs/LESSON_READINESS_PIPELINE.md`.
- Test execution, TypeScript, lint and production build remain unverified locally; no GitHub Actions or deployment triggered.


## Competitive research verification — 27 December 2026

- Rechecked official PhET offline and accessibility documentation, Amplify Desmos teacher dashboard/responsive feedback documentation, and Khan Academy's 2026 mastery and Khanmigo teacher-tool help pages; added a dated evidence refresh to `docs/COMPETITIVE_RESEARCH_UPDATE_2026-12-27.md`.
- Added a clearly qualified qualitative user-complaint signal from December 2026 WIRED reporting on Duolingo; it is not treated as representative survey evidence.
- Converted these findings into Rander requirements for accessible/reduced-motion visuals, offline degradation, evidence-linked misconception feedback, revisable skill mastery, optional motivation and privacy-conscious class insights.


## Explainable learner modeling — 27 December 2026

- Added `apps/web/src/lib/learner-skill-model.ts`: evidence-first skill state estimation, transparent weighted evidence, separate assisted/independent attempts, conservative mastery criteria requiring delayed retrieval and transfer, review scheduling, explainable next actions, and teacher-approved misconception taxonomy allowlisting.
- Added `apps/web/src/lib/learner-assessment-adapter.ts`: only finalizable assessments with valid lesson source traceability and explicit teacher-reviewed criterion-to-skill mappings can become learner evidence. It requires exact lesson block references.
- Added `apps/web/src/lib/learner-path-planner.ts`: prerequisite-aware skill planning, prerequisite cycle/unknown-node checks, blocked downstream skills, and transparent recommendation ranking.
- Added focused Node test files for all three modules and documentation under `docs/LEARNER_*.md`.
- Refreshed competitive research using Khan Academy's mastery documentation, Duolingo's adaptive learning and half-life regression research (including a 2026 explainability paper), and OECD Digital Education Outlook 2026.
- **Not integrated into production attempt persistence, curriculum skill graph, student dashboard or teacher dashboard.** The current weighted estimate is a transparent heuristic, not a calibrated probability. Mastery thresholds and review intervals require longitudinal validation with Iraqi learners.
- Tests have been authored but not executed locally. No GitHub Actions, CI run, merge or deployment was triggered.


## Learner path hardening and course progress summary — 27 December 2026

- Hardened `apps/web/src/lib/learner-path-planner.ts`: cyclic prerequisite graphs, duplicate skill definitions, duplicate assessment snapshots, unknown prerequisite IDs and invalid assessment levels now fail closed instead of yielding unsafe recommendations. Skill nodes must carry unique curriculum source block IDs.
- Added `apps/web/src/lib/learner-progress-summary.ts`: a deterministic course progress projection that calculates Proficient/Mastered coverage against the full curriculum skill inventory, keeps unattempted and unverified skills distinct, reports due reviews, and rejects ambiguous duplicate snapshots from mastery totals.
- Added focused tests for both modules, including cycles, duplicate snapshots, missing source blocks, full-curriculum denominators and empty courses.
- Updated competitive research with Khan Academy's 2026 learner dashboard, mastery reversibility, readiness checks, and Duolingo's published longitudinal spaced-repetition research. These are design references, not evidence that Rander's thresholds are calibrated.
- **Not integrated:** no persistent event ledger, authentication, production dashboard or live curriculum skill registry is connected yet. The progress summary consumes trusted snapshots supplied by its caller.
- Tests are authored but not executed locally. No GitHub Actions, CI run, merge or deployment was triggered.


## Immutable learner evidence ledger — 27 December 2026

- Added `apps/web/src/lib/learner-evidence-ledger.ts`: immutable append-only event snapshots, strict event shape and timestamp checks, exact replay idempotency, conflicting event-ID rejection, chronological ordering, and a configurable ledger bound.
- Added Node tests for valid append, immutable snapshots, exact replay, conflicting identity, future timestamps, missing source references, chronological order, capacity handling and replay at capacity.
- Added `docs/LEARNER_EVIDENCE_LEDGER.md` and indexed the module in README.
- **Persistence is not implemented:** this is a pure ledger primitive, not IndexedDB, a database, or cross-device sync. Production must enforce a transactional unique key, authenticated learner identity, server-derived timestamps and data retention/deletion controls.
- Tests are authored but not executed locally. No GitHub Actions, CI run, merge or deployment was triggered.


## Long-term learner evidence integration — 27 December 2026

- Extended the adaptive attempt and progress-ledger contracts with optional, explicit `learningMode` (`retrieval`, `practice`, `transfer`), response time and self-confidence metadata. Values are validated and preserved through the adaptive ledger projection.
- Integrated the existing explainable `assessLearnerSkill` model into `learner-skill-intelligence.ts`. It now exposes a separate long-term mastery assessment when evidence is sufficient; it does not replace the existing distinct-question dashboard status.
- The integration fails closed if any attempt lacks authored learning-mode metadata, a teacher review is unresolved, or fewer than two distinct independently correct approved questions exist. Legacy events are not retroactively classified.
- Fixed a review-state integrity gap: a later student answer can no longer silently clear an earlier unresolved teacher-review event. Only a teacher decision resolves it.
- Added tests for metadata validation/projection, long-term retrieval and transfer evidence, legacy-event handling, repeated-question diversity and unresolved-review persistence.
- **Not yet connected:** no authenticated server persistence, database transaction adapter, student UI dashboard integration or teacher dashboard integration was added in this slice. The pure event reducer and intelligence projection still require a trusted application caller.
- Tests were authored but not executed locally. No GitHub Actions, CI run, merge or deployment was triggered.


## Student progress projection integration — 27 December 2026

- Extended the existing local `LearningAttempt` contract with optional explicit `learningMode` and exact `sourceBlockIds`; validation rejects malformed or duplicate source IDs and unsupported activity modes while preserving backward compatibility for existing records.
- The actual `buildLearningProgressOverview` projection now exposes a separate long-term mastery assessment per skill using the shared explainable learner model. It requires authored learning mode, exact source blocks, no pending review, and at least two distinct independently correct exercise IDs.
- Existing mastery policy and local dashboard status are unchanged. Legacy records remain usable but cannot be treated as delayed retrieval or transfer without explicit metadata.
- Added projection tests for long-term mastery, delayed retrieval, transfer, and safe handling of legacy records.
- This remains a device-local projection over local attempts. Server-side durable storage, authenticated identity, teacher dashboard, and visual display of the new long-term assessment are not implemented in this slice.

## Finalized assessment-to-ledger bridge

- Added `apps/web/src/lib/assessment-ledger-bridge.ts` to connect the existing assessment finalization/source-traceability gate to the append-only learning progress ledger.
- Only finalized feedback can be recorded. Every criterion must cite at least one exact block ID from the lesson; book/page citations alone are not accepted as learner mastery evidence.
- The bridge carries explicit activity-authored learning mode, assistance, response time, and learner self-confidence into the ledger without inferring them from the answer.
- Ledger scope is checked against learner, lesson, and content scope. The attempt ID is used as the event ID; identical retries preserve the original sequence and conflicting reuse is rejected.
- Added `apps/web/tests/assessment-ledger-bridge.test.mjs` and `docs/ASSESSMENT_LEDGER_BRIDGE.md`.
- This is a pure domain integration, not a production persistence/authentication layer. Server-derived identity/time, approved-activity verification, transactional append, and database uniqueness constraints are still required.
- The new tests have been authored but not executed. No CI, GitHub Actions, deployment, or merge was run.

## Approved activity provenance and teacher class insights — 27 December 2026

- Strengthened `apps/web/src/lib/assessment-ledger-bridge.ts`: assessment evidence now requires an approved/published lesson, a server-loaded approved activity blueprint, an item present in that blueprint, exact exercise-block and learning-mode agreement, and every criterion linked to the selected exercise block.
- Added `ApprovedAssessmentActivityBlueprint` as an explicit contract. The bridge validates the approval identity/time and blueprint structure, but it is not a cryptographic trust boundary; production must load this object server-side and authorize the learner.
- Added `apps/web/src/lib/teacher-class-insights.ts`: aggregates learner skill reports by skill, isolates official curriculum from learner uploads, applies minimum cohort and concern-ratio thresholds, and keeps unresolved teacher review separate from class-wide practice concerns.
- Duplicate learner reports are excluded rather than resolved by arbitrary ordering. Small cohorts remain `insufficient-cohort`; class patterns do not rewrite learner mastery or generate new questions.
- Added `apps/web/tests/teacher-class-insights.test.mjs` and expanded `apps/web/tests/assessment-ledger-bridge.test.mjs`.
- Added `docs/TEACHER_CLASS_INSIGHTS.md`; expanded `docs/ASSESSMENT_LEDGER_BRIDGE.md` and the competitive research update.
- Competitor review covered Khan Academy teacher class/individual reporting and interim assessment reporting, plus Google Classroom class insights and practice-set workflows. Sources are recorded in `docs/COMPETITIVE_RESEARCH_UPDATE_2026-12-27.md`.
- New and expanded tests are authored but not executed. No GitHub Actions, CI, deployment or merge was run.
- Remaining production blockers: authenticated class roster authorization, server-authoritative blueprint retrieval, transactional durable ledger writes with uniqueness/optimistic concurrency, and teacher/student UI integration.

### Class-insight validation hardening

- Class aggregation now requires the expected learner-skill-intelligence schema version and verifies that each skill key matches its subject/curriculum/edition/skill identity tuple.
- Rejects invalid skill statuses, duplicate or blank source block IDs, negative/fractional evidence counters, and conflicting metadata for the same skill key.
- Added tests for schema-version mismatch, identity-key mismatch and malformed evidence counters.
- These safeguards reduce accidental or malformed aggregation; they do not replace server-side authorization or provenance of the learner reports.

## Lesson presentation experience refinement

- Improved the reusable lesson presentation player with selectable playback speeds (0.75×, 1×, 1.25×, 1.5×), restart, explicit current-scene position, and a learner-facing full/reduced motion override.
- The operating-system reduced-motion preference remains the default unless the learner overrides it in the current player instance.
- Added responsive styling for the new controls, immersive fullscreen mode, and keyboard playback shortcuts (Space, arrows, Home, End). Scene changes are announced without continuously announcing the frame-by-frame progress percentage. The teacher presentation editor continues to preview this same player component.
- This is not yet a published student lesson route. The player is reusable and currently available in the teacher draft preview; lesson delivery from an authenticated server catalogue, saved student playback position, and production performance testing remain unimplemented.
- Motion should communicate a pedagogical event, not decorate the interface. All essential content must remain available in reduced-motion mode.
## Presentation navigation and rendering refinement

- Added an accessible, horizontally scrollable scene navigator with scene titles, current/completed/upcoming states, and direct jump-to-scene behavior. Selecting a scene pauses playback to avoid unexpected continuation while the learner inspects a chosen section.
- Optimized visual state lookup in each scene by indexing state by element ID instead of repeatedly scanning the state array for every rendered visual.
- The navigator only traverses the existing validated scene order; it does not generate or alter curriculum content.
- Browser/device testing and automated component-level verification remain outstanding.
## Assessment privacy hardening

- Learner attempt projection now strips choice-level feedback as well as the scoring object. Choice feedback can disclose the correct answer or eliminate distractors before the result-release window.
- Immutable attempt snapshots retain review metadata; only the learner-facing projection removes it, so authorized post-attempt review can still use the stored information.
- Added a regression test covering both hidden answer keys and hidden choice-level feedback, including confirmation that the original immutable snapshot remains unchanged.
- This is data minimization in a pure projection helper, not a server authorization boundary. Server-side learner ownership checks and result-release enforcement remain mandatory.


## Recursive assessment learner-projection privacy — 27 December 2026

- Expanded `projectLearnerAttemptView` from a narrow scoring/choice-feedback filter to recursive removal of answer-bearing and policy-controlled metadata across nested question objects.
- Redacts common forms of correct/accepted/model answers, solutions, answer explanations, general/specific feedback, grading/scoring metadata, rubrics, marks/points, response-processing rules, and embedded hint assets.
- Preserves ordinary prompt text, choice labels, unrelated display metadata, and the immutable source snapshot for authorized review.
- Added a regression case with nested metadata, multiple key naming conventions, and checks that legitimate prompt/display fields remain available.
- This is defense-in-depth only. It does not implement authenticated learner ownership, server-side disclosure-policy execution, or trusted post-submission asset resolution.
- The new test has been authored but not executed. No GitHub Actions, CI, deployment, or merge was triggered.


## Exercise-to-learning-evidence provenance handoff — 27 December 2026

- Extended the subject-neutral exercise block with optional authored `learningMode` (`retrieval`, `practice`, `transfer`) and exact `evidenceBlockIds`. Legacy exercises remain valid but cannot claim long-term learning-mode evidence without both fields.
- Strengthened lesson validation: the two metadata fields must appear together; evidence IDs must be unique, non-empty, resolve to other blocks in the same lesson, and never point back to the exercise itself.
- `exercise-runtime` now carries authored learning mode and exact lesson block IDs into `LearningAttempt.sourceBlockIds` and criterion source references, while retaining book/page citations separately.
- Added `buildApprovedAssessmentActivityBlueprint` to derive the approved activity allow-list from a reviewed/published lesson. It requires reviewer identity/time and valid lesson evidence, and never invents a learning mode for legacy activities.
- The assessment ledger bridge now requires each criterion to cite both its approved exercise block and a distinct taught-content block.
- Exercise submission now binds returned feedback to the same stable attempt ID as the learning attempt, enabling a consistent idempotency key for a later trusted result/ledger handoff.
- Added regression tests for evidence propagation, legacy behavior, blueprint generation/rejection, stable attempt IDs, and the distinction between exercise identity and taught-content evidence.
- **Not yet production-integrated:** the browser UI still writes through the localStorage adapter; no authenticated server attempt endpoint, transactional database persistence, server-loaded approval store, or full UI-to-ledger orchestration exists. Client-provided approval metadata is not trusted.
- Tests were authored but not executed locally. No GitHub Actions, CI, deployment, or merge was triggered.


## Learner exercise interaction hardening — 27 December 2026

- The learner exercise card now locks answer inputs after submission so the recorded response cannot be edited in place.
- Added an explicit new-attempt action; the next submission receives a fresh UUID and is stored as a distinct attempt rather than silently overwriting the previous one.
- Added a temporary review marker with aria-pressed, visible focus treatment, and reduced-motion support. The marker is page-local UI state and is not represented as synchronized/persisted data.
- Updated learner-facing save copy to distinguish device-local storage from account synchronization. No cloud-save claim is made.
- Confirmed the current Next.js configuration uses output: export. An authenticated server API route cannot be added safely without first changing the hosting/runtime architecture; the existing IndexedDB outbox and sync transport remain unconnected primitives.
- The local practice component receives the exercise object and its deterministic answer key in the browser. This is acceptable only for formative/local practice; it is not a secure exam delivery path. Secure exams still require server-side answer-key isolation, authenticated learner ownership, transactionally persisted revisions, and server-enforced disclosure.
- Component-level browser testing and local package tests have not been run in this environment. No GitHub Actions, CI, deployment, or merge was triggered.

- Added a synchronous submission guard so rapid repeated clicks cannot create duplicate attempts before React commits the disabled state; retry resets the guard only after the user explicitly starts a new attempt.


## Cross-tab assessment outbox coordination — 27 December 2026

- Added an atomic IndexedDB read/write transaction that leases only the oldest pending command for an attempt. Separate tabs sharing the same origin/database cannot both claim the queue head while its lease is active.
- Added bounded lease durations and automatic reclamation after expiry, so a closed/crashed tab does not permanently block local synchronization.
- Sync now claims before dispatch, passes lease ownership through retry/conflict/acknowledgement operations, and reports a distinct busy state when another tab owns the queue head.
- Acknowledgement is rejected when the caller does not own the active lease. Retry/conflict handling cannot clear another tab's lease.
- Added regression tests for concurrent claims, expired-lease recovery, wrong-owner acknowledgement, and two simultaneous flush workers.
- The lease is local coordination, not a distributed lock or security boundary. A slow request may outlive its lease; the server must still enforce idempotency keys, attempt ownership, immutable command receipts, and optimistic revision checks. No authenticated server transport has been connected.
- Tests were authored but not executed locally. No GitHub Actions, CI, deployment, or merge was triggered.

- Added a dedicated architecture contract at docs/ASSESSMENT_SERVER_PERSISTENCE_CONTRACT.md covering trusted server-side attempt creation, authenticated ownership, atomic idempotent command commits, immutable snapshots, disclosure policy, result release, and production acceptance tests. It is a specification only; the backend remains unimplemented.


## Assessment command integrity and JSON boundary hardening — 27 December 2026

- Replaced the assessment runtime's short custom checksum with a deterministic SHA-256 digest using a versioned domain separator for command receipts and frozen-answer consistency checks.
- Tightened both the attempt runtime and IndexedDB outbox JSON validators: reject Date/Map/class instances, sparse arrays, accessor properties, symbol/non-enumerable properties, non-finite numbers, and unsupported object prototypes instead of silently canonicalizing them.
- Added regression tests for malformed host objects, sparse arrays, accessor-backed payloads, and 64-character SHA-256 receipts.
- Attempt creation also rejects sparse or duplicate question entries in an immutable assessment snapshot; database migration 0003 requires the runtime's embedded snapshot key and payload to match the immutable snapshot column.
- SHA-256 in the browser aggregate is an integrity/idempotency aid only. It does not authenticate a learner, protect a client-held answer key, or replace server-side digest recomputation and atomic persistence.
- These tests were authored but not executed in this environment. No GitHub Actions, CI, deployment, or merge was triggered.


## Assessment database migration rollout safety — 27 December 2026

- Changed migration 0003 integrity checks to PostgreSQL `NOT VALID` constraints. New/updated rows are checked immediately, while existing rows are not forced through an unplanned full-table validation during migration.
- Added migration regression assertions for the deferred validation contract.
- Added read-only preflight queries and separate `VALIDATE CONSTRAINT` instructions to the server persistence contract.
- Legacy digests must not be converted by hashing their old digest strings; recompute from original canonical payload under a versioned scheme or preserve them as explicitly versioned legacy records.
- Migration remains unapplied. No database credentials or live database connection are configured in this repository workflow.


## Assessment outbox lease-handoff hardening — 27 December 2026

- The sync adapter now handles a lease being reclaimed by another tab while a request is in flight. A late acknowledgement or retry/conflict mutation no longer crashes the flush or overwrites the new owner's state; it returns busy and leaves the queue intact.
- Added regression coverage for lease reclamation during a successful-but-late response and during a failed network request. Both cases assert that later commands are not sent and the new lease owner remains intact.
- The transport still requires server idempotency because two tabs may have already sent the same command before one observes lease loss.
- No authenticated HTTP transport or live server endpoint is connected. The component-level learning exercise continues to state local-only persistence honestly.


## Latest verification boundary — 27 December 2026

- Added tests for outbox lease reclamation during in-flight successful and failed requests, and for the exact PostgreSQL NOT VALID migration contract.
- Reviewed the migration/test file contents after writing and checked the migration regex assertions against the SQL text. This is source-level inspection only, not execution of the Node test suite or PostgreSQL.
- The assessment sync adapter is still not wired into LearningExercise or an authenticated HTTP API. Do not present the new busy handling as cloud sync.
- Full local Node tests, TypeScript typecheck, ESLint, build, and PostgreSQL migration execution remain unverified in this session.


## Multi-question navigation foundation — 27 December 2026

- Added assessment-attempt-navigation.ts, a pure navigation model derived from immutable question order and current answer/review state.
- Supports free and sequential navigation, current/previous/next state, answered/unanswered/flagged/visited counts, and final review identifiers.
- Review flags are advisory reminders, not a hard submission lock; unanswered items remain visible in the final review summary.
- Added assessment-attempt-navigation.test.mjs with regression cases for empty values, numeric zero, boolean false, duplicate/sparse/out-of-order questions, hostile accessor-backed data, sequential rules, and final review.
- This is a reusable domain foundation, not yet wired to a student multi-question screen or persistent review-flag commands. Local tests and typecheck have not been executed in this session.


## Resumable assessment navigation — 27 December 2026

- Extended assessment-attempt-navigation.ts with portable navigation checkpoints bound to attempt ID, immutable snapshot digest, and runtime revision.
- Added restore validation that rejects cross-attempt/cross-snapshot checkpoints, future revisions, invalid timestamps, malformed/sparse lists, and accessor-backed fields.
- Added immutable learner state transitions for question visits and review-flag toggles, including strict sequential navigation rules.
- Answer status now evaluates nested structured drafts recursively; zero and false remain valid answers while empty strings, nulls, and empty nested structures remain unanswered. Unknown question IDs and unsafe answer payloads are rejected.
- Expanded assessment-attempt-navigation.test.mjs for checkpoint round-trips, stale/mismatched checkpoint rejection, malformed state, and transition immutability.
- Not yet integrated into a React student attempt screen, IndexedDB persistence, or trusted API. A checkpoint is view-state only and is not evidence of server persistence or deadline authority.
- Tests/typecheck/build have not been executed in this session; GitHub Actions were not run.


## Claim-level evidence policy audit added — 27 December 2026

- Added `apps/web/src/lib/curriculum-claim-evidence.ts`, a deterministic audit contract for atomic curriculum claims and their evidence records.
- Checks source allow-list membership, source role, Student Book versus Activity Book conceptual boundaries, page/section locators, precise text/visual evidence spans, OCR confidence, duplicate claim IDs, and explicit evidence relation outcomes.
- Explicitly distinguishes metadata readiness for semantic review from semantic verification: a passing report always has `semanticallyVerified: false` and `publishable: false`.
- Added adversarial unit-test declarations in `apps/web/tests/curriculum-claim-evidence.test.mjs` for out-of-scope sources, missing spans, wrong book role, external references, weak/unknown OCR, unsupported/contradicted/ambiguous evidence, and duplicate IDs.
- This is a deterministic evidence-policy layer, not an LLM entailment verifier, not connected to lesson generation/readiness orchestration yet, and not production publication authorization.
- Tests, typecheck, lint and build have not been executed in this environment. Do not report them as passing.


## Curriculum evidence and question-output hardening

- Added a shared numeral policy at `apps/web/src/lib/numeral-policy.ts`: newly authored learner-facing text is normalized to ASCII digits, while verbatim textbook evidence excerpts remain unchanged.
- Applied numeral normalization to generated question prompts, answer keys, choices, and explanations. Source evidence excerpts are deliberately preserved byte-for-byte.
- Hardened question generation against malformed top-level input and malformed numeric limits; OCR confidence outside the normalized 0–1 range is blocked.
- Hardened claim/evidence metadata auditing to reject unknown extraction methods and invalid OCR confidence values, fail closed when audit options/source allow-lists are missing, and count malformed/duplicate blocked claim records more accurately.
- Added regression tests for numeral conversion, source-evidence fidelity, OCR confidence boundaries, malformed input, and blocked-record counts.
- These checks are authored in the repository but have **not** been executed in this session. Typecheck, lint, test suite, and production build remain unverified. No GitHub Actions workflow was run or restarted.


- Extended the shared ASCII-digit presentation policy into the lesson presentation player: scene text, formulas, tables, chart labels/values, geometry labels, narration captions, source page labels, timeline labels, playback timestamps, progress percentages, and scene navigation are normalized at render time. Stored lesson/source records are not rewritten.


## Adaptive practice plan integrity hardening — 29 December 2026

- The adaptive practice sequence safety check now recomputes the complete deterministic plan from its original input and compares the complete result, rather than checking only that selected item IDs still point to approved lesson items.
- This detects post-planning changes to priority, due timestamps, recovery reasons, selection order, excluded-item counts, issues, and spacing-policy metadata.
- Added regression tests for tampered priority, due dates/recovery reasons, reordered selections, and altered queue metadata.
- The planner continues to select only approved questions from the exact lesson, applies recovery cooldowns, prioritizes overdue retrieval before new items, and caps each sequence. Its intervals remain transparent heuristics, not a calibrated forgetting model.
- Tests were added but have not been executed in this environment. Typecheck, lint and build remain unverified; GitHub Actions were not invoked.


## Adaptive remediation plan integrity hardening — 29 December 2026

- Replaced the remediation-plan safety check's partial item/provenance inspection with deterministic full-plan recomputation from the original trusted input.
- A plan is rejected if any output is altered after creation, including teaching action, skill role/title, asset/check title, citations, order, status, summary counters, warnings, or teacher-review instructions.
- Added regression tests for tampered actions, roles, labels, citations, plan status, counters, issue list, step order, and teacher-review instructions.
- The planner still selects only approved/published remediation assets and independent checks that match the selected graph, textbook edition, lesson and source-block lineage. It does not generate new curriculum content.
- Tests have been added but not executed in this environment. Typecheck, lint and build remain unverified; GitHub Actions were not invoked.


## Learner skill dashboard mastery consistency — 29 December 2026

- Corrected a misleading status boundary in `learner-skill-intelligence.ts`: two distinct correct answers no longer automatically produce the learner-facing `demonstrated` status.
- The dashboard now derives demonstration from the stricter learner-skill model's explicit learning-mode evidence and repeated independent-performance threshold (`proficient` or `mastered`). Legacy attempts without learning-mode metadata remain `emerging`, rather than being presented as established mastery.
- A recent independent failure surfaced by the learner model now routes the skill back to practice even if a later retry on the same item was correct; an unresolved teacher review still has highest precedence.
- Updated regression coverage for insufficient evidence, valid repeated independent evidence, and a corrected answer that must not conceal a recent failure.
- This is a consistency correction between the dashboard summary and the underlying mastery model; it does not change the mastery algorithm or create new assessment content.
- Tests have been added but have not been executed in this environment. Typecheck, lint and build remain unverified; GitHub Actions were not invoked.


## Deterministic exercise grading boundary hardening — 29 December 2026

- Hardened the exported numeric exercise grader so it independently validates `numericTolerance` before using it, rather than assuming every caller passed through lesson validation.
- Negative, non-finite, and over-limit tolerances now produce `needs-review` with `invalid-numeric-tolerance`; they can no longer silently force every answer wrong or make an unbounded range appear correct.
- Added regression coverage for negative, infinite, NaN and above-policy tolerances while retaining the existing valid tolerance behavior.
- This is a second defensive boundary: lesson validation still checks authored content, while runtime grading now protects itself when invoked directly with malformed data.
- Tests have been added but have not been executed in this environment. Typecheck, lint and build remain unverified; GitHub Actions were not invoked.

## Assessment numeric tolerance boundary hardening — 29 December 2026

- Hardened `question-bank.ts`: numeric scoring metadata now rejects non-finite, negative and above-policy tolerances (> 1,000,000), preventing malformed authored question records from reaching deterministic assessment grading.
- Extended `question-bank.test.mjs` with negative, Infinity, NaN, over-limit and exact-limit regression cases.
- This complements the earlier exported exercise-runtime guard; both authoring validation and runtime boundaries now enforce the same upper limit.
- Changes committed directly to `main`. Tests were authored but not executed in this environment; typecheck/build and browser integration were not run. No GitHub Actions workflow or deployment was triggered.

## Scientific unit symbol grading — 29 December 2026

- Fixed a correctness defect in `assessment-response-grader.ts`: unit labels were compared using a general text normalizer that lowercases text, potentially treating case-distinct SI symbols as equivalent (for example, `Pa` and `pA`).
- Added a dedicated unit normalizer that preserves case while applying Unicode compatibility and whitespace/directional-control normalization.
- Added a regression test for exact and case-mismatched symbols. Tests remain authored but unexecuted; no typecheck/build, Actions run or deployment was performed.

## Diagram polygon geometry safety — 29 December 2026

- Added one canonical `isSimpleDiagramPolygon` validator in the textbook diagram teaching engine and reused it at both direct compilation and vision extraction boundaries.
- It rejects repeated vertices, zero-length edges, adjacent collinear backtracking/overlap, zero-area polygons and non-adjacent segment intersections. Valid simple polygons remain accepted.
- Added regression coverage for malformed shapes in direct diagram inspection and for a self-intersecting nonzero-area vision proposal; the pipeline test asserts that independent semantic verification is not called for invalid geometry.
- This closes a gap where coordinate-bounded polygons could pass the earlier shape check despite being visually ambiguous or geometrically invalid.
- Tests are authored but have not been executed here. No typecheck/build, GitHub Actions run or deployment was performed.

## Diagram OCR confidence and resource-boundary hardening — 29 December 2026

- Corrected OCR confidence aggregation: a line is now unknown if any of its words has missing or invalid confidence; known word scores are averaged only when every word is valid.
- Page confidence is now the weakest line, and remains unknown if any line is unknown. A strong paragraph can no longer hide a weak diagram-label line through page-wide averaging.
- Added tests for missing per-word confidence and weakest-line page confidence.
- Added extraction limits before expensive provider work: at most 500 selected lesson blocks, 20,000 OCR word boxes and 100,000 pixels per page dimension. Oversized input is rejected before vision or semantic providers are called.
- Regression tests are authored but unexecuted in this environment. No typecheck/build, Actions run or deployment was performed.

## Assessment feedback source-evidence gate — 29 December 2026

- Strengthened `assessment-feedback.ts`: every criterion must now carry at least one source reference before an assessment can be automatically finalized. A criterion without a source link produces `missing-source-reference` and routes the result to human review.
- This closes a gap between the source-traceability helper and the standalone feedback finalization API: previously, a structurally valid, high-confidence criterion with no source reference could pass `canAutoFinalizeAssessmentFeedback` if callers did not also invoke lesson traceability.
- Updated regression fixtures so successful worked-solution and mixed-evidence cases carry source links, and added an explicit missing-reference rejection test.
- The feedback gate checks that a reference exists; `canFinalizeAssessmentAgainstLesson` remains responsible for resolving each reference against the exact lesson. Tests have not been executed; typecheck/build remain unverified. No GitHub Actions or deployment was triggered.

## Learner diagnosis provenance and scaffold boundary — 29 December 2026

- Confirmed learner-error diagnoses now require every evidence record to include a source reference. Missing source lineage produces `missing-source-reference` and blocks automatic intervention assignment.
- This complements (but does not replace) lesson-aware source resolution: the calling integration must still verify the reference against the exact selected lesson and edition.
- Hardened the exported `getNextScaffoldLevel` runtime boundary. Invalid levels and malformed correctness/independence flags now fail to the maximum hint level rather than returning an out-of-contract value or accidentally withdrawing support.
- Added regression tests for missing source references, out-of-range/NaN levels, malformed flags and null direct callers.
- Tests are authored but not executed in this environment. Typecheck/build remain unverified. No GitHub Actions or deployment was triggered.

## Lesson-aware learner diagnosis provenance — 29 December 2026

- Added `apps/web/src/lib/learner-diagnosis-source-traceability.ts` to resolve learner-error evidence against the exact approved lesson supplied by the orchestration layer.
- Stable lesson-block IDs, cited source IDs and exact page references are accepted; references not present in that lesson are rejected, even if they are well-formed strings.
- Confirmed diagnoses with missing source references are blocked. Added `canAutoAssignInterventionAgainstLesson` as the lesson-aware gate; the lower-level diagnosis gate remains a structural check and must not be mistaken for lesson provenance validation.
- Tentative diagnoses may still ask a clarifying question without a source reference, but this does not confirm a misconception or authorize targeted remedial practice.
- Added regression tests for block/source/page references, cross-lesson references, missing references, malformed inputs and tentative clarification.
- Tests are authored but have not been executed in this environment. Typecheck/build remain unverified. No GitHub Actions or deployment was triggered.

## Scientific unit identity in question-bank deduplication — 29 December 2026

- Fixed a second unit-case defect in `question-bank.ts`: the numeric question fingerprint previously reused a lower-casing text normalizer for unit symbols, so distinct units such as `Pa` and `pA` could be grouped as duplicate content.
- Added a dedicated Unicode/whitespace normalizer that preserves SI symbol case, matching the grading rule already enforced by `assessment-response-grader.ts`.
- Added regression tests proving case-distinct symbols produce different fingerprints while harmless surrounding whitespace does not.
- Tests are authored but have not been executed in this environment. Typecheck/build remain unverified. No GitHub Actions or deployment was triggered.

## Scaffolded learner error recovery loop — 29 December 2026

- Added `apps/web/src/lib/scaffolded-error-recovery-engine.ts`, a subject-neutral state machine that turns an eligible diagnosis into a bounded correction loop: clarification (when tentative), reflection, graduated hint, retry, independent retry, and spaced-check handoff.
- The plan carries only evidence IDs and source references already validated against the exact selected lesson. It creates no new questions, examples, or curriculum facts.
- Hints are bounded by the intervention's configured maximum. A correct assisted attempt is tracked separately and cannot reduce hint level or count as independent evidence.
- A correct independent retry closes the immediate recovery loop only as `ready-for-spaced-check`; it explicitly does not declare mastery. A failed retry at the hint ceiling routes to teacher review.
- Runtime guards reject malformed/tampered plans and invalid events; closed plans cannot be advanced.
- Added 8 regression tests for lesson provenance, tentative clarification, assisted-vs-independent success, hint ceilings, closure, and malformed/tampered inputs.
- The engine is a reusable domain module; no learner-facing UI or orchestration call site has yet been connected. Tests are authored but not executed; typecheck/build remain unverified. No GitHub Actions or deployment was triggered.


## Worked-solution assessment engine — December 29, 2026

- Added a subject-neutral worked-solution contract separating final-answer evaluation from reasoning-path evaluation.
- Candidate methods are assessed independently: a valid alternative path is not rejected because it differs from the canonical step order, and a flawed alternative does not cancel a separately valid path.
- Each step and path requires source references resolved against the exact lesson; step dependencies must point backward within the same path and indexes must be contiguous.
- Ambiguous steps, unsupported references, inconsistent path status, and final-answer/reasoning conflicts require human review. Partial credit remains provisional.
- Answer-only assessments do not require reasoning paths.
- Validation-basis metadata distinguishes lesson-explicit, teacher-approved alternative, and subject-validator paths, but does not itself prove correctness.
- Added regression coverage for alternate methods, mixed valid/invalid paths, partial credit, ambiguity, source mismatch, dependency/order validation, answer-only mode, and answer/reasoning conflicts.
- This is a structural/source-lineage gate, not a symbolic solver or validated AI grader. Subject-specific deterministic adapters, OCR confidence integration, teacher-labelled accuracy evaluation, and local execution of tests/typecheck remain outstanding.

- Worked-solution assessment now blocks OCR-backed evidence with missing/<85% confidence or without a structured teacher-review trace (session, revision, source page, and region IDs). Confidence alone is not proof of transcription correctness.
- Added regression coverage for low-confidence OCR, unreviewed OCR, and teacher-reviewed high-confidence OCR.

- The scaffolded recovery loop now starts with a clarification stage for confirmed as well as tentative diagnoses. A learner restatement and at least one matching lesson source reference are required before the system can offer hints or retry steps; missing, unresolved, or untraceable clarification escalates to teacher review.
- Updated recovery tests for the new clarification-first event contract. Tests are committed but have not been executed locally.

- Integrated the existing authoritative `curriculum-ocr-review-gate` into worked-solution assessment. The caller must supply the actual OCR review sessions; the gate verifies confirmation, exact revision, page reference, region identity, and exclusions. Merely attaching `ocrReview` metadata is no longer sufficient. Confidence below 0.85 is separately blocked.

- Fixed the worked-solution citation index so block IDs, source IDs, and exact page references resolve to their original citation records; this restores the helper used by the OCR confidence and provenance checks.
- Threaded the real OCR review-session ledger through decideWorkedSolutionAssessment. Missing review-session input now fails closed for OCR-backed evidence; teacher-reviewed OCR remains eligible only when the exact session is supplied.
- Added regression coverage for missing-ledger rejection and successful ledger propagation. The caller contract remains a prototype boundary; no production call sites currently integrate this assessment engine.


## Source-grounded assessment orchestration — 29 December 2026

- Added `apps/web/src/lib/source-grounded-assessment-service.ts` as an orchestration boundary around immutable submitted-attempt grading.
- The service checks that every pinned question belongs to the exact selected lesson, subject, curriculum and grade, and that every graded question has source references resolving to that lesson. It refuses to expose any score if question identity/context mismatches, a source points to another book/lesson, a source is missing, or the lesson is not approved/published.
- OCR-backed question evidence is passed through the existing authoritative curriculum OCR review gate using the caller-supplied real review-session ledger. Missing, stale, mismatched, excluded, or unconfirmed OCR evidence blocks the grade; low or missing OCR confidence is independently blocked.
- Added `apps/web/tests/source-grounded-assessment-service.test.mjs` for valid source-linked grading, foreign source rejection, unapproved lesson rejection, missing OCR ledger, successful exact teacher-confirmed OCR provenance, tampered immutable snapshots, and a same-page/different-lesson identity mismatch.
- This creates a reusable orchestration API, but repository search has not identified a production student-submission UI/server call site using it. Trusted server persistence, identity/authorization, and delivery integration remain required. Tests and typecheck have not been executed locally; no GitHub Actions or deployment was triggered.


## Lesson-verified adaptive practice orchestration — 29 December 2026

- Added `apps/web/src/lib/source-grounded-adaptive-practice-service.ts` as a source-lineage gate around the deterministic adaptive practice selector.
- Every approved candidate scheduled for the selected lesson must point to an actual block in that lesson and every citation key must resolve to that block's source ID or exact page reference. A fabricated citation string, foreign block, wrong lesson ID, malformed item, or unapproved lesson blocks plan delivery.
- The existing selector remains responsible for recovery cooldowns, spaced retrieval, workload caps, skill balancing, source-block diversification and deterministic plan verification. The new service does not generate questions.
- Added `apps/web/tests/source-grounded-adaptive-practice-service.test.mjs` with 9 regression cases, including positive selection, foreign citation/block rejection, lesson mismatch, draft lesson, draft candidate exclusion, malformed candidate/input, and preservation of valid empty queues for already-mastered learners.
- This service is now called by `adaptive-learning-runtime.ts` whenever the runtime selects a practice sequence, so its lesson/block/citation gate participates in the existing pure learner-step orchestration. This is not yet a deployed trusted server endpoint: the caller must still supply authenticated learner identity, the selected approved lesson and the server-owned question bank. Tests and typecheck have not been run locally; no GitHub Actions or deployment was triggered.


## Launch readiness review — 29 December 2026

- Added `docs/LAUNCH_READINESS_AND_RELEASE_GATES.md` with explicit supervised-pilot and public-MVP gates, realistic planning ranges, and the distinction between reusable domain engines and a production-ready student application.
- Repository review found no identified production student submission/server route that wires the source-grounded assessment flow end to end. The worked-solution assessment engine also has no identified production call site.
- Trusted server persistence, authenticated learner/teacher roles, ownership authorization, secure answer-key isolation, cross-device recovery, durable OCR review audit, and production publication authority remain integration requirements.
- The source-grounded adaptive practice service is connected to the pure adaptive learning runtime, but it still depends on trusted server-owned lesson/question inputs and authenticated learner context at its eventual production boundary.
- Added a current research refresh covering learner review themes, tutor-versus-human evaluation differences, teacher augmentation, scan accuracy, paywall friction and evidence limitations in `docs/COMPETITIVE_RESEARCH_REFRESH_DEC_2026.md`.
- Planning estimate: approximately 8–12 weeks for a tightly scoped, supervised pilot, and approximately 3–5 months for a broader public MVP, assuming a focused full-time engineering stream and timely product decisions. These are estimates, not a delivery commitment.
- No tests, typecheck, lint, production build, browser QA, GitHub Actions workflow, or deployment were run for this documentation review. Do not report verification as passed.


## Evidence-to-lesson guidance runtime — 29 December 2026

- Added `learner-guidance-runtime.ts` to connect the learner evidence assessment and recommendation projection to the existing adaptive lesson runtime.
- The bridge checks the evidence learner ID against the lesson runtime learner, requires exactly one assessment and recommendation for the requested skill, and rejects stale source-block IDs or blocks without citations in the current lesson.
- It runs the existing approved-lesson runtime and selects only already-authored storyboard scenes that intersect the recommendation's exact source-block set. It does not generate lesson content, diagrams, exercises, questions, or answers.
- Added regression tests for a valid source-matched recommendation, cross-learner mismatch, stale source IDs, missing/duplicate skill recommendations, unapproved lessons, and tampered scene selection.
- This is a pure reusable integration module, not yet a production student/server call site. Authentication, authorization, trusted data loading and persistence remain required. Tests, typecheck, lint and build have not been executed locally; no GitHub Actions or deployment was triggered.


## Integrated learner remediation runtime — 29 December 2026

- Added `learner-remediation-runtime.ts` to orchestrate curriculum skill-gap analysis into a source-verified adaptive remediation plan.
- The orchestration validates learner identity and content scope, refuses invalid graphs and unknown target skills, and rebuilds the generated plan before accepting it.
- Hardened `adaptive-remediation-plan-engine.ts`: recommendation reasons, path roles/actions, skill membership, target role, exact skill titles, and bounded graph/recommendation/asset/check registries are now validated before path processing.
- Added regression coverage for forged skill IDs, mismatched titles, malformed roles/actions/reasons, oversized registries, baseline assessment, identity mismatch, unknown targets, partial readiness, and output tampering.
- This remains a pure domain orchestration boundary, not a production student/server workflow. Trusted authentication, authorization, persistence, teacher/owner registry management, and secure student delivery remain necessary. Tests, typecheck, lint and build have not been executed locally; no GitHub Actions or deployment was triggered.


## Personalized daily review scheduler — 29 December 2026

- Added `learner-review-scheduler.ts` to transform validated skill assessments into a bounded, explainable daily review queue.
- Prioritizes overdue and due skills, reports deferred work, supports excluding skills completed in the current session, and keeps source block references from an authoritative approved-source map.
- Rejects cross-learner, duplicate, malformed, oversized, and invalid-clock inputs; provides deterministic ordering and a plan integrity predicate.
- Added regression tests for prioritization, workload limits, exclusions, source provenance, invalid data, and tamper detection.
- Product research synthesis: retain spaced review, personalized practice and step-by-step visual guidance; avoid forced game mechanics, excessive interruptions, paywall pressure and fragile data/sync behavior. See source notes in the research section and current vendor/community references.
- This is a reusable domain engine, not yet connected to a live student UI or trusted server scheduler. Tests, typecheck, lint and build have not been executed locally; no GitHub Actions or deployment was triggered.


## Progressive curriculum hint ladder — 29 December 2026

- Added `curriculum-hint-ladder-engine.ts`: discloses one progressively stronger, pre-approved hint per request, bound to one assessment item, skill, lesson, content scope, source block and citation keys.
- Requires sequential levels (1–3), rejects forged progress counters, duplicate or missing levels, unapproved hints, cross-item/source/scope references, and malformed citation mappings.
- The contract contains no answer-key or answer-text field; this engine selects existing authored hints and does not generate instructional or assessment content.
- Added regression tests for sequential disclosure, source binding, approval, duplicate/missing levels, forged progress and tamper detection.
- Added `docs/CURRICULUM_HINT_LADDER_ENGINE.md` with the server-side trust boundary: authenticate learner and persist revealed level in trusted storage.
- Not yet wired to the student UI or a trusted persistence endpoint. Tests, typecheck, lint and build have not been executed locally. No GitHub Actions or deployment was triggered.


## Rander learning-engine integration — 31 December 2026

- Stabilized curriculum source references by propagating registry textbook IDs into lesson citations and curriculum source lists instead of using display titles as keys.
- Applied explicit student-book and activity-book page ranges during lesson extraction; rejects incomplete extracted ranges and oversized lesson ranges rather than silently processing an entire book.
- Added teacher-authored activity-to-student teaching links and explicit learning modes to exercise conversion. Official activity exercises cannot pass the curriculum review gate without those links and their source-cited student-book teaching blocks.
- Added a second independent question-evidence audit and exact OCR review-session gate to curriculum pipeline and lesson readiness. OCR citations must match a confirmed review session, page image identity, revision and reviewed regions.
- Corrected lifecycle consistency: approval closes the pending review gate; return/revision reopens it and clears stale reviewer metadata; publication and learner-progress bridges reject an open review gate.
- Added a source-grounded question-bank projection from reviewed curriculum candidates. Drafts stay in `needs-review`, require explicit curriculum skill/objective maps and exact source-matched scoring, and are never automatically delivered.
- Added a strict approved-question activity blueprint that pins item version, skill, activity exercise and linked student-book evidence.
- Added the pure `completeLearnerAssessmentPipeline`: immutable attempt snapshot → exact question-version verification → final source-grounded grade → activity/evidence map → append-only learner progress ledger → adaptive teaching/practice plan. Manual or unresolved answers never become mastery evidence.
- Mounted the reusable exercise interaction in the lesson presentation player and added the existing progress panel to the dashboard. The UI discloses device-local persistence.
- Created focused regression suites for page ranges, stable source IDs, OCR review, question-bank projection, strict activity mappings, lifecycle gates, provisional grades and the end-to-end learner assessment pipeline.

**Verification boundary:** the edits and test sources were reviewed through the GitHub repository interface, but Node tests, TypeScript typecheck, lint and production build were not executed in this environment. The app remains a Next.js static export. There is no authenticated learner API, cloud attempt table or Edge Function in the configured Supabase project, so cross-device synchronization and secure exam delivery are not complete. No deployment was triggered.


## Follow-up learning engine integration

- Added a question-bank exercise adapter that projects only approved and version-pinned bank items into local learner practice. Blueprint reviewer and approval timestamp must match the lesson record; source, edition, activity and skill links are revalidated.
- Extended the lesson player with optional trusted question-bank and activity-blueprint inputs; unsupported manual/unit-aware interactions are not coerced into deterministic local grading.
- Enforced exact equality between the assessment's approved question batch and the immutable question IDs pinned in the submitted attempt.
- Hardened lifecycle record validation so draft/review states and approved/published states cannot disagree with reviewer identity or the pending-review flag.
- Hardened progress append so the activity blueprint reviewer and timestamp must match the approved lesson review exactly.
- Added regression coverage for the above mappings, subset assessment selection, page count limits, non-ASCII identifier rejection, and lifecycle consistency.
- Replaced literal Arabic-Indic and Eastern Arabic digits in the affected source, test and policy files with Unicode escapes while preserving input normalization.

**Environment verification:** Supabase project `rander-production` is active and healthy, but has zero application tables, zero migrations and zero Edge Functions. The project health/security/performance checks returned complete with no warning findings. No database schema was changed and no Edge Function was deployed.

**Execution verification:** GitHub currently reports no CI status checks or push workflow runs for the integration commit. Node tests, TypeScript typecheck, lint and production build have not been executed in this environment. GitHub Pages deployment was not triggered.


## Final quality refinements

- Added a safe migration for valid device-local lesson lifecycle records created before the pending-review flag was normalized. The migration preserves the immutable event sequence and only repairs the derived flag when the approval reviewer and timestamp exactly match the recorded approval event.
- The lesson factory now loads those legacy lifecycle records through the migration helper rather than discarding a valid saved review workspace.
- Converted geometry-explanation step labels to ASCII numerals and added a regression test for the full generated explanation, while keeping non-ASCII numeral normalization restricted to inbound OCR/answer text.
- Tightened question-bank practice blueprint requirements: each item must pin both its approved skill and question version before it can be rendered.


- Expanded the lesson-factory local workspace snapshot to restore subject, language, objectives, reviewer and all teacher-authored exercise/question mappings. The JSON backup is now reconstructed from the current state and includes OCR and engine reports, bank projection issues/drafts, linked exercise IDs, skills and review decisions.


## Teacher-approved question-bank handoff — 31 December 2026

- Completed the factory transition from reviewed candidates to versioned question-bank records. The approval path re-runs projection and validation, promotes accepted candidates only, excludes rejected candidates and fails closed on missing/stale decisions or incomplete exercise mappings.
- Requires exactly one explicit assessment skill per question-to-exercise mapping so question, activity and learner mastery evidence share the same skill identifier.
- Produces an approved activity blueprint with exact question version, activity exercise, learning mode, skill, teacher identity and the same approval timestamp recorded in the lesson lifecycle.
- Adds the approved records, blueprint and approval metadata to the automatically rebuilt lesson-review JSON package. The package is recomputed when the local review workspace is restored or updated.
- Adds regression coverage for accepted/rejected candidates, missing mappings, stale decisions and single-skill requirements.

**Verification boundary:** the working changes are still subject to the final main-branch commit check. CI is manual-dispatch only and no workflow run is available through the current connection. This environment cannot resolve GitHub from the build container, so Node tests, TypeScript typecheck, lint and production build have not been executed here. The question-bank handoff remains a local export artifact; authenticated owner-only server ingestion and durable student storage are not implemented.
