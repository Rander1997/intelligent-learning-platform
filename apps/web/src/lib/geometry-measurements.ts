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
