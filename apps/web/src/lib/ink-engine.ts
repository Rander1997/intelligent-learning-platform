import type { DrawingPoint } from "./drawing-input";

export const HOLD_TO_SNAP_MS = 550;
export const HOLD_RADIUS_PX = 4;

/** A tilted stylus draws a broader line. Folded into pressure so it is saved with the stroke. */
export function applyTilt(points: DrawingPoint[], event: { pointerType: string; tiltX?: number; tiltY?: number }): DrawingPoint[] {
  if (event.pointerType !== "pen") return points;
  const tilt = Math.max(Math.abs(event.tiltX ?? 0), Math.abs(event.tiltY ?? 0));
  const boost = Math.max(0, Math.min(1, (tilt - 30) / 50)) * 0.3;
  return boost ? points.map((p) => ({ ...p, pressure: Math.min(1, (p.pressure ?? 0.5) + boost) })) : points;
}

/** Short, damped extrapolation of the pen tip. Display only, never saved. */
export function predictTip(points: readonly DrawingPoint[]): DrawingPoint | null {
  if (points.length < 3) return null;
  const a = points[points.length - 3];
  const b = points[points.length - 1];
  const dx = (b.x - a.x) / 2;
  const dy = (b.y - a.y) / 2;
  const length = Math.hypot(dx, dy);
  if (length < 0.8) return null;
  const scale = Math.min(0.8, 10 / length);
  return { x: b.x + dx * scale, y: b.y + dy * scale, pressure: b.pressure };
}
