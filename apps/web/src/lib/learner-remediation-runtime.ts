import { analyzeLearnerSkillGaps, type ApprovedSkillDependencyGraph, type SkillGapAnalysis } from "./skill-gap-diagnosis-engine";
import {
  createAdaptiveRemediationPlan,
  isAdaptiveRemediationPlanSafe,
  type ApprovedIndependentCheck,
  type ApprovedRemediationAsset,
  type AdaptiveRemediationPlan,
} from "./adaptive-remediation-plan-engine";
import type { LearnerSkillIntelligence } from "./learner-skill-intelligence";

export type LearnerRemediationRuntimeInput = {
  learnerId: string;
  learner: LearnerSkillIntelligence;
  graph: ApprovedSkillDependencyGraph;
  targetSkillIds: string[];
  assets: ApprovedRemediationAsset[];
  independentChecks: ApprovedIndependentCheck[];
  maxAssetsPerSkill?: number;
};

export type LearnerRemediationRuntimeResult = {
  schemaVersion: "learner-remediation-runtime/1.0";
  accepted: boolean;
  learnerId: string;
  analysis: SkillGapAnalysis | null;
  plan: AdaptiveRemediationPlan | null;
  issues: string[];
};

/**
 * Orchestrates curriculum skill-gap diagnosis into a source-verified remedial
 * sequence. It consumes trusted learner intelligence and owner-approved graph,
 * asset and independent-check registries; it never generates learning content.
 */
export function createLearnerRemediationRuntime(
  input: LearnerRemediationRuntimeInput,
): LearnerRemediationRuntimeResult {
  const learnerId = typeof input?.learnerId === "string" ? input.learnerId : "";
  const blocked = (message: string): LearnerRemediationRuntimeResult => ({
    schemaVersion: "learner-remediation-runtime/1.0",
    accepted: false,
    learnerId,
    analysis: null,
    plan: null,
    issues: [message],
  });
  if (!input || !learnerId.trim() || !input.learner ||
      input.learner.learnerId !== learnerId || !input.graph ||
      input.learner.contentScope !== input.graph.contentScope ||
      !Array.isArray(input.targetSkillIds) || !Array.isArray(input.assets) ||
      !Array.isArray(input.independentChecks)) {
    return blocked("هوية الطالب أو نطاق المحتوى أو سجلات الخطة العلاجية غير متطابقة.");
  }
  const analysis = analyzeLearnerSkillGaps({
    learner: input.learner,
    graph: input.graph,
    targetSkillIds: input.targetSkillIds,
  });
  if (analysis.summary.invalidGraph || analysis.issues.length > 0) {
    return {
      schemaVersion: "learner-remediation-runtime/1.0",
      accepted: false,
      learnerId,
      analysis,
      plan: null,
      issues: [...analysis.issues, "تعذر اعتماد تشخيص الفجوات؛ لم تُنشأ خطة علاجية."],
    };
  }
  const planInput = {
    learnerId,
    graph: input.graph,
    analysis,
    assets: input.assets,
    independentChecks: input.independentChecks,
    ...(input.maxAssetsPerSkill === undefined ? {} : { maxAssetsPerSkill: input.maxAssetsPerSkill }),
  };
  const plan = createAdaptiveRemediationPlan(planInput);
  if (plan.status === "blocked" || !isAdaptiveRemediationPlanSafe(plan, planInput)) {
    return {
      schemaVersion: "learner-remediation-runtime/1.0",
      accepted: false,
      learnerId,
      analysis,
      plan,
      issues: plan.issues.length ? plan.issues : ["تعذر التحقق من سلامة الخطة العلاجية."],
    };
  }
  return {
    schemaVersion: "learner-remediation-runtime/1.0",
    accepted: true,
    learnerId,
    analysis,
    plan,
    issues: [...analysis.issues, ...plan.issues],
  };
}

/** Rebuilds diagnosis and remediation from current trusted inputs before use. */
export function isLearnerRemediationRuntimeSafe(
  result: LearnerRemediationRuntimeResult,
  input: LearnerRemediationRuntimeInput,
): boolean {
  if (!result || result.schemaVersion !== "learner-remediation-runtime/1.0") return false;
  return JSON.stringify(result) === JSON.stringify(createLearnerRemediationRuntime(input));
}
