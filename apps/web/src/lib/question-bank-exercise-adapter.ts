import type { LearningBlock, LearningCitation, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import {
  validateQuestionBankItem,
  type QuestionBankItem,
} from "./question-bank";
import type { ApprovedAssessmentActivityBlueprint } from "./assessment-ledger-bridge";

export type ApprovedQuestionExerciseIssueCode =
  | "invalid-lesson"
  | "lesson-review-open"
  | "invalid-blueprint"
  | "approval-metadata-mismatch"
  | "edition-mismatch"
  | "invalid-question"
  | "question-not-in-blueprint"
  | "question-version-mismatch"
  | "question-scope-mismatch"
  | "activity-block-mismatch"
  | "activity-evidence-invalid"
  | "question-source-mismatch"
  | "unsupported-numeric-scoring";

export type ApprovedQuestionExerciseIssue = {
  questionId?: string;
  code: ApprovedQuestionExerciseIssueCode;
  detail: string;
};

export type ApprovedQuestionExerciseProjection = {
  schemaVersion: "rander-approved-question-exercises/1.0";
  lessonId: string;
  exercises: Array<Extract<LearningBlock, { type: "exercise" }>>;
  issues: ApprovedQuestionExerciseIssue[];
  ready: boolean;
  localPracticeOnly: true;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

function citationKey(citation: LearningCitation): string {
  return citation.sourceId + ":" + (Number.isInteger(citation.pageNumber)
    ? "page:" + citation.pageNumber
    : "section:" + (citation.section ?? ""));
}

function sourceReferencesFor(
  lesson: UniversalLesson,
  activity: Extract<LearningBlock, { type: "exercise" }>,
): string[] {
  return [
    ...activity.citations.map(citationKey),
    ...(activity.evidenceBlockIds ?? []).flatMap(id => {
      const evidence = lesson.blocks.find(block => block.id === id);
      return evidence ? evidence.citations.map(citationKey) : [];
    }),
    activity.id,
    ...(activity.evidenceBlockIds ?? []),
  ];
}

function validateBlueprint(value: unknown, lesson: UniversalLesson): value is ApprovedAssessmentActivityBlueprint {
  if (!isRecord(value) || value.schemaVersion !== "assessment-activity-blueprint/1.0" ||
      value.status !== "approved" || value.lessonId !== lesson.id ||
      !isText(value.blueprintId) || !isText(value.approvedBy) ||
      value.approvedBy !== lesson.review.reviewedBy ||
      value.approvedAt !== lesson.review.reviewedAt ||
      !Number.isFinite(Date.parse(String(value.approvedAt))) ||
      !Array.isArray(value.items) || value.items.length === 0 || value.items.length > 500) return false;
  const ids = new Set<string>();
  return value.items.every(item => {
    if (!isRecord(item) || !isText(item.itemId) || ids.has(item.itemId) ||
        !isText(item.sourceBlockId) ||
        !["retrieval", "practice", "transfer"].includes(String(item.learningMode)) ||
        !isText(item.skillId) ||
        !Number.isInteger(item.questionVersion) || Number(item.questionVersion) < 1) {
      return false;
    }
    ids.add(item.itemId);
    return true;
  });
}

function projectInteraction(
  question: QuestionBankItem,
): Pick<Extract<LearningBlock, { type: "exercise" }>,
  "responseType" | "choices" | "answerKey" | "acceptedAnswers" | "numericTolerance"> {
  const scoring = question.scoring;
  if (question.interaction === "choice" && scoring.mode === "exact-choice") {
    const choices = question.choices ?? [];
    const answer = choices.find(choice => choice.id === scoring.correctChoiceId);
    if (!answer) throw new Error("مفتاح التصحيح لا يشير إلى بديل موجود في السؤال.");
    return {
      responseType: "choice",
      choices: choices.map(choice => choice.text),
      answerKey: answer.text,
    };
  }
  if (question.interaction === "numeric" && question.scoring.mode === "numeric" &&
      question.scoring.acceptedValues.length === 1 && !question.scoring.unit) {
    return {
      responseType: "numeric",
      answerKey: String(question.scoring.acceptedValues[0]),
      numericTolerance: question.scoring.tolerance ?? 0,
    };
  }
  if (question.interaction === "short-text" && question.scoring.mode === "accepted-text") {
    return {
      responseType: "text",
      acceptedAnswers: [...question.scoring.acceptedAnswers],
      answerKey: question.scoring.acceptedAnswers[0],
    };
  }
  // Multi-value numeric questions, unit-aware answers and manually-scored
  // interactions are never coerced into the deterministic local grader.
  return { responseType: "custom" };
}

/**
 * Projects already-approved bank questions into local practice components.
 * This validates an approved activity blueprint but does not authenticate its
 * caller, unlock an exam, hide client-visible answer keys or persist results.
 */
export function projectApprovedQuestionBankItemsToLearningExercises(
  rawLesson: unknown,
  rawQuestions: unknown,
  rawBlueprint: unknown,
): ApprovedQuestionExerciseProjection {
  const lesson = rawLesson as UniversalLesson;
  const issues: ApprovedQuestionExerciseIssue[] = [];
  const exercises: Array<Extract<LearningBlock, { type: "exercise" }>> = [];
  const fail = (code: ApprovedQuestionExerciseIssueCode, detail: string): ApprovedQuestionExerciseProjection => ({
    schemaVersion: "rander-approved-question-exercises/1.0",
    lessonId: isRecord(lesson) && isText(lesson.id) ? lesson.id : "",
    exercises: [],
    issues: [{ code, detail }],
    ready: false,
    localPracticeOnly: true,
  });
  if (!validateUniversalLesson(lesson)) {
    return fail("invalid-lesson", "لا يمكن تحويل أسئلة إلى تمارين لأن بنية الدرس غير صالحة.");
  }
  if ((lesson.status !== "approved" && lesson.status !== "published") || lesson.review?.required !== false ||
      !isText(lesson.review?.reviewedBy) || !Number.isFinite(Date.parse(lesson.review?.reviewedAt ?? ""))) {
    return fail("lesson-review-open", "لا يمكن عرض بنك الأسئلة قبل اعتماد الدرس وإغلاق بوابة المراجعة.");
  }
  if (!validateBlueprint(rawBlueprint, lesson)) {
    return fail("invalid-blueprint", "مخطط النشاط غير معتمد أو لا يطابق الدرس أو يحتوي روابط مكررة وغير صالحة.");
  }
  if (!Array.isArray(rawQuestions) || !rawQuestions.length || rawQuestions.length > 500) {
    return fail("invalid-question", "دفعة الأسئلة المعتمدة غير صالحة أو فارغة أو أكبر من الحد المسموح.");
  }

  const blueprintById = new Map(rawBlueprint.items.map(item => [item.itemId, item]));
  const seen = new Set<string>();
  for (const raw of rawQuestions) {
    const questionId = isRecord(raw) && isText(raw.id) ? raw.id : undefined;
    const add = (code: ApprovedQuestionExerciseIssueCode, detail: string) =>
      issues.push({ ...(questionId ? { questionId } : {}), code, detail });
    if (!validateQuestionBankItem(raw) || raw.lifecycle !== "approved") {
      add("invalid-question", "لا يمكن عرض سؤال غير صالح أو لم يحصل على اعتماد صريح في بنك الأسئلة.");
      continue;
    }
    const question = raw as QuestionBankItem;
    if (seen.has(question.id)) {
      add("invalid-question", "توجد نسخة مكررة من السؤال داخل دفعة التمارين.");
      continue;
    }
    seen.add(question.id);
    const blueprintItem = blueprintById.get(question.id);
    if (!blueprintItem) {
      add("question-not-in-blueprint", "السؤال غير موجود ضمن مخطط النشاط المعتمد لهذا الدرس.");
      continue;
    }
    if (blueprintItem.questionVersion !== question.version) {
      add("question-version-mismatch", "نسخة السؤال لا تطابق النسخة المثبتة في مخطط النشاط.");
      continue;
    }
    if (question.lessonId !== lesson.id ||
        question.subjectId !== lesson.curriculum.subjectId ||
        question.curriculumId !== lesson.curriculum.curriculumId ||
        question.gradeId !== lesson.curriculum.gradeId) {
      add("question-scope-mismatch", "السؤال لا ينتمي إلى المادة والمنهج والصف والدرس الجاري.");
      continue;
    }
    const activity = lesson.blocks.find(block => block.id === blueprintItem.sourceBlockId);
    if (!activity || activity.type !== "exercise" ||
        !activity.citations.some(citation => citation.bookRole === "activity" || citation.bookRole === "workbook") ||
        activity.learningMode !== blueprintItem.learningMode ||
        !activity.skillIds?.includes(blueprintItem.skillId ?? "") ||
        !question.skillIds.includes(blueprintItem.skillId ?? "")) {
      add("activity-block-mismatch", "رابط السؤال لا يشير إلى تمرين نشاط معتمد أو أن المهارة/نمط التعلم غير مطابق على السؤال والتمرين.");
      continue;
    }
    const evidenceIds = activity.evidenceBlockIds ?? [];
    if (!evidenceIds.length || new Set(evidenceIds).size !== evidenceIds.length ||
        evidenceIds.some(id => {
          const evidence = lesson.blocks.find(block => block.id === id);
          return !evidence || evidence.type === "exercise" || !evidence.citations.some(c => c.bookRole === "student");
        })) {
      add("activity-evidence-invalid", "التمرين لا يملك كتل شرح موثقة وفريدة من كتاب الطالب.");
      continue;
    }
    const evidenceBlocks = evidenceIds.map(id => lesson.blocks.find(block => block.id === id)!);
    const activityEditions = new Set(activity.citations.map(citation => citation.edition).filter(isText));
    const teachingEditions = new Set(evidenceBlocks.flatMap(block =>
      block.citations.map(citation => citation.edition).filter(isText)));
    if (activity.citations.some(citation => !isText(citation.edition)) ||
        evidenceBlocks.some(block => block.citations.some(citation => !isText(citation.edition))) ||
        activityEditions.size !== 1 || teachingEditions.size !== 1 ||
        [...activityEditions][0] !== question.textbookEditionId ||
        [...teachingEditions][0] !== question.textbookEditionId) {
      add("edition-mismatch", "طبعة السؤال لا تطابق طبعة تمرين النشاط وكتل الشرح من كتاب الطالب.");
      continue;
    }
    const allowedRefs = new Set(sourceReferencesFor(lesson, activity));
    const teachingCitationRefs = new Set(evidenceBlocks.flatMap(block => block.citations.map(citationKey)));
    if (!question.sourceRefs.length ||
        !question.sourceRefs.every(reference => allowedRefs.has(reference)) ||
        !question.sourceRefs.some(reference => teachingCitationRefs.has(reference))) {
      add("question-source-mismatch", "مراجع السؤال لا تطابق مصادر التمرين وكتل الشرح المرتبطة به.");
      continue;
    }
    if (question.interaction === "numeric" && question.scoring.mode === "numeric" &&
        (question.scoring.acceptedValues.length !== 1 || Boolean(question.scoring.unit))) {
      add("unsupported-numeric-scoring", "يتطلب هذا السؤال أداة عددية متخصصة بسبب تعدد الإجابات المقبولة أو ارتباط الإجابة بوحدة قياس.");
      continue;
    }
    let interaction: ReturnType<typeof projectInteraction>;
    try {
      interaction = projectInteraction(question);
    } catch (error) {
      add("invalid-question", error instanceof Error ? error.message : "تعذر تحويل السؤال المعتمد.");
      continue;
    }
    exercises.push({
      id: question.id,
      type: "exercise",
      prompt: question.stem,
      ...interaction,
      skillIds: [blueprintItem.skillId!],
      learningMode: blueprintItem.learningMode,
      evidenceBlockIds: [...evidenceIds],
      citations: [...activity.citations],
    });
  }
  if (issues.length) {
    return {
      schemaVersion: "rander-approved-question-exercises/1.0",
      lessonId: lesson.id,
      exercises,
      issues,
      ready: false,
      localPracticeOnly: true,
    };
  }
  return {
    schemaVersion: "rander-approved-question-exercises/1.0",
    lessonId: lesson.id,
    exercises,
    issues: [],
    ready: exercises.length > 0,
    localPracticeOnly: true,
  };
}
