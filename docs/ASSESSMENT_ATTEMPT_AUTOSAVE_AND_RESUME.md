# Assessment attempt autosave, resume and final submission

**Date:** December 26, 2026  
**Scope:** Protecting answers across refreshes, interrupted connectivity, multiple tabs, retries and final submission.

## Global product research and observed friction

- Canvas documents autosave, resume and a visible "Last saved at" timestamp; its student guidance warns answers may be missing after connectivity problems and tells students to verify the last-saved time before leaving. New Quizzes can resume the same attempt after Save & exit, while timed attempts continue counting down. Sources: [resume a quiz](https://community.instructure.com/en/instructure/kb/articles/661356-how-do-i-resume-a-quiz-that-already-started-taking), [save and exit](https://community.instructure.com/en/instructure/kb/articles/665154-notas-de-lancamento-do-canvas-21-11-2026), [student quiz guide](https://community.instructure.com/en/instructure/kb/articles/661351-unknown).
- Moodle documents returning to a quiz with saved answers and a configurable autosave interval. Its guidance also describes a connection-loss warning and asks learners to note recent responses. Sources: [Moodle quiz attempts](https://docs.moodle.org/501/en/mod/quiz/attempt), [Moodle autosave](https://docs.moodle.org/503/en/Using_Quiz).
- An Instructure community report describes students whose completed quizzes appeared to submit later while many answers were lost. Another instructor discussion describes losing unsaved question-authoring work. These are anecdotal reports, not prevalence estimates. Sources: [submission issue](https://community.instructure.com/en/discussion/620169/issue-with-canvas-quizzes-not-submitting), [unsaved question discussion](https://community.instructure.com/en/discussion/comment/618054).
- Product lesson: a generic "autosaved" label is insufficient. A reliable system needs server-acknowledged revisions, visible last-confirmed save time, stale-tab conflict detection, resumable immutable attempt identity and a separate final receipt.

## Domain implementation added

- A pure attempt runtime models in-progress, submitted and expired states around the immutable question snapshot.
- Each answer mutation carries a unique command ID and expected aggregate revision. Identical retries are idempotent; changed retries conflict; stale tabs cannot overwrite newer answers.
- The runtime rejects unknown question IDs and writes after submission or the configured deadline.
- Final submission freezes the exact answer set, records a submission ID and answer digest, and recognizes identical retries.
- Expiry is a separate transition requiring trusted server time. Repeating the same expiry transition with the same authoritative timestamp is idempotent; a different timestamp conflicts instead of rewriting the audit fact.
- A learner projection removes scoring objects and answer keys from question payloads.
- The runtime validates the snapshot envelope and pinned question identities. The trusted service must call the full snapshot integrity validator before creating the runtime; this module intentionally has no cross-module import so it can be unit-tested as a standalone domain aggregate.

## Production requirements and boundaries

- The domain aggregate is paired with a device-local IndexedDB outbox in `assessment-attempt-outbox.ts`. The outbox is a persistence primitive only; it is not yet wired to an assessment UI, HTTP endpoint, server database or cross-device resume.
- Persist each state transition and command receipt in one trusted-server transaction, with compare-and-swap on aggregate revision and a unique (attemptId, commandId) constraint. Duplicate requests must return the original receipt.
- The IndexedDB outbox stores stable command IDs and immutable payloads, keeps FIFO order per attempt, and stops dispatch after a conflict. The new transport adapter accepts an injected sender, sends one queue head at a time, retries timeouts with the same ID and payload, and acknowledges/removes an entry only after validating matching attempt ID, command ID, server timestamp and exact next revision. It stops at the first conflict or unverified receipt. Never silently use last-write-wins.
- Derive learner identity, deadline, allowed attempt and time from trusted records. Never trust browser time, client-supplied learner IDs or client-provided snapshots. Browser storage may be evicted; request persistent storage where appropriate, inspect quota, catch quota errors, and keep server acknowledgement as the only authoritative save state.
- Keep scoring keys server-side. The projection is defense in depth, not an authorization boundary.
- Checksums are not cryptographic signatures. Use authenticated sessions, transport security, database constraints and append-only audit records.
- IndexedDB outbox tests were authored but not executed. Browser storage is best-effort by default and can be removed by browser/user action; persistence permission is advisory and may be denied. Do not rely on unload handlers or background sync as the sole delivery mechanism.
- The sync adapter is an explicit caller-driven operation; no background sync registration or unload-time write is used. Tests were authored but not executed; typecheck, lint and build were not run.
