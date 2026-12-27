import type { UniversalLesson } from "./learning-content";
import { getLessonApprovalBlockers, validateUniversalLesson } from "./lesson-validation";
import type { SpeechAssetManifest } from "./lesson-speech-manifest";

export type ReleaseBookRole = "student" | "activity" | "workbook" | "reference";
export type ReleaseSourceRecord = {
  sourceId: string;
  textbookId: string;
  /** Activity/workbook source must point back to its exact Student Book ID. */
  linkedBookId?: string;
  role: ReleaseBookRole;
  edition: string;
  rightsStatus: "pending" | "approved" | "restricted";
  pageNumbers: number[];
  contentFingerprint: string;
  activityItems?: Array<{ itemId: string; title: string; pageStart: number; pageEnd: number }>;
};
export type ApprovedActivityLink = {
  id: string;
  lessonId: string;
  activityBookId: string;
  studentBookId: string;
  studentSourceId: string;
  sourceId: string;
  itemId: string;
  title: string;
  pageStart: number;
  pageEnd: number;
  approvedBy: string;
  approvedAt: string;
};
export type CurriculumReleaseIssueCode =
  | "invalid-lesson" | "lesson-not-published" | "missing-owner-review" | "invalid-release-metadata"
  | "missing-source-record" | "source-rights-not-approved" | "duplicate-source"
  | "citation-source-missing" | "citation-page-missing" | "citation-edition-mismatch"
  | "citation-role-mismatch" | "invalid-activity-link" | "activity-source-mismatch"
  | "activity-rights-not-approved" | "activity-item-not-in-source" | "lesson-quality-blocker" | "invalid-speech-manifest";
export type CurriculumReleaseIssue = { code: CurriculumReleaseIssueCode; message: string; itemId?: string; sourceId?: string; pageNumber?: number };
export type CurriculumReleasePackage = {
  schemaVersion: "rander-curriculum-release/1.0";
  releaseId: string;
  contentFingerprint: string;
  createdAt: string;
  publishedBy: string;
  lessonVersion: number;
  lesson: UniversalLesson;
  structurePath: string[];
  sources: ReleaseSourceRecord[];
  approvedActivityLinks: ApprovedActivityLink[];
  speechManifest: SpeechAssetManifest;
  runtimePolicy: {
    readOnly: true;
    allowOnDemandSpeechGeneration: false;
    playApprovedSpeechAssetsOnly: true;
    allowUnapprovedActivityLinks: false;
  };
};
export type CurriculumReleaseBuildResult =
  | { ok: true; package: CurriculumReleasePackage; issues: [] }
  | { ok: false; package: null; issues: CurriculumReleaseIssue[] };

function isDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function isNonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
/** Stable FNV fingerprint for change detection only; server publication should replace it with SHA-256. */
function fingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function isSpeechManifest(value: unknown, lessonId: string): value is SpeechAssetManifest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const manifest = value as Partial<SpeechAssetManifest>;
  if (manifest.schemaVersion !== "rander-speech-manifest/1.0" || manifest.lessonId !== lessonId ||
      !Array.isArray(manifest.entries) || manifest.entries.length > 100_000 ||
      !Array.isArray(manifest.staleEntries) || manifest.staleEntries.length > 100_000) return false;
  const validEntry = (entry: unknown, stale: boolean) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const item = entry as Partial<SpeechAssetManifest["entries"][number]>;
    return isNonEmpty(item.key) && isNonEmpty(item.contextKey) && isNonEmpty(item.text) &&
      isNonEmpty(item.locale) && isNonEmpty(item.voiceProfile) && isNonEmpty(item.textHash) &&
      ["lesson-content", "instruction", "correct-feedback", "incorrect-feedback", "hint", "retry", "completion"].includes(String(item.role)) &&
      ["pending", "generated", "reviewed", "approved", "stale", "rejected"].includes(String(item.status)) &&
      Number.isSafeInteger(item.assetVersion) && Number(item.assetVersion) > 0 &&
      (stale ? item.status === "stale" : item.status !== "stale") &&
      (item.status !== "approved" || isNonEmpty(item.audioAssetRef));
  };
  const entries = [...manifest.entries, ...manifest.staleEntries];
  return entries.every((entry, index) => validEntry(entry, index >= manifest.entries!.length)) &&
    new Set(entries.map((entry) => entry.key)).size === entries.length;
}
function issue(issues: CurriculumReleaseIssue[], code: CurriculumReleaseIssueCode, message: string, details: Partial<CurriculumReleaseIssue> = {}) {
  issues.push({ code, message, ...details });
}

/**
 * Creates a deterministic, read-only release artifact after editorial approval.
 * It does not persist, upload, authenticate, publish, or generate audio.
 */
export function buildCurriculumReleasePackage(input: {
  lesson: UniversalLesson;
  lessonVersion: number;
  publishedAt: string;
  publishedBy: string;
  structurePath: string[];
  sources: ReleaseSourceRecord[];
  approvedActivityLinks?: ApprovedActivityLink[];
  speechManifest: SpeechAssetManifest;
}): CurriculumReleaseBuildResult {
  const issues: CurriculumReleaseIssue[] = [];
  if (!input || !validateUniversalLesson(input.lesson)) {
    issue(issues, "invalid-lesson", "الدرس لا يجتاز التحقق البنيوي.");
    return { ok: false, package: null, issues };
  }
  const lesson = input.lesson;
  for (const blocker of getLessonApprovalBlockers(lesson)) {
    issue(issues, "lesson-quality-blocker", blocker.message, { itemId: blocker.blockId });
  }
  if (lesson.status !== "published") issue(issues, "lesson-not-published", "لا يمكن تجهيز حزمة الطالب قبل اكتمال الاعتماد والنشر التحريري.");
  if (lesson.review.required && (!isNonEmpty(lesson.review.reviewedBy) || !isDate(lesson.review.reviewedAt))) {
    issue(issues, "missing-owner-review", "بيانات اعتماد المراجع غير مكتملة.");
  }
  if (!Number.isSafeInteger(input.lessonVersion) || input.lessonVersion < 1 ||
      !isDate(input.publishedAt) || !isNonEmpty(input.publishedBy) ||
      !Array.isArray(input.structurePath) || !input.structurePath.length || input.structurePath.length > 100 ||
      !input.structurePath.every(isNonEmpty) || !Array.isArray(input.sources) || input.sources.length > 1_000 ||
      (input.approvedActivityLinks !== undefined &&
        (!Array.isArray(input.approvedActivityLinks) || input.approvedActivityLinks.length > 100_000))) {
    issue(issues, "invalid-release-metadata", "بيانات الإصدار أو المسار البنيوي أو قائمة المصادر غير صالحة.");
  }
  const sourceById = new Map<string, ReleaseSourceRecord>();
  for (const source of input.sources ?? []) {
    if (!source || !isNonEmpty(source.sourceId) || !isNonEmpty(source.textbookId) ||
        (["activity", "workbook"].includes(source.role) && !isNonEmpty(source.linkedBookId)) ||
        !isNonEmpty(source.edition) || !isNonEmpty(source.contentFingerprint) ||
        !["student", "activity", "workbook", "reference"].includes(source.role) ||
        !["pending", "approved", "restricted"].includes(source.rightsStatus) ||
        !Array.isArray(source.pageNumbers) || source.pageNumbers.length > 100_000 ||
        !source.pageNumbers.every((page) => Number.isSafeInteger(page) && page > 0) ||
        new Set(source.pageNumbers).size !== source.pageNumbers.length ||
        (source.activityItems !== undefined && (!Array.isArray(source.activityItems) ||
          source.activityItems.length > 100_000 ||
          !source.activityItems.every((item) => item && isNonEmpty(item.itemId) && isNonEmpty(item.title) &&
            Number.isSafeInteger(item.pageStart) && Number.isSafeInteger(item.pageEnd) &&
            item.pageStart > 0 && item.pageEnd >= item.pageStart) ||
          new Set(source.activityItems.map((item) => item.itemId)).size !== source.activityItems.length))) {
      issue(issues, "missing-source-record", "سجل مصدر الكتاب غير مكتمل أو غير صالح.", { sourceId: source?.sourceId });
      continue;
    }
    if (sourceById.has(source.sourceId)) issue(issues, "duplicate-source", "معرّف المصدر مكرر داخل حزمة الإصدار.", { sourceId: source.sourceId });
    else sourceById.set(source.sourceId, source);
    if (source.rightsStatus !== "approved") issue(issues, "source-rights-not-approved", "حقوق هذا المصدر غير معتمدة للنشر.", { sourceId: source.sourceId });
  }
  for (const textbookId of lesson.curriculum.textbookIds) {
    if (!(input.sources ?? []).some((source) => source.textbookId === textbookId)) {
      issue(issues, "missing-source-record", "أحد الكتب المرتبطة بالدرس لا يملك سجل مصدر في حزمة الإصدار.", { itemId: textbookId });
    }
  }
  for (const block of lesson.blocks) {
    for (const citation of block.citations) {
      const source = sourceById.get(citation.sourceId);
      if (!source) {
        issue(issues, "citation-source-missing", "استشهاد المحتوى لا يشير إلى مصدر موجود داخل حزمة الإصدار.", { itemId: block.id, sourceId: citation.sourceId, pageNumber: citation.pageNumber });
        continue;
      }
      if (!Number.isSafeInteger(citation.pageNumber) || !source.pageNumbers.includes(Number(citation.pageNumber))) {
        issue(issues, "citation-page-missing", "يجب أن يشير كل استشهاد منشور إلى صفحة أصلية محددة ضمن سجل المصدر.", { itemId: block.id, sourceId: citation.sourceId, pageNumber: citation.pageNumber });
      }
      if (citation.edition !== source.edition) issue(issues, "citation-edition-mismatch", "طبعة الاستشهاد لا تطابق طبعة سجل المصدر.", { itemId: block.id, sourceId: citation.sourceId, pageNumber: citation.pageNumber });
      if (citation.bookRole !== source.role) issue(issues, "citation-role-mismatch", "نوع الكتاب في الاستشهاد لا يطابق سجل المصدر.", { itemId: block.id, sourceId: citation.sourceId, pageNumber: citation.pageNumber });
      if (!lesson.curriculum.textbookIds.includes(source.textbookId)) issue(issues, "citation-source-missing", "المصدر غير مرتبط بقائمة كتب هذا الدرس.", { itemId: block.id, sourceId: citation.sourceId });
    }
  }
  const activityLinks = Array.isArray(input.approvedActivityLinks) ? input.approvedActivityLinks : [];
  const activityIds = new Set<string>();
  for (const link of activityLinks) {
    const source = link ? sourceById.get(link.sourceId) : undefined;
    if (!link || !isNonEmpty(link.id) || activityIds.has(link.id) ||
        link.lessonId !== lesson.id || !isNonEmpty(link.activityBookId) ||
        !isNonEmpty(link.studentBookId) || !lesson.curriculum.textbookIds.includes(link.studentBookId) ||
        !isNonEmpty(link.studentSourceId) || !isNonEmpty(link.itemId) || !isNonEmpty(link.title) ||
        !Number.isSafeInteger(link.pageStart) || !Number.isSafeInteger(link.pageEnd) ||
        link.pageStart < 1 || link.pageEnd < link.pageStart || link.pageEnd - link.pageStart > 100_000 ||
        !isNonEmpty(link.approvedBy) || !isDate(link.approvedAt)) {
      issue(issues, "invalid-activity-link", "رابط نشاط معتمد غير مكتمل أو لا يطابق الدرس.", { itemId: link?.id });
      continue;
    }
    activityIds.add(link.id);
    let activityPagesPresent = Boolean(source);
    if (source) {
      for (let page = link.pageStart; page <= link.pageEnd; page++) {
        if (!source.pageNumbers.includes(page)) { activityPagesPresent = false; break; }
      }
    }
    const linkedStudentSource = sourceById.get(link.studentSourceId);
    const studentSourceMatches = linkedStudentSource?.textbookId === link.studentBookId &&
      linkedStudentSource.role === "student" && linkedStudentSource.rightsStatus === "approved";
    if (!source || source.textbookId !== link.activityBookId ||
        source.linkedBookId !== link.studentBookId || !studentSourceMatches ||
        !["activity", "workbook"].includes(source.role) || !activityPagesPresent) {
      issue(issues, "activity-source-mismatch", "التمرين لا يطابق كتاب النشاط المرتبط بكتاب الطالب وصفحاته المعتمدة.", { itemId: link.id, sourceId: link.sourceId });
    } else if (source.rightsStatus !== "approved") {
      issue(issues, "activity-rights-not-approved", "حقوق كتاب النشاط غير معتمدة للنشر.", { itemId: link.id, sourceId: link.sourceId });
    } else if (!source.activityItems?.some((item) => item.itemId === link.itemId &&
      item.title === link.title && item.pageStart === link.pageStart && item.pageEnd === link.pageEnd)) {
      issue(issues, "activity-item-not-in-source", "عنصر النشاط لا يطابق سجل العناصر المستخرج من كتاب النشاط.", { itemId: link.id, sourceId: link.sourceId });
    }
  }
  const speech = input.speechManifest;
  if (!isSpeechManifest(speech, lesson.id)) {
    issue(issues, "invalid-speech-manifest", "بيان الأصول الصوتية لا يطابق هذا الدرس.");
  }
  if (issues.length) return { ok: false, package: null, issues };
  const payload = {
    lesson,
    lessonVersion: input.lessonVersion,
    structurePath: input.structurePath,
    sources: input.sources,
    approvedActivityLinks: activityLinks,
    speechManifest: speech,
  };
  const contentFingerprint = fingerprint(JSON.stringify(payload));
  const releasePackage: CurriculumReleasePackage = {
    schemaVersion: "rander-curriculum-release/1.0",
    releaseId: "release-" + fingerprint(lesson.id + "|" + input.lessonVersion + "|" + contentFingerprint),
    contentFingerprint,
    createdAt: new Date(input.publishedAt).toISOString(),
    publishedBy: input.publishedBy.trim(),
    lessonVersion: input.lessonVersion,
    lesson: JSON.parse(JSON.stringify(lesson)) as UniversalLesson,
    structurePath: [...input.structurePath],
    sources: input.sources.map((source) => ({ ...source, pageNumbers: [...source.pageNumbers] })),
    approvedActivityLinks: activityLinks.map((link) => ({ ...link })),
    speechManifest: JSON.parse(JSON.stringify(speech)) as SpeechAssetManifest,
    runtimePolicy: {
      readOnly: true,
      allowOnDemandSpeechGeneration: false,
      playApprovedSpeechAssetsOnly: true,
      allowUnapprovedActivityLinks: false,
    },
  };
  return { ok: true, package: releasePackage, issues: [] };
}

/** Lightweight consumer gate for a downloaded/imported release artifact. */
export function validateCurriculumReleasePackage(value: unknown): value is CurriculumReleasePackage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Partial<CurriculumReleasePackage>;
  if (candidate.schemaVersion !== "rander-curriculum-release/1.0" ||
      !isNonEmpty(candidate.releaseId) || !isNonEmpty(candidate.contentFingerprint) ||
      !isDate(candidate.createdAt) || !isNonEmpty(candidate.publishedBy) ||
      !Number.isSafeInteger(candidate.lessonVersion) || Number(candidate.lessonVersion) < 1 ||
      !validateUniversalLesson(candidate.lesson) || candidate.lesson.status !== "published" ||
      getLessonApprovalBlockers(candidate.lesson).length > 0 ||
      !isNonEmpty(candidate.lesson.id) ||
      !Array.isArray(candidate.structurePath) || !candidate.structurePath.length ||
      candidate.structurePath.length > 100 || !candidate.structurePath.every(isNonEmpty) ||
      !Array.isArray(candidate.sources) || candidate.sources.length > 1_000 ||
      !Array.isArray(candidate.approvedActivityLinks) || candidate.approvedActivityLinks.length > 100_000 ||
      !isSpeechManifest(candidate.speechManifest, candidate.lesson.id) ||
      candidate.runtimePolicy?.readOnly !== true ||
      candidate.runtimePolicy.allowOnDemandSpeechGeneration !== false ||
      candidate.runtimePolicy.playApprovedSpeechAssetsOnly !== true ||
      candidate.runtimePolicy.allowUnapprovedActivityLinks !== false) return false;

  const sources = new Map<string, ReleaseSourceRecord>();
  for (const source of candidate.sources) {
    if (!source || !isNonEmpty(source.sourceId) || sources.has(source.sourceId) ||
        !isNonEmpty(source.textbookId) ||
        (["activity", "workbook"].includes(source.role) && !isNonEmpty(source.linkedBookId)) ||
        !isNonEmpty(source.edition) ||
        !isNonEmpty(source.contentFingerprint) || source.rightsStatus !== "approved" ||
        !["student", "activity", "workbook", "reference"].includes(source.role) ||
        !Array.isArray(source.pageNumbers) || source.pageNumbers.length > 100_000 ||
        !source.pageNumbers.every((page) => Number.isSafeInteger(page) && page > 0) ||
        new Set(source.pageNumbers).size !== source.pageNumbers.length ||
        (source.activityItems !== undefined && (!Array.isArray(source.activityItems) ||
          source.activityItems.length > 100_000 ||
          !source.activityItems.every((item) => item && isNonEmpty(item.itemId) && isNonEmpty(item.title) &&
            Number.isSafeInteger(item.pageStart) && Number.isSafeInteger(item.pageEnd) &&
            item.pageStart > 0 && item.pageEnd >= item.pageStart) ||
          new Set(source.activityItems.map((item) => item.itemId)).size !== source.activityItems.length))) return false;
    sources.set(source.sourceId, source);
  }
  for (const textbookId of candidate.lesson.curriculum.textbookIds) {
    if (![...sources.values()].some((source) => source.textbookId === textbookId)) return false;
  }
  for (const block of candidate.lesson.blocks) {
    for (const citation of block.citations) {
      const source = sources.get(citation.sourceId);
      if (!source || !Number.isSafeInteger(citation.pageNumber) ||
          !source.pageNumbers.includes(Number(citation.pageNumber)) ||
          citation.edition !== source.edition || citation.bookRole !== source.role ||
          !candidate.lesson.curriculum.textbookIds.includes(source.textbookId)) return false;
    }
  }
  const linkIds = new Set<string>();
  for (const link of candidate.approvedActivityLinks) {
    if (!link || typeof link !== "object" || Array.isArray(link)) return false;
    const source = sources.get(link.sourceId);
    if (!isNonEmpty(link.id) || linkIds.has(link.id) ||
        link.lessonId !== candidate.lesson.id || !isNonEmpty(link.activityBookId) ||
        !isNonEmpty(link.studentBookId) || !candidate.lesson.curriculum.textbookIds.includes(link.studentBookId) ||
        !isNonEmpty(link.studentSourceId) || !isNonEmpty(link.itemId) || !isNonEmpty(link.title) ||
        !Number.isSafeInteger(link.pageStart) || !Number.isSafeInteger(link.pageEnd) ||
        link.pageStart < 1 || link.pageEnd < link.pageStart || link.pageEnd - link.pageStart > 100_000 ||
        !isNonEmpty(link.approvedBy) || !isDate(link.approvedAt) ||
        !source || source.textbookId !== link.activityBookId ||
        source.linkedBookId !== link.studentBookId ||
        (() => { const studentSource = sources.get(link.studentSourceId); return !studentSource ||
          studentSource.textbookId !== link.studentBookId || studentSource.role !== "student" ||
          studentSource.rightsStatus !== "approved"; })() ||
        !["activity", "workbook"].includes(source.role) ||
        !source.activityItems?.some((item) => item.itemId === link.itemId &&
          item.title === link.title && item.pageStart === link.pageStart && item.pageEnd === link.pageEnd)) return false;
    for (let page = link.pageStart; page <= link.pageEnd; page++) {
      if (!source.pageNumbers.includes(page)) return false;
    }
    linkIds.add(link.id);
  }
  const payload = {
    lesson: candidate.lesson,
    lessonVersion: candidate.lessonVersion,
    structurePath: candidate.structurePath,
    sources: candidate.sources,
    approvedActivityLinks: candidate.approvedActivityLinks,
    speechManifest: candidate.speechManifest,
  };
  const expectedFingerprint = fingerprint(JSON.stringify(payload));
  const expectedReleaseId = "release-" + fingerprint(candidate.lesson.id + "|" +
    candidate.lessonVersion + "|" + expectedFingerprint);
  return candidate.contentFingerprint === expectedFingerprint && candidate.releaseId === expectedReleaseId;
}
