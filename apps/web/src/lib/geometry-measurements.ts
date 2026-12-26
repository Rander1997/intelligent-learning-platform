export type PolygonPoint = { x: number; y: number };

export type PolygonAngleMeasurement = {
  index: number;
  degrees: number;
  labelX: number;
  labelY: number;
  arcPath: string;
  rightAnglePath: string;
  equalGroup: number;
  equalCount: number;
  equalArcPath: string;
};

const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

export function measurePolygonAngles(points: PolygonPoint[]): PolygonAngleMeasurement[] {
  if (points.length < 3) return [];
  const angles = points.map((point, index) => {
    const previous = points[(index - 1 + points.length) % points.length];
    const next = points[(index + 1) % points.length];
    const ax = previous.x - point.x;
    const ay = previous.y - point.y;
    const bx = next.x - point.x;
    const by = next.y - point.y;
    const al = Math.hypot(ax, ay) || 1;
    const bl = Math.hypot(bx, by) || 1;
    const ux = ax / al;
    const uy = ay / al;
    const vx = bx / bl;
    const vy = by / bl;
    const degrees = Math.acos(clampUnit(ux * vx + uy * vy)) * 180 / Math.PI;
    const bisectorX = ux + vx;
    const bisectorY = uy + vy;
    const bisectorLength = Math.hypot(bisectorX, bisectorY) || 1;
    const labelX = point.x + (bisectorX / bisectorLength) * 16;
    const labelY = point.y + (bisectorY / bisectorLength) * 16;
    const cross = ux * vy - uy * vx;
    const sweep = cross > 0 ? 1 : 0;
    const arcForRadius = (radius: number) => {
      const startX = point.x + ux * radius;
      const startY = point.y + uy * radius;
      const endX = point.x + vx * radius;
      const endY = point.y + vy * radius;
      return `M ${startX} ${startY} A ${radius} ${radius} 0 0 ${sweep} ${endX} ${endY}`;
    };
    const arcPath = arcForRadius(8);
    const equalArcPath = arcForRadius(11);
    const markerSize = 7;
    const cornerX = point.x + (ux + vx) * markerSize;
    const cornerY = point.y + (uy + vy) * markerSize;
    const rightAnglePath = `M ${point.x + ux * markerSize} ${point.y + uy * markerSize} L ${cornerX} ${cornerY} L ${point.x + vx * markerSize} ${point.y + vy * markerSize}`;
    return { index, degrees, labelX, labelY, arcPath, equalArcPath, rightAnglePath };
  });
  const groups: number[][] = [];
  angles.forEach((angle, index) => {
    const group = groups.find((members) => Math.abs(angles[members[0]].degrees - angle.degrees) <= 2.5);
    if (group) group.push(index);
    else groups.push([index]);
  });
  return angles.map((angle) => ({
    ...angle,
    equalGroup: groups.findIndex((members) => members.includes(angle.index)) + 1,
    equalCount: groups.find((members) => members.includes(angle.index))?.length ?? 1,
    equalArcPath: angle.equalArcPath,
  }));
}

export function isClosedPolygonShape(shape: string): boolean {
  return ["rectangle", "square", "triangle", "diamond", "pentagon", "hexagon"].includes(shape);
}


export type ThreePointAngle = {
  degrees: number;
  arcPath: string;
  labelX: number;
  labelY: number;
};

/** Measures the smaller angle formed by [first ray endpoint, vertex, second ray endpoint]. */
export function measureThreePointAngle(points: PolygonPoint[]): ThreePointAngle | null {
  if (points.length !== 3) return null;
  const [first, vertex, second] = points;
  const ax = first.x - vertex.x;
  const ay = first.y - vertex.y;
  const bx = second.x - vertex.x;
  const by = second.y - vertex.y;
  const al = Math.hypot(ax, ay);
  const bl = Math.hypot(bx, by);
  if (al < 0.001 || bl < 0.001) return null;
  const ux = ax / al;
  const uy = ay / al;
  const vx = bx / bl;
  const vy = by / bl;
  const degrees = Math.acos(clampUnit(ux * vx + uy * vy)) * 180 / Math.PI;
  const cross = ux * vy - uy * vx;
  const radius = 12;
  const startX = vertex.x + ux * radius;
  const startY = vertex.y + uy * radius;
  const endX = vertex.x + vx * radius;
  const endY = vertex.y + vy * radius;
  const bisectorX = ux + vx;
  const bisectorY = uy + vy;
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const labelX = vertex.x + (bisectorLength > 0.001 ? bisectorX / bisectorLength : -uy) * 21;
  const labelY = vertex.y + (bisectorLength > 0.001 ? bisectorY / bisectorLength : ux) * 21;
  return {
    degrees,
    arcPath: `M ${startX} ${startY} A ${radius} ${radius} 0 0 ${cross > 0 ? 1 : 0} ${endX} ${endY}`,
    labelX,
    labelY,
  };
}

/** Converts three page-relative clicks into a resizable SVG angle annotation. */
export function createAngleShape(points: PolygonPoint[]): {
  x: number; y: number; width: number; height: number;
  controlPoints: PolygonPoint[]; degrees: number;
} | null {
  if (points.length !== 3 || !measureThreePointAngle(points)) return null;
  const padding = 4;
  const minX = Math.max(0, Math.min(...points.map((point) => point.x)) - padding);
  const maxX = Math.min(100, Math.max(...points.map((point) => point.x)) + padding);
  const minY = Math.max(0, Math.min(...points.map((point) => point.y)) - padding);
  const maxY = Math.min(100, Math.max(...points.map((point) => point.y)) + padding);
  const width = Math.max(2, maxX - minX);
  const height = Math.max(2, maxY - minY);
  const controlPoints = points.map((point) => ({
    x: ((point.x - minX) / width) * 100,
    y: ((point.y - minY) / height) * 100,
  }));
  const measurement = measureThreePointAngle(controlPoints);
  if (!measurement) return null;
  return { x: minX + width / 2, y: minY + height / 2, width, height, controlPoints, degrees: measurement.degrees };
}


export type PolygonGeometryMeasurement = { sides: Array<{ index: number; length: number; labelX: number; labelY: number }>; perimeter: number; area: number; areaLabelX: number; areaLabelY: number };

/** Measures a closed polygon in its rendered coordinate system. aspectRatio is rendered width / height. */
export function measurePolygonGeometry(points: PolygonPoint[], aspectRatio = 1): PolygonGeometryMeasurement | null {
  if (points.length < 3 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return null;
  const transformed = points.map((point) => ({ x: point.x * aspectRatio, y: point.y }));
  let twiceArea = 0;
  let centroidX = 0;
  let centroidY = 0;
  transformed.forEach((point, index) => {
    const next = transformed[(index + 1) % transformed.length];
    const cross = point.x * next.y - next.x * point.y;
    twiceArea += cross;
    centroidX += (point.x + next.x) * cross;
    centroidY += (point.y + next.y) * cross;
  });
  const sides = transformed.map((point, index) => {
    const next = transformed[(index + 1) % transformed.length];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const length = Math.hypot(dx, dy) || 1;
    const sign = twiceArea >= 0 ? 1 : -1;
    return { index, length, labelX: ((point.x + next.x) / 2 - dy / length * 6 * sign) / aspectRatio, labelY: (point.y + next.y) / 2 + dx / length * 6 * sign };
  });
  const area = Math.abs(twiceArea) / 2;
  if (Math.abs(twiceArea) > 0.0001) { centroidX /= 3 * twiceArea; centroidY /= 3 * twiceArea; }
  else { centroidX = transformed.reduce((sum, point) => sum + point.x, 0) / points.length; centroidY = transformed.reduce((sum, point) => sum + point.y, 0) / points.length; }
  return { sides, perimeter: sides.reduce((sum, side) => sum + side.length, 0), area, areaLabelX: centroidX / aspectRatio, areaLabelY: centroidY };
}


export type PolygonMeasurementUnit = "mm" | "cm" | "m";

export type PolygonCalibration = {
  scale: number;
  unit: PolygonMeasurementUnit;
  referenceValue: number;
};

/** Parses a teacher-entered known side length, e.g. "5 cm" or "120mm". */
export function parsePolygonCalibration(input: string, referenceLength: number): PolygonCalibration | null {
  const match = input.trim().match(/^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)$/i);
  if (!match || !Number.isFinite(referenceLength) || referenceLength <= 0) return null;
  const referenceValue = Number(match[1].replace(",", "."));
  const unit = match[2].toLowerCase() as PolygonMeasurementUnit;
  if (!Number.isFinite(referenceValue) || referenceValue <= 0) return null;
  return { scale: referenceValue / referenceLength, unit, referenceValue };
}

/** Compact, locale-independent numeric label for SVG measurement overlays. */
export function formatPolygonMeasure(value: number): string {
  return Number(value.toFixed(2)).toString();
}


export type PolygonAnalysis = {
  classification: string;
  sidePattern: string;
  anglePattern: string;
  steps: string[];
  perimeter: number;
  area: number;
  angles: number[];
  sideLengths: number[];
};

/** Classifies a closed polygon using its rendered proportions, then explains the measurements. */
export function analyzePolygon(
  points: PolygonPoint[],
  aspectRatio = 1,
  calibration?: { scale: number; unit: PolygonMeasurementUnit },
): PolygonAnalysis | null {
  if (points.length < 3 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return null;
  const renderedPoints = points.map((point) => ({ x: point.x * aspectRatio, y: point.y }));
  const geometry = measurePolygonGeometry(points, aspectRatio);
  const angles = measurePolygonAngles(renderedPoints).map((angle) => angle.degrees);
  if (!geometry || angles.length !== points.length) return null;

  const rawSides = geometry.sides.map((side) => side.length);
  const maxSide = Math.max(...rawSides);
  const tolerance = Math.max(maxSide * 0.018, 0.15);
  const equal = (a: number, b: number) => Math.abs(a - b) <= tolerance;
  const sideGroups: number[][] = [];
  rawSides.forEach((side, index) => {
    const group = sideGroups.find((members) => equal(rawSides[members[0]], side));
    if (group) group.push(index);
    else sideGroups.push([index]);
  });
  const allEqual = sideGroups.length === 1;
  const hasEqualPair = sideGroups.some((group) => group.length >= 2);
  const rightAngles = angles.filter((angle) => Math.abs(angle - 90) <= 2.5).length;
  const acuteAngles = angles.filter((angle) => angle < 87.5).length;
  const obtuseAngles = angles.filter((angle) => angle > 92.5).length;
  const parallel = (first: number, second: number) => {
    const a = renderedPoints[first];
    const b = renderedPoints[(first + 1) % renderedPoints.length];
    const c = renderedPoints[second];
    const d = renderedPoints[(second + 1) % renderedPoints.length];
    const ax = b.x - a.x;
    const ay = b.y - a.y;
    const bx = d.x - c.x;
    const by = d.y - c.y;
    return Math.abs(ax * by - ay * bx) <= Math.hypot(ax, ay) * Math.hypot(bx, by) * 0.025;
  };

  let classification = "مضلع غير منتظم";
  const sidePattern = allEqual ? "جميع الأضلاع متساوية تقريباً" : hasEqualPair ? "يوجد ضلعان متساويان على الأقل" : "الأضلاع مختلفة";
  const anglePattern = rightAngles === angles.length ? "جميع الزوايا قائمة تقريباً" : rightAngles > 0 ? `${rightAngles} زاوية قائمة` : acuteAngles === angles.length ? "جميع الزوايا حادة" : obtuseAngles > 0 ? "يحتوي زوايا منفرجة" : "زواياه غير قائمة";
  if (points.length === 3) {
    const sideClass = allEqual ? "متساوي الأضلاع" : hasEqualPair ? "متساوي الساقين" : "مختلف الأضلاع";
    const angleClass = rightAngles > 0 ? "قائم الزاوية" : obtuseAngles > 0 ? "منفرج الزاوية" : "حاد الزوايا";
    classification = `مثلث ${sideClass} ${angleClass}`;
  } else if (points.length === 4) {
    const oppositePairsParallel = parallel(0, 2) && parallel(1, 3);
    const onePairParallel = parallel(0, 2) || parallel(1, 3);
    if (rightAngles === 4 && allEqual) classification = "مربع";
    else if (rightAngles === 4) classification = "مستطيل";
    else if (allEqual && oppositePairsParallel) classification = "معيّن";
    else if (oppositePairsParallel) classification = "متوازي أضلاع";
    else if (onePairParallel) classification = "شبه منحرف";
    else classification = "رباعي غير منتظم";
  } else if (points.length === 5) classification = allEqual ? "خماسي متساوي الأضلاع تقريباً" : "خماسي";
  else if (points.length === 6) classification = allEqual ? "سداسي متساوي الأضلاع تقريباً" : "سداسي";
  else classification = `مضلع ذو ${points.length} أضلاع`;

  const scale = calibration?.scale ?? 1;
  const unit = calibration?.unit ?? "وحدة رسم";
  const sideValues = rawSides.map((side) => side * scale);
  const perimeter = geometry.perimeter * scale;
  const area = geometry.area * scale * scale;
  const length = (value: number) => `${formatPolygonMeasure(value)} ${unit}`;
  const areaUnit = calibration ? `${unit}²` : "وحدة رسم²";
  const sideSummary = sideValues.map((value, index) => `ضلع ${index + 1}: ${length(value)}`).join("، ");
  const angleSummary = angles.map((value, index) => `∠${index + 1} = ${Math.round(value)}°`).join("، ");
  const expectedAngleSum = (points.length - 2) * 180;
  const steps = [
    `الخطوة ١: عدد الأضلاع والرؤوس = ${points.length}.`,
    `الخطوة ٢: فحص الأطوال: ${sideSummary}.`,
    `الخطوة ٣: فحص الزوايا: ${angleSummary}.`,
    `الخطوة ٤: مجموع الزوايا الداخلية المتوقع = (${points.length} − 2) × 180° = ${expectedAngleSum}°.`,
    `الخطوة ٥: التصنيف الهندسي: ${classification}؛ ${sidePattern}، و${anglePattern}.`,
    `الخطوة ٦: المحيط = مجموع أطوال الأضلاع = ${length(perimeter)}.`,
    `الخطوة ٧: المساحة المحسوبة هندسياً = ${formatPolygonMeasure(area)} ${areaUnit}.`,
  ];
  return { classification, sidePattern, anglePattern, steps, perimeter, area, angles, sideLengths: sideValues };
}
