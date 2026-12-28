export type ResultVisibilityMode = "never" | "immediate" | "after-final-attempt" | "scheduled";
export type ResultVisibilityRule = { mode: ResultVisibilityMode; availableAt?: string; hideAt?: string };
export type AssessmentResultReleasePolicy = {
  schemaVersion: "rander-result-release/1.0";
  score: ResultVisibilityRule; questions: ResultVisibilityRule; studentResponses: ResultVisibilityRule;
  correctness: ResultVisibilityRule; correctAnswers: ResultVisibilityRule; feedback: ResultVisibilityRule;
};
export type AssessmentResultItem = {
  questionId: string; questionText: string; studentResponse?: string; isCorrect?: boolean;
  correctness?: "correct" | "partially-correct" | "incorrect" | "needs-review";
  correctAnswer?: string; feedback?: string; pointsAwarded?: number; pointsPossible?: number;
};
export type AssessmentResultPayload = {
  attemptId: string; attemptNumber: number; totalScore?: number; totalPointsPossible?: number;
  generalFeedback?: string; items: AssessmentResultItem[];
};
export type AssessmentResultReleaseContext = {
  attemptNumber: number; isFinalAttempt: boolean; isGradeFinal?: boolean; submittedAt: string; now: string;
};
export type StudentVisibleAssessmentResult = {
  attemptId: string; submittedAt: string; score?: { awarded: number; possible: number };
  items: Array<{ questionId: string; questionText?: string; studentResponse?: string;
    correctness?: "correct" | "partially-correct" | "incorrect" | "pending-review"; correctAnswer?: string; feedback?: string;
    points?: { awarded: number; possible: number } }>;
  generalFeedback?: string;
  visibility: { score: boolean; questions: boolean; studentResponses: boolean;
    correctness: boolean; correctAnswers: boolean; feedback: boolean };
};
export type ResultReleaseIssue = { code: "invalid-policy" | "invalid-rule" | "missing-schedule-start" |
  "invalid-timestamp" | "invalid-attempt-context" | "invalid-result-payload"; field?: string; message: string };

const modes: ResultVisibilityMode[] = ["never", "immediate", "after-final-attempt", "scheduled"];
const names = ["score", "questions", "studentResponses", "correctness", "correctAnswers", "feedback"] as const;
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isUtc = (v: unknown): v is string => typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === (v.includes(".") ? v : v.replace("Z", ".000Z"));

export function inspectAssessmentResultReleasePolicy(value: unknown): ResultReleaseIssue[] {
  if (!isRecord(value) || value.schemaVersion !== "rander-result-release/1.0")
    return [{ code: "invalid-policy", message: "إصدار سياسة إظهار النتائج غير صالح." }];
  const issues: ResultReleaseIssue[] = [];
  for (const name of names) {
    const rule = value[name];
    if (!isRecord(rule) || !modes.includes(rule.mode as ResultVisibilityMode)) {
      issues.push({ code: "invalid-rule", field: name, message: "قاعدة إظهار هذا العنصر غير صالحة." }); continue;
    }
    if (rule.mode === "scheduled" && rule.availableAt === undefined)
      issues.push({ code: "missing-schedule-start", field: name, message: "يجب تحديد موعد بدء الإظهار المجدول." });
    if (rule.availableAt !== undefined && !isUtc(rule.availableAt))
      issues.push({ code: "invalid-timestamp", field: name, message: "موعد بدء الإظهار ليس تاريخ UTC صالحاً." });
    if (rule.hideAt !== undefined && !isUtc(rule.hideAt))
      issues.push({ code: "invalid-timestamp", field: name, message: "موعد الإخفاء ليس تاريخ UTC صالحاً." });
    if (rule.availableAt !== undefined && rule.hideAt !== undefined && isUtc(rule.availableAt) &&
        isUtc(rule.hideAt) && Date.parse(rule.hideAt) <= Date.parse(rule.availableAt))
      issues.push({ code: "invalid-rule", field: name, message: "موعد الإخفاء يجب أن يأتي بعد موعد بدء الإظهار." });
    if (rule.mode !== "scheduled" && rule.availableAt !== undefined)
      issues.push({ code: "invalid-rule", field: name, message: "موعد البدء لا يستخدم إلا مع الإظهار المجدول." });
  }
  return issues;
}

function visible(rule: ResultVisibilityRule, context: AssessmentResultReleaseContext): boolean {
  if (rule.mode === "never") return false;
  if (rule.mode === "after-final-attempt" && !context.isFinalAttempt) return false;
  if (rule.mode === "scheduled" && Date.parse(context.now) < Date.parse(rule.availableAt!)) return false;
  if (rule.hideAt && Date.parse(context.now) >= Date.parse(rule.hideAt)) return false;
  return true;
}

/** Allow-list projection: hidden answer fields are omitted, not merely hidden in the UI. */
export function projectStudentAssessmentResult(payload: unknown, policy: unknown, context: unknown): StudentVisibleAssessmentResult | null {
  if (inspectAssessmentResultReleasePolicy(policy).length || !isRecord(payload) || !isText(payload.attemptId) ||
      !Array.isArray(payload.items) || !isRecord(context)) return null;
  if (!payload.items.every((item) => isRecord(item) && isText(item.questionId) && isText(item.questionText) &&
      (item.studentResponse === undefined || typeof item.studentResponse === "string") &&
      (item.isCorrect === undefined || typeof item.isCorrect === "boolean") &&
      (item.correctness === undefined || ["correct","partially-correct","incorrect","needs-review"].includes(String(item.correctness))) &&
      !(item.isCorrect !== undefined && item.correctness !== undefined) &&
      (item.correctAnswer === undefined || typeof item.correctAnswer === "string") &&
      (item.feedback === undefined || typeof item.feedback === "string") &&
      (item.pointsAwarded === undefined || (typeof item.pointsAwarded === "number" && Number.isFinite(item.pointsAwarded))) &&
      (item.pointsPossible === undefined || (typeof item.pointsPossible === "number" && Number.isFinite(item.pointsPossible))))) return null;
  if (!Number.isInteger(context.attemptNumber) || (context.attemptNumber as number) < 1 ||
      typeof context.isFinalAttempt !== "boolean" ||
      (context.isGradeFinal !== undefined && typeof context.isGradeFinal !== "boolean") || !isUtc(context.submittedAt) || !isUtc(context.now) ||
      payload.attemptNumber !== context.attemptNumber ||
      (context.isGradeFinal !== false && payload.items.some((item) => isRecord(item) && item.correctness === "needs-review")) ||
      (payload.totalScore !== undefined &&
      (typeof payload.totalScore !== "number" || !Number.isFinite(payload.totalScore))) ||
      (payload.totalPointsPossible !== undefined && (typeof payload.totalPointsPossible !== "number" ||
      !Number.isFinite(payload.totalPointsPossible))) ||
      (payload.generalFeedback !== undefined && typeof payload.generalFeedback !== "string")) return null;

  const p = policy as AssessmentResultReleasePolicy, c = context as AssessmentResultReleaseContext;
  const gradeFinal = c.isGradeFinal !== false;
  const v = { score: gradeFinal && visible(p.score,c), questions: visible(p.questions,c), studentResponses: visible(p.studentResponses,c),
    correctness: visible(p.correctness,c), correctAnswers: gradeFinal && visible(p.correctAnswers,c), feedback: gradeFinal && visible(p.feedback,c) };
  return {
    attemptId: payload.attemptId, submittedAt: context.submittedAt,
    ...(v.score && typeof payload.totalScore === "number" && typeof payload.totalPointsPossible === "number"
      ? { score: { awarded: payload.totalScore, possible: payload.totalPointsPossible } } : {}),
    items: payload.items.map((raw) => {
      const item = raw as Record<string, unknown>;
      return { questionId: item.questionId as string,
        ...(v.questions ? { questionText: item.questionText as string } : {}),
        ...(v.studentResponses && typeof item.studentResponse === "string" ? { studentResponse: item.studentResponse } : {}),
        ...(v.correctness && gradeFinal && typeof item.correctness === "string" ?
          { correctness: item.correctness === "needs-review" ? "pending-review" as const : item.correctness as "correct" | "partially-correct" | "incorrect" } : {}),
        ...(v.correctness && gradeFinal && typeof item.isCorrect === "boolean" ? { correctness: item.isCorrect ? "correct" as const : "incorrect" as const } : {}),
        ...(v.correctness && !gradeFinal && item.correctness === "needs-review" ? { correctness: "pending-review" as const } : {}),
        ...(v.correctAnswers && typeof item.correctAnswer === "string" ? { correctAnswer: item.correctAnswer } : {}),
        ...(v.feedback && typeof item.feedback === "string" ? { feedback: item.feedback } : {}),
        ...(v.score && gradeFinal && typeof item.pointsAwarded === "number" && typeof item.pointsPossible === "number"
          ? { points: { awarded: item.pointsAwarded, possible: item.pointsPossible } } : {}) };
    }),
    ...(v.feedback && typeof payload.generalFeedback === "string" ? { generalFeedback: payload.generalFeedback } : {}),
    visibility: v,
  };
}
export function isAssessmentResultReleasePolicyValid(value: unknown): value is AssessmentResultReleasePolicy {
  return inspectAssessmentResultReleasePolicy(value).length === 0;
}
