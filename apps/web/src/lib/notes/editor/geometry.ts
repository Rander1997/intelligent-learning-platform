import type { TextElement } from "./types";

export type NormalizedPoint = { x: number; y: number };

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function toNormalizedPoint(clientX: number, clientY: number, rect: Pick<DOMRect, "left" | "top" | "width" | "height">): NormalizedPoint {
  return {
    x: clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1),
    y: clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1),
  };
}

export function createTextElement(id: string, point: NormalizedPoint): TextElement {
  const width = 0.4;
  return {
    id,
    type: "text",
    x: clamp(point.x, 0, 1 - width),
    y: clamp(point.y, 0, 0.95),
    width,
    height: 0.05,
    text: "",
    fontSize: 16,
    lineHeight: 1.55,
    fontWeight: 400,
    stylePreset: "body",
    color: "#17243b",
    align: "right",
    italic: false,
    underline: false,
    background: null,
  };
}

export function moveTextElement(element: TextElement, dx: number, dy: number): TextElement {
  return {
    ...element,
    x: clamp(element.x + dx, 0, 1 - element.width),
    y: clamp(element.y + dy, 0, 1 - element.height),
  };
}

export function resizeTextElement(
  element: TextElement,
  handle: "nw" | "ne" | "sw" | "se",
  dx: number,
  dy: number,
  minWidth = 0.12,
  minHeight = 0.035,
): TextElement {
  let { x, y, width, height } = element;
  if (handle.includes("e")) width = clamp(width + dx, minWidth, 1 - x);
  if (handle.includes("s")) height = clamp(height + dy, minHeight, 1 - y);
  if (handle.includes("w")) {
    const right = x + width;
    width = clamp(width - dx, minWidth, right);
    x = right - width;
  }
  if (handle.includes("n")) {
    const bottom = y + height;
    height = clamp(height - dy, minHeight, bottom);
    y = bottom - height;
  }
  return { ...element, x, y, width, height };
}

export function normalizeMeasuredHeight(pixelHeight: number, pageHeight: number): number {
  return clamp(pixelHeight / Math.max(1, pageHeight), 0.035, 0.95);
}
