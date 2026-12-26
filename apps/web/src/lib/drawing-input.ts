export type DrawingPoint = { x: number; y: number; pressure?: number };
export type PointerSampleLike = { clientX: number; clientY: number; pressure?: number };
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
    .map((sample) => ({\n      x: sample.clientX - rect.left,\n      y: sample.clientY - rect.top,\n      ...(typeof sample.pressure === "number" && Number.isFinite(sample.pressure) && sample.pressure > 0\n        ? { pressure: Math.max(0, Math.min(1, sample.pressure)) }\n        : {}),\n    }))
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

export type EraserPreviewContext = Pick<
  CanvasRenderingContext2D,
  "clearRect" | "drawImage" | "save" | "restore" | "beginPath" | "moveTo" |
  "lineTo" | "stroke" | "arc" | "setLineDash"
> & {
  globalCompositeOperation: GlobalCompositeOperation;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
};

export function drawEraserPreview(
  context: EraserPreviewContext,
  committedCanvas: HTMLCanvasElement | null,
  points: readonly DrawingPoint[],
  width: number,
  canvasWidth: number,
  canvasHeight: number,
): void {
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  if (committedCanvas) context.drawImage(committedCanvas, 0, 0, canvasWidth, canvasHeight);
  if (!points.length) return;

  context.save();
  context.globalCompositeOperation = "destination-out";
  context.lineWidth = Math.max(1, width);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) {
    context.lineTo(points[index].x, points[index].y);
  }
  if (points.length === 1) {
    context.arc(points[0].x, points[0].y, Math.max(0.5, width / 2), 0, Math.PI * 2);
  }
  context.stroke();
  context.restore();

  const last = points[points.length - 1];
  context.save();
  context.globalCompositeOperation = "source-over";
  context.strokeStyle = "rgba(92, 105, 126, 0.8)";
  context.lineWidth = 1.25;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash([3, 3]);
  context.beginPath();
  context.arc(last.x, last.y, Math.max(1, width / 2), 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

/** Decide whether a pointer may begin a drawing gesture under the user's touch policy. */
export function shouldAcceptDrawingPointer(pointerType: string, ignoreTouch: boolean): boolean {
  return !(ignoreTouch && pointerType === "touch");
}

/** A gesture may only be changed by the pointer that created it. */
export function isActiveDrawingPointer(activePointerId: number | null, eventPointerId: number): boolean {
  return activePointerId !== null && activePointerId === eventPointerId;
}

/** Convert normalized PointerEvent pressure to a bounded, legible pen width. */
export function getPressureAdjustedWidth(baseWidth: number, pressure?: number): number {
  const safeBase = Number.isFinite(baseWidth) ? Math.max(0.5, Math.min(32, baseWidth)) : 2;
  const normalized = typeof pressure === "number" && Number.isFinite(pressure)
    ? Math.max(0, Math.min(1, pressure))
    : 0.5;
  // Neutral pressure (0.5, also the browser fallback for non-pressure hardware) preserves the chosen width.
  return safeBase * (0.55 + normalized * 0.9);
}

export function drawPressureStrokeSamples(
  context: Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "stroke" | "arc" | "fill"> & { lineWidth: number },
  previous: DrawingPoint | null,
  points: readonly DrawingPoint[],
  baseWidth: number,
): DrawingPoint | null {
  if (!points.length) return previous;
  const sequence = previous ? [previous, ...points] : [...points];
  if (sequence.length === 1) {
    context.beginPath();
    context.arc(sequence[0].x, sequence[0].y, getPressureAdjustedWidth(baseWidth, sequence[0].pressure) / 2, 0, Math.PI * 2);
    context.fill();
    return sequence[0];
  }
  for (let index = 1; index < sequence.length; index += 1) {
    const from = sequence[index - 1];
    const to = sequence[index];
    const pressure = ((from.pressure ?? 0.5) + (to.pressure ?? 0.5)) / 2;
    context.lineWidth = getPressureAdjustedWidth(baseWidth, pressure);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  return sequence[sequence.length - 1];
}
