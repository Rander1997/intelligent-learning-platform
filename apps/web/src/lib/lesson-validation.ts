import type { LearningBlock, LearningCitation, UniversalLesson } from "./learning-content";

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isTextArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText);

const isCitation = (value: unknown): value is LearningCitation =>
  isRecord(value) && isText(value.sourceId) && isText(value.sourceTitle) &&
  (value.pageNumber === undefined || (Number.isInteger(value.pageNumber) && Number(value.pageNumber) > 0)) &&
  (value.section === undefined || typeof value.section === "string") &&
  (value.extractionMethod === undefined || ["native", "ocr", "manual", "teacher-authored"].includes(String(value.extractionMethod))) &&
  (value.bookRole === undefined || ["student", "activity", "workbook", "reference"].includes(String(value.bookRole))) &&
  (value.edition === undefined || typeof value.edition === "string") &&
  (value.ocrConfidence === undefined || (typeof value.ocrConfidence === "number" && Number.isFinite(value.ocrConfidence) && value.ocrConfidence >= 0 && value.ocrConfidence <= 1)) &&
  (value.ocrReview === undefined || (
    isRecord(value.ocrReview) &&
    isText(value.ocrReview.sessionId) &&
    Number.isSafeInteger(value.ocrReview.revision) && Number(value.ocrReview.revision) >= 1 &&
    isText(value.ocrReview.sourcePageRef) &&
    Array.isArray(value.ocrReview.regionIds) && value.ocrReview.regionIds.length > 0 &&
    value.ocrReview.regionIds.every(isText) &&
    new Set(value.ocrReview.regionIds).size === value.ocrReview.regionIds.length
  ));

const isCitationList = (value: unknown): value is LearningCitation[] =>
  Array.isArray(value) && value.every(isCitation);

const isStringRows = (value: unknown): value is string[][] =>
  Array.isArray(value) && value.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"));

const blockTypes = [
  "explanation", "vocabulary", "formula", "worked-example", "experiment",
  "timeline", "map", "diagram", "table", "exercise", "media", "source-analysis", "custom",
] as const;

/** Runtime validation boundary for AI-generated, imported, and teacher-authored lessons. */
export function validateLearningBlock(value: unknown): value is LearningBlock {
  if (!isRecord(value) || !isText(value.id) || !blockTypes.includes(value.type as typeof blockTypes[number]) ||
      !isCitationList(value.citations)) return false;

  switch (value.type) {
    case "explanation":
      return (value.title === undefined || typeof value.title === "string") && isText(value.body);
    case "vocabulary":
      return isText(value.term) &&
        (value.meaning === undefined || typeof value.meaning === "string") &&
        (value.pronunciation === undefined || typeof value.pronunciation === "string") &&
        (value.examples === undefined || isTextArray(value.examples));
    case "formula":
      return isText(value.expression) &&
        (value.conditions === undefined || isTextArray(value.conditions)) &&
        (value.variables === undefined || (Array.isArray(value.variables) && value.variables.every((item) =>
          isRecord(item) && isText(item.symbol) && isText(item.meaning) &&
          (item.unit === undefined || typeof item.unit === "string"))));
    case "worked-example":
      return isText(value.prompt) && isTextArray(value.steps) &&
        (value.answer === undefined || typeof value.answer === "string");
    case "experiment":
      return (value.objective === undefined || typeof value.objective === "string") &&
        (value.materials === undefined || isTextArray(value.materials)) &&
        isTextArray(value.procedure) &&
        (value.safety === undefined || isTextArray(value.safety)) &&
        (value.observations === undefined || isTextArray(value.observations));
    case "timeline":
      return Array.isArray(value.events) && value.events.length > 0 && value.events.every((event) =>
        isRecord(event) && isText(event.title) &&
        (event.date === undefined || typeof event.date === "string") &&
        (event.description === undefined || typeof event.description === "string"));
    case "map":
    case "diagram":
      return (value.title === undefined || typeof value.title === "string") &&
        (value.description === undefined || typeof value.description === "string") &&
        (value.labels === undefined || isTextArray(value.labels)) &&
        (value.assetRef === undefined || isText(value.assetRef));
    case "table": {
      const columns = value.columns;
      return isTextArray(columns) && columns.length > 0 &&
        isStringRows(value.rows) && value.rows.every((row) => row.length === columns.length);
    }
    case "exercise":
      return isText(value.prompt) &&
        (value.responseType === undefined || ["text", "choice", "numeric", "drawing", "oral", "custom"].includes(String(value.responseType))) &&
        (value.choices === undefined || isTextArray(value.choices)) &&
        (value.answerKey === undefined || typeof value.answerKey === "string") &&
        (value.acceptedAnswers === undefined || (isTextArray(value.acceptedAnswers) && value.acceptedAnswers.length > 0)) &&
        (value.numericTolerance === undefined || (typeof value.numericTolerance === "number" && Number.isFinite(value.numericTolerance) && value.numericTolerance >= 0 && value.numericTolerance <= 1000000)) &&
        (value.skillIds === undefined || (isTextArray(value.skillIds) && new Set(value.skillIds).size === value.skillIds.length)) &&
        (value.evidenceBlockIds === undefined || (isTextArray(value.evidenceBlockIds) && value.evidenceBlockIds.length > 0 && new Set(value.evidenceBlockIds).size === value.evidenceBlockIds.length)) &&
        (value.learningMode === undefined || ["retrieval", "practice", "transfer"].includes(String(value.learningMode))) &&
        ((value.evidenceBlockIds === undefined) === (value.learningMode === undefined)) &&
        (value.responseType !== "choice" || (Array.isArray(value.choices) && value.choices.length >= 2));
    case "media":
      return ["image", "audio", "video", "document"].includes(String(value.mediaType)) &&
        isText(value.assetRef) && (value.caption === undefined || typeof value.caption === "string");
    case "source-analysis":
      return isText(value.sourceText) && isTextArray(value.questions) &&
        (value.context === undefined || typeof value.context === "string");
    case "custom":
      return isText(value.renderer) && isRecord(value.payload);
    default:
      return false;
  }
}

const capabilities = new Set([
  "explanation", "worked-examples", "practice", "language-skills", "vocabulary", "grammar",
  "formulas", "calculations", "experiments", "lab-safety", "diagrams", "models", "classification",
  "timelines", "maps", "source-analysis", "data-interpretation", "writing", "reading", "listening",
  "speaking", "research", "custom",
]);

export function validateUniversalLesson(value: unknown): value is UniversalLesson {
  if (!isRecord(value) || value.schemaVersion !== "universal-lesson/1.0" ||
      !isText(value.id) || !["draft", "needs-review", "approved", "published"].includes(String(value.status)) ||
      !isText(value.title) || !isTextArray(value.learningObjectives) ||
      !Array.isArray(value.capabilities) || !value.capabilities.every((item) => capabilities.has(String(item))) ||
      !Array.isArray(value.blocks) || !value.blocks.every(validateLearningBlock) ||
      !isRecord(value.curriculum) || !isText(value.curriculum.subjectId) ||
      !isText(value.curriculum.subjectTitle) || !isText(value.curriculum.language) ||
      !Array.isArray(value.curriculum.textbookIds) || !value.curriculum.textbookIds.every(isText) ||
      !isRecord(value.review) || typeof value.review.required !== "boolean") return false;

  const blocksById = new Map((value.blocks as LearningBlock[]).map(block => [block.id, block]));
  for (const block of value.blocks as LearningBlock[]) {
    if (block.type === "exercise" && block.evidenceBlockIds !== undefined &&
        (block.evidenceBlockIds.includes(block.id) || block.evidenceBlockIds.some(id => {
          const evidence = blocksById.get(id);
          return !evidence || evidence.type === "exercise";
        }))) return false;
  }

  const curriculum = value.curriculum;
  const review = value.review;
  const optionalCurriculumText = ["countryCode", "curriculumId", "gradeId"];
  if (!optionalCurriculumText.every((key) =>
    curriculum[key] === undefined || typeof curriculum[key] === "string")) return false;
  if (review.reviewedBy !== undefined && typeof review.reviewedBy !== "string") return false;
  if (review.reviewedAt !== undefined && typeof review.reviewedAt !== "string") return false;
  if (review.notes !== undefined && !isTextArray(review.notes)) return false;
  if (["approved", "published"].includes(String(value.status)) && review.required &&
      (!isText(review.reviewedBy) || !isText(review.reviewedAt))) return false;
  return true;
}

export type LessonQualityIssue = {
  code: "no-objectives" | "no-content" | "uncited-content" | "unanswered-exercise" | "missing-review" | "low-source-confidence" | "unknown-source-confidence";
  message: string;
  blockId?: string;
};

/** Non-blocking editorial checks; validation and quality review remain separate. */
export function inspectLessonQuality(lesson: UniversalLesson): LessonQualityIssue[] {
  const issues: LessonQualityIssue[] = [];
  if (!lesson.learningObjectives.length) {
    issues.push({ code: "no-objectives", message: "أضف هدفاً تعليمياً واحداً على الأقل." });
  }
  if (!lesson.blocks.length) {
    issues.push({ code: "no-content", message: "الدرس لا يحتوي على أي محتوى تعليمي." });
  }
  for (const block of lesson.blocks) {
    if (!block.citations.length) {
      issues.push({ code: "uncited-content", blockId: block.id, message: "هذا الجزء لا يرتبط بمصدر موثق." });
    }
    for (const citation of block.citations) {
      if (citation.extractionMethod === "ocr" && citation.ocrConfidence === undefined) {
        issues.push({ code: "unknown-source-confidence", blockId: block.id, message: "مصدر OCR يفتقر إلى درجة ثقة؛ أعد فحص الصفحة الأصلية وسجل نتيجة استخراج موثوقة." });
      } else if (citation.extractionMethod === "ocr" && citation.ocrConfidence !== undefined && citation.ocrConfidence < 0.85) {
        issues.push({ code: "low-source-confidence", blockId: block.id, message: "ثقة OCR أقل من 85%؛ لا يمكن اعتماد هذا المحتوى قبل تصحيح النص والتحقق منه مقابل الصفحة الأصلية." });
      }
    }
    if (block.type === "exercise" && block.responseType === "choice") {
      const choices = block.choices ?? [];
      const normalizedChoices = choices.map((choice) => choice.trim().normalize("NFKC").toLocaleLowerCase());
      if (choices.length < 2 || normalizedChoices.some((choice) => !choice) ||
          new Set(normalizedChoices).size !== normalizedChoices.length) {
        issues.push({ code: "unanswered-exercise", blockId: block.id, message: "سؤال الاختيار يحتاج بدائل واضحة وغير مكررة." });
      } else if (!isText(block.answerKey) || !choices.some((choice) => choice.trim() === block.answerKey!.trim())) {
        issues.push({ code: "unanswered-exercise", blockId: block.id, message: "يجب تحديد إجابة صحيحة تطابق أحد بدائل سؤال الاختيار قبل اعتماد الدرس." });
      }
    }
  }
  if (lesson.review.required && !lesson.review.reviewedBy) {
    issues.push({ code: "missing-review", message: "يحتاج الدرس إلى مراجعة مدرس قبل النشر." });
  }
  return issues;
}


/** Issues that must be resolved before a teacher can approve a lesson. */
export function getLessonApprovalBlockers(lesson: UniversalLesson): LessonQualityIssue[] {
  return inspectLessonQuality(lesson).filter((issue) =>
    issue.code === "no-objectives" ||
    issue.code === "no-content" ||
    issue.code === "uncited-content" ||
    issue.code === "low-source-confidence" ||
    issue.code === "unknown-source-confidence" ||
    issue.code === "unanswered-exercise",
  );
}
