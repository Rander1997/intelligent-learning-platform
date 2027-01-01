type Item = {
  id: string; type: string; shape?: string; x: number; y: number;
  width?: number; height?: number; rotation?: number; controlPoints?: { x: number; y: number }[];
};

/**
 * Keep line and arrow ends attached to the shapes being dragged. Values are page percentages.
 * `origins` holds where each dragged item started, so repeated moves never accumulate.
 */
export function followConnectors<T extends Item>(items: T[], origins: Map<string, { x: number; y: number }>, dx: number, dy: number, cache: Map<string, { x: number; y: number }[]>): T[] {
  const isLink = (item: Item) => item.type === "shape" && (item.shape === "line" || item.shape === "arrow");
  const anchors = items.flatMap((item) => {
    const origin = origins.get(item.id);
    if (!origin || item.type !== "shape" || isLink(item)) return [];
    // The stored item has already moved by the previous step, so use the starting position.
    const w = (item.width ?? 0) / 2;
    const h = (item.height ?? 0) / 2;
    return [[0, -h], [w, 0], [0, h], [-w, 0], [0, 0]].map(([ox, oy]) => ({ x: origin.x + ox, y: origin.y + oy }));
  });
  if (!anchors.length) return items;

  return items.map((item) => {
    if (!isLink(item) || origins.has(item.id) || item.rotation || !item.controlPoints || !item.width || !item.height) return item;
    const { x, y, width, height } = item;
    const page = item.controlPoints.map((p) => ({ x: x - width / 2 + p.x / 100 * width, y: y - height / 2 + p.y / 100 * height }));
    // Which ends are attached is decided once, from the line as it was when the drag began.
    const base = cache.get(item.id) ?? page;
    cache.set(item.id, base);
    const attached = [0, 1].map((i) => anchors.some((a) => Math.hypot(a.x - base[i].x, a.y - base[i].y) < 1.5));
    if (!attached[0] && !attached[1]) return item;
    // An arrow head (points 2 and 3) travels with the tip (point 1).
    const next = base.map((p, i) => (attached[i === 0 ? 0 : 1] ? { x: p.x + dx, y: p.y + dy } : p));
    const xs = next.map((p) => p.x);
    const ys = next.map((p) => p.y);
    const nextWidth = Math.max(2, Math.max(...xs) - Math.min(...xs));
    const nextHeight = Math.max(1.5, Math.max(...ys) - Math.min(...ys));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    return {
      ...item, x: cx, y: cy, width: nextWidth, height: nextHeight,
      controlPoints: next.map((p) => ({ x: (p.x - cx) / nextWidth * 100 + 50, y: (p.y - cy) / nextHeight * 100 + 50 })),
    };
  });
}
