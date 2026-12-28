# Learner Progress and Mastery Overview

## Why this layer exists

A correct answer is not, by itself, evidence of durable learning. This module turns validated attempt records into a transparent overview of skills, independent work, assisted success, review needs and due practice.

## Rules

- Only schema-valid attempts enter the calculations.
- A skill is mastered only after the current provisional policy is met: at least three independent correct attempts, on at least two distinct study days, with the most recent three independent attempts all correct.
- Hints, worked examples and revealed answers are valuable learning supports but are not counted as independent mastery evidence.
- A response requiring review cannot award mastery.
- Exercises without a mapped skill remain in total attempt counts but are not presented as named mastery skills.
- Review timing is explainable and deterministic: errors and review-required attempts are revisited sooner; correct independent work increases the spacing interval.

These are provisional product rules, not validated psychometric thresholds. They must be calibrated against teacher-labelled curriculum assessments and delayed transfer tests before being used for grades, placement or high-stakes decisions.

## Global evidence translated into product decisions

- An August 2026 NBER field experiment with more than 6,000 middle-school students found that AI-supported mastery practice changed the error-recovery process: students took longer and attempted fewer questions, but improved correctness on the next attempt after mistakes. We therefore value recovery and independent retry, not raw speed or question volume. https://www.nber.org/papers/w35621
- The OECD Digital Education Outlook 2026 warns that direct answers can improve immediate task performance while weakening metacognitive effort and unaided learning. The progress model therefore distinguishes assisted from independent success and requires delayed independent evidence before mastery. https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en/full-report/executive-summary_3693fd49.html
- Stanford's August 2026 synthesis notes that AI-led tutoring is supplemental and does not yet match the evidence base for human-led high-impact tutoring; teacher and family integration, privacy and student safety remain important. The overview is designed to support teacher/parent visibility, not replace their judgment. https://nssa.stanford.edu/briefs/ai-tutoring-not-monolith
- A systematic review of 46 empirical studies found heterogeneous outcomes and recurring risks from hallucinations, dependency and the need for human oversight. Uncertain responses remain visibly under review rather than being converted into a confident progress score. https://www.mdpi.com/2673-2688/7/12/535

## Interface and integration boundary

`learning-progress.ts` is a pure, testable projection over attempt records. The dashboard component reads only device-local records and clearly labels the storage scope. It does not upload data, infer a learner identity, or claim cloud sync. The dashboard can later switch to a server-backed repository without changing the progress calculation contract.

The skill display name currently derives from the stable skill ID. A future curriculum skill registry should provide localized names, subject/grade mapping, prerequisites and teacher-approved learning outcomes.

## Next validation requirements

- Compare mastery classifications with teacher judgements by subject, grade and curriculum.
- Measure delayed retention and transfer, not just immediate correctness.
- Audit false mastery, false non-mastery and subgroup differences across dialects and input modalities.
- Calibrate review intervals by learning evidence rather than treating the current intervals as universal.


## Long-term evidence alongside the existing dashboard

The student progress projection now exposes a second, stricter long-term mastery assessment alongside the existing provisional mastery policy.

It is available only when each relevant attempt carries:
- an explicit `learningMode` assigned by the trusted activity design (`retrieval`, `practice`, or `transfer`);
- exact lesson `sourceBlockIds` supplied by the assessment pipeline;
- no unresolved review requirement;
- independent correct evidence across at least two distinct exercise IDs.

If any condition is missing, the card's long-term assessment remains null with a reason code such as `missing-learning-mode`, `missing-source-evidence`, `pending-review`, or `insufficient-question-diversity`. Old local records remain valid and continue to power the existing dashboard; they are never retrospectively guessed into retrieval or transfer events.

This is deliberately additive: the current dashboard mastery policy remains unchanged. The new long-term assessment is a separate evidence view and must not be interpreted as a calibrated probability, grade, or placement decision.
