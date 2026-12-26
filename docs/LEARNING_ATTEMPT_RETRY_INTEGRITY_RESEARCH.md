# Learning-attempt persistence integrity and retry safety

## Research signals

- Canvas describes autosave as a resilience feature, but University of Wisconsin documents that reconnects, refreshes and autosave batching can create misleading action timestamps; quiz logs should not be treated as a precise event ledger: https://uwconnect.uw.edu/it?id=kb_article_view&sysparm_article=KB0036988
- Instructure's quiz-log guidance says logs are intended to investigate student issues, not prove academic integrity: https://community.instructure.com/en/instructure/kb/articles/661037-unknown
- An Instructure community report documents attempts visible in quiz moderation while corresponding grades were missing from the gradebook, illustrating that attempt state and gradebook projection can diverge: https://community.instructure.com/en/discussion/574058/quiz-submissions-not-populating-grades-attempts-show-up-in-moderate-tab-new-quizzes/p1
- Canvas release notes describe explicit save-progress-and-exit confirmation and resuming the same attempt, a useful interaction pattern for accidental navigation: https://community.instructure.com/en/instructure/kb/articles/665154-notas-de-lancamento-do-canvas-21-11-2026

These are official product documentation and support/community incident reports. They reveal concrete failure modes, not prevalence estimates.

## Rander changes

- Local attempt append now treats attemptId as an idempotency key only when the entire validated attempt payload is identical.
- An exact retry returns already-exists without a second append.
- Reusing an attemptId with a changed answer, score, evidence or metadata throws a typed conflict and preserves the existing attempt.
- Canonical comparison sorts object keys recursively, so harmless property insertion-order differences do not create false conflicts.
- Regression tests cover changed-answer conflict, changed-assessment conflict, property-order invariance and preservation of current/backup snapshots.

## Important limitations

- This adapter is browser-local localStorage, not a transactional server database.
- Multiple tabs/devices can still race between read and write; production submission needs a server-side unique constraint on (learnerId, assessmentAttemptId) and a transaction that stores the immutable submission once.
- A browser-local save is not a server receipt. The UI should distinguish locally saved, syncing, server-confirmed and sync-failed states when cloud persistence is introduced.
- No background sync, cross-device recovery, server receipt, or live exam submission integration is implemented here.
- Tests were authored but not executed; typecheck, lint and build were not run.
