/**
 * Cross-lesson cumulative review over previously attempted, approved questions.
 * Scope is deliberately explicit: subject + curriculum + textbook edition.
 * This engine selects existing assessment items only; it never generates content.
 */
export type CumulativeReviewItem = {
  id: string; lessonId: string; skillId: string; sourceBlockId: string;
  subjectId: string; curriculumId: string; textbookEditionId: string;
  citationKeys: string[]; approved: boolean;
};
export type CumulativeReviewAttempt = {
  id: string; learnerId: string; itemId: string; occurredAt: string;
  outcome: "correct" | "partially-correct" | "incorrect" | "needs-review";
  assistance: "none" | "hint" | "guided";
  /** Optional learner self-rating captured before feedback; 1 = guess, 5 = very sure. */
  confidence?: 1 | 2 | 3 | 4 | 5;
};
export type CumulativeReviewInput = {
  learnerId: string; subjectId: string; curriculumId: string; textbookEditionId: string;
  /** Only lessons the learner has already studied in this exact book edition. */
  eligibleLessonIds: string[]; now: string;
  items: CumulativeReviewItem[]; attempts: CumulativeReviewAttempt[]; maxItems?: number;
};
export type CumulativeReviewSelection = {
  itemId: string; lessonId: string; skillId: string; sourceBlockId: string;
  citationKeys: string[]; dueAt: string;
  priority: "recovery" | "overdue-review";
  reasonCode: "error-retrieval" | "assisted-independent-recall" | "spaced-cumulative-retrieval" | "high-confidence-error" | "low-confidence-recall";
};
export type CumulativeReviewPlan = {
  schemaVersion: "cumulative-curriculum-review/1.0"; learnerId: string;
  subjectId: string; curriculumId: string; textbookEditionId: string;
  selected: CumulativeReviewSelection[]; excludedItemCount: number; issues: string[];
};
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const date = (v: string) => text(v) && Number.isFinite(Date.parse(v));
const day = 86400000;
const intervals = [1, 3, 7, 14, 30];
const incorrectDelay = 10 * 60 * 1000;
const assistedDelay = 30 * 60 * 1000;

export function createCumulativeCurriculumReview(input: CumulativeReviewInput): CumulativeReviewPlan {
  const empty = (issue: string): CumulativeReviewPlan => ({
    schemaVersion: "cumulative-curriculum-review/1.0",
    learnerId: input?.learnerId ?? "", subjectId: input?.subjectId ?? "",
    curriculumId: input?.curriculumId ?? "", textbookEditionId: input?.textbookEditionId ?? "",
    selected: [], excludedItemCount: 0, issues: [issue],
  });
  if (!input || !text(input.learnerId) || !text(input.subjectId) || !text(input.curriculumId) ||
      !text(input.textbookEditionId) || !date(input.now) ||
      !Array.isArray(input.eligibleLessonIds) || !input.eligibleLessonIds.every(text) ||
      new Set(input.eligibleLessonIds).size !== input.eligibleLessonIds.length ||
      !Array.isArray(input.items) || !Array.isArray(input.attempts)) {
    return empty("نطاق المراجعة التراكمية أو بياناتها غير صالحة.");
  }
  const max = input.maxItems ?? 6;
  if (!Number.isInteger(max) || max < 1 || max > 12) return empty("عدد عناصر المراجعة يجب أن يكون بين 1 و12.");
  const eligibleLessons = new Set(input.eligibleLessonIds);
  const itemIds = input.items.map(item => item?.id);
  if (input.items.some(item => !item || !text(item.id) || !text(item.lessonId) || !text(item.skillId) ||
      !text(item.sourceBlockId) || !text(item.subjectId) || !text(item.curriculumId) ||
      !text(item.textbookEditionId) || !Array.isArray(item.citationKeys) ||
      !item.citationKeys.length || !item.citationKeys.every(text)) || new Set(itemIds).size !== itemIds.length) {
    return empty("توجد أسئلة مكررة أو تفتقر إلى ربط مصدر موثق.");
  }
  const attemptIds = input.attempts.map(attempt => attempt?.id);
  if (input.attempts.some(attempt => !attempt || !text(attempt.id) || !text(attempt.learnerId) ||
      attempt.learnerId !== input.learnerId || !text(attempt.itemId) || !date(attempt.occurredAt) ||
      Date.parse(attempt.occurredAt) > Date.parse(input.now) ||
      !["correct", "partially-correct", "incorrect", "needs-review"].includes(attempt.outcome) ||
      !["none", "hint", "guided"].includes(attempt.assistance) ||
      (attempt.confidence !== undefined && ![1, 2, 3, 4, 5].includes(attempt.confidence))) || new Set(attemptIds).size !== attemptIds.length) {
    return empty("سجل المحاولات غير صالح أو لا يخص هذا المتعلم.");
  }
  const approved = new Map(input.items.filter(item => item.approved && eligibleLessons.has(item.lessonId) &&
    item.subjectId === input.subjectId && item.curriculumId === input.curriculumId &&
    item.textbookEditionId === input.textbookEditionId).map(item => [item.id, item]));
  const history = new Map<string, CumulativeReviewAttempt[]>();
  let excludedItemCount = input.items.length - approved.size;
  for (const attempt of input.attempts) {
    if (!approved.has(attempt.itemId)) continue;
    const list = history.get(attempt.itemId) ?? [];
    list.push(attempt); history.set(attempt.itemId, list);
  }
  const now = Date.parse(input.now);
  const candidates: CumulativeReviewSelection[] = [];
  for (const [itemId, item] of approved) {
    const attempts = (history.get(itemId) ?? []).sort((a,b) =>
      Date.parse(a.occurredAt)-Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
    // Cumulative review revisits studied items only; it never introduces untouched lessons.
    const latest = attempts[attempts.length - 1];
    if (!latest) { excludedItemCount++; continue; }
    if (latest.outcome === "needs-review") { excludedItemCount++; continue; }
    if (latest.outcome !== "correct" || latest.assistance !== "none") {
      const delay = latest.assistance === "none" ? incorrectDelay : assistedDelay;
      const due = Date.parse(latest.occurredAt) + delay;
      if (due > now) continue;
      candidates.push({ itemId, lessonId: item.lessonId, skillId: item.skillId,
        sourceBlockId: item.sourceBlockId, citationKeys: item.citationKeys,
        dueAt: new Date(due).toISOString(), priority: "recovery",
        reasonCode: latest.assistance !== "none" ? "assisted-independent-recall" :
          latest.confidence !== undefined && latest.confidence >= 4 ? "high-confidence-error" : "error-retrieval" });
      continue;
    }
    let streak = 0;
    for (let i=attempts.length-1; i>=0; i--) {
      if (attempts[i].outcome === "correct" && attempts[i].assistance === "none") streak++;
      else break;
    }
    // Correct but uncertain recall is revisited sooner; confidence never overrides correctness.
    const intervalDays = latest.confidence !== undefined && latest.confidence <= 2
      ? 1 : intervals[Math.min(streak-1, intervals.length-1)];
    const due = Date.parse(latest.occurredAt) + intervalDays * day;
    if (due <= now) candidates.push({ itemId, lessonId: item.lessonId, skillId: item.skillId,
      sourceBlockId: item.sourceBlockId, citationKeys: item.citationKeys,
      dueAt: new Date(due).toISOString(), priority: "overdue-review",
      reasonCode: latest.confidence !== undefined && latest.confidence <= 2
        ? "low-confidence-recall" : "spaced-cumulative-retrieval" });
  }
  const rank = { recovery: 0, "overdue-review": 1 };
  candidates.sort((a,b) => rank[a.priority]-rank[b.priority] ||
    Date.parse(a.dueAt)-Date.parse(b.dueAt) || a.itemId.localeCompare(b.itemId));
  const selected: CumulativeReviewSelection[] = [];
  const remaining = [...candidates];
  const skills = new Map<string,number>(), sources = new Map<string,number>(), lessons = new Map<string,number>();
  while (remaining.length && selected.length < max) {
    const tier = rank[remaining[0].priority];
    const pool = remaining.filter(item => rank[item.priority] === tier);
    pool.sort((a,b) => (skills.get(a.skillId)??0)-(skills.get(b.skillId)??0) ||
      (lessons.get(a.lessonId)??0)-(lessons.get(b.lessonId)??0) ||
      (sources.get(a.sourceBlockId)??0)-(sources.get(b.sourceBlockId)??0) ||
      Date.parse(a.dueAt)-Date.parse(b.dueAt) || a.itemId.localeCompare(b.itemId));
    const next = pool[0]; selected.push(next);
    skills.set(next.skillId,(skills.get(next.skillId)??0)+1);
    lessons.set(next.lessonId,(lessons.get(next.lessonId)??0)+1);
    sources.set(next.sourceBlockId,(sources.get(next.sourceBlockId)??0)+1);
    remaining.splice(remaining.findIndex(item => item.itemId === next.itemId),1);
  }
  return { schemaVersion: "cumulative-curriculum-review/1.0", learnerId: input.learnerId,
    subjectId: input.subjectId, curriculumId: input.curriculumId, textbookEditionId: input.textbookEditionId,
    selected, excludedItemCount, issues: selected.length ? [] : ["لا توجد مراجعات تراكمية مستحقة من الدروس المدروسة والمعتمدة في هذا الإصدار."] };
}

export function isCumulativeCurriculumReviewSafe(plan: CumulativeReviewPlan, input: CumulativeReviewInput): boolean {
  if (!plan || plan.schemaVersion !== "cumulative-curriculum-review/1.0" ||
      plan.learnerId !== input.learnerId || plan.subjectId !== input.subjectId ||
      plan.curriculumId !== input.curriculumId || plan.textbookEditionId !== input.textbookEditionId ||
      !Array.isArray(plan.selected)) return false;
  const allowed = new Map(input.items.filter(item => item.approved &&
    input.eligibleLessonIds.includes(item.lessonId) && item.subjectId === input.subjectId &&
    item.curriculumId === input.curriculumId && item.textbookEditionId === input.textbookEditionId)
    .map(item => [item.id,item]));
  const ids = plan.selected.map(item => item.itemId);
  return new Set(ids).size === ids.length && plan.selected.every(selected =>
    selected && date(selected.dueAt) && Date.parse(selected.dueAt) <= Date.parse(input.now) &&
    ["recovery", "overdue-review"].includes(selected.priority) &&
    ["error-retrieval", "assisted-independent-recall", "spaced-cumulative-retrieval", "high-confidence-error", "low-confidence-recall"].includes(selected.reasonCode) && (() => {
    const item = allowed.get(selected.itemId);
    return Boolean(item && item.lessonId === selected.lessonId && item.skillId === selected.skillId &&
      item.sourceBlockId === selected.sourceBlockId &&
      JSON.stringify(item.citationKeys) === JSON.stringify(selected.citationKeys));
    })());
}
