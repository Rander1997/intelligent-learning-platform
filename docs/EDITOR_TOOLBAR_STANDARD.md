# Unified Editor Toolbar Standard

## Authority

The owner-provided reference file `rander-notebooks(2).html` is the visual and interaction authority for all user-facing page, notebook, and document editing surfaces. The shared React implementation is `apps/web/src/components/notes/InkBar.tsx`.

## Non-negotiable layout

- There is exactly one editor toolbar per active editing surface.
- The toolbar is positioned at the top of the editing surface and remains visible while the page scrolls.
- The toolbar has three horizontal regions:
  1. A fixed Back control.
  2. One horizontally scrollable, non-wrapping tool strip.
  3. A fixed action region for Undo, Redo, Share, More, and Paper.
- Tool buttons never wrap onto a second row. On narrow screens, the center region scrolls horizontally; the fixed regions remain visible.
- New Page and the next-tools arrow are placed at the end of the horizontally scrollable strip, matching the reference.
- Tool options appear in the same toolbar system directly below the main strip. They must not become a separate floating or unrelated toolbar.
- Use the same sizing, spacing, pill surfaces, icon language, active state, and responsive behavior on every editing surface.

## Canonical tool inventory and order

1. Fountain pen
2. Ballpoint pen
3. Gel pen
4. Fine pen
5. Arabic calligraphy pen
6. Neon pen
7. Brush
8. Pencil
9. Highlighter
10. Eraser
11. Text
12. Masking tape
13. Audio recording
14. Laser pointer
15. Ruler
16. Finger writing
17. Lasso / select and move
18. Shapes
19. Sticky note
20. Image

The horizontal strip then includes the reference's New Page and next-tools controls. Do not add an extra browse/cursor icon; selection and movement are represented by the reference's lasso tool.

Use custom, consistent SVG icons only. Do not use emoji or substitute icon styles.

## Interaction rules

- First tap selects the tool.
- Second tap on the already-selected tool opens or closes its options.
- Tool options (color, thickness, opacity, eraser mode, shape type, and applicable settings) remain attached to this toolbar.
- Preserve each editor's underlying data model and working behavior when connecting the shared toolbar. A visual control must not be presented as functional if its action is not implemented for that editor.
- Selection-specific formatting and geometry controls belong in the toolbar's contextual/options region, not in a competing tool dock.
- Undo/Redo and page actions must use the active editor's real history and page operations.
- Never create a second pen/eraser/text/shape/image toolbar elsewhere on the same editing surface.

## Scope

Apply this standard to every interactive surface where a user writes, draws, annotates, inserts or manipulates content on a page, notebook, PDF, or image. Structured administrative forms and ordinary metadata fields are not page-editing toolbars; they must not introduce an alternative drawing or annotation toolbar.

## Implementation notes

- Reuse the shared `InkBar` component; do not recreate tool strips per page.
- Keep the tool inventory and order centralized in `EDITOR_TOOL_ORDER`.
- Keep tool settings persistent where supported and preserve local document data.
- Do not remove a document capability just to remove its old button: move the capability into the shared toolbar or its contextual/options region.
- Use ASCII digits (0-9) in all new UI text, including Arabic RTL interfaces.
