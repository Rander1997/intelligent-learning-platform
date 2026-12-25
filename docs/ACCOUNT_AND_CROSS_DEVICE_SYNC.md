# Account-Based Progress and Cross-Device Sync

## Product requirement
A learner's progress must follow their account, not their phone or browser. A learner who signs in on a replacement phone with the same Google account must be able to restore their learning data.

## Identity and account linking
- Offer **Continue with Google** using the OpenID Connect authorization-code flow.
- The server validates the Google identity token/code; the browser must never be trusted to assert a user ID or email.
- Use the stable identity-provider subject (`sub`) plus provider name as the external identity key. Email is profile/contact data, not the primary account key.
- Create one internal learner ID and link the Google identity to it.
- Do not silently merge two existing learner accounts based only on matching email addresses. Account linking or recovery must require a verified, explicit flow.
- Keep OAuth client secrets and session-signing secrets on the server, in deployment secrets; never commit them.

## Cloud-owned learner data
Persist learner-owned data in a central database, scoped by the internal learner ID:
- learner profile and preferences;
- notebooks, notebook pages, editable annotations and imported student documents' metadata;
- lesson progress, last-read location, completion state and assessment attempts;
- lesson drafts and teacher-review decisions where the owner is authorized;
- sync metadata, revisions and timestamps.

Official curriculum books and published lesson content are platform-owned records, not copied into each learner's private data.

Large PDFs, images and other binary assets belong in private object storage. The database stores metadata and storage keys, not large file blobs. Access to private objects must be authorized for the owning learner.

## Authorization and privacy
- Every learner-owned record has an owner (`learnerId`).
- Enforce ownership on the server for every read, write, update, delete, and file download. Client-side filtering is not authorization.
- If PostgreSQL row-level security is used, enable policies that restrict learner rows to the authenticated internal learner ID.
- Administrative and teacher access must use explicit roles and scoped permissions; a Google login alone does not grant elevated access.
- Minimize collected profile data. Do not request Google Drive access; Google sign-in needs identity scopes only.
- Provide sign-out and account/data deletion workflows, with a documented retention policy and backups policy.

## Cross-device and offline behavior
- The cloud database is the source of truth after authentication.
- Keep a local cache for responsive use and temporary offline work; local storage is not the only copy.
- On sign-in from a new device, fetch the learner's cloud state and restore notebooks, progress and settings.
- Queue offline mutations with stable IDs, timestamps and base revisions. Retry safely when connectivity returns.
- Use server-side authorization and revision-aware conflict handling. Do not use a blind last-write-wins replacement for entire notebooks or annotation collections; merge independent operations where possible and surface irreconcilable conflicts.
- Show sync state (synced, pending, offline, or error) and never label unsent local changes as backed up.
- A device change must not require access to the old device.

## Suggested implementation sequence
1. Select and provision a managed PostgreSQL/auth provider and private object storage; configure Google OAuth credentials in the provider console and deployment environment.
2. Add server-validated Google sign-in, internal learner accounts, secure sessions and role checks.
3. Add database migrations and owner-scoped repositories for notebooks, progress, lesson drafts and review decisions.
4. Add authenticated sync APIs with validation, revision checks and per-record authorization.
5. Migrate the current browser-only lesson-factory draft/review state to the cloud while retaining an offline cache and export/backup.
6. Extend the same sync layer to notebooks, annotations, reading position, assessments and imported documents.
7. Test account isolation, sign-in on a second device, offline edits, conflict recovery, sign-out, and account deletion before release.

## Current implementation status
This document records the required target behavior; it does not claim that Google sign-in, a cloud database, cloud file storage, or cross-device sync has been implemented. The current lesson-factory review persistence is browser-local only. No provider credentials or production secrets are stored in this repository.
