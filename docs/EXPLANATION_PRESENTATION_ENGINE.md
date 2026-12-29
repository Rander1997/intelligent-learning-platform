# Explanation Presentation Engine

**Status:** Engineering specification / next implementation slice  
**Scope:** Subject-neutral explanation planning, visual scene composition, deterministic animation, narration synchronization, and source-grounded quality gates.

## 1. Product objective

Turn an approved lesson into a sequence of teachable moments, not a wall of text or an automatically generated video. The engine decides **what the learner must understand next**, chooses the smallest effective representation, and presents it as readable text, a static visual, a stepwise whiteboard, a timeline, or a restrained animation.

The engine is a presentation layer over approved curriculum meaning. It must never become a second source of educational facts.

## 2. Non-negotiable invariants

1. **Exact scope:** every curriculum-derived scene is bound to country/curriculum, grade, subject, textbook edition, lesson, and approved source pages.
2. **Evidence before display:** each meaningful claim, label, formula, diagram relationship, narration segment, and assessment prompt carries source evidence. A page citation proves provenance, not semantic entailment; semantic review is a separate gate.
3. **No content padding:** if the selected lesson cannot support the requested explanation, visual, example, or number of steps, produce less and report the gap. Never fill with model memory or web content.
4. **Analogy boundary:** an external analogy may be included only as an explicitly labelled, non-assessed aid that adds no curriculum fact and can be removed without changing the lesson's learning objectives. It must not become an example to memorize or an assessment item.
5. **Source hierarchy:** Student Book is the primary conceptual source. Activity Book / Workbook supplies only exercises demonstrably aligned to that selected lesson; uncertain matches remain unlinked for teacher review.
6. **Human approval:** generated lesson plans and media remain drafts until reviewed and approved. A generated visual is not automatically authoritative.
7. **Accessible by default:** all visual information has an equivalent textual description; motion has pause/replay and a static or stepwise alternative; respect reduced-motion preferences.
8. **Device and network resilience:** scenes progressively load, render on tablet/phone, and remain understandable when audio, animation, or network access is unavailable.

## 3. Engine pipeline

```text
Approved lesson + source map
          |
          v
Concept / objective decomposition
          |
          v
Teaching-strategy planner
          |
          v
Representation selector
          |
          v
Scene and transition compiler
          |
          +------> Static SVG / HTML / Math rendering
          |
          +------> Timeline / keyframe animation
          |
          +------> Narration and caption alignment
          |
          v
Deterministic schema + source + semantic QA
          |
          v
Teacher review and approval
          |
          v
Student presentation player
```

Each stage produces a versioned artifact and can be retried independently. Changing narration must not regenerate or mutate an approved diagram. Changing one scene must not rebuild the whole lesson.

## 4. Planning model

The planner receives only:
- approved lesson blocks and their citations;
- lesson objectives and prerequisite links that were reviewed;
- subject, grade band, language, and curriculum terminology;
- source page images/text and extraction quality;
- learner accessibility settings and device capability;
- available, approved media assets.

For each objective, produce a teaching plan with:
- observable target action;
- prerequisite concepts supported by the selected source or explicitly marked as previously taught curriculum links;
- concept type: procedural, conceptual, factual, spatial, temporal, linguistic, causal, experimental, or comparative;
- likely confusion points only when evidenced by the lesson structure, teacher review, or validated learner-error data;
- chosen teaching moves and reason for each;
- evidence map;
- estimated cognitive load and segment length;
- assessment checkpoint IDs from the approved question bank.

Do not infer a student's misconception from age, speed, or a single wrong answer. A diagnosis must point to response evidence.

## 5. Representation selector

Use a rule-based, inspectable selector first; model suggestions are proposals, not authority.

| Content shape | Preferred representation | Guardrail |
|---|---|---|
| Definition / vocabulary | Highlighted term + concise explanation + source context | Preserve textbook wording where terminology is examinable |
| Procedure / calculation | Numbered whiteboard steps with persistent previous steps | Each transformation needs a source-supported rule and valid intermediate result |
| Structure / anatomy / object | Labeled static diagram, then optional reveal sequence | No invented parts, labels, proportions, or causal arrows |
| Process / change over time | Ordered frames or short timeline animation | Every state and transition must be supported by the source |
| Comparison / classification | Aligned comparison table or grouped visual | Compare only dimensions established by the lesson |
| Geography / spatial relation | Map or spatial diagram with legend and scale where available | Never fabricate coordinates, boundaries, distances, or map detail |
| History / chronology | Timeline with source-linked events | Do not infer dates or causation beyond the text |
| Language / grammar | Annotated sentence, token highlighting, transformation steps | Preserve curriculum grammar labels and examples |
| Experiment / scientific model | Schematic or safe virtual representation | Clearly distinguish textbook model from real laboratory procedure |
| Dense text / uncertain extraction | Text-first explanation with page image beside it | Do not create polished visuals from unreliable OCR |

Animations are not a default. Use motion only when it communicates sequence, transformation, direction, or cause/effect better than a static representation.

## 6. Presentation scene contract

A lesson presentation is a sequence of immutable, individually versioned scenes. Recommended initial contract:

- `sceneId`, `schemaVersion`, `order`, `objectiveIds`
- `sceneType`: `text`, `diagram`, `whiteboard`, `timeline`, `comparison`, `map`, `process`, `checkpoint`
- `title`, `learnerText`, `teacherNarration`
- `sourceEvidence[]`: source ID, edition ID, page number, region when available, verbatim excerpt, and claim/element IDs supported
- `elements[]`: stable element ID, semantic role, typed payload, accessible label, and evidence IDs
- `transitions[]`: from/to element IDs, transition type, duration, and evidence IDs
- `timing`: narration segment ID, caption segment IDs, optional word/sentence timestamps
- `fallback`: static rendering or ordered still frames
- `review`: status, reviewer, timestamp, notes, unresolved warnings
- `renderHints`: layout and device hints only; never educational facts

Keep the first renderer deliberately small and typed. Prefer a constrained scene vocabulary to arbitrary generated HTML/JavaScript. Reject unknown element types rather than executing model-authored code.

## 7. Animation and transition rules

- Represent motion as deterministic, declarative keyframes or ordered states; never depend on random timing or frame-rate-sensitive logic.
- Every animated object has a stable ID and a semantic role (for example: reveal, move, rotate, trace, highlight, transform, or connect).
- A transition must explain a source-supported change. Do not animate decorative motion that implies an unsupported physical process.
- Provide play, pause, replay, step-forward, step-back, and a persistent progress indicator.
- Keep controls touch-friendly; do not require hover.
- Default to short, purposeful motion. Avoid flashing, rapid zooms, excessive parallax, and continuous loops.
- Respect reduced-motion settings by rendering the same content as static panels or manual step-through.
- Provide captions and narration controls independently of animation.
- If animation fails or the device is constrained, fall back to the same scene's static representation without losing meaning.
- Do not make audio or animation autoplay essential to completing a learning task.

## 8. Narration and synchronization

Narration is stored per scene or short semantic segment, not as one monolithic audio file. Each segment has text, voice/language metadata, asset version, duration, and sentence/word timing where reliable.

Synchronization requirements:
- highlighting follows caption timing, not guessed character offsets;
- text remains readable while narration plays;
- learner can replay a sentence or scene without restarting the lesson;
- audio failure does not block text learning;
- regeneration of one narration segment does not change scene IDs or source evidence;
- pronunciation notes must be curriculum-supported; dialect notes are explicitly supplementary and cannot replace the curriculum form.

## 9. Source-grounding and QA gates

### Gate A — scope and provenance
- Exact subject/curriculum/grade/edition/lesson match.
- Every source reference resolves to an approved page in the selected edition.
- Every excerpt is verbatim after safe Unicode/whitespace normalization.
- OCR below the approved threshold or missing confidence blocks automatic approval.

### Gate B — semantic support
- Verify that each generated claim is entailed by its cited excerpt, not merely that the excerpt exists.
- Verify every diagram label, arrow, relationship, timeline event, formula symbol, unit, and animation state.
- If entailment cannot be established deterministically, route to a qualified reviewer. A model self-check is not proof.

### Gate C — pedagogical integrity
- Scene sequence serves a stated objective.
- Prerequisites are not silently assumed when they are absent.
- Examples and worked steps are sourced or transparently derived from source rules/data.
- Questions and answer keys are drawn from the selected lesson scope only.
- No unsupported distractor rationale, feedback, hint, or scoring criterion.

### Gate D — visual and interaction integrity
- Scene schema validates; all element references resolve; transition graph is valid and acyclic unless a reviewed loop is explicitly intended.
- Diagram labels match their evidence; no clipped content at supported breakpoints.
- Text alternatives describe the same essential information.
- Motion can be paused and reduced; keyboard and touch controls work.
- Static fallback preserves all essential meaning.

### Gate E — editorial and publication
- Reviewer sees source page beside scene and can inspect evidence per element.
- Approval is versioned and attributable.
- Rejected scenes retain reviewer feedback and are not served to students.
- Source edition changes identify affected scenes and invalidate approval where relevant.

## 10. Quality metrics

Measure learning and trust, not visual spectacle:
- source coverage and unresolved-claim rate;
- semantic-review rejection and correction rate;
- diagram/animation factual defect rate;
- objective completion and delayed retention;
- hint dependence and repeated misconception rate;
- time to understand / learner-reported clarity;
- scene render failures, fallback frequency, and device performance;
- narration-caption alignment defects;
- generation cost per reviewed and approved scene.

Do not optimize watch time, streaks, or animation count as proxies for mastery.

## 11. Benchmark lessons to preserve

Use established products as focused references, not templates to copy:
- Khan Academy: objective-linked short instruction and practice; improve transparency so learners understand what skill a recommendation addresses and why.
- PhET-style simulations: interaction can reveal relationships; do not turn a simulation into an unsupported substitute for the textbook or a real experiment.
- Duolingo: immediate feedback and approachable progression; avoid repetitive shallow drills and explain why an answer is right or wrong.
- Notability / Goodnotes: fluid annotation and direct manipulation; treat autosave, recovery, export, and rendering stability as core requirements rather than polish.
- QTI-compatible assessment systems: stable item identity, accessibility, response/scoring contracts, and portability; never assume every response type is automatically gradable.

These are design signals. Validate them with rights-cleared Iraqi textbooks, Iraqi learners/teachers, lower-powered devices, and slow/interrupted networks before claiming superiority.

## 12. Delivery sequence

1. **Contract and validators:** add typed scene schema, strict validation, source-element binding, and unit tests. No AI or animation runtime required.
2. **Static renderer:** render text, diagrams, tables, formulas, and ordered whiteboard steps with responsive layouts and accessible alternatives.
3. **Timeline runtime:** deterministic step transitions, pause/replay/manual stepping, reduced-motion fallback.
4. **Narration alignment:** segmented audio and caption synchronization with independent regeneration.
5. **Planner integration:** map approved universal lesson blocks to proposed scenes; keep all outputs in draft.
6. **Editorial review:** side-by-side source/evidence inspection and per-element approval.
7. **Student player:** offline-capable text-first playback, progress recovery, and measured performance.
8. **Pilot and evaluate:** representative language, mathematics, science, humanities, and geography lessons; do not generalize from one subject.

## 13. Explicit non-goals for the first implementation

- No arbitrary model-generated JavaScript, HTML, or SVG execution.
- No unrestricted web search to fill lesson gaps.
- No mandatory 3D avatars or real-time video generation.
- No animation where a static diagram is clearer.
- No automatic publication without human review.
- No claims that citation presence alone proves factual correctness.

## Diagram geometry validation

All textbook diagram shapes must pass the shared `isSimpleDiagramPolygon` guard before teaching compilation or semantic verification. The guard rejects repeated vertices, collapsed edges, adjacent collinear backtracking, zero-area shapes and self-intersections. The extraction pipeline reuses the same validator as direct compilation so provider output cannot bypass geometry safety by entering through another path. Invalid geometry remains in review and is never published as a ready-to-teach diagram.
