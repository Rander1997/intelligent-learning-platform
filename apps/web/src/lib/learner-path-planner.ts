import type { LearnerSkillAssessment, LearnerRecommendation } from "./learner-skill-model";
import { rankLearnerRecommendations, recommendLearnerNextAction } from "./learner-skill-model";

export type SkillLearningNode = {
  skillId: string;
  prerequisiteSkillIds: string[];
  sourceBlockIds: string[];
};
export type LearnerPathIssue = {
  code: "invalid-node" | "duplicate-skill" | "unknown-prerequisite" | "cyclic-prerequisites" | "duplicate-assessment";
  skillId?: string;
  relatedSkillId?: string;
  message: string;
};
export type LearnerPathEntry = {
  skillId: string;
  status: "ready" | "blocked";
  unmetPrerequisiteSkillIds: string[];
  recommendation?: LearnerRecommendation;
};
export type LearnerSkillPath = {
  schemaVersion: "rander-skill-path/1.0";
  entries: LearnerPathEntry[];
  recommendations: LearnerRecommendation[];
  nextRecommendation: LearnerRecommendation | null;
  issues: LearnerPathIssue[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const masteredLevels = new Set(["proficient", "mastered"]);

/** Builds an explainable prerequisite-aware plan; it never invents lessons or questions. */
export function buildLearnerSkillPath(
  rawNodes: unknown,
  rawAssessments: unknown,
  options: { now?: string | number } = {},
): LearnerSkillPath {
  const issues: LearnerPathIssue[] = [];
  if (!Array.isArray(rawNodes) || !Array.isArray(rawAssessments)) {
    return { schemaVersion: "rander-skill-path/1.0", entries: [], recommendations: [], nextRecommendation: null,
      issues: [{ code: "invalid-node", message: "تتطلب خطة التعلم قائمة مهارات وتقييمات صالحة." }] };
  }
  const nodes = new Map<string, SkillLearningNode>();
  for (const raw of rawNodes) {
    if (!raw || typeof raw !== "object" || !isText((raw as SkillLearningNode).skillId) ||
        !Array.isArray((raw as SkillLearningNode).prerequisiteSkillIds) ||
        !(raw as SkillLearningNode).prerequisiteSkillIds.every(isText) ||
        !Array.isArray((raw as SkillLearningNode).sourceBlockIds) ||
        !(raw as SkillLearningNode).sourceBlockIds.every(isText)) {
      issues.push({ code: "invalid-node", message: "توجد مهارة في خريطة المنهج ببنية غير صالحة." });
      continue;
    }
    const node = raw as SkillLearningNode;
    if (nodes.has(node.skillId)) { issues.push({ code: "duplicate-skill", skillId: node.skillId, message: "معرّف المهارة مكرر في خريطة المتطلبات السابقة." }); continue; }
    nodes.set(node.skillId, node);
  }
  const assessmentMap = new Map<string, LearnerSkillAssessment>();
  for (const raw of rawAssessments) {
    if (!raw || typeof raw !== "object" || !isText((raw as LearnerSkillAssessment).skillId)) continue;
    const assessment = raw as LearnerSkillAssessment;
    if (assessmentMap.has(assessment.skillId)) issues.push({ code: "duplicate-assessment", skillId: assessment.skillId, message: "يوجد أكثر من تقييم مشتق للمهارة نفسها؛ يجب اختيار أحدث تقييم موثوق." });
    else assessmentMap.set(assessment.skillId, assessment);
  }
  for (const node of nodes.values()) {
    for (const prerequisite of node.prerequisiteSkillIds) {
      if (!nodes.has(prerequisite)) issues.push({ code: "unknown-prerequisite", skillId: node.skillId, relatedSkillId: prerequisite,
        message: "المهارة تعتمد على متطلب سابق غير موجود في خريطة المنهج." });
    }
  }

  const visiting = new Set<string>(), visited = new Set<string>();
  const visit = (skillId: string, trail: string[]) => {
    if (visiting.has(skillId)) {
      issues.push({ code: "cyclic-prerequisites", skillId, relatedSkillId: trail[trail.length - 1],
        message: "توجد دائرة في متطلبات المهارات السابقة؛ لا يمكن ترتيب هذا المسار بأمان." });
      return;
    }
    if (visited.has(skillId)) return;
    visiting.add(skillId);
    for (const prerequisite of nodes.get(skillId)?.prerequisiteSkillIds ?? []) if (nodes.has(prerequisite)) visit(prerequisite, [...trail, skillId]);
    visiting.delete(skillId); visited.add(skillId);
  };
  for (const skillId of nodes.keys()) visit(skillId, []);

  const entries: LearnerPathEntry[] = [];
  const recommendations: LearnerRecommendation[] = [];
  for (const node of nodes.values()) {
    const unmet = node.prerequisiteSkillIds.filter(id => {
      const assessment = assessmentMap.get(id);
      return !assessment || !masteredLevels.has(assessment.level);
    });
    if (unmet.length) {
      entries.push({ skillId: node.skillId, status: "blocked", unmetPrerequisiteSkillIds: unmet });
      continue;
    }
    const assessment = assessmentMap.get(node.skillId);
    if (!assessment) {
      entries.push({ skillId: node.skillId, status: "ready", unmetPrerequisiteSkillIds: [] });
      continue;
    }
    const recommendation = recommendLearnerNextAction(assessment, node.sourceBlockIds, options);
    entries.push({ skillId: node.skillId, status: "ready", unmetPrerequisiteSkillIds: [], recommendation });
    recommendations.push(recommendation);
  }
  const ranked = rankLearnerRecommendations(recommendations);
  return {
    schemaVersion: "rander-skill-path/1.0",
    entries,
    recommendations: ranked,
    nextRecommendation: ranked[0] ?? null,
    issues,
  };
}
