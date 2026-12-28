import type { SkillProgressCard } from "./learning-progress";

export type CurriculumLearningPathNode = {
  /** Stable, curriculum-owned skill key matching the learner progress key. */
  skillKey: string;
  skillId: string;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  lessonId: string;
  title: string;
  order: number;
  prerequisiteSkillKeys: string[];
};

export type CurriculumLearningPathStatus = "locked" | "available" | "in-progress" | "mastered";

export type CurriculumLearningPathItem = CurriculumLearningPathNode & {
  status: CurriculumLearningPathStatus;
  unmetPrerequisiteKeys: string[];
  progressStatus: SkillProgressCard["progress"]["status"] | "not-started";
  reviewDue: boolean;
};

export type CurriculumLearningPathPlan = {
  items: CurriculumLearningPathItem[];
  completedCount: number;
  availableCount: number;
  lockedCount: number;
  activeCount: number;
  invalidNodeCount: number;
  duplicateNodeCount: number;
  nextLesson: Pick<CurriculumLearningPathNode, "skillKey" | "skillId" | "subjectId" | "curriculumId" | "textbookEditionId" | "lessonId" | "title"> | null;
  status: "empty" | "blocked" | "ready" | "completed";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isValidNode(value: unknown): value is CurriculumLearningPathNode {
  if (!isRecord(value)) return false;
  return ["skillKey", "skillId", "subjectId", "curriculumId", "textbookEditionId", "lessonId", "title"]
    .every((key) => typeof value[key] === "string" && (value[key] as string).trim().length > 0) &&
    Number.isSafeInteger(value.order) && Number(value.order) >= 0 &&
    Array.isArray(value.prerequisiteSkillKeys) &&
    value.prerequisiteSkillKeys.every((key) => typeof key === "string" && key.trim().length > 0) &&
    new Set(value.prerequisiteSkillKeys).size === value.prerequisiteSkillKeys.length &&
    !value.prerequisiteSkillKeys.includes(value.skillKey as string);
}

function hasCycle(nodes: Map<string, CurriculumLearningPathNode>): boolean {
  // Iterative depth-first traversal avoids call-stack overflow on long curricula.
  const color = new Map<string, 0 | 1 | 2>();
  for (const start of nodes.keys()) {
    if (color.get(start) === 2) continue;
    color.set(start, 1);
    const stack: Array<{ key: string; nextIndex: number }> = [{ key: start, nextIndex: 0 }];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const prerequisites = nodes.get(frame.key)?.prerequisiteSkillKeys ?? [];
      if (frame.nextIndex >= prerequisites.length) {
        color.set(frame.key, 2);
        stack.pop();
        continue;
      }
      const next = prerequisites[frame.nextIndex++];
      if (!nodes.has(next)) continue;
      const nextColor = color.get(next) ?? 0;
      if (nextColor === 1) return true;
      if (nextColor === 0) {
        color.set(next, 1);
        stack.push({ key: next, nextIndex: 0 });
      }
    }
  }
  return false;
}

/**
 * Evaluates a curriculum-authored prerequisite graph against one learner's
 * evidence-derived progress. It never creates lesson content or prerequisites.
 */
export function buildCurriculumLearningPath(
  inputNodes: unknown[],
  progressCards: SkillProgressCard[],
  options: { curriculumId?: string } = {},
): CurriculumLearningPathPlan {
  if (!Array.isArray(inputNodes) || !Array.isArray(progressCards)) {
    throw new Error("يجب توفير مخطط المنهج وتقدم الطالب على هيئة قوائم.");
  }

  const structurallyValidNodes = inputNodes.filter(isValidNode);
  const validNodes = structurallyValidNodes.filter((node) =>
    options.curriculumId === undefined || node.curriculumId === options.curriculumId,
  );
  const counts = new Map<string, number>();
  for (const node of validNodes) counts.set(node.skillKey, (counts.get(node.skillKey) ?? 0) + 1);
  const duplicateKeys = new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
  const uniqueNodes = validNodes.filter((node) => !duplicateKeys.has(node.skillKey));
  const nodeMap = new Map(uniqueNodes.map((node) => [node.skillKey, node]));

  // Unknown prerequisites and cycles invalidate the affected graph rather than
  // silently unlocking lessons whose required knowledge is not represented.
  const invalidGraphKeys = new Set<string>();
  for (const node of uniqueNodes) {
    for (const prerequisite of node.prerequisiteSkillKeys) {
      if (!nodeMap.has(prerequisite)) invalidGraphKeys.add(node.skillKey);
    }
  }
  const cycle = hasCycle(nodeMap);
  if (cycle) {
    for (const key of nodeMap.keys()) invalidGraphKeys.add(key);
  } else {
    // Propagate invalid prerequisites to descendants in O(V + E) time.
    const dependents = new Map<string, string[]>();
    for (const node of uniqueNodes) {
      for (const prerequisite of node.prerequisiteSkillKeys) {
        const list = dependents.get(prerequisite) ?? [];
        list.push(node.skillKey);
        dependents.set(prerequisite, list);
      }
    }
    const queue = [...invalidGraphKeys];
    for (let index = 0; index < queue.length; index++) {
      for (const dependent of dependents.get(queue[index]) ?? []) {
        if (invalidGraphKeys.has(dependent)) continue;
        invalidGraphKeys.add(dependent);
        queue.push(dependent);
      }
    }
  }
  const safeNodes = uniqueNodes.filter((node) => !invalidGraphKeys.has(node.skillKey));

  const progressCounts = new Map<string, number>();
  for (const card of progressCards) {
    if (card && typeof card.key === "string") {
      progressCounts.set(card.key, (progressCounts.get(card.key) ?? 0) + 1);
    }
  }
  const progressByKey = new Map<string, SkillProgressCard>();
  for (const card of progressCards) {
    if (!card || typeof card.key !== "string" || progressCounts.get(card.key) !== 1) continue;
    progressByKey.set(card.key, card);
  }

  const isValidProgressCard = (node: CurriculumLearningPathNode, candidate: SkillProgressCard | undefined): candidate is SkillProgressCard => {
    if (!candidate || candidate.skillId !== node.skillId ||
        candidate.subjectId !== node.subjectId || candidate.curriculumId !== node.curriculumId ||
        candidate.textbookEditionId !== node.textbookEditionId) return false;
    const progress = candidate.progress;
    return Boolean(progress && typeof progress === "object" &&
      ["not-started", "practicing", "provisional", "mastered", "needs-review"].includes(String(progress.status)) &&
      Number.isSafeInteger(progress.totalAttempts) && progress.totalAttempts >= 0 &&
      Number.isSafeInteger(progress.independentAttempts) && progress.independentAttempts >= 0 &&
      Number.isSafeInteger(progress.independentCorrect) && progress.independentCorrect >= 0 &&
      Number.isSafeInteger(progress.assistedCorrect) && progress.assistedCorrect >= 0 &&
      Number.isSafeInteger(progress.incorrect) && progress.incorrect >= 0 &&
      Number.isSafeInteger(progress.pendingReview) && progress.pendingReview >= 0 &&
      typeof candidate.reviewDue === "boolean" &&
      typeof candidate.nextReviewAt === "string" && Number.isFinite(Date.parse(candidate.nextReviewAt)));
  };
  const validProgressByKey = new Map<string, SkillProgressCard>();
  for (const node of safeNodes) {
    const candidate = progressByKey.get(node.skillKey);
    if (isValidProgressCard(node, candidate)) validProgressByKey.set(node.skillKey, candidate);
  }
  // Only fully validated progress records can satisfy a prerequisite.
  const masteredKeys = new Set([...validProgressByKey.entries()]
    .filter(([, card]) => card.progress.status === "mastered")
    .map(([key]) => key));

  const items = safeNodes.map((node): CurriculumLearningPathItem => {
    const card = validProgressByKey.get(node.skillKey);
    const progressStatus = card?.progress?.status ?? "not-started";
    const unmetPrerequisiteKeys = node.prerequisiteSkillKeys.filter((key) => !masteredKeys.has(key));
    const isMastered = progressStatus === "mastered";
    const isInProgress = progressStatus === "practicing" || progressStatus === "provisional" ||
      progressStatus === "needs-review";
    const status: CurriculumLearningPathStatus = isMastered ? "mastered"
      : unmetPrerequisiteKeys.length ? "locked"
      : isInProgress ? "in-progress" : "available";
    return {
      ...node,
      status,
      unmetPrerequisiteKeys,
      progressStatus,
      reviewDue: Boolean(card?.reviewDue),
    };
  }).sort((a, b) => a.order - b.order || a.subjectId.localeCompare(b.subjectId) ||
    a.skillId.localeCompare(b.skillId) || a.skillKey.localeCompare(b.skillKey));

  const next = items.find((item) => item.status === "in-progress") ??
    items.find((item) => item.status === "available");
  const completedCount = items.filter((item) => item.status === "mastered").length;
  const availableCount = items.filter((item) => item.status === "available").length;
  const activeCount = items.filter((item) => item.status === "in-progress").length;
  const lockedCount = items.filter((item) => item.status === "locked").length;
  const invalidNodeCount = inputNodes.length - structurallyValidNodes.length +
    structurallyValidNodes.length - validNodes.length +
    invalidGraphKeys.size;

  return {
    items,
    completedCount,
    availableCount,
    lockedCount,
    activeCount,
    invalidNodeCount,
    duplicateNodeCount: validNodes.length - uniqueNodes.length,
    nextLesson: next ? {
      skillKey: next.skillKey, skillId: next.skillId, subjectId: next.subjectId,
      curriculumId: next.curriculumId, textbookEditionId: next.textbookEditionId,
      lessonId: next.lessonId, title: next.title,
    } : null,
    status: items.length === 0 ? (invalidNodeCount > 0 || duplicateKeys.size > 0 ? "blocked" : "empty")
      : completedCount === items.length ? "completed"
      : next ? "ready" : "blocked",
  };
}
