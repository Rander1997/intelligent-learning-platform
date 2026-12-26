import { prepareStrokePoints } from "./stroke-processing";

export type StrokePoint = { x: number; y: number };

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
