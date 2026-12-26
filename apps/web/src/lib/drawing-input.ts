export type DrawingPoint = { x: number; y: number };
export type PointerSampleLike = { clientX: number; clientY: number };
export type PointerSamplesLike = {
  clientX: number;
  clientY: number;
  getCoalescedEvents?: () => PointerSampleLike[];
};

export function collectPointerPoints(
  event: PointerSamplesLike,
  rect: { left: number; top: number },
): DrawingPoint[] {
  let samples: PointerSampleLike[] = [event];
  if (typeof event.getCoalescedEvents === "function") {
    try {
      const coalesced = event.getCoalescedEvents();
      if (coalesced.length) samples = coalesced;
    } catch {
      // Some browser implementations expose the method but reject a call
      // outside their trusted event dispatch. The parent event is a safe fallback.
      samples = [event];
    }
  }
  return samples
    .map((sample) => ({ x: sample.clientX - rect.left, y: sample.clientY - rect.top }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

export function drawLiveStrokeSamples(
  context: Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "stroke" | "arc" | "fill">,
  previous: DrawingPoint | null,
  points: readonly DrawingPoint[],
): DrawingPoint | null {
  if (!points.length) return previous;
  context.beginPath();
  if (previous) context.moveTo(previous.x, previous.y);
  else context.moveTo(points[0].x, points[0].y);
  for (let index = previous ? 0 : 1; index < points.length; index += 1) {
    context.lineTo(points[index].x, points[index].y);
  }
  if (!previous && points.length === 1) {
    context.arc(points[0].x, points[0].y, 0.5, 0, Math.PI * 2);
    context.fill();
  } else {
    context.stroke();
  }
  return points[points.length - 1];
}
