/**
 * Safe, subject-neutral geometry construction engine for lesson presentations.
 *
 * The payload is declarative: it never evaluates expressions or accepts SVG/HTML.
 * All coordinates are normalized to a 0..1 canvas and every construction is
 * source-linked to lesson evidence. Derived parallel/perpendicular lines are
 * calculated from authored points and line endpoints only.
 */
export type GeometryPoint = { x: number; y: number };
type GeometryBase = {
  id: string;
  sourceBlockIds: string[];
  visibleFromStep: number;
  emphasis?: "none" | "focus" | "ghost";
  label?: string;
};
export type GeometryConstruction =
  | (GeometryBase & { type: "point"; at: GeometryPoint })
  | (GeometryBase & { type: "segment" | "line" | "ray"; from: string; to: string })
  | (GeometryBase & { type: "circle"; center: string; radius: number })
  | (GeometryBase & { type: "angle"; vertex: string; from: string; to: string; radius?: number })
  | (GeometryBase & { type: "polygon"; points: string[]; closed?: boolean })
  | (GeometryBase & { type: "parallel" | "perpendicular"; through: string; toLineId: string; extent?: number })
  | (GeometryBase & { type: "label"; targetId: string; text: string; offset?: GeometryPoint })
  | (GeometryBase & { type: "measurement"; targetId: string; value: string; unit?: string });
export type GeometryConstructionDocument = {
  schemaVersion: "lesson-geometry/1.0";
  lessonId: string;
  constructions: GeometryConstruction[];
  stepCount: number;
};
export type GeometryIssue = { code: string; message: string; elementId?: string };
export type GeometryPrimitive =
  | { id: string; kind: "point"; x: number; y: number; emphasis: "none" | "focus" | "ghost"; label?: string }
  | { id: string; kind: "path"; points: GeometryPoint[]; closed: boolean; emphasis: "none" | "focus" | "ghost"; label?: string }
  | { id: string; kind: "circle"; center: GeometryPoint; radius: number; emphasis: "none" | "focus" | "ghost"; label?: string }
  | { id: string; kind: "angle"; vertex: GeometryPoint; from: GeometryPoint; to: GeometryPoint; radius: number; emphasis: "none" | "focus" | "ghost"; label?: string }
  | { id: string; kind: "label" | "measurement"; targetId: string; text: string; offset: GeometryPoint; emphasis: "none" | "focus" | "ghost" };
export type CompiledGeometry = {
  lessonId: string;
  stepCount: number;
  primitives: Array<GeometryPrimitive & { visibleFromStep: number }>;
  issues: GeometryIssue[];
};
const MAX_CONSTRUCTIONS = 250;
const MAX_STEPS = 500;
const MAX_TEXT = 300;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= MAX_TEXT;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const inRange = (value: unknown, min: number, max: number): value is number =>
  finite(value) && value >= min && value <= max;
const validPoint = (value: unknown): value is GeometryPoint =>
  isRecord(value) && inRange(value.x, 0, 1) && inRange(value.y, 0, 1);
const validRefs = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.length <= 20 &&
  value.every((item) => isText(item)) && new Set(value).size === value.length;
const emphasis = (value: unknown): "none" | "focus" | "ghost" =>
  value === "focus" || value === "ghost" ? value : "none";
const distance = (a: GeometryPoint, b: GeometryPoint) => Math.hypot(b.x - a.x, b.y - a.y);

function baseValid(item: Record<string, unknown>, stepCount: number): boolean {
  return isText(item.id) && validRefs(item.sourceBlockIds) &&
    inRange(item.visibleFromStep, 0, stepCount - 1) &&
    (item.emphasis === undefined || ["none", "focus", "ghost"].includes(String(item.emphasis))) &&
    (item.label === undefined || isText(item.label));
}
function references(item: Record<string, unknown>): string[] {
  switch (item.type) {
    case "segment": case "line": case "ray": return [String(item.from), String(item.to)];
    case "circle": return [String(item.center)];
    case "angle": return [String(item.vertex), String(item.from), String(item.to)];
    case "polygon": return Array.isArray(item.points) ? item.points.map(String) : [];
    case "parallel": case "perpendicular": return [String(item.through), String(item.toLineId)];
    case "label": case "measurement": return [String(item.targetId)];
    default: return [];
  }
}
function validateShape(item: Record<string, unknown>): boolean {
  switch (item.type) {
    case "point": return validPoint(item.at);
    case "segment": case "line": case "ray": return isText(item.from) && isText(item.to);
    case "circle": return isText(item.center) && inRange(item.radius, 0.001, 1);
    case "angle": return isText(item.vertex) && isText(item.from) && isText(item.to) &&
      (item.radius === undefined || inRange(item.radius, 0.02, 0.4));
    case "polygon": return Array.isArray(item.points) && item.points.length >= 3 &&
      item.points.length <= 100 && item.points.every(isText) && new Set(item.points).size === item.points.length &&
      (item.closed === undefined || typeof item.closed === "boolean");
    case "parallel": case "perpendicular": return isText(item.through) && isText(item.toLineId) &&
      (item.extent === undefined || inRange(item.extent, 0.01, 2));
    case "label": return isText(item.targetId) && isText(item.text) &&
      (item.offset === undefined || validPoint(item.offset));
    case "measurement": return isText(item.targetId) && isText(item.value) &&
      (item.unit === undefined || isText(item.unit));
    default: return false;
  }
}
function lineThrough(a: GeometryPoint, b: GeometryPoint, through: GeometryPoint, perpendicular: boolean, extent: number): GeometryPoint[] | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-8) return null;
  const ux = perpendicular ? -dy / length : dx / length;
  const uy = perpendicular ? dx / length : dy / length;
  let low = -extent, high = extent;
  for (const [origin, direction] of [[through.x, ux], [through.y, uy]] as const) {
    if (Math.abs(direction) < 1e-10) {
      if (origin < 0 || origin > 1) return null;
      continue;
    }
    const first = (0 - origin) / direction;
    const second = (1 - origin) / direction;
    low = Math.max(low, Math.min(first, second));
    high = Math.min(high, Math.max(first, second));
  }
  if (high - low < 1e-8) return null;
  return [
    { x: through.x + ux * low, y: through.y + uy * low },
    { x: through.x + ux * high, y: through.y + uy * high },
  ];
}

export function inspectGeometryConstruction(
  lessonId: string,
  sourceBlockIds: string[],
  document: unknown,
): GeometryIssue[] {
  const issues: GeometryIssue[] = [];
  if (!isText(lessonId) || !Array.isArray(sourceBlockIds) || !validRefs(sourceBlockIds)) {
    return [{ code: "invalid-lesson-evidence", message: "معرّف الدرس أو كتل أدلة المصدر غير صالحة." }];
  }
  if (!isRecord(document) || document.schemaVersion !== "lesson-geometry/1.0" ||
      document.lessonId !== lessonId || !inRange(document.stepCount, 1, MAX_STEPS) ||
      !Array.isArray(document.constructions) || document.constructions.length === 0 ||
      document.constructions.length > MAX_CONSTRUCTIONS) {
    return [{ code: "invalid-document", message: "مخطط الإنشاء الهندسي غير صالح أو خارج الحدود." }];
  }
  const availableBlocks = new Set(sourceBlockIds);
  const ids = new Set<string>();
  const byId = new Map<string, Record<string, unknown>>();
  for (const raw of document.constructions) {
    if (!isRecord(raw) || !baseValid(raw, document.stepCount as number) || !validateShape(raw)) {
      issues.push({ code: "invalid-construction", message: "توجد خطوة إنشاء هندسي غير صالحة.", ...(isRecord(raw) && isText(raw.id) ? { elementId: raw.id } : {}) });
      continue;
    }
    if (ids.has(raw.id as string)) issues.push({ code: "duplicate-id", message: "معرّف عنصر هندسي مكرر.", elementId: raw.id as string });
    ids.add(raw.id as string);
    byId.set(raw.id as string, raw);
    for (const blockId of raw.sourceBlockIds as string[]) {
      if (!availableBlocks.has(blockId)) issues.push({ code: "unknown-source-block", message: "عنصر هندسي مرتبط بكتلة مصدر غير موجودة.", elementId: raw.id as string });
    }
  }
  // References must point backwards to already-declared objects: this prevents
  // forward references, cycles and hidden dependency chains.
  const declared = new Set<string>();
  for (const raw of document.constructions) {
    if (!isRecord(raw) || !isText(raw.id) || !byId.has(raw.id)) continue;
    for (const ref of references(raw)) {
      const dependency = byId.get(ref);
      if (!declared.has(ref) || !dependency) {
        issues.push({ code: "invalid-dependency-order", message: "يجب تعريف النقاط والعناصر التابعة قبل استخدامها.", elementId: raw.id });
        continue;
      }
      const requiredPointRefs =
        raw.type === "segment" || raw.type === "line" || raw.type === "ray" ? [String(raw.from), String(raw.to)] :
        raw.type === "circle" ? [String(raw.center)] :
        raw.type === "angle" ? [String(raw.vertex), String(raw.from), String(raw.to)] :
        raw.type === "polygon" ? (raw.points as string[]) :
        raw.type === "parallel" || raw.type === "perpendicular" ? [String(raw.through)] : [];
      if (requiredPointRefs.includes(ref) && dependency.type !== "point") {
        issues.push({ code: "invalid-point-dependency", message: "هذا الإنشاء يتطلب نقطة هندسية في موضع المرجع المحدد.", elementId: raw.id as string });
      }
      if ((raw.type === "parallel" || raw.type === "perpendicular") && ref === String(raw.toLineId) &&
          dependency.type !== "line" && dependency.type !== "segment" && dependency.type !== "ray") {
        issues.push({ code: "invalid-line-dependency", message: "الإنشاء المتوازي أو العمودي يتطلب خطاً أو قطعة مستقيمة أو شعاعاً.", elementId: raw.id });
      }
      if (raw.type === "label" || raw.type === "measurement") {
        if (!["point", "segment", "line", "ray", "circle", "angle", "polygon", "parallel", "perpendicular"].includes(String(dependency.type))) {
          issues.push({ code: "invalid-annotation-target", message: "التسمية أو القياس يجب أن يرتبط بعنصر هندسي.", elementId: raw.id });
        }
      }
    }
    if (raw.type === "segment" || raw.type === "line" || raw.type === "ray") {
      const a = byId.get(String(raw.from)), b = byId.get(String(raw.to));
      if (a?.type === "point" && b?.type === "point" && distance(a.at as GeometryPoint, b.at as GeometryPoint) < 1e-8) {
        issues.push({ code: "degenerate-line", message: "لا يمكن إنشاء خط من نقطتين متطابقتين.", elementId: raw.id });
      }
    }
    if (raw.type === "angle") {
      const v = byId.get(String(raw.vertex)), a = byId.get(String(raw.from)), b = byId.get(String(raw.to));
      if ([v, a, b].every((entry) => entry?.type === "point")) {
        const p = v!.at as GeometryPoint, p1 = a!.at as GeometryPoint, p2 = b!.at as GeometryPoint;
        if (distance(p, p1) < 1e-8 || distance(p, p2) < 1e-8 ||
            Math.abs((p1.x-p.x)*(p2.y-p.y) - (p1.y-p.y)*(p2.x-p.x)) < 1e-8) {
          issues.push({ code: "degenerate-angle", message: "الزاوية تحتاج إلى ضلعين غير منعدمين وغير متطابقين في الاتجاه.", elementId: raw.id });
        }
      }
    }
    if (raw.type === "polygon") {
      const pts = (raw.points as string[]).map((id) => byId.get(id)).filter((entry) => entry?.type === "point")
        .map((entry) => entry!.at as GeometryPoint);
      if (pts.length === (raw.points as string[]).length) {
        const area = pts.reduce((sum, p, i) => {
          const next = pts[(i + 1) % pts.length];
          return sum + p.x * next.y - next.x * p.y;
        }, 0) / 2;
        if (Math.abs(area) < 1e-8) issues.push({ code: "degenerate-polygon", message: "مساحة المضلع تساوي صفراً.", elementId: raw.id });
      }
    }
    declared.add(raw.id as string);
  }
  return issues;
}

export function compileGeometryConstruction(
  lessonId: string,
  sourceBlockIds: string[],
  document: unknown,
): CompiledGeometry {
  const issues = inspectGeometryConstruction(lessonId, sourceBlockIds, document);
  if (issues.length || !isRecord(document)) return { lessonId, stepCount: 0, primitives: [], issues };
  const items = document.constructions as GeometryConstruction[];
  const points = new Map<string, GeometryPoint>();
  const lines = new Map<string, GeometryPoint[]>();
  const primitives: CompiledGeometry["primitives"] = [];
  for (const item of items) {
    const meta = { visibleFromStep: item.visibleFromStep };
    const style = { emphasis: emphasis(item.emphasis), ...(item.label ? { label: item.label } : {}) };
    if (item.type === "point") {
      points.set(item.id, item.at);
      primitives.push({ id: item.id, kind: "point", x: item.at.x, y: item.at.y, ...style, ...meta });
    } else if (item.type === "segment" || item.type === "line" || item.type === "ray") {
      const pair = [points.get(item.from)!, points.get(item.to)!];
      lines.set(item.id, pair);
      primitives.push({ id: item.id, kind: "path", points: pair, closed: false, ...style, ...meta });
    } else if (item.type === "circle") {
      primitives.push({ id: item.id, kind: "circle", center: points.get(item.center)!, radius: item.radius, ...style, ...meta });
    } else if (item.type === "angle") {
      primitives.push({ id: item.id, kind: "angle", vertex: points.get(item.vertex)!, from: points.get(item.from)!, to: points.get(item.to)!, radius: item.radius ?? 0.08, ...style, ...meta });
    } else if (item.type === "polygon") {
      primitives.push({ id: item.id, kind: "path", points: item.points.map((id) => points.get(id)!), closed: item.closed !== false, ...style, ...meta });
    } else if (item.type === "parallel" || item.type === "perpendicular") {
      const source = lines.get(item.toLineId)!;
      const pair = lineThrough(source[0], source[1], points.get(item.through)!, item.type === "perpendicular", item.extent ?? 0.5)!;
      lines.set(item.id, pair);
      primitives.push({ id: item.id, kind: "path", points: pair, closed: false, ...style, ...meta });
    } else if (item.type === "label" || item.type === "measurement") {
      primitives.push({ id: item.id, kind: item.type, targetId: item.targetId,
        text: item.type === "label" ? item.text : item.value + (item.unit ? " " + item.unit : ""),
        offset: item.type === "label" ? item.offset ?? { x: 0.02, y: -0.03 } : { x: 0.02, y: -0.03 }, ...style, ...meta });
    }
  }
  return { lessonId, stepCount: document.stepCount as number, primitives, issues: [] };
}

/** Return a deterministic construction snapshot. No wall-clock or random state is used. */
export function getGeometryConstructionState(
  compiled: CompiledGeometry,
  step: number,
  reducedMotion = false,
): GeometryPrimitive[] {
  if (!isRecord(compiled) || !isText(compiled.lessonId) ||
      !inRange(compiled.stepCount, 1, MAX_STEPS) ||
      !Array.isArray(compiled.issues) || compiled.issues.length !== 0 ||
      !Array.isArray(compiled.primitives) || compiled.primitives.length === 0 ||
      compiled.primitives.length > MAX_CONSTRUCTIONS || !finite(step)) return [];

  // Treat compiled snapshots as untrusted data: they may have come from storage,
  // a stale client, or a caller that bypassed compileGeometryConstruction.
  const ids = new Set<string>();
  for (const raw of compiled.primitives) {
    if (!isRecord(raw) || !isText(raw.id) || ids.has(raw.id) ||
        !inRange(raw.visibleFromStep, 0, compiled.stepCount - 1) ||
        !["none", "focus", "ghost"].includes(String(raw.emphasis))) return [];
    ids.add(raw.id);
    if (raw.kind === "point") {
      if (!inRange(raw.x, 0, 1) || !inRange(raw.y, 0, 1)) return [];
    } else if (raw.kind === "path") {
      if (!Array.isArray(raw.points) || raw.points.length < 2 ||
          (raw.closed === true && raw.points.length < 3) ||
          !raw.points.every(validPoint) || typeof raw.closed !== "boolean") return [];
    } else if (raw.kind === "circle") {
      if (!validPoint(raw.center) || !inRange(raw.radius, 0.001, 1)) return [];
    } else if (raw.kind === "angle") {
      if (!validPoint(raw.vertex) || !validPoint(raw.from) || !validPoint(raw.to) ||
          !inRange(raw.radius, 0.02, 0.4)) return [];
    } else if (raw.kind === "label" || raw.kind === "measurement") {
      if (!isText(raw.targetId) || !isText(raw.text) || !validPoint(raw.offset)) return [];
    } else return [];
    if (raw.label !== undefined && !isText(raw.label)) return [];
  }
  // Annotation primitives must point to an existing drawable primitive, not
  // to themselves or to another annotation. Snapshots can be restored from
  // storage, so this relationship is revalidated independently of compilation.
  for (const raw of compiled.primitives) {
    if (raw.kind !== "label" && raw.kind !== "measurement") continue;
    const target = compiled.primitives.find((candidate) => candidate.id === raw.targetId);
    if (!target || target.id === raw.id || target.kind === "label" || target.kind === "measurement") return [];
  }

  const current = Math.max(0, Math.min(compiled.stepCount - 1, Math.floor(step)));
  return compiled.primitives
    .filter((primitive) => primitive.visibleFromStep <= current)
    .map(({ visibleFromStep, ...primitive }) => ({
      ...primitive,
      emphasis: reducedMotion === true && primitive.emphasis === "ghost" ? "none" : primitive.emphasis,
    }));
}
