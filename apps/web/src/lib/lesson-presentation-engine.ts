import type { UniversalLesson } from "./learning-content";
import { inspectGeometryConstruction, type GeometryConstructionDocument } from "./lesson-visual-construction-engine";

/**
 * A declarative, subject-neutral presentation format. It describes what to
 * render and when; it never executes arbitrary HTML, JavaScript, CSS or SVG.
 * Coordinates are normalized to [0, 1] so the same lesson adapts to screens.
 */
export type PresentationPoint = { x: number; y: number };
export type PresentationRect = { x: number; y: number; width: number; height: number };
export type PresentationEasing = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "step";
export type SemanticMathNode =
  | { type: "identifier" | "number" | "operator"; text: string }
  | { type: "row"; children: SemanticMathNode[] }
  | { type: "fraction"; numerator: SemanticMathNode; denominator: SemanticMathNode }
  | { type: "superscript" | "subscript"; base: SemanticMathNode; script: SemanticMathNode }
  | { type: "square-root"; radicand: SemanticMathNode }
  | { type: "root"; radicand: SemanticMathNode; index: SemanticMathNode }
  | { type: "fenced"; open: "(" | "[" | "{"; close: ")" | "]" | "}"; children: SemanticMathNode[] };

export type PresentationTransition =
  | { type: "cut"; durationMs: 0 }
  | { type: "fade" | "slide-left" | "slide-right" | "wipe"; durationMs: number };

type VisualBase = {
  id: string;
  bounds: PresentationRect;
  layer?: number;
  sourceBlockIds: string[];
  altText: string;
  animations?: PresentationAnimation[];
};
export type PresentationVisual =
  | (VisualBase & { type: "text"; text: string; role?: "title" | "body" | "label" | "caption"; align?: "start" | "center" | "end" })
  | (VisualBase & { type: "image"; assetRef: string; fit?: "contain" | "cover" })
  | (VisualBase & { type: "formula"; expression: string; description: string; semantic?: SemanticMathNode })
  | (VisualBase & { type: "shape"; shape: "rectangle" | "ellipse" | "line" | "triangle" | "polygon"; points?: PresentationPoint[]; fill?: string; stroke?: string; strokeWidth?: number })
  | (VisualBase & { type: "connector"; fromElementId: string; toElementId: string; routing?: "straight" | "elbow" })
  | (VisualBase & { type: "chart"; chartType: "bar" | "line" | "pie"; title?: string; xLabel?: string; yLabel?: string; categories: string[]; series: Array<{ id: string; label: string; values: number[] }> })
  | (VisualBase & { type: "table"; columns: string[]; rows: string[][] })
  | (VisualBase & { type: "timeline"; events: Array<{ label: string; detail?: string; position: number }> })
  | (VisualBase & { type: "geometry"; construction: GeometryConstructionDocument });

export type PresentationAnimation = {
  id: string;
  property: "opacity" | "x" | "y" | "scale" | "rotation" | "reveal" | "progress";
  from: number;
  to: number;
  startMs: number;
  durationMs: number;
  easing: PresentationEasing;
};
export type PresentationNarrationCue = {
  id: string;
  blockId: string;
  startMs: number;
  endMs: number;
  text?: string;
  /** Reveal a source-linked geometry construction step when this narration cue begins. */
  geometryStep?: { visualId: string; stepIndex: number };
};
export type LessonPresentationScene = {
  id: string;
  title: string;
  durationMs: number;
  transitionIn: PresentationTransition;
  visuals: PresentationVisual[];
  narration?: PresentationNarrationCue[];
};
export type LessonPresentation = {
  schemaVersion: "lesson-presentation/1.0";
  lessonId: string;
  scenes: LessonPresentationScene[];
};
export type PresentationIssue = {
  code: string;
  message: string;
  sceneId?: string;
  elementId?: string;
};
export type CompiledPresentationScene = {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  transitionStartMs: number;
  transitionEndMs: number;
  scene: LessonPresentationScene;
};
export type CompiledLessonPresentation = {
  lessonId: string;
  durationMs: number;
  reducedMotion?: boolean;
  scenes: CompiledPresentationScene[];
  issues: PresentationIssue[];
};
export type PresentationPlaybackOptions = {
  reducedMotion?: boolean;
  transitionScale?: number;
};
export type VisualPlaybackState = {
  elementId: string;
  opacity: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  reveal: number;
  progress: number;
};

const EASINGS: PresentationEasing[] = ["linear", "ease-in", "ease-out", "ease-in-out", "step"];
const ANIMATED_PROPERTIES = ["opacity", "x", "y", "scale", "rotation", "reveal", "progress"] as const;
const MAX_SCENES = 500;
const MAX_VISUALS_PER_SCENE = 300;
const MAX_ANIMATIONS_PER_VISUAL = 40;
const MAX_SCENE_DURATION_MS = 10 * 60 * 1000;
const MAX_PRESENTATION_DURATION_MS = 4 * 60 * 60 * 1000;
const MAX_GEOMETRY_STEPS = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function boundedText(value: unknown, maxLength: number): value is string {
  return isText(value) && value.length <= maxLength;
}
function safeColor(value: unknown): boolean {
  return value === undefined || value === "none" ||
    typeof value === "string" && /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/.test(value);
}
function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function inRange(value: unknown, min: number, max: number): value is number {
  return finite(value) && value >= min && value <= max;
}
function validRect(value: unknown): value is PresentationRect {
  if (!isRecord(value)) return false;
  return inRange(value.x, 0, 1) && inRange(value.y, 0, 1) &&
    inRange(value.width, 0, 1) && inRange(value.height, 0, 1) &&
    value.width > 0 && value.height > 0 &&
    value.x + value.width <= 1.000001 && value.y + value.height <= 1.000001;
}
function uniqueStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(isText) &&
    new Set(value).size === value.length;
}
function validTransition(value: unknown): value is PresentationTransition {
  if (!isRecord(value)) return false;
  if (value.type === "cut") return value.durationMs === 0;
  return ["fade", "slide-left", "slide-right", "wipe"].includes(String(value.type)) &&
    inRange(value.durationMs, 1, 5000);
}
function validAnimation(value: unknown, sceneDurationMs: number): value is PresentationAnimation {
  if (!isRecord(value)) return false;
  return isText(value.id) &&
    (ANIMATED_PROPERTIES as readonly string[]).includes(String(value.property)) &&
    finite(value.from) && finite(value.to) &&
    inRange(value.startMs, 0, sceneDurationMs) &&
    inRange(value.durationMs, 0, sceneDurationMs) &&
    value.startMs + value.durationMs <= sceneDurationMs &&
    EASINGS.includes(value.easing as PresentationEasing) &&
    (value.property !== "opacity" && value.property !== "reveal" && value.property !== "progress" ||
      inRange(value.from, 0, 1) && inRange(value.to, 0, 1)) &&
    (value.property !== "scale" || value.from >= 0 && value.to >= 0) &&
    (value.property !== "x" && value.property !== "y" ||
      inRange(value.from, -1, 2) && inRange(value.to, -1, 2)) &&
    (value.property !== "rotation" || inRange(value.from, -3600, 3600) && inRange(value.to, -3600, 3600));
}
const MAX_MATH_DEPTH = 12;
const MAX_MATH_NODES = 250;
const MAX_MATH_TEXT_LENGTH = 80;

/** Validates a bounded semantic math tree before it reaches the MathML renderer. */
export function isValidSemanticMath(value: unknown): value is SemanticMathNode {
  let visited = 0;
  const ancestors = new Set<object>();
  const visit = (node: unknown, depth: number): boolean => {
    if (!isRecord(node) || depth > MAX_MATH_DEPTH || ++visited > MAX_MATH_NODES || ancestors.has(node)) return false;
    ancestors.add(node);
    let valid = false;
    switch (node.type) {
      case "identifier": case "number": case "operator":
        valid = boundedText(node.text, MAX_MATH_TEXT_LENGTH);
        break;
      case "row":
        valid = Array.isArray(node.children) && node.children.length > 0 && node.children.length <= 100 &&
          node.children.every((child) => visit(child, depth + 1));
        break;
      case "fraction":
        valid = visit(node.numerator, depth + 1) && visit(node.denominator, depth + 1);
        break;
      case "superscript": case "subscript":
        valid = visit(node.base, depth + 1) && visit(node.script, depth + 1);
        break;
      case "square-root":
        valid = visit(node.radicand, depth + 1);
        break;
      case "root":
        valid = visit(node.radicand, depth + 1) && visit(node.index, depth + 1);
        break;
      case "fenced":
        valid = [["(", ")"], ["[", "]"], ["{", "}"]].some(([open, close]) =>
          node.open === open && node.close === close) &&
          Array.isArray(node.children) && node.children.length > 0 && node.children.length <= 100 &&
          node.children.every((child) => visit(child, depth + 1));
        break;
    }
    ancestors.delete(node);
    return valid;
  };
  return visit(value, 0);
}

export type SemanticMathSpeechSegment = {
  path: string;
  type: SemanticMathNode["type"];
  depth: number;
  spokenText: string;
};

const ARABIC_OPERATOR_SPEECH: Record<string, string> = {
  "=": "يساوي", "+": "زائد", "-": "ناقص", "×": "ضرب", "*": "ضرب",
  "÷": "قسمة", "/": "على", "<": "أصغر من", ">": "أكبر من",
  "≤": "أصغر من أو يساوي", "≥": "أكبر من أو يساوي", "≠": "لا يساوي",
  "≈": "يساوي تقريباً", "±": "زائد أو ناقص",
};
const ENGLISH_OPERATOR_SPEECH: Record<string, string> = {
  "=": "equals", "+": "plus", "-": "minus", "×": "times", "*": "times",
  "÷": "divided by", "/": "over", "<": "less than", ">": "greater than",
  "≤": "less than or equal to", "≥": "greater than or equal to",
  "≠": "not equal to", "≈": "approximately equal to", "±": "plus or minus",
};

/**
 * Produces a deterministic, localized structural reading from authored math data.
 * It deliberately does not infer meanings for variables or add mathematical claims.
 */
export function getSemanticMathSpeechSegments(
  value: unknown,
  language: "ar" | "en" = "ar",
): SemanticMathSpeechSegment[] {
  if (!isValidSemanticMath(value)) return [];
  const segments: SemanticMathSpeechSegment[] = [];
  const visit = (node: SemanticMathNode, path: string, depth: number): string => {
    const child = (part: SemanticMathNode, suffix: string) => visit(part, path ? path + "." + suffix : suffix, depth + 1);
    let spokenText = "";
    switch (node.type) {
      case "identifier": case "number":
        spokenText = node.text;
        break;
      case "operator":
        spokenText = (language === "ar" ? ARABIC_OPERATOR_SPEECH : ENGLISH_OPERATOR_SPEECH)[node.text] ?? node.text;
        break;
      case "row":
        spokenText = node.children.map((part, index) => child(part, String(index))).join("، ");
        break;
      case "fraction": {
        const numerator = child(node.numerator, "numerator");
        const denominator = child(node.denominator, "denominator");
        spokenText = language === "ar"
          ? "كسر، البسط " + numerator + "، المقام " + denominator
          : "fraction, numerator " + numerator + ", denominator " + denominator;
        break;
      }
      case "superscript": {
        const base = child(node.base, "base");
        const script = child(node.script, "script");
        spokenText = language === "ar" ? base + " أس " + script : base + " to the power of " + script;
        break;
      }
      case "subscript": {
        const base = child(node.base, "base");
        const script = child(node.script, "script");
        spokenText = language === "ar" ? base + " مؤشر " + script : base + " subscript " + script;
        break;
      }
      case "square-root": {
        const radicand = child(node.radicand, "radicand");
        spokenText = language === "ar" ? "الجذر التربيعي لـ " + radicand : "square root of " + radicand;
        break;
      }
      case "root": {
        const index = child(node.index, "index");
        const radicand = child(node.radicand, "radicand");
        spokenText = language === "ar" ? "الجذر من الرتبة " + index + " لـ " + radicand : "root of index " + index + " of " + radicand;
        break;
      }
      case "fenced": {
        const content = node.children.map((part, index) => child(part, String(index))).join("، ");
        spokenText = language === "ar" ? "بين قوسين " + content : "open " + node.open + " " + content + " close " + node.close;
        break;
      }
    }
    segments.push({ path, type: node.type, depth, spokenText });
    return spokenText;
  };
  visit(value, "root", 0);
  return segments;
}

export function getSemanticMathAccessibleDescription(
  value: unknown,
  language: "ar" | "en" = "ar",
): string | undefined {
  const segments = getSemanticMathSpeechSegments(value, language);
  return segments.find((segment) => segment.path === "root")?.spokenText;
}

function validVisual(value: unknown, sceneDurationMs: number): value is PresentationVisual {
  if (!isRecord(value) || !boundedText(value.id, 200) || !validRect(value.bounds) ||
      !uniqueStrings(value.sourceBlockIds) || !boundedText(value.altText, 500)) return false;
  if (value.layer !== undefined && !inRange(value.layer, -10000, 10000)) return false;
  if (value.animations !== undefined &&
      (!Array.isArray(value.animations) || value.animations.length > MAX_ANIMATIONS_PER_VISUAL ||
       !value.animations.every((item) => validAnimation(item, sceneDurationMs)) ||
       new Set(value.animations.map((item) => (item as PresentationAnimation).id)).size !== value.animations.length)) return false;
  if (Array.isArray(value.animations)) {
    const tracks = value.animations as PresentationAnimation[];
    for (let index = 0; index < tracks.length; index += 1) {
      for (let next = index + 1; next < tracks.length; next += 1) {
        const left = tracks[index];
        const right = tracks[next];
        if (left.property === right.property &&
            left.startMs < right.startMs + right.durationMs &&
            right.startMs < left.startMs + left.durationMs) return false;
      }
    }
  }
  switch (value.type) {
    case "text":
      return boundedText(value.text, 10000) &&
        (value.role === undefined || ["title", "body", "label", "caption"].includes(String(value.role))) &&
        (value.align === undefined || ["start", "center", "end"].includes(String(value.align)));
    case "image":
      return boundedText(value.assetRef, 200) && !/^(?:https?:|data:|javascript:)/i.test(value.assetRef) &&
        (value.fit === undefined || ["contain", "cover"].includes(String(value.fit)));
    case "formula":
      return boundedText(value.expression, 2000) && boundedText(value.description, 1000) &&
        (value.semantic === undefined || isValidSemanticMath(value.semantic));
    case "shape":
      return ["rectangle", "ellipse", "line", "triangle", "polygon"].includes(String(value.shape)) &&
        (value.points === undefined || Array.isArray(value.points) &&
          value.points.length >= (value.shape === "line" ? 2 : value.shape === "triangle" ? 3 : value.shape === "polygon" ? 3 : 2) &&
          value.points.length <= 200 &&
          (value.shape !== "line" || value.points.length === 2) &&
          (value.shape !== "triangle" || value.points.length === 3) &&
          value.points.every((point) => isRecord(point) && inRange(point.x, 0, 1) && inRange(point.y, 0, 1))) &&
        safeColor(value.fill) && safeColor(value.stroke) &&
        (value.strokeWidth === undefined || inRange(value.strokeWidth, 0, 40));
    case "connector":
      return isText(value.fromElementId) && isText(value.toElementId) &&
        (value.routing === undefined || ["straight", "elbow"].includes(String(value.routing)));
    case "chart":
      return ["bar", "line", "pie"].includes(String(value.chartType)) &&
        Array.isArray(value.categories) && value.categories.length > 0 &&
        value.categories.length <= 100 && value.categories.every(isText) &&
        Array.isArray(value.series) && value.series.length > 0 && value.series.length <= 20 &&
        value.series.every((series) => isRecord(series) && isText(series.id) && isText(series.label) &&
          Array.isArray(series.values) && series.values.length === (value.categories as unknown[]).length &&
          series.values.every(finite)) &&
        new Set(value.series.map((series) => (series as Record<string, unknown>).id)).size === value.series.length &&
        (value.chartType !== "pie" || value.series.length === 1 && value.series.every((series) =>
          (series as { values: number[] }).values.every((item) => item >= 0) &&
          (series as { values: number[] }).values.some((item) => item > 0)));
    case "table":
      return Array.isArray(value.columns) && value.columns.length > 0 && value.columns.length <= 30 &&
        value.columns.every(isText) && Array.isArray(value.rows) && value.rows.length <= 200 &&
        value.rows.every((row) => Array.isArray(row) && row.length === (value.columns as unknown[]).length && row.every(isText));
    case "geometry":
      return isRecord(value.construction);
    case "timeline":
      return Array.isArray(value.events) && value.events.length > 0 && value.events.length <= 100 &&
        value.events.every((event) => isRecord(event) && isText(event.label) &&
          (event.detail === undefined || typeof event.detail === "string") && inRange(event.position, 0, 1));
    default:
      return false;
  }
}

function validGeometryStepCue(value: Record<string, unknown>, visuals: unknown[]): boolean {
  const geometryStep = value.geometryStep;
  if (geometryStep === undefined) return true;
  if (!isRecord(geometryStep) || !boundedText(geometryStep.visualId, 200) ||
      !Number.isInteger(geometryStep.stepIndex) || !finite(geometryStep.stepIndex) ||
      typeof value.blockId !== "string") return false;
  const visual = visuals.find((item) => isRecord(item) &&
    item.id === geometryStep.visualId && item.type === "geometry");
  if (!isRecord(visual) || !isRecord(visual.construction) ||
      !inRange(geometryStep.stepIndex, 0, Number(visual.construction.stepCount) - 1) ||
      !Array.isArray(visual.sourceBlockIds) ||
      !visual.sourceBlockIds.includes(value.blockId)) return false;
  return true;
}
export function inspectLessonPresentation(
  lesson: UniversalLesson,
  presentation: unknown,
): PresentationIssue[] {
  const issues: PresentationIssue[] = [];
  if (!isRecord(lesson) || !isText(lesson.id) || !Array.isArray(lesson.blocks) ||
      !lesson.blocks.every((block) => isRecord(block) && isText(block.id))) {
    return [{ code: "invalid-lesson", message: "بنية الدرس أو كتل المصدر غير صالحة." }];
  }
  if (!isRecord(presentation) || presentation.schemaVersion !== "lesson-presentation/1.0") {
    return [{ code: "invalid-schema", message: "مخطط عرض الدرس غير صالح أو غير مدعوم." }];
  }
  if (presentation.lessonId !== lesson.id) {
    issues.push({ code: "lesson-mismatch", message: "العرض مرتبط بمعرّف درس مختلف." });
  }
  if (!Array.isArray(presentation.scenes) || presentation.scenes.length === 0 ||
      presentation.scenes.length > MAX_SCENES) {
    return [...issues, { code: "invalid-scenes", message: "يجب أن يحتوي العرض على مشاهد ضمن الحدود المسموحة." }];
  }
  const blockIdList = lesson.blocks.map((block) => block.id);
  const blockIds = new Set(blockIdList);
  if (blockIds.size !== blockIdList.length) {
    issues.push({ code: "duplicate-lesson-block-id", message: "تحتوي بنية الدرس على معرّفات كتل مكررة." });
  }
  const sceneIds = new Set<string>();
  const narrationIdsGlobal = new Set<string>();
  const sourceOrder = new Map(blockIdList.map((id, index) => [id, index]));
  let totalDuration = 0;
  let sceneIndex = -1;
  for (const rawScene of presentation.scenes) {
    sceneIndex += 1;
    if (!isRecord(rawScene) || !isText(rawScene.id) || !isText(rawScene.title) ||
        !inRange(rawScene.durationMs, 1, MAX_SCENE_DURATION_MS) ||
        !validTransition(rawScene.transitionIn) ||
        !Array.isArray(rawScene.visuals) || rawScene.visuals.length > MAX_VISUALS_PER_SCENE ||
        !rawScene.visuals.every((visual) => validVisual(visual, Number(rawScene.durationMs)))) {
      issues.push({ code: "invalid-scene", message: "توجد بيانات مشهد أو عناصر مرئية غير صالحة.",
        ...(isRecord(rawScene) && isText(rawScene.id) ? { sceneId: rawScene.id } : {}) });
      continue;
    }
    if (!boundedText(rawScene.title, 300)) {
      issues.push({ code: "invalid-scene-title", message: "عنوان المشهد يتجاوز الحد المسموح.", sceneId: rawScene.id });
    }
    if (sceneIds.has(rawScene.id)) {
      issues.push({ code: "duplicate-scene-id", message: "معرّف المشهد مكرر.", sceneId: rawScene.id });
    }
    sceneIds.add(rawScene.id);
    totalDuration += Number(rawScene.durationMs);
    if (sceneIndex > 0) {
      const previousScene = (presentation.scenes as unknown[])[sceneIndex - 1];
      if (isRecord(previousScene) && finite(previousScene.durationMs) &&
          rawScene.transitionIn.type !== "cut" && rawScene.transitionIn.durationMs > previousScene.durationMs) {
        issues.push({ code: "transition-exceeds-previous-scene", message: "مدة الانتقال أطول من المشهد السابق.", sceneId: rawScene.id });
      }
    }
    const visualIds = new Set<string>();
    for (const rawVisual of rawScene.visuals) {
      const visual = rawVisual as PresentationVisual;
      if (visualIds.has(visual.id)) {
        issues.push({ code: "duplicate-visual-id", message: "معرّف العنصر المرئي مكرر داخل المشهد.",
          sceneId: rawScene.id, elementId: visual.id });
      }
      visualIds.add(visual.id);
      if (visual.type === "geometry") {
        const geometryIssues = inspectGeometryConstruction(lesson.id, visual.sourceBlockIds, visual.construction);
        for (const issue of geometryIssues) {
          issues.push({ code: "geometry-" + issue.code, message: issue.message, sceneId: rawScene.id, elementId: visual.id });
        }
      }
      for (const blockId of visual.sourceBlockIds) {
        if (!blockIds.has(blockId)) {
          issues.push({ code: "unknown-source-block", message: "العنصر المرئي يشير إلى كتلة درس غير موجودة.",
            sceneId: rawScene.id, elementId: visual.id });
        }
      }
    }
    if (rawScene.narration !== undefined && (!Array.isArray(rawScene.narration) || rawScene.narration.length > 500)) {
      issues.push({ code: "invalid-narration-list", message: "قائمة إشارات الشرح الصوتي يجب أن تكون مصفوفة ضمن الحد المسموح.", sceneId: rawScene.id });
    }
    const narrationIds = new Set<string>();
    const validCues: PresentationNarrationCue[] = [];
    for (const rawCue of (Array.isArray(rawScene.narration) && rawScene.narration.length <= 500 ? rawScene.narration : []) as unknown[]) {
      if (!isRecord(rawCue) || !boundedText(rawCue.id, 200) || !boundedText(rawCue.blockId, 200) ||
          !blockIds.has(rawCue.blockId) || !inRange(rawCue.startMs, 0, Number(rawScene.durationMs)) ||
          !inRange(rawCue.endMs, 0, Number(rawScene.durationMs)) || rawCue.endMs <= rawCue.startMs ||
          (rawCue.text !== undefined && !boundedText(rawCue.text, 10000)) ||
          !validGeometryStepCue(rawCue, rawScene.visuals)) {
        issues.push({ code: "invalid-narration-cue", message: "توجد إشارة شرح صوتي غير صالحة أو غير مرتبطة بكتلة درس.",
          sceneId: rawScene.id });
      } else if (narrationIds.has(rawCue.id) || narrationIdsGlobal.has(rawCue.id)) {
        issues.push({ code: "duplicate-narration-id", message: "معرّف إشارة الشرح الصوتي مكرر في العرض.",
          sceneId: rawScene.id });
      } else {
        narrationIds.add(rawCue.id);
        narrationIdsGlobal.add(rawCue.id);
        validCues.push(rawCue as PresentationNarrationCue);
      }
    }
    const timedCues = [...validCues].sort((left, right) =>
      left.startMs - right.startMs || left.endMs - right.endMs);
    for (let index = 1; index < timedCues.length; index += 1) {
      if (timedCues[index].startMs < timedCues[index - 1].endMs) {
        issues.push({ code: "overlapping-narration-cues",
          message: "تتداخل إشارتا شرح صوتي على المسار الزمني نفسه داخل المشهد.",
          sceneId: rawScene.id });
      }
      const previousOrder = sourceOrder.get(timedCues[index - 1].blockId);
      const currentOrder = sourceOrder.get(timedCues[index].blockId);
      if (previousOrder !== undefined && currentOrder !== undefined && currentOrder < previousOrder) {
        issues.push({ code: "narration-source-order",
          message: "ترتيب الشرح الصوتي يرجع إلى كتلة أسبق من ترتيبها في الدرس.",
          sceneId: rawScene.id });
      }
    }
  }
  if (totalDuration > MAX_PRESENTATION_DURATION_MS) {
    issues.push({ code: "presentation-too-long", message: "المدة الإجمالية للعرض تتجاوز الحد الآمن." });
  }
  // Connectors must attach to two distinct drawable elements in the same scene.
  // A connector cannot target itself or another connector: doing so creates
  // recursive routing dependencies that renderers cannot resolve reliably.
  for (const rawScene of presentation.scenes) {
    if (!isRecord(rawScene) || !Array.isArray(rawScene.visuals)) continue;
    const visualsById = new Map(rawScene.visuals.filter(isRecord)
      .map((visual) => [visual.id, visual] as const).filter(([id]) => isText(id)));
    for (const rawVisual of rawScene.visuals) {
      if (!isRecord(rawVisual) || rawVisual.type !== "connector") continue;
      const fromId = String(rawVisual.fromElementId);
      const toId = String(rawVisual.toElementId);
      const from = visualsById.get(fromId);
      const to = visualsById.get(toId);
      if (!from || !to) {
        issues.push({ code: "dangling-connector", message: "يوجد رابط بصري يشير إلى عنصر غير موجود.",
          sceneId: String(rawScene.id), elementId: String(rawVisual.id) });
      } else if (fromId === toId || from.type === "connector" || to.type === "connector") {
        issues.push({ code: "invalid-connector-target", message: "يجب أن يربط السهم عنصرين مرئيين مستقلين، ولا يجوز ربط الأسهم ببعضها.",
          sceneId: String(rawScene.id), elementId: String(rawVisual.id) });
      }
    }
  }
  return issues;
}

export function validateLessonPresentation(lesson: UniversalLesson, presentation: unknown): boolean {
  return inspectLessonPresentation(lesson, presentation).length === 0;
}

/**
 * Compiles scenes into a deterministic timeline. Transitions overlap adjacent
 * scenes rather than silently extending the lesson; the first scene has no
 * incoming transition. Invalid content never produces a playable plan.
 */
export function compileLessonPresentation(
  lesson: UniversalLesson,
  presentation: unknown,
  options: PresentationPlaybackOptions = {},
): CompiledLessonPresentation {
  const safeLessonId = isRecord(lesson) && isText(lesson.id) ? lesson.id : "";
  if (isRecord(presentation) && Array.isArray(presentation.scenes)) {
    const scenes = presentation.scenes as LessonPresentationScene[];
    for (let index = 1; index < scenes.length; index += 1) {
      const transition = scenes[index]?.transitionIn;
      if (transition && transition.type !== "cut" &&
          finite(transition.durationMs) && transition.durationMs > scenes[index - 1]?.durationMs) {
        return { lessonId: safeLessonId, durationMs: 0, scenes: [],
          issues: [{ code: "transition-exceeds-timeline", message: "مدة الانتقال تتجاوز الجزء المتاح من الخط الزمني." }] };
      }
    }
  }
  const issues = inspectLessonPresentation(lesson, presentation);
  if (issues.length || !isRecord(presentation) || !Array.isArray(presentation.scenes)) {
    return { lessonId: safeLessonId, durationMs: 0, scenes: [], issues };
  }
  const safeOptions = isRecord(options) ? options : {};
  const reducedMotion = safeOptions.reducedMotion === true;
  const scale = reducedMotion ? 0 : safeOptions.transitionScale ?? 1;
  if (!finite(scale) || scale < 0 || scale > 2) {
    return { lessonId: safeLessonId, durationMs: 0, scenes: [],
      issues: [{ code: "invalid-transition-scale", message: "قيمة سرعة الانتقال خارج النطاق المسموح." }] };
  }
  const scenes = presentation.scenes as LessonPresentationScene[];
  const compiled: CompiledPresentationScene[] = [];
  let cursor = 0;
  scenes.forEach((scene, index) => {
    const incoming = index === 0 || scale === 0 ? 0 :
      scene.transitionIn.type === "cut" ? 0 : Math.round(scene.transitionIn.durationMs * scale);
    if (index > 0 && incoming > scenes[index - 1].durationMs) {
      return;
    }
    const startMs = Math.max(0, cursor - incoming);
    const endMs = startMs + scene.durationMs;
    compiled.push({
      id: scene.id, title: scene.title, startMs, endMs,
      transitionStartMs: startMs, transitionEndMs: startMs + incoming, scene,
    });
    cursor = endMs;
  });
  if (compiled.length !== scenes.length) {
    return { lessonId: lesson.id, durationMs: 0, scenes: [],
      issues: [{ code: "transition-exceeds-timeline", message: "مدة الانتقال تتجاوز الجزء المتاح من الخط الزمني." }] };
  }
  return { lessonId: safeLessonId, durationMs: cursor, reducedMotion, scenes: compiled, issues: [] };
}

function easedProgress(progress: number, easing: PresentationEasing): number {
  if (easing === "step") return progress < 1 ? 0 : 1;
  if (easing === "ease-in") return progress * progress;
  if (easing === "ease-out") return 1 - (1 - progress) * (1 - progress);
  if (easing === "ease-in-out") return progress < 0.5
    ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  return progress;
}
function animationValue(animation: PresentationAnimation, localMs: number): number {
  if (animation.durationMs === 0) return localMs < animation.startMs ? animation.from : animation.to;
  if (localMs <= animation.startMs) return animation.from;
  if (localMs >= animation.startMs + animation.durationMs) return animation.to;
  const raw = (localMs - animation.startMs) / animation.durationMs;
  const progress = easedProgress(raw, animation.easing);
  return animation.from + (animation.to - animation.from) * progress;
}

/**
 * Returns the narration cues active at a global presentation timestamp.
 * Cue timing remains local to its authored scene; the compiler supplies the
 * scene offset so audio, captions and highlighted source blocks can stay in sync.
 */
/**
 * Resolve the most recently introduced geometry step at a scene-local time.
 * A step remains visible until a later cue for the same visual supersedes it.
 */
export function getGeometryStepAtTime(
  scene: LessonPresentationScene,
  visualId: string,
  localTimeMs: number,
): number | undefined {
  if (!isRecord(scene) || !isText(visualId) || !finite(localTimeMs) ||
      !finite(scene.durationMs) || !inRange(localTimeMs, 0, scene.durationMs) ||
      !Array.isArray(scene.visuals) || !Array.isArray(scene.narration)) return undefined;
  const visual = scene.visuals.find((item) => isRecord(item) && item.id === visualId && item.type === "geometry");
  if (!isRecord(visual) || !isRecord(visual.construction) ||
      !inRange(visual.construction.stepCount, 1, MAX_GEOMETRY_STEPS) ||
      !Array.isArray(visual.sourceBlockIds)) return undefined;
  let selected: { startMs: number; stepIndex: number } | undefined;
  for (const cue of scene.narration) {
    if (!isRecord(cue) || !isRecord(cue.geometryStep) ||
        cue.geometryStep.visualId !== visualId || typeof cue.blockId !== "string" ||
        !visual.sourceBlockIds.includes(cue.blockId) ||
        !finite(cue.startMs) || cue.startMs > localTimeMs ||
        !Number.isInteger(cue.geometryStep.stepIndex) ||
        !inRange(cue.geometryStep.stepIndex, 0, Number(visual.construction.stepCount) - 1)) continue;
    if (!selected || cue.startMs >= selected.startMs) {
      selected = { startMs: cue.startMs, stepIndex: cue.geometryStep.stepIndex };
    }
  }
  return selected?.stepIndex;
}

export function getActiveNarrationCues(
  compiled: CompiledLessonPresentation,
  timeMs: number,
): Array<{
  sceneId: string;
  cue: PresentationNarrationCue;
  localTimeMs: number;
  progress: number;
}> {
  if (!isRecord(compiled) || !Array.isArray(compiled.scenes) ||
      !Array.isArray(compiled.issues) || compiled.issues.length > 0 ||
      !finite(compiled.durationMs) || !finite(timeMs) ||
      timeMs < 0 || timeMs > compiled.durationMs) return [];
  const active = [...compiled.scenes].reverse().find((entry) =>
    isRecord(entry) && finite(entry.startMs) && finite(entry.endMs) &&
    timeMs >= entry.startMs && timeMs < entry.endMs);
  if (!active || !isRecord(active.scene) || !Array.isArray(active.scene.narration)) return [];
  const localTimeMs = timeMs - active.startMs;
  return active.scene.narration.filter((cue): cue is PresentationNarrationCue =>
    isRecord(cue) && isText(cue.id) && isText(cue.blockId) &&
    finite(cue.startMs) && finite(cue.endMs) && cue.endMs > cue.startMs &&
    localTimeMs >= cue.startMs && localTimeMs < cue.endMs
  ).map((cue) => ({
    sceneId: active.id,
    cue,
    localTimeMs,
    progress: Math.max(0, Math.min(1, (localTimeMs - cue.startMs) / (cue.endMs - cue.startMs))),
  }));
}

export function getPresentationPlaybackState(
  compiled: CompiledLessonPresentation,
  timeMs: number,
): { sceneId: string | null; visuals: VisualPlaybackState[] } {
  if (!isRecord(compiled) || !Array.isArray(compiled.scenes) ||
      !Array.isArray(compiled.issues) || !finite(compiled.durationMs) ||
      !finite(timeMs) || !compiled.scenes.length || compiled.issues.length) {
    return { sceneId: null, visuals: [] };
  }
  const time = Math.max(0, Math.min(compiled.durationMs, timeMs));
  const active = [...compiled.scenes].reverse().find((entry) =>
    time >= entry.startMs && (time < entry.endMs || time === compiled.durationMs && entry.endMs === compiled.durationMs));
  if (!active) return { sceneId: null, visuals: [] };
  const localMs = Math.max(0, time - active.startMs);
  const visuals = [...active.scene.visuals]
    .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0))
    .map((visual): VisualPlaybackState => {
      const state: VisualPlaybackState = {
        elementId: visual.id, opacity: 1, x: visual.bounds.x, y: visual.bounds.y,
        scale: 1, rotation: 0, reveal: 1, progress: 1,
      };
      for (const animation of visual.animations ?? []) {
        state[animation.property] = compiled.reducedMotion
          ? animation.to : animationValue(animation, localMs);
      }
      return state;
    });
  return { sceneId: active.id, visuals };
}
