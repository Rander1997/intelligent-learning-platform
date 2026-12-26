# Personal PDF learning graph: provenance-first foundation

## Why this slice exists

The personal PDF reader already stores OCR text, normalized word geometry, confidence signals, page structure and provisional table candidates. Those are useful extraction artifacts, but they do not yet express educational meaning. A question, its options, the correct answer, its explanation, a term and its definition must be connected explicitly before a learning workflow can safely consume them.

## Comparative product research

- Microsoft Azure AI Document Intelligence represents layout as pages, paragraphs, words, figures, selection marks and tables. Table cells retain row/column indexes, spans, bounding polygons, header flags and references to text spans. Its documentation also calls out post-processing for tables split across pages. This is a useful data-contract benchmark, not evidence that a local geometry heuristic achieves the same accuracy: https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout
- Google Document AI keeps OCR text anchors and page-level layout objects, including tokens, paragraphs and bounding polygons. This reinforces that extracted text and its visual evidence should remain linked instead of being flattened into one string: https://docs.cloud.google.com/document-ai/docs/handle-response
- Public practitioner discussions report OCR transcription errors in tables and the need to review extracted values before using them. These are anecdotal experiences rather than representative benchmark results: https://www.reddit.com/r/computervision/comments/1ctf0jh/2024_review_of_ocr_tools_extracting_text_from/

## Implemented foundation

Added `apps/web/src/lib/pdf-learning-graph.ts` as a pure, typed model for one student's private PDF:

- Typed educational nodes: document, section, lesson, paragraph, heading, question, option, answer, explanation, term, definition, example, figure, table and table-cell.
- Typed relationships: contains, has-option, answers, explains, defines, example-of, illustrates and cell-of.
- Every node and relationship carries page provenance, exact source excerpt, source OCR word indexes, optional normalized page bounds, confidence and a review state.
- The graph is explicitly scoped to `personal-pdf` and a single `documentId`; cross-document links are rejected.
- Validation rejects malformed identifiers, duplicate IDs, missing endpoints, self-links, incompatible relation types, invalid confidence, invalid page geometry, invalid OCR indexes and cycles in the contains hierarchy.
- AI-created content can remain `proposed`. Validation does not promote, persist, publish or certify any claim.

Added `apps/web/tests/pdf-learning-graph.test.mjs` with regression cases for valid question/option/answer/explanation links, document isolation, missing endpoints, incompatible relation types, provenance bounds, hierarchy cycles, duplicate IDs, self-links and review-state preservation.

## Local persistence and backup lifecycle

The graph now has a dedicated IndexedDB object store, `learning-graphs`, in the existing private PDF database (schema version 5):

- One graph record is keyed by its owning `documentId`; saving requires the original PDF to exist and every evidence page to be within its page count.
- Reads revalidate the graph and its source-document relationship. Invalid or orphaned records are rejected rather than presented as trustworthy learning content.
- Deleting a personal PDF deletes its graph in the same IndexedDB transaction as the PDF, OCR pages, ink and page snapshots.
- Editable backup format version 3 includes the graph in the SHA-256 protected payload. Import validates the graph before writing and commits the graph and document together.
- Version 1 and 2 backups remain supported; those older formats simply contain no learning graph.

Five additional storage regression cases cover private-document lifecycle, page-range rejection, version-3 backup round-trip, and tamper rejection. The existing IndexedDB tests that open the database directly were updated to schema version 5.


## Additional product feedback incorporated

- Goodnotes' public feedback forum contains requests for integrated OCR on imported scanned PDFs, because exporting to an external OCR tool and re-importing interrupts the study workflow and creates version confusion. This supports keeping OCR and its learning graph inside the student's local PDF workspace: https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes/filters/hot?page=4
- A recent Capterra review describes slow handling of large PDFs and imperfect handwritten search as areas for improvement. This is one review, not a representative measurement; it motivates bounded processing and explicit review rather than claiming perfect recognition: https://www.capterra.com/p/233930/GoodNotes/reviews/
- Google Document AI's response model links extracted text to layout objects through text anchors, page numbers and normalized bounding polygons. The graph follows the same provenance-first principle while keeping all data local: https://docs.cloud.google.com/document-ai/docs/handle-response
- Microsoft Document Intelligence documents row/column indexes, row and column spans, header recognition, bounding polygons and source word references for table cells. Rander's current table detection is still heuristic and should not be described as equivalent; these fields are a future benchmark for richer table extraction: https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout

## Human review transition engine\n\nAdded `apps/web/src/lib/pdf-learning-review.ts` as a pure, immutable review workflow:\n\n- `proposed` items can be marked `reviewed` or rejected; only `reviewed` items can be confirmed. Confirmed/rejected decisions are terminal in this first version.\n- Every successful decision returns an audit event with actor, timestamp, target, previous/next state and optional note. The caller must persist that event atomically with the graph; this module does not pretend to provide storage or authentication.\n- Optional expected-state checking prevents a stale review screen from silently overwriting a newer decision.\n- The source graph is never mutated, and graph validation is required before a decision is accepted.\n\nAdded `apps/web/tests/pdf-learning-review.test.mjs` to cover allowed/blocked transitions, stale writes, invalid graphs, missing targets, event metadata and immutability.\n\n## Deliberate non-goals and safeguards

- This is a data contract and validator, not yet an extraction model, graph database, user interface, question generator or answer engine.
- No graph content is uploaded or shared. The graph is stored locally in the dedicated personal-PDF object store.
- It is not connected to the official curriculum library. The scope guard is intentional: private student documents must not become official curriculum.
- A confidence score is a review signal, not a calibrated probability of correctness.
- A relation can be visually plausible and still be semantically wrong. Proposed links must be reviewed against the page image before being used as a confirmed learning fact.
- The current schema records one source page per evidence item. Cross-page relations can be represented by separate evidence-bearing nodes/edges, but automatic multi-page table or question reconstruction is not implemented.
- Review-state metadata is not yet an authenticated audit trail. A future persistence/UI layer must record who reviewed a fact, when, and what source evidence was changed.

## Next engineering gates

1. Build a labelled Arabic/English dataset from real textbook pages: question/options/answers, vocabulary/definitions/examples, diagrams/captions, tables, mixed RTL/LTR text and multi-page exercises.
2. Measure node extraction precision/recall and relation precision/recall separately; do not hide relation mistakes inside a single OCR score.
3. Add a review UI that shows source page evidence beside each proposed relation and supports confirm, reject and correction with undo.
4. Persist graph records in a dedicated personal-PDF store keyed by document ID, with deletion and backup behavior tested independently from official curriculum.
5. Require explicit provenance and review policy before any confirmed graph can drive generated explanations, quizzes or answer keys.

## Verification status

Regression tests were authored but not executed in this environment. No local typecheck, lint, build or deployment was run. This commit is source work only.


## واجهة مراجعة المقاطع المرتبطة بالمصدر

أضيفت واجهة `PdfLearningGraphReview` إلى قارئ PDF الشخصي، وتعمل على مستوى الملف الشخصي الحالي فقط:

- تحميل خريطة المعرفة من مخزن IndexedDB المرتبط بمعرّف الملف؛ لا توجد قناة إلى مكتبة المناهج الرسمية.
- إنشاء مقترح فقرة واحد من نص OCR للصفحة الحالية، مع الاحتفاظ بنص الدليل الأصلي ورقم الصفحة ومؤشرات كلمات OCR وثقة OCR.
- لا يُنشأ جواب صحيح ولا علاقة سؤال/جواب آلياً من ترتيب النص أو من التخمين. المقترح الأولي فقرة مصدرية فقط.
- يستطيع الطالب تعديل نص المقطع، وضعه في حالة «تمت مراجعته»، أو اعتماده يدوياً، أو رفضه.
- تُعرض أدلة المصدر ومؤشرات الكلمات، كما تعرض حالات المراجعة وأعدادها على مستوى الملف.
- الحفظ الصريح متاح في أي وقت، وتُرسل محاولة حفظ أخيرة للتغييرات غير المحفوظة عند مغادرة الملف الحالي كحماية إضافية؛ وتظهر حالة التغييرات غير المحفوظة بوضوح. يوجد تراجع عن آخر تغيير في الواجهة.
- الاعتماد لا يعني أن OCR صحيح؛ يظل التنبيه إلى مراجعة الصفحة الأصلية ظاهراً. النص الدليلي لا يتغير عند تحرير نص المقطع، وبذلك يبقى الأصل قابلاً للتدقيق.

### حدود المرحلة الحالية

هذه واجهة مراجعة أولية لمقاطع نصية من الصفحة، وليست بعد مصنفاً دلالياً للأسئلة والاختيارات والإجابات والجداول. لا توجد بعد أداة تحرير علاقات graph edges داخل الواجهة، ولا توليد أسئلة من العقد المعتمدة. يجب أن تأتي هذه الخطوات لاحقاً مع مراجعة كل علاقة ومصدرها، لا بافتراض صحة مخرجات النموذج.

## قرارات مستفادة من مراجعات المنتجات وتجارب الاستخدام

تؤكد مراجعات أدوات PDF أن جودة التجربة لا تتعلق بعدد الأدوات فقط: الاستقرار وفقدان التعليقات، بطء المستندات الكبيرة، تباين المزايا بين الأجهزة، صعوبة الواجهة، وقيود OCR/AI المدفوعة كلها نقاط احتكاك تكررت في مراجعات المنتجات. لذلك اعتمدت هذه المرحلة:
- حفظاً محلياً صريحاً مع بقاء ملف المصدر منفصلاً.
- دليلاً قابلاً للفحص لكل مقطع بدلاً من عرض نص مولّد بلا مصدر.
- حالات واضحة للمقترح والمراجعة والاعتماد والرفض.
- عدم توليد إجابات صحيحة أو علاقات تلقائياً من OCR غير مضمون.
- واجهة مختصرة قابلة للطي بدلاً من ازدحام أدوات قارئ PDF.

هذه قرارات تصميم مستندة إلى مراجعات وملاحظات عامة وليست ادعاءً بإجراء اختبار قابلية استخدام مستقل على طلاب Rander. وتظل الحاجة قائمة إلى اختبارات على ملفات عربية فعلية، وملفات ثنائية اللغة، والصفحات متعددة الأعمدة والجداول.


## محرر العناصر والعلاقات التعليمية

توسعت واجهة المراجعة لتسمح للطالب ببناء رسم معرفي قابل للتدقيق بدلاً من حفظ فقرات فقط:

- إنشاء عناصر يدوية من الأنواع: سؤال، اختيار، إجابة، شرح، مصطلح، تعريف، مثال، عنوان وفقرة. جميع العناصر الجديدة تبدأ بحالة `proposed`.
- ربط عنصرين بعلاقة من الأنواع المدعومة في المخطط، مثل السؤال/الاختيار، الإجابة/السؤال، الشرح، التعريف، المثال، الاحتواء، التوضيح، وخلايا الجدول.
- كل علاقة جديدة تحفظ دليل الصفحة ونص OCR ومؤشرات الكلمات وثقة OCR.
- يمكن مراجعة العلاقة أو اعتمادها أو رفضها أو حذفها، كما يمكن حذف العنصر مع إزالة العلاقات التي تعتمد عليه.
- يجري التحقق من توافق أنواع طرفي العلاقة قبل إضافتها، ثم يعاد التحقق من الرسم كاملاً قبل الحفظ. هذا يمنع مثلاً ربط «مصطلح» بعلاقة «له اختيار» المخصصة لسؤال واختيار.
- أضيفت فحوص تمنع نصوص الأدلة الفارغة وتكرار مؤشرات كلمات OCR داخل الدليل الواحد، إلى جانب التحقق السابق من الثقة والحدود والصفحات والملكية.
- أسماء أنواع العناصر والعلاقات معروضة بالعربية في الواجهة.

### حدود الدقة

هذا محرر يدوي مساعد، وليس مستخرجاً دلالياً تلقائياً. النص الذي يكتبه الطالب في عنصر سؤال أو إجابة لا يصبح حقيقة لمجرد حفظه؛ تظل حالة المراجعة واضحة. دليل العلاقة في هذه النسخة هو مقطع OCR على مستوى الصفحة الحالية، وليس بعدُ تحديداً دقيقاً لنطاق مستقل لكل علاقة. كما لا توجد بعد آلية لتوليد اختبار تلقائياً أو ضمان عدم تكرار الأسئلة. يجب تطوير استخراج أدلة أكثر دقة قبل توسيع التوليد الآلي.

## تحديث بحث المنافسين وملاحظات المستخدمين

مراجعة المصادر العامة في ديسمبر 2026 أظهرت نقاطاً مهمة:

- في منتدى Goodnotes، يطلب المستخدمون OCR مدمجاً للملفات المصورة والصور داخل ملفات PDF حتى لا يضطروا إلى التصدير إلى أداة أخرى ثم إعادة الاستيراد، وهي عملية تقطع سير المذاكرة. [Goodnotes community request](https://www.reddit.com/r/GoodNotes/comments/1sqr9eb/can_we_please_get_ocr_support_for_images/) و[طلب أدوات OCR وتحويل PDF](https://feedback.goodnotes.com/forums/191274-customer-suggestions-for-goodnotes-apple/suggestions/50848508-pdf-conversion-ocr-and-batch-utility-converter).
- توضح Adobe في إفصاحها الرسمي أن إجابات AI قد تكون غير دقيقة، وأن الإسناد القابل للنقر قد يشير أحياناً إلى قسم غير ذي صلة؛ كما تشير إلى قيود في إظهار الإسناد عندما تختلف لغة السؤال/الإجابة عن لغة المستند. [Adobe AI attribution disclosure](https://helpx.adobe.com/uk/acrobat/desktop/use-acrobat-ai/understand-usage-policies/user-disclosures.html). لذلك لا يكفي وجود citation شكلي؛ يجب أن يفتح الدليل الصحيح فعلاً وأن يراجع الطالب السياق.
- تعرض مراجعات Quizlet مشكلات في مزامنة مجموعات الدراسة الكبيرة، وصعوبة نسخ مجموعات معزولة، كما وردت شكاوى فردية عن تكرار الأسئلة وعدم ملاءمة بعض الاختيارات للسؤال. هذه مراجعات مستخدمين وليست قياساً إحصائياً شاملاً. [Software Advice Quizlet reviews](https://www.softwareadvice.com/product/486629-Quizlet/reviews/) و[Capterra Quizlet reviews](https://www.capterra.com/p/202775/Quizlet/reviews/).

الاستجابة التصميمية في Rander:
1. ربط كل عنصر وعلاقة بمصدر الصفحة بدلاً من عرض استنتاج بلا أثر قابل للتدقيق.
2. التحقق من توافق نوع العلاقة قبل حفظها.
3. عدم ترقية أي سؤال أو إجابة إلى محتوى معتمد تلقائياً.
4. إبقاء ملفات الطالب في مساحة خاصة، مع حفظ محلي منفصل.
5. بناء الاختبارات مستقبلاً من رسم معرفي تمت مراجعته، مع اختبارات تكرار وجودة خيارات ومراجعة مصدر الإجابة.

هذه مراجعة مكتبية لمصادر عامة وليست اختبار استخدام ميدانياً، ولا تعني أن Rander تجاوز المنتجات المذكورة في كل الخصائص.


### تحسينات الاعتمادية في محرر العلاقات

- يمنع محرر الصفحة إضافة المقطع أو العنصر أو العلاقة نفسها مرة ثانية بالتركيب نفسه داخل الصفحة.
- إذا تغيّر الرسم أثناء حفظ نسخة سابقة، لا يعلن المحرر خطأً أن آخر التعديلات حُفظت؛ يوضح أن النسخة السابقة حُفظت وأن هناك تعديلات أحدث ما زالت بحاجة إلى الحفظ.
- التراجع يبقى متاحاً لآخر تعديل، ويؤدي حذف عنصر إلى إزالة العلاقات التابعة له حتى لا تبقى أطراف مفقودة.
- أضيفت حالتا اختبار للتحقق من رفض الأدلة الفارغة ومؤشرات OCR المكررة، وأصبح ملف اختبارات الرسم المعرفي يحتوي عشرة سيناريوهات مكتوبة.
