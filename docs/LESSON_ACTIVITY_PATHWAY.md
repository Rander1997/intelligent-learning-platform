# Lesson → Activity Book learner pathway

Schema: `rander-lesson-activity-pathway/1.0`.

## Purpose

The learner should finish a published lesson and then see only the exercises explicitly approved for that exact lesson from its linked Activity Book / Workbook. A missing match is an honest empty state, never a reason to generate replacement questions.

## Inputs

- A complete `rander-curriculum-release/1.0` package.
- Optional learner progress records keyed by the exact approved activity-link ID.

The engine rejects a release that fails the release validator. The validator checks published lesson quality gates, source rights, every citation's exact source/page/edition/book role, activity item ID/title/page-range provenance, human approver metadata, speech manifest shape and release fingerprint.

## Learner sequence

1. The lesson release identifies the actual curriculum path.
2. The pathway projects only the release's owner-approved activity links.
3. Items are ordered by their original source page range, with stable ID as a tie-breaker.
4. Each item retains its exact Student Book ↔ Activity Book relationship, Activity Book ID, source ID, edition, page range and approver. The activity source's `linkedBookId` must point to the Student Book selected by the lesson, and each link pins the exact approved Student Book source revision ID. An exercise from a similarly named book, unrelated book, or ambiguous source revision is rejected.
5. The learner sees the next unfinished approved item. Completed items remain visible as completed; started items resume as in progress.
6. When no approved links exist, the pathway returns `no-approved-activities`; it does not invent an exercise.
7. The pathway is `all-completed` only when every approved link has an explicit completion record.

## Progress semantics

- `started` increments the attempt count.
- `completed` records completion but does not fabricate another attempt.
- Timestamps cannot move backwards.
- Duplicate progress rows for the same activity are rejected until an upstream event-ledger reducer resolves them.
- Progress records for other releases are ignored rather than accidentally attached to this lesson.

This module is a deterministic projection/reducer only. It does not store learner progress, render a page, fetch a PDF, or submit answers. Durable progress must later be written to the authenticated append-only learning event ledger with server-side learner identity and idempotency.

## Integrity boundary

The release package uses a deterministic FNV fingerprint to detect accidental mutation and inconsistent transfer. It is not a cryptographic signature and does not protect against a malicious editor who can recompute it. Production delivery must use server-side SHA-256, signed/immutable release manifests, owner authorization, atomic publication and audit logs.

## Deliberate non-goals

- No generated or external questions.
- No page-number matching across different books.
- No automatic approval of relationship-map suggestions.
- No change to the publisher's exercise wording or order.
- No mastery claim based only on opening or starting an activity.
- No direct connection to the learner UI or database yet.
