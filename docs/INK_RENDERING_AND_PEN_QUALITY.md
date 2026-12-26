# Ink rendering and pen quality

## Goal

Make handwriting feel immediate and natural while preserving the original gesture. Visual smoothing must never overwrite the samples used for recognition, undo, replay or persistence.

## Implemented on 2026-12-26

- Added stroke-processing.ts with finite-point filtering, near-duplicate suppression, bounded sample count and a corner-aware smoothing pass.
- The smoothing pass preserves the first and last points and deliberately leaves sharp turns untouched. This protects letter joins, diagram corners and intentional direction changes.
- drawSmoothStroke now accepts a smoothing strength and uses processed display points only. Original stroke samples remain the source of truth.
- Added a user-facing pen smoothing range from 0% (raw) to 100% (stronger corner-aware cleanup), in 5% increments. Default is 25%, intentionally conservative.
- Added fine pen-width control from 1.0 to 8.0 in 0.2 increments, in addition to existing quick width presets.
- Persisted smoothing preference in the existing local drawing-tool settings. Older settings without this field continue to load with the default.
- Pointer coalesced samples are filtered for invalid/near-identical points and capped at 12,000 points to bound memory and rendering work on long gestures.

## Competitive research and complaint-driven decisions

Recent reports and official feedback channels for Goodnotes and Notability repeatedly mention delayed ink, overly straightened handwriting, sharp/flicked stroke endings, palm-rejection misses and coarse pen-size steps. A Goodnotes community feature request for adjustable auto-refinement has accumulated hundreds of votes; this is a user-community signal, not a representative usability study. Some users also report disappearing strokes with palm contact and latency compared with Apple Notes.

Design responses:
1. Keep raw source points immutable; only derive a display path.
2. Make smoothing adjustable and default it conservatively.
3. Preserve high-angle corners rather than averaging them away.
4. Preserve the exact first and last sample to avoid shortening the gesture.
5. Add intermediate pen widths rather than forcing users into a few coarse presets.
6. Filter duplicate pointer samples and bound extreme stroke size.
7. Keep shape recognition based on the original samples, not the smoothed rendering.

Sources:
- Goodnotes user feedback: adjustable auto-refine and unwanted flicks: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple?category_id=523211
- Notability user report requesting smoother, rounder handwriting and intermediate pen sizes (June 2026): https://www.reddit.com/r/notabilityapp/comments/1ufgu1h
- Goodnotes user report of latency compared with Apple Notes (January 2026): https://www.reddit.com/r/GoodNotes/comments/1qlnqv9
- Goodnotes user report of handwriting being over-straightened (July 2026): https://www.reddit.com/r/GoodNotes/comments/1us5oyb
- Goodnotes user report of disappearing strokes with palm contact (December 2026): https://www.reddit.com/r/GoodNotes/comments/1yo3o51
- Goodnotes feature request on stroke flicks and adjustable smoothing: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes

## Validation

Automated tests cover:
- Endpoint preservation and source immutability.
- Raw mode (0% smoothing).
- Corner preservation at strong smoothing.
- Invalid and duplicate point filtering.
- Coalesced sample compaction and endpoint preservation at the point cap.
- Smoothing preference normalization.

## Known limitations

- This is geometric denoising, not a hardware-level Apple Pencil renderer. Browser pointer APIs and device digitizers still determine input latency, pressure and palm rejection.
- Pressure/tilt-aware variable-width ink is not yet implemented.
- A dedicated live-ink layer and animation-frame batching were implemented on 26 Dec 2026; see the dedicated live-ink section below for current behavior and remaining profiling work.
- Browser testing on iPad Safari with Apple Pencil, touch palm contact, and low-power devices is required before claiming parity with native note apps.
- Smoothing is not handwriting recognition and must not be described as correcting the learner's writing or changing its semantic content.

## Dedicated live-ink rendering — 2026-12-26

The active stroke now renders on a separate transparent canvas above the committed drawing layer.

- Pointer movement no longer calls React state setters for every movement event. The active stroke and pending samples live in refs until pointer-up/cancel.
- Pointer samples are collected from getCoalescedEvents when available, with safe fallback when the API returns no samples or throws.
- New samples are drawn on the live canvas in requestAnimationFrame batches, rather than redrawing every historical stroke for every pointer event.
- Pointer-up samples are flushed before commit so the final segment is not lost.
- On commit, the persistent canvas redraws the committed stroke once using the normal smoothed renderer, then the live overlay is cleared.
- The live canvas resynchronizes to device-pixel ratio and redraws the in-progress stroke after a resize.
- Eraser mode now composites the committed canvas into the live overlay each animation frame, applies the full in-progress eraser path with destination-out, and shows a dashed cursor. The committed layer is updated once when the stroke is committed.
- The active stroke is not pushed into React state on each pointer movement, reducing render churn during handwriting.

## New tests

- Coalesced samples map to canvas-local coordinates.
- Empty/throwing coalesced-event APIs fall back to the parent pointer event.
- Non-finite coordinates are rejected.
- Incremental live segments continue from the last rendered point.
- A single-point tap creates a visible dot.

## Current boundaries

- The live path uses immediate line segments for low-latency feedback; the committed path is rendered with the adjustable smoothing algorithm. A small appearance transition can therefore occur at commit and should be checked visually on real hardware.
- The eraser preview is a temporary overlay composite; the underlying committed canvas remains unchanged until pointer-up commits the erase.
- The live overlay still runs on the main thread and browser canvas. It is not an OffscreenCanvas/worker renderer and cannot bypass OS/browser input latency.
- Pressure and tilt data are not yet mapped to variable-width strokes.
- No quantitative latency claim is made; measure pointer-to-photon latency on supported iPads and desktop browsers before setting performance targets.

## Platform guidance

The implementation follows the Pointer Events model and consumes coalesced samples where the browser exposes them. The W3C specification explains that user agents may merge pointer updates and that coalesced events recover finer-grained movement; MDN also notes that availability varies by browser. Do not assume getCoalescedEvents is universally available.
- https://www.w3.org/TR/pointerevents/
- https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents
- https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Using_Pointer_Events


## Live eraser compositing — 2026-12-26

The eraser now previews its actual effect before pointer-up. Each scheduled frame clears the live overlay, blits the committed transparent drawing canvas into it, cuts the complete active eraser path using `destination-out`, and draws a dashed size guide at the current endpoint. This avoids mutating committed strokes while the gesture is still in progress and allows cancel to discard the preview without changing saved work. The full active path is replayed per eraser frame; this is deliberately limited to eraser gestures and should be profiled with very long paths on low-powered devices.

Automated tests verify the composition order (clear → committed-canvas blit → destination-out path → cursor guide), including the final path endpoint.


## Pointer ownership and optional touch filtering — 2026-12-26

- Each in-progress stroke is now owned by the pointer ID that started it. Move, cancel and pointer-up events from a different pointer cannot append to, cancel, or commit that stroke. This prevents a second contact (including an accidental palm/finger touch) from hijacking an active pen gesture.
- Added an opt-in “ignore finger touch while drawing” setting, persisted locally across sessions. When enabled, touch pointer-down events are ignored while pen and mouse input remain available. It is deliberately opt-in because some learners draw with their fingers or passive capacitive styluses.
- This is application-level pointer arbitration, not hardware palm rejection. Browsers/OS may classify or suppress contacts before the page receives events; test with Apple Pencil and third-party styluses on target iPads.


## Pressure-aware ink — 2026-12-26

Pen samples now retain normalized PointerEvent pressure (0–1) alongside their coordinates. The live stroke renderer varies segment width with pressure, and the committed renderer replays the same per-sample pressure profile after geometric smoothing. The mapping is bounded to 0.55×–1.45× the selected base width; neutral pressure 0.5 preserves the user's chosen width. Missing or zero pressure falls back to neutral, preventing devices without pressure hardware (including Apple Pencil USB-C) from producing invisible or hairline ink. Legacy strokes without pressure metadata continue through the original constant-width renderer.

This follows the Pointer Events API's normalized pressure model and Notability's documented pressure-sensitive writing, while addressing complaints that pressure-insensitive styluses can render too faintly. It remains dependent on the browser and device exposing real pressure variation; it cannot create pressure sensitivity on hardware that lacks it. References: MDN PointerEvent pressure https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure ; Notability Apple Pencil pressure sensitivity and USB-C limitation https://support.gingerlabs.com/en-us/articles/16300204-writing-with-apple-pencil ; Goodnotes user request for legible default opacity without pressure hardware https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/filters/hot?page=3 .
