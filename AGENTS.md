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
