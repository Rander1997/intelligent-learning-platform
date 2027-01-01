import { followConnectors } from "./connectors";

type Item = Parameters<typeof followConnectors>[0][number];

/** Average values that are close together, so near-aligned shapes line up exactly. */
function cluster(values: number[], tolerance: number): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const result = values.slice();
  let group: number[] = [];
  const flush = () => {
    const mean = group.reduce((sum, i) => sum + values[i], 0) / group.length;
    group.forEach((i) => { result[i] = mean; });
    group = [];
  };
  for (const i of order) {
    if (group.length && values[i] - values[group[0]] > tolerance) flush();
    group.push(i);
  }
  if (group.length) flush();
  return result;
}

/** Tidy closed shapes into rows and columns; attached lines and arrows follow them. */
export function organizeDiagram<T extends Item>(items: T[], tolerance = 5): T[] {
  const boxes = items.filter((item) => item.type === "shape" && item.shape !== "line" && item.shape !== "arrow");
  if (boxes.length < 2) return items;
  const xs = cluster(boxes.map((box) => box.x), tolerance);
  const ys = cluster(boxes.map((box) => box.y), tolerance);
  return boxes.reduce((current, box, i) => {
    const dx = xs[i] - box.x;
    const dy = ys[i] - box.y;
    if (!dx && !dy) return current;
    const linked = followConnectors(current, new Map([[box.id, { x: box.x, y: box.y }]]), dx, dy, new Map());
    return linked.map((item) => (item.id === box.id ? { ...item, x: xs[i], y: ys[i] } : item));
  }, items);
}
