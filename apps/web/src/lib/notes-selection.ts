import type { InkStroke, NotePage } from "./notes/editor/types";

export type SelectionPoint = { x: number; y: number };
export type SelectionBounds = { x: number; y: number; width: number; height: number };
export type NoteElement = NotePage["elements"][number];

const EPSILON = 1e-7;

export function normalizeLasso(points: SelectionPoint[], minimumDistance = 1.5): SelectionPoint[] {
  const safeDistance = Number.isFinite(minimumDistance) ? Math.max(0, minimumDistance) : 1.5;
  const result: SelectionPoint[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const next = { x: Math.max(0, Math.min(1000, point.x)), y: Math.max(0, Math.min(1000, point.y)) };
    const previous = result[result.length - 1];
    if (!previous || Math.hypot(next.x - previous.x, next.y - previous.y) >= safeDistance) result.push(next);
  }
  if (result.length > 2 && Math.hypot(result[0].x - result[result.length - 1].x, result[0].y - result[result.length - 1].y) < safeDistance) {
    result[result.length - 1] = result[0];
  }
  return result;
}

export function pointInLasso(point: SelectionPoint, polygon: SelectionPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    const cross = (point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y);
    const within = point.x >= Math.min(a.x, b.x) - EPSILON && point.x <= Math.max(a.x, b.x) + EPSILON
      && point.y >= Math.min(a.y, b.y) - EPSILON && point.y <= Math.max(a.y, b.y) + EPSILON;
    if (Math.abs(cross) <= EPSILON && within) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function getNoteElementBounds(element: NoteElement): SelectionBounds | null {
  if (element.type === "text" || element.type === "shape") {
    const x = element.x * 1000, y = element.y * 1000, width = element.width * 1000, height = element.height * 1000;
    const angle = ((element.rotationDeg ?? 0) * Math.PI) / 180;
    if (Math.abs(angle) <= EPSILON) return { x, y, width, height };
    const centerX = x + width / 2, centerY = y + height / 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const corners = [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }]
      .map((point) => ({ x: centerX + (point.x - centerX) * cos - (point.y - centerY) * sin, y: centerY + (point.x - centerX) * sin + (point.y - centerY) * cos }));
    const left = Math.min(...corners.map((point) => point.x)), top = Math.min(...corners.map((point) => point.y));
    const right = Math.max(...corners.map((point) => point.x)), bottom = Math.max(...corners.map((point) => point.y));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }
  if (!element.points.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of element.points) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  const padding = Math.max(0, element.width / 2);
  return { x: minX - padding, y: minY - padding, width: maxX - minX + padding * 2, height: maxY - minY + padding * 2 };
}

function segmentsIntersect(a: SelectionPoint, b: SelectionPoint, c: SelectionPoint, d: SelectionPoint): boolean {
  const orient = (p: SelectionPoint, q: SelectionPoint, r: SelectionPoint) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const on = (p: SelectionPoint, q: SelectionPoint, r: SelectionPoint) =>
    Math.abs(orient(p, q, r)) <= EPSILON && r.x >= Math.min(p.x, q.x) - EPSILON && r.x <= Math.max(p.x, q.x) + EPSILON
      && r.y >= Math.min(p.y, q.y) - EPSILON && r.y <= Math.max(p.y, q.y) + EPSILON;
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return (o1 * o2 < 0 && o3 * o4 < 0) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}

/** Returns the visible four-corner footprint for rectangular objects (including rotation). */
export function getNoteElementPolygon(element: NoteElement): SelectionPoint[] | null {
  if (element.type === "text" || element.type === "shape") {
    const x = element.x * 1000, y = element.y * 1000;
    const width = element.width * 1000, height = element.height * 1000;
    const center = { x: x + width / 2, y: y + height / 2 };
    const radians = ((element.rotationDeg ?? 0) * Math.PI) / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    return [
      { x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height },
    ].map((point) => {
      const dx = point.x - center.x, dy = point.y - center.y;
      return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
    });
  }
  const bounds = getNoteElementBounds(element);
  if (!bounds) return null;
  return [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
  ];
}


function distanceToSegment(point: SelectionPoint, start: SelectionPoint, end: SelectionPoint): number {
  const dx = end.x - start.x, dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared <= EPSILON) return Math.hypot(point.x - start.x, point.y - start.y);
  const projection = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + projection * dx), point.y - (start.y + projection * dy));
}

function distanceToStroke(point: SelectionPoint, stroke: InkStroke): number {
  if (!stroke.points.length) return Infinity;
  if (stroke.points.length === 1) return Math.hypot(point.x - stroke.points[0].x, point.y - stroke.points[0].y);
  let minimum = Infinity;
  for (let index = 1; index < stroke.points.length; index += 1) {
    minimum = Math.min(minimum, distanceToSegment(point, stroke.points[index - 1], stroke.points[index]));
  }
  return minimum;
}

/**
 * Finds the closest visible element under a tap. Coordinates and tolerance use the
 * normalized 0..1000 page space; later elements win equal-distance ties (topmost).
 */
export function hitTestNoteElements(
  elements: NoteElement[],
  point: SelectionPoint,
  tolerance = 12,
): string | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const safeTolerance = Number.isFinite(tolerance) ? Math.max(0, tolerance) : 12;
  let winner: string | null = null;
  let bestDistance = Infinity;
  let bestPaintOrder = -1;
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    let distance = Infinity;
    if (element.type === "ink") {
      distance = Math.max(0, distanceToStroke(point, element) - Math.max(0, element.width) / 2);
    } else if (element.type === "shape") {
      // The retained source path is a more faithful hit target than the shape's
      // rectangular editing frame, especially for arrows, curves and ellipses.
      distance = Math.max(0, distanceToStroke(point, element.sourceStroke) - Math.max(0, element.strokeWidth) / 2);
    } else {
      const polygon = getNoteElementPolygon(element);
      if (polygon && pointInLasso(point, polygon)) distance = 0;
      else if (polygon) {
        for (let edge = 0; edge < polygon.length; edge += 1) {
          distance = Math.min(distance, distanceToSegment(point, polygon[edge], polygon[(edge + 1) % polygon.length]));
        }
      }
    }
    const layerPriority = element.type === "ink" ? 0 : element.type === "shape" ? 1 : 2;
    const paintOrder = layerPriority * (elements.length + 1) + index;
    if (distance <= safeTolerance && (distance < bestDistance - EPSILON
      || (Math.abs(distance - bestDistance) <= EPSILON && paintOrder > bestPaintOrder))) {
      bestDistance = distance;
      bestPaintOrder = paintOrder;
      winner = element.id;
    }
  }
  return winner;
}

export function lassoSelectElements(elements: NoteElement[], rawPolygon: SelectionPoint[]): string[] {
  const polygon = normalizeLasso(rawPolygon);
  if (polygon.length < 3) return [];
  const selected: string[] = [];
  for (const element of elements) {
    const footprint = getNoteElementPolygon(element);
    if (!footprint) continue;
    const hit = footprint.some((point) => pointInLasso(point, polygon))
      || polygon.some((point) => pointInLasso(point, footprint))
      || footprint.some((point, index) => polygon.some((lassoPoint, edge) =>
        segmentsIntersect(point, footprint[(index + 1) % footprint.length], lassoPoint, polygon[(edge + 1) % polygon.length])));
    if (hit) selected.push(element.id);
  }
  return selected;
}

export function translateNoteElement(element: NoteElement, delta: SelectionPoint): NoteElement {
  const bounds = getNoteElementBounds(element);
  if (!bounds) return element;
  const dx = Math.max(-bounds.x, Math.min(1000 - bounds.x - bounds.width, Number.isFinite(delta.x) ? delta.x : 0));
  const dy = Math.max(-bounds.y, Math.min(1000 - bounds.y - bounds.height, Number.isFinite(delta.y) ? delta.y : 0));
  if (element.type === "text" || element.type === "shape") {
    const moved = { ...element, x: element.x + dx / 1000, y: element.y + dy / 1000 };
    if (moved.type === "shape") return { ...moved, sourceStroke: translateStroke(moved.sourceStroke, dx, dy) };
    return moved;
  }
  return translateStroke(element, dx, dy);
}

function translateStroke(stroke: InkStroke, dx: number, dy: number): InkStroke {
  return { ...stroke, points: stroke.points.map((point) => ({ ...point, x: point.x + dx, y: point.y + dy })) };
}

export function duplicateNoteElements(elements: NoteElement[], selectedIds: string[], createId: () => string, offset = 24): NoteElement[] {
  const selected = new Set(selectedIds);
  const source = elements.filter((element) => selected.has(element.id));
  const bounds = getSelectionBounds(source, selectedIds);
  const requestedOffset = Number.isFinite(offset) ? offset : 24;
  const dx = bounds ? Math.max(-bounds.x, Math.min(1000 - bounds.x - bounds.width, requestedOffset)) : 0;
  const dy = bounds ? Math.max(-bounds.y, Math.min(1000 - bounds.y - bounds.height, requestedOffset)) : 0;
  return source.map((element) => {
    const copyId = createId();
    if (element.type === "ink") return { ...translateNoteElement({ ...element, id: copyId }, { x: dx, y: dy }), id: copyId };
    if (element.type === "text") return { ...translateNoteElement({ ...element, id: copyId }, { x: dx, y: dy }), id: copyId };
    const sourceStroke = { ...element.sourceStroke, id: createId() };
    return { ...translateNoteElement({ ...element, id: copyId, sourceStroke }, { x: dx, y: dy }), id: copyId };
  });
}

export function isSelectionWithinDocumentBudget(currentCount: number, requestedCount: number, maximum: number): boolean {
  return Number.isInteger(currentCount) && Number.isInteger(requestedCount) && Number.isInteger(maximum)
    && currentCount >= 0 && requestedCount >= 0 && maximum >= 0 && currentCount + requestedCount <= maximum;
}

export function getSelectionBounds(elements: NoteElement[], selectedIds: string[]): SelectionBounds | null {
  const selected = new Set(selectedIds);
  const bounds = elements.filter((element) => selected.has(element.id)).map(getNoteElementBounds).filter((value): value is SelectionBounds => value !== null);
  if (!bounds.length) return null;
  const left = Math.min(...bounds.map((value) => value.x));
  const top = Math.min(...bounds.map((value) => value.y));
  const right = Math.max(...bounds.map((value) => value.x + value.width));
  const bottom = Math.max(...bounds.map((value) => value.y + value.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export type SelectionResizeResult = { elements: NoteElement[]; scaleX: number; scaleY: number; bounds: SelectionBounds };

function scaleStroke(stroke: InkStroke, originX: number, originY: number, scaleX: number, scaleY: number): InkStroke {
  return {
    ...stroke,
    width: stroke.width * Math.sqrt(scaleX * scaleY),
    points: stroke.points.map((point) => ({
      ...point,
      x: originX + (point.x - originX) * scaleX,
      y: originY + (point.y - originY) * scaleY,
    })),
  };
}

/** Scale a selected group from its top-left anchor, preserving relative geometry and page bounds. */
export function resizeNoteElements(
  elements: NoteElement[],
  selectedIds: string[],
  requestedScaleX: number,
  requestedScaleY: number,
  preserveAspectRatio = false,
): SelectionResizeResult | null {
  const bounds = getSelectionBounds(elements, selectedIds);
  if (!bounds || bounds.width <= EPSILON || bounds.height <= EPSILON) return null;
  const selected = new Set(selectedIds);
  const maximumScaleX = Math.min(4, (1000 - bounds.x) / bounds.width);
  const maximumScaleY = Math.min(4, (1000 - bounds.y) / bounds.height);
  const minimumScaleX = Math.min(0.12, maximumScaleX);
  const minimumScaleY = Math.min(0.12, maximumScaleY);
  let scaleX = Math.max(minimumScaleX, Math.min(maximumScaleX, Number.isFinite(requestedScaleX) ? requestedScaleX : 1));
  let scaleY = Math.max(minimumScaleY, Math.min(maximumScaleY, Number.isFinite(requestedScaleY) ? requestedScaleY : 1));
  if (preserveAspectRatio) {
    const uniformScale = Math.min(scaleX, scaleY);
    scaleX = uniformScale;
    scaleY = uniformScale;
  }
  const transformed = elements.map((element) => {
    if (!selected.has(element.id)) return element;
    if (element.type === "text") {
      return {
        ...element,
        x: bounds.x / 1000 + (element.x - bounds.x / 1000) * scaleX,
        y: bounds.y / 1000 + (element.y - bounds.y / 1000) * scaleY,
        width: element.width * scaleX,
        height: element.height * scaleY,
        fontSize: Math.max(8, Math.min(96, element.fontSize * Math.sqrt(scaleX * scaleY))),
      };
    }
    if (element.type === "ink") return scaleStroke(element, bounds.x, bounds.y, scaleX, scaleY);
    const sourceStroke = scaleStroke(element.sourceStroke, bounds.x, bounds.y, scaleX, scaleY);
    return {
      ...element,
      x: bounds.x / 1000 + (element.x - bounds.x / 1000) * scaleX,
      y: bounds.y / 1000 + (element.y - bounds.y / 1000) * scaleY,
      width: element.width * scaleX,
      height: element.height * scaleY,
      strokeWidth: element.strokeWidth * Math.sqrt(scaleX * scaleY),
      sourceStroke,
    };
  });
  return {
    elements: transformed,
    scaleX,
    scaleY,
    bounds: { x: bounds.x, y: bounds.y, width: bounds.width * scaleX, height: bounds.height * scaleY },
  };
}


function rotatePoint(point: SelectionPoint, center: SelectionPoint, radians: number): SelectionPoint {
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const x = point.x - center.x, y = point.y - center.y;
  return { x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos };
}

function rotateStroke(stroke: InkStroke, center: SelectionPoint, radians: number): InkStroke {
  return { ...stroke, points: stroke.points.map((point) => ({ ...point, ...rotatePoint(point, center, radians) })) };
}

/** Rotate a mixed selection around its visual center and keep the complete group inside the page. */
export function rotateNoteElements(elements: NoteElement[], selectedIds: string[], deltaDegrees: number): NoteElement[] | null {
  const bounds = getSelectionBounds(elements, selectedIds);
  if (!bounds || !Number.isFinite(deltaDegrees) || Math.abs(deltaDegrees) <= EPSILON) return null;
  const selected = new Set(selectedIds);
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const radians = (deltaDegrees * Math.PI) / 180;
  const rotated = elements.map((element) => {
    if (!selected.has(element.id)) return element;
    if (element.type === "ink") return rotateStroke(element, center, radians);
    if (element.type === "shape") {
      const rotatedCenter = rotatePoint({ x: (element.x + element.width / 2) * 1000, y: (element.y + element.height / 2) * 1000 }, center, radians);
      return {
        ...element,
        x: (rotatedCenter.x - element.width * 500) / 1000,
        y: (rotatedCenter.y - element.height * 500) / 1000,
        rotationDeg: (((element.rotationDeg ?? 0) + deltaDegrees) % 360 + 360) % 360,
        sourceStroke: rotateStroke(element.sourceStroke, center, radians),
      };
    }
    const rotatedCenter = rotatePoint({ x: (element.x + element.width / 2) * 1000, y: (element.y + element.height / 2) * 1000 }, center, radians);
    return {
      ...element,
      x: (rotatedCenter.x - element.width * 500) / 1000,
      y: (rotatedCenter.y - element.height * 500) / 1000,
      rotationDeg: (((element.rotationDeg ?? 0) + deltaDegrees) % 360 + 360) % 360,
    };
  });
  const nextBounds = getSelectionBounds(rotated, selectedIds);
  if (!nextBounds) return rotated;
  const dx = Math.max(-nextBounds.x, Math.min(1000 - nextBounds.x - nextBounds.width, 0));
  const dy = Math.max(-nextBounds.y, Math.min(1000 - nextBounds.y - nextBounds.height, 0));
  if (Math.abs(dx) <= EPSILON && Math.abs(dy) <= EPSILON) return rotated;
  return rotated.map((element) => {
    if (!selected.has(element.id)) return element;
    if (element.type === "text" || element.type === "shape") {
      const moved = { ...element, x: element.x + dx / 1000, y: element.y + dy / 1000 };
      return element.type === "shape" ? { ...moved, sourceStroke: translateStroke(element.sourceStroke, dx, dy) } : moved;
    }
    return translateStroke(element, dx, dy);
  });
}
