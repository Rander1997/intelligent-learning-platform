// Drag handles (resize, vertices, rotate, move) for shapes in public/notebook-editor.html.
type P = number[];
type Item = { t: string; q: P[]; shape?: string; poly?: boolean };
const add = (a: P, b: P) => [a[0]! + b[0]!, a[1]! + b[1]!];
const sub = (a: P, b: P) => [a[0]! - b[0]!, a[1]! - b[1]!];
const mul = (a: P, k: number) => [a[0]! * k, a[1]! * k];
const dot = (a: P, b: P) => a[0]! * b[0]! + a[1]! * b[1]!;
const len = (a: P) => Math.hypot(a[0]!, a[1]!);
const mid = (a: P, b: P) => mul(add(a, b), 0.5);
const turn = (p: P, c: P, r: number) => { const [x, y] = sub(p, c) as [number, number]; return [c[0]! + x * Math.cos(r) - y * Math.sin(r), c[1]! + x * Math.sin(r) + y * Math.cos(r)]; };
const steps = (n: number, f: (t: number) => P) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const bezier = (c: P[], t: number): P => c.length === 1 ? c[0]! : bezier(c.slice(1).map((p, i) => add(mul(c[i]!, 1 - t), mul(p, t))), t);

const kind = (s: Item) => s.poly ? s.shape : ["line", "arrow", "rect", "ellipse", "tri", "axes", "ruler", "image"].includes(s.t) ? s.t : undefined;
const isBox = (s: Item) => !s.poly && s.q.length === 2 && ["rect", "ellipse", "tri", "image"].includes(s.t);

function oval(q: P[]) {
  const c = mul(q.slice(0, 72).reduce(add, [0, 0]), 1 / 72);
  const u = sub(q[0]!, c);
  const rx = len(u) || 1;
  const a = [u[0]! / rx, u[1]! / rx];
  return { c, a, b: [-a[1]!, a[0]!], rx, ry: len(sub(q[18]!, c)) };
}

function bezierControls(q: P[], curve: boolean): P[] {
  const a = q[0]!, d = q[q.length - 1]!;
  if (!curve) return [a, sub(mul(q[20]!, 2), mid(a, d)), d];
  const m = mul(sub(sub(mul(q[16]!, 27), mul(a, 8)), d), 1 / 6);
  const n = mul(sub(sub(mul(q[32]!, 27), a), mul(d, 8)), 1 / 6);
  return [a, mul(sub(mul(m, 2), n), 1 / 3), mul(sub(mul(n, 2), m), 1 / 3), d];
}

function handles(s: Item): P[] {
  const k = kind(s), q = s.q;
  if (!k) return [];
  if (isBox(s)) { const [[a, b], [c, d]] = q as [[number, number], [number, number]]; return [[a, b], [c, b], [c, d], [a, d]]; }
  if (k === "arrow" && s.poly) return [q[0]!, q[1]!];
  if (k === "line" || k === "arrow" || k === "axes" || k === "ruler") return [q[0]!, q[q.length - 1]!];
  if (k === "circle" || k === "ellipse") {
    const o = oval(q);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(o.c, add(mul(o.a, i! * o.rx), mul(o.b, j! * o.ry))));
  }
  if (k === "arc" || k === "curve") return bezierControls(q, k === "curve");
  return q.slice(0, -1);
}

const bounds = (q: P[]) => {
  const x = q.map((p) => p[0]!), y = q.map((p) => p[1]!);
  return { l: Math.min(...x), r: Math.max(...x), u: Math.min(...y), d: Math.max(...y) };
};
const rotator = (s: Item, unit: number) => {
  if (!s.poly) return null;
  const b = bounds(s.q);
  return [(b.l + b.r) / 2, b.d + 34 * unit];
};

/** unit = canvas units per CSS pixel. Returns false if the item has no handles. */
export function drawHandles(x: CanvasRenderingContext2D, s: Item, unit: number): boolean {
  const points = handles(s);
  if (!points.length) return false;
  const r = rotator(s, unit);
  x.save();
  x.setLineDash([]); x.globalAlpha = 1; x.lineWidth = 2 * unit; x.strokeStyle = "#1c6fd0"; x.fillStyle = "#fff";
  for (const p of r ? [...points, r] : points) {
    x.beginPath(); x.arc(p[0]!, p[1]!, (p === r ? 9 : 6) * unit, 0, 7); x.fill(); x.stroke();
  }
  if (r) { x.beginPath(); x.arc(r[0]!, r[1]!, 4 * unit, 0.5, 5.5); x.stroke(); }
  x.restore();
  return true;
}

export function hitShape(s: Item, m: P, unit: number): number | "rotate" | "move" | null {
  const points = handles(s);
  if (!points.length) return null;
  const r = rotator(s, unit);
  if (r && len(sub(r, m)) < 20 * unit) return "rotate";
  const distances = points.map((p) => len(sub(p, m)));
  const best = Math.min(...distances);
  if (best < 18 * unit) return distances.indexOf(best);
  const b = bounds(s.q), pad = 12 * unit;
  return m[0]! > b.l - pad && m[0]! < b.r + pad && m[1]! > b.u - pad && m[1]! < b.d + pad ? "move" : null;
}

/** Rebuilds s.q from the points it had when the drag started. */
export function dragShape(s: Item, from: P[], handle: number | "rotate" | "move", m: P, start: P) {
  const k = kind(s), old = { ...s, q: from };
  if (handle === "move") { s.q = from.map((p) => [...add(p, sub(m, start)), ...p.slice(2)]); return; }
  if (handle === "rotate") {
    const b = bounds(from), c = [(b.l + b.r) / 2, (b.u + b.d) / 2];
    let r = Math.atan2(m[1]! - c[1]!, m[0]! - c[0]!) - Math.PI / 2;
    const snapped = Math.round(r / (Math.PI / 12)) * (Math.PI / 12);
    if (Math.abs(r - snapped) < 0.05) r = snapped;
    s.q = from.map((p) => turn(p, c, r));
    return;
  }
  const points = handles(old);
  const to = [m[0]!, m[1]!];
  if (isBox(s)) {
    const q = from.map((p) => [...p]);
    q[handle === 1 || handle === 2 ? 1 : 0]![0] = to[0]!;
    q[handle > 1 ? 1 : 0]![1] = to[1]!;
    s.q = q;
  } else if (k === "line" || k === "arrow" || k === "axes" || k === "ruler") {
    const other = points[1 - handle]!;
    const v = sub(to, other), angle = Math.atan2(v[1]!, v[0]!);
    const level = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const end = Math.abs(angle - level) < Math.PI / 60 ? add(other, mul([Math.cos(level), Math.sin(level)], len(v))) : to;
    const a = handle === 0 ? end : other, b = handle === 0 ? other : end;
    if (k === "arrow" && s.poly) {
      // Both barbs always have the same length and angle (an even V).
      const head = Math.min(len(sub(from[2]!, from[1]!)), len(sub(b, a)) * 0.45);
      const back = Math.atan2(a[1]! - b[1]!, a[0]! - b[0]!);
      const wing = (side: number) => add(b, mul([Math.cos(back + side), Math.sin(back + side)], head));
      s.q = [a, b, wing(Math.PI / 5.5), b, wing(-Math.PI / 5.5)];
    } else s.q = [a, b];
  } else if (k === "circle" || k === "ellipse" || k === "rectangle" || k === "square") {
    const fixed = points[(handle + 2) % 4]!;
    const round = k === "circle" || k === "ellipse";
    const axis = round ? oval(from).a : mul(sub(from[1]!, from[0]!), 1 / (len(sub(from[1]!, from[0]!)) || 1));
    const normal = [-axis[1]!, axis[0]!];
    const d = sub(to, fixed), w = mul(axis, dot(d, axis)), h = mul(normal, dot(d, normal));
    if (round) {
      const c = mid(fixed, to), rx = Math.max(6, len(w) / 2), ry = Math.max(6, len(h) / 2);
      s.q = steps(72, (t) => add(c, add(mul(axis, rx * Math.cos(t * Math.PI * 2)), mul(normal, ry * Math.sin(t * Math.PI * 2)))));
      s.shape = "ellipse";
    } else {
      const q: P[] = [];
      q[handle] = to; q[(handle + 2) % 4] = fixed;
      q[(handle + 1) % 4] = add(fixed, handle % 2 ? w : h);
      q[(handle + 3) % 4] = add(fixed, handle % 2 ? h : w);
      s.q = [...q, q[0]!];
      s.shape = "rectangle";
    }
  } else if (k === "arc" || k === "curve") {
    points[handle] = to;
    s.q = steps(k === "arc" ? 40 : 48, (t) => bezier(points, t));
  } else {
    points[handle] = to;
    s.q = [...points, points[0]!];
  }
}
