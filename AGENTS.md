# Instructions for AI coding agents

## Mandatory numeral policy

- Write every numeric digit with ASCII digits only: `0123456789`.
- Never emit Arabic-Indic digits `٠١٢٣٤٥٦٧٨٩` or Eastern Arabic/Persian digits `۰۱۲۳۴۵۶۷۸۹` in learner-facing text, generated explanations, summaries, examples, questions, answers, labels, dates, counters, filenames, or ordinary newly authored content. The only permitted source-code occurrences are the explicit conversion map and regression-test fixtures that prove the conversion; policy documentation may name the forbidden forms when explaining the rule.
- This rule applies even when the surrounding language is Arabic and the layout is RTL. Language direction must never change the digit system.
- Normalize learner-facing/generated text with `toAsciiDigits` from `apps/web/src/lib/numeral-policy.ts` at the presentation boundary. Validate authored data and add tests when introducing a new content pipeline.
- Preserve immutable raw source evidence exactly when required for curriculum traceability or legal/audit fidelity. Convert digits only in its learner-facing presentation copy; never rewrite the original source artifact or falsify an evidence quotation.
- Do not rely on locale-sensitive number formatting that can emit non-ASCII digits. Explicitly request Latin numbering where a formatter is used, and test its output.
- Before completing a change, scan newly added/modified user-facing strings and tests for forbidden digits. Tests must prove both Arabic-Indic and Eastern Arabic/Persian digits normalize to ASCII.

This is a permanent cross-agent rule. It applies to every human or AI contributor, including future ChatGPT sessions and external coding agents. It must not be weakened or silently removed.


## Lesson presentation and diagram synchronization

- Keep lesson presentation data declarative and typed. Never execute authored HTML, JavaScript, CSS, or arbitrary SVG.
- Every visual must retain valid `sourceBlockIds`; geometry construction elements must retain their own source evidence.
- If a narration cue controls a geometry step, its `geometryStep.visualId` must resolve to a geometry visual in the same scene, its integer `stepIndex` must be within the construction's declared step count, and the cue's `blockId` must be included in that visual's source links.
- Preserve geometry-step targets when duplicating scenes by remapping visual IDs. Remove dependent cues when their geometry visual is removed. Add regression tests for both lifecycle operations.
- Keep legacy scenes without geometry-step cues working through the existing progress-track behavior. Do not imply that authored cue timing is automatic speech recognition or audio alignment.
- Study relevant global products, but translate their strengths into Rander's curriculum-grounded model; do not copy a generic whiteboard workflow that loses textbook provenance.
