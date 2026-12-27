import type { LearnerSkillAssessment, LearnerRecommendation } from "./learner-skill-model";
import { rankLearnerRecommendations, recommendLearnerNextAction } from "./learner-skill-model";

export type SkillLearningNode = { skillId: string; prerequisiteSkillIds: string[]; sourceBlockIds: string[] };
export type LearnerPathIssue = {
  code: "invalid-node" | "duplicate-skill" | "unknown-prerequisite" | "cyclic-prerequisites" | "duplicate-assessment" | "invalid-assessment";
  skillId?: string; relatedSkillId?: string; message: string;
};
export type LearnerPathEntry = {
  skillId: string; status: "ready" | "blocked"; unmetPrerequisiteSkillIds: string[];
  recommendation?: LearnerRecommendation;
};
export type LearnerSkillPath = {
  schemaVersion: "rander-skill-path/1.0"; entries: LearnerPathEntry[];
  recommendations: LearnerRecommendation[]; nextRecommendation: LearnerRecommendation | null; issues: LearnerPathIssue[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const masteredLevels = new Set(["proficient", "mastered"]);
const validLevels = new Set(["not-started", "emerging", "developing", "proficient", "mastered", "needs-review"]);

/** Builds an explainable prerequisite-aware plan; it never invents lessons or questions. */
export function buildLearnerSkillPath(rawNodes: unknown, rawAssessments: unknown, options: { now?: string | number } = {}): LearnerSkillPath {
  const issues: LearnerPathIssue[] = [];
  const empty = (): LearnerSkillPath => ({ schemaVersion: "rander-skill-path/1.0", entries: [], recommendations: [], nextRecommendation: null, issues });
  if (!Array.isArray(rawNodes) || !Array.isArray(rawAssessments)) {
    issues.push({ code: "invalid-node", message: "تتطلب خطة التعلم قائمة مهارات وتقييمات صالحة." }); return empty();
  }
  const nodes = new Map<string, SkillLearningNode>();
  const ambiguousNodes = new Set<string>();
  for (const raw of rawNodes) {
    if (!raw || typeof raw !== "object" || !isText((raw as SkillLearningNode).skillId) ||
        !Array.isArray((raw as SkillLearningNode).prerequisiteSkillIds) ||
        !(raw as SkillLearningNode).prerequisiteSkillIds.every(isText) ||
        !Array.isArray((raw as SkillLearningNode).sourceBlockIds) ||
        !(raw as SkillLearningNode).sourceBlockIds.every(isText)) {
      issues.push({ code: "invalid-node", message: "توجد مهارة في خريطة المنهج ببنية غير صالحة." }); continue;
    }
    const node = raw as SkillLearningNode;
    if (!node.sourceBlockIds.length || new Set(node.sourceBlockIds).size !== node.sourceBlockIds.length) {
      issues.push({ code: "invalid-node", skillId: node.skillId, message: "يجب أن تحتوي المهارة على مراجع كتل محتوى غير فارغة وغير مكررة." }); continue;
    }
    if (nodes.has(node.skillId)) {
      ambiguousNodes.add(node.skillId);
      issues.push({ code: "duplicate-skill", skillId: node.skillId, message: "معرّف المهارة مكرر؛ أُوقفت التوصيات لهذه المهارة حتى إصلاح الخريطة." }); continue;
    }
    nodes.set(node.skillId, node);
  }

  const assessmentMap = new Map<string, LearnerSkillAssessment>();
  const ambiguousAssessments = new Set<string>();
  for (const raw of rawAssessments) {
    if (!raw || typeof raw !== "object" || !isText((raw as LearnerSkillAssessment).skillId) ||
        !validLevels.has(String((raw as LearnerSkillAssessment).level))) {
      issues.push({ code: "invalid-assessment", message: "تم تجاهل تقييم مهارة غير صالح." }); continue;
    }
    const assessment = raw as LearnerSkillAssessment;
    if (assessmentMap.has(assessment.skillId)) {
      ambiguousAssessments.add(assessment.skillId);
      issues.push({ code: "duplicate-assessment", skillId: assessment.skillId, message: "يوجد أكثر من تقييم مشتق للمهارة نفسها؛ أُوقفت التوصيات حتى اختيار أحدث تقييم موثوق." });
    } else assessmentMap.set(assessment.skillId, assessment);
  }

  // Detect prerequisite cycles from the curriculum graph even when a node
  // is independently invalid for missing source evidence. Graph integrity
  // must not disappear merely because a separate evidence check failed.
  const rawGraph = new Map<string, string[]>();
  for (const raw of rawNodes) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<SkillLearningNode>;
    if (isText(item.skillId) && Array.isArray(item.prerequisiteSkillIds) &&
        item.prerequisiteSkillIds.every(isText) && !rawGraph.has(item.skillId)) {
      rawGraph.set(item.skillId, item.prerequisiteSkillIds);
    }
  }
  const rawColors = new Map<string, 0 | 1 | 2>();
  let rawCycle = false;
  for (const start of rawGraph.keys()) {
    if (rawColors.get(start) === 2) continue;
    rawColors.set(start, 1);
    const stack: Array<{ id: string; index: number }> = [{ id: start, index: 0 }];
    while (stack.length && !rawCycle) {
      const frame = stack[stack.length - 1];
      const deps = rawGraph.get(frame.id) ?? [];
      if (frame.index >= deps.length) {
        rawColors.set(frame.id, 2); stack.pop(); continue;
      }
      const dep = deps[frame.index++];
      if (!rawGraph.has(dep)) continue;
      const color = rawColors.get(dep) ?? 0;
      if (color === 1) { rawCycle = true; break; }
      if (color === 0) { rawColors.set(dep, 1); stack.push({ id: dep, index: 0 }); }
    }
    if (rawCycle) break;
  }
  if (rawCycle && !issues.some((item) => item.code === "cyclic-prerequisites")) {
    issues.push({ code: "cyclic-prerequisites",
      message: "توجد دائرة في متطلبات المهارات السابقة؛ أُوقفت التوصيات للمهارات المتأثرة." });
  }

  const unknownPrerequisiteNodes = new Set<string>();
  for (const node of nodes.values()) for (const prerequisite of node.prerequisiteSkillIds) {
    if (!nodes.has(prerequisite)) {
      unknownPrerequisiteNodes.add(node.skillId);
      issues.push({ code: "unknown-prerequisite", skillId: node.skillId, relatedSkillId: prerequisite,
        message: "المهارة تعتمد على متطلب سابق غير موجود في خريطة المنهج." });
    }
  }

  const visiting: string[] = [];
  const visited = new Set<string>();
  const cyclicSkills = new Set<string>();
  const visit = (skillId: string) => {
    const cycleAt = visiting.indexOf(skillId);
    if (cycleAt >= 0) {
      for (const member of visiting.slice(cycleAt)) cyclicSkills.add(member);
      issues.push({ code: "cyclic-prerequisites", skillId, relatedSkillId: visiting[visiting.length - 1],
        message: "توجد دائرة في متطلبات المهارات السابقة؛ أُوقفت التوصيات للمهارات المتأثرة." });
      return;
    }
    if (visited.has(skillId)) return;
    visiting.push(skillId);
    for (const prerequisite of nodes.get(skillId)?.prerequisiteSkillIds ?? []) if (nodes.has(prerequisite)) visit(prerequisite);
    visiting.pop(); visited.add(skillId);
  };
  for (const skillId of nodes.keys()) visit(skillId);

  const entries: LearnerPathEntry[] = [];
  const recommendations: LearnerRecommendation[] = [];
  for (const node of nodes.values()) {
    const unsafe = ambiguousNodes.has(node.skillId) || ambiguousAssessments.has(node.skillId) ||
      unknownPrerequisiteNodes.has(node.skillId) || cyclicSkills.has(node.skillId);
    const unmet = node.prerequisiteSkillIds.filter(id => {
      const assessment = assessmentMap.get(id);
      return !assessment || !masteredLevels.has(assessment.level) || ambiguousAssessments.has(id) ||
        ambiguousNodes.has(id) || cyclicSkills.has(id) || unknownPrerequisiteNodes.has(id);
    });
    if (unsafe || unmet.length) {
      const missing = unknownPrerequisiteNodes.has(node.skillId) ? node.prerequisiteSkillIds.filter(id => !nodes.has(id)) : [];
      entries.push({ skillId: node.skillId, status: "blocked", unmetPrerequisiteSkillIds: [...new Set([...unmet, ...missing])] });
      continue;
    }
    const assessment = assessmentMap.get(node.skillId);
    if (!assessment) { entries.push({ skillId: node.skillId, status: "ready", unmetPrerequisiteSkillIds: [] }); continue; }
    const recommendation = recommendLearnerNextAction(assessment, node.sourceBlockIds, options);
    entries.push({ skillId: node.skillId, status: "ready", unmetPrerequisiteSkillIds: [], recommendation });
    recommendations.push(recommendation);
  }
  const ranked = rankLearnerRecommendations(recommendations);
  return { schemaVersion: "rander-skill-path/1.0", entries, recommendations: ranked, nextRecommendation: ranked[0] ?? null, issues };
}
