import {
  questionFingerprint,
  validateQuestionBankItem,
  type CognitiveDemand,
  type QuestionBankItem,
  type QuestionDifficulty,
  type QuestionInteraction,
} from "./question-bank";

export type AssessmentScope = Pick<QuestionBankItem,
  "subjectId" | "curriculumId" | "textbookEditionId" | "gradeId" | "lessonId">;

export type AssessmentCoverageTarget = { key: string; minimumItems: number };

export type AssessmentBlueprint = {
  schemaVersion: "rander-assessment-blueprint/1.0";
  id: string;
  scope: AssessmentScope;
  itemCount: number;
  skillCoverage: AssessmentCoverageTarget[];
  objectiveCoverage?: AssessmentCoverageTarget[];
  cognitiveDemandMinimums?: Partial<Record<CognitiveDemand, number>>;
  difficultyMinimums?: Partial<Record<QuestionDifficulty, number>>;
  interactionMinimums?: Partial<Record<QuestionInteraction, number>>;
  maxItemsPerSourceRef?: number;
  /** Minimum number of distinct source references represented in the assessment. */
  minimumDistinctSourceRefs?: number;
};

export type AssessmentBlueprintIssueCode =
  | "invalid-blueprint"
  | "invalid-coverage-target"
  | "duplicate-coverage-key"
  | "coverage-exceeds-item-count"
  | "invalid-source-diversity";

export type AssessmentBlueprintIssue = { code: AssessmentBlueprintIssueCode; detail: string };

export type AssessmentSelectionExclusions = {
  invalid: number;
  notApproved: number;
  outOfScope: number;
  duplicateId: number;
  duplicateFingerprint: number;
  sourceLimit: number;
};

export type AssessmentCoverageGap = { key: string; required: number; selected: number; missing: number };

export type AssessmentSelectionPlan = {
  schemaVersion: "rander-assessment-selection/1.0";
  blueprintId: string;
  status: "complete" | "partial";
  selectedItems: QuestionBankItem[];
  requestedCount: number;
  selectedCount: number;
  skillGaps: AssessmentCoverageGap[];
  objectiveGaps: AssessmentCoverageGap[];
  cognitiveDemandGaps: AssessmentCoverageGap[];
  difficultyGaps: AssessmentCoverageGap[];
  interactionGaps: AssessmentCoverageGap[];
  sourceDiversity: { minimum: number; actual: number; missing: number; distinctSourceRefs: string[] };
  exclusions: AssessmentSelectionExclusions;
  issues: AssessmentBlueprintIssue[];
  publishable: false;
};

const cognitiveDemands: CognitiveDemand[] = ["remember", "understand", "apply", "analyze", "evaluate", "create"];
const difficulties: QuestionDifficulty[] = ["introductory", "developing", "proficient", "advanced"];
const interactions: QuestionInteraction[] = ["choice", "numeric", "short-text", "essay", "drawing", "matching", "ordering"];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const validCount = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100;

function validScope(value: unknown): value is AssessmentScope {
  return isRecord(value) && ["subjectId", "curriculumId", "textbookEditionId", "gradeId", "lessonId"].every(
    (key) => isText(value[key]),
  );
}

function sameScope(item: QuestionBankItem, scope: AssessmentScope): boolean {
  return item.subjectId === scope.subjectId && item.curriculumId === scope.curriculumId &&
    item.textbookEditionId === scope.textbookEditionId && item.gradeId === scope.gradeId &&
    item.lessonId === scope.lessonId;
}

function readMinimums<K extends string>(
  value: unknown,
  allowed: K[],
  code: AssessmentBlueprintIssueCode,
  issues: AssessmentBlueprintIssue[],
): Partial<Record<K, number>> {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    issues.push({ code, detail: "توزيع التغطية يجب أن يكون كائناً صالحاً." });
    return {};
  }
  const output: Partial<Record<K, number>> = {};
  for (const [key, count] of Object.entries(value)) {
    if (!allowed.includes(key as K) || !validCount(count)) {
      issues.push({ code, detail: "يوجد نوع تغطية أو عدد غير صالح." });
      continue;
    }
    output[key as K] = count as number;
  }
  return output;
}

export function inspectAssessmentBlueprint(value: unknown): AssessmentBlueprintIssue[] {
  if (!isRecord(value) || value.schemaVersion !== "rander-assessment-blueprint/1.0" ||
      !isText(value.id) || !validScope(value.scope) ||
      !Number.isInteger(value.itemCount) || Number(value.itemCount) < 1 || Number(value.itemCount) > 100 ||
      !Array.isArray(value.skillCoverage) || value.skillCoverage.length === 0) {
    return [{ code: "invalid-blueprint", detail: "مخطط الاختبار أو نطاقه أو عدد أسئلته غير صالح." }];
  }
  const issues: AssessmentBlueprintIssue[] = [];
  const checkTargets = (raw: unknown, label: string) => {
    if (raw === undefined && label === "الأهداف") return;
    if (!Array.isArray(raw)) {
      issues.push({ code: "invalid-coverage-target", detail: "قائمة تغطية المهارات والأهداف غير صالحة." });
      return;
    }
    const seen = new Set<string>();
    for (const target of raw) {
      if (!isRecord(target) || !isText(target.key) || !Number.isInteger(target.minimumItems) ||
          Number(target.minimumItems) < 1 || Number(target.minimumItems) > Number(value.itemCount)) {
        issues.push({ code: "invalid-coverage-target", detail: "يجب أن يحتوي كل هدف تغطية على معرّف وعدد موجب." });
        continue;
      }
      if (seen.has(target.key)) issues.push({ code: "duplicate-coverage-key", detail: "مفتاح تغطية مكرر: " + target.key });
      seen.add(target.key);
    }
    const total = (raw as Array<Record<string, unknown>>)
      .reduce((sum, target) => sum + (validCount(target.minimumItems) ? target.minimumItems : 0), 0);
    if (total > Number(value.itemCount)) {
      issues.push({ code: "coverage-exceeds-item-count", detail: "مجموع الحد الأدنى لتغطية " + label + " يتجاوز عدد أسئلة الاختبار." });
    }
  };
  checkTargets(value.skillCoverage, "المهارات");
  checkTargets(value.objectiveCoverage, "الأهداف");
  for (const [raw, allowed] of [
    [value.cognitiveDemandMinimums, cognitiveDemands],
    [value.difficultyMinimums, difficulties],
    [value.interactionMinimums, interactions],
  ] as const) {
    const minimums = readMinimums(raw, [...allowed], "invalid-coverage-target", issues);
    if (Object.values(minimums).reduce((sum, count) => sum + (count ?? 0), 0) > Number(value.itemCount)) {
      issues.push({ code: "coverage-exceeds-item-count", detail: "مجموع الحد الأدنى لأحد أبعاد الاختبار يتجاوز عدد الأسئلة." });
    }
  }
  if (value.maxItemsPerSourceRef !== undefined &&
      (!Number.isInteger(value.maxItemsPerSourceRef) || Number(value.maxItemsPerSourceRef) < 1 ||
       Number(value.maxItemsPerSourceRef) > 10)) {
    issues.push({ code: "invalid-blueprint", detail: "حد تكرار المصدر يجب أن يكون بين 1 و10." });
  }
  if (value.minimumDistinctSourceRefs !== undefined &&
      (!Number.isInteger(value.minimumDistinctSourceRefs) ||
       Number(value.minimumDistinctSourceRefs) < 1 ||
       Number(value.minimumDistinctSourceRefs) > Number(value.itemCount))) {
    issues.push({ code: "invalid-source-diversity", detail: "الحد الأدنى للمصادر المختلفة يجب أن يكون بين 1 وعدد أسئلة الاختبار." });
  }
  return issues;
}

function targetGaps(targets: AssessmentCoverageTarget[], selected: QuestionBankItem[], field: "skillIds" | "learningObjectiveIds"): AssessmentCoverageGap[] {
  return targets.map((target) => {
    const count = selected.filter((item) => item[field].includes(target.key)).length;
    return { key: target.key, required: target.minimumItems, selected: count, missing: Math.max(0, target.minimumItems - count) };
  });
}

function dimensionGaps<K extends string>(
  minimums: Partial<Record<K, number>>,
  selected: QuestionBankItem[],
  field: "cognitiveDemand" | "difficulty" | "interaction",
): AssessmentCoverageGap[] {
  return (Object.entries(minimums) as [K, number][]).map(([key, required]) => {
    const count = selected.filter((item) => item[field] === key).length;
    return { key, required: required ?? 0, selected: count, missing: Math.max(0, (required ?? 0) - count) };
  });
}

function totalMissing(groups: AssessmentCoverageGap[][]): number {
  return groups.flat().reduce((sum, gap) => sum + gap.missing, 0);
}

/**
 * Selects a balanced assessment from approved bank items only. It never
 * rewrites questions or creates answer keys, distractors, or source material.
 */
export function buildAssessmentFromBlueprint(
  blueprint: AssessmentBlueprint,
  bankItems: unknown[],
): AssessmentSelectionPlan {
  const issues = inspectAssessmentBlueprint(blueprint);
  const exclusions: AssessmentSelectionExclusions = {
    invalid: 0, notApproved: 0, outOfScope: 0, duplicateId: 0, duplicateFingerprint: 0, sourceLimit: 0,
  };
  const emptyPlan = (selectedItems: QuestionBankItem[] = []): AssessmentSelectionPlan => ({
    schemaVersion: "rander-assessment-selection/1.0",
    blueprintId: isText(blueprint?.id) ? blueprint.id : "*",
    status: "partial",
    selectedItems,
    requestedCount: Number.isInteger(blueprint?.itemCount) ? blueprint.itemCount : 0,
    selectedCount: selectedItems.length,
    skillGaps: [], objectiveGaps: [], cognitiveDemandGaps: [], difficultyGaps: [], interactionGaps: [],
    sourceDiversity: { minimum: 1, actual: 0, missing: 1, distinctSourceRefs: [] },
    exclusions, issues, publishable: false,
  });
  if (issues.length) return emptyPlan();

  const skillTargets = blueprint.skillCoverage;
  const objectiveTargets = blueprint.objectiveCoverage ?? [];
  const cognitiveTargets = readMinimums(blueprint.cognitiveDemandMinimums, cognitiveDemands, "invalid-coverage-target", []);
  const difficultyTargets = readMinimums(blueprint.difficultyMinimums, difficulties, "invalid-coverage-target", []);
  const interactionTargets = readMinimums(blueprint.interactionMinimums, interactions, "invalid-coverage-target", []);
  const ids = new Set<string>();
  const fingerprints = new Set<string>();
  const eligible: QuestionBankItem[] = [];

  for (const raw of bankItems) {
    if (!validateQuestionBankItem(raw)) {
      exclusions.invalid++;
      continue;
    }
    const item = raw;
    if (item.lifecycle !== "approved") { exclusions.notApproved++; continue; }
    if (!sameScope(item, blueprint.scope)) { exclusions.outOfScope++; continue; }
    if (ids.has(item.id)) { exclusions.duplicateId++; continue; }
    ids.add(item.id);
    const fingerprint = questionFingerprint(item);
    if (fingerprints.has(fingerprint)) { exclusions.duplicateFingerprint++; continue; }
    fingerprints.add(fingerprint);
    eligible.push(item);
  }

  const selected: QuestionBankItem[] = [];
  const sourceUse = new Map<string, number>();
  const maxPerSource = blueprint.maxItemsPerSourceRef ?? 2;
  const remaining = [...eligible];

  const gaps = () => ({
    skill: targetGaps(skillTargets, selected, "skillIds"),
    objective: targetGaps(objectiveTargets, selected, "learningObjectiveIds"),
    cognitive: dimensionGaps(cognitiveTargets, selected, "cognitiveDemand"),
    difficulty: dimensionGaps(difficultyTargets, selected, "difficulty"),
    interaction: dimensionGaps(interactionTargets, selected, "interaction"),
  });

  while (selected.length < blueprint.itemCount && remaining.length) {
    const current = gaps();
    let bestIndex = -1;
    let bestScore = -1;
    for (let index = 0; index < remaining.length; index++) {
      const item = remaining[index];
      if (item.sourceRefs.some((ref) => (sourceUse.get(ref) ?? 0) >= maxPerSource)) {
        continue;
      }
      let score = 0;
      const newSourceRefs = new Set(item.sourceRefs.filter((ref) => !sourceUse.has(ref)));
      // Source diversity is a secondary objective: required skill/objective
      // coverage remains more important, but equivalent candidates prefer
      // bringing evidence from a new page or section.
      score += newSourceRefs.size * 5;
      for (const gap of current.skill) if (gap.missing && item.skillIds.includes(gap.key)) score += 100;
      for (const gap of current.objective) if (gap.missing && item.learningObjectiveIds.includes(gap.key)) score += 60;
      for (const gap of current.cognitive) if (gap.missing && item.cognitiveDemand === gap.key) score += 30;
      for (const gap of current.difficulty) if (gap.missing && item.difficulty === gap.key) score += 20;
      for (const gap of current.interaction) if (gap.missing && item.interaction === gap.key) score += 10;
      if (score === 0) score = 1;
      if (score > bestScore || (score === bestScore && item.id.localeCompare(remaining[bestIndex]?.id ?? "") < 0)) {
        bestScore = score;
        bestIndex = index;
      }
    }
    if (bestIndex < 0) {
      exclusions.sourceLimit += remaining.length;
      break;
    }
    const [chosen] = remaining.splice(bestIndex, 1);
    selected.push(chosen);
    for (const ref of new Set(chosen.sourceRefs)) sourceUse.set(ref, (sourceUse.get(ref) ?? 0) + 1);
  }

  const finalGaps = gaps();
  const allGaps = [finalGaps.skill, finalGaps.objective, finalGaps.cognitive, finalGaps.difficulty, finalGaps.interaction];
  const distinctSourceRefs = [...new Set(selected.flatMap((item) => item.sourceRefs))].sort();
  const minimumDistinctSourceRefs = blueprint.minimumDistinctSourceRefs ?? 1;
  const sourceDiversity = {
    minimum: minimumDistinctSourceRefs,
    actual: distinctSourceRefs.length,
    missing: Math.max(0, minimumDistinctSourceRefs - distinctSourceRefs.length),
    distinctSourceRefs,
  };
  const complete = selected.length === blueprint.itemCount && totalMissing(allGaps) === 0 &&
    sourceDiversity.missing === 0;
  return {
    schemaVersion: "rander-assessment-selection/1.0",
    blueprintId: blueprint.id,
    status: complete ? "complete" : "partial",
    selectedItems: selected,
    requestedCount: blueprint.itemCount,
    selectedCount: selected.length,
    skillGaps: finalGaps.skill,
    objectiveGaps: finalGaps.objective,
    cognitiveDemandGaps: finalGaps.cognitive,
    difficultyGaps: finalGaps.difficulty,
    interactionGaps: finalGaps.interaction,
    sourceDiversity,
    exclusions,
    issues: [],
    publishable: false,
  };
}
