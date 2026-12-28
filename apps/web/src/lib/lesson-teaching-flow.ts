import type { UniversalLesson } from "./learning-content";
import type { LessonPresentation } from "./lesson-presentation-engine";

/**
 * Editorial quality gate for the teaching narrative layered over a timed
 * presentation. It checks structural alignment only; it cannot prove that
 * the explanation is true, clear, or entailed by the cited textbook.
 */
export type TeachingBeatKind =
  | "orientation"
  | "explanation"
  | "worked-example"
  | "visual-demonstration"
  | "guided-practice"
  | "knowledge-check"
  | "recap";

export type TeachingFlowBeat = {
  id: string;
  sceneId: string;
  kind: TeachingBeatKind;
  sourceBlockIds: string[];
  /** Zero-based indexes into UniversalLesson.learningObjectives. */
  objectiveIndexes: number[];
};

export type LessonTeachingFlow = {
  schemaVersion: "rander-teaching-flow/1.0";
  lessonId: string;
  beats: TeachingFlowBeat[];
};

export type TeachingFlowIssueCode =
  | "invalid-input"
  | "lesson-mismatch"
  | "invalid-presentation"
  | "empty-flow"
  | "duplicate-beat-id"
  | "duplicate-scene-assignment"
  | "unknown-scene"
  | "unassigned-scene"
  | "unknown-source-block"
  | "duplicate-source-block"
  | "visual-source-outside-beat"
  | "invalid-visual-evidence"
  | "invalid-objective-index"
  | "duplicate-objective-index"
  | "uncovered-objective"
  | "visual-beat-without-visual"
  | "example-beat-without-example-source"
  | "practice-beat-without-exercise-source"
  | "recap-not-last";

export type TeachingFlowIssue = {
  code: TeachingFlowIssueCode;
  message: string;
  beatId?: string;
  sceneId?: string;
  sourceBlockId?: string;
  objectiveIndex?: number;
};

export type LessonTeachingFlowReport = {
  schemaVersion: "rander-teaching-flow-report/1.0";
  lessonId: string;
  beatCount: number;
  sceneCoverage: number;
  objectiveCoverage: number;
  readyForTeacherReview: boolean;
  publishable: false;
  issues: TeachingFlowIssue[];
  warnings: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const KINDS: TeachingBeatKind[] = [
  "orientation", "explanation", "worked-example", "visual-demonstration",
  "guided-practice", "knowledge-check", "recap",
];

function failed(lessonId: string, code: TeachingFlowIssueCode, message: string): LessonTeachingFlowReport {
  return {
    schemaVersion: "rander-teaching-flow-report/1.0",
    lessonId,
    beatCount: 0,
    sceneCoverage: 0,
    objectiveCoverage: 0,
    readyForTeacherReview: false,
    publishable: false,
    issues: [{ code, message }],
    warnings: [],
  };
}

/**
 * Checks that every scene has an editorial teaching purpose, every beat cites
 * real lesson blocks, visuals stay within that beat's evidence, and all
 * declared learning objectives are deliberately addressed.
 *
 * This report is never a publication authorization. Run the source-grounding,
 * presentation, and human-review gates independently as well.
 */
export function inspectLessonTeachingFlow(
  lesson: UniversalLesson,
  presentation: LessonPresentation,
  flow: unknown,
): LessonTeachingFlowReport {
  if (!isRecord(lesson) || !isText(lesson.id) || !Array.isArray(lesson.blocks) ||
      !Array.isArray(lesson.learningObjectives) || !isRecord(presentation)) {
    return failed("", "invalid-input", "بيانات الدرس أو العرض أو أهداف التعلم غير صالحة.");
  }
  if (presentation.lessonId !== lesson.id) {
    return failed(lesson.id, "lesson-mismatch", "خطة التدريس والعرض لا ينتميان إلى الدرس نفسه.");
  }
  if (!Array.isArray(presentation.scenes) || presentation.scenes.length === 0 ||
      !presentation.scenes.every((scene) => isRecord(scene) && isText(scene.id) && Array.isArray(scene.visuals))) {
    return failed(lesson.id, "invalid-presentation", "يجب توفير مشاهد عرض صالحة قبل تدقيق التسلسل التعليمي.");
  }
  if (!isRecord(flow) || flow.schemaVersion !== "rander-teaching-flow/1.0" ||
      flow.lessonId !== lesson.id || !Array.isArray(flow.beats) ||
      flow.beats.length === 0 || flow.beats.length > 500) {
    return failed(lesson.id, "empty-flow", "خطة التدريس فارغة أو لا تطابق مخطط الإصدار المعتمد.");
  }

  const issues: TeachingFlowIssue[] = [];
  const warnings: string[] = [];
  const sceneMap = new Map<string, Record<string, unknown>>();
  for (const scene of presentation.scenes) {
    const id = String((scene as Record<string, unknown>).id);
    if (sceneMap.has(id)) {
      issues.push({ code: "invalid-presentation", sceneId: id, message: "معرّف المشهد مكرر في العرض." });
    } else sceneMap.set(id, scene as Record<string, unknown>);
  }
  const blockGroups = new Map<string, Array<Record<string, unknown>>>();
  for (const block of lesson.blocks) {
    if (!isRecord(block) || !isText(block.id)) continue;
    const group = blockGroups.get(block.id) ?? [];
    group.push(block);
    blockGroups.set(block.id, group);
  }
  const objectiveCount = lesson.learningObjectives.length;
  const beatIds = new Set<string>();
  const assignedScenes = new Set<string>();
  const coveredObjectives = new Set<number>();
  const orderedKinds: TeachingBeatKind[] = [];

  for (const raw of flow.beats) {
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.sceneId) ||
        !KINDS.includes(raw.kind as TeachingBeatKind) ||
        !Array.isArray(raw.sourceBlockIds) || raw.sourceBlockIds.length === 0 ||
        !raw.sourceBlockIds.every(isText) ||
        !Array.isArray(raw.objectiveIndexes) ||
        !raw.objectiveIndexes.every((index) => Number.isInteger(index))) {
      issues.push({ code: "invalid-input", message: "توجد فقرة تدريسية تفتقد الهوية أو النوع أو مصادر الدرس أو أهدافه." });
      continue;
    }
    const beat = raw as unknown as TeachingFlowBeat;
    if (beatIds.has(beat.id)) issues.push({ code: "duplicate-beat-id", beatId: beat.id, message: "معرّف الفقرة التدريسية مكرر." });
    beatIds.add(beat.id);
    if (assignedScenes.has(beat.sceneId)) {
      issues.push({ code: "duplicate-scene-assignment", beatId: beat.id, sceneId: beat.sceneId, message: "المشهد مرتبط بأكثر من فقرة تدريسية." });
    }
    assignedScenes.add(beat.sceneId);
    const scene = sceneMap.get(beat.sceneId);
    if (!scene) {
      issues.push({ code: "unknown-scene", beatId: beat.id, sceneId: beat.sceneId, message: "الفقرة تشير إلى مشهد غير موجود." });
      continue;
    }
    orderedKinds.push(beat.kind);
    const sourceIds = new Set<string>();
    for (const sourceId of beat.sourceBlockIds) {
      if (sourceIds.has(sourceId)) {
        issues.push({ code: "duplicate-source-block", beatId: beat.id, sourceBlockId: sourceId, message: "مرجع كتلة المصدر مكرر داخل الفقرة." });
      }
      sourceIds.add(sourceId);
      if ((blockGroups.get(sourceId) ?? []).length !== 1) {
        issues.push({ code: "unknown-source-block", beatId: beat.id, sourceBlockId: sourceId, message: "مصدر الفقرة غير موجود أو معرّف المصدر غير فريد في الدرس." });
      }
    }
    const visualIds = new Set<string>();
    for (const visual of scene.visuals as unknown[]) {
      if (!isRecord(visual) || !isText(visual.id) || visualIds.has(visual.id) ||
          !Array.isArray(visual.sourceBlockIds) || visual.sourceBlockIds.length === 0 ||
          !visual.sourceBlockIds.every(isText) ||
          new Set(visual.sourceBlockIds).size !== visual.sourceBlockIds.length) {
        issues.push({ code: "invalid-visual-evidence", beatId: beat.id, sceneId: beat.sceneId,
          message: "العنصر المرئي يفتقد معرّفاً فريداً أو مراجع مصدر صالحة وغير مكررة." });
        continue;
      }
      visualIds.add(visual.id);
      for (const sourceId of visual.sourceBlockIds as string[]) {
        if (!sourceIds.has(sourceId)) {
          issues.push({ code: "visual-source-outside-beat", beatId: beat.id, sceneId: beat.sceneId, sourceBlockId: sourceId, message: "العنصر المرئي يستند إلى مصدر خارج الفقرة التعليمية الحالية." });
        }
      }
    }
    const sourceBlocks = beat.sourceBlockIds.flatMap((id) => blockGroups.get(id) ?? []);
    const sourceTypes = new Set(sourceBlocks.map((block) => block.type));
    if (beat.kind === "visual-demonstration" && (scene.visuals as unknown[]).length === 0) {
      issues.push({ code: "visual-beat-without-visual", beatId: beat.id, sceneId: beat.sceneId, message: "فقرة العرض المرئي لا تحتوي عنصراً بصرياً." });
    }
    if (beat.kind === "worked-example" && !sourceTypes.has("worked-example") && !sourceTypes.has("experiment")) {
      issues.push({ code: "example-beat-without-example-source", beatId: beat.id, message: "مثال محلول يجب أن يرتبط بمثال أو تجربة موثقة في الدرس." });
    }
    if ((beat.kind === "guided-practice" || beat.kind === "knowledge-check") && !sourceTypes.has("exercise")) {
      issues.push({ code: "practice-beat-without-exercise-source", beatId: beat.id, message: "التدريب أو التحقق من الفهم يجب أن يرتبط بتمرين موجود في الدرس." });
    }
    const localObjectives = new Set<number>();
    for (const index of beat.objectiveIndexes) {
      if (index < 0 || index >= objectiveCount) {
        issues.push({ code: "invalid-objective-index", beatId: beat.id, objectiveIndex: index, message: "الفقرة تشير إلى هدف تعلم غير موجود." });
      } else if (localObjectives.has(index)) {
        issues.push({ code: "duplicate-objective-index", beatId: beat.id, objectiveIndex: index, message: "هدف التعلم مكرر داخل الفقرة." });
      } else {
        localObjectives.add(index);
        coveredObjectives.add(index);
      }
    }
  }

  for (const sceneId of sceneMap.keys()) {
    if (!assignedScenes.has(sceneId)) issues.push({ code: "unassigned-scene", sceneId, message: "يوجد مشهد بلا غرض تعليمي محدد." });
  }
  for (let index = 0; index < objectiveCount; index += 1) {
    if (!coveredObjectives.has(index)) issues.push({ code: "uncovered-objective", objectiveIndex: index, message: "هدف تعلم غير ممثل في تسلسل الشرح." });
  }
  const recapIndexes = orderedKinds.map((kind, index) => kind === "recap" ? index : -1).filter((index) => index >= 0);
  if (recapIndexes.length && recapIndexes[recapIndexes.length - 1] !== orderedKinds.length - 1) {
    issues.push({ code: "recap-not-last", message: "يجب أن تكون فقرة المراجعة الختامية آخر فقرة في التسلسل." });
  }
  if (!orderedKinds.includes("recap")) warnings.push("لا توجد مراجعة ختامية صريحة؛ يُنصح بإضافة تلخيص قصير لما تعلمه الطالب.");
  if (!orderedKinds.includes("knowledge-check")) warnings.push("لا توجد نقطة تحقق من الفهم داخل العرض؛ اربط الدرس بتدريب مناسب قبل إنهائه.");

  return {
    schemaVersion: "rander-teaching-flow-report/1.0",
    lessonId: lesson.id,
    beatCount: flow.beats.length,
    // Count only assignments that resolve to actual scenes. Unknown scene IDs
    // must never inflate coverage above 100%.
    sceneCoverage: sceneMap.size ? [...sceneMap.keys()].filter((id) => assignedScenes.has(id)).length / sceneMap.size : 0,
    objectiveCoverage: objectiveCount ? coveredObjectives.size / objectiveCount : 1,
    readyForTeacherReview: issues.length === 0,
    publishable: false,
    issues,
    warnings,
  };
}
