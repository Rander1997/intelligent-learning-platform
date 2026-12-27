# Textbook Diagram Understanding and Teaching Engine

**Date:** 27 December 2026  
**Status:** First deterministic domain slice implemented. Vision/OCR extraction, rendering UI, persistence and student-route integration remain separate work.

## Product definition

Rander's teacher is the application. The diagram engine must understand a figure from the selected official textbook page, reconstruct its semantic parts, teach those parts and their relationships in a paced visual sequence, then test whether the learner can recall and reproduce the figure. It is not a generic slide editor.

The contract supports biology/anatomy, geography/history maps, physics diagrams and circuits, chemistry structures and reaction schemes, mathematics geometry and graphs, and other textbook figures.

## Competitive synthesis

| Product/reference | Strength | Limitation or risk | Rander response |
|---|---|---|---|
| BioDigital Human | Selectable 3D structures, guided tours, labels, quizzes and spatial exploration | Specialized anatomy library; comparative research notes cloud/WebGL dependence and content/access constraints | Reconstruct the actual curriculum figure first; use 3D only when the source and learning objective require it |
| Visible Body | Large library of 3D models, animations, tours, simulations and flashcards | A broad reference library is not automatically the student's exact textbook diagram or syllabus sequence | Bind every diagram to the selected lesson, page and edition |
| PhET | Learner-controlled variables, experimentation and multiple representations | Simulations can drift from the curriculum task and require suitable instructional design/access | Add simulations as a later typed renderer, not as a substitute for source-faithful diagram teaching |
| Interactive Image | Hotspots on diagrams and maps, touch-friendly labels and contextual explanations | Hotspots alone leave the learner consuming labels rather than reconstructing the figure | Add progressive construction, relation explanation, label recall and redraw practice |

References:
- BioDigital Human and guided tours: https://www.biodigital.com/product/the-biodigital-human
- Visible Body learning library: https://www.visiblebody.com/anatomy-and-physiology-apps/
- PhET simulation design: https://www.learningcabinet.org/tool/phet-interactive-simulations/
- Interactive Image education use cases: https://interactiveimage.com/use-cases/education
- Comparative study of digital anatomy resources and cloud/WebGL limitations: https://link.springer.com/article/10.1186/s40561-023-00285-3
- BioDigital user reviews: https://play.google.com/store/apps/details?id=com.biodigitalhuman.humanAndroid

## Implemented contract

Files: apps/web/src/lib/textbook-diagram-teaching-engine.ts and apps/web/src/lib/textbook-diagram-ocr-bridge.ts

The OCR bridge reuses the existing PDF OCR word geometry and reading-order segmentation to prepare exact page text, normalized line regions and confidence warnings. It creates a diagram evidence anchor only when a requested quotation exists literally in that OCR line. OCR lines are candidate label/evidence anchors, not detected diagram shapes.

1. Versioned diagram document bound to one lesson, official source ID, page and page dimensions.
2. Typed diagram families: anatomical, geographical map, electrical circuit, chemical structure, physical model, process, graph, geometry and general.
3. Nodes for parts, landmarks, symbols, stages and labels.
4. Typed relationships: part-of, located-at, connects-to, flows-to, sequence and compares.
5. Every node and relation requires page-local evidence: source ID, page number, literal quotation and normalized region.
6. Node labels must appear literally in their evidence quotation. Quotations must exist in extracted page text. Cross-page evidence and unsupported labels fail closed.
7. Each extracted node and relationship carries a confidence score; values below 0.75 block teaching rather than being silently presented as facts.
7. Optional normalized polygons and trusted crop asset identifiers; no arbitrary URLs, SVG, HTML or executable payloads.
8. Deterministic teaching sequence: overview, isolate each part, explain each evidenced relation, reconstruct the full diagram, then active recall with labels hidden.
9. Explanation links resolve to existing lesson block IDs; the engine does not author scientific facts or import questions from outside the selected curriculum.
10. Compiler produces typed visual marks, page-relative anchors, source-page aspect ratio and a step snapshot. Part focus preserves the full figure context while emphasizing the selected part; active recall hides labels but retains the target structures.
11. Added a student-facing React player at apps/web/src/components/TextbookDiagramTeacher.tsx with step navigation, lesson-block explanations, source-page attribution and optional trusted source-page image overlay. It is a reusable component and is not yet mounted on a student lesson route.

## Important boundaries

This module validates structured vision/OCR analysis; it does **not** itself run OCR, detect diagrams in PDF pages, segment pixels, infer semantic meaning from images, or generate SVG/3D geometry. Those require a separately implemented extraction/model service and renderer. It also does not prove that a proposed relation is semantically entailed merely because it includes a matching quotation; evidence selection and semantic verification need a stronger production gate.

The first slice fails closed on absent or ambiguous page evidence. It does not silently invent labels, measurements, relationships, map locations, scientific components or explanation text. Lesson wording is resolved from referenced lesson blocks by the integration/player layer.

## Next stages

1. Connect PDF page rendering and diagram-region detection to the selected official book/edition, retaining page coordinates and OCR confidence.
2. Add a vision extraction adapter returning this schema plus per-node/relation confidence and alternatives; require abstention on ambiguous regions.
3. Add a safe SVG/canvas renderer for regions, labels, callouts, connectors and reveal states, with pan/zoom and touch accessibility.
4. Add subject-aware reconstruction templates (maps, anatomical cross-sections, circuits, molecular structures, graphs) without importing external facts.
5. Add student practice: identify, label, order, trace relationships and redraw; grade only against source-backed targets.
6. Integrate into lesson presentation and student lesson routes, then add durable versioned assets and server-side access control after reviewing the persistence architecture.

## Verification

Added apps/web/tests/textbook-diagram-teaching-engine.test.mjs with 15 declarations and apps/web/tests/textbook-diagram-ocr-bridge.test.mjs with 5 declarations for page provenance, literal label grounding, confidence thresholds, relationship integrity, teaching-plan constraints, contextual part focus, progressive stages, recall masking, aspect ratio, deterministic output, limits and malformed inputs.

Tests, typecheck, lint and build are not claimed as run. GitHub Actions were not invoked.
