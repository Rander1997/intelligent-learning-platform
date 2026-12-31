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
  if (points.length < 3 || validatePolygon(points)) return [];
  let signedTwiceArea = 0;
  points.forEach((point, index) => { const next = points[(index + 1) % points.length]; signedTwiceArea += point.x * next.y - next.x * point.y; });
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
    const smallerAngle = Math.acos(clampUnit(ux * vx + uy * vy)) * 180 / Math.PI;
    const degrees = (ux * vy - uy * vx) * signedTwiceArea > 0 ? 360 - smallerAngle : smallerAngle;
    const bisectorX = ux + vx;
    const bisectorY = uy + vy;
    const bisectorLength = Math.hypot(bisectorX, bisectorY) || 1;
    const isReflex = degrees > 180;
    const labelDirection = isReflex ? -1 : 1;
    const labelX = point.x + (bisectorX / bisectorLength) * 16 * labelDirection;
    const labelY = point.y + (bisectorY / bisectorLength) * 16 * labelDirection;
    const cross = ux * vy - uy * vx;
    const sweep = (cross > 0) !== isReflex ? 1 : 0;
    const arcForRadius = (radius: number) => {
      const startX = point.x + ux * radius;
      const startY = point.y + uy * radius;
      const endX = point.x + vx * radius;
      const endY = point.y + vy * radius;
      return `M ${startX} ${startY} A ${radius} ${radius} 0 ${isReflex ? 1 : 0} ${sweep} ${endX} ${endY}`;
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


/** Returns an Arabic explanation when a polygon cannot be measured safely. */
export function validatePolygon(points: PolygonPoint[]): string | null {
  if (points.length < 3) return "يحتاج الشكل إلى ثلاثة رؤوس على الأقل.";
  if (points.length > 64) return "عدد الرؤوس أكبر من الحد المدعوم للتحليل.";
  if (points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return "توجد نقطة بإحداثيات غير صالحة.";
  const span = Math.max(Math.max(...points.map((point) => point.x)) - Math.min(...points.map((point) => point.x)), Math.max(...points.map((point) => point.y)) - Math.min(...points.map((point) => point.y)), 1);
  const epsilon = span * 1e-5;
  for (let i = 0; i < points.length; i += 1) {
    const next = points[(i + 1) % points.length];
    if (Math.hypot(next.x - points[i].x, next.y - points[i].y) <= epsilon) return "يوجد ضلع بطول شبه صفري أو رأسان متطابقان؛ حرّك الرؤوس لتصبح متباعدة.";
  }
  const cross = (a: PolygonPoint, b: PolygonPoint, c: PolygonPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const onSegment = (a: PolygonPoint, b: PolygonPoint, p: PolygonPoint) => Math.abs(cross(a, b, p)) <= epsilon * span && p.x >= Math.min(a.x, b.x) - epsilon && p.x <= Math.max(a.x, b.x) + epsilon && p.y >= Math.min(a.y, b.y) - epsilon && p.y <= Math.max(a.y, b.y) + epsilon;
  const intersects = (a: PolygonPoint, b: PolygonPoint, c: PolygonPoint, d: PolygonPoint) => {
    const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
    if (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) && ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) return true;
    return (Math.abs(abC) <= epsilon && onSegment(a, b, c)) || (Math.abs(abD) <= epsilon && onSegment(a, b, d)) || (Math.abs(cdA) <= epsilon && onSegment(c, d, a)) || (Math.abs(cdB) <= epsilon && onSegment(c, d, b));
  };
  for (let i = 0; i < points.length; i += 1) {
    const iNext = (i + 1) % points.length;
    for (let j = i + 1; j < points.length; j += 1) {
      const jNext = (j + 1) % points.length;
      if (i === j || iNext === j || jNext === i) continue;
      if (intersects(points[i], points[iNext], points[j], points[jNext])) return "أضلاع الشكل تتقاطع أو تتلامس في غير الرؤوس المتجاورة؛ أعد ترتيب الرؤوس أو حرّكها.";
    }
  }
  let twiceArea = 0;
  points.forEach((point, index) => { const next = points[(index + 1) % points.length]; twiceArea += point.x * next.y - next.x * point.y; });
  if (Math.abs(twiceArea) <= epsilon * span) return "مساحة الشكل شبه صفرية؛ اجعل الرؤوس غير واقعة على خط واحد.";
  return null;
}

export type PolygonGeometryMeasurement = { sides: Array<{ index: number; length: number; labelX: number; labelY: number }>; perimeter: number; area: number; areaLabelX: number; areaLabelY: number };

/** Measures a closed polygon in its rendered coordinate system. aspectRatio is rendered width / height. */
export function measurePolygonGeometry(points: PolygonPoint[], aspectRatio = 1): PolygonGeometryMeasurement | null {
  if (validatePolygon(points) || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return null;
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


export type PolygonTriangle = [number, number, number];

/** Ear-clipping triangulation for a validated simple polygon; indices refer to the original point array. */
export function triangulatePolygon(points: PolygonPoint[], aspectRatio = 1): PolygonTriangle[] | null {
  if (validatePolygon(points) || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return null;
  const vertices = points.map((point) => ({ x: point.x * aspectRatio, y: point.y }));
  const remaining = points.map((_, index) => index);
  const signedArea = vertices.reduce((sum, point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  const orientation = signedArea > 0 ? 1 : -1;
  const cross = (a: PolygonPoint, b: PolygonPoint, c: PolygonPoint) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const insideTriangle = (p: PolygonPoint, a: PolygonPoint, b: PolygonPoint, c: PolygonPoint) => {
    const first = cross(a, b, p) * orientation;
    const second = cross(b, c, p) * orientation;
    const third = cross(c, a, p) * orientation;
    return first >= -1e-7 && second >= -1e-7 && third >= -1e-7;
  };
  const triangles: PolygonTriangle[] = [];
  let guard = points.length * points.length;
  while (remaining.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;
    for (let cursor = 0; cursor < remaining.length; cursor += 1) {
      const previous = remaining[(cursor - 1 + remaining.length) % remaining.length];
      const current = remaining[cursor];
      const next = remaining[(cursor + 1) % remaining.length];
      const a = vertices[previous], b = vertices[current], c = vertices[next];
      if (cross(a, b, c) * orientation <= 1e-7) continue;
      const containsVertex = remaining.some((candidate) =>
        candidate !== previous && candidate !== current && candidate !== next &&
        insideTriangle(vertices[candidate], a, b, c));
      if (containsVertex) continue;
      triangles.push([previous, current, next]);
      remaining.splice(cursor, 1);
      clipped = true;
      break;
    }
    if (!clipped) return null;
  }
  if (remaining.length === 3) triangles.push([remaining[0], remaining[1], remaining[2]]);
  return triangles.length === points.length - 2 ? triangles : null;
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
    `الخطوة \u0661: عدد الأضلاع والرؤوس = ${points.length}.`,
    `الخطوة \u0662: فحص الأطوال: ${sideSummary}.`,
    `الخطوة \u0663: فحص الزوايا: ${angleSummary}.`,
    `الخطوة \u0664: مجموع الزوايا الداخلية المتوقع = (${points.length} − 2) × 180° = ${expectedAngleSum}°.`,
    `الخطوة \u0665: التصنيف الهندسي: ${classification}؛ ${sidePattern}، و${anglePattern}.`,
    `الخطوة \u0666: المحيط = مجموع أطوال الأضلاع = ${length(perimeter)}.`,
  ];
  if (points.length === 3) {
    const sortedSides = [...sideValues].sort((a, b) => a - b);
    const [shortLeg, longLeg, longestSide] = sortedSides;
    const semiperimeter = perimeter / 2;
    const heronRadicand = semiperimeter * (semiperimeter - sideValues[0]) * (semiperimeter - sideValues[1]) * (semiperimeter - sideValues[2]);
    const heronArea = Math.sqrt(Math.max(0, heronRadicand));
    steps.push(`الخطوة \u0667: نصف المحيط (ن) = المحيط ÷ \u0662 = ${formatPolygonMeasure(semiperimeter)} ${unit}.`);
    steps.push(`الخطوة \u0668: مساحة المثلث بقانون هيرون = √[ن × (ن−أ) × (ن−ب) × (ن−ج)] = ${formatPolygonMeasure(heronArea)} ${areaUnit}.`);
    const rightAngleIndex = angles.findIndex((angle) => Math.abs(angle - 90) <= 2.5);
    if (rightAngleIndex >= 0) {
      const leftSquared = shortLeg * shortLeg + longLeg * longLeg;
      const hypotenuseSquared = longestSide * longestSide;
      steps.push(`الخطوة \u0669: المثلث قائم تقريباً؛ الوتر هو أطول ضلع = ${length(longestSide)}.`);
      steps.push(`الخطوة \u0661\u0660: اختبار فيثاغورس: (${formatPolygonMeasure(shortLeg)})² + (${formatPolygonMeasure(longLeg)})² = ${formatPolygonMeasure(leftSquared)}، والوتر² = ${formatPolygonMeasure(hypotenuseSquared)} ${areaUnit}.`);
      steps.push(`النتيجة: ${Math.abs(leftSquared - hypotenuseSquared) <= Math.max(hypotenuseSquared * 0.06, 0.01) ? "العلاقة متوافقة تقريباً مع نظرية فيثاغورس." : "القياس الزاوي قريب من القائمة، لكن الأطوال لا تحقق فيثاغورس بدقة؛ راجع الرسم أو المعايرة."}`);
    } else {
      steps.push(`الخطوة \u0669: نتحقق من نوع المثلث من زواياه؛ مجموعها المقاس ${formatPolygonMeasure(angles.reduce((sum, angle) => sum + angle, 0))}°.`);
    }
    steps.push(`المساحة من الإحداثيات = ${formatPolygonMeasure(area)} ${areaUnit} (للمقارنة مع قانون هيرون).`);
  } else {
    steps.push(`الخطوة \u0667: المساحة المحسوبة هندسياً = ${formatPolygonMeasure(area)} ${areaUnit}.`);
    const triangles = triangulatePolygon(points, aspectRatio);
    if (triangles) {
      const heron = (a: number, b: number, c: number) => {
        const half = (a + b + c) / 2;
        return Math.sqrt(Math.max(0, half * (half - a) * (half - b) * (half - c)));
      };
      const triangleAreas = triangles.map(([a, b, c]) => {
        const distance = (first: PolygonPoint, second: PolygonPoint) => Math.hypot(second.x - first.x, second.y - first.y) * scale;
        return heron(distance(renderedPoints[a], renderedPoints[b]), distance(renderedPoints[b], renderedPoints[c]), distance(renderedPoints[c], renderedPoints[a]));
      });
      const decomposedArea = triangleAreas.reduce((sum, value) => sum + value, 0);
      steps.push(`تقسيم المضلع: يمكن تقسيمه إلى ${triangles.length} مثلثات دون تداخل.`);
      triangleAreas.forEach((triangleArea, index) => {
        const [a, b, c] = triangles[index];
        steps.push(`المثلث ${index + 1} (الرؤوس ${a + 1}، ${b + 1}، ${c + 1}): المساحة بقانون هيرون = ${formatPolygonMeasure(triangleArea)} ${areaUnit}.`);
      });
      steps.push(`مجموع مساحات المثلثات = ${formatPolygonMeasure(decomposedArea)} ${areaUnit}.`);
      steps.push(Math.abs(decomposedArea - area) <= Math.max(area * 0.025, 0.001)
        ? "التحقق: مجموع المثلثات متوافق مع مساحة المضلع."
        : "تعذر التحقق من التقسيم بدقة كافية؛ اعتمد مساحة الإحداثيات مؤقتاً وراجع الرسم.");
    } else {
      steps.push("تعذر تقسيم المضلع إلى مثلثات موثوقة؛ اعتمد مساحة الإحداثيات بعد التحقق من الرؤوس.");
    }
  }
  return { classification, sidePattern, anglePattern, steps, perimeter, area, angles, sideLengths: sideValues };
}
