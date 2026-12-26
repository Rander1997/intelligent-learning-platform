# Product Benchmark: Study, Notes, Whiteboard, and Learning Platforms

Last reviewed: 2026-12-26

## Purpose and method

This is a product-design input, not a claim that Rander currently outperforms these products. The review combines official product documentation with public user reports and software-review summaries. Community posts are qualitative signals, not statistically representative measurements; a single complaint does not prove a platform-wide defect.

## Products reviewed

### Goodnotes — handwritten notebooks and PDF annotation

**What the product demonstrates well**
- Flexible export of documents, folders, and selected pages to PDF or images.
- A native editable document format and a separate PDF output.
- Automatic backup and cross-device synchronization are distinct concepts and should be explained separately.

**Risks and user pain signals**
- Users report missing or disappearing strokes, synchronization failures, export problems, battery drain, and unstable performance after updates.
- Users can mistake a flattened PDF export for a restorable editable backup; the official documentation explicitly warns that PDF export is not a native restorable backup on some platforms.
- Cross-platform sync availability differs by plan and platform.

**Rander design response**
- Make save state visible and distinguish local save, backup, and sync.
- Preserve editable native source data independently of PDF exports.
- Offer versioned recovery and export verification before declaring a backup complete.
- Keep the writing path fast; optional AI must not intercept or delay pen input.

References:
- https://support.goodnotes.com/hc/en-us/articles/7353742824975-Export-documents-or-pages
- https://support.goodnotes.com/hc/en-us/articles/7352786555279-How-to-Set-Up-Auto-Backup-in-Goodnotes
- https://support.goodnotes.com/hc/en-us/articles/7353694866831-Back-up-and-restore-your-library-manually
- https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/
- https://www.reddit.com/r/GoodNotes/comments/1x0glwd/this_is_the_worst_note_app_i_have_ever_used_in_my/

### Notability — handwriting, PDF markup, and audio-linked notes

**What the product demonstrates well**
- Handwritten note-taking and PDF annotation are central workflows.
- Third-party backup can be configured independently of two-way device sync.
- Native note backups preserve editability better than flattened PDF output; recording export has separate handling.

**Risks and user pain signals**
- Public reports describe notes temporarily or permanently disappearing, slow or broken sync, crashes, migration issues, and difficulty reaching human support.
- Official help documentation makes clear that iCloud sync is two-way, while third-party backup is one-way. Deletion behavior and restore expectations therefore matter.

**Rander design response**
- Keep a recoverable local copy while syncing; never make the remote copy the only visible source of truth.
- Use a separate append-only backup history and a recoverable trash/revision history.
- Show sync conflicts explicitly; do not silently overwrite the newer version.
- Provide an export that remains useful outside Rander, alongside a full editable archive.

References:
- https://support.gingerlabs.com/en-us/articles/16300117-auto-backup-third-party-backup-guide
- https://support.gingerlabs.com/en-us/articles/16300116-syncing-notes-across-devices-with-icloud
- https://www.reddit.com/r/notabilityapp/comments/1r647gv/notes_keep_disappearing_but_then_slowly_return/
- https://www.reddit.com/r/notabilityapp/comments/1u547nr/notability_cloud_migration_bug/
- https://www.reddit.com/r/notabilityapp/comments/1t54tz4/

### Canvas LMS — course management and learner workflows

**What the product demonstrates well**
- Centralized course materials, assignments, grades, feedback, and communication.
- Notification preferences and mobile access are important parts of the learning workflow.

**Risks and user pain signals**
- Review summaries cite notification overload, differences between mobile and desktop capability, and assignment-submission status confusion.
- A learning platform can be feature-rich yet still burden students with noisy or ambiguous task states.

**Rander design response**
- Provide one actionable learner inbox with per-course and per-event controls.
- Show explicit submission receipts, timestamps, and attempt history.
- Keep core lesson, practice, and progress workflows consistent across tablet and desktop layouts.
- Make the next recommended learning action clear without flooding the learner with notifications.

References:
- https://www.softwareadvice.com/product/7732-CANVAS/reviews/
- https://www.techradar.com/reviews/canvas-lms
- https://community.canvaslms.com/html/assets/Canvas_Basics_Guide.pdf

### Explain Everything — interactive teaching whiteboard

**What the product demonstrates well**
- Infinite-canvas teaching, document annotation, recording, and real-time collaboration.
- Timeline-based editing can make lesson explanation reusable.

**Risks and user pain signals**
- Public reviews include reports of blank slides, missing audio, crashes, slow web collaboration, and delays generating share links.
- Free-plan limitations can prevent meaningful sustained use.

**Rander design response**
- Treat whiteboard content and recordings as durable, versioned learning assets.
- Make local interaction responsive even when collaboration or cloud services are slow.
- Clearly show which collaboration features require connectivity and provide a safe offline fallback.
- Avoid making the free learning path a dead-end trial.

References:
- https://apps.apple.com/us/app/explain-everything-whiteboard/id1020339980?platform=iphone&see-all=reviews
- https://play.google.com/store/apps/details?id=com.explaineverything.explaineverything
- https://justuseapp.com/en/app/1020339980/explain-everything-whiteboard/reviews

## Cross-product complaint themes

| Theme | User impact | Product requirement for Rander |
|---|---|---|
| Lost or missing work | Severe loss of study material and trust | Local-first writes, version history, recoverable deletion, tested restore |
| Sync ambiguity | Users cannot tell which copy is current | Visible sync states, conflict resolution, independent backup |
| Slow pen/PDF interaction | Interrupts learning and teaching | Prioritize input latency, incremental rendering, large-document testing |
| Feature overload | Core tasks become harder to find | Progressive disclosure and optional advanced tools |
| Closed or flattened exports | Lock-in and loss of editability | Editable archive plus portable PDF/data export |
| Notification overload | Important deadlines get buried | Quiet defaults, granular controls, actionable summaries |
| Unclear submission state | Learners cannot prove they submitted work | Durable receipt, timestamp, attempt record, retry status |
| Cloud/account dependence | Learner may be blocked when offline or logged out | Offline-first reading/writing and explicit sync recovery |

## Engineering principles adopted

1. **Data safety before feature count.** A new tool is not ready if it can lose, silently overwrite, or strand user work.
2. **Local responsiveness before cloud convenience.** Drawing and page navigation should remain usable while network operations continue independently.
3. **Editable ownership.** Portable exports and a documented native archive should exist; PDF alone is not a complete editable backup.
4. **Explicit state.** Saving, syncing, backing up, submitting, reviewing, and publishing are different states and must never be conflated.
5. **Quiet by default.** Notifications should be relevant, grouped, and configurable.
6. **Progressive complexity.** Beginner workflows remain simple while advanced teaching and authoring tools remain discoverable.
7. **Evidence-led release gates.** Measure input latency, crash-free sessions, recovery success, export integrity, sync conflict rates, and task completion before adding more decorative AI features.
8. **Subject-neutral learning architecture.** The same durable lesson, assessment, and progress model must work for languages, mathematics, sciences, humanities, and future subjects.

## Next validation work

- Add automated lifecycle/versioning tests and malformed-import fixtures.
- Design a crash-safe local notebook journal and recovery flow.
- Specify cloud sync as a conflict-aware protocol rather than a blind last-write-wins upload.
- Benchmark Apple Pencil input latency and large-PDF navigation on actual iPad hardware.
- Conduct structured usability tests with students and teachers across different subjects and grades.


## Additional evidence review — December 2026

### Goodnotes: backup cadence, editable ownership, and portability

Official Goodnotes documentation distinguishes two-way iCloud sync from one-way automatic backup. Its automatic backup can run less frequently by default to reduce battery and data use; its documentation warns that recent work may not yet be in the backup. Goodnotes also distinguishes its editable native document backup from flattened PDF output, which cannot be restored as the same editable notebook. PDF export choices can also trade off editability, searchability, outlines, and original hyperlinks.

User reports in December 2026 describe missing or glitching strokes, sync/export trouble, and heavy battery impact. These are individual community reports and not prevalence estimates.

**Rander requirements**
- Show separate states for saved locally, backed up, and synced to another device.
- Show the time and scope of the last successful backup; never imply that an unsent change is protected.
- Keep an editable, documented archive format as well as PDF and image exports.
- Verify exported files by reopening and checking page/object counts before reporting success.
- Never require cloud login just to open a user's local notebook.

References:
- https://support.goodnotes.com/hc/en-us/articles/7352786555279-How-to-Set-Up-Auto-Backup-in-Goodnotes
- https://support.goodnotes.com/hc/en-us/articles/7353742824975-Export-documents-or-pages
- https://support.goodnotes.com/hc/en-us/articles/8537070839183-Choose-Between-Editable-and-Flattened-PDF-Export
- https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/

### Notability: migration, search, and access continuity

Recent App Store and community reports include notes temporarily disappearing during sync, stalled downloads, crashes, and migration/search indexing taking days in very large libraries. These reports are not controlled reliability measurements, but they identify high-impact failure modes that deserve explicit recovery design.

**Rander requirements**
- Migration must be resumable, observable, and non-destructive; never remove the source library until verification passes.
- Indexing must run incrementally and expose progress and retry status.
- Search must distinguish "no match" from "not indexed yet" and "temporarily unavailable".
- Keep local read access if account or cloud services are unavailable.

References:
- https://apps.apple.com/iq/app/notability-ai-notes-pdf-app/id360593530?platform=ipad&see-all=reviews
- https://www.reddit.com/r/NotabilityApp/comments/1x73crx/is_notability_classic_really_worth_it_5000_notes/
- https://www.reddit.com/r/notabilityapp/comments/1r647gv/notes_keep_disappearing_but_then_slowly_return/

### Apple Pencil: input latency is a product-critical requirement

Apple's PencilKit engineering session emphasizes serial stroke handling, low-latency rendering, predicted touches, and avoiding expensive transparent overlays and blur effects above the drawing surface. A 2026 iPad user report also describes missed characters and severe pen lag; this is a user report, not proof of a platform-wide issue.

**Rander requirements**
- Keep pointer input handling isolated from AI, OCR, network, and expensive layout work.
- Capture coalesced/predicted pointer samples where the target runtime supports them; render confirmed samples separately from prediction.
- Avoid re-rendering the whole page on every pointer event.
- Benchmark stroke latency and dropped-point rate on real iPad hardware; browser CI cannot certify Apple Pencil feel.
- Make the pen tool usable without network connectivity.

References:
- https://developer.apple.com/videos/play/wwdc2019/221/
- https://www.reddit.com/r/ipad/comments/1rirxcb

## New engineering decisions from this evidence

- Curriculum registry validation now reports actionable integrity issues, validates stable IDs and source-page ranges, checks linked books, and preserves invalid local JSON in a recovery key before falling back to an empty working view.
- A textbook cannot be used in a published lesson unless its rights status is explicitly approved.
- The registry remains local-only; this is data-integrity hardening, not a claim of central storage, server authorization, or guaranteed backup.
- Pencil latency remains a measured release gate, not a feature checkbox. The current browser implementation must not be described as equivalent to native PencilKit or as hardware-validated.


## Additional user-signal review — December 2026

Recent public reports add recurring failure modes to the existing benchmark:

- Goodnotes users describe strokes disappearing or glitching, sync/export failures, high battery use, and entire recent work being lost after cross-device use.
- Notability users describe notes disappearing during reload/download, cloud-only access delays, missing pages after crashes, and support flows that fail to resolve recovery.
- These are anecdotal reports and should guide failure-mode testing, not be presented as prevalence estimates.

New Rander safeguards derived from these reports:

1. Never replace the last known-good local workspace unless a previous snapshot can first be preserved.
2. Reject malformed saves before serialization; do not silently sanitize the outgoing user-authored snapshot.
3. Make local-save, backup, and future sync distinct states in both code and UI.
4. Add tests for quota errors, interrupted saves, malformed nested drawing data, and restore/export integrity before claiming production-grade durability.

Additional public evidence:
- https://www.reddit.com/r/GoodNotes/comments/1x0glwd/this_is_the_worst_note_app_i_have_ever_used_in_my/
- https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/this_app_has_become_unusable/
- https://appshunter.io/ios/app/notability-ai-notes-and-study/id360593530/reviews
- https://apps.apple.com/in/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- https://www.reddit.com/r/notabilityapp/comments/1rctaca/all_my_notes_are_gone/


## Fresh user complaint review — December 26, 2026

This review uses public user reports and App Store reviews as qualitative signals, not representative failure-rate measurements.

### Repeated failure modes observed

- Goodnotes: a June 2026 Reddit thread reports notebooks appearing blank before exams; the App Store release notes later document fixes for Study Set cards going blank/losing handwriting after moves, cross-device edits not appearing, sync stopping after device date/time changes, and Sync Now missing iCloud content.
- Notability: 2026 reports describe long notes becoming unresponsive, handwriting lag that spreads to scrolling/undo/tool changes, notes unloading and taking a long time to reload, crashes during writing, and missing content after restart or account/cloud transitions.
- A Notability App Store review describes Safe Mode as a stability workaround that pauses handwriting search, automatic backups, transcripts, and thumbnails. This illustrates a bad trade-off: a recovery/performance mode should not silently remove the very protections users rely on.
- Apple documents predicted touches as temporary data that must be discarded when actual touch events arrive. Predicted points should improve perceived latency only; they must never be committed as authoritative drawing data.

### Rander engineering responses

1. Preserve the untouched raw workspace whenever any present field is malformed; never silently return a partially sanitized document as if it were complete.
2. Validate before writes, preserve the previous snapshot, and expose a validated restore path.
3. Keep PDF page writes transactional in IndexedDB, validate binary metadata and annotation geometry, and translate quota failures into clear recovery guidance.
4. Treat predicted Pencil points as render-only previews; persist only actual/coalesced touch samples. Add tests for interruption, rapid page switching, app backgrounding, and large notebooks.
5. Keep backup and sync status independent from performance modes; disabling search/indexing must not disable saving or backup.

### Sources reviewed

- Goodnotes user report, June 6, 2026: https://www.reddit.com/r/GoodNotes/comments/1tyi0qs
- Goodnotes iPad release notes documenting sync and blank-content fixes: https://apps.apple.com/us/app/goodnotes-ai-notes-docs-pdf/id1444383602?platform=ipad
- Notability lag in large notebooks, May 2026: https://www.reddit.com/r/notabilityapp/comments/1t9f2gw
- Notability notes unloading/freezing, September 2026: https://www.reddit.com/r/notabilityapp/comments/1wccdtw
- Notability App Store reviews describing lag, crashes and missing notes: https://apps.apple.com/id/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- Apple predicted-touch guidance: https://developer.apple.com/documentation/uikit/minimizing-latency-with-predicted-touches
- Apple PencilKit framework: https://developer.apple.com/documentation/pencilkit/

## تحديث رصد شكاوى تطبيقات تدوين الملاحظات — 26 ديسمبر 2026

### أنماط متكررة في تقارير المستخدمين

- **فقدان الملاحظات أو ظهور صفحات فارغة بعد المزامنة:** تقرير Goodnotes منشور في أكتوبر 2026 يصف اختفاء ساعات من الملاحظات بعد عملية النسخ الاحتياطي، وتقرير آخر في ديسمبر 2026 يذكر اختفاء الملاحظات ومشكلات المزامنة والتصدير. هذه شهادات فردية وليست قياساً لمعدل الأعطال.
- **اختفاء أجزاء من الحبر أو تشوه مسارات القلم:** تقرير ديسمبر 2026 يصف مسارات تختفي أو تتقطع، وتقرير App Store يذكر تأخر الرسم وسوء تحديد العناصر وتجمّد التمرير.
- **تدهور الأداء مع الدفاتر الكبيرة أو بعد التحديث:** تقارير Notability تصف بطئاً في دفاتر تتجاوز مئة صفحة، وتقارير أخرى تصف إعادة رسم PDF المتأخرة عند التنقل والتكبير.
- **استنزاف البطارية والحرارة:** تقرير مستخدم حديث يربط تجربة تدوين غير مستقرة باستهلاك بطارية iPad وApple Pencil؛ يظل ذلك وصفاً فردياً لا اختباراً مخبرياً.

مصادر أمثلة المستخدمين: [Goodnotes — فقدان ساعات من الملاحظات](https://www.reddit.com/r/GoodNotes/comments/1x0glwd/)، [Goodnotes — اختفاء الملاحظات/مشكلات التصدير والمزامنة](https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/)، [Notability — بطء الدفاتر الكبيرة](https://www.reddit.com/r/notabilityapp/comments/1t9f2gw)، [Goodnotes App Store — التأخر وتحديد العناصر](https://apps.apple.com/nz/app/goodnotes-ai-notes-docs-pdf/id1444383602?platform=ipad&see-all=reviews).

### قرارات هندسية مستخلصة للمنصة

1. لا يجوز أن تؤدي كتابة الحبر إلى استبدال سجل صفحة تالف أو حذف حقول لا يعرفها مسار الحفظ؛ يجب قراءة السجل والتحقق منه داخل معاملة واحدة، وإلغاء المعاملة عند وجود تلف. نُفذ ذلك في local-pdf-store.ts لعمليات حفظ الحبر والتعليقات.
2. يجب أن يكون الحفظ المستمر مستقلاً عن تحسينات الأداء؛ لا نوقف autosave لمجرد تقليل استهلاك الموارد، باستثناء حالة وجود بيانات تالفة تنتظر تصديرها كي لا تطغى عليها نسخة افتراضية.
3. يجب أن تكون أي مزامنة مستقبلية واعية بالتعارضات، وتحتفظ بإصدارات قابلة للمقارنة والاستعادة؛ لا نعتمد last-write-wins على أعمال الطالب.
4. يلزم قياس زمن فتح الدفتر، زمن ظهور الحبر، زمن إعادة رسم صفحات PDF، الذاكرة، حرارة الجهاز واستهلاك الطاقة على أجهزة iPad فعلية، مع دفاتر كبيرة ومحتوى مختلط (حبر/صور/نصوص/تعليقات).
5. في تنفيذ Apple Pencil الأصلي مستقبلاً، تُستخدم نقاط اللمس المجمعة لرفع الدقة عند الحاجة، أما النقاط المتوقعة فتظل مؤقتة للعرض وتُستبدل بوصول النقاط الحقيقية ولا تُحفظ ضمن بيانات الدفتر. توضح Apple أن predicted touches بيانات مؤقتة يجب التخلص منها عند وصول الحدث التالي، وأن coalesced touches تحسن الدقة لكنها تحمل كلفة معالجة.
6. لا نزعم أن تطبيق الويب الحالي يملك تكاملاً أصلياً مع PencilKit أو UIKit؛ وثائق Apple مرجع لتطبيق iPad أصلي أو طبقة أصلية مستقبلية، وليست دليلاً على توفر تلك الواجهات في المتصفح.

مراجع Apple: [تقليل التأخر باستخدام predicted touches](https://developer.apple.com/documentation/uikit/minimizing-latency-with-predicted-touches)، [الحصول على إدخال عالي الدقة باستخدام coalesced touches](https://developer.apple.com/documentation/uikit/getting-high-fidelity-input-with-coalesced-touches).

### حدود البحث

هذه مراجعة نوعية لمشاركات عامة ومراجعات متاجر التطبيقات، وقد تتأثر بانحياز النشر نحو التجارب السلبية، واختلاف إصدارات التطبيقات والأجهزة. لا تستخدم هذه الأمثلة لترتيب التطبيقات أو تقدير نسبة الأعطال؛ تُستخدم لاشتقاق حالات اختبار ومبادئ حماية بيانات.

## New cross-check: Notability recovery trade-offs and disappearing notes — December 26, 2026

A current App Store review reports notes temporarily disappearing and later returning. The developer response points to stalled iCloud downloads when storage is full or Low Power Mode is active, and to account mismatch when devices use different sync providers. Another current review describes repeated loading and crashes. A separate user discussion describes random note unloading, very long upload waits, and Apple Pencil lag. These reports are anecdotal; the developer response is useful as a list of concrete diagnostic conditions, not proof that every disappearance has the same cause.

A particularly important product lesson appears in Notability's own Safe Mode guidance: it can pause handwriting search, automatic backups, transcripts, and thumbnails to stabilize performance. Rander should not make a generic performance mode silently disable backup or another core data-protection mechanism. Instead, performance controls should pause optional indexing, previews, or expensive derived work while preserving the durable write path and clearly stating any degraded capabilities.

**Additional Rander requirements**
- Diagnose and display local storage pressure, cloud-account mismatch, sync-provider mismatch, and stalled-download state separately.
- Keep the original local record readable while remote content is loading; never replace it with a blank placeholder.
- Make any pause to backup a separate, explicit user decision with a visible warning and last-successful-backup timestamp.
- Test low-storage and low-power conditions as first-class sync scenarios, including offline reopen and recovery after connectivity returns.

Sources reviewed:
- Notability App Store review and developer response about temporarily missing notes, iCloud storage, Low Power Mode, and account consistency: https://apps.apple.com/iq/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- Notability App Store review describing slow loading, lag and crashes: https://apps.apple.com/iq/app/notability-ai-notes-pdf-app/id360593530?platform=ipad&see-all=reviews
- User report about note unloading, sync delays and Pencil lag: https://www.reddit.com/r/notabilityapp/comments/1rzzze7
- Goodnotes user report describing missing strokes, sync/export trouble and battery drain: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/


## New evidence: handwriting reliability and persistence test strategy — December 26, 2026

Recent user reports reinforce three failure classes that directly affect study continuity: handwriting lag or strokes that fail to appear, content disappearing after backup/sync, and degraded responsiveness after extended sessions. One October 2026 Goodnotes report describes six hours of work disappearing after backup; December 2026 reports describe glitching or disappearing strokes and sync/export trouble; a January 2026 report describes handwriting lag that improves after restarting. A recent Notability App Store review similarly describes multi-second handwriting delay spreading to navigation and editing. These are individual reports, not measured defect rates.

Sources:
- Goodnotes user report: https://www.reddit.com/r/GoodNotes/comments/1x0glwd/
- Goodnotes report of missing strokes, sync/export problems and battery drain: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/
- Goodnotes handwriting lag report: https://www.reddit.com/r/GoodNotes/comments/1qkxit0
- Notability App Store review describing delayed writing, crashes and rendering problems: https://apps.apple.com/au/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- fake-indexeddb project documentation: https://www.npmjs.com/package/fake-indexeddb

Engineering response:
1. Test persistence behavior, not only validators: save/read/list/update/delete, transaction aborts, and damaged-record preservation.
2. Treat an aborted IndexedDB transaction as a first-class failure path. Every returned promise must settle and every database connection must close on success, error, or abort.
3. Keep a clear boundary between emulator coverage and real Safari/iPadOS behavior. fake-indexeddb is an in-memory IndexedDB implementation for Node tests; it is not a substitute for quota, lifecycle, crash, or Pencil performance testing.
4. Continue to keep optional indexing and previews away from the durable write path. Never trade away the learner's committed work to improve perceived performance.


## Additional storage-safety design: corrupt-record overwrite prevention — December 26, 2026

Goodnotes distinguishes native editable backups from PDF exports and notes that export is not a restorable native backup on some platforms; its backup guidance also notes background backup cadence can leave recent work outside the cloud copy until the next successful run. Notability similarly distinguishes one-way third-party backup from two-way sync. These product distinctions make it important not to present an exported PDF as a complete editable recovery copy.

Sources:
- Goodnotes export format limitations: https://support.goodnotes.com/hc/en-us/articles/7353742824975-Export-documents-or-pages
- Goodnotes auto-backup frequency and sync distinction: https://support.goodnotes.com/hc/en-us/articles/7352786555279-How-to-Set-Up-Auto-Backup-in-Goodnotes
- Notability third-party backup vs sync: https://support.gingerlabs.com/en-us/articles/16300117-auto-backup-third-party-backup-guide
- Goodnotes recovery after reinstall: https://support.goodnotes.com/hc/en-us/articles/11044487961231-I-deleted-Goodnotes-and-reinstalled-it-and-some-or-all-of-my-notebooks-are-lost-or-inaccessible-greyed-out

Rander safeguard added in this increment: an import with a colliding document ID may replace a healthy existing document, but it cannot silently overwrite a damaged record. Read transactions now explicitly settle on abort/error and release their database connections. This is local corruption protection, not a substitute for independent versioned backups or cloud sync.


## Curriculum catalogue input safety and scaling — December 26, 2026

### User-facing failure signals considered

Public Goodnotes user discussions and reviews repeatedly mention blank or missing notebooks, disappearing handwriting, sync/export failures, lag in large notebooks, and battery drain. Notability App Store reviews similarly describe handwriting delay that spreads to navigation and editing, crashes, and notes that appear missing during sync or recovery. These are qualitative reports from individual users/reviewers, not representative defect-rate measurements and not evidence that all users experience the same defects.

Relevant examples:
- Goodnotes user report describing hours of work lost after a backup event: https://www.reddit.com/r/GoodNotes/comments/1x0glwd/
- Goodnotes user report describing disappearing strokes, sync/export issues and battery impact: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/
- Notability App Store review describing handwriting lag, crashes and rendering issues: https://apps.apple.com/au/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- Goodnotes export formats and distinction between Goodnotes document, PDF and image: https://support.goodnotes.com/hc/en-us/articles/7353742824975-Export-documents-or-pages

### Engineering response in the curriculum registry

The same reliability principle applies to curriculum ingestion: a malformed or unexpectedly large catalogue must not freeze the study workspace or be accepted as trustworthy content.

- Bound each hierarchy collection to 5,000 entries and the complete hierarchy to 50,000 visited items; stop traversal at either limit and return an explicit validation issue.
- Bound identifier/title/metadata lengths, subject capability count and source-page references.
- Require safe positive integers for hierarchy ordering.
- Keep source rights status and lesson review status as separate gates: a structurally valid record is not automatically approved for publication.
- Keep the schema subject-neutral; the limits apply equally to languages, sciences, humanities, mathematics, and future subjects.

These checks reduce avoidable resource exhaustion and invalid metadata acceptance. They do not replace server-side validation, authorization, ingestion scanning, rights review, database constraints, or real-device performance testing.


## Latest reliability research — December 26, 2026

Recent public user reports reinforce that the highest-risk note-taking failures are not missing feature requests but trust failures: content disappearing or becoming temporarily inaccessible, sync that stalls across devices, migration/search taking days for very large libraries, handwriting strokes glitching, and performance/battery degradation. These are individual reports and app-store reviews, not representative failure-rate measurements.

Examples reviewed:
- Goodnotes user report (December 3, 2026) describes disappearing strokes, sync/export problems and battery drain: https://www.reddit.com/r/GoodNotes/comments/1ybjjm4/
- Goodnotes user report (October 8, 2026) describes hours of notes lost after a backup event: https://www.reddit.com/r/GoodNotes/comments/1x0glwd/
- Notability user report (October 16, 2026) describes multi-day migration and search indexing for a 5,000+ note library: https://www.reddit.com/r/notabilityapp/comments/1x73crx/
- Notability App Store review response describes sync stalls under storage pressure/Low Power Mode and account mismatch across devices: https://apps.apple.com/iq/app/notability-ai-notes-pdf-app/id360593530?platform=ipad&see-all=reviews
- Notability user report (March 21, 2026) describes slow AI features, notes unloading, sync delays and Apple Pencil lag: https://www.reddit.com/r/notabilityapp/comments/1rzzze7

Engineering responses added in this iteration:
- Reject oversized curriculum JSON before parsing or saving; preserve the original oversized local payload in a best-effort recovery key rather than silently replacing it.
- Bound retained companion-book validation data by the remaining traversal budget, avoiding multiplicative memory growth across subjects.
- Add tests that assert import rejection, recovery preservation, and non-mutation on rejected oversized saves.

Remaining non-negotiable gaps: localStorage recovery is not durable backup; no cross-device synchronization or conflict resolution is implemented by these changes; browser test doubles do not measure Apple Pencil latency, iPadOS storage pressure, battery consumption, or real WebKit behavior. Do not market these protections as solving those unsolved problems.


### Curriculum administration reliability lesson

A hierarchy editor must share one schema contract with its validator. A UI that accepts a new system/grade/subject/book but cannot persist it creates silent workflow failure and undermines trust. The editor now supplies stable one-based ordering for every hierarchy level, and the v1 loader/import path backfills only missing legacy order fields while preserving explicit invalid values for correction. Migration itself is traversal-bounded.


### Editorial publishing boundary

A curriculum administration interface must not be mistaken for a learner-facing publication pipeline. The learner catalogue now reads the managed registry and applies two explicit gates: book rights must be approved, and each lesson must be approved with a traceable source-page range. This prevents draft, restricted, or untraceable material from appearing as released learning content. The implementation is local-browser only; production-grade role-based approval and shared publishing still require a trusted backend.


### Recovery and publication UX response

Reliability reports about missing or inaccessible notes make a recovery path valuable only if users can actually reach and export it. The curriculum manager now surfaces preserved recovery data as an explicit download action and requires a separate confirmation before deleting it. The learner catalogue also consumes the managed registry through publication gates, so administrative drafts are not confused with released lessons. These remain local-device protections; users still need external exports until durable shared backup exists.


## Additional reliability increment — page-level editable revisions (December 26, 2026)

Recent public reports and app-store feedback continue to identify disappearing work, sync stalls, and slow large-library migrations as high-impact trust failures. Goodnotes release notes also document fixes for handwriting/flashcard content disappearing after moves and for sync states that failed to reflect edits across devices. Notability's current App Store response describes stalled iCloud downloads under storage pressure or Low Power Mode, and the need for matching account/provider identity across devices. These sources support testing and design requirements; they do not establish a representative failure rate.

Sources reviewed:
- Goodnotes release notes, including handwriting-content and sync fixes: https://apps.apple.com/us/app/goodnotes-ai-notes-docs-pdf/id1444383602
- Notability App Store review and developer response on temporarily missing notes and sync stalls: https://apps.apple.com/iq/app/notability-ai-notes-study/id360593530?platform=ipad&see-all=reviews
- Goodnotes user report of hours of work lost after a backup event: https://www.reddit.com/r/GoodNotes/comments/1x0glwd/
- Notability user report of multi-day migration and search indexing for 5,000+ notes: https://www.reddit.com/r/notabilityapp/comments/1x73crx/

### Implemented response

Rander now keeps up to 12 validated, editable revisions per PDF page in a dedicated IndexedDB store. Ink and annotation updates checkpoint the prior page inside the same transaction as the new write. A failed checkpoint aborts the write; restoration checkpoints the displaced current state; deletion of a source PDF removes its related page revisions transactionally. This is deliberately separate from PDF export: the revision record retains editable stroke and annotation data rather than flattening it into a page image.

### Explicit boundaries

This is local page-level version history, not an independent backup or cloud sync. Browser storage remains device-local and quota-limited. The automated test double cannot prove real Safari/iPadOS durability, lifecycle recovery, or stylus latency. The next product layer should expose revision history to learners, provide a verified portable editable archive, and eventually implement authenticated cross-device sync with explicit conflict resolution rather than last-write-wins.


### Learner workflow: visible page revision history

The revision mechanism is now reachable from the PDF reader rather than being only a storage API. A learner can inspect the current page's local editable versions, distinguish them by timestamp and content counts, and restore one. The current state is checkpointed before replacement. This directly addresses the user-facing part of the lost-work problem: recovery must be discoverable and understandable, not merely technically possible.

The UI intentionally labels revisions as local-device copies. It does not claim cloud backup, account synchronization, or a complete notebook archive.


## Portable native backup: competitor lessons and Rander response — December 26, 2026

Official product documentation reveals important trade-offs that should inform Rander's backup model:

- Goodnotes distinguishes its native editable document backup from PDF export; a flattened PDF cannot restore the same editable notebook state. Its automatic backup can run at a reduced cadence (about 12 hours by default on Apple devices), so edits since the last successful backup may not yet exist in the external copy. It also documents memory-related crashes with large PDFs, extensive strokes, indexing, and simultaneous PDF export.
- Notability distinguishes one-way third-party backup from two-way iCloud sync. Its troubleshooting guidance identifies delayed sync, missing notes, account mismatch, low device/iCloud storage, Low Power Mode, connectivity, and concurrent edits as failure conditions. Its missing-notes guidance explicitly calls out conflict resolution and sync interruption.

Sources:
- Goodnotes Auto Backup: https://support.goodnotes.com/hc/en-us/articles/7352786555279-How-to-Set-Up-Auto-Backup-in-Goodnotes
- Goodnotes export formats and native-vs-PDF distinction: https://support.goodnotes.com/hc/en-us/articles/7353742824975-Export-documents-or-pages
- Goodnotes crash/performance guidance for large PDFs, strokes, indexing and PDF export: https://support.goodnotes.com/hc/en-us/articles/7616931415951-Goodnotes-Crashes-Troubleshooting-Basics
- Notability iCloud sync troubleshooting (updated November 23, 2026): https://support.gingerlabs.com/en-us/articles/16300143-troubleshooting-icloud-sync
- Notability missing notes after iCloud sync: https://support.gingerlabs.com/en-us/articles/16635808-troubleshooting-missing-notes-after-icloud-symbol-appears
- Notability backup vs sync: https://support.gingerlabs.com/en-us/articles/16300117-auto-backup-third-party-backup-guide

### Implemented response

Rander now supports a portable, versioned, editable archive for an individual PDF study document. It contains the original PDF bytes, current page-level handwriting and annotations, and retained page revisions. Import validates the archive and restores all included records in one IndexedDB transaction. It refuses to overwrite an existing document ID and rejects malformed or partially damaged archive content. The PDF reader exposes separate export and restore controls.

### Remaining engineering requirements

- Replace JSON/base64 with a streaming binary container or ZIP-based format to reduce peak memory on large iPads.
- Add authenticated provenance/signatures and encryption-at-rest for sensitive backup destinations. The current SHA-256 checksum detects accidental corruption or modification but does not prove authorship or provide confidentiality.
- Add whole-library batch export/import with resumable progress and partial-failure reporting.
- Add authenticated remote backup and sync only after a real backend, account ownership model, version vectors/revision identity, and conflict UX exist. Do not implement last-write-wins.
- Test real Safari/iPadOS quota, app suspension, low-storage conditions, import cancellation, and large-document memory pressure. Node/fake-indexeddb tests do not establish those behaviors.

The product reports cited above are official vendor documentation, not independent proof of defect rates. They are used to derive explicit failure scenarios and product requirements.

## Backup integrity research and engineering follow-up — December 26, 2026

Additional current user reports reinforce two distinct failure classes: (1) notes that appear missing after account changes, interrupted migration, or sync conflicts; and (2) exports that fail or become impractical for very large libraries. Notability's current support guidance explicitly identifies account mismatch, incomplete cloud migration, interrupted sync, storage pressure, and conflict handling as troubleshooting areas. Goodnotes community reports describe long handwritten documents crashing during export or requiring manual splitting. These are qualitative reports and vendor troubleshooting statements, not measured defect rates.

Sources reviewed:
- Notability: notes missing after signing in, September 3, 2026: https://support.gingerlabs.com/en-us/articles/16810282-notes-missing-after-signing-in-to-your-notability-account
- Notability: missing notes during Notability Cloud migration: https://support.gingerlabs.com/en-us/articles/16300031-troubleshooting-missing-notes-in-notability-cloud
- Notability: missing notes after iCloud sync: https://support.gingerlabs.com/en-us/articles/16635808-troubleshooting-missing-notes-after-icloud-symbol-appears
- Goodnotes user report of a 450-page handwritten export that repeatedly crashed and had to be split: https://www.reddit.com/r/GoodNotes/comments/1v9g19y
- Goodnotes user report describing hours of notes lost after a backup event: https://www.reddit.com/r/GoodNotes/comments/1x0glwd

Rander response in this iteration:
- Single-document export now walks IndexedDB page and revision records with cursors rather than cloning all records from the complete library with `getAll()`. This avoids loading unrelated books' large image/ink records into the export's working set.
- Export and import both enforce page IDs against the PDF's declared page-count metadata. A page 2 record cannot be smuggled into a one-page archive merely by recomputing its checksum.
- Regression tests cover out-of-range records at both export and import boundaries.

Remaining limitations are explicit: export still constructs a complete JSON/base64 archive for the selected document in memory; batch-library backup, resumable transfer, remote backup, account identity, and multi-device conflict resolution are not implemented. Never treat the SHA-256 checksum as encryption or authenticated authorship.