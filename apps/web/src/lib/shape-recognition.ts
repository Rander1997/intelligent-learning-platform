export type ShapePoint = { x: number; y: number };
export type RecognizedGeometry = {
  shape: "line" | "arrow" | "arc" | "curve" | "ellipse" | "circle" | "rectangle" | "square" | "triangle" | "diamond" | "pentagon" | "hexagon";
  controlPoints?: EditableControlPoint[];
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  rotation: number;
  confidence: number;
};

const distance = (a: ShapePoint, b: ShapePoint) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function simplify(points: ShapePoint[], tolerance: number): ShapePoint[] {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const a = points[first];
    const b = points[last];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy || 1;
    let maxDistance = tolerance;
    let maxIndex = -1;
    for (let i = first + 1; i < last; i += 1) {
      const point = points[i];
      const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1);
      const projected = { x: a.x + t * dx, y: a.y + t * dy };
      const error = distance(point, projected);
      if (error > maxDistance) {
        maxDistance = error;
        maxIndex = i;
      }
    }
    if (maxIndex >= 0) {
      keep[maxIndex] = 1;
      stack.push([first, maxIndex], [maxIndex, last]);
    }
  }
  return points.filter((_, index) => keep[index] === 1);
}

function turnAngle(a: ShapePoint, b: ShapePoint, c: ShapePoint): number {
  const first = Math.atan2(a.y - b.y, a.x - b.x);
  const second = Math.atan2(c.y - b.y, c.x - b.x);
  let delta = Math.abs(second - first);
  if (delta > Math.PI) delta = Math.PI * 2 - delta;
  return Math.PI - delta;
}

function anglesForOpenStroke(points: ShapePoint[]): number[] {
  if (points.length < 3) return [];
  return points.slice(1, -1).map((point, index) => turnAngle(points[index], point, points[index + 2]));
}

function polygonCornerAngles(points: ShapePoint[]): number[] {
  if (points.length < 3) return [];
  return points.map((point, index) => turnAngle(
    points[(index - 1 + points.length) % points.length],
    point,
    points[(index + 1) % points.length],
  )).filter((angle) => angle > Math.PI / 5);
}

function detectArrow(points: ShapePoint[], diagonal: number): { tip: ShapePoint; start: ShapePoint; firstWing: ShapePoint; secondWing: ShapePoint; confidence: number } | null {
  const start = points[0];
  const end = points[points.length - 1];
  const axisX = end.x - start.x;
  const axisY = end.y - start.y;
  const axisLength = Math.hypot(axisX, axisY) || 1;
  for (let i = 1; i < points.length - 3; i += 1) {
    for (let j = i + 2; j < points.length - 1; j += 1) {
      const tip = points[i];
      if (distance(tip, points[j]) > diagonal * 0.13) continue;
      const projection = ((tip.x - start.x) * axisX + (tip.y - start.y) * axisY) / (axisLength * axisLength);
      if (projection < 0.58) continue;
      const firstWing = points[i + 1];
      const secondWing = points[j + 1];
      const firstLength = distance(tip, firstWing);
      const secondLength = distance(tip, secondWing);
      if (firstLength < diagonal * 0.045 || secondLength < diagonal * 0.045) continue;
      const crossA = axisX * (firstWing.y - tip.y) - axisY * (firstWing.x - tip.x);
      const crossB = axisX * (secondWing.y - tip.y) - axisY * (secondWing.x - tip.x);
      if (crossA * crossB >= 0) continue;
      const ratio = Math.min(firstLength, secondLength) / Math.max(firstLength, secondLength);
      if (ratio < 0.28) continue;
      return { tip, start, firstWing, secondWing, confidence: clamp(0.78 + ratio * 0.18, 0.78, 0.96) };
    }
  }
  return null;
}


function detectArrowHeadFirst(points: ShapePoint[], diagonal: number): { tip: ShapePoint; start: ShapePoint; firstWing: ShapePoint; secondWing: ShapePoint; confidence: number } | null {
  // Common stylus gesture: draw both arrowhead wings first, return to the tip,
  // then pull the shaft away from the tip.
  if (points.length < 5) return null;
  const tip = points[0];
  const repeatedTip = points[2];
  const firstWing = points[1];
  const secondWing = points[3];
  const start = points[points.length - 1];
  if (distance(tip, repeatedTip) > diagonal * 0.13) return null;
  const firstLength = distance(tip, firstWing);
  const secondLength = distance(tip, secondWing);
  const shaftLength = distance(tip, start);
  if (firstLength < diagonal * 0.045 || secondLength < diagonal * 0.045 || shaftLength < diagonal * 0.2) return null;
  const axisX = tip.x - start.x;
  const axisY = tip.y - start.y;
  const crossA = axisX * (firstWing.y - tip.y) - axisY * (firstWing.x - tip.x);
  const crossB = axisX * (secondWing.y - tip.y) - axisY * (secondWing.x - tip.x);
  if (crossA * crossB >= 0) return null;
  const ratio = Math.min(firstLength, secondLength) / Math.max(firstLength, secondLength);
  if (ratio < 0.28) return null;
  return { tip, start, firstWing, secondWing, confidence: clamp(0.78 + ratio * 0.18, 0.78, 0.96) };
}

/** Builds an editable arrow from its four absolute points. */
function arrowGeometry(start: ShapePoint, tip: ShapePoint, first: ShapePoint, second: ShapePoint, confidence: number): RecognizedGeometry {
  const all = [start, tip, first, second];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const width = Math.max(24, Math.max(...xs) - Math.min(...xs));
  const height = Math.max(14, Math.max(...ys) - Math.min(...ys));
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const controlPoints = all.map((p) => ({ x: ((p.x - centerX) / width) * 100 + 50, y: ((p.y - centerY) / height) * 100 + 50 }));
  return { shape: "arrow", controlPoints, centerX, centerY, width, height, rotation: 0, confidence };
}

/** Symmetric head for a shaft, sized from what the user drew. */
function headedArrow(start: ShapePoint, tip: ShapePoint, headLength: number, confidence: number): RecognizedGeometry {
  const back = Math.atan2(start.y - tip.y, start.x - tip.x);
  const wing = (side: number) => ({ x: tip.x + Math.cos(back + side) * headLength, y: tip.y + Math.sin(back + side) * headLength });
  return arrowGeometry(start, tip, wing(Math.PI / 5.5), wing(-Math.PI / 5.5), confidence);
}

/** One-stroke arrows the strict detectors miss: a single barb or a closed triangular head. */
function detectLooseArrow(points: ShapePoint[]): RecognizedGeometry | null {
  const start = points[0];
  let tipIndex = 0;
  points.forEach((p, i) => { if (distance(start, p) > distance(start, points[tipIndex])) tipIndex = i; });
  const length = distance(start, points[tipIndex]);
  if (length < 40) return null;
  // The shaft ends at the first sample that reaches the tip area.
  const shaftEnd = points.findIndex((p) => distance(p, points[tipIndex]) <= length * 0.04);
  const tip = points[shaftEnd];
  const head = points.slice(shaftEnd + 1);
  if (shaftEnd < 2 || !head.length) return null;
  let travelled = 0;
  for (let i = 1; i <= shaftEnd; i += 1) travelled += distance(points[i - 1], points[i]);
  if (distance(start, tip) / Math.max(1, travelled) < 0.93) return null;
  const axis = Math.atan2(start.y - tip.y, start.x - tip.x);
  let headLength = 0;
  for (const p of head) {
    const size = distance(tip, p);
    if (size > length * 0.45) return null;
    if (size < length * 0.06) continue;
    const angle = Math.atan2(p.y - tip.y, p.x - tip.x) - axis;
    if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > Math.PI * 0.39) return null;
    headLength = Math.max(headLength, size);
  }
  if (headLength < length * 0.08) return null;
  const offAxis = head.some((p) => Math.abs((p.x - tip.x) * Math.sin(axis) - (p.y - tip.y) * Math.cos(axis)) > length * 0.05);
  return offAxis ? headedArrow(start, tip, headLength, 0.84) : null;
}

/** A separate "V" drawn at one end of an existing straight line turns it into an arrow. */
export function recognizeArrowHead(shaftStart: ShapePoint, shaftEnd: ShapePoint, head: ShapePoint[]): RecognizedGeometry | null {
  const length = distance(shaftStart, shaftEnd);
  if (length < 40 || head.length < 3) return null;
  for (const [start, tip] of [[shaftStart, shaftEnd], [shaftEnd, shaftStart]]) {
    const first = head[0];
    const last = head[head.length - 1];
    let apex = first;
    let far = 0;
    const chord = Math.max(1, distance(first, last));
    for (const p of head) {
      const off = Math.abs((last.x - first.x) * (p.y - first.y) - (last.y - first.y) * (p.x - first.x)) / chord;
      if (off > far) { far = off; apex = p; }
    }
    const a = distance(apex, first);
    const b = distance(apex, last);
    if (distance(apex, tip) > Math.max(14, length * 0.16) || far < 5) continue;
    if (Math.min(a, b) < 8 || Math.max(a, b) > length * 0.45 || Math.min(a, b) / Math.max(a, b) < 0.35) continue;
    const ux = (start.x - tip.x) / length;
    const uy = (start.y - tip.y) / length;
    const side = (p: ShapePoint) => (p.x - apex.x) * uy - (p.y - apex.y) * ux;
    const behind = (p: ShapePoint) => ((p.x - apex.x) * ux + (p.y - apex.y) * uy) / Math.max(1, distance(p, apex));
    if (side(first) * side(last) >= 0 || behind(first) < 0.3 || behind(last) < 0.3) continue;
    // Both halves of the V must be straight strokes, not curves or letters.
    let travelled = 0;
    for (let i = 1; i < head.length; i += 1) travelled += distance(head[i - 1], head[i]);
    if (travelled > (a + b) * 1.25) continue;
    return headedArrow(start, tip, (a + b) / 2, 0.9);
  }
  return null;
}

/** Total direction change of a closed outline: one full turn for simple shapes, two for stars. */
function totalTurning(points: ShapePoint[]): number {
  return points.reduce((sum, point, i) => sum + turnAngle(points[(i - 1 + points.length) % points.length], point, points[(i + 1) % points.length]), 0);
}

/** True when the raw stroke follows the ellipse more closely than its simplified polygon. */
function isRounder(raw: ShapePoint[], polygon: ShapePoint[], cx: number, cy: number, rx: number, ry: number): boolean {
  let round = 0;
  let straight = 0;
  for (const p of raw) {
    const radius = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) || 1;
    round += Math.abs(1 - 1 / radius) * Math.hypot(p.x - cx, p.y - cy);
    straight += Math.min(...polygon.map((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return distance(p, { x: a.x + dx * t, y: a.y + dy * t });
    }));
  }
  return round < straight * 0.85;
}

/** Levels a line that is within 3 degrees of horizontal, vertical or 45 degrees. */
function straightenLine(first: ShapePoint, last: ShapePoint): [ShapePoint, ShapePoint] {
  const angle = Math.atan2(last.y - first.y, last.x - first.x);
  const target = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  if (Math.abs(angle - target) > Math.PI / 60) return [first, last];
  const half = distance(first, last) / 2;
  const mx = (first.x + last.x) / 2;
  const my = (first.y + last.y) / 2;
  const dx = Math.cos(target) * half;
  const dy = Math.sin(target) * half;
  return [{ x: mx - dx, y: my - dy }, { x: mx + dx, y: my + dy }];
}

/**
 * Fast, offline geometric recognition for a single freehand stroke.
 * It deliberately returns null for ambiguous scribbles instead of guessing.
 */
export function recognizeGeometry(input: ShapePoint[], options: { straighten?: boolean } = {}): RecognizedGeometry | null {
  // Pointer streams can contain invalid samples after interrupted gestures or device transitions.
  const finiteInput = input.filter((point) =>
    Number.isFinite(point.x) && Number.isFinite(point.y) &&
    Math.abs(point.x) <= 1_000_000 && Math.abs(point.y) <= 1_000_000
  );
  if (finiteInput.length < 5) return null;
  const sampled = finiteInput.length > 700
    ? finiteInput.filter((_, index) => index % Math.ceil(finiteInput.length / 700) === 0 || index === finiteInput.length - 1)
    : finiteInput;
  const rawMinX = Math.min(...sampled.map((point) => point.x));
  const rawMaxX = Math.max(...sampled.map((point) => point.x));
  const rawMinY = Math.min(...sampled.map((point) => point.y));
  const rawMaxY = Math.max(...sampled.map((point) => point.y));
  const diagonal = Math.hypot(rawMaxX - rawMinX, rawMaxY - rawMinY);
  if (diagonal < 18) return null;
  const points = simplify(sampled, Math.max(2.2, diagonal * 0.035));
  const first = points[0];
  const last = points[points.length - 1];
  const rawPathLength = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
  const closed = distance(first, last) <= Math.max(10, diagonal * 0.12) && rawPathLength >= diagonal * 1.9;
  const minX = rawMinX;
  const maxX = rawMaxX;
  const minY = rawMinY;
  const maxY = rawMaxY;
  const width = maxX - minX;
  const height = maxY - minY;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));

  if (!closed) {
    // A learner may draw the shaft first or start at the arrowhead; test both stroke directions.
    const arrow = detectArrowHeadFirst(points, diagonal) ?? detectArrow(points, diagonal) ?? detectArrow([...points].reverse(), diagonal);
    if (arrow) {
      const [from, to] = options.straighten === false ? [arrow.start, arrow.tip] : straightenLine(arrow.start, arrow.tip);
      // Preserve the learner's actual head-wing vectors. If the shaft is
      // straightened, rotate both wings by the same angular adjustment.
      const originalAngle = Math.atan2(arrow.tip.y - arrow.start.y, arrow.tip.x - arrow.start.x);
      const adjustedAngle = Math.atan2(to.y - from.y, to.x - from.x);
      const rotation = adjustedAngle - originalAngle;
      const rotateWing = (wing: ShapePoint): ShapePoint => {
        const dx = wing.x - arrow.tip.x;
        const dy = wing.y - arrow.tip.y;
        return {
          x: to.x + dx * Math.cos(rotation) - dy * Math.sin(rotation),
          y: to.y + dx * Math.sin(rotation) + dy * Math.cos(rotation),
        };
      };
      return arrowGeometry(from, to, rotateWing(arrow.firstWing), rotateWing(arrow.secondWing), arrow.confidence);
    }
    const loose = detectLooseArrow(sampled) ?? detectLooseArrow([...sampled].reverse());
    if (loose) return loose;
    const directDistance = distance(first, last);
    const pathLength = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
    const straightness = directDistance / Math.max(1, pathLength);
    if (straightness >= 0.91) {
      const [from, to] = options.straighten === false ? [first, last] : straightenLine(first, last);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      return {
        shape: "line",
        controlPoints: [
          { x: ((from.x - ((from.x + to.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width)) * 100, y: ((from.y - ((from.y + to.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height)) * 100 },
          { x: ((to.x - ((from.x + to.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width)) * 100, y: ((to.y - ((from.y + to.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height)) * 100 },
        ],
        centerX: (from.x + to.x) / 2,
        centerY: (from.y + to.y) / 2,
        width: Math.max(24, width),
        height: Math.max(14, height),
        rotation: Math.atan2(dy, dx) * 180 / Math.PI,
        confidence: clamp(straightness, 0.91, 0.99),
      };
    }

    // Fit a simple quadratic arc or cubic curve to a smooth open stroke.
    // Sharp multi-corner paths are left as freehand to avoid false positives.
    const pathRatio = pathLength / Math.max(1, directDistance);
    const chordX = last.x - first.x;
    const chordY = last.y - first.y;
    const chordLength = Math.max(1, Math.hypot(chordX, chordY));
    const signedOffsets = points.slice(1, -1).map((point) =>
      (chordX * (point.y - first.y) - chordY * (point.x - first.x)) / chordLength
    );
    const maxPositive = Math.max(0, ...signedOffsets);
    const maxNegative = Math.max(0, ...signedOffsets.map((value) => -value));
    const maxDeviation = Math.max(maxPositive, maxNegative);
    const meaningfulBends = anglesForOpenStroke(points).filter((angle) => angle > 0.18).length;
    if (pathRatio >= 1.035 && pathRatio <= 1.75 && maxDeviation >= diagonal * 0.055 && meaningfulBends <= 3) {
      const normalized = (point: ShapePoint) => ({
        x: ((point.x - minX) / Math.max(1, width)) * 100,
        y: ((point.y - minY) / Math.max(1, height)) * 100,
      });
      const isSShape = maxPositive >= diagonal * 0.045 && maxNegative >= diagonal * 0.045;
      if (isSShape) {
        const firstTangent = points[1] ?? last;
        const lastTangent = points[points.length - 2] ?? first;
        const handleLength = Math.min(directDistance * 0.42, pathLength * 0.24);
        const startLength = Math.max(1, distance(first, firstTangent));
        const endLength = Math.max(1, distance(last, lastTangent));
        const control1 = { x: first.x + ((firstTangent.x - first.x) / startLength) * handleLength, y: first.y + ((firstTangent.y - first.y) / startLength) * handleLength };
        const control2 = { x: last.x + ((lastTangent.x - last.x) / endLength) * handleLength, y: last.y + ((lastTangent.y - last.y) / endLength) * handleLength };
        return {
          shape: "curve", centerX, centerY, width: Math.max(18, width), height: Math.max(18, height), rotation: 0,
          controlPoints: [first, control1, control2, last].map(normalized), confidence: 0.79,
        };
      }
      const apexIndex = signedOffsets.reduce((best, value, index) =>
        Math.abs(value) > Math.abs(signedOffsets[best] ?? 0) ? index : best, 0) + 1;
      const apex = points[apexIndex];
      const quadraticControl = {
        x: 2 * apex.x - (first.x + last.x) / 2,
        y: 2 * apex.y - (first.y + last.y) / 2,
      };
      return {
        shape: "arc", centerX, centerY, width: Math.max(18, width), height: Math.max(18, height), rotation: 0,
        controlPoints: [first, quadraticControl, last].map(normalized), confidence: 0.82,
      };
    }
    return null;
  }

  const openPoints = points.slice(0, -1);
  const angles = polygonCornerAngles(openPoints);
  const corners = angles.length;
  const sideLengths = openPoints.map((point, index) => distance(point, openPoints[(index + 1) % openPoints.length]));
  const meanSide = sideLengths.reduce((sum, value) => sum + value, 0) / Math.max(1, sideLengths.length);
  const sideSpread = Math.sqrt(sideLengths.reduce((sum, value) => sum + (value - meanSide) ** 2, 0) / Math.max(1, sideLengths.length)) / Math.max(1, meanSide);
  const normalizedPolygon = openPoints.map((point) => ({
    x: ((point.x - minX) / Math.max(1, width)) * 100,
    y: ((point.y - minY) / Math.max(1, height)) * 100,
  }));
  const radialFitError = (() => {
    const rx = Math.max(1, width / 2);
    const ry = Math.max(1, height / 2);
    const errors = openPoints.map((point) => Math.abs(Math.hypot((point.x - centerX) / rx, (point.y - centerY) / ry) - 1));
    return Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / Math.max(1, errors.length));
  })();
  let shape: RecognizedGeometry["shape"] | null = null;
  let confidence = 0.76;
  if (corners >= 4 && totalTurning(openPoints) > Math.PI * 2.8) return null; // stars and scribbles stay as drawn
  if ((corners === 5 || corners === 6) && isRounder(sampled, openPoints, centerX, centerY, Math.max(1, width / 2), Math.max(1, height / 2))) {
    shape = ratio < 1.16 ? "circle" : "ellipse";
    confidence = 0.86;
  } else if (corners === 3) {
    const validTriangle = angles.every((angle) => angle > 0.12 && angle < Math.PI - 0.12);
    if (validTriangle) {
      shape = "triangle";
      confidence = 0.88;
    }
  } else if (corners === 4) {
    const rightAngled = angles.every((angle) => Math.abs(angle - Math.PI / 2) < 0.28);
    const oppositeSidesMatch =
      Math.abs(sideLengths[0] - sideLengths[2]) / Math.max(1, Math.max(sideLengths[0], sideLengths[2])) < 0.35 &&
      Math.abs(sideLengths[1] - sideLengths[3]) / Math.max(1, Math.max(sideLengths[1], sideLengths[3])) < 0.35;
    if (rightAngled && oppositeSidesMatch) {
      shape = ratio < 1.13 ? "square" : "rectangle";
      confidence = 0.89;
    } else if (!rightAngled && sideSpread < 0.2) {
      shape = "diamond";
      confidence = 0.84;
    }
  } else if (corners >= 5 && ratio > 1.16 && ratio <= 3.2 && radialFitError < 0.12 && sideSpread > 0.12) {
    // A stretched ellipse may simplify to only five or six dominant points.
    shape = "ellipse";
    confidence = clamp(0.9 - radialFitError * 0.3, 0.82, 0.9);
  } else if (corners === 5 && radialFitError < 0.22 && sideSpread < 0.38) {
    shape = "pentagon";
    confidence = 0.84;
  } else if (corners === 6 && radialFitError < 0.22 && sideSpread < 0.38) {
    shape = "hexagon";
    confidence = 0.84;
  } else if (corners >= 7 && ratio <= 3.2 && radialFitError < 0.2) {
    shape = ratio < 1.16 ? "circle" : "ellipse";
    confidence = clamp(0.91 - radialFitError * 0.35, 0.82, 0.91);
  }
  if (!shape) return null;
  return { shape, controlPoints: normalizedPolygon, centerX, centerY, width: Math.max(18, width), height: Math.max(18, height), rotation: 0, confidence };
}


export type EditableControlPoint = { x: number; y: number };

export function defaultShapeControlPoints(shape: RecognizedGeometry["shape"] | "angle"): EditableControlPoint[] {
  switch (shape) {
    case "line": return [{ x: 5, y: 50 }, { x: 95, y: 50 }];
    case "angle": return [{ x: 10, y: 80 }, { x: 50, y: 20 }, { x: 90, y: 80 }];
    case "arc": return [{ x: 5, y: 82 }, { x: 50, y: 5 }, { x: 95, y: 82 }];
    case "curve": return [{ x: 5, y: 80 }, { x: 30, y: 5 }, { x: 70, y: 95 }, { x: 95, y: 20 }];
    case "arrow": return [{ x: 5, y: 50 }, { x: 90, y: 50 }, { x: 67, y: 27 }, { x: 67, y: 73 }];
    case "triangle": return [{ x: 50, y: 5 }, { x: 95, y: 92 }, { x: 5, y: 92 }];
    case "diamond": return [{ x: 50, y: 4 }, { x: 96, y: 50 }, { x: 50, y: 96 }, { x: 4, y: 50 }];
    case "pentagon": return [{ x: 50, y: 4 }, { x: 96, y: 39 }, { x: 78, y: 94 }, { x: 22, y: 94 }, { x: 4, y: 39 }];
    case "hexagon": return [{ x: 25, y: 5 }, { x: 75, y: 5 }, { x: 96, y: 50 }, { x: 75, y: 95 }, { x: 25, y: 95 }, { x: 4, y: 50 }];
    case "rectangle":
    case "square": return [{ x: 5, y: 5 }, { x: 95, y: 5 }, { x: 95, y: 95 }, { x: 5, y: 95 }];
    default: return [];
  }
}

export function editableShapePath(shape: RecognizedGeometry["shape"] | "angle", points: EditableControlPoint[]): string {
  if (shape === "line" && points.length >= 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  if (shape === "angle" && points.length >= 3) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y} M ${points[1].x} ${points[1].y} L ${points[2].x} ${points[2].y}`;
  if (shape === "arrow" && points.length >= 4) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y} M ${points[2].x} ${points[2].y} L ${points[1].x} ${points[1].y} L ${points[3].x} ${points[3].y}`;
  if (shape === "arc" && points.length >= 3) return `M ${points[0].x} ${points[0].y} Q ${points[1].x} ${points[1].y} ${points[2].x} ${points[2].y}`;
  if (shape === "curve" && points.length >= 4) return `M ${points[0].x} ${points[0].y} C ${points[1].x} ${points[1].y} ${points[2].x} ${points[2].y} ${points[3].x} ${points[3].y}`;
  if (points.length >= 3) return `M ${points.map((point) => `${point.x} ${point.y}`).join(" L ")} Z`;
  return "";
}
