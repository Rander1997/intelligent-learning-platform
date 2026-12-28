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

/**
 * Fast, offline geometric recognition for a single freehand stroke.
 * It deliberately returns null for ambiguous scribbles instead of guessing.
 */
export function recognizeGeometry(input: ShapePoint[]): RecognizedGeometry | null {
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
      const normalize = (point: ShapePoint) => ({
        x: ((point.x - minX) / Math.max(1, width)) * 100,
        y: ((point.y - minY) / Math.max(1, height)) * 100,
      });
      return {
        shape: "arrow",
        controlPoints: [arrow.start, arrow.tip, arrow.firstWing, arrow.secondWing].map(normalize),
        centerX,
        centerY,
        width: Math.max(24, width),
        height: Math.max(14, height),
        // The control points already retain the stroke's actual orientation in its local box.
        rotation: 0,
        confidence: arrow.confidence,
      };
    }
    const directDistance = distance(first, last);
    const pathLength = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
    const straightness = directDistance / Math.max(1, pathLength);
    if (straightness >= 0.91) {
      const dx = last.x - first.x;
      const dy = last.y - first.y;
      return {
        shape: "line",
        controlPoints: [
          { x: ((first.x - ((first.x + last.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width)) * 100, y: ((first.y - ((first.y + last.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height)) * 100 },
          { x: ((last.x - ((first.x + last.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width)) * 100, y: ((last.y - ((first.y + last.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height)) * 100 },
        ],
        centerX: (first.x + last.x) / 2,
        centerY: (first.y + last.y) / 2,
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
  if (corners === 3) {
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

export type ThreePointAngleMeasurement = {
  degrees: number;
  arcPath: string;
  labelX: number;
  labelY: number;
};

/**
 * Measures the smaller angle formed by [ray endpoint, vertex, ray endpoint]
 * in the normalized 0..100 SVG coordinate space used by editable annotations.
 * Returns null for incomplete or degenerate geometry.
 */
export function measureThreePointAngle(points: EditableControlPoint[]): ThreePointAngleMeasurement | null {
  if (points.length < 3) return null;
  const [first, vertex, last] = points;
  if (![first.x, first.y, vertex.x, vertex.y, last.x, last.y].every(Number.isFinite)) return null;

  const ax = first.x - vertex.x;
  const ay = first.y - vertex.y;
  const bx = last.x - vertex.x;
  const by = last.y - vertex.y;
  const radiusA = Math.hypot(ax, ay);
  const radiusB = Math.hypot(bx, by);
  if (radiusA < 0.001 || radiusB < 0.001) return null;

  const dot = ax * bx + ay * by;
  const cross = ax * by - ay * bx;
  const radians = Math.acos(clamp(dot / (radiusA * radiusB), -1, 1));
  const degrees = radians * 180 / Math.PI;
  const radius = Math.max(4, Math.min(12, radiusA * 0.22, radiusB * 0.22));
  const startAngle = Math.atan2(ay, ax);
  const endAngle = Math.atan2(by, bx);
  const start = { x: vertex.x + Math.cos(startAngle) * radius, y: vertex.y + Math.sin(startAngle) * radius };
  const end = { x: vertex.x + Math.cos(endAngle) * radius, y: vertex.y + Math.sin(endAngle) * radius };
  const sweep = cross > 0 ? 1 : 0;
  const midAngle = startAngle + (cross > 0 ? 1 : -1) * radians / 2;
  const labelRadius = Math.min(20, radius + 7);
  return {
    degrees,
    arcPath: `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 ${sweep} ${end.x} ${end.y}`,
    labelX: vertex.x + Math.cos(midAngle) * labelRadius,
    labelY: vertex.y + Math.sin(midAngle) * labelRadius,
  };
}

