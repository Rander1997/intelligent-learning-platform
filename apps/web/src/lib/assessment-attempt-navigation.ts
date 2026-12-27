/**
 * Pure learner-attempt navigation and final-review model.
 *
 * This module contains no persistence or authorization logic. Persist answers and
 * review flags through the attempt runtime/outbox; derive this view from the
 * immutable ordered snapshot plus the learner's current local view state.
 */
export type AssessmentNavigationMethod = "free" | "sequential";
export type AssessmentNavigationQuestion = { questionId: string; order: number };
export type AssessmentNavigationAnswer = null | boolean | number | string | AssessmentNavigationAnswer[] |
  { [key: string]: AssessmentNavigationAnswer };

export type AssessmentNavigationEntry = {
  questionId: string;
  order: number;
  current: boolean;
  answered: boolean;
  flagged: boolean;
  visited: boolean;
  canNavigate: boolean;
};

export type AssessmentNavigationSummary = {
  currentQuestionId: string;
  currentIndex: number;
  total: number;
  answered: number;
  unanswered: number;
  flagged: number;
  visited: number;
  unvisited: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  isLastQuestion: boolean;
  entries: AssessmentNavigationEntry[];
  unansweredQuestionIds: string[];
  flaggedQuestionIds: string[];
};

function hasMeaningfulValue(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.some((item) => hasMeaningfulValue(item, depth + 1));
  if (typeof value === "object") {
    const keys = Reflect.ownKeys(value);
    if (keys.some((key) => typeof key !== "string")) return false;
    return keys.some((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return Boolean(descriptor?.enumerable && "value" in descriptor &&
        hasMeaningfulValue(descriptor.value, depth + 1));
    });
  }
  return false;
}
function isSafeAnswerDraft(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    if (value.length > 1000 || Reflect.ownKeys(value).length !== value.length + 1) return false;
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor?.enumerable || !("value" in descriptor) ||
          !isSafeAnswerDraft(descriptor.value, depth + 1)) return false;
    }
    return true;
  }
  if (!value || typeof value !== "object" ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length > 1000 || keys.some((key) => typeof key !== "string")) return false;
  for (const key of keys as string[]) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor) ||
        !isSafeAnswerDraft(descriptor.value, depth + 1)) return false;
  }
  return true;
}
function isAnswered(value: AssessmentNavigationAnswer | undefined): boolean {
  return hasMeaningfulValue(value);
}

function validateQuestions(questions: AssessmentNavigationQuestion[]): void {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 1000) {
    throw new Error("قائمة أسئلة المحاولة غير صالحة.");
  }
  const seen = new Set<string>();
  if (Reflect.ownKeys(questions).length !== questions.length + 1) {
    throw new Error("قائمة الأسئلة تحتوي خصائص غير متوقعة.");
  }
  for (let index = 0; index < questions.length; index += 1) {
    const slot = Object.getOwnPropertyDescriptor(questions, String(index));
    if (!slot?.enumerable || !("value" in slot)) {
      throw new Error("قائمة الأسئلة تحتوي عناصر مفقودة أو غير صالحة.");
    }
    const question = slot.value as AssessmentNavigationQuestion;
    if (!question || typeof question !== "object" ||
        (Object.getPrototypeOf(question) !== Object.prototype && Object.getPrototypeOf(question) !== null)) {
      throw new Error("ترتيب الأسئلة أو معرّفاتها غير صالحة.");
    }
    const id = Object.getOwnPropertyDescriptor(question, "questionId");
    const order = Object.getOwnPropertyDescriptor(question, "order");
    if (!id || !("value" in id) || !order || !("value" in order) ||
        typeof id.value !== "string" || !id.value.trim() ||
        !Number.isSafeInteger(order.value) || order.value !== index + 1 || seen.has(id.value)) {
      throw new Error("ترتيب الأسئلة أو معرّفاتها غير صالحة.");
    }
    seen.add(id.value);
  }
}

/** Derives the question map and the pre-submission review summary without mutating inputs. */
export function deriveAssessmentNavigation(input: {
  questions: AssessmentNavigationQuestion[];
  answers: Record<string, AssessmentNavigationAnswer>;
  flaggedQuestionIds?: Iterable<string>;
  visitedQuestionIds?: Iterable<string>;
  currentQuestionId: string;
  method?: AssessmentNavigationMethod;
}): AssessmentNavigationSummary {
  if (!input || !input.answers || typeof input.answers !== "object" || Array.isArray(input.answers) ||
      (Object.getPrototypeOf(input.answers) !== Object.prototype && Object.getPrototypeOf(input.answers) !== null) ||
      typeof input.currentQuestionId !== "string" ||
      (input.method !== undefined && input.method !== "free" && input.method !== "sequential")) {
    throw new Error("بيانات التنقل بين أسئلة المحاولة غير صالحة.");
  }
  validateQuestions(input.questions);
  const currentIndex = input.questions.findIndex((question) => question.questionId === input.currentQuestionId);
  if (currentIndex < 0) throw new Error("السؤال الحالي غير موجود في نسخة الاختبار المثبتة.");
  const validQuestionIds = new Set(input.questions.map((question) => question.questionId));

  const answerKeys = Reflect.ownKeys(input.answers);
  if (answerKeys.some((key) => typeof key !== "string")) throw new Error("مفاتيح الإجابات غير صالحة.");
  for (const key of answerKeys as string[]) {
    const descriptor = Object.getOwnPropertyDescriptor(input.answers, key);
    if (!validQuestionIds.has(key) || !descriptor?.enumerable || !("value" in descriptor) ||
        !isSafeAnswerDraft(descriptor.value)) {
      throw new Error("خريطة الإجابات تحتوي سؤالاً مجهولاً أو قيمة غير صالحة.");
    }
  }
  const flagged = new Set(input.flaggedQuestionIds ?? []);
  const visited = new Set(input.visitedQuestionIds ?? []);
  const method = input.method ?? "free";
  const entries = input.questions.map((question, index) => {
    const answerDescriptor = Object.getOwnPropertyDescriptor(input.answers, question.questionId);
    const answered = Boolean(answerDescriptor && "value" in answerDescriptor &&
      isAnswered(answerDescriptor.value as AssessmentNavigationAnswer));
    const isFlagged = flagged.has(question.questionId);
    const isVisited = visited.has(question.questionId) || index === currentIndex;
    const canNavigate = method === "free" || index === currentIndex || index === currentIndex + 1;
    return {
      questionId: question.questionId,
      order: question.order,
      current: index === currentIndex,
      answered,
      flagged: isFlagged,
      visited: isVisited,
      canNavigate,
    };
  });
  const unansweredQuestionIds = entries.filter((entry) => !entry.answered).map((entry) => entry.questionId);
  const flaggedQuestionIds = entries.filter((entry) => entry.flagged).map((entry) => entry.questionId);
  const answered = entries.length - unansweredQuestionIds.length;
  const visitedCount = entries.filter((entry) => entry.visited).length;
  return {
    currentQuestionId: input.currentQuestionId,
    currentIndex,
    total: entries.length,
    answered,
    unanswered: entries.length - answered,
    flagged: flaggedQuestionIds.length,
    visited: visitedCount,
    unvisited: entries.length - visitedCount,
    canGoPrevious: method === "free" && currentIndex > 0,
    canGoNext: currentIndex < entries.length - 1,
    isLastQuestion: currentIndex === entries.length - 1,
    entries,
    unansweredQuestionIds,
    flaggedQuestionIds,
  };
}

/** A sequential attempt cannot jump forward or backward; free navigation can jump anywhere. */
export function canNavigateAssessmentQuestion(input: {
  method: AssessmentNavigationMethod;
  currentIndex: number;
  targetIndex: number;
  total: number;
}): boolean {
  if (!input || !Number.isSafeInteger(input.total) || input.total < 1 ||
      !Number.isSafeInteger(input.currentIndex) || !Number.isSafeInteger(input.targetIndex) ||
      input.currentIndex < 0 || input.currentIndex >= input.total ||
      input.targetIndex < 0 || input.targetIndex >= input.total ||
      (input.method !== "free" && input.method !== "sequential")) return false;
  return input.method === "free" || input.targetIndex === input.currentIndex + 1 ||
    input.targetIndex === input.currentIndex;
}

/** Returns the IDs that must be surfaced in a final review gate before submission. */
export function buildAssessmentFinalReview(summary: AssessmentNavigationSummary): {
  readyToSubmit: boolean;
  hasReviewFlags: boolean;
  unansweredQuestionIds: string[];
  flaggedQuestionIds: string[];
  message: string;
} {
  if (!summary || !Array.isArray(summary.entries)) throw new Error("ملخص مراجعة المحاولة غير صالح.");
  const unansweredQuestionIds = [...summary.unansweredQuestionIds];
  const flaggedQuestionIds = [...summary.flaggedQuestionIds];
  return {
    // A review flag is a reminder, not a hard submission lock.
    readyToSubmit: unansweredQuestionIds.length === 0,
    hasReviewFlags: flaggedQuestionIds.length > 0,
    unansweredQuestionIds,
    flaggedQuestionIds,
    message: unansweredQuestionIds.length
      ? `لديك ${unansweredQuestionIds.length} سؤالاً بلا إجابة.`
      : flaggedQuestionIds.length
        ? `حددت ${flaggedQuestionIds.length} سؤالاً للمراجعة قبل التسليم.`
        : "راجعت جميع الأسئلة؛ يمكنك تسليم المحاولة.",
  };
}


export type AssessmentNavigationCheckpoint = {
  schemaVersion: "rander-assessment-navigation/1.0";
  attemptId: string;
  snapshotDigest: string;
  runtimeRevision: number;
  currentQuestionId: string;
  visitedQuestionIds: string[];
  flaggedQuestionIds: string[];
  updatedAt: string;
};

export type AssessmentNavigationSession = {
  currentQuestionId: string;
  visitedQuestionIds: string[];
  flaggedQuestionIds: string[];
};

function validateIdList(ids: unknown): ids is string[] {
  if (!Array.isArray(ids) || ids.length > 1000 || Reflect.ownKeys(ids).length !== ids.length + 1) return false;
  for (let index = 0; index < ids.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(ids, String(index));
    if (!descriptor?.enumerable || !("value" in descriptor) ||
        typeof descriptor.value !== "string" || descriptor.value.length > 200) return false;
  }
  return true;
}
function uniqueKnownIds(ids: Iterable<string>, known: Set<string>): string[] {
  const result = new Set<string>();
  for (const id of ids) {
    if (typeof id === "string" && known.has(id)) result.add(id);
  }
  return [...result];
}

/** Creates a portable local checkpoint. It is not proof of server persistence. */
export function createAssessmentNavigationCheckpoint(input: {
  attemptId: string;
  snapshotDigest: string;
  runtimeRevision: number;
  questions: AssessmentNavigationQuestion[];
  session: AssessmentNavigationSession;
  updatedAt: string;
}): AssessmentNavigationCheckpoint {
  if (!input || typeof input.attemptId !== "string" || !input.attemptId.trim() ||
      typeof input.snapshotDigest !== "string" || !/^[a-f0-9]{64}$/.test(input.snapshotDigest) ||
      !Number.isSafeInteger(input.runtimeRevision) || input.runtimeRevision < 0 ||
      typeof input.updatedAt !== "string" ||
      !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/.test(input.updatedAt) ||
      new Date(input.updatedAt).toISOString() !== input.updatedAt) {
    throw new Error("بيانات استعادة التنقل غير صالحة.");
  }
  validateQuestions(input.questions);
  const known = new Set(input.questions.map((question) => question.questionId));
  if (!input.session || !known.has(input.session.currentQuestionId) ||
      !validateIdList(input.session.visitedQuestionIds) || !validateIdList(input.session.flaggedQuestionIds)) {
    throw new Error("بيانات جلسة التنقل لا تطابق المحاولة.");
  }
  const visitedQuestionIds = uniqueKnownIds(input.session.visitedQuestionIds, known);
  const flaggedQuestionIds = uniqueKnownIds(input.session.flaggedQuestionIds, known);
  if (!visitedQuestionIds.includes(input.session.currentQuestionId)) {
    visitedQuestionIds.push(input.session.currentQuestionId);
  }
  return {
    schemaVersion: "rander-assessment-navigation/1.0",
    attemptId: input.attemptId,
    snapshotDigest: input.snapshotDigest,
    runtimeRevision: input.runtimeRevision,
    currentQuestionId: input.session.currentQuestionId,
    visitedQuestionIds,
    flaggedQuestionIds,
    updatedAt: input.updatedAt,
  };
}

/** Rejects checkpoints from another attempt/snapshot or from a future runtime revision. */
export function restoreAssessmentNavigationCheckpoint(input: {
  checkpoint: unknown;
  attemptId: string;
  snapshotDigest: string;
  runtimeRevision: number;
  questions: AssessmentNavigationQuestion[];
}): AssessmentNavigationSession | null {
  if (!input || !input.checkpoint || typeof input.checkpoint !== "object" ||
      Array.isArray(input.checkpoint) ||
      (Object.getPrototypeOf(input.checkpoint) !== Object.prototype && Object.getPrototypeOf(input.checkpoint) !== null) ||
      !Number.isSafeInteger(input.runtimeRevision) || input.runtimeRevision < 0) return null;
  const checkpoint = input.checkpoint as Partial<AssessmentNavigationCheckpoint>;
  for (const key of ["schemaVersion", "attemptId", "snapshotDigest", "runtimeRevision",
    "currentQuestionId", "visitedQuestionIds", "flaggedQuestionIds", "updatedAt"]) {
    const descriptor = Object.getOwnPropertyDescriptor(checkpoint, key);
    if (!descriptor || !("value" in descriptor)) return null;
  }
  if (checkpoint.schemaVersion !== "rander-assessment-navigation/1.0" ||
      checkpoint.attemptId !== input.attemptId ||
      checkpoint.snapshotDigest !== input.snapshotDigest ||
      !Number.isSafeInteger(checkpoint.runtimeRevision) || (checkpoint.runtimeRevision as number) < 0 ||
      (checkpoint.runtimeRevision as number) > input.runtimeRevision ||
      typeof checkpoint.updatedAt !== "string" ||
      !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/.test(checkpoint.updatedAt)) return null;
  try {
    if (new Date(checkpoint.updatedAt).toISOString() !== checkpoint.updatedAt) return null;
    validateQuestions(input.questions);
  } catch { return null; }
  const known = new Set(input.questions.map((question) => question.questionId));
  if (typeof checkpoint.currentQuestionId !== "string" || !known.has(checkpoint.currentQuestionId) ||
      !validateIdList(checkpoint.visitedQuestionIds) || !validateIdList(checkpoint.flaggedQuestionIds)) return null;
  return {
    currentQuestionId: checkpoint.currentQuestionId,
    visitedQuestionIds: uniqueKnownIds(checkpoint.visitedQuestionIds, known),
    flaggedQuestionIds: uniqueKnownIds(checkpoint.flaggedQuestionIds, known),
  };
}

/** Applies learner navigation actions without mutating the previous session. */
export function transitionAssessmentNavigation(input: {
  questions: AssessmentNavigationQuestion[];
  session: AssessmentNavigationSession;
  action:
    | { type: "visit"; questionId: string }
    | { type: "toggle-flag"; questionId: string };
  method?: AssessmentNavigationMethod;
}): AssessmentNavigationSession {
  validateQuestions(input.questions);
  const known = new Set(input.questions.map((question) => question.questionId));
  if (!input.session || !known.has(input.session.currentQuestionId) ||
      !validateIdList(input.session.visitedQuestionIds) || !validateIdList(input.session.flaggedQuestionIds) ||
      !input.action || typeof input.action.questionId !== "string" || !known.has(input.action.questionId) ||
      (input.method !== undefined && input.method !== "free" && input.method !== "sequential")) {
    throw new Error("تعذر تنفيذ إجراء التنقل لعدم تطابق السؤال مع المحاولة.");
  }
  const currentIndex = input.questions.findIndex((question) => question.questionId === input.session.currentQuestionId);
  const targetIndex = input.questions.findIndex((question) => question.questionId === input.action.questionId);
  const method = input.method ?? "free";
  if (input.action.type === "visit") {
    if (!canNavigateAssessmentQuestion({ method, currentIndex, targetIndex, total: input.questions.length })) {
      throw new Error("لا يسمح إعداد الاختبار بالانتقال إلى هذا السؤال الآن.");
    }
    return {
      currentQuestionId: input.action.questionId,
      visitedQuestionIds: uniqueKnownIds([...input.session.visitedQuestionIds, input.action.questionId], known),
      flaggedQuestionIds: uniqueKnownIds(input.session.flaggedQuestionIds, known),
    };
  }
  if (input.action.type === "toggle-flag") {
    const flags = new Set(uniqueKnownIds(input.session.flaggedQuestionIds, known));
    if (flags.has(input.action.questionId)) flags.delete(input.action.questionId);
    else flags.add(input.action.questionId);
    return {
      currentQuestionId: input.session.currentQuestionId,
      visitedQuestionIds: uniqueKnownIds(input.session.visitedQuestionIds, known),
      flaggedQuestionIds: [...flags],
    };
  }
  throw new Error("نوع إجراء التنقل غير معروف.");
}
