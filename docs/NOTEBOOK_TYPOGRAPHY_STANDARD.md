# Notebook typography and text consistency

## Product intent

Rander uses a Notability-inspired note typography scale without copying proprietary font files or claiming pixel-identical rendering. On Apple platforms the browser's native system font stack is preferred; IBM Plex Sans Arabic is the cross-platform Arabic fallback. This keeps Arabic legible and avoids forcing a web-downloaded font when the OS already has a suitable native face.

## Stable text presets

| Preset | Size | Line height | Weight |
|---|---:|---:|---:|
| Main title | 28px | 1.30 | 700 |
| Section heading | 20px | 1.40 | 600 |
| Body | 16px | 1.55 | 400 |
| Caption | 12px | 1.50 | 400 |

The default body size is 16 CSS pixels (approximately 12 CSS reference points). CSS pixels are not guaranteed to equal native app points on every display.

## Direct formatting

When one text annotation is selected, the toolbar exposes:
- A named preset or custom style.
- Font size from 12 to 36px.
- Line spacing from 1.25 to 2.00.

Choosing a preset applies size, spacing and weight together. Changing size or spacing switches the item to a custom style. The resulting values are stored on the annotation, so changing the global default does not silently rewrite old notes.

## Backward compatibility and safety

- Existing text annotations without a preset or line-height continue to load and use the body defaults.
- Font size is normalized to 8–72px for rendering; persisted legacy validation retains its existing accepted range.
- Optional line height is validated within 1.00–2.50; optional weight is limited to 400, 600 or 700.
- Unknown preset identifiers are rejected during workspace validation.
- The existing local workspace backup and recovery flow remains in place; invalid data must not replace the committed workspace.
- Settings are local to the text annotation and do not yet sync across devices because workspace persistence remains device-local.

## Competitive learning and complaint-driven decisions

Notability's release notes show continued work on text rendering, mixed font sizes and page movement. Community feedback repeatedly describes line-height changes that create excessive blank space, unpredictable text-box sizing, font changes after app updates, inconsistent text-to-ink sizing, and web/iPad ink alignment drift. These are community reports, not a representative satisfaction survey.

Rander's responses:
1. Store line-height per text item rather than silently inheriting a changing global value.
2. Offer intermediate line-spacing values rather than only coarse choices.
3. Keep named presets but allow custom values without destructive reformatting.
4. Apply the same system-font stack and sizing tokens across lesson content and annotation text.
5. Keep text style metadata with the annotation so duplication and page movement preserve its appearance.
6. Do not claim cross-device alignment or synchronization until the same rendering and storage engine is available on those clients.

Sources:
- Notability App Store release history, including text rendering improvements and page movement: https://apps.apple.com/sk/app/notability-ai-notes-study/id360593530?platform=ipad
- Community report of excessive line spacing and differences between cloud and older note engines (Dec 2026): https://www.reddit.com/r/notabilityapp/comments/1ybc71w/line_spacing/
- Community report of text-box resizing, line spacing and font-variant controls (Mar 2025): https://www.reddit.com/r/notabilityapp/comments/1j8sotb
- Community report of default font and ruled-template changes (Mar 2026): https://www.reddit.com/r/notabilityapp/comments/1rr3fnr
- Community request for consistent text-to-ink font size (Feb 2026): https://www.reddit.com/r/notabilityapp/comments/1qzjzq5
- Community report of web/iPad ink and text misalignment (Sep 2026): https://www.reddit.com/r/notabilityapp/comments/1wpve0g

## Known limitations and next validation

- Font metrics vary by installed fonts and browser/OS; identical CSS values do not guarantee identical glyph geometry.
- No actual Notability font files are bundled or copied.
- The current notebook annotation model supports plain text only, not rich text spans or per-word formatting.
- Cross-device sync and pixel-coordinate annotation alignment are not implemented.
- Test rendering on Arabic, English, numerals, mixed-direction text, iPad Safari, desktop Chromium and exported PDF before calling the typography experience production-ready.
