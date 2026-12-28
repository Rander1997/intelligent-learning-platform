# Unified Editor Toolbar Standard

## Authority

The owner-provided reference file `rander-notebooks(2).html` is the visual and interaction authority for all user-facing page, notebook, and document editing surfaces. The shared React implementation is `apps/web/src/components/notes/InkBar.tsx`.

## Non-negotiable layout

- There is exactly one editor toolbar per active editing surface.
- The toolbar is positioned at the top of the editing surface and remains visible while the page scrolls.
- The toolbar has three horizontal regions:
  1. A fixed Back control.
  2. One horizontally scrollable, non-wrapping tool strip.
  3. A fixed action region for Undo, Redo, Share, More, Paper, and New Page.
- Tool buttons never wrap onto a second row. On narrow screens, the center region scrolls horizontally; the fixed regions remain visible.
- Tool options appear in the same toolbar system directly below the main strip. They must not become a separate floating or unrelated toolbar.
- Use the same sizing, spacing, pill surfaces, icon language, active state, and responsive behavior on every editing surface.

## Canonical tool inventory and order

1. Browse / select
2. Fountain pen
3. Ballpoint pen
4. Gel pen
5. Fine pen
6. Arabic calligraphy pen
7. Neon pen
8. Brush
9. Pencil
10. Highlighter
11. Masking tape
12. Eraser
13. Lasso / select and move
14. Shapes
15. Text
16. Sticky note
17. Image
18. Ruler
19. Laser pointer
20. Finger writing
21. Audio recording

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
