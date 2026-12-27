import type { UniversalLesson } from "./learning-content";
import {
  compileLessonPresentation,
  inspectLessonPresentation,
  type LessonPresentation,
  type LessonPresentationScene,
  type PresentationAnimation,
  type PresentationTransition,
  type PresentationVisual,
} from "./lesson-presentation-engine";

export type PresentationEditCommand =
  | { type: "add-scene"; scene: LessonPresentationScene; afterSceneId?: string }
  | { type: "duplicate-scene"; sceneId: string; newSceneId: string; title?: string }
  | { type: "remove-scene"; sceneId: string }
  | { type: "reorder-scene"; sceneId: string; targetIndex: number }
  | { type: "rename-scene"; sceneId: string; title: string }
  | { type: "set-scene-duration"; sceneId: string; durationMs: number }
  | { type: "set-transition"; sceneId: string; transition: PresentationTransition }
  | { type: "add-visual"; sceneId: string; visual: PresentationVisual }
  | { type: "duplicate-visual"; sceneId: string; visualId: string; newVisualId: string }
  | { type: "remove-visual"; sceneId: string; visualId: string }
  | { type: "update-visual"; sceneId: string; visualId: string; patch: Partial<PresentationVisual> }
  | { type: "move-visual"; sceneId: string; visualId: string; x: number; y: number }
  | { type: "resize-visual"; sceneId: string; visualId: string; width: number; height: number }
  | { type: "set-visual-layer"; sceneId: string; visualId: string; layer: number }
  | { type: "upsert-animation"; sceneId: string; visualId: string; animation: PresentationAnimation }
  | { type: "remove-animation"; sceneId: string; visualId: string; animationId: string }
  | { type: "upsert-narration-cue"; sceneId: string; cue: NonNullable<LessonPresentationScene["narration"]>[number] }
  | { type: "remove-narration-cue"; sceneId: string; cueId: string };

export type PresentationEditIssue = { code: string; message: string };
export type PresentationEditResult = {
  presentation: LessonPresentation;
  changed: boolean;
  issues: PresentationEditIssue[];
};
export type PresentationHistory = {
  past: LessonPresentation[];
  present: LessonPresentation;
  future: LessonPresentation[];
  limit: number;
};

const MAX_HISTORY = 60;
const MAX_SCENES = 500;
const MAX_VISUALS = 300;
const MAX_SCENE_MS = 600_000;
const MAX_TEXT = 10_000;

function issue(code: string, message: string): PresentationEditResult["issues"][number] {
  return { code, message };
}
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function validId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 200;
}
function findScene(presentation: LessonPresentation, id: string) {
  return presentation.scenes.findIndex((scene) => scene.id === id);
}
function updateScene(
  presentation: LessonPresentation,
  sceneId: string,
  transform: (scene: LessonPresentationScene) => LessonPresentationScene,
): LessonPresentation | null {
  const index = findScene(presentation, sceneId);
  if (index < 0) return null;
  const scenes = [...presentation.scenes];
  scenes[index] = transform(scenes[index]);
  return { ...presentation, scenes };
}
function updateVisual(
  presentation: LessonPresentation,
  sceneId: string,
  visualId: string,
  transform: (visual: PresentationVisual) => PresentationVisual,
): LessonPresentation | null {
  return updateScene(presentation, sceneId, (scene) => ({
    ...scene,
    visuals: scene.visuals.map((visual) => visual.id === visualId ? transform(visual) : visual),
  }));
}
function result(presentation: LessonPresentation, changed: boolean, issues: PresentationEditResult["issues"] = []): PresentationEditResult {
  return { presentation, changed, issues };
}
function fail(presentation: LessonPresentation, code: string, message: string): PresentationEditResult {
  return result(presentation, false, [issue(code, message)]);
}

/**
 * Immutable editing commands for a teacher-facing presentation authoring UI.
 * Commands never mutate the input object and never execute user-supplied code.
 * The lesson is passed on every edit so source references can fail closed.
 */
export function applyPresentationEdit(
  lesson: UniversalLesson,
  current: LessonPresentation,
  command: PresentationEditCommand,
): PresentationEditResult {
  if (!lesson || current.lessonId !== lesson.id || current.schemaVersion !== "lesson-presentation/1.0") {
    return fail(current, "lesson-mismatch", "لا يمكن تعديل عرض مرتبط بدرس آخر.");
  }
  let next: LessonPresentation | null = null;

  switch (command.type) {
    case "add-scene": {
      if (current.scenes.length >= MAX_SCENES) return fail(current, "scene-limit", "تم بلوغ الحد الأقصى لعدد المشاهد.");
      if (!validId(command.scene.id) || current.scenes.some((scene) => scene.id === command.scene.id)) {
        return fail(current, "duplicate-scene-id", "معرّف المشهد غير صالح أو مستخدم مسبقاً.");
      }
      const index = command.afterSceneId ? findScene(current, command.afterSceneId) : current.scenes.length - 1;
      if (command.afterSceneId && index < 0) return fail(current, "scene-not-found", "المشهد المرجعي غير موجود.");
      const scenes = [...current.scenes];
      scenes.splice(index + 1, 0, command.scene);
      next = { ...current, scenes };
      break;
    }
    case "duplicate-scene": {
      const index = findScene(current, command.sceneId);
      if (index < 0) return fail(current, "scene-not-found", "المشهد المراد نسخه غير موجود.");
      if (!validId(command.newSceneId) || current.scenes.some((scene) => scene.id === command.newSceneId)) {
        return fail(current, "duplicate-scene-id", "معرّف النسخة الجديدة غير صالح أو مستخدم.");
      }
      const source = current.scenes[index];
      const visualIdMap = new Map(source.visuals.map((visual, visualIndex) => [
        visual.id,
        (visual.id.slice(0, 150) + "-" + command.newSceneId.slice(0, 35) + "-" + visualIndex).slice(0, 200),
      ]));
      const clone: LessonPresentationScene = {
        ...source,
        id: command.newSceneId,
        title: command.title?.trim() || source.title + " — نسخة",
        visuals: source.visuals.map((visual) => ({
          ...visual,
          id: visualIdMap.get(visual.id)!,
          ...(visual.type === "connector" ? {
            fromElementId: visualIdMap.get(visual.fromElementId) ?? visual.fromElementId,
            toElementId: visualIdMap.get(visual.toElementId) ?? visual.toElementId,
          } : {}),
        } as PresentationVisual)),
        narration: source.narration?.map((cue, cueIndex) => ({
          ...cue,
          id: (cue.id.slice(0, 150) + "-" + command.newSceneId.slice(0, 35) + "-" + cueIndex).slice(0, 200),
          ...(cue.geometryStep ? {
            geometryStep: {
              ...cue.geometryStep,
              visualId: visualIdMap.get(cue.geometryStep.visualId) ?? cue.geometryStep.visualId,
            },
          } : {}),
        })),
      };
      next = { ...current, scenes: [...current.scenes.slice(0, index + 1), clone, ...current.scenes.slice(index + 1)] };
      break;
    }
    case "remove-scene": {
      if (current.scenes.length <= 1) return fail(current, "last-scene", "يجب أن يحتوي العرض على مشهد واحد على الأقل.");
      const index = findScene(current, command.sceneId);
      if (index < 0) return fail(current, "scene-not-found", "المشهد المراد حذفه غير موجود.");
      next = { ...current, scenes: current.scenes.filter((scene) => scene.id !== command.sceneId) };
      break;
    }
    case "reorder-scene": {
      const index = findScene(current, command.sceneId);
      if (index < 0 || !Number.isInteger(command.targetIndex) || command.targetIndex < 0 || command.targetIndex >= current.scenes.length) {
        return fail(current, "invalid-scene-order", "ترتيب المشهد المطلوب غير صالح.");
      }
      const scenes = [...current.scenes];
      const [scene] = scenes.splice(index, 1);
      scenes.splice(command.targetIndex, 0, scene);
      next = { ...current, scenes };
      break;
    }
    case "rename-scene":
      if (!validId(command.title) || command.title.length > 200) return fail(current, "invalid-title", "عنوان المشهد مطلوب وبحد أقصى 200 حرف.");
      next = updateScene(current, command.sceneId, (scene) => ({ ...scene, title: command.title.trim() }));
      break;
    case "set-scene-duration":
      if (!isFiniteNumber(command.durationMs) || command.durationMs < 1 || command.durationMs > MAX_SCENE_MS) {
        return fail(current, "invalid-duration", "مدة المشهد يجب أن تكون بين 1 مللي ثانية و10 دقائق.");
      }
      next = updateScene(current, command.sceneId, (scene) => ({
        ...scene,
        durationMs: command.durationMs,
        visuals: scene.visuals.map((visual) => ({
          ...visual,
          animations: visual.animations?.filter((animation) =>
            animation.startMs <= command.durationMs && animation.startMs + animation.durationMs <= command.durationMs),
        })),
        narration: scene.narration?.filter((cue) => cue.startMs < command.durationMs && cue.endMs <= command.durationMs),
      }));
      break;
    case "set-transition":
      next = updateScene(current, command.sceneId, (scene) => ({ ...scene, transitionIn: command.transition }));
      break;
    case "add-visual": {
      const sceneIndex = findScene(current, command.sceneId);
      if (sceneIndex < 0) return fail(current, "scene-not-found", "المشهد غير موجود.");
      const scene = current.scenes[sceneIndex];
      if (scene.visuals.length >= MAX_VISUALS) return fail(current, "visual-limit", "تم بلوغ الحد الأقصى للعناصر في المشهد.");
      if (!validId(command.visual.id) || scene.visuals.some((visual) => visual.id === command.visual.id)) {
        return fail(current, "duplicate-visual-id", "معرّف العنصر غير صالح أو مستخدم في المشهد.");
      }
      next = updateScene(current, command.sceneId, (value) => ({ ...value, visuals: [...value.visuals, command.visual] }));
      break;
    }
    case "duplicate-visual": {
      const sceneIndex = findScene(current, command.sceneId);
      if (sceneIndex < 0) return fail(current, "scene-not-found", "المشهد غير موجود.");
      const scene = current.scenes[sceneIndex];
      const source = scene.visuals.find((visual) => visual.id === command.visualId);
      if (!source) return fail(current, "visual-not-found", "العنصر المراد نسخه غير موجود.");
      if (!validId(command.newVisualId) || scene.visuals.some((visual) => visual.id === command.newVisualId)) {
        return fail(current, "duplicate-visual-id", "معرّف النسخة الجديدة غير صالح أو مستخدم.");
      }
      const clone = { ...source, id: command.newVisualId, bounds: { ...source.bounds, x: Math.min(1 - source.bounds.width, source.bounds.x + 0.025), y: Math.min(1 - source.bounds.height, source.bounds.y + 0.025) } } as PresentationVisual;
      next = updateScene(current, command.sceneId, (value) => ({ ...value, visuals: [...value.visuals, clone] }));
      break;
    }
    case "remove-visual":
      next = updateScene(current, command.sceneId, (scene) => ({
        ...scene,
        visuals: scene.visuals.filter((visual) =>
          visual.id !== command.visualId &&
          !(visual.type === "connector" &&
            (visual.fromElementId === command.visualId || visual.toElementId === command.visualId))),
        narration: scene.narration?.filter((cue) => cue.geometryStep?.visualId !== command.visualId),
      }));
      break;
    case "update-visual": {
      const existing = current.scenes.find((scene) => scene.id === command.sceneId)?.visuals.find((visual) => visual.id === command.visualId);
      if (!existing) return fail(current, "visual-not-found", "العنصر المراد تعديله غير موجود.");
      if (command.patch.id !== undefined && command.patch.id !== existing.id) return fail(current, "immutable-visual-id", "لا يمكن تغيير معرّف العنصر بعد إنشائه.");
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({ ...visual, ...command.patch, id: visual.id } as PresentationVisual));
      break;
    }
    case "move-visual":
      if (!isFiniteNumber(command.x) || !isFiniteNumber(command.y)) return fail(current, "invalid-position", "موضع العنصر يجب أن يكون رقمياً.");
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({
        ...visual,
        bounds: { ...visual.bounds, x: Math.round(Math.max(0, Math.min(1 - visual.bounds.width, command.x)) * 1e12) / 1e12, y: Math.round(Math.max(0, Math.min(1 - visual.bounds.height, command.y)) * 1e12) / 1e12 },
      } as PresentationVisual));
      break;
    case "resize-visual":
      if (!isFiniteNumber(command.width) || !isFiniteNumber(command.height) || command.width <= 0 || command.height <= 0 || command.width > 1 || command.height > 1) {
        return fail(current, "invalid-size", "أبعاد العنصر يجب أن تكون موجبة وألا تتجاوز مساحة الشريحة.");
      }
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({
        ...visual,
        bounds: { ...visual.bounds, width: command.width, height: command.height,
          x: Math.min(visual.bounds.x, 1 - command.width), y: Math.min(visual.bounds.y, 1 - command.height) },
      } as PresentationVisual));
      break;
    case "set-visual-layer":
      if (!Number.isInteger(command.layer) || command.layer < -10000 || command.layer > 10000) return fail(current, "invalid-layer", "قيمة الطبقة خارج النطاق المسموح.");
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({ ...visual, layer: command.layer }));
      break;
    case "upsert-animation":
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({
        ...visual,
        animations: [...(visual.animations ?? []).filter((animation) =>
          animation.id !== command.animation.id && animation.property !== command.animation.property), command.animation],
      }));
      break;
    case "remove-animation":
      next = updateVisual(current, command.sceneId, command.visualId, (visual) => ({
        ...visual, animations: (visual.animations ?? []).filter((animation) => animation.id !== command.animationId),
      }));
      break;
    case "upsert-narration-cue":
      next = updateScene(current, command.sceneId, (scene) => ({
        ...scene,
        narration: [...(scene.narration ?? []).filter((cue) => cue.id !== command.cue.id), command.cue].sort((a, b) => a.startMs - b.startMs),
      }));
      break;
    case "remove-narration-cue":
      next = updateScene(current, command.sceneId, (scene) => ({
        ...scene, narration: scene.narration?.filter((cue) => cue.id !== command.cueId),
      }));
      break;
    default: {
      const exhaustive: never = command;
      return fail(current, "unsupported-command", String(exhaustive));
    }
  }

  if (!next) return fail(current, "target-not-found", "العنصر أو المشهد المطلوب غير موجود.");
  const nextIssues = inspectLessonPresentation(lesson, next);
  const compiled = compileLessonPresentation(lesson, next);
  const allIssues = [...nextIssues, ...compiled.issues];
  if (allIssues.length) {
    return result(current, false, allIssues.map((item) => issue(item.code, item.message)));
  }
  return result(next, JSON.stringify(next) !== JSON.stringify(current));
}

export function createPresentationHistory(presentation: LessonPresentation, limit = MAX_HISTORY): PresentationHistory {
  return { past: [], present: presentation, future: [], limit: Math.max(1, Math.min(200, Math.floor(limit))) };
}

export function commitPresentationEdit(
  lesson: UniversalLesson,
  history: PresentationHistory,
  command: PresentationEditCommand,
): { history: PresentationHistory; issues: PresentationEditIssue[]; changed: boolean } {
  const applied = applyPresentationEdit(lesson, history.present, command);
  if (!applied.changed) return { history, issues: applied.issues, changed: false };
  const past = [...history.past, history.present].slice(-history.limit);
  return { history: { ...history, past, present: applied.presentation, future: [] }, issues: [], changed: true };
}

export function undoPresentationEdit(history: PresentationHistory): PresentationHistory {
  if (!history.past.length) return history;
  return {
    ...history,
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future].slice(0, history.limit),
  };
}

export function redoPresentationEdit(history: PresentationHistory): PresentationHistory {
  if (!history.future.length) return history;
  return {
    ...history,
    past: [...history.past, history.present].slice(-history.limit),
    present: history.future[0],
    future: history.future.slice(1),
  };
}

export function inspectPresentationForAuthoring(
  lesson: UniversalLesson,
  presentation: LessonPresentation,
): PresentationEditIssue[] {
  return inspectLessonPresentation(lesson, presentation).map((item) => ({ code: item.code, message: item.message }));
}

export function getPresentationAuthoringSummary(presentation: LessonPresentation) {
  const visualCount = presentation.scenes.reduce((total, scene) => total + scene.visuals.length, 0);
  const animationCount = presentation.scenes.reduce((total, scene) =>
    total + scene.visuals.reduce((count, visual) => count + (visual.animations?.length ?? 0), 0), 0);
  const narrationCount = presentation.scenes.reduce((total, scene) => total + (scene.narration?.length ?? 0), 0);
  return {
    sceneCount: presentation.scenes.length,
    visualCount,
    animationCount,
    narrationCueCount: narrationCount,
    geometryStepCueCount: presentation.scenes.reduce((total, scene) =>
      total + (scene.narration?.filter((cue) => cue.geometryStep !== undefined).length ?? 0), 0),
    durationMs: Math.max(0,
      presentation.scenes.reduce((total, scene) => total + scene.durationMs, 0) -
      presentation.scenes.slice(1).reduce((total, scene) => total + (scene.transitionIn.type === "cut" ? 0 : scene.transitionIn.durationMs), 0)),
    hasGeometry: presentation.scenes.some((scene) => scene.visuals.some((visual) => visual.type === "geometry")),
    hasCharts: presentation.scenes.some((scene) => scene.visuals.some((visual) => visual.type === "chart")),
  };
}
