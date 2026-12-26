import type { InkStroke } from "./notes/editor/types";

export type EraserPoint = { x: number; y: number };

function distanceToSegment(point: EraserPoint, start: EraserPoint, end: EraserPoint) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared <= 1e-9) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function interpolate(a: InkStroke["points"][number], b: InkStroke["points"][number], t: number) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    pressure: (a.pressure ?? 0.5) + ((b.pressure ?? 0.5) - (a.pressure ?? 0.5)) * t,
  };
}

/** Return untouched fragments of a stroke after a circular eraser pass. */
export function eraseStrokeAtPoint(stroke: InkStroke, center: EraserPoint, radius: number, scaleY = 1): InkStroke[] {
  const safeRadius = Number.isFinite(radius) ? Math.max(0, radius) : 0;
  const verticalScale = Number.isFinite(scaleY) && scaleY > 0 ? scaleY : 1;
  const scaledCenter = { x: center.x, y: center.y * verticalScale };
  const points = stroke.points;
  if (!points.length) return [];
  if (points.length === 1) {
    return Math.hypot(points[0].x - scaledCenter.x, points[0].y * verticalScale - scaledCenter.y) <= safeRadius
      ? []
      : [stroke];
  }

  const fragments: Array<Array<InkStroke["points"][number]>> = [];
  let current: Array<InkStroke["points"][number]> = [];
  const pushCurrent = () => {
    if (current.length) fragments.push(current);
    current = [];
  };
  const isInside = (point: EraserPoint) => Math.hypot(point.x - scaledCenter.x, point.y * verticalScale - scaledCenter.y) <= safeRadius;

  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    const scaledA = { x: a.x, y: a.y * verticalScale };
    const scaledB = { x: b.x, y: b.y * verticalScale };
    const dx = scaledB.x - scaledA.x;
    const dy = scaledB.y - scaledA.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared <= 1e-9) {
      if (!isInside(a)) {
        if (!current.length) current.push({ ...a });
        current.push({ ...b });
      } else pushCurrent();
      continue;
    }

    const fx = scaledA.x - scaledCenter.x;
    const fy = scaledA.y - scaledCenter.y;
    const projection = -(fx * dx + fy * dy) / lengthSquared;
    const discriminant = (fx * dx + fy * dy) ** 2 - lengthSquared * (fx * fx + fy * fy - safeRadius ** 2);
    let enter = 0;
    let exit = 0;
    let intersects = discriminant >= 0;
    if (intersects) {
      const root = Math.sqrt(Math.max(0, discriminant));
      enter = Math.max(0, Math.min(1, (projection * lengthSquared - root) / lengthSquared));
      exit = Math.max(0, Math.min(1, (projection * lengthSquared + root) / lengthSquared));
      intersects = exit >= enter && distanceToSegment(scaledCenter, scaledA, scaledB) <= safeRadius;
    }

    if (!intersects) {
      if (!current.length) current.push({ ...a });
      current.push({ ...b });
      continue;
    }

    if (enter > 0) {
      const before = interpolate(a, b, enter);
      if (!current.length) current.push({ ...a });
      current.push(before);
    }
    pushCurrent();
    if (exit < 1) current.push(interpolate(a, b, exit), { ...b });
  }
  pushCurrent();

  return fragments
    .filter((fragment) => fragment.length >= 2 && fragment.some((point, index) => index > 0 && Math.hypot(point.x - fragment[index - 1].x, (point.y - fragment[index - 1].y) * verticalScale) > 0.01))
    .map((fragment, index) => ({
      ...stroke,
      id: index === 0 ? stroke.id : createFragmentId(stroke.id, index),
      points: fragment,
    }));
}

function createFragmentId(sourceId: string, index: number) {
  const suffix = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 10);
  return sourceId + "-fragment-" + index + "-" + suffix;
}

export function isPointNearStroke(stroke: InkStroke, point: EraserPoint, radius: number, scaleY = 1, strokeRadius = stroke.width / 2) {
  const verticalScale = Number.isFinite(scaleY) && scaleY > 0 ? scaleY : 1;
  const scaledPoint = { x: point.x, y: point.y * verticalScale };
  const safeStrokeRadius = Number.isFinite(strokeRadius) ? Math.max(0, strokeRadius) : 0;
  const hitRadius = radius + safeStrokeRadius;
  if (stroke.points.length === 1) return Math.hypot(stroke.points[0].x - scaledPoint.x, stroke.points[0].y * verticalScale - scaledPoint.y) <= hitRadius;
  return stroke.points.slice(1).some((end, index) =>
    distanceToSegment(scaledPoint, { x: stroke.points[index].x, y: stroke.points[index].y * verticalScale }, { x: end.x, y: end.y * verticalScale }) <= hitRadius,
  );
}
