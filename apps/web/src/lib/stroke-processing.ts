export type StrokeSample = { x: number; y: number; pressure?: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const distance = (a: StrokeSample, b: StrokeSample) => Math.hypot(a.x - b.x, a.y - b.y);

/** Keep a compact, ordered sample stream without deleting meaningful corners. */
export function appendStrokeSamples(
  existing: readonly StrokeSample[],
  incoming: readonly StrokeSample[],
  minDistance = 0.35,
  maxPoints = 12_000,
): StrokeSample[] {
  const result = existing.slice();
  for (const point of incoming) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const previous = result[result.length - 1];
    if (previous && distance(previous, point) < minDistance) continue;
    result.push({ x: point.x, y: point.y, ...(typeof point.pressure === "number" && Number.isFinite(point.pressure) ? { pressure: clamp(point.pressure, 0, 1) } : {}) });
  }
  const limit = Number.isFinite(maxPoints) ? Math.max(0, Math.floor(maxPoints)) : 12_000;
  if (limit === 0) return [];
  if (result.length <= limit) return result;
  if (limit === 1) return [result[0]];
  // Retain both endpoints and uniformly preserve the gesture's overall shape.
  const stride = (result.length - 1) / (limit - 1);
  return Array.from({ length: limit }, (_, index) => result[Math.round(index * stride)]);
}

/**
 * Light, corner-aware denoising for display only. The source samples remain untouched
 * so undo, replay, recognition and export can use the original gesture.
 */
export function prepareStrokePoints(
  input: readonly StrokeSample[],
  strength = 0.25,
): StrokeSample[] {
  const points: StrokeSample[] = [];
  for (const point of input) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const previous = points[points.length - 1];
    if (!previous || distance(previous, point) >= 0.2) points.push(point);
  }
  if (points.length < 3) return points;
  const amount = clamp(Number.isFinite(strength) ? strength : 0.25, 0, 1);
  if (amount === 0) return points;

  const output = points.map((point) => ({ x: point.x, y: point.y, ...(point.pressure === undefined ? {} : { pressure: point.pressure }) }));
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = points[index - 1];
    const current = points[index];
    const after = points[index + 1];
    const ax = current.x - before.x;
    const ay = current.y - before.y;
    const bx = after.x - current.x;
    const by = after.y - current.y;
    const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (lengths < 0.001) continue;
    const cosine = clamp((ax * bx + ay * by) / lengths, -1, 1);
    const turn = Math.acos(cosine);
    // Preserve deliberate corners (e.g. Arabic letter joints and diagram vertices).
    if (turn > 0.62) continue;

    const filteredX = before.x * 0.25 + current.x * 0.5 + after.x * 0.25;
    const filteredY = before.y * 0.25 + current.y * 0.5 + after.y * 0.25;
    const blend = amount * 0.72;
    output[index] = {
      x: current.x + (filteredX - current.x) * blend,
      y: current.y + (filteredY - current.y) * blend,
      ...(current.pressure === undefined ? {} : { pressure: current.pressure }),
    };
  }
  return output;
}

export function normalizeStrokeSmoothing(value: unknown, fallback = 0.25): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return clamp(Math.round(value * 100) / 100, 0, 1);
}
