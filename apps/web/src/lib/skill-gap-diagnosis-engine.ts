import {
  createSkillEvidenceKey,
  type LearnerSkillIntelligence,
  type SkillEvidenceScope,
  type SkillEvidenceStatus,
} from "./learner-skill-intelligence";

export type SkillDependencyNode = {
  skillId: string;
  title: string;
  lessonIds: string[];
  sourceBlockIds: string[];
};
export type SkillDependencyEdge = {
  prerequisiteSkillId: string;
  targetSkillId: string;
  relationship: "required" | "supporting";
  status: "approved";
  authoredBy: string;
};
export type ApprovedSkillDependencyGraph = {
  schemaVersion: "skill-dependency-graph/1.0";
  graphId: string;
  contentScope: SkillEvidenceScope;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  nodes: SkillDependencyNode[];
  edges: SkillDependencyEdge[];
};
export type SkillGapReason =
  | "prerequisite-not-demonstrated"
  | "target-skill-needs-practice"
  | "target-skill-emerging"
  | "teacher-review-required"
  | "baseline-assessment-needed";
export type SkillGapRecommendation = {
  targetSkillId: string;
  targetTitle: string;
  targetStatus: SkillEvidenceStatus;
  reason: SkillGapReason;
  diagnosisIsCausal: false;
  explanation: string;
  recommendedPath: {
    skillId: string;
    title: string;
    status: SkillEvidenceStatus | "not-started";
    role: "required-prerequisite" | "supporting-prerequisite" | "target";
    lessonIds: string[];
    sourceBlockIds: string[];
    nextAction: "study-source-lesson" | "practice-source-exercises" | "teacher-review" | "take-independent-check";
  }[];
};
export type SkillGapAnalysis = {
  schemaVersion: "skill-gap-analysis/1.0";
  learnerId: string;
  graphId: string;
  contentScope: SkillEvidenceScope;
  summary: {
    targetsAnalyzed: number;
    targetsWithPrerequisiteRisks: number;
    targetsNeedingDirectPractice: number;
    targetsAwaitingTeacherReview: number;
    invalidGraph: boolean;
  };
  recommendations: SkillGapRecommendation[];
  issues: string[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const unique = (values: string[]) => [...new Set(values)];
const skillKey = (graph: ApprovedSkillDependencyGraph, skillId: string) =>
  createSkillEvidenceKey({ learnerScope: graph.contentScope, subjectId: graph.subjectId,
    curriculumId: graph.curriculumId, textbookEditionId: graph.textbookEditionId, skillId });

export function validateSkillDependencyGraph(graph: ApprovedSkillDependencyGraph): {
  valid: boolean;
  issues: string[];
  topologicalOrder: string[];
} {
  const issues: string[] = [];
  if (!graph || graph.schemaVersion !== "skill-dependency-graph/1.0" ||
      !isText(graph.graphId) || !["official-curriculum", "learner-upload"].includes(graph.contentScope) ||
      !isText(graph.subjectId) || !isText(graph.curriculumId) || !isText(graph.textbookEditionId) ||
      !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return { valid: false, issues: ["بيانات خريطة المهارات أو نطاق المنهج غير صالحة."], topologicalOrder: [] };
  }
  const nodes = new Map<string, SkillDependencyNode>();
  for (const node of graph.nodes) {
    if (!node || !isText(node.skillId) || !isText(node.title) ||
        !Array.isArray(node.lessonIds) || node.lessonIds.length === 0 ||
        node.lessonIds.some((id) => !isText(id)) || new Set(node.lessonIds).size !== node.lessonIds.length ||
        !Array.isArray(node.sourceBlockIds) || node.sourceBlockIds.length === 0 ||
        node.sourceBlockIds.some((id) => !isText(id)) || new Set(node.sourceBlockIds).size !== node.sourceBlockIds.length) {
      issues.push("توجد مهارة بلا معرّف أو عنوان أو إحالة دقيقة إلى الدرس ومصدره.");
      continue;
    }
    if (nodes.has(node.skillId)) {
      issues.push("معرّف مهارة مكرر داخل خريطة المنهج.");
      continue;
    }
    nodes.set(node.skillId, node);
  }
  if (nodes.size !== graph.nodes.length) {
    return { valid: false, issues, topologicalOrder: [] };
  }

  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const id of nodes.keys()) { outgoing.set(id, []); indegree.set(id, 0); }
  const edgeKeys = new Set<string>();
  const edgePairs = new Set<string>();
  for (const edge of graph.edges) {
    if (!edge || !isText(edge.prerequisiteSkillId) || !isText(edge.targetSkillId) ||
        !["required", "supporting"].includes(edge.relationship) || edge.status !== "approved" ||
        !isText(edge.authoredBy) || !nodes.has(edge.prerequisiteSkillId) || !nodes.has(edge.targetSkillId)) {
      issues.push("توجد علاقة متطلب سابق غير معتمدة أو تشير إلى مهارة غير موجودة.");
      continue;
    }
    if (edge.prerequisiteSkillId === edge.targetSkillId) {
      issues.push("لا يمكن أن تكون المهارة متطلباً سابقاً لنفسها.");
      continue;
    }
    const edgeKey = JSON.stringify([edge.prerequisiteSkillId, edge.targetSkillId, edge.relationship]);
    const edgePair = JSON.stringify([edge.prerequisiteSkillId, edge.targetSkillId]);
    if (edgeKeys.has(edgeKey) || edgePairs.has(edgePair)) {
      issues.push("توجد علاقة متطلب سابق مكررة.");
      continue;
    }
    edgeKeys.add(edgeKey);
    edgePairs.add(edgePair);
    outgoing.get(edge.prerequisiteSkillId)!.push(edge.targetSkillId);
    indegree.set(edge.targetSkillId, indegree.get(edge.targetSkillId)! + 1);
  }
  if (issues.length > 0) return { valid: false, issues, topologicalOrder: [] };

  const queue = [...nodes.keys()].filter((id) => indegree.get(id) === 0).sort();
  const order: string[] = [];
  while (queue.length) {
    const current = queue.shift()!;
    order.push(current);
    for (const next of outgoing.get(current)!.sort()) {
      const nextDegree = indegree.get(next)! - 1;
      indegree.set(next, nextDegree);
      if (nextDegree === 0) {
        queue.push(next);
        queue.sort();
      }
    }
  }
  if (order.length !== nodes.size) {
    issues.push("خريطة المهارات تحتوي دورة؛ لا يمكن ترتيب المتطلبات السابقة بأمان.");
    return { valid: false, issues, topologicalOrder: [] };
  }
  return { valid: true, issues: [], topologicalOrder: order };
}

function actionFor(status: SkillEvidenceStatus | "not-started"): SkillGapRecommendation["recommendedPath"][number]["nextAction"] {
  if (status === "needs-teacher-review") return "teacher-review";
  if (status === "practice-needed") return "practice-source-exercises";
  if (status === "emerging") return "take-independent-check";
  if (status === "demonstrated") return "take-independent-check";
  return "study-source-lesson";
}

/**
 * Finds curriculum-authored prerequisite risks for explicitly selected target
 * skills. Missing prerequisites are risk signals, not proof of causation.
 * It never generates content or selects material outside the graph's lesson
 * and source-block lineage.
 */
export function analyzeLearnerSkillGaps(input: {
  learner: LearnerSkillIntelligence;
  graph: ApprovedSkillDependencyGraph;
  targetSkillIds: string[];
}): SkillGapAnalysis {
  const invalid = (issue: string): SkillGapAnalysis => ({
    schemaVersion: "skill-gap-analysis/1.0",
    learnerId: input?.learner?.learnerId ?? "",
    graphId: input?.graph?.graphId ?? "",
    contentScope: input?.graph?.contentScope === "learner-upload" ? "learner-upload" : "official-curriculum",
    summary: { targetsAnalyzed: 0, targetsWithPrerequisiteRisks: 0,
      targetsNeedingDirectPractice: 0, targetsAwaitingTeacherReview: 0, invalidGraph: true },
    recommendations: [], issues: [issue],
  });
  if (!input?.learner || !isText(input.learner.learnerId) ||
      !["official-curriculum", "learner-upload"].includes(input.learner.contentScope) ||
      !Array.isArray(input.learner.skills) || !input.graph ||
      input.learner.contentScope !== input.graph.contentScope ||
      !Array.isArray(input.targetSkillIds) || input.targetSkillIds.some((id) => !isText(id)) ||
      new Set(input.targetSkillIds).size !== input.targetSkillIds.length) {
    return invalid("بيانات الطالب أو نطاق المحتوى أو المهارات المستهدفة غير متوافقة.");
  }
  const validation = validateSkillDependencyGraph(input.graph);
  if (!validation.valid) return { ...invalid("خريطة المهارات غير صالحة؛ أُوقف تحليل الفجوات."), issues: validation.issues };
  const graph = input.graph;
  const nodes = new Map(graph.nodes.map((node) => [node.skillId, node]));
  const learnerSkillKeys = input.learner.skills.map((skill) => skill?.skillKey);
  if (input.learner.skills.some((skill) => !skill || !isText(skill.skillKey) ||
      !isText(skill.skillId) || !isText(skill.subjectId) || !isText(skill.curriculumId) ||
      !isText(skill.textbookEditionId) || !Array.isArray(skill.lessonIds) ||
      skill.lessonIds.some((id) => !isText(id)) ||
      !["not-started", "practicing", "provisional", "demonstrated", "emerging", "practice-needed", "needs-teacher-review"].includes(skill.status) ||
      !["official-curriculum", "learner-upload"].includes(skill.skillKey.split("|")[0] === "official-curriculum" ? "official-curriculum" : skill.skillKey.split("|")[0] === "learner-upload" ? "learner-upload" : "") ) ||
      new Set(learnerSkillKeys).size !== learnerSkillKeys.length) {
    return invalid("سجل مهارات الطالب يحتوي أدلة مشوهة أو معرّفات مكررة؛ أُوقف التشخيص.");
  }
  for (const skill of input.learner.skills) {
    const expectedKey = createSkillEvidenceKey({ learnerScope: input.learner.contentScope,
      subjectId: skill.subjectId, curriculumId: skill.curriculumId,
      textbookEditionId: skill.textbookEditionId, skillId: skill.skillId });
    if (skill.skillKey !== expectedKey) {
      return invalid("مفتاح دليل المهارة لا يطابق هوية المادة والمنهج والطبعة؛ أُوقف التشخيص.");
    }
  }
  const learnerSkills = new Map(input.learner.skills.map((skill) => [skill.skillKey, skill]));
  const statuses = new Map<string, SkillEvidenceStatus | "not-started">();
  for (const node of graph.nodes) {
    const evidence = learnerSkills.get(skillKey(graph, node.skillId));
    statuses.set(node.skillId, evidence?.status ?? "not-started");
  }
  const prereqs = new Map<string, SkillDependencyEdge[]>();
  for (const edge of graph.edges) {
    if (!prereqs.has(edge.targetSkillId)) prereqs.set(edge.targetSkillId, []);
    prereqs.get(edge.targetSkillId)!.push(edge);
  }
  const orderIndex = new Map(validation.topologicalOrder.map((id, index) => [id, index]));
  const recommendations: SkillGapRecommendation[] = [];
  const issues: string[] = [];
  for (const targetId of input.targetSkillIds) {
    const target = nodes.get(targetId);
    if (!target) { issues.push("تم تجاهل مهارة مستهدفة غير موجودة في خريطة المنهج."); continue; }
    const targetStatus = statuses.get(targetId)!;
    if (targetStatus === "demonstrated") continue;
    if (targetStatus === "needs-teacher-review") {
      recommendations.push({
        targetSkillId: targetId, targetTitle: target.title, targetStatus,
        reason: "teacher-review-required", diagnosisIsCausal: false,
        explanation: "توجد نتيجة تحتاج إلى حكم المعلم؛ لا يصح تشخيص فجوة معرفية قبل حسمها.",
        recommendedPath: [{ skillId: targetId, title: target.title, status: targetStatus, role: "target",
          lessonIds: target.lessonIds, sourceBlockIds: target.sourceBlockIds, nextAction: "teacher-review" }],
      });
      continue;
    }
    if (targetStatus === "not-started") {
      recommendations.push({
        targetSkillId: targetId, targetTitle: target.title, targetStatus,
        reason: "baseline-assessment-needed", diagnosisIsCausal: false,
        explanation: "لا توجد أدلة كافية على مستوى هذه المهارة؛ ابدأ بتقييم مستقل قبل افتراض وجود فجوة.",
        recommendedPath: [{ skillId: targetId, title: target.title, status: targetStatus, role: "target",
          lessonIds: target.lessonIds, sourceBlockIds: target.sourceBlockIds, nextAction: "take-independent-check" }],
      });
      continue;
    }

    const ancestors = new Map<string, "required" | "supporting">();
    const visit = (currentId: string, inherited: "required" | "supporting" | null) => {
      for (const edge of prereqs.get(currentId) ?? []) {
        const previous = ancestors.get(edge.prerequisiteSkillId);
        // The edge nearest the target defines this branch's importance.
        const strongest = previous === "required" || inherited === "required" ||
          (inherited === null && edge.relationship === "required") ? "required" : "supporting";
        if (previous === "required" || previous === strongest) continue;
        ancestors.set(edge.prerequisiteSkillId, strongest);
        visit(edge.prerequisiteSkillId, strongest);
      }
    };
    visit(targetId, null);
    const unmetRequired = [...ancestors.entries()].filter(([id, relation]) =>
      relation === "required" && statuses.get(id) !== "demonstrated");
    const unmetSupporting = [...ancestors.entries()].filter(([id, relation]) =>
      relation === "supporting" && statuses.get(id) !== "demonstrated");
    const pathEntries: SkillGapRecommendation["recommendedPath"] = [...unmetRequired, ...unmetSupporting]
      .sort((a, b) => orderIndex.get(a[0])! - orderIndex.get(b[0])!)
      .map(([id, relation]) => {
        const node = nodes.get(id)!;
        const status = statuses.get(id)!;
        return { skillId: id, title: node.title, status,
          role: relation === "required" ? "required-prerequisite" as const : "supporting-prerequisite" as const,
          lessonIds: node.lessonIds, sourceBlockIds: node.sourceBlockIds, nextAction: actionFor(status) };
      });
    const targetAction = targetStatus === "practice-needed" ? "practice-source-exercises" : "take-independent-check";
    pathEntries.push({ skillId: targetId, title: target.title, status: targetStatus, role: "target",
      lessonIds: target.lessonIds, sourceBlockIds: target.sourceBlockIds, nextAction: targetAction });
    const hasRequiredGap = unmetRequired.length > 0;
    recommendations.push({
      targetSkillId: targetId, targetTitle: target.title, targetStatus,
      reason: hasRequiredGap ? "prerequisite-not-demonstrated"
        : targetStatus === "practice-needed" ? "target-skill-needs-practice" : "target-skill-emerging",
      diagnosisIsCausal: false,
      explanation: hasRequiredGap
        ? "توجد مهارة سابقة مطلوبة لم يثبت إتقانها بعد؛ هذه إشارة إلى خطر تعلّمي محتمل وليست إثباتاً أنها سبب التعثر."
        : unmetSupporting.length > 0
          ? "المهارات السابقة المطلوبة مثبتة، لكن توجد مهارة داعمة لم يثبت إتقانها؛ ابدأ بتدريب المهارة الحالية مع إبقاء الدعم متاحاً."
          : "لم يظهر نقص في المتطلبات السابقة المعتمدة؛ وجّه التدريب إلى المهارة الحالية مباشرة.",
      recommendedPath: pathEntries,
    });
  }
  return {
    schemaVersion: "skill-gap-analysis/1.0", learnerId: input.learner.learnerId,
    graphId: graph.graphId, contentScope: graph.contentScope,
    summary: {
      targetsAnalyzed: recommendations.length,
      targetsWithPrerequisiteRisks: recommendations.filter((r) => r.reason === "prerequisite-not-demonstrated").length,
      targetsNeedingDirectPractice: recommendations.filter((r) => r.reason === "target-skill-needs-practice").length,
      targetsAwaitingTeacherReview: recommendations.filter((r) => r.reason === "teacher-review-required").length,
      invalidGraph: false,
    },
    recommendations, issues,
  };
}
