/**
 * Evidence-led adaptive teaching planner. It selects from reviewed lesson blocks;
 * it never generates or imports instructional content or assessment items.
 */
export type AdaptiveAction = "independent-check" | "guided-reteach" | "visual-revisit" | "targeted-practice" | "independent-recheck" | "mastered" | "teacher-review";
export type AdaptiveErrorCode = "concept" | "procedure" | "vocabulary" | "representation" | "calculation" | "reading" | "unknown";
export type AdaptiveAttempt = {
  id: string; itemId: string; occurredAt: string;
  result: "correct" | "partially-correct" | "incorrect" | "needs-review";
  assistance: "none" | "hint" | "guided";
  /** Explicit activity design metadata; never inferred from the answer. */
  learningMode?: "retrieval" | "practice" | "transfer";
  responseTimeMs?: number;
  selfConfidence?: number;
  /** Set only by a validated rubric or teacher; never inferred from raw text. */
  diagnosedError?: AdaptiveErrorCode;
  sourceBlockIds: string[];
};
export type AdaptiveSourceBlock = {
  id: string;
  kind: "explanation" | "diagram" | "map" | "worked-example" | "vocabulary" | "exercise" | "other";
  citationKeys: string[];
  /** Assessment item IDs explicitly authored for this exercise block. */
  assessmentItemIds?: string[];
};
export type AdaptiveTeachingInput = {
  lessonId: string; lessonStatus: "draft" | "needs-review" | "approved" | "published";
  officialCurriculum: boolean; sourceBlocks: AdaptiveSourceBlock[]; attempts: AdaptiveAttempt[];
  minimumIndependentSuccesses?: number;
};
export type AdaptiveTeachingPlan = {
  schemaVersion: "adaptive-teaching-plan/1.0"; lessonId: string; action: AdaptiveAction;
  reasonCode: string; explanation: string; sourceBlockIds: string[]; evidenceAttemptIds: string[];
  independentSuccessCount: number; assistedSuccessCount: number; masteryEstablished: boolean;
  requiresTeacherReview: boolean; issues: string[];
};
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const validDate = (v: string) => isText(v) && Number.isFinite(Date.parse(v));
const unique = (v: string[]) => [...new Set(v)];
const uniqueTextList = (v: unknown): v is string[] => Array.isArray(v) &&
  v.length > 0 && v.every(isText) && new Set(v).size === v.length;
const sourceKinds: AdaptiveSourceBlock["kind"][] = ["explanation", "diagram", "map", "worked-example", "vocabulary", "exercise", "other"];
function invalidPlan(lessonId: string, issue: string): AdaptiveTeachingPlan {
  return { schemaVersion: "adaptive-teaching-plan/1.0", lessonId, action: "teacher-review",
    reasonCode: "invalid-or-untrusted-input", explanation: "تعذر اتخاذ قرار تعليمي آمن؛ أُحيلت الحالة إلى مراجعة المعلم.",
    sourceBlockIds: [], evidenceAttemptIds: [], independentSuccessCount: 0, assistedSuccessCount: 0,
    masteryEstablished: false, requiresTeacherReview: true, issues: [issue] };
}
/** A supported answer is not independent mastery; mastery needs repeated unaided success. */
export function createAdaptiveTeachingPlan(input: AdaptiveTeachingInput): AdaptiveTeachingPlan {
  if (!input || !isText(input.lessonId) || !Array.isArray(input.sourceBlocks) ||
      !Array.isArray(input.attempts) || typeof input.officialCurriculum !== "boolean")
    return invalidPlan("", "بيانات الخطة أو الدرس غير مكتملة.");
  if (!["approved", "published"].includes(input.lessonStatus))
    return invalidPlan(input.lessonId, "لا يمكن توجيه تعلم من درس غير معتمد.");
  const blockIds = input.sourceBlocks.map((b) => b?.id);
  if (input.sourceBlocks.some((b) => !b || !isText(b.id) || !sourceKinds.includes(b.kind) ||
      !uniqueTextList(b.citationKeys)) ||
      new Set(blockIds).size !== blockIds.length)
    return invalidPlan(input.lessonId, "توجد كتل مصدر مفقودة أو مكررة أو بلا إحالات موثقة.");
  const allowed = new Set(blockIds);
  const itemToExerciseBlock = new Map<string, string>();
  for (const block of input.sourceBlocks) {
    if (block.kind === "exercise") {
      if (!Array.isArray(block.assessmentItemIds) || block.assessmentItemIds.length === 0 ||
          block.assessmentItemIds.some((id) => !isText(id))) {
        return invalidPlan(input.lessonId, "كل كتلة تدريب تحتاج معرّفات أسئلة معتمدة وصريحة.");
      }
      for (const itemId of block.assessmentItemIds) {
        if (itemToExerciseBlock.has(itemId)) return invalidPlan(input.lessonId, "معرّف السؤال مرتبط بأكثر من كتلة تدريب.");
        itemToExerciseBlock.set(itemId, block.id);
      }
    } else if (block.assessmentItemIds !== undefined) {
      return invalidPlan(input.lessonId, "لا يمكن ربط معرّفات الأسئلة بكتلة ليست تدريباً.");
    }
  }
  const attemptIds = input.attempts.map((a) => a?.id);
  if (input.attempts.some((a) => !a || !isText(a.id) || !isText(a.itemId) || !validDate(a.occurredAt) ||
      !["correct", "partially-correct", "incorrect", "needs-review"].includes(a.result) ||
      !["none", "hint", "guided"].includes(a.assistance) || !Array.isArray(a.sourceBlockIds) ||
      a.sourceBlockIds.length === 0 || a.sourceBlockIds.some((id) => !isText(id) || !allowed.has(id)) ||
      new Set(a.sourceBlockIds).size !== a.sourceBlockIds.length ||
      !itemToExerciseBlock.has(a.itemId) || !a.sourceBlockIds.includes(itemToExerciseBlock.get(a.itemId)!) ||
      (a.diagnosedError !== undefined && !["concept", "procedure", "vocabulary", "representation", "calculation", "reading", "unknown"].includes(a.diagnosedError)) ||
      (a.learningMode !== undefined && !["retrieval", "practice", "transfer"].includes(a.learningMode)) ||
      (a.responseTimeMs !== undefined && (!Number.isFinite(a.responseTimeMs) || a.responseTimeMs < 0)) ||
      (a.selfConfidence !== undefined && (!Number.isFinite(a.selfConfidence) || a.selfConfidence < 0 || a.selfConfidence > 1))) ||
      new Set(attemptIds).size !== attemptIds.length)
    return invalidPlan(input.lessonId, "سجل المحاولات غير صالح أو يشير إلى محتوى خارج الدرس.");
  const minimum = input.minimumIndependentSuccesses ?? 2;
  if (!Number.isInteger(minimum) || minimum < 2 || minimum > 5)
    return invalidPlan(input.lessonId, "حد الإتقان المستقل يجب أن يكون بين محاولتين وخمس.");
  const attempts = [...input.attempts].sort((a,b) => Date.parse(a.occurredAt)-Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  // The latest result for each item is authoritative; later failure or supported recall
  // supersedes an older unaided success for current mastery evidence.
  const latestByItem = new Map<string, AdaptiveAttempt>();
  for (const attempt of attempts) latestByItem.set(attempt.itemId, attempt);
  const currentItemEvidence = [...latestByItem.values()];
  const independentSuccessCount = currentItemEvidence.filter((a) => a.assistance === "none" && a.result === "correct").length;
  const assisted = currentItemEvidence.filter((a) => a.assistance !== "none" && a.result === "correct");
  const latest = attempts[attempts.length-1];
  const unresolvedReviewAttempts = currentItemEvidence
    .filter((attempt) => attempt.result === "needs-review")
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const unresolvedReviewAttempt = unresolvedReviewAttempts[unresolvedReviewAttempts.length - 1];
  const allBlocks = unique(attempts.flatMap((a) => a.sourceBlockIds));
  const issuesBlocks = unique(attempts.filter((a) => a.result !== "correct").flatMap((a) => a.sourceBlockIds));
  const byId = new Map(input.sourceBlocks.map((b) => [b.id,b]));
  let action: AdaptiveAction, reasonCode: string, explanation: string, sourceBlockIds: string[];
  let requiresTeacherReview = false;
  if (unresolvedReviewAttempt) {
    action="teacher-review"; reasonCode="assessment-needs-review";
    explanation="توجد نتيجة تقييم حديثة غير محسومة؛ لا نستنتج سبب الخطأ آلياً.";
    sourceBlockIds=unresolvedReviewAttempt.sourceBlockIds; requiresTeacherReview=true;
  } else if (!latest) {
    action="independent-check"; reasonCode="no-attempt-evidence";
    explanation="لا توجد محاولة مسجلة؛ ابدأ بفحص مستقل من تدريب معتمد في الدرس.";
    sourceBlockIds=input.sourceBlocks.filter((b)=>b.kind==="exercise").map((b)=>b.id).slice(0,1);
  } else if (independentSuccessCount >= minimum && latest.assistance==="none" && latest.result==="correct") {
    action="mastered"; reasonCode="repeated-independent-success";
    explanation="تحقق الحد الأدنى من الإجابات الصحيحة المستقلة المتكررة؛ يمكن تسجيل إتقان هذا النطاق.";
    sourceBlockIds=allBlocks;
  } else if (latest.result==="correct" && latest.assistance!=="none") {
    action="independent-recheck"; reasonCode="assisted-success-not-mastery";
    explanation="نجح الطالب بمساعدة؛ نحتاج فحصاً مستقلاً قبل احتساب الإتقان.";
    sourceBlockIds=latest.sourceBlockIds;
  } else if (latest.diagnosedError && latest.diagnosedError!=="unknown") {
    const preferred: AdaptiveSourceBlock["kind"][] = latest.diagnosedError==="representation" ? ["diagram","map"] :
      latest.diagnosedError==="vocabulary" ? ["vocabulary","explanation"] :
      latest.diagnosedError==="procedure" || latest.diagnosedError==="calculation" ? ["worked-example","explanation"] :
      ["explanation","worked-example"];
    const matched=input.sourceBlocks.filter((b)=>preferred.includes(b.kind)&&latest.sourceBlockIds.includes(b.id)).map((b)=>b.id);
    action=latest.diagnosedError==="representation"?"visual-revisit":"guided-reteach";
    reasonCode="rubric-diagnosed-"+latest.diagnosedError;
    explanation="اختيرت إعادة تعليم مرتبطة بتشخيص صريح من rubric، لا بتخمين من نص الإجابة.";
    sourceBlockIds=matched.length?matched:latest.sourceBlockIds;
  } else if (latest.result==="incorrect" || latest.result==="partially-correct") {
    action="targeted-practice"; reasonCode="error-without-reliable-diagnosis";
    explanation="ظهر تعثر، لكن لا يوجد تشخيص موثوق لنوعه؛ نعرض تدريباً من نفس نطاق الدرس دون تسمية مفهوم خاطئ.";
    sourceBlockIds=issuesBlocks.length?issuesBlocks:latest.sourceBlockIds;
  } else {
    action="independent-check"; reasonCode="insufficient-evidence";
    explanation="الأدلة الحالية لا تكفي لتحديد الإتقان؛ يلزم فحص مستقل إضافي.";
    sourceBlockIds=latest.sourceBlockIds;
  }
  sourceBlockIds=unique(sourceBlockIds).filter((id)=>byId.has(id));
  return { schemaVersion:"adaptive-teaching-plan/1.0", lessonId:input.lessonId, action, reasonCode,
    explanation, sourceBlockIds, evidenceAttemptIds:attempts.map((a)=>a.id),
    independentSuccessCount, assistedSuccessCount:assisted.length,
    masteryEstablished:action==="mastered", requiresTeacherReview,
    issues:sourceBlockIds.length?[]:["لا يوجد محتوى مصدر صالح للإجراء المقترح؛ يلزم تجهيز محتوى معتمد."] };
}
export function isAdaptiveTeachingPlanSafe(plan: AdaptiveTeachingPlan, allowedSourceBlockIds: string[]): boolean {
  const actions: AdaptiveAction[] = ["independent-check", "guided-reteach", "visual-revisit", "targeted-practice", "independent-recheck", "mastered", "teacher-review"];
  if (!plan || plan.schemaVersion !== "adaptive-teaching-plan/1.0" || !isText(plan.lessonId) ||
      !actions.includes(plan.action) || !isText(plan.reasonCode) || !isText(plan.explanation) ||
      !Array.isArray(plan.sourceBlockIds) || !Array.isArray(plan.evidenceAttemptIds) ||
      !Array.isArray(plan.issues) || !Array.isArray(allowedSourceBlockIds) ||
      allowedSourceBlockIds.some((id) => !isText(id)) ||
      new Set(allowedSourceBlockIds).size !== allowedSourceBlockIds.length ||
      plan.sourceBlockIds.some((id) => !isText(id)) ||
      new Set(plan.sourceBlockIds).size !== plan.sourceBlockIds.length ||
      plan.evidenceAttemptIds.some((id) => !isText(id)) ||
      new Set(plan.evidenceAttemptIds).size !== plan.evidenceAttemptIds.length ||
      plan.issues.some((issue) => !isText(issue)) ||
      !Number.isInteger(plan.independentSuccessCount) || plan.independentSuccessCount < 0 ||
      !Number.isInteger(plan.assistedSuccessCount) || plan.assistedSuccessCount < 0 ||
      typeof plan.masteryEstablished !== "boolean" || typeof plan.requiresTeacherReview !== "boolean") return false;
  const allowed = new Set(allowedSourceBlockIds);
  if (plan.sourceBlockIds.some((id) => !allowed.has(id))) return false;
  if (plan.masteryEstablished !== (plan.action === "mastered")) return false;
  if (plan.requiresTeacherReview !== (plan.action === "teacher-review")) return false;
  if (plan.action === "mastered" && plan.independentSuccessCount < 2) return false;
  if (plan.action !== "mastered" && plan.independentSuccessCount >= 2 &&
      plan.reasonCode === "repeated-independent-success") return false;
  if (plan.issues.length > 0 && plan.action !== "teacher-review") return false;
  if (plan.action === "teacher-review" && !plan.requiresTeacherReview) return false;
  return true;
}
