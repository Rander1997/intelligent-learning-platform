# Rander launch readiness and release gates — 29 December 2026

## Executive assessment

Rander has accumulated substantial reusable domain engines for curriculum extraction, source lineage, OCR review, question integrity, adaptive practice, learner diagnosis, remediation, mastery evidence, worked-solution structure, and assessment safety. This is meaningful engineering groundwork, but it is not equivalent to a launchable student product.

Repository inspection on 29 December 2026 found important integration gaps:
- The source-grounded assessment service and adaptive-practice orchestration are reusable domain modules, but no production student submission/server route was identified that wires the full trusted flow end to end.
- The worked-solution assessment engine has no identified production call site. Its structural/source checks are not a symbolic mathematics solver or subject correctness proof.
- Assessment attempts and local learning progress have browser-local foundations, but trusted server persistence, authenticated ownership, cross-device recovery, and server-issued receipts are not established.
- OCR review and lesson approval include local/domain workflows; durable reviewer identity, authorization, audit retention, and publication authority need production integration.
- The repository still needs a verified release build, typecheck, lint, regression execution, browser/device QA, accessibility checks, and realistic Iraqi network/device testing. These checks were not executed during this review.

## User research and design implications

### What learners value
- Step-by-step explanations that build understanding rather than merely return an answer.
- Fast access to help, a low-pressure environment, and explanations that adapt to the learner's question.
- Specific, actionable feedback and practice that responds to demonstrated gaps.
- Continuity: clear progress, reliable saving, and the ability to resume learning.

### What causes dissatisfaction and distrust
A 2026 analysis of 58,281 sampled English Google Play reviews across four homework-help applications found that learning/understanding and step-by-step explanations were frequently positive themes, while price/subscription and answer accuracy attracted mainly negative sentiment. This is a weighted sample of selected review text, not a universal estimate of all learners.
A separate smaller analysis of 791 recent 1–3 star reviews across seven apps reported wrong answers, paywalls/limits, scan errors, bugs, and weak explanations as recurring complaints. Its sample and app mix limit generalization.
A Cambridge study published 1 December 2026 reported 93% accuracy for AI mathematical responses but 88% accuracy for assessing students' answers/reasoning in a small study of 24 AS-level students. It documented cases of unjustified praise for incorrect reasoning.

Rander release implications:
1. Never praise or mark a worked solution correct from the final answer alone.
2. Distinguish generated-answer accuracy from student-reasoning assessment accuracy.
3. Keep OCR uncertainty visible; never silently substitute a similar-looking question or page.
4. Give the learner one clear next action first, with deeper explanation available on demand.
5. Avoid forced gamification, intrusive upsells, and arbitrary retry limits.
6. Make save state explicit: local save, syncing, server-confirmed, and sync failure must not look identical.
7. Keep core learning usable without a paid wall that blocks access to already-started learning or student-owned work.
8. Preserve teacher review and escalation for ambiguous, low-confidence, or high-impact judgments.

## Release tracks and realistic estimates

These are planning estimates, not a promise or a measured velocity forecast. They assume one focused full-time engineering stream, prompt access to product decisions, and no major provider/vendor delays.

### Track A — closed, supervised pilot: approximately 8–12 weeks
Scope: one carefully selected curriculum/grade/subject slice, owner-reviewed source material, a narrow student lesson/practice journey, local-first persistence with explicit limitations, teacher-supervised review, privacy and safety basics, and a controlled group of invited learners.

Required gates:
- Complete one real student journey from selecting an approved lesson through explanation, practice, feedback, progress, and resume.
- Connect the source-grounded assessment and adaptive-practice services to trusted lesson/question data.
- Keep answer keys and approval authority out of client-controlled data for any consequential assessment.
- Establish authentication/roles and server-side ownership checks before multi-user personal data is stored.
- Establish durable persistence and tested recovery for interrupted writes.
- Complete curriculum/OCR/editorial review for the pilot content.
- Execute local tests, typecheck, lint, production build, and manual browser/device/network QA.
- Define support, incident handling, privacy notice, data deletion/export, and a feedback channel.

### Track B — public MVP: approximately 3–5 months
Adds stable onboarding, account recovery, secure cloud sync, production storage and backups, monitoring, rate/cost controls, robust error handling, responsive accessibility, broader curriculum coverage, teacher/admin workflows, operational support, and a measured rollout.

### Track C — broad Rander vision
The complete multi-subject curriculum platform, advanced animated explanation engine, robust student-owned PDF annotation, teacher workflows, cross-device sync, and validated subject-specific assessment engines should be released incrementally. It should not be compressed into the first public MVP at the cost of correctness or reliability.

## Non-negotiable launch gates

- Source correctness: official lesson explanations, examples, and questions remain grounded in the exact owner-approved book/edition/lesson. Missing evidence means abstain or request review; never invent a replacement exercise.
- Assessment correctness: teacher-labelled benchmarks per subject, grade, curriculum, language, and task type; track false-positive praise and false-negative grading, not only aggregate accuracy.
- Security: authenticated identity, server authorization, tenant/learner ownership, protected answer keys, secure file handling, rate limits, backups, and tested restore.
- Reliability: no lost student work; idempotent writes; visible save/sync states; offline behavior explicitly defined.
- Accessibility and usability: readable typography, keyboard/screen-reader support where applicable, clear navigation, reduced-motion support, and tablet/phone QA.
- Operations: monitoring, error reporting, support path, privacy/data-retention policy, incident response, and rollback plan.

## Current release decision

**Do not announce a general public launch yet.** The repository demonstrates a strong domain-engine foundation, but the trusted production integration and end-to-end student experience are not yet evidenced. A supervised pilot is the sensible first release target after the Track A gates are met.

## Verification boundary

This assessment is based on repository code/documentation inspection and published research. No local test suite, typecheck, lint, production build, browser QA, GitHub Actions workflow, or deployment was run as part of this review. Do not interpret authored tests or committed code as passed verification.
