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

## Explicit non-goals / remaining work

This module is a domain compiler, not yet a visible renderer. It does not provide drag editing, snapping, dynamic mathematical constraints, 3D, simulation, audio, asset storage, persistence, teacher approval, or server-side authorization. The next integration step is a safe SVG renderer in the lesson player, followed by a teacher authoring UI and a source-evidence preview. Do not claim those capabilities until implemented and verified.

## Verification

`apps/web/tests/lesson-visual-construction-engine.test.mjs` adds focused test definitions for source provenance, bounds, dependency ordering, degenerate geometry, derived orthogonal lines, invalid point dependencies, reveal steps and reduced motion. Presentation tests also cover geometry visual validation and source-evidence rejection. They have not been executed in this environment. GitHub Actions were not invoked.
