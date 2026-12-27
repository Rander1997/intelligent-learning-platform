# Lesson Presentation and Motion Engine

**Engineering slice:** 27 December 2026  
**Status:** deterministic domain engine, responsive React player, reusable teacher authoring editor and immutable edit/history engine are implemented and the editor is mounted in the lesson-factory draft workflow. Server-side authorization/persistence and the audio/media pipeline remain outstanding.

## Product goal

Turn a structured lesson into a paced teaching sequence. The student should see the relevant explanation and visual at the right moment, not a wall of text or a decorative animation unrelated to the textbook. The format is subject-neutral: language examples, mathematical transformations, scientific models, historical timelines, geographical maps, tables and charts all use the same scene/timing contract while specialized renderers can be added later.

## Competitive study translated into product decisions

| Reference | Strength to adopt | Limitation or risk to avoid | Rander response |
|---|---|---|---|
| Desmos | Shared variables, movable points, sliders and play modes make changing relationships visible | A powerful graphing canvas is not, by itself, a complete lesson narrative; learners still need explanation, context and sequencing | Support parameter-driven visual sequences as a future renderer capability, but keep every visual attached to a lesson block and scene |
| PhET | Research-based simulations, multiple representations, immediate cause/effect feedback and making invisible processes visible | Interactive simulations can demand device/network resources and can distract when the controls are not constrained to the learning goal | Use explicit, limited visual primitives and interaction contracts; keep static and reduced-motion alternatives |
| Remotion | Frame/time-driven interpolation, spring/linear timing and reusable scene transitions | A video-composition abstraction is not automatically a student-controlled lesson player or curriculum provenance system | Borrow deterministic time-based animation and scene transitions, but add seeking, source references, captions and curriculum review |
| Khan Academy | Lesson-sized instructional content, subtitles, playback speed and rewind support | Video-only consumption can still leave a learner passive; progress must connect to practice and mastery | Treat visuals as part of the lesson, synchronize narration/text cues, and preserve the path to active practice |

Official references:
- Desmos sliders, movable points and animation modes: https://help.desmos.com/hc/en-us/articles/202529069-Sliders-and-Movable-Points-in-a-Graph
- Desmos Graphing Calculator guide: https://help.desmos.com/hc/en-us/articles/202529279-Desmos-Graphing-Calculator-User-Guide
- PhET design principles: https://phet.colorado.edu/en/about
- Remotion interpolation: https://www.remotion.dev/docs/interpolate
- Remotion scene transitions: https://www.remotion.dev/docs/transitions/
- Khan Academy lesson playback, captions, speed and rewind overview: https://www.khanacademy.org/resources/students/students/resources-for-students/a/getting-started-with-khan-academy
- W3C reduced-motion technique: https://www.w3.org/WAI/WCAG22/Techniques/css/C39

These are feature/design references, not a claim that Rander currently matches their full functionality.

## Implemented domain contract

File: `apps/web/src/lib/lesson-presentation-engine.ts`

- A presentation is versioned and explicitly bound to one `UniversalLesson.id`.
- Scenes have bounded durations, titles, typed visual elements and incoming transitions.
- Visual coordinates use normalized 0..1 geometry, so a renderer can scale the same composition across phone/tablet/desktop.
- Visual types currently include text, image references, formulas, geometric primitives, source-linked construction geometry, connectors, charts, tables and timelines.
- Every visual carries non-empty `sourceBlockIds`; those IDs must exist in the selected lesson.
- Narration cues are timed within their scene and must point to existing lesson blocks. When a cue has no authored caption text, the player can display a safe text representation derived from its linked lesson block.
- Animation tracks support opacity, x/y position, scale, rotation, reveal and semantic progress, with bounded duration and deterministic easing. Progress tracks can draw line charts and pie slices, grow bars, reveal table rows and disclose timeline events in sync with the scene clock.
- Connectors must point to visual IDs in the same scene.
- Arbitrary HTML, JavaScript, CSS and SVG markup are not accepted as visual payloads. A dedicated geometry construction document is compiled through typed primitives (points, segments, lines, rays, circles, angles, polygons, parallel/perpendicular lines, labels and authored measurements); its dependencies and source evidence are validated before the player renders it as controlled SVG.
- The compiler creates a seekable scene timeline with overlapping transitions. Reduced-motion mode removes transition motion while preserving the same scenes and lesson content.
- Playback-state evaluation is deterministic for any seek time and sorts visual elements by layer.

The `UniversalLesson` contract now allows an optional typed `presentation` field. The engine remains responsible for validating it; callers must not treat the optional field as trusted merely because it is typed in TypeScript.

## Safety and quality rules

1. **Source fidelity:** a visual must cite one or more existing lesson block IDs. A future renderer should expose the source page/citation when a student asks “where did this come from?”
2. **No unsupported curriculum additions:** the engine does not generate text, formulas, chart values, dates, labels or scientific facts. It only validates and schedules author-provided data.
3. **No arbitrary executable content:** custom HTML/JS/SVG is deliberately excluded from the payload. New visual types must be typed and safely rendered.
4. **No fake media readiness:** image `assetRef` values are identifiers, not public URLs. A trusted asset resolver and rights/availability checks are required before rendering.
5. **Motion is optional:** reduced-motion playback keeps all learning information while eliminating transitions. A future UI must also provide pause, seek, step and replay controls.
6. **Narration is not audio:** cues currently model timing and source linkage only. Audio generation, voice selection, waveform alignment and actual audio playback are not implemented.
7. **Review before publication:** presentation validation is a domain gate, not teacher authorization, durable audit logging or publication persistence.
8. **Responsive layout:** normalized bounds provide a shared coordinate system, but text reflow, collision detection and mobile-specific scene variants remain future work.

## Current limits and next engineering stages

Not implemented in this slice:
- Real asset storage/resolution, upload validation, copyright metadata and image optimization.
- Interactive graph sliders, drag handles, 3D scenes, simulations and real-time physics. The plane-geometry renderer now supports authored construction primitives and their final snapshot; the separate construction engine supports step snapshots but the lesson player does not yet synchronize its construction-step timeline with the main scene clock. Progress tracks animate authored data but do not turn charts into editable mathematical simulations.
- Audio playback, generated narration, phoneme/word-level synchronization or captions generated from audio.
- Presentation storage/version history, teacher review UI, server-side authorization and immutable audit events.
- Automatic layout, collision avoidance, Arabic/English mixed-direction typography and mathematical typesetting integration.
- Export to MP4/PDF or offline presentation bundles.

Recommended sequence:
1. Connect the reusable player to an authenticated student lesson route and durable, resumable playback progress.
2. Add responsive text reflow, collision-aware layout, and reviewed scene variants for small screens and Arabic/English/math mixtures.
3. Add a versioned asset registry with image rights, checksums, dimensions and responsive variants.
4. Add interactive domain renderers (math graph, geometry, scientific process, timeline/map) as separate typed modules.
5. Add audio track/caption alignment and expand keyboard/touch accessibility testing.
6. Connect teacher approval and published lesson versions only after server authorization, durable persistence and immutable audit architecture are designed.

## Geometry integration

The presentation schema now accepts a typed `geometry` visual. Validation delegates to the construction engine and rejects missing lesson-block references, invalid dependencies and degenerate constructions before playback. The player renders points, paths, circles, angle arcs, labels and authored measurements with controlled SVG elements. The scene's semantic `progress` track drives the geometry construction reveal step, allowing a diagram to build progressively in sync with the lesson timeline. The dedicated construction engine currently covers plane geometry; it is not a general-purpose interactive math or simulation runtime.

## Verification

A focused Node test file has been added at `apps/web/tests/lesson-presentation-engine.test.mjs` with 54 declarations. It covers schema/source validation, scene and visual identity, normalized geometry, safe element types, connector integrity, narration, animation bounds, transition overlap, reduced motion, seeking, deterministic layer order, supported visual families, geometry provenance, construction dependencies and duration limits. The React player is a reusable component and is not yet integrated into a student-facing lesson route.

These tests are **written but not executed** in the current environment. Typecheck, lint and production build are also unverified. GitHub Actions were not invoked.


## Source-preserving storyboard planning

The presentation timeline describes how authored visuals move over time; a separate pedagogical storyboard now describes why each teaching scene exists and which original lesson block it presents. The storyboard planner maps each supported block family to a scene role, transition intent, learner-action flag and initial pacing suggestion. It keeps exact block IDs and source/page citation keys and does not synthesize any teaching text or assessment material. This separation prevents the animation timeline from becoming the source of pedagogical truth. See [Lesson storyboard planner](LESSON_STORYBOARD_ENGINE.md).

## Student-player interaction refinement — 27 December 2026

The reusable React player now exposes learner-controlled pacing and motion preferences in addition to play/pause, scene navigation, seeking, and progress:

- Playback rate can be changed to 0.75×, 1×, 1.25× or 1.5× without changing authored scene timing or lesson content.
- A visible motion control lets the learner switch between full motion and reduced motion. The operating-system preference remains the default until the learner explicitly overrides it for the current player instance.
- The player continues to observe the platform's `prefers-reduced-motion` setting and the compiler preserves the scene sequence and information when motion is reduced.
- Scene position is now explicit (current scene / total scenes), so the learner can understand where they are in a multi-scene explanation.
- A restart control is available alongside previous/next scene and ±10-second seeking.
- An immersive fullscreen presentation mode expands the stage and retains the playback controls, speed and motion preferences in a high-contrast teaching layout.
- The player region is keyboard-focusable. Space toggles playback, left/right arrows seek five seconds, and Home/End jump to the beginning/end. Keyboard shortcuts are ignored when focus is inside a native control or editable field.
- Screen-reader live announcements are limited to scene-title/position changes; the continuously changing playback percentage is deliberately not announced on every animation frame.

This is a focused player usability improvement, not a replacement for the still-needed student lesson route, published lesson delivery service, or server-side lesson authorization. The component remains reusable and is currently mounted in the teacher's draft preview.

### Design research update

- Duolingo documents a learner/device-level way to disable lesson animations. Rander therefore exposes a clear in-player motion control rather than assuming every learner wants the same motion setting: https://duolingotest.zendesk.com/hc/en-us/articles/360058189572-How-do-I-enable-disable-animations
- Khan Academy's accessibility settings explicitly include reduced motion and visually-independent alternatives. Rander should retain readable content and the same learning sequence when motion is reduced: https://support.khanacademy.org/hc/en-us/articles/360015623271-Khan-Academy-s-accessibility-settings
- Brilliant describes interactive, step-by-step tutoring with visual sketching and adaptive progression. Rander adopts the principle of making explanation visual and learner-paced, while keeping its own lesson evidence and textbook citation rules: https://play.google.com/store/apps/details?id=org.brilliant.android
- Duolingo's design team describes animation as a way to direct attention, not merely decorate screens. Rander should animate only meaningful teaching events (reveal, transformation, comparison, timeline progression), not every UI element: https://blog.duolingo.com/shape-language-duolingos-art-style/

### Design rules for subsequent work

1. Every animation must explain a change, reveal a relationship, guide attention, or confirm an action. Decorative movement is not a learning objective.
2. Never hide essential text or evidence behind motion. Reduced-motion mode must show the same information and keep every control usable.
3. Keep playback learner-controlled: pause, restart, previous/next scene, seek, speed and motion preference.
4. Use a consistent motion grammar: short entrance for new content, directional transition only when conceptual continuity supports it, progressive reveal for ordered steps, and restrained feedback for learner actions.
5. Avoid simultaneous competing motion. Prioritize the current instructional object; pause or simplify background movement while a question is being answered.
6. Preserve stable layout and typography for Arabic RTL and mixed Arabic/English/math content. Responsive text reflow and collision-aware layout remain a separate implementation gate.
7. Treat performance on lower-powered tablets and phones as a first-class constraint; prefer CSS/SVG primitives and bounded scene complexity over unnecessary video or heavyweight animation runtimes.
## Chapter navigation and rendering efficiency — 27 December 2026

The student-facing presentation player now provides a horizontally scrollable scene navigator directly beneath the progress/scene status. Each scene is a keyboard-focusable button with its ordinal and title; the active scene is exposed with `aria-current="step"`, completed scenes receive a restrained visual state, and selecting a scene seeks to its start and pauses playback. The navigator remains useful when a lesson contains many scenes because it scrolls independently rather than expanding the player vertically without limit.

The scene renderer also indexes visual playback states by element ID once per scene render, replacing repeated linear searches for every visual. This changes lookup work from a repeated visual-by-state scan to a single map construction plus constant-time lookups, reducing avoidable rendering work in scenes with many elements.

The navigator does not generate, reorder or modify lesson content. It only navigates the already validated, source-linked scene sequence. It is not a substitute for a student progress persistence service.

## Narration synchronization and timeline integrity — December 27, 2026

The presentation validator now treats narration as a single timed teaching track within each scene:

- Cue IDs must be unique across the entire presentation, not merely within one scene.
- Two cues in the same scene may meet at a boundary, but may not overlap in time. This avoids two transcript/source highlights claiming to be the active spoken segment simultaneously.
- When cues move between distinct lesson blocks in a scene, their chronological order must not move backwards relative to the lesson's authored block order. Repeated cues for the same block remain allowed.
- An explicitly supplied transcript must contain non-whitespace text and stay within the bounded payload size.
- `getActiveNarrationCues(compiled, timeMs)` exposes the active cue, scene identity, local scene time and normalized cue progress at any global playback timestamp. It fails closed for invalid compiled plans or out-of-range timestamps.
- The React lesson player now uses this shared timeline function rather than maintaining a second, independent cue-time calculation. The displayed transcript and source attribution therefore use the same validated timing model as other playback consumers.

### Research translation

OECD's 2026 review describes multimodal tutoring as most useful when spoken and visual information are coordinated and not overwhelming. Rander therefore validates narration timing and exposes a deterministic synchronization API rather than assuming that the presence of a visual and a transcript means they are synchronized: https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/learning-with-dialogue-based-ai-tutors-implementing-the-socratic-method-with-generative-ai_d4406733.html

W3C's MathML 4.0 Working Draft explains the value of preserving mathematical structure and semantics for machine readability and assistive technology. The formula renderer now supports a bounded semantic MathML tree as well as the legacy text-expression fallback. The authoring workflow still needs a dedicated structured math editor and subject-specific semantic authoring guidance: https://www.w3.org/TR/2026/WD-mathml4-20261026/

Khan Academy's December 22, 2026 assessment article reinforces that new interaction styles still need validity, reliability and fairness evidence. The same principle applies to lesson presentation: synchronization checks establish timing integrity, not instructional effectiveness or accessibility conformance: https://blog.khanacademy.org/innovating-without-cutting-corners-when-new-kinds-of-assessment-still-have-to-meet-the-standard/

### Regression coverage

Added cases for overlapping cues, presentation-wide cue ID collisions, narration order reversing lesson-block order, synchronized cue progress at a global playback time, and fail-closed handling of invalid timestamps/compiled plans.

These are structural timing checks. They do not verify audio waveform alignment, speech-to-text accuracy, pronunciation timing, cognitive load, or whether the spoken explanation is semantically entailed by the cited textbook. Those require an audio pipeline and human review.
## Semantic mathematics and MathML rendering — December 27, 2026

The presentation contract now supports an optional `semantic` tree on formula visuals. The tree is data, not raw MathML markup or executable HTML:

- Atomic nodes: identifiers, numbers and operators.
- Composition nodes: rows, fractions, superscripts, subscripts, square roots, indexed roots and fenced groups.
- The engine validates node types and required children, limits text size, limits nesting depth to 12, and caps the total tree at 250 nodes. Cyclic objects and arbitrary markup nodes are rejected.
- The React player maps validated nodes to native MathML elements (`math`, `mi`, `mn`, `mo`, `mrow`, `mfrac`, `msup`, `msub`, `msqrt`, `mroot`). Text is passed as React text children; raw markup is never injected.
- The formula description remains visible and is combined with a deterministic structural reading derived from the semantic tree for the MathML accessible label. Arabic and English structural descriptions cover fractions, powers, subscripts, roots, operators and grouped expressions; unknown symbols are preserved rather than assigned invented meanings. The expression string remains a compatibility fallback for older content and formulas without a semantic tree.
- A built-in expression explorer exposes each authored subexpression as a keyboard-focusable control. Selecting a part updates a live textual reading and highlights the matching MathML subtree. This is a first-party exploration layer, not a claim of feature parity with MathJax's full speech/Braille explorer.
- The MathML display is isolated left-to-right inside the surrounding RTL lesson, and its typography scales responsively.

### Important limits

This is a semantic rendering and basic subexpression-exploration contract, not yet a full symbolic algebra system. It does not parse arbitrary textbook LaTeX, prove equivalence, simplify expressions, infer variable meaning, or generate a semantic tree automatically from OCR. The teacher-facing editor still needs a dedicated structured math authoring interface, and cross-browser/screen-reader behavior requires manual accessibility testing. Audio speech playback, Braille output, expression navigation with arrow-key semantics, and graph Audio Trace are not implemented by this slice. Existing legacy expressions remain visible as text until their semantic trees are authored or safely generated and reviewed.

### Research basis

W3C MathML 4.0 defines a structured representation for mathematical notation and its presentation/accessibility semantics: https://www.w3.org/TR/2026/WD-mathml4-20261026/. Rander uses a restricted data AST rather than accepting arbitrary MathML strings so that imported curriculum content cannot inject markup and the engine can enforce complexity limits before rendering.
### Competitive accessibility lessons applied to Rander

- MathJax 4.1 goes beyond visual MathML: its accessibility components can generate speech and braille output, expose an expression explorer, and highlight subexpressions in sync with speech. Rander now has a limited subexpression explorer with keyboard-focusable controls, localized structural descriptions and synchronized highlighting, but does not yet provide MathJax-equivalent speech synthesis or Braille: https://docs.mathjax.org/en/latest/basic/accessibility.html and https://docs.mathjax.org/en/latest/basic/a11y-extensions.html
- Desmos' accessibility work includes Audio Trace, letting learners explore graph shape and behavior through sound. Rander should carry the same multi-sensory principle into graph and geometry lessons, while ensuring audio remains optional and every graph also has a readable textual/data alternative: https://www.desmos.com/accessibility?lang=en
- W3C's ARIA guidance notes that native MathML can expose richer structure to assistive technologies than plain-text approximations, but also warns that browser support and implementation details need testing. Rander therefore uses native MathML where supported and keeps a visible description/text fallback; manual browser and screen-reader verification remains necessary: https://www.w3.org/TR/2026/WD-wai-aria-1.3-20260604/

These products demonstrate that accessible mathematics is not just typesetting. The next engineering layer should add optional spoken step-by-step reading, Braille support, graph audio tracing, and richer keyboard traversal—not merely enlarge a formula.

## Geometry-to-narration synchronization — December 27, 2026

### What changed

A narration cue may now optionally carry:

- `geometryStep.visualId`: the ID of a geometry visual in the same scene.
- `geometryStep.stepIndex`: the exact construction step to reveal when the cue starts.

Validation is deliberately strict: the visual must exist and be a geometry visual, the step index must be an integer inside the construction's declared step range, and the cue's lesson block must be among that visual's own source block IDs. Invalid bindings invalidate the presentation instead of silently animating an unrelated drawing.

`getGeometryStepAtTime` resolves the most recently introduced step at a scene-local timestamp. The step remains visible until a later cue for that visual supersedes it. The React player uses this resolver to override the generic progress-based geometry reveal when an authored narration-to-step mapping exists; scenes without these mappings retain their existing progress-track behavior.

This is a deterministic timing contract, not audio transcription or automatic narration generation. It lets a teacher author the exact point at which a construction step appears while keeping the explanatory cue and geometry evidence tied to the same lesson block.

### Competitive research translated into constraints

- **Mathpix** documents structured OCR for equations, tables, chemistry and document layouts, including line/word geometry and confidence for image OCR. Its current endpoint guide also states that its geometry-diagram recognition is limited to triangles, and its digital-ink text support is not a general Arabic handwriting solution. Rander must therefore preserve a provider-neutral evidence model, keep uncertain diagram semantics in human review, and never claim that generic OCR can reconstruct arbitrary diagrams or Arabic handwriting. References: https://website.mathpix.com/docs/convert/endpoints and https://website.mathpix.com/image-to-text.
- **Khan Academy** describes LLM assistance for sample-question brainstorming and accessible diagrams, but says AI-assisted content is reviewed and approved by content specialists before publication. Rander adopts the review gate and provenance discipline, with a stricter owner requirement: official-curriculum explanations, examples and questions must remain within the selected book's topic and evidence. Reference: https://support.khanacademy.org/hc/en-us/articles/14004618952717-How-does-the-Khan-Academy-content-team-use-large-language-models.
- **Desmos Audio Trace** provides sound-based graph exploration, keyboard navigation between points and curves, and screen-reader descriptions. Rander's formula explorer is a useful foundation, but it is not yet equivalent to graph audio tracing or full mathematical keyboard traversal. These remain explicit accessibility roadmap items rather than claimed features. Reference: https://help.desmos.com/hc/en-us/articles/37064105800333-Audio-Trace.
- **Explain Everything** combines an infinite mixed-media canvas, animation, recording, editing and collaboration. Rander borrows the value of synchronized visual storytelling, but should not let a freeform whiteboard replace a structured, curriculum-grounded lesson sequence. Every authored visual and timed construction remains linked to lesson blocks and their citations. Reference: https://help.explaineverything.com/hc/en-us/articles/360014138733-What-is-Explain-Everything.

### Remaining limitations

- Geometry steps are synchronized to authored narration cues; there is no automatic speech-to-step alignment.
- The cue text is not generated from an audio track, and no voice synthesis or phoneme alignment is implied.
- Construction-step reveal is discrete at cue start; interpolated compass/ruler drawing and gesture playback are future work.
- Screen-reader descriptions for the geometry scene still need a richer, ordered textual representation of each construction step.
- Human review remains necessary for extracted diagram semantics, especially when the page's visual evidence is ambiguous.


### Teacher authoring lifecycle

The authoring layer now preserves the geometry-to-narration relationship across structural edits:

- Duplicating a scene creates fresh visual and cue IDs and remaps every geometry-step cue to the duplicated geometry visual.
- Removing a geometry visual also removes narration cues that target it, avoiding dangling step references.
- The authoring summary reports `geometryStepCueCount` separately from the total narration cue count.
- Every edit still passes through the lesson presentation validator and compiler before it is accepted; a failed edit returns the unchanged prior presentation.

These rules keep visual step references stable under undoable editing workflows and prevent cloned scenes from accidentally controlling the original scene's drawing.


## Diagram extraction hardening — December 27, 2026

### OCR confidence is now conservative

The diagram OCR bridge no longer averages away weak or missing word scores:

- A line receives a confidence value only when every word in that line has a valid numeric score in the normalized 0..1 range.
- A line's score is its weakest word score, not its average.
- A page's diagram-extraction score is its weakest line score. If any line has unknown confidence, the page score is unknown and automatic label extraction pauses for review.
- The existing 0.65 minimum gate remains in place before the vision provider is called.

This intentionally favors a review over a confidently wrong label. The separate general PDF OCR quality assessor remains unchanged; this conservative rule is applied specifically to the diagram extraction path.

### Diagram geometry is validated once, at the domain boundary

`isSimpleDiagramPolygon` is now the shared geometry validator used by both the textbook diagram compiler and the OCR/vision extraction pipeline. It rejects repeated vertices, collapsed edges, zero-area polygons and self-crossing outlines, while still allowing valid concave shapes. This closes the bypass where a caller could invoke the teaching compiler directly with a polygon that the extraction pipeline would reject.

Extraction also bounds lesson-block counts and page dimensions before expensive OCR/vision work. The limits complement existing caps on OCR words, diagram nodes, relations, proposal vertices and text lengths.

### Competitive research translated into implementation decisions

- Mathpix's current structured OCR documentation exposes separate text and layout confidence, uses null when confidence is unavailable, and warns that confidence does not guarantee that content was not omitted or that reading order is correct. It also preserves tables as image fallbacks when structural parsing fails. Rander now treats missing word confidence as unknown and uses the weakest line for diagram extraction; provider-level layout confidence and image-fallback metadata remain a planned adapter enhancement, not a currently consumed signal. References: https://website.mathpix.com/blog/supernet-2.1 and https://docs.mathpix.com/reference/post-v3-pdf.
- Google's Document AI layout parser emphasizes preserving document hierarchy and relationships between headings, paragraphs, tables and figures rather than flattening everything into text. This supports Rander's existing separation of OCR reading order, evidence regions and semantic diagram proposals; a future provider adapter should preserve hierarchy and figure-to-caption links as typed data. Reference: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk.
- Khan Academy says AI-assisted content is reviewed, edited and approved by content specialists before publication. Rander's stricter curriculum boundary means extracted labels, relations and explanation mappings must pass source checks and independent semantic review before a diagram is marked ready for teaching. Reference: https://support.khanacademy.org/hc/en-us/articles/14004618952717-How-does-the-Khan-Academy-content-team-use-large-language-models.

### Regression coverage added

- Diagram extraction pipeline: 24 test declarations.
- Diagram OCR bridge: 8 test declarations.
- Diagram teaching compiler: 21 test declarations.
- Lesson presentation engine: 54 test declarations.
- Lesson presentation authoring: 22 test declarations.

These are test declarations, not execution results. No CI or Actions run is implied.

### Remaining engineering work

- Extend provider adapters to carry separate text and layout confidence, per-region parse status, and image-fallback evidence without collapsing them into one score.
- Add visual region-to-caption association and figure numbering as explicit source-linked relationships.
- Add human-review UI for low-confidence labels, uncertain relation edges and OCR regions that have no reliable text.
- Add screen-reader and keyboard traversal for the compiled diagram steps, including ordered descriptions that remain faithful to the source.


The extraction result now exposes an `ocrQuality` snapshot for downstream review interfaces: conservative confidence, a `high | review | low | unknown` band, recognized line count, and number of lines marked for review. This snapshot is returned for successful, abstained and review-required outcomes, so a UI can explain why extraction stopped without trying to reconstruct confidence from the source words.


## PDF OCR and table extraction hardening — December 27, 2026

### Confidence is conservative across table cells

The shared `minimumKnownOcrConfidence` helper now treats missing, malformed and out-of-range scores as unknown evidence. It returns a minimum only when every required value is known and valid in the normalized 0..1 range.

The provisional table detector no longer averages word scores within a cell. It uses the weakest word score, exposes each cell's confidence, and adds candidate-level `confidence` plus `confidenceUnknownCellCount`. If any cell is unknown, candidate confidence remains null and a source-image review warning is included. This avoids a strong OCR score masking a single misread term, number or column label.

### Formula detection catches short expressions

The formula-review detector now recognizes short algebraic expressions such as `a + b`, `x - 2`, `1 + 2` and Arabic-variable expressions such as `ع + ف`, even when no equals sign appears. This closes a regex escaping defect that caused the word-boundary and whitespace patterns to look for literal backslash sequences. Formula-like content still requires symbol-level verification against the original page image regardless of a high general OCR score.

### Resource bounds are explicit

The page-structure analyzer rejects inputs above 20,000 OCR word boxes, while the more expensive provisional table detector rejects inputs above 4,000 words. Both fail explicitly with a range error instead of silently truncating input. The hOCR parser and diagram bridge also apply a 20,000-word bound.

### Global product research and Rander's adaptation

- Mathpix's September 2026 SuperNet-201 release exposes separate text and layout confidence, null for missing evidence, weakest-line page confidence, and image fallback for tables whose structure cannot be parsed. It also cautions that confidence is not a guarantee of completeness or correct reading order. Rander's table pipeline now applies the same conservative missing/weak evidence principle and keeps provisional table candidates review-required. Provider-specific layout confidence and image-fallback payloads are not yet wired into Rander's OCR adapters. References: https://website.mathpix.com/blog/supernet-2.1 and https://docs.mathpix.com/reference/post-v3-pdf.
- Google Document AI's Gemini layout parser preserves document hierarchy and relationships between headings, paragraphs, tables and figures, then uses those relationships for coherent chunks. Rander should adopt typed figure-caption and table-heading links while retaining page/region evidence and not accepting generated descriptions as source facts. Reference: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk.
- Desmos Audio Trace makes graphs explorable through sound and keyboard navigation, with descriptions of points, curves and axes. This remains a design reference for a future accessible Rander diagram navigator; no audio graph playback is claimed as implemented by this change. Reference: https://help.desmos.com/hc/en-us/articles/37064105800333-Audio-Trace.

### Regression coverage added in this tranche

- PDF OCR quality: 11 test declarations.
- PDF OCR structure and provisional table detection: 18 test declarations.
- Diagram OCR bridge: 8 test declarations.
- Diagram extraction pipeline: 24 test declarations.
- Diagram teaching compiler: 21 test declarations.

These are declarations in source files, not executed test results. The repository was edited through GitHub; no local test runner or CI execution was used.

### Next engineering priorities

- Add native provider adapters and fixtures that map real OCR responses into the new provider-neutral evidence contract.
- Add reviewed table structures for merged cells, wrapped cells, empty cells and cross-page continuation without guessing from geometry.
- Build the source-image review surface for unknown or weak cells and figure labels.
- Implement keyboard and screen-reader traversal for tables and diagrams, with reading order derived from page evidence.


## Provider-neutral OCR region evidence — December 27, 2026

A new typed boundary, `pdf-ocr-provider-evidence.ts`, now normalizes adapter-produced OCR page records into a provider-neutral evidence envelope. It retains:

- Separate nullable text, layout and combined confidence. Missing or malformed values stay unknown; no component is inferred from another.
- Stable region IDs, page numbers, optional normalized bounding boxes, text, and explicit parent-region references.
- Per-region parse status, fallback reason and source-image reference, including `image_fallback` and failed parse states.
- Explicit `caption-of`, `footnote-of`, `belongs-to-heading`, `contains` and `continues` relationships, each tagged as provider-explicit evidence.
- Rejected region/relation counts and warnings for invalid identifiers, duplicate IDs, missing endpoints, invalid geometry, malformed confidence, unresolved parents and cyclic hierarchy links.

The normalizer is deliberately not a Mathpix or Google adapter and does not call an OCR provider. A provider-specific integration must map its native fields into this contract and preserve the source page/crop references. The contract will not invent figure-caption links from nearby bounding boxes. All normalized pages remain `review-required` until a later evidence and semantic review workflow explicitly approves them.

The design follows Mathpix SuperNet-201's separate text/layout confidence, nullable unknowns and image fallback behavior, and Google Document AI's preservation of document hierarchy. Mathpix's public OCR documentation also describes explicit caption and footnote structures and merged-cell annotations; Rander's geometry-only table detector intentionally does not claim those features yet. References: https://mathpix.com/blog/supernet-2.1, https://mathpix.com/blog/supernet-202, https://mathpix.com/ocr, and https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk.

### Regression coverage

- Provider-neutral OCR evidence contract: 9 test declarations.
- PDF OCR structure and provisional table detection: 18 test declarations.
- PDF OCR quality: 11 test declarations.

These declarations have not been executed in this environment. Provider-native fixture compatibility and UI consumption remain subsequent work.

## Immutable OCR teacher-review ledger — December 27, 2026

A new domain module, pdf-ocr-review.ts, adds an append-only review workflow on top of the provider-neutral OCR evidence contract.

- createPdfOcrReviewSession normalizes and snapshots the original provider page evidence.
- appendPdfOcrReviewDecision records a new immutable decision with event ID, contiguous revision, actor, timestamp, reason and accepted/rejected status.
- projectPdfOcrReviewSession deterministically replays the log and returns the current evidence, revision, accepted/rejected counts and review status.
- Supported edits include OCR text correction, region-kind correction, same-page parent reassignment, and explicit relationship addition/removal.
- Parent cycles, missing region references, invalid relationship endpoints, duplicate relationship IDs, oversized text, malformed audit metadata and non-contiguous revisions fail closed.
- Rejected proposals remain in the audit history but are validated and never applied to the projected evidence.
- Provider-authored links remain tagged provider-explicit; links authored by a teacher are tagged teacher-reviewed. The original page snapshot remains unchanged.

This is a deterministic domain model, not yet a persisted server audit service or a mounted teacher review UI. Durable authorization, actor identity from authenticated sessions, append-only database constraints, source-image crop display, conflict handling and owner publication approval remain integration work. A teacher-reviewed correction does not by itself make a curriculum block or generated question publishable.

The design adopts Mathpix's separate text/layout confidence and its preservation of failed table structures as image fallbacks, alongside Google's typed document-layout hierarchy. Rander adds a distinct correction provenance layer so human interpretation cannot be mistaken for provider output. References: https://docs.mathpix.com/reference/post-v3-pdf, https://mathpix.com/ocr, and https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk.

### Regression coverage added

- OCR provider-neutral evidence contract: 10 test declarations.
- OCR immutable review ledger: 11 test declarations.

These are test declarations only; they have not been executed in this environment. The Mathpix adapter is a pure payload adapter (no API credentials or network integration), and the current review UI is a local-only MVP; durable authenticated review and direct ingestion-to-review handoff remain outstanding.

## Native Mathpix PDF evidence adapter — December 27, 2026

A first provider-specific adapter now maps the documented Mathpix v3/pdf lines.json page shape into the neutral OCR evidence contract.

- Preserves Mathpix image-id and page number as source page identity.
- Converts pixel-coordinate region rectangles to normalized page geometry only when page dimensions and the entire rectangle are valid and in bounds.
- Maps native region ID, type/subtype, text and parent_id hierarchy without inventing semantic edges.
- Keeps text_confidence, layout_confidence and combined confidence independent and nullable.
- Retains parse_status, fallback_reason and the image reference embedded in text_display for image_fallback/failed regions.
- Carries page partial-fallback and fallback-count information as review warnings; malformed scores remain unknown and oversized text is rejected by the neutral validator.

The adapter intentionally emits no caption-of or footnote-of relationships: the documented PDF lines schema exposes parent_id hierarchy, but that alone does not establish those semantic relations. Provider relationships must be explicit, not inferred from type labels or geometry. This is a pure payload adapter; it does not call Mathpix, configure credentials, upload documents, or imply a production provider connection.

Reference schema: https://docs.mathpix.com/reference/post-v3-pdf (PDF lines data, region geometry, fallback behavior and confidence fields) and https://docs.mathpix.com/reference/shared-types (pixel-coordinate Region object).

### Regression coverage

- Mathpix PDF adapter: 12 test declarations.
- OCR provider-neutral evidence contract: 9 test declarations.
- OCR immutable review ledger: 11 test declarations.

These tests are authored but not executed. Production credential handling, network calls, native response capture fixtures from an authorized account, and the teacher review UI remain outstanding.

## Mathpix adapter schema-fidelity correction — December 27, 2026

A follow-up schema review against the current Mathpix API reference tightened the adapter to use the native page field names and output forms:

- The page reference is read from `image_id` (the earlier draft fixture used the incorrect `image-id` alias and has been corrected).
- The page-level `page_confidence` object is now retained as three independent nullable values: text, layout and combined confidence. This is separate from each region's confidence.
- Image fallback crop references are extracted from both Markdown image syntax and the LaTeX `includegraphics` form used in Mathpix `text_display`.
- Tests now use a Mathpix-shaped page fixture with native `image_id`, `page_confidence`, and a CDN crop reference in `text_display`.

This correction is important because page confidence summarizes page-wide structure and is not interchangeable with a region score. Mathpix documents missing/inapplicable components as null, and warns that confidence estimates can miss omissions, repetitions and reading-order errors. See https://docs.mathpix.com/reference/post-v3-pdf and https://mathpix.com/blog/supernet-2.1.

## Teacher correction of OCR region geometry

The immutable review ledger now supports a `set-bbox` event in addition to text, kind and hierarchy corrections. The reviewer can correct a region rectangle using normalized page coordinates or explicitly clear an unverified rectangle. All coordinates must have positive dimensions and remain fully inside the page. The original provider geometry is retained in the immutable snapshot, and confidence values cannot be edited as a shortcut for fixing a bad crop.

The review regression suite now contains 21 declared cases, including valid geometry correction, source-box preservation and rejection of out-of-page rectangles. Tests are authored, not executed.

## OCR review provenance linked into curriculum generation — December 27, 2026

The OCR review ledger is now connected to typed curriculum citations and the official curriculum lesson pipeline.

- `LearningCitation.ocrReview` records the exact review session ID, final revision and unique region IDs that support an OCR-derived block.
- The review ledger now requires an explicit accepted `confirm-review` event as the final event. An accepted text/geometry correction alone does not mean the teacher has completed review; rejected proposals also do not complete it. The final confirmation prevents any later mutation in that session.
- `curriculum-ocr-review-gate.ts` resolves every OCR citation against supplied review sessions, checks confirmation and exact revision, matches the source page number and verifies every cited region still exists. Missing, duplicate, malformed, stale or unconfirmed references fail closed.
- `curriculum-learning-pipeline.ts` now accepts `ocrReviewSessions`, exposes an `ocrReviewGate` report and blocks teacher-review submission when an OCR citation is not grounded in a confirmed review session.
- Generated questions must inherit the exact extraction method and OCR review session/revision/region references from their source block citation. A question cannot silently drop or substitute the review provenance.
- Native/manual citations remain compatible and do not require OCR review metadata.
- The gate remains a provenance and human-review checkpoint, not a proof of semantic entailment, a persistent audit database, or official owner publication approval.

### Regression coverage added

- Curriculum OCR review provenance gate: 8 test declarations.
- OCR review ledger: 16 test declarations.
- Curriculum lesson pipeline: 20 test declarations (including confirmed OCR provenance and question inheritance).

All listed counts are authored test declarations, not executed results.

## Competitive review: OCR-to-curriculum workflow — December 27, 2026

A focused review of the current official product documentation shaped this integration:

- **Mathpix v3/pdf** provides page/region geometry, typed line structures, separate text/layout/combined confidence, page confidence, and image fallback when a table parser rejects the structure. Its own documentation warns that confidence estimates can miss omissions, repetitions and reading-order errors; a confident page is not a correctness guarantee. Rander therefore preserves the original image reference and confidence evidence and requires explicit teacher confirmation before OCR-derived curriculum citations can enter the lesson review pipeline. References: https://docs.mathpix.com/reference/post-v3-pdf and https://mathpix.com/blog/supernet-2.1.
- **Google Document AI Gemini layout parser** identifies headings, paragraphs, tables, figures and lists while preserving heading/context relationships. This validates the need to preserve typed structure and explicit hierarchy rather than flattening a page into one text string. Rander additionally keeps provider-authored and teacher-authored relationships distinct and binds each cited region to an immutable review revision. Reference: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk.
- **Adobe Acrobat Scan & OCR** offers a practical recognized-text correction workflow that shows the source image alongside suspect text and allows a reviewer to accept corrections. Rander adopts the image-versus-text review principle but adds an append-only, revisioned audit record and enforces the resulting review reference in downstream curriculum and question generation. References: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html and https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html.

The resulting product distinction is not a claim that OCR is more accurate than these providers. It is a stricter educational safety workflow: preserve the scan, retain uncertainty and structure, record the human correction, require an explicit final review event, bind each lesson citation to exact regions/revision, and require generated questions to inherit that same provenance. Semantic entailment and official publication authorization remain separate gates.

The OCR citation reference also carries the stable `sourcePageRef` image identity. The curriculum pipeline requires this value to match the official page record, and the review gate requires it to match the source page identity retained in the OCR review session. This prevents a page-number collision from silently substituting a different book page image.

## Region-complete teacher review — December 27, 2026

The review ledger now has a second, stricter completion layer: confirming the page is impossible until each region from the immutable OCR snapshot has been explicitly dispositioned.

- Added the append-only `review-region` event with `verified` and `excluded` dispositions.
- The projection exposes `reviewedRegions` and `pendingRegionIds`; consumers do not need to reinterpret the audit event stream.
- `confirm-review` fails closed if any source region remains pending.
- Rejected region-review proposals do not count toward completion.
- Accepted text, type, parent, bounding-box or relationship changes invalidate the affected region review marker. The reviewer must inspect the changed region again.
- A region marked `excluded` cannot be used in a curriculum citation. The curriculum gate returns `review-region-excluded` and blocks the citation.
- Region dispositions are separate from content corrections: checking a region without changing it does not make the page appear as though OCR text was corrected.

Regression coverage now includes 23 OCR review ledger test declarations and 9 curriculum OCR gate declarations. The curriculum pipeline integration remains at 20 declarations. These are authored declarations; tests have not been executed.

### Competitor-informed design note

Adobe Acrobat's current OCR correction workflow pairs the source image with a suspect recognized word and lets the reviewer accept a correction. Mathpix's current structured output exposes region-level geometry and separate confidence dimensions, while explicitly warning that confidence may not detect omissions, repeated text or reading-order problems. Rander extends these ideas into a complete educational review protocol: every region must be dispositioned, structural edits reopen affected regions, excluded regions cannot enter lessons or questions, and the final page confirmation is tied to the immutable page source. References: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html and https://docs.mathpix.com/reference/post-v3-pdf.

## OCR teacher workbench projection

Added `pdf-ocr-review-workbench.ts` as a deterministic, UI-neutral model for the teacher review screen.

- Shows the exact page identity, page number, provider, revision, page confidence and source warnings.
- Exposes each region's original OCR text beside the currently corrected text, plus type, normalized bounds, confidence dimensions, parse status, fallback reason and source-image crop reference.
- Reports per-region status (`pending`, `verified`, `excluded`) and page-level counts.
- Prioritizes failed/image-fallback regions first, then unknown or low-confidence regions, then missing-geometry/medium-confidence regions. These are human-attention hints only: no confidence score auto-accepts a region.
- Exposes `canConfirm` only when all regions have an explicit accepted disposition and the page has not already been confirmed.
- Keeps source OCR evidence immutable; the view model is derived from the review ledger projection.

Regression coverage: 6 test declarations for the workbench projection. OCR review ledger: 23 declarations. Curriculum OCR gate: 9 declarations. Curriculum pipeline: 20 declarations. All are authored test declarations, not executed.

The design borrows Adobe's image-plus-suspect-text correction interaction and Mathpix's typed region geometry/confidence model, while preserving an explicit per-region disposition ledger and source-bound confirmation. Confidence is not treated as a probability of correctness; Mathpix itself documents that it can miss omissions, repetitions and reading-order errors. References: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html and https://docs.mathpix.com/reference/post-v3-pdf.

A further fail-closed guard prevents page confirmation when the provider-neutral adapter rejected any source region or explicit relationship. The workbench exposes these unresolved counts and keeps `canConfirm` false even if all retained regions have been dispositioned. This prevents malformed or duplicate provider records from disappearing from the reviewer's checklist.

## Auditable OCR review timeline and chronology

The OCR review ledger now enforces chronological audit metadata: an event cannot predate session creation, and each event timestamp must be greater than or equal to the preceding revision timestamp. Revision order remains canonical; a confirmation event remains the final event.

The workbench now exposes `buildPdfOcrReviewAuditTimeline`, including revision, event ID, actor ID, timestamp, decision, reason, change type and affected region IDs. Rejected proposals remain visible in the timeline but never alter the projected OCR evidence. This provides the data contract for an audit panel without pretending that authenticated actor identity or durable server-side storage already exists.

New regression declarations cover timestamps before session creation, backwards timestamps, post-confirmation writes, and accepted/rejected timeline entries.

### Updated competitor-informed workflow

Adobe Acrobat's suspect-word workflow displays the source scan beside recognized text and advances through uncertain words after acceptance. Rander keeps that useful low-friction correction pattern, but extends review from suspect words to every structural region, includes excluded regions, invalidates affected checks after edits, and exposes the complete decision timeline. Mathpix's OCR line geometry and accessible-PDF overlay demonstrate the value of retaining the original page layout and coordinate-aligned text; Rander preserves region geometry and source references for a future synchronized image/text review surface. References: https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html and https://docs.mathpix.com/guides/accessible-pdf.

## Local OCR teacher review screen

Added `/admin/ocr-review` with an Arabic RTL responsive workspace and a link from the curriculum library manager.

- Import either a provider-neutral OCR page JSON payload or a previously exported review session. The textbook ingestion screen can export the currently selected page as this payload, including Tesseract line-level normalized bounding boxes where available.
- Load the matching PDF locally and render its original page with PDF.js; normalized OCR bounding boxes become selectable overlays on the source page. The Tesseract bridge retains line confidence only when supplied by the OCR engine and keeps layout/combined confidence unknown rather than copying page confidence into each line.
- Region overlays remain hidden until the reviewer explicitly confirms that the uploaded PDF matches the book and edition represented by the OCR evidence. This is a human assertion, not cryptographic source verification.
- Select a region from either the image overlay or the prioritized region list. Compare original OCR text with the editable corrected text, record a reason, verify the region or exclude it.
- Review completion, unresolved provider-rejected records and the immutable audit timeline are shown together. Confirmation stays disabled until every region is dispositioned and provider rejections are zero.
- Export the complete session JSON, including rejected proposals. The active session is stored in browser localStorage only; PDF bytes are kept in component memory and are not uploaded. This is a local-first MVP, not a multi-user durable review service.
- Reviewer-authored text, metadata IDs and timestamps use ASCII digits. Original OCR text is preserved as source evidence.
- The UI does not authenticate teacher identity, store the session on a server, prove PDF identity cryptographically, or approve lesson publication. The curriculum provenance gate remains separate and returns `publishable: false`.

Regression declarations then totaled 58 across four suites; the subsequent Tesseract adapter adds 8 more, bringing the current total to 66 across five suites. These are authored tests; none were executed in this development session.

## Local PDF extraction handoff

Added `tesseract-pdf-evidence-adapter.ts` and connected it to the textbook ingestion page.

- The ingestion page can export the selected page directly as provider-neutral OCR evidence for the review workbench.
- Tesseract line records preserve line text, normalized page-relative bounding boxes and line confidence only when supplied and valid.
- Page-level text confidence remains separate from line-level confidence. Layout and combined confidence remain unknown because this local Tesseract path does not provide those independent calibrated components.
- If no line geometry is available, the adapter retains each text line with a null bounding box; if the page has no text, it creates one explicit unknown region so the teacher must inspect and disposition the page rather than confirming an empty checklist.
- Invalid confidence remains unknown, invalid geometry is dropped without dropping its text, and the page source reference is preserved for the manual source-PDF match step.
- Added 9 adapter regression test declarations covering geometry, line/page confidence separation, unknown confidence, native text fallback, empty pages and malformed evidence.

The relevant test declarations now total 67: OCR review ledger 23, workbench/audit timeline 6, curriculum OCR gate 9, curriculum pipeline 20, and Tesseract evidence adapter 9. These are authored declarations, not executed results.

## OCR reading-order correction

Added the append-only `move-region` event and surfaced source reading order in the teacher workbench.

- Teachers can move a selected OCR region earlier or later in the page's reading sequence.
- The event validates the region and target index, then changes only the projected evidence order; the immutable provider snapshot remains unchanged.
- Every region between the old and new positions is marked pending again because its relative reading sequence changed.
- The workbench displays source order separately from its confidence/priority-sorted review queue, so prioritizing difficult regions never silently rewrites lesson reading order.
- Added regression declarations for valid moves, invalid targets, resulting region sequence and review invalidation.

### Competitor feedback incorporated

Adobe's suspect-word workflow is efficient for flagged recognition errors, but users report that obvious OCR errors can remain unflagged, that table structure/search text can be lost, and that multi-column reading order can be damaged. Other users specifically describe the friction of correcting invisible OCR text one word at a time. These are individual community reports, not controlled benchmark results. Rander's response is to expose every extracted region, keep the source page visible, allow direct region correction and exclusion, and make reading order editable as first-class evidence rather than forcing users to rerun OCR or edit an invisible text layer. References: https://www.reddit.com/r/pdf/comments/1s04avv/how_to_edit_ocr_recognized_text_in_a_pdf/ , https://www.reddit.com/r/Acrobat/comments/1krcfbi/trouble_with_ocr/ , https://www.reddit.com/r/pdf/comments/1svcc9o/adobe_correct_recognized_text_is_terrible_and_ocr_needs_work/ .

The current review test declaration total is 70 across five suites: ledger 25, workbench 7, curriculum OCR gate 9, curriculum pipeline 20, and Tesseract evidence adapter 9. Tests are authored but have not been executed.
