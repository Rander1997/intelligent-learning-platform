# Textbook Diagram Understanding and Teaching Engine

**Updated:** 27 December 2026  
**Status:** Domain contracts, OCR bridge, provider-neutral extraction orchestration and student player implemented. A production vision provider, official-source resolver, semantic verifier and student-route integration are not yet connected.

## Product definition

Rander's teacher is the application. When a learner opens a lesson, Rander must find the actual map, cell, nucleus, circuit, chemical structure, physical diagram, graph or geometry figure on the selected official textbook page; understand its components and relationships; reconstruct it faithfully; explain it in the lesson's own language; then test recognition, labeling, relationships and recall.

This is not a generic slide editor and not a replacement library of external scientific pictures. The textbook page is the source of truth. Any external model may be used as a perception tool only; it must not add labels, facts, examples, questions, measurements or visual content that the selected page does not support.

## Global product research and design decisions

| Product / system | Strong ideas to adopt | Product-fit limitation / design response in Rander |
|---|---|---|
| BioDigital Human | Selectable 3D structures, guided tours, spatial relationships, labels, custom authoring and interactive quizzes | A high-quality anatomy library is still a separately authored reference collection. Rander must first reproduce the student's exact figure and edition; 3D is an optional representation only when the source supports it. |
| Visible Body Suite / Courseware | Dissection, cross-sections, animations, 3D flashcards, quizzes, tours and course assignments | Specialized life-science content and separate individual / courseware products. Rander's diagram engine must be subject-neutral and lesson/page-specific, not require a student to leave the current textbook lesson. |
| PhET | Learner-controlled scientific variables, prediction, experimentation and whole-class demonstrations | A simulation answers a different learning need from memorizing a static textbook diagram. Rander should use simulation only when a textbook concept calls for it, and retain a source-faithful static diagram mode. |
| Esri MapMaker | Curated interactive maps, guided geography/history/science lessons, 2D/3D atlas and device-friendly access | A world atlas is not the map printed in a particular schoolbook. Rander must reconstruct the exact source map and preserve its boundaries, symbols and labels. |
| Google Document AI layout parser | Figure/table/layout recognition and preservation of document context rather than flattening a page into plain OCR | Layout detection identifies a figure region but does not by itself teach the figure, verify scientific relationships or test recall. Rander adds semantic checks and pedagogical sequencing after region detection. |
| Technical diagram understanding research (2026 survey) | Treat diagrams as structured graphs of labels, shapes, arrows, groups and hierarchy; evaluate nodes and edges separately | The survey reports persistent hallucinated content and failures around arrows, grouping and hierarchy, with no consistently high-performing method across all flowchart cases. Rander therefore uses independent evidence and verifier gates for every node, relation and lesson mapping. |
| Human anatomy platform evaluation (mixed-methods study) | Compare navigation, visualization, customization and capture/markup as separate learner needs | Student feedback differed across products: some were valued for navigation/customization, others for capture/markup; reports also included unnecessary features or weak usability. Rander keeps one focused textbook-diagram workflow rather than importing a large generic feature surface. |
| GIS education implementation review | Use curated maps and guided learning workflows | A systematic review found recurring adoption barriers including limited language support, technical support and continuity of development, plus narrow tool scope. Rander's map lessons are embedded in Arabic curriculum context and share one cross-subject engine. |

### Research references

- BioDigital Human: https://www.biodigital.com/product/the-biodigital-human
- BioDigital Human Studio authoring: https://www2.biodigital.com/product/human-studio
- BioDigital content standards and expert review: https://www.biodigital.com/p/content-standards-and-development-process
- BioDigital individual-plan limits and school/business distinction (current help page): https://support.biodigital.com/hc/en-us/articles/360000055447-What-subscriptions-do-you-offer
- Visible Body student learning: https://www.visiblebody.com/student-learning
- Visible Body Suite and Courseware feature split: https://www.visiblebody.com/anatomy-and-physiology-apps/
- Visible Body 3D tours, flashcards and study tools: https://www.visiblebody.com/anatomy-and-physiology-apps/vb-suite
- PhET whole-class inquiry and interactive lecture demonstrations: https://phet.colorado.edu/ps/teaching-resources/teaching-with-phet/whole-class
- Esri National Geographic MapMaker: https://www.esri.com/en-us/industries/k-12-education/mapmaker
- Google Document AI layout parser: https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk
- Technical diagram understanding survey (2026): https://www.mdpi.com/2078-2489/17/2/165
- Human digital anatomy platform evaluation: https://pmc.ncbi.nlm.nih.gov/articles/PMC11102696/
- GIS implementation limits in education (systematic review): https://www.mdpi.com/2220-9964/11/12/592

The practical differentiation is not "more animations". It is **automatic reconstruction of the exact textbook figure + verified explanation + guided redraw + active recall**, with no unsupported additions.

## Implemented architecture

### 1. Diagram domain and teaching compiler

File: \`apps/web/src/lib/textbook-diagram-teaching-engine.ts\`

- Versioned document bound to one lesson, official source ID, page number and page dimensions.
- Subject-neutral diagram families: anatomy, geography/maps, circuits, chemistry, physical models, processes, graphs, geometry and general diagrams.
- Typed nodes and relationships with source-page quotations, normalized evidence regions, confidence and explicit lesson explanation-block IDs.
- Cross-page references, unsupported labels, invalid shapes, unknown relationship endpoints, low-confidence semantics and explanation blocks outside the selected lesson are rejected.
- Deterministic teaching plan: overview, one-part focus, relation explanation, progressive node-by-node reconstruction, hint-free active recall and a separate answer-review stage. Interactive SVG hotspots reveal only the selected part\’s lesson-mapped explanation; hotspots are disabled during recall. Every part and relation is explicitly mapped to lesson explanation-block IDs; invalid or out-of-lesson mappings are rejected.
- Reconstruction adds the figure in a stable sequence; relation connectors appear only after both endpoints have been reconstructed.
- Part focus retains the full figure context while highlighting the selected label.

### 2. OCR evidence bridge

File: \`apps/web/src/lib/textbook-diagram-ocr-bridge.ts\`

- Reuses existing PDF OCR word boxes and reading-order segmentation.
- Preserves exact page text, normalized OCR line regions, text direction and confidence.
- Creates evidence anchors only when a quote appears literally in the selected OCR line.
- Flags missing or weak OCR and mixed-direction text.
- OCR is a source-label/evidence aid; it is not claimed to detect the diagram's shapes.

### 3. Source-to-teaching extraction orchestration

File: \`apps/web/src/lib/textbook-diagram-extraction-pipeline.ts\`

The orchestration now defines strict, provider-neutral interfaces:

1. An \`OfficialCurriculumDiagramPageResolver\` must authorize the lesson/source/page and return an official-curriculum asset ID plus trusted OCR/page dimensions. Personal PDF uploads are explicitly rejected by this path.
2. A \`DiagramVisionProvider\` receives the official page asset ID, OCR lines and the \`selected-official-page-only\` grounding policy. It returns a diagram region, component polygons, labels, relations and confidence scores.
3. The pipeline checks all geometry against the detected figure region and resolves each node/relation quotation against the exact OCR line.
4. Every visual component and relation must map to one or more explanation blocks belonging to the selected lesson. The engine does not attach the first lesson paragraph indiscriminately to every component.
5. A separate \`DiagramSemanticVerifier\` must confirm every node and relation against the actual page image and page text. Missing, rejected, uncertain or extra verification IDs block publication.
6. Only then does the deterministic teaching compiler produce a student-facing diagram lesson.

The resolver must return the exact lesson blocks in the same order as the requested block IDs; missing, duplicate, reordered or foreign lesson blocks are rejected before the vision model runs. The vision and verifier receive the actual authorized lesson text, not just opaque block IDs. This closes a critical grounding gap: a model cannot claim that a part is explained by a block it has never been given, and the verifier must approve each mapping.

The provider interfaces are deliberately injectable. They prevent vendor lock-in and allow test doubles, but **they are not a connected vision model, OCR service, database resolver or semantic-verification model**. No production provider credentials or model endpoints were found/configured in the repository during this change.

### 4. Student diagram player

Files:
- \`apps/web/src/components/TextbookDiagramTeacher.tsx\`
- \`apps/web/src/components/TextbookDiagramTeacher.module.css\`

The Arabic RTL player supports lesson-block explanations, source page attribution, a trusted source-page image overlay, detected-region cropping, step navigation, accessible tap/keyboard hotspots and a progressive rebuild. The original source image is hidden during reconstruction and active recall so labels printed on the textbook page cannot leak the answer; a separate answer-review step reveals the full source again. It is a reusable component; it has not yet been mounted on a student lesson route because the required server-side official source resolver and model services do not exist yet.

## Safety and curriculum boundaries

- The source resolver must authorize official curriculum assets and must never route student personal uploads into the official-curriculum pipeline.
- Vision may describe only what is present in the selected source page; it cannot import external labels, facts, maps, measurements or diagrams.
- Node labels must match literal page OCR evidence. Each relation must have page-local text or visual evidence and independent semantic verification. Every mapped explanation block must be part of the selected lesson, and every mapping must receive explicit verifier approval.
- Confidence below 0.75 blocks a node or relation.
- OCR confidence below 0.65 blocks automatic vision extraction and requests review.
- Ambiguous model output must abstain; a visually polished but unsupported diagram is worse than asking for human review.
- The semantic verifier is an additional gate, not a substitute for a teacher approval policy where the curriculum requires it.
- No external questions or exercises are generated by this diagram engine.

## Tests added

- \`apps/web/tests/textbook-diagram-teaching-engine.test.mjs\`: 16 declarations.
- \`apps/web/tests/textbook-diagram-ocr-bridge.test.mjs\`: 5 declarations.
- \`apps/web/tests/textbook-diagram-extraction-pipeline.test.mjs\`: 11 declarations.

**41 focused test declarations in total. They have not been executed.** Typecheck, lint and production build are also unverified. GitHub Actions were not invoked.

## Remaining production work

1. Implement the official curriculum asset resolver against the repository's real data model and server authorization; do not accept client-supplied page IDs as proof of access.
2. Implement and configure a vision provider that can inspect the rendered page image and return structured figure regions, polygons, labels and relations.
3. Implement an independent semantic verifier that can abstain and report per-node/per-relation decisions.
4. Add a teacher review surface for low-confidence, rejected and uncertain extractions; retain evidence overlays and page coordinates.
5. Connect page rendering/cropping and the student player to the official lesson route.
6. Add subject-specific reconstruction renderers: geographic boundaries and map symbols; cell/anatomy cross-sections; circuit paths and symbols; chemical structures; physics vectors and diagrams; geometry constructions and graphs.
7. Add practice modes: locate, identify, label, trace a relationship, order a process, reconstruct and redraw. Grade only against the verified source diagram.
8. Persist versioned diagrams and verification decisions server-side only after the current repository persistence and permission architecture has been reviewed.

## Verification status

The files and GitHub commits were reviewed through repository APIs. Tests, typecheck, lint and build have not been run in a local checkout. No CI or GitHub Actions were started.


## Latest grounding hardening

The trusted resolver now supplies the actual lesson explanation blocks (IDs, optional titles and source-authored body text) alongside the authorized official page. The pipeline checks exact ID order, uniqueness and bounded content before calling vision. Both vision and semantic verification receive these lesson blocks. The verifier must return explicit approvals for each mapping in the form \`node:<nodeId>:<blockId>\` or \`relation:<relationId>:<blockId>\`; incomplete, duplicate or extra mapping approvals prevent the diagram from becoming ready for teaching. The player continues to display the original lesson block text rather than model-authored replacement explanations.


### Verifier output integrity

Verifier approvals are treated as a strict set, not normalized into one: duplicate IDs, duplicate mappings, malformed entries, unknown approvals and incomplete mappings all block readiness. This avoids a permissive verifier response being silently accepted after filtering.
