// Turns a freehand stroke into clean polyline points for public/notebook-editor.html.
// Rebuild the browser file after editing: npm run build:shapes
import { recognizeArrowHead, recognizeGeometry, type RecognizedGeometry } from "./shape-recognition";

type Pt = [number, number, number?];
export type Snapped = { shape: string; q: Pt[] };

const toPoints = (q: Pt[]) => q.map(([x, y]) => ({ x, y }));
const absolute = (g: RecognizedGeometry): Pt[] =>
  (g.controlPoints ?? []).map((p) => [g.centerX + (p.x / 100 - 0.5) * g.width, g.centerY + (p.y / 100 - 0.5) * g.height]);
const arrowPath = ([start, tip, a, b]: Pt[]): Pt[] => [start, tip, a, tip, b];

function outline(g: RecognizedGeometry): Pt[] {
  const p = absolute(g);
  const { centerX: x, centerY: y, width: w, height: h, shape } = g;
  const steps = (n: number, at: (t: number) => Pt) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
  if (shape === "line") return p;
  if (shape === "arrow") return arrowPath(p);
  if (shape === "circle" || shape === "ellipse") {
    const rx = shape === "circle" ? (w + h) / 4 : w / 2;
    const ry = shape === "circle" ? rx : h / 2;
    return steps(72, (t) => [x + rx * Math.cos(t * Math.PI * 2), y + ry * Math.sin(t * Math.PI * 2)]);
  }
  if (shape === "arc") return steps(40, (t) => [0, 1].map((i) => (1 - t) ** 2 * p[0][i]! + 2 * (1 - t) * t * p[1][i]! + t * t * p[2][i]!) as Pt);
  if (shape === "curve") return steps(48, (t) => [0, 1].map((i) => (1 - t) ** 3 * p[0][i]! + 3 * (1 - t) ** 2 * t * p[1][i]! + 3 * (1 - t) * t * t * p[2][i]! + t ** 3 * p[3][i]!) as Pt);
  if (shape === "rectangle" || shape === "square") {
    const tilt = Math.abs(Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0])) % (Math.PI / 2);
    if (Math.min(tilt, Math.PI / 2 - tilt) < Math.PI / 18) {
      const rw = shape === "square" ? (w + h) / 2 : w;
      const rh = shape === "square" ? rw : h;
      return [[x - rw / 2, y - rh / 2], [x + rw / 2, y - rh / 2], [x + rw / 2, y + rh / 2], [x - rw / 2, y + rh / 2], [x - rw / 2, y - rh / 2]];
    }
  }
  return [...p, p[0]];
}

/** Returns null when the stroke is not clearly a shape, so it stays as drawn. */
export function snapStroke(q: Pt[], anchors: Array<{ x: number; y: number }> = []): Snapped | null {
  const g = recognizeGeometry(toPoints(q));
  if (!g || g.confidence < 0.79) return null;
  let points = outline(g);
  if (g.shape === "line") {
    // Join line ends to a nearby corner or edge midpoint of an existing shape.
    points = points.map(([x, y]) => {
      const near = anchors.map((a) => ({ a, d: Math.hypot(a.x - x, a.y - y) })).sort((m, n) => m.d - n.d)[0];
      return near && near.d <= 18 ? [near.a.x, near.a.y] : [x, y];
    });
  }
  return { shape: g.shape, q: points };
}

/** A separate "V" at the end of a straight stroke turns the pair into an arrow. */
export function snapArrowHead(shaft: Pt[], head: Pt[]): Snapped | null {
  if (recognizeGeometry(toPoints(shaft))?.shape !== "line" && shaft.length !== 2) return null;
  const ends = toPoints([shaft[0], shaft[shaft.length - 1]]);
  const g = recognizeArrowHead(ends[0], ends[1], toPoints(head));
  return g ? { shape: "arrow", q: arrowPath(absolute(g)) } : null;
}

export { drawHandles, hitShape, dragShape } from "./shape-edit";
export { autoCorrect, suggestWords, completeWord, learnWords } from "./text-assist";
export { normalizeForSearch } from "./note-search";
export { ARABIC_FONTS, ENGLISH_FONTS, loadNoteFont } from "./note-fonts";
