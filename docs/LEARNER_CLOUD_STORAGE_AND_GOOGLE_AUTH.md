# Rander learner cloud storage and Google account

## Storage boundaries

Rander uses local-first storage with an authenticated cloud account as the cross-device backup and synchronization layer.

### Official curriculum

- The platform owner remains the source of truth for official curriculum ingestion and publication.
- Original curriculum PDFs and production evidence remain in the private Cloudflare R2 curriculum vault; they are not copied into each learner's account.
- Reviewed and published lesson artifacts are distributed centrally from the application's official curriculum publication path.
- The learner app fetches a lesson when it is opened. The lesson payload may be cached locally in IndexedDB.
- Learners can explicitly pin a single lesson, the selected unit, or the selected book's published lesson artifacts for offline use.
- The offline curriculum cache has a 150 MB application-managed target limit. A single published lesson is limited to 12 MB. When space is needed, least-recently-used unpinned lessons are evicted first. Pinned lessons are not evicted automatically.
- The cache contains published lesson JSON (including lesson sections, examples, questions and exercises). It is not a copy of the original publisher PDF. Activity-book lessons are cached when opened or when their own book/unit lessons are downloaded.
- The curriculum cache is device-local and is intentionally not synchronized to the learner's private-file bucket.

### Learner workspace

- Notebook/folder metadata, reading progress, page drawings, annotations and page deletion state stay in local browser storage first.
- After a learner signs in, the workspace and notebook-page outbox synchronize to public.learner_sync_records.
- Each user owns records through auth.uid() Row Level Security. Page and workspace updates use revision/base-revision checks. Concurrent changes are reported as conflicts instead of silently replacing newer data.
- Local page stores remain the immediate source of truth while offline. Cloud synchronization is retried when the browser becomes online or the document becomes visible.

### Learning history

- Validated learning attempts are stored locally first in the append-only attempt history.
- Once an account is bound, the local attempt learner ID is normalized to that authenticated user ID and each attempt is synchronized as an immutable learning-progress record.
- Matching attempt IDs with identical content are idempotent. Reuse of an attempt ID with different content is a conflict; the app does not overwrite either answer or assessment.
- A browser's local workspace is bound to the first authenticated account that synchronizes it. Signing in with a different Google account in the same browser is blocked from uploading the existing local workspace. Use a separate browser profile/device for a separate person until account-scoped local stores are implemented.

### Personal PDFs and imported files

- Imported personal PDFs stay on the device by default.
- Cloud backup is an explicit opt-in under the account menu. The user is told that the editable archive (PDF plus page/annotation state and associated personal data) will be uploaded before enabling it.
- Backups are stored in the private Supabase Storage bucket learner-files; object paths are prefixed by the authenticated user UUID and are protected by Storage RLS.
- Each archive is limited to 100 MB. Larger archives are skipped and reported instead of causing the rest of synchronization to fail.
- Archives use SHA-256 content-addressed object paths. Metadata uses a revision compare-and-swap before the previous object is removed, so a conflict cannot overwrite the only valid cloud copy.
- Local deletions become cloud tombstones. The private object is removed only after the tombstone metadata update succeeds.
- Turning backup off stops new uploads. It does not automatically delete cloud backups that were already made.

## Supabase schema and security

Applied migrations in the linked production Supabase project:

- 0004_rander_user_accounts_and_cloud_sync
- 0005_revoke_public_profile_trigger_execution
- 0006_add_learner_file_source_timestamps
- 0007_allow_private_editable_pdf_archives
- 0008_add_private_pdf_delete_tombstones

Tables:

- public.learner_profiles: account profile and JSON preferences.
- public.learner_sync_records: versioned workspace, page and learning-history records.
- public.learner_files: private personal-file metadata and deletion tombstones.

Security properties:

- All three application tables have Row Level Security enabled.
- Learners can read/update only their own profile; read/insert/update only their own sync records; and read/insert/update only their own private-file metadata.
- Anonymous access is revoked from learner tables.
- The learner-files bucket is private and Storage policies restrict paths to the authenticated user's UUID folder.
- The profile bootstrap trigger is SECURITY DEFINER with an empty search path and its function cannot be invoked directly by anon or authenticated roles.
- The browser contains only the Supabase project URL and publishable key. The Supabase service-role key is never used in client code.

## Google OAuth activation requirement

The app uses Supabase Auth with Google OAuth and the PKCE authorization-code flow. The callback route exchanges the code for a Supabase session. Supabase's Google provider must still be enabled with a Google OAuth Web Client ID and Client Secret created by the project owner.

Configure directly in Google Cloud and Supabase Dashboard (never paste the client secret into GitHub or a chat):

1. In Google Cloud Console, create an OAuth 2.0 Web application client. Add the deployed Pages origin as an authorized JavaScript origin and add the Supabase callback below as an authorized redirect URI:
   https://ijibdmlikfstsjtzavkr.supabase.co/auth/v1/callback
2. In Supabase Dashboard → Authentication → Sign In / Providers → Google, enable Google and enter that Web Client ID and Client Secret.
3. In Supabase Dashboard → Authentication → URL Configuration, set the deployed app URL and allow the app callback:
   https://ran97der-dev.github.io/intelligent-learning-platform/auth/callback/
   Add the matching local development callback if local testing is used.

The exact production URL/redirect allowlist must match the Pages domain and base path actually configured for the app. Google sign-in cannot succeed until the provider credentials and redirect allowlist are configured.

## Local verification

From a complete app checkout:

    pnpm --dir apps/web test
    pnpm --dir apps/web typecheck
    pnpm --dir apps/web lint
    pnpm --dir apps/web build

The GitHub Actions CI workflow runs the corresponding automated regression, TypeScript, lint and production-build checks. A passing code CI run does not mean Google OAuth provider credentials have been configured or that a Pages deployment has been published.
