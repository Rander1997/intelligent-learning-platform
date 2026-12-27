import type { LearningBlock, UniversalLesson } from "./learning-content";

/**
 * Converts already-authored lesson blocks into a teachable scene order.
 *
 * This planner is deliberately non-generative: it never writes explanations,
 * examples, exercises, labels or answers. Every scene points back to one or
 * more existing lesson block IDs, and every displayed claim remains owned by
 * the original block and its citations.
 */

export type TeachingSceneKind =
  | "orientation"
  | "concept-explanation"
  | "vocabulary"
  | "formula-walkthrough"
  | "worked-example"
  | "experiment"
  | "timeline-exploration"
  | "map-exploration"
  | "diagram-exploration"
  | "table-comparison"
  | "practice"
  | "media-context"
  | "source-analysis"
  | "authored-activity";

export type TeachingSceneTransition =
  | "direct"
  | "explain-then-show"
  | "show-then-explain"
  | "step-by-step"
  | "practice-handoff";

export type TeachingScenePlan = {
  id: string;
  kind: TeachingSceneKind;
  title: string;
  sourceBlockIds: string[];
  citationKeys: string[];
  transition: TeachingSceneTransition;
  /** A pacing suggestion only; it is not a measured reading-time prediction. */
  suggestedDurationMs: number;
  requiresLearnerAction: boolean;
};

export type LessonStoryboardPlan = {
  schemaVersion: "lesson-storyboard/1.0";
  lessonId: string;
  scenes: TeachingScenePlan[];
  sourceBlockCount: number;
  coveredBlockCount: number;
  issues: Array<{ code: string; message: string; blockId?: string }>;
};

const DURATIONS: Record<TeachingSceneKind, number> = {
  orientation: 5000,
  "concept-explanation": 18000,
  vocabulary: 10000,
  "formula-walkthrough": 18000,
  "worked-example": 26000,
  experiment: 30000,
  "timeline-exploration": 18000,
  "map-exploration": 18000,
  "diagram-exploration": 22000,
  "table-comparison": 16000,
  practice: 25000,
  "media-context": 14000,
  "source-analysis": 24000,
  "authored-activity": 18000,
};

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function blockTitle(block: LearningBlock, index: number): string {
  switch (block.type) {
    case "explanation": return clean(block.title) || `شرح الفكرة ${index + 1}`;
    case "vocabulary": return clean(block.term);
    case "formula": return "فهم الصيغة";
    case "worked-example": return "مثال محلول من الدرس";
    case "experiment": return clean(block.objective) || "خطوات التجربة";
    case "timeline": return "تسلسل الأحداث";
    case "map": return clean(block.title) || "استكشاف الخريطة";
    case "diagram": return clean(block.title) || "استكشاف الرسم";
    case "table": return "مقارنة بيانات الدرس";
    case "exercise": return "تدريب من الكتاب";
    case "media": return clean(block.caption) || "المادة المرئية المرتبطة بالدرس";
    case "source-analysis": return "تحليل المصدر";
    case "custom": return "نشاط تعليمي معتمد";
  }
}

function sceneKind(block: LearningBlock): TeachingSceneKind {
  switch (block.type) {
    case "explanation": return "concept-explanation";
    case "vocabulary": return "vocabulary";
    case "formula": return "formula-walkthrough";
    case "worked-example": return "worked-example";
    case "experiment": return "experiment";
    case "timeline": return "timeline-exploration";
    case "map": return "map-exploration";
    case "diagram": return "diagram-exploration";
    case "table": return "table-comparison";
    case "exercise": return "practice";
    case "media": return "media-context";
    case "source-analysis": return "source-analysis";
    case "custom": return "authored-activity";
  }
}

function transitionFor(kind: TeachingSceneKind, previous?: TeachingSceneKind): TeachingSceneTransition {
  if (kind === "practice") return "practice-handoff";
  if (kind === "worked-example" || kind === "formula-walkthrough" || kind === "experiment") return "step-by-step";
  if (kind === "diagram-exploration" || kind === "map-exploration" || kind === "timeline-exploration") return "explain-then-show";
  if (previous === "diagram-exploration" || previous === "map-exploration" || previous === "timeline-exploration") return "show-then-explain";
  return "direct";
}

function citationKeys(block: LearningBlock): string[] {
  return (Array.isArray(block.citations) ? block.citations : []).map((citation) => {
    const page = Number.isInteger(citation.pageNumber) ? `p${citation.pageNumber}` : clean(citation.section);
    return `${clean(citation.sourceId)}:${page}`;
  }).filter((key) => key !== ":");
}

/**
 * Creates a deterministic scene outline from an approved lesson's existing
 * blocks. Drafts are allowed for authoring preview, but this function never
 * changes lesson status and does not imply publication readiness.
 */
export function createLessonStoryboardPlan(lesson: UniversalLesson): LessonStoryboardPlan {
  const issues: LessonStoryboardPlan["issues"] = [];
  if (!isRecord(lesson) || lesson.schemaVersion !== "universal-lesson/1.0" ||
      !clean(lesson.id) || !Array.isArray(lesson.blocks) || lesson.blocks.length === 0) {
    return {
      schemaVersion: "lesson-storyboard/1.0",
      lessonId: isRecord(lesson) ? clean(lesson.id) : "",
      scenes: [],
      sourceBlockCount: 0,
      coveredBlockCount: 0,
      issues: [{ code: "invalid-lesson", message: "لا يمكن إعداد تسلسل تعليمي من درس غير صالح أو بلا كتل محتوى." }],
    };
  }

  const seen = new Set<string>();
  const scenes: TeachingScenePlan[] = [];
  lesson.blocks.forEach((rawBlock, index) => {
    if (!isRecord(rawBlock) || !clean(rawBlock.id) || !Array.isArray(rawBlock.citations)) {
      issues.push({ code: "invalid-source-block", message: "كتلة المحتوى تفتقر إلى معرّف أو مراجع صالحة." });
      return;
    }
    const block = rawBlock as LearningBlock;
    if (seen.has(block.id)) {
      issues.push({ code: "duplicate-source-block", message: "لا يمكن ربط المشهد بكتلة ذات معرّف مكرر.", blockId: block.id });
      return;
    }
    seen.add(block.id);
    if (block.citations.length === 0) {
      issues.push({ code: "source-citation-missing", message: "الكتلة بلا مرجع؛ أُدرجت في المخطط لكنها لا تجتاز اعتماد المحتوى.", blockId: block.id });
    }
    const kind = sceneKind(block);
    const previous = scenes.length ? scenes[scenes.length - 1].kind : undefined;
    scenes.push({
      id: `scene:${block.id}`,
      kind,
      title: blockTitle(block, index),
      sourceBlockIds: [block.id],
      citationKeys: citationKeys(block),
      transition: transitionFor(kind, previous),
      suggestedDurationMs: DURATIONS[kind],
      requiresLearnerAction: block.type === "exercise" || block.type === "source-analysis",
    });
  });

  const firstExplanatory = scenes.find((scene) => scene.kind === "concept-explanation");
  if (firstExplanatory) {
    scenes.unshift({
      id: `orientation:${lesson.id}`,
      kind: "orientation",
      title: clean(lesson.title) || "مقدمة الدرس",
      sourceBlockIds: [...firstExplanatory.sourceBlockIds],
      citationKeys: [...firstExplanatory.citationKeys],
      transition: "direct",
      suggestedDurationMs: DURATIONS.orientation,
      requiresLearnerAction: false,
    });
  }

  return {
    schemaVersion: "lesson-storyboard/1.0",
    lessonId: lesson.id,
    scenes,
    sourceBlockCount: lesson.blocks.length,
    coveredBlockCount: seen.size,
    issues,
  };
}

/**
 * A plan is ready only when its scene registry is internally consistent.
 * Orientation may intentionally reference the first explanatory block a
 * second time; every authored block must otherwise appear exactly once.
 */
export function isLessonStoryboardReady(plan: LessonStoryboardPlan): boolean {
  if (!isRecord(plan) || plan.schemaVersion !== "lesson-storyboard/1.0" ||
      !clean(plan.lessonId) || plan.lessonId.length > 200 ||
      !Array.isArray(plan.scenes) || plan.scenes.length === 0 ||
      !Number.isSafeInteger(plan.sourceBlockCount) || plan.sourceBlockCount <= 0 ||
      plan.sourceBlockCount > 1000 ||
      plan.scenes.length > plan.sourceBlockCount + 1 ||
      !Number.isSafeInteger(plan.coveredBlockCount) ||
      plan.coveredBlockCount !== plan.sourceBlockCount ||
      !Array.isArray(plan.issues) || plan.issues.length !== 0) return false;

  const sceneIds = new Set<string>();
  const authoredBlockIds = new Set<string>();
  let orientationCount = 0;
  let previousKind: TeachingSceneKind | undefined;
  for (let index = 0; index < plan.scenes.length; index += 1) {
    const rawScene = plan.scenes[index];
    if (!isRecord(rawScene) || !clean(rawScene.id) || rawScene.id.length > 240 ||
        sceneIds.has(rawScene.id) || !clean(rawScene.title) || rawScene.title.length > 300 ||
        !Array.isArray(rawScene.sourceBlockIds) || rawScene.sourceBlockIds.length !== 1 ||
        !clean(rawScene.sourceBlockIds[0]) || rawScene.sourceBlockIds[0].length > 200 ||
        !Array.isArray(rawScene.citationKeys) || rawScene.citationKeys.length === 0 ||
        rawScene.citationKeys.length > 100 ||
        !rawScene.citationKeys.every((key) => clean(key) && key.length <= 300) ||
        new Set(rawScene.citationKeys).size !== rawScene.citationKeys.length ||
        !Object.prototype.hasOwnProperty.call(DURATIONS, String(rawScene.kind)) ||
        rawScene.suggestedDurationMs !== DURATIONS[rawScene.kind as TeachingSceneKind] ||
        typeof rawScene.requiresLearnerAction !== "boolean" ||
        !["direct", "explain-then-show", "show-then-explain", "step-by-step", "practice-handoff"].includes(String(rawScene.transition))) {
      return false;
    }
    sceneIds.add(rawScene.id);
    const blockId = rawScene.sourceBlockIds[0] as string;
    if (rawScene.kind === "orientation") {
      orientationCount += 1;
      if (index !== 0 || rawScene.id !== `orientation:${plan.lessonId}` ||
          orientationCount > 1 || rawScene.requiresLearnerAction ||
          rawScene.transition !== "direct") return false;
      previousKind = rawScene.kind as TeachingSceneKind;
      continue;
    }
    if (rawScene.id !== `scene:${blockId}` || authoredBlockIds.has(blockId)) return false;
    const kind = rawScene.kind as TeachingSceneKind;
    const requiresAction = kind === "practice" || kind === "source-analysis";
    if (rawScene.requiresLearnerAction !== requiresAction ||
        rawScene.transition !== transitionFor(kind, previousKind === "orientation" ? undefined : previousKind)) return false;
    authoredBlockIds.add(blockId);
    previousKind = kind;
  }
  const orientation = plan.scenes[0]?.kind === "orientation" ? plan.scenes[0] : undefined;
  if (orientation && !authoredBlockIds.has(orientation.sourceBlockIds[0] as string)) return false;
  return authoredBlockIds.size === plan.sourceBlockCount;
}
