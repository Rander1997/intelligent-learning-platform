/**
 * Explainable, evidence-first learner model.
 * Deterministic baseline, not a calibrated psychometric probability model.
 * All evidence comes from assessed responses linked to curriculum blocks.
 */
export type LearnerOutcome = "correct" | "partially-correct" | "incorrect";
export type LearnerAssistance = "none" | "hint" | "solution";
export type LearnerEvidenceMode = "retrieval" | "practice" | "transfer";
export type LearnerSkillLevel = "not-started" | "emerging" | "developing" | "proficient" | "mastered" | "needs-review";
export type LearnerSkillAttempt = {
  id: string; skillId: string; lessonId: string; sourceBlockIds: string[]; occurredAt: string; assessmentItemId?: string;
  outcome: LearnerOutcome; assistance: LearnerAssistance; mode: LearnerEvidenceMode;
  responseTimeMs?: number; selfConfidence?: number; misconceptionCodes?: string[];
};
export type LearnerSkillEvidenceInput = {
  schemaVersion: "rander-skill-evidence/1.0"; learnerId: string; skillId: string; attempts: LearnerSkillAttempt[];
};
export type LearnerSkillEvidenceIssue = {
  code: "invalid-input" | "invalid-attempt" | "duplicate-attempt" | "attempt-skill-mismatch" |
    "missing-source-evidence" | "future-attempt" | "invalid-timestamp" | "unapproved-misconception-code";
  attemptId?: string; message: string;
};
export type LearnerSkillAssessment = {
  schemaVersion: "rander-skill-assessment/1.0"; learnerId: string; skillId: string;
  level: LearnerSkillLevel;
  /** Evidence score 0..1; not a calibrated probability of mastery. */
  masteryEstimate: number;
  evidenceStrength: "none" | "low" | "moderate" | "strong";
  attemptCount: number; independentAttemptCount: number; delayedRetrievalCount: number;
  transferAttemptCount: number; diverseTransferCount: number; assistedAttemptCount: number;
  lastAttemptAt: string | null; nextReviewAt: string | null;
  misconceptionSignals: Array<{ code: string; occurrences: number; evidenceAttemptIds: string[]; evidenceItemIds: string[]; sourceBlockIds: string[]; lastSeenAt: string; status: "single-observation" | "repeated-pattern" }>;
  reasons: string[]; warnings: string[]; issues: LearnerSkillEvidenceIssue[];
};
export type LearnerRecommendation = {
  action: "start-learning" | "reteach" | "targeted-misconception-review" | "guided-practice" | "retrieval-review" | "transfer-check" | "maintain";
  skillId: string; priority: number; reason: string; sourceBlockIds: string[]; dueAt: string | null; misconceptionCode?: string;
};

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const outcomes: LearnerOutcome[] = ["correct", "partially-correct", "incorrect"];
const assistanceLevels: LearnerAssistance[] = ["none", "hint", "solution"];
const modes: LearnerEvidenceMode[] = ["retrieval", "practice", "transfer"];
const DAY_MS = 86400000;
const MAX_ATTEMPTS = 10000;

function validateAttempt(v: unknown): v is LearnerSkillAttempt {
  if (!isRecord(v) || !isText(v.id) || !isText(v.skillId) || !isText(v.lessonId) ||
      !Array.isArray(v.sourceBlockIds) || v.sourceBlockIds.length === 0 || !v.sourceBlockIds.every(isText) ||
      !isText(v.occurredAt) || (v.assessmentItemId !== undefined && !isText(v.assessmentItemId)) || !outcomes.includes(v.outcome as LearnerOutcome) ||
      !assistanceLevels.includes(v.assistance as LearnerAssistance) || !modes.includes(v.mode as LearnerEvidenceMode)) return false;
  if (v.responseTimeMs !== undefined && (typeof v.responseTimeMs !== "number" || !Number.isFinite(v.responseTimeMs) || v.responseTimeMs < 0)) return false;
  if (v.selfConfidence !== undefined && (typeof v.selfConfidence !== "number" || !Number.isFinite(v.selfConfidence) || v.selfConfidence < 0 || v.selfConfidence > 1)) return false;
  if (v.misconceptionCodes !== undefined && (!Array.isArray(v.misconceptionCodes) || !v.misconceptionCodes.every(isText))) return false;
  return true;
}
const makeIssue = (code: LearnerSkillEvidenceIssue["code"], message: string, attemptId?: string): LearnerSkillEvidenceIssue =>
  ({ code, message, ...(attemptId ? { attemptId } : {}) });

function validateEvidence(value: unknown, now: number) {
  if (!Number.isFinite(now)) {
    return { learnerId: "", skillId: "", attempts: [] as LearnerSkillAttempt[],
      issues: [makeIssue("invalid-input", "الوقت المرجعي لتقييم أدلة التعلم غير صالح؛ لم يتم احتساب أي محاولة.")] };
  }
  if (!isRecord(value) || value.schemaVersion !== "rander-skill-evidence/1.0" ||
      !isText(value.learnerId) || !isText(value.skillId) || !Array.isArray(value.attempts) || value.attempts.length > MAX_ATTEMPTS) {
    return { learnerId: "", skillId: "", attempts: [] as LearnerSkillAttempt[],
      issues: [makeIssue("invalid-input", "بيانات سجل المهارة غير صالحة أو تجاوزت الحد المسموح للمحاولات.")] };
  }
  const issues: LearnerSkillEvidenceIssue[] = [];
  const seen = new Set<string>();
  const attempts: LearnerSkillAttempt[] = [];
  for (const raw of value.attempts) {
    if (!validateAttempt(raw)) { issues.push(makeIssue("invalid-attempt", "توجد محاولة لا تطابق عقد الأدلة المطلوب.")); continue; }
    if (seen.has(raw.id)) { issues.push(makeIssue("duplicate-attempt", "معرّف المحاولة مكرر ولا يمكن احتساب الدليل مرتين.", raw.id)); continue; }
    seen.add(raw.id);
    if (raw.skillId !== value.skillId) { issues.push(makeIssue("attempt-skill-mismatch", "المحاولة لا تخص المهارة الجاري حساب مستواها.", raw.id)); continue; }
    if (new Set(raw.sourceBlockIds).size !== raw.sourceBlockIds.length) { issues.push(makeIssue("missing-source-evidence", "مراجع كتل المحتوى مكررة داخل المحاولة.", raw.id)); continue; }
    const timestamp = Date.parse(raw.occurredAt);
    if (!Number.isFinite(timestamp)) { issues.push(makeIssue("invalid-timestamp", "تاريخ المحاولة غير صالح.", raw.id)); continue; }
    if (timestamp > now) { issues.push(makeIssue("future-attempt", "لا يمكن احتساب محاولة مؤرخة في المستقبل.", raw.id)); continue; }
    attempts.push(raw);
  }
  attempts.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  return { learnerId: value.learnerId, skillId: value.skillId, attempts, issues };
}
function evidenceWeight(a: LearnerSkillAttempt): number {
  const mode = a.mode === "transfer" ? 1.25 : a.mode === "retrieval" ? 1.15 : 1;
  const assistance = a.assistance === "none" ? 1 : a.assistance === "hint" ? 0.55 : 0.1;
  return mode * assistance;
}
const outcomeValue = (o: LearnerOutcome) => o === "correct" ? 1 : o === "partially-correct" ? 0.5 : 0;
function reviewIntervalDays(level: LearnerSkillLevel, streak: number): number {
  if (level === "not-started" || level === "emerging" || level === "needs-review") return 1;
  if (level === "developing") return 3;
  if (level === "proficient") return streak >= 3 ? 14 : 7;
  return 30;
}

/** Transparent weighted evidence score plus conservative mastery requirements. */
export function assessLearnerSkill(input: unknown, options: { now?: string | number; approvedMisconceptionCodes?: string[] } = {}): LearnerSkillAssessment {
  const now = options.now === undefined ? Date.now() : typeof options.now === "number" ? options.now : Date.parse(options.now);
  const parsed = validateEvidence(input, now);
  const attempts = parsed.attempts;
  const reasons: string[] = [];
  const warnings: string[] = [];
  const independent = attempts.filter(a => a.assistance === "none");
  const delayedCandidates = independent.filter(a => a.mode === "retrieval" && now - Date.parse(a.occurredAt) >= 7 * DAY_MS);
  const delayedTimes = delayedCandidates.map(a => Date.parse(a.occurredAt));
  const spacedRetrievals = delayedTimes.length >= 2 &&
    Math.max(...delayedTimes) - Math.min(...delayedTimes) >= 7 * DAY_MS;
  const delayed = spacedRetrievals ? delayedCandidates : [];
  const transfers = independent.filter(a => a.mode === "transfer");
  // Transfer is stronger evidence when it is demonstrated against a different approved
  // textbook block, not merely by repeating the same source context.
  const priorIndependentBlocks = new Set(independent.filter(a => a.mode !== "transfer")
    .flatMap(a => a.sourceBlockIds));
  const diverseTransfers = transfers.filter(a => a.sourceBlockIds.some(id => !priorIndependentBlocks.has(id)));
  const assisted = attempts.filter(a => a.assistance !== "none");
  let alpha = 1, beta = 1;
  for (const a of attempts) { const w = evidenceWeight(a), score = outcomeValue(a.outcome); alpha += w * score; beta += w * (1 - score); }
  const estimate = attempts.length ? alpha / (alpha + beta) : 0;
  const last = attempts[attempts.length - 1] ?? null;
  let streak = 0;
  for (let i = independent.length - 1; i >= 0; i--) { if (independent[i].outcome !== "correct") break; streak++; }
  const recentFailure = independent.some(a => a.outcome !== "correct" && last &&
    Date.parse(a.occurredAt) >= Date.parse(last.occurredAt) - 14 * DAY_MS);
  let level: LearnerSkillLevel;
  if (!attempts.length) { level = "not-started"; reasons.push("لا توجد محاولات موثقة لهذه المهارة بعد."); }
  else if (recentFailure && estimate < 0.78) { level = "needs-review"; reasons.push("توجد إجابة مستقلة غير صحيحة حديثة؛ يلزم مراجعة المفهوم قبل رفع مستوى الإتقان."); }
  else if (estimate >= 0.87 && independent.length >= 5 && delayed.length >= 2 && diverseTransfers.length >= 1 && streak >= 2 && !recentFailure) {
    level = "mastered"; reasons.push("تحقق أداء مستقل قوي، واسترجاع متباعد، وتطبيق في سياق نقل أو تعميم.");
  } else if (estimate >= 0.82 && independent.length >= 3 && streak >= 2) {
    level = "proficient"; reasons.push("توجد أدلة مستقلة متكررة على إتقان المهارة، لكن شروط الإتقان الراسخ لم تكتمل بعد.");
  } else if (estimate >= 0.62 && attempts.length >= 2) {
    level = "developing"; reasons.push("الأدلة تشير إلى فهم نامٍ يحتاج إلى تدريب واسترجاع إضافيين.");
  } else { level = "emerging"; reasons.push("الأدلة الحالية محدودة أو تشير إلى حاجة لإعادة شرح المفهوم والتدرب عليه."); }
  if (assisted.length) warnings.push("تُحتسب المحاولات التي استخدمت تلميحاً أو حلاً بوزن أقل، ولا تكفي وحدها لإثبات الإتقان.");
  if (attempts.length && !delayed.length) warnings.push("لم تُسجل بعد محاولة استرجاع مستقلة متباعدة سبعة أيام على الأقل.");
  if (attempts.length && !transfers.length) warnings.push("لم يُسجل تطبيق مستقل في سياق نقل أو تعميم للمهارة.");
  else if (transfers.length && !diverseTransfers.length) warnings.push("تطبيق النقل المسجل يعيد استخدام كتل المصدر نفسها؛ يلزم تطبيق مستقل على جزء آخر معتمد من المنهج.");
  const confidenceMismatches = attempts.filter(a => a.assistance === "none" && a.selfConfidence !== undefined &&
    ((a.outcome === "incorrect" && a.selfConfidence >= 0.8) || (a.outcome === "correct" && a.selfConfidence <= 0.2)));
  if (confidenceMismatches.length >= 2) warnings.push("تكرر اختلاف الثقة المعلنة عن نتيجة محاولات مستقلة؛ اقترح مراجعة تقدير الثقة ذاتياً دون تغيير درجة الصحة أو تشخيص سبب الخطأ.");
  const counts = new Map<string, { evidenceAttemptIds: string[]; evidenceItemIds: Set<string>; sourceBlockIds: Set<string>; lastSeenAt: string }>();
  const approvedCodes = new Set((options.approvedMisconceptionCodes ?? []).filter(isText));
  for (const a of attempts) {
    // A misconception is evidence only when the response actually demonstrates a gap.
    // Deduplicate within one attempt so repeated tags cannot inflate the signal.
    const codesForAttempt = new Set(a.misconceptionCodes ?? []);
    for (const code of codesForAttempt) {
      if (!approvedCodes.has(code)) {
        if (!options.approvedMisconceptionCodes) warnings.push("لم تُرفق قائمة رموز سوء الفهم المعتمدة؛ لم تُستخدم الرموز التشخيصية غير الموثقة.");
        else if (!parsed.issues.some(item => item.code === "unapproved-misconception-code" && item.attemptId === a.id))
          parsed.issues.push(makeIssue("unapproved-misconception-code", "تم تجاهل رمز سوء فهم غير موجود في قائمة التصنيف المعتمدة.", a.id));
        continue;
      }
      if (a.outcome !== "correct" && a.assistance === "none") {
        // Assisted work can reveal where support is needed, but cannot independently confirm a misconception.
        const signal = counts.get(code) ?? { evidenceAttemptIds: [], evidenceItemIds: new Set<string>(), sourceBlockIds: new Set<string>(), lastSeenAt: a.occurredAt };
        const evidenceItemId = a.assessmentItemId ?? `attempt:${a.id}`;
        if (signal.evidenceItemIds.has(evidenceItemId)) continue;
        signal.evidenceItemIds.add(evidenceItemId);
        signal.evidenceAttemptIds.push(a.id);
        for (const sourceBlockId of a.sourceBlockIds) signal.sourceBlockIds.add(sourceBlockId);
        if (Date.parse(a.occurredAt) > Date.parse(signal.lastSeenAt)) signal.lastSeenAt = a.occurredAt;
        counts.set(code, signal);
      }
    }
  }
  const misconceptionSignals = [...counts].map(([code, signal]) => ({
    code, occurrences: signal.evidenceItemIds.size,
    evidenceAttemptIds: signal.evidenceAttemptIds,
    evidenceItemIds: [...signal.evidenceItemIds].sort(),
    sourceBlockIds: [...signal.sourceBlockIds].sort(), lastSeenAt: signal.lastSeenAt,
    status: signal.evidenceItemIds.size >= 2 ? "repeated-pattern" as const : "single-observation" as const,
  })).sort((a, b) => b.occurrences - a.occurrences || a.code.localeCompare(b.code));
  const evidenceStrength = independent.length >= 5 ? "strong" : independent.length >= 3 ? "moderate" : independent.length ? "low" : "none";
  const nextReviewAt = last ? new Date(Date.parse(last.occurredAt) + reviewIntervalDays(level, streak) * DAY_MS).toISOString() : null;
  return {
    schemaVersion: "rander-skill-assessment/1.0", learnerId: parsed.learnerId, skillId: parsed.skillId,
    level, masteryEstimate: Number(estimate.toFixed(4)), evidenceStrength,
    attemptCount: attempts.length, independentAttemptCount: independent.length, delayedRetrievalCount: delayed.length,
    transferAttemptCount: transfers.length, diverseTransferCount: diverseTransfers.length, assistedAttemptCount: assisted.length,
    lastAttemptAt: last?.occurredAt ?? null, nextReviewAt, misconceptionSignals, reasons, warnings, issues: parsed.issues,
  };
}

/** Recommendation references approved lesson blocks; it never creates curriculum content. */
export function recommendLearnerNextAction(
  assessment: LearnerSkillAssessment, sourceBlockIds: string[] = [], options: { now?: string | number } = {},
): LearnerRecommendation {
  const rawNow = options.now === undefined ? Date.now() : typeof options.now === "number" ? options.now : Date.parse(options.now);
  const due = assessment.nextReviewAt !== null && Number.isFinite(rawNow) && Date.parse(assessment.nextReviewAt) <= rawNow;
  const repeatedMisconception = assessment.misconceptionSignals
    .filter((signal) => isText(signal.code) && Number.isInteger(signal.occurrences) && signal.occurrences >= 2)
    .sort((a, b) => b.occurrences - a.occurrences || a.code.localeCompare(b.code))[0];
  let action: LearnerRecommendation["action"], priority: number, reason: string;
  let misconceptionCode: string | undefined;
  let recommendationSourceBlockIds = [...new Set(sourceBlockIds.filter(isText))];
  if (repeatedMisconception && assessment.level !== "not-started") {
    action = "targeted-misconception-review";
    priority = 95;
    reason = "تكرر نمط خطأ موثق؛ راجع الجزء المحدد من مصدر المنهج ثم أعد التحقق بسؤال معتمد مستقل.";
    misconceptionCode = repeatedMisconception.code;
    const evidencedSources = repeatedMisconception.sourceBlockIds.filter(isText);
    if (evidencedSources.length) recommendationSourceBlockIds = evidencedSources;
  } else switch (assessment.level) {
    case "not-started": action = "start-learning"; priority = 50; reason = "ابدأ بدراسة المحتوى المعتمد لهذه المهارة."; break;
    case "emerging":
    case "needs-review": action = "reteach"; priority = 100; reason = "أعد شرح الجزء المرتبط بالمهارة، ثم تحقق من الفهم بسؤال موثق من المنهج."; break;
    case "developing": action = "guided-practice"; priority = 80; reason = "قدّم تدريباً متدرجاً من تمارين المنهج مع تقليل التلميحات تدريجياً."; break;
    case "proficient": action = due ? "retrieval-review" : "transfer-check"; priority = due ? 70 : 45; reason = due ? "حان موعد الاسترجاع المتباعد للتحقق من بقاء التعلم." : "اختبر تطبيق المهارة في سياق آخر موثق من المنهج."; break;
    case "mastered": action = due ? "retrieval-review" : "maintain"; priority = due ? 60 : 20; reason = due ? "حافظ على التعلم باسترجاع قصير متباعد." : "الإتقان مدعوم بأدلة متعددة؛ واصل المسار دون تدريبات مكررة غير ضرورية."; break;
  }
  return { action, skillId: assessment.skillId, priority, reason,
    sourceBlockIds: recommendationSourceBlockIds, dueAt: assessment.nextReviewAt,
    ...(misconceptionCode ? { misconceptionCode } : {}) };
}
export function rankLearnerRecommendations(items: LearnerRecommendation[]): LearnerRecommendation[] {
  return [...items].sort((a, b) => b.priority - a.priority ||
    (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") || a.skillId.localeCompare(b.skillId));
}
