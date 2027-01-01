export const LAYERS = [1, 2, 3] as const;

/** Draw each layer on its own surface, so an eraser stroke only erases its own layer. */
export function renderLayers<T extends { layer?: number }>(
  target: CanvasRenderingContext2D,
  strokes: readonly T[],
  hidden: readonly number[],
  drawStroke: (context: CanvasRenderingContext2D, stroke: T) => void,
): void {
  const { canvas } = target;
  const buffer = document.createElement("canvas");
  buffer.width = canvas.width;
  buffer.height = canvas.height;
  const context = buffer.getContext("2d");
  if (!context) return;
  for (const layer of LAYERS) {
    const own = strokes.filter((stroke) => (stroke.layer ?? 1) === layer);
    if (!own.length || hidden.includes(layer)) continue;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, buffer.width, buffer.height);
    context.setTransform(target.getTransform());
    own.forEach((stroke) => drawStroke(context, stroke));
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.drawImage(buffer, 0, 0);
    target.restore();
  }
}
