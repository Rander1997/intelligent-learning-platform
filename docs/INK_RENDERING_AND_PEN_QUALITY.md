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
- The current React canvas redraws the annotation layer when stroke state changes; a dedicated live-ink layer and animation-frame batching remain future performance work.
- Browser testing on iPad Safari with Apple Pencil, touch palm contact, and low-power devices is required before claiming parity with native note apps.
- Smoothing is not handwriting recognition and must not be described as correcting the learner's writing or changing its semantic content.
