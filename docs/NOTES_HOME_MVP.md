# Notes Home MVP

**Branch:** `feat/notes-home-mvp`  
**Scope:** Notes home screen only. The writing canvas, editor toolbar, ink tools, page navigation and AI actions are intentionally outside this slice.

## Product behavior

- Arabic-first, right-to-left home screen with tablet-first responsive layout.
- Six subject notebooks matching the supplied `design/notes-preview.html` home catalogue: Mathematics, Physics, Chemistry, Biology, English and Arabic.
- Each notebook has a stable subject ID, a dedicated inline SVG glyph and the prototype's subject color.
- Search filters notebook titles and normalizes common Arabic orthographic variants (hamza forms, diacritics, tatweel, final alif maqsurah and taa marbuta) without changing the displayed subject names.
- Grid/list presentation can be switched without navigating away.
- Font controls change the home screen typography: IBM Plex Sans Arabic/native sans-serif, serif reading style, or Tahoma; font size is adjustable from 14px to 22px.
- No emoji assets are used. Icons are inline SVG artwork.

## Persistence and failure behavior

- View, font family and font size are stored in browser localStorage under `rander.notes.preferences.v1`.
- The subject catalogue is stored separately under `rander.notes.notebooks.v1`. Restoration is constrained to the canonical subject IDs and icon identities; invalid colors, empty names and oversized descriptions fall back or are bounded.
- Storage access and JSON parsing are guarded. If browser storage is disabled, full or malformed, the screen remains usable with canonical defaults for the current session.
- This is device-local persistence only. It is not account storage, cloud backup or cross-device synchronization.

## Accessibility and responsive behavior

- The document uses Arabic language and RTL direction from the application root.
- Search has a programmatic label and search landmark.
- Grid/list controls expose pressed state; font choices expose selected state; the settings disclosure exposes expanded state.
- Keyboard focus is visibly indicated. Decorative SVGs are hidden from assistive technology.
- Layout adapts from tablet/desktop grids to compact two-column and single-column phone layouts. Reduced-motion preferences disable entrance animations.

## Development

From the repository root:

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm dev
```

Open `http://localhost:3000/notes`.

## Acceptance checks

- [ ] Compare the six notebook tiles, colors, spacing and glass treatment against `design/notes-preview.html`.
- [ ] Verify grid/list switching and search on tablet portrait and landscape.
- [ ] Verify Arabic search with hamza variants and diacritics.
- [ ] Change font family and size, reload, and confirm preferences restore.
- [ ] Confirm malformed or blocked localStorage does not prevent the home screen from rendering.
- [ ] Check phone widths, keyboard navigation, visible focus and reduced motion.
- [ ] Run all repository checks and review the generated production build before calling the slice complete.
