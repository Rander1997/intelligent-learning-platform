import { prepareStrokePoints } from "./stroke-processing";

export type StrokePoint = { x: number; y: number; pressure?: number };

/**
 * Render a locally-smoothed path. The caller retains the untouched source points
 * for recognition, undo, replay and persistence.
 */
export function drawSmoothStroke(
  context: CanvasRenderingContext2D,
  sourcePoints: readonly StrokePoint[],
  smoothing = 0.25,
): void {
  const points = prepareStrokePoints(sourcePoints, smoothing);
  if (points.length === 0) return;
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    context.lineTo(points[0].x + 0.1, points[0].y + 0.1);
  } else if (points.length === 2) {
    context.lineTo(points[1].x, points[1].y);
  } else {
    for (let index = 1; index < points.length - 1; index += 1) {
      const current = points[index];
      const next = points[index + 1];
      context.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2);
    }
    const last = points[points.length - 1];
    context.lineTo(last.x, last.y);
  }
  context.stroke();
}


/**
 * Pressure-aware stroke renderer. It preserves the existing geometric smoothing
 * while varying segment width. A neutral 0.5 pressure retains the selected base width.
 */
export function drawPressureSmoothStroke(
  context: CanvasRenderingContext2D,
  sourcePoints: readonly StrokePoint[],
  baseWidth: number,
  smoothing = 0.25,
): void {
  const points = prepareStrokePoints(sourcePoints, smoothing);
  if (points.length === 0) return;
  const widthFor = (pressure?: number) => {
    const value = typeof pressure === "number" && Number.isFinite(pressure)
      ? Math.max(0, Math.min(1, pressure))
      : 0.5;
    return Math.max(0.5, Math.min(32, baseWidth)) * (0.55 + value * 0.9);
  };
  if (points.length === 1) {
    context.beginPath();
    context.arc(points[0].x, points[0].y, widthFor(points[0].pressure) / 2, 0, Math.PI * 2);
    context.fill();
    return;
  }
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    context.lineWidth = widthFor(((from.pressure ?? 0.5) + (to.pressure ?? 0.5)) / 2);
    context.beginPath();
    // Midpoint-to-midpoint curves keep variable-width ink free of visible facets.
    const first = index === 1;
    const last = index === points.length - 1;
    const before = points[index - 2] ?? from;
    context.moveTo(first ? from.x : (before.x + from.x) / 2, first ? from.y : (before.y + from.y) / 2);
    context.quadraticCurveTo(from.x, from.y, last ? to.x : (from.x + to.x) / 2, last ? to.y : (from.y + to.y) / 2);
    context.stroke();
  }
}
