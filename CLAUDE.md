# Repository Instructions

## Permanent Rule: One Unified Editor Toolbar

The owner-provided reference file `rander-notebooks(2).html` defines the required editor toolbar design and interaction. The implementation standard is documented in `docs/EDITOR_TOOLBAR_STANDARD.md`.

- Every user-facing page, notebook, PDF, image, or canvas editing surface must use the same shared toolbar component: `apps/web/src/components/notes/InkBar.tsx`.
- There must be one editor toolbar only. Never add a separate pen, pencil, highlighter, eraser, text, shape, image, or selection toolbar elsewhere on an editing surface.
- Keep the fixed Back region, horizontally scrollable non-wrapping tool strip, and fixed Undo, Redo, Share, More, Paper, and New Page action region in the same arrangement as the approved reference.
- Keep all tool options and selection-specific editing controls inside the same toolbar system.
- First tap selects a tool; a second tap on the selected tool opens or closes its options.
- Use the centralized `EDITOR_TOOL_ORDER` and custom SVG icons. No emoji.
- Preserve existing editing capabilities and document data. Move their controls into the shared toolbar instead of deleting functionality.
- Do not show controls as functional unless the current editor actually implements their action.
- Structured metadata forms are not page-editing surfaces and must not add alternate drawing/annotation toolbars.
- Before changing editor code, inspect this standard and verify that all affected editing surfaces continue to use the same toolbar.

## Permanent Rule: Curriculum Evidence and Content Boundaries

- Treat the exact owner-approved textbook edition and selected lesson as the authority for all official curriculum teaching content.
- Every curriculum-derived explanation, summary, example, worked solution, exercise, question, distractor, answer key, diagram label, chart value, timeline event, narration cue and animation claim must be traceable to the selected lesson's permitted source evidence.
- Do not add external examples, exercises, questions, distractors, facts or answer keys to official curriculum material. External context may be used only as clearly labeled optional clarification when explicitly allowed; it must never become a source for assessment or required lesson content.
- Keep Student Book and Activity Book roles separate. The Student Book is the conceptual authority; the linked Activity Book may supply aligned practice and its own explicitly supported answer evidence.
- Never treat a citation's presence as proof that a claim is supported. Verify claims against the cited passage and abstain when evidence is missing, ambiguous, out of scope or low quality.
- Preserve source page/section, edition, extraction/OCR quality and claim-level evidence. Human owner/editor approval remains mandatory before official publication.
- Keep student-owned PDF content private and separate from the owner-managed official curriculum catalogue.
- Do not describe a prototype, local-only feature, document, mock record or unverified AI result as production functionality.

## Permanent Rule: ASCII Digits

- Use English/ASCII digits only: `0 1 2 3 4 5 6 7 8 9`.
- Never emit Arabic-Indic digits (`٠١٢٣٤٥٦٧٨٩`) in UI text, generated lesson content, question numbering, dates, counts, identifiers shown to users, logs intended for product UI, or documentation examples.
- This applies even when the surrounding interface and content are Arabic RTL.
- Normalize numeric display at the presentation boundary and add tests that reject Arabic-Indic digits in user-visible strings. Do not alter source-book text when preserving a verbatim quotation; instead retain the original source separately and normalize only the rendered product copy where fidelity rules permit.


## Numeral policy reference

- Apply the shared implementation in `apps/web/src/lib/numeral-policy.ts` to newly authored learner-facing text.
- Preserve verbatim textbook evidence and source identifiers; normalize only presentation copies.
- See `docs/NUMERAL_POLICY.md` for the product invariant and test expectations.
