# Learner Review Scheduler

This engine turns existing validated learner-skill assessments into a short,
explainable daily review queue.

## Product principles

- Prioritize overdue skills, then skills due today, then upcoming review and
  start/maintenance actions using deterministic tie-breaking.
- Keep the daily workload bounded (default 10 items; configurable from 1 to 100).
- Report deferred skills rather than silently dropping them.
- Allow the caller to exclude skills already completed in the current session.
- Preserve curriculum provenance using the caller's approved
  `sourceBlockIdsBySkill` registry. Misconception-specific recommendations
  retain their exact evidence-linked source blocks.
- Explain why each item appears: overdue, due today, upcoming, or its
  underlying skill recommendation.
- Reject cross-learner, duplicate, malformed, invalid-clock and oversized
  assessment inputs.

## Boundaries

The scheduler never creates content, questions, flashcards, rewards, streak
pressure, or artificial deadlines. It does not claim mastery probabilities.
The caller must provide current assessments and an authoritative mapping of
approved source block IDs. Authentication, authorization and persistence remain
server responsibilities.

## Research-informed design

The design borrows spaced review and personalized practice patterns from
Khan Academy and Quizlet, while avoiding intrusive engagement mechanics and
forced gamification frequently criticized by learners. The queue is a quiet
study aid: learners can see why an item is due and what is deferred.
