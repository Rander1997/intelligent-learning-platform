# Educational Geometry Construction Engine

**Status:** deterministic, source-linked construction compiler, controlled SVG rendering in the lesson player, and test definitions added. Teacher authoring/editor and persistence remain separate implementation stages.

## Why this layer exists

A lesson presentation needs more than generic polygons and decorative SVG. It needs reproducible, stepwise construction data that can explain geometry without executing arbitrary markup or silently inventing measurements. This engine is subject-neutral at the lesson boundary, while its first specialized domain is plane geometry.

## Competitive design study

- **GeoGebra** provides a construction protocol that can be stepped and animated, plus constrained points and slider-driven animation. Rander adopts explicit construction order, deterministic stepping and bounded motion; it does not embed an unrestricted algebra/geometry runtime. Official references: [Construction Protocol](https://geogebra.github.io/docs/manual/en/Construction_Protocol/), [Animation](https://geogebra.github.io/docs/manual/en/Animation/).
- **Desmos Geometry** supports construction, measurements, transformations and dynamic objects. Rander adopts typed geometric dependencies and progressive construction; it keeps the lesson narrative and textbook evidence attached to every visual. Official references: [Getting Started](https://help.desmos.com/hc/en-us/articles/15316366009997-Getting-Started-Desmos-Geometry), [Geometry User Guide](https://help.desmos.com/hc/en-us/articles/25041924352909-Desmos-Geometry-Tool-User-Guide).
- **GeoGebra/Desmos design trade-off:** free-form mathematical tools are powerful, but can introduce an open-ended workspace where a learner can lose the intended teaching sequence. Rander's construction document is deliberately constrained to a lesson's authored evidence and explicit reveal steps. This is a product design risk analysis, not a claim that users universally complain about those products.

## Domain contract

File: `apps/web/src/lib/lesson-visual-construction-engine.ts`

- Typed primitives: points, segments, lines, rays, circles, angles, polygons, parallel/perpendicular constructions, labels and explicitly authored measurements.
- Normalized coordinates in the 0..1 range.
- Every item references one or more existing lesson evidence block IDs.
- Dependencies must be declared earlier; forward references and cycles are rejected.
- Unique IDs, finite numeric values, bounded counts, bounded labels and valid reveal-step indices are enforced.
- Degenerate lines, angles and zero-area polygons are rejected.
- Parallel/perpendicular geometry is derived only from authored line endpoints and a through-point.
- Measurements are displayed exactly as authored; this engine does not calculate or invent textbook values.
- A deterministic step snapshot reveals each construction only at its authored step.
- Reduced-motion mode preserves geometry while removing ghost emphasis.

## Presentation-player integration

The `geometry` presentation visual delegates validation to this compiler. The player renders points, paths, circles, angle arcs, labels and authored measurements through controlled SVG elements; it never injects arbitrary SVG markup. A scene's semantic `progress` track drives the construction reveal step, so the diagram can build progressively in sync with the presentation timeline. Source-block references are checked before the presentation can compile.

## User-feedback signals translated into safeguards

Public reviews and community discussions are anecdotal rather than a representative usability study, but recurring themes are useful design warnings:

- Some GeoGebra users describe a powerful feature set paired with a clunky or unintuitive interface and a learning curve; other reports mention lag, loading delays or device-specific failures. Sources: [G2 GeoGebra reviews](https://www.g2.com/products/geogebra/reviews?qs=pros-and-cons), [Reddit discussion](https://www.reddit.com/r/math/comments/1738b50), [research report on student technical issues](https://link.springer.com/article/10.1007/s40751-024-00141-0).
- A 2026 teacher discussion contrasts GeoGebra's broader measurement/construction tools with Desmos Geometry's simpler navigation and more limited tool set. This suggests a design tension, not a universal verdict: [r/matheducation comparison](https://www.reddit.com/r/matheducation/comments/1ud0n97).
- Rander's response is to keep the student-facing player focused on the current teaching objective, use authored construction order instead of exposing a dense general-purpose toolbar, bound scene complexity, and keep the geometry payload declarative. The player can reveal a construction gradually without asking the student to learn a full authoring environment first.
- The current engine does not yet benchmark frame rate or enforce a renderer-level per-frame budget. The bounded number of constructions is a first safety measure, not proof of performance on every device.

## Explicit non-goals / remaining work

The player currently renders a compiled snapshot and can reveal authored steps through scene progress; it is not yet a geometry authoring workspace. It does not provide drag editing, snapping, dynamic mathematical constraints, interactive measurements, 3D, scientific simulation, audio, asset storage, persistence, teacher approval, or server-side authorization. A teacher authoring UI and a richer source-evidence inspector remain follow-on work.

## Verification

`apps/web/tests/lesson-visual-construction-engine.test.mjs` adds focused test definitions for source provenance, bounds, dependency ordering, degenerate geometry, derived orthogonal lines, invalid point dependencies, reveal steps and reduced motion. Presentation tests also cover geometry visual validation and source-evidence rejection. They have not been executed in this environment. GitHub Actions were not invoked.
