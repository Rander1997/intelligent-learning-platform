"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import type { LocalAnnotation } from "@/lib/local-learner-store";
import { normalizeNotebookFontSize, normalizeNotebookLineHeight } from "@/lib/notebook-typography";
import { defaultShapeControlPoints, editableShapePath } from "@/lib/shape-recognition";
import { measureThreePointAngle } from "@/lib/geometry-measurements";
import { drawPressureSmoothStroke, drawSmoothStroke } from "@/lib/smooth-stroke";

type Point = { x: number; y: number; pressure?: number };
type Stroke = { points: Point[]; color: string; width: number; erase?: boolean };

type Props = {
  pageNumber: number;
  pageCount: number;
  pageHeight: number;
  templateClassName: string;
  subject: string;
  strokes: Stroke[];
  annotations: LocalAnnotation[];
  strokeSmoothing: number;
};

export default function NotebookPagePreview({
  pageNumber, pageCount, pageHeight, templateClassName, subject, strokes, annotations, strokeSmoothing,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      for (const stroke of strokes) {
        if (!stroke.points.length) continue;
        context.save();
        context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
        context.strokeStyle = stroke.color;
        context.lineWidth = stroke.width;
        context.lineCap = "round";
        context.lineJoin = "round";
        if (stroke.points.some((point) => typeof point.pressure === "number")) {
          context.fillStyle = stroke.color;
          drawPressureSmoothStroke(context, stroke.points, stroke.width, strokeSmoothing);
        } else {
          drawSmoothStroke(context, stroke.points, strokeSmoothing);
        }
        context.restore();
      }
    };
    draw();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [strokes, strokeSmoothing]);

  return (
    <div
      className={"paper-page notebook-paper-page rander-virtual-page-placeholder " + templateClassName}
      style={{ height: pageHeight, boxSizing: "border-box" }}
      aria-hidden="true"
    >
      <div className="paper-topline">
        <span>Rander · {subject}</span>
        <span>{String(pageNumber).padStart(2, "0")} / {String(pageCount).padStart(2, "0")}</span>
      </div>
      <canvas ref={canvasRef} className="rander-static-page-ink" />
      {annotations.map((item) => {
        if (item.type === "text") {
          return (
            <div
              key={item.id}
              className="annotation-object text-annotation rander-static-page-annotation"
              style={{
                left: item.x + "%", top: item.y + "%", color: item.color,
                fontSize: normalizeNotebookFontSize(item.fontSize),
                lineHeight: normalizeNotebookLineHeight(item.lineHeight),
                fontWeight: item.fontWeight ?? 400,
              }}
            >{item.text}</div>
          );
        }
        if (item.type === "image") {
          return (
            <div
              key={item.id}
              className="annotation-object image-annotation rander-static-page-annotation"
              style={{ left: item.x + "%", top: item.y + "%", width: item.width + "%", height: item.height + "%" }}
            >
              <Image src={item.dataUrl} alt={item.alt} width={1200} height={900} unoptimized draggable={false} />
            </div>
          );
        }
        return (
          <div
            key={item.id}
            className={"annotation-object shape-annotation " + item.shape + " rander-static-page-annotation"}
            style={{
              left: item.x + "%", top: item.y + "%", width: item.width + "%", height: item.height + "%",
              color: item.color, transform: "translate(-50%, -50%) rotate(" + (item.rotation ?? 0) + "deg)",
            }}
          >
            <svg className="recognized-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ strokeWidth: item.strokeWidth ?? 2.8 }}>
              {item.shape === "angle" ? <><path d={editableShapePath(item.shape, item.controlPoints ?? defaultShapeControlPoints(item.shape))} />{(() => { const measurement = measureThreePointAngle(item.controlPoints ?? []); return measurement ? <><path className="angle-arc-marker" d={measurement.arcPath} /><text className="angle-degree-label" x={measurement.labelX} y={measurement.labelY}>{Math.round(measurement.degrees)}°</text></> : null; })()}</> :
                item.shape === "circle" ? <circle cx="50" cy="50" r="45" /> :
                item.shape === "ellipse" ? <ellipse cx="50" cy="50" rx="45" ry="45" /> :
                <path d={editableShapePath(item.shape, item.controlPoints ?? defaultShapeControlPoints(item.shape))} />}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
