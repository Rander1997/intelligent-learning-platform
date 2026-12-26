# Repository Instructions

## Permanent Rule: Top Editor Toolbar

The reference implementation is `apps/web/public/notes-editor/index.html`.

This toolbar is a permanent product requirement and must remain visually and behaviorally unchanged:

- It appears at the top of every notebook, whether new or existing.
- It appears at the top of every opened or imported file, including PDFs and images.
- Never move, redesign, restyle, replace, or remove it.
- Preserve its two frames:
  - Fixed frame: Back, Undo, Redo.
  - Scrollable, reorderable tools frame.
- Preserve the existing interaction model:
  - First tap selects a tool.
  - Second tap on the selected tool opens its options.
  - The user's saved button order is retained.
- New tool buttons may be added only inside the existing tools frame and must follow its current style.
- Refactoring into components is allowed only when the rendered appearance and behavior remain exactly the same.
- Bug fixes and feature improvements are allowed, provided they do not violate these constraints.
- If a requested task would require changing the toolbar's position or design, stop and ask the repository owner for approval before making that change.

Before changing notebook, PDF, image, editor-shell, or toolbar code, inspect the reference implementation and verify that the change preserves this rule. Do not treat this instruction as optional or override it with general design preferences.
