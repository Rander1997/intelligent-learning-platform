import { editableShapePath, recognizeGeometry, type RecognizedGeometry } from "../../shape-recognition";
import type { InkStroke, ShapeElement } from "./types";

export const DEFAULT_SHAPE_CONFIDENCE = 0.86;

export function recognizeInkStroke(stroke: InkStroke, minimumConfidence = DEFAULT_SHAPE_CONFIDENCE): ShapeElement | null {
  const geometry = recognizeGeometry(stroke.points);
  const threshold = Number.isFinite(minimumConfidence)
    ? Math.max(0, Math.min(1, minimumConfidence))
    : DEFAULT_SHAPE_CONFIDENCE;
  if (!geometry || !Number.isFinite(geometry.confidence) || geometry.confidence < threshold) return null;
  return shapeElementFromRecognition(stroke, geometry);
}

export function shapeElementFromRecognition(stroke: InkStroke, geometry: RecognizedGeometry): ShapeElement {
  // Recognition deliberately ignores malformed pointer samples. Geometry mapping must
  // use that same finite sample set or a single NaN can poison the entire editable object.
  const finitePoints = stroke.points.filter((point) =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
  );
  if (!finitePoints.length) {
    throw new Error("Cannot create a recognized shape without finite source points.");
  }
  const width = Math.max(1, Number.isFinite(geometry.width) ? geometry.width : 1);
  const height = Math.max(1, Number.isFinite(geometry.height) ? geometry.height : 1);
  const rawMinX = Math.min(...finitePoints.map((point) => point.x));
  const rawMaxX = Math.max(...finitePoints.map((point) => point.x));
  const rawMinY = Math.min(...finitePoints.map((point) => point.y));
  const rawMaxY = Math.max(...finitePoints.map((point) => point.y));
  const rawWidth = Math.max(1, rawMaxX - rawMinX);
  const rawHeight = Math.max(1, rawMaxY - rawMinY);
  const originalLeft = (Number.isFinite(geometry.centerX) ? geometry.centerX : (rawMinX + rawMaxX) / 2) - width / 2;
  const originalTop = (Number.isFinite(geometry.centerY) ? geometry.centerY : (rawMinY + rawMaxY) / 2) - height / 2;
  const left = Math.max(0, Math.min(1000 - width, originalLeft));
  const top = Math.max(0, Math.min(1000 - height, originalTop));
  const fallbackPoints = [
    { x: ((finitePoints[0].x - originalLeft) / width) * 100, y: ((finitePoints[0].y - originalTop) / height) * 100 },
    { x: ((finitePoints[finitePoints.length - 1].x - originalLeft) / width) * 100, y: ((finitePoints[finitePoints.length - 1].y - originalTop) / height) * 100 },
  ];
  const suppliedPoints = geometry.controlPoints;
  const hasValidControlPoints = Boolean(
    suppliedPoints?.length && suppliedPoints.every((point) =>
      Number.isFinite(point.x) && Number.isFinite(point.y)
    )
  );
  const detectedPoints = hasValidControlPoints ? suppliedPoints! : fallbackPoints;
  const controlPoints = detectedPoints.map((point) => {
    const absolute = geometry.shape === "line"
      ? { x: originalLeft + (point.x / 100) * width, y: originalTop + (point.y / 100) * height }
      : { x: rawMinX + (point.x / 100) * rawWidth, y: rawMinY + (point.y / 100) * rawHeight };
    return {
      x: Math.max(-10, Math.min(110, ((absolute.x - left) / width) * 100)),
      y: Math.max(-10, Math.min(110, ((absolute.y - top) / height) * 100)),
    };
  });
  return {
    id: stroke.id,
    type: "shape",
    shape: geometry.shape,
    x: left / 1000,
    y: top / 1000,
    width: Math.max(0.018, Math.min(1, width / 1000)),
    height: Math.max(0.014, Math.min(1, height / 1000)),
    controlPoints,
    color: stroke.color,
    strokeWidth: Number.isFinite(stroke.width) ? Math.max(0.5, Math.min(40, stroke.width)) : 2,
    confidence: Math.max(0, Math.min(1, Number.isFinite(geometry.confidence) ? geometry.confidence : 0)),
    sourceStroke: { ...stroke, points: stroke.points.map((point) => ({ ...point })) },
  };
}

export function restoreShapeSource(shape: ShapeElement): InkStroke {
  return { ...shape.sourceStroke, points: shape.sourceStroke.points.map((point) => ({ ...point })) };
}

export function shapeSvgPath(shape: ShapeElement): string {
  return editableShapePath(shape.shape, shape.controlPoints);
}

export function shapePointFromPage(
  shape: ShapeElement,
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
): { x: number; y: number } {
  const pageX = ((clientX - rect.left) / Math.max(1, rect.width)) * 1000;
  const pageY = ((clientY - rect.top) / Math.max(1, rect.height)) * 1000;
  return {
    x: Math.max(-10, Math.min(110, ((pageX - shape.x * 1000) / Math.max(1, shape.width * 1000)) * 100)),
    y: Math.max(-10, Math.min(110, ((pageY - shape.y * 1000) / Math.max(1, shape.height * 1000)) * 100)),
  };
}

