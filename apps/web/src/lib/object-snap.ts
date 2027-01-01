export type SnapPoint = { x: number; y: number; pressure?: number };
export type SnapBox = { x: number; y: number; width: number; height: number };

/** Edge midpoints and centre of a box given by its centre and size. */
export function boxAnchors(box: SnapBox): SnapPoint[] {
  const { x, y, width: w, height: h } = box;
  return [{ x, y: y - h / 2 }, { x: x + w / 2, y }, { x, y: y + h / 2 }, { x: x - w / 2, y }, { x, y }];
}

/** Pull both ends of a line onto nearby anchors, spreading the correction along the stroke. */
export function connectEnds<T extends SnapPoint>(points: T[], anchors: SnapPoint[], radius = 18): T[] {
  if (points.length < 2 || !anchors.length) return points;
  const offset = (end: SnapPoint) => {
    let best = { x: 0, y: 0 };
    let distance = radius;
    for (const anchor of anchors) {
      const d = Math.hypot(anchor.x - end.x, anchor.y - end.y);
      if (d < distance) { distance = d; best = { x: anchor.x - end.x, y: anchor.y - end.y }; }
    }
    return best;
  };
  const a = offset(points[0]);
  const b = offset(points[points.length - 1]);
  return points.map((p, i) => {
    const t = i / (points.length - 1);
    return { ...p, x: p.x + a.x * (1 - t) + b.x * t, y: p.y + a.y * (1 - t) + b.y * t };
  });
}

/** Align a new shape's centre and size with similar neighbours (values are page percentages). */
export function alignBox<T extends SnapBox>(box: T, others: SnapBox[], tolerance = 1.5): T {
  const next = { ...box };
  for (const other of others) {
    if (Math.abs(other.x - box.x) < tolerance) next.x = other.x;
    if (Math.abs(other.y - box.y) < tolerance) next.y = other.y;
    if (Math.abs(other.width - box.width) < other.width * 0.1 && Math.abs(other.height - box.height) < other.height * 0.1) {
      next.width = other.width;
      next.height = other.height;
    }
  }
  return next;
}

/** Put a box's edges on the paper grid. Box values are page percentages; the cell is in pixels. */
export function snapBoxToGrid(box: SnapBox, pageWidth: number, pageHeight: number, cell: number): SnapBox {
  const axis = (centre: number, size: number, page: number) => {
    const start = Math.round(((centre - size / 2) / 100 * page) / cell) * cell;
    const length = Math.max(1, Math.round((size / 100 * page) / cell)) * cell;
    return [(start + length / 2) / page * 100, length / page * 100];
  };
  const [x, width] = axis(box.x, box.width, pageWidth);
  const [y, height] = axis(box.y, box.height, pageHeight);
  return { x, y, width, height };
}
