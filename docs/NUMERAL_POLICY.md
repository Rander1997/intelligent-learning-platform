# Rander Numeral Policy

## Product invariant

All newly authored learner-facing numbers use ASCII digits only: `0 1 2 3 4 5 6 7 8 9`.
This applies to Arabic RTL screens, generated lesson text, question prompts, answer keys,
choices, dates, counters, progress labels, and visible numbering.

Arabic-Indic digits (`\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669`) and Eastern Arabic/Persian digits (`\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9`)
must not appear in newly authored presentation text.

## Source fidelity

Verbatim source-book evidence is immutable. Preserve its original characters in the
evidence record and normalize only the learner-facing presentation copy. This prevents
display normalization from corrupting provenance or the ability to compare output with
the exact source page.

## Implementation

- Shared conversion: `apps/web/src/lib/numeral-policy.ts`.
- Question generation normalizes prompts, answer keys, choices, and explanations.
- Question evidence excerpts remain verbatim.
- The lesson presentation player normalizes visible scene text, formulas, tables, charts, geometry labels, captions, page labels, and playback counters at render time; stored lesson/source records are not rewritten.
- Add regression tests for mixed Arabic/English text and both non-ASCII numeral ranges.
- Normalize other generated UI surfaces at their presentation boundary rather than
  rewriting stored source documents or identifiers.
