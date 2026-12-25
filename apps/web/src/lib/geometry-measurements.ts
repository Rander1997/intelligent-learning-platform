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
