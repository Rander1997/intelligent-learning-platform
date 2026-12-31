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
- Never emit Arabic-Indic digits (`\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669`) in UI text, generated lesson content, question numbering, dates, counts, identifiers shown to users, logs intended for product UI, or documentation examples.
- This applies even when the surrounding interface and content are Arabic RTL.
- Normalize numeric display at the presentation boundary and add tests that reject Arabic-Indic digits in user-visible strings. Do not alter source-book text when preserving a verbatim quotation; instead retain the original source separately and normalize only the rendered product copy where fidelity rules permit.


## Numeral policy reference

- Apply the shared implementation in `apps/web/src/lib/numeral-policy.ts` to newly authored learner-facing text.
- Preserve verbatim textbook evidence and source identifiers; normalize only presentation copies.
- See `docs/NUMERAL_POLICY.md` for the product invariant and test expectations.
