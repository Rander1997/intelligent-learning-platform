# Curriculum release and speech asset contracts

These contracts prepare the existing application for a future private Book Development Studio and a separate private Speech Factory. They do not implement either studio, run TTS, upload PDFs, persist releases, or create a public authoring surface.

## Editorial lifecycle

The intended future workflow is:

1. Owner uploads the official Student Book and optional Activity Book / Workbook to the private Studio.
2. Internal processing extracts pages, recognizes the publisher's hierarchy, builds lessons, explanations, summaries, diagrams, interactions and question candidates.
3. The owner inspects source pages, structure, lesson content, visual assets, questions, answer keys, activity links and quality warnings.
4. The owner approves each relevant editorial decision and publishes an immutable lesson version.
5. The Studio assembles a read-only curriculum release package for the learner runtime.
6. The learner runtime consumes only published releases and approved cross-book links.

The student application must not see draft/review queues, authoring controls, ingestion internals, or speech production tooling.

## Release package

`curriculum-release-package.ts` defines `rander-curriculum-release/1.0`. It requires:
- a structurally valid lesson already in `published` state and explicit reviewer identity/time;
- a stable lesson version and publisher identity;
- the real curriculum path (part/unit/chapter/topic/lesson);
- source records for the linked official books, including source ID, book ID, role, edition, rights state, page inventory and content fingerprint;
- every lesson citation to resolve to an exact page in the same edition and book role;
- every activity link to have a human approver, matching lesson, Activity Book / Workbook source and exact page range;
- a matching speech manifest.

It returns a package object; it does not write to a database, upload, authenticate, or publish by itself. The fingerprint currently uses FNV-1a for deterministic change detection, not cryptographic integrity. A future server publisher must use SHA-256, immutable object storage, authenticated owner actions, atomic version promotion and audit logging.

## Speech asset manifest

`lesson-speech-manifest.ts` extracts learner-facing text from typed lesson blocks and accepts explicit interaction lines for instructions, correct/incorrect feedback, hints, retries and completion. Answer keys are intentionally excluded from speech extraction.

Each entry has a stable context key, locale, voice profile, text fingerprint, asset key, version and production/review status. Text edits create a new key/version and stale the prior audio entry. Locale, voice and context are part of identity so identical text in different contexts is not accidentally conflated.

The Speech Factory remains a separate future repository/service. This contract only describes the hand-off and asset registry. It does not invoke a provider or create audio.

The public runtime resolver plays only entries marked `approved` with a non-empty stored asset reference. Missing, pending, rejected or invalid assets fall back to visible text. There is no on-demand speech generation.

## Cross-book links

Activity Book exercises must be explicitly approved before being included in a release. Suggestions from the relationship-map engine are not approvals. The release package accepts only human-approved activity links and verifies their source book, role, edition/page inventory and rights state.

## Security and persistence boundary

Current curriculum registry and lesson review UI still use browser local storage. There is no server-side authentication/authorization or durable multi-user publishing service in the current app. Admin route links were removed from the learner navigation, but direct URLs are not secured by that change. Do not treat this prototype as safe for public production until private routes, owner identity, access control, server persistence and release delivery are implemented.
