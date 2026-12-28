"use client";

import { useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, RefObject } from "react";
import type { ShapeElement } from "@/lib/notes/editor/types";
import { shapePointFromPage, shapeSvgPath } from "@/lib/notes/editor/shapes";
import styles from "./editor.module.css";

type Props = {
  element: ShapeElement;
  selected: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
  onSelect: () => void;
  onChange: (next: ShapeElement) => void;
};

export function ShapeObject({ element, selected, pageRef, onSelect, onChange }: Props) {
  const moveRef = useRef<{ pointerId: number; clientX: number; clientY: number; initialX: number; initialY: number } | null>(null);

  const beginMove = (event: ReactPointerEvent<SVGRectElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect();
    moveRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, initialX: element.x, initialY: element.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveShape = (event: ReactPointerEvent<SVGRectElement>) => {
    const drag = moveRef.current;
    const page = pageRef.current;
    if (!drag || !page || drag.pointerId !== event.pointerId) return;
    const rect = page.getBoundingClientRect();
    onChange({
      ...element,
      x: Math.max(0, Math.min(1 - element.width, drag.initialX + (event.clientX - drag.clientX) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1 - element.height, drag.initialY + (event.clientY - drag.clientY) / Math.max(1, rect.height))),
    });
  };

  const endMove = (event: ReactPointerEvent<SVGRectElement>) => {
    if (moveRef.current?.pointerId === event.pointerId) moveRef.current = null;
  };
  const moveControlPointByKey = (event: ReactKeyboardEvent<SVGCircleElement>, index: number) => {
    const step = event.shiftKey ? 2 : 0.5;
    const delta = event.key === "ArrowLeft" ? { x: -step, y: 0 }
      : event.key === "ArrowRight" ? { x: step, y: 0 }
      : event.key === "ArrowUp" ? { x: 0, y: -step }
      : event.key === "ArrowDown" ? { x: 0, y: step } : null;
    if (!delta) return;
    event.preventDefault();
    onChange({
      ...element,
      controlPoints: element.controlPoints.map((point, pointIndex) => pointIndex === index
        ? { x: Math.max(-10, Math.min(110, point.x + delta.x)), y: Math.max(-10, Math.min(110, point.y + delta.y)) }
        : point),
    });
  };

  const moveShapeByKey = (event: ReactKeyboardEvent<SVGRectElement>) => {
    const step = event.shiftKey ? 0.02 : 0.005;
    const delta = event.key === "ArrowLeft" ? { x: -step, y: 0 }
      : event.key === "ArrowRight" ? { x: step, y: 0 }
      : event.key === "ArrowUp" ? { x: 0, y: -step }
      : event.key === "ArrowDown" ? { x: 0, y: step } : null;
    if (!delta) return;
    event.preventDefault();
    onChange({ ...element, x: Math.max(0, Math.min(1 - element.width, element.x + delta.x)), y: Math.max(0, Math.min(1 - element.height, element.y + delta.y)) });
  };

  const updateControlPoint = (event: ReactPointerEvent<SVGCircleElement>, index: number) => {
    const page = pageRef.current;
    if (!page) return;
    const point = shapePointFromPage(element, event.clientX, event.clientY, page.getBoundingClientRect());
    onChange({
      ...element,
      controlPoints: element.controlPoints.map((current, pointIndex) => pointIndex === index ? point : current),
    });
  };

  const beginControlPoint = (event: ReactPointerEvent<SVGCircleElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect();
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  return (
    <svg
      className={styles.shapeOverlay}
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      aria-label={shapeLabel(element.shape)}
      role="group"
    >
      <g
        transform={`translate(${element.x * 1000} ${element.y * 1000}) scale(${element.width * 10} ${element.height * 10}) rotate(${element.rotationDeg ?? 0} 50 50)`}
        onPointerDown={(event) => { event.stopPropagation(); onSelect(); }}
      >
        <rect
          x="0" y="0" width="100" height="100"
          fill="transparent"
          stroke={selected ? "#6256e8" : "transparent"}
          strokeWidth={selected ? 0.8 : 0}
          strokeDasharray={selected ? "2 2" : undefined}
          vectorEffect="non-scaling-stroke"
          pointerEvents="all"
          onPointerDown={beginMove}
          onPointerMove={moveShape}
          onPointerUp={endMove}
          onPointerCancel={endMove}
          aria-label="تحريك الشكل باستخدام الأسهم"
          role="button"
          tabIndex={0}
          onKeyDown={moveShapeByKey}
        />
        <path
          d={shapeSvgPath(element)}
          fill="none"
          stroke={element.color}
          strokeWidth={Math.max(1.4, element.strokeWidth * 0.9)}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          pointerEvents="stroke"
          className={selected ? styles.shapeSelected : styles.shapePath}
        />
        {selected && element.controlPoints.map((point, index) => (
          <circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={1.7}
            fill="#ffffff"
            stroke="#6256e8"
            strokeWidth={0.7}
            vectorEffect="non-scaling-stroke"
            className={styles.shapeHandle}
            onPointerDown={beginControlPoint}
            onPointerMove={(event) => { if (event.buttons || event.pressure > 0) updateControlPoint(event, index); }}
            onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
            onPointerCancel={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
            aria-label={`نقطة تحكم ${index + 1}، استخدم الأسهم لتحريكها`}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => moveControlPointByKey(event, index)}
          />
        ))}
      </g>
    </svg>
  );
}

function shapeLabel(shape: ShapeElement["shape"]) {
  const labels: Record<ShapeElement["shape"], string> = {
    line: "خط مستقيم", arrow: "سهم", arc: "قوس", curve: "منحنى",
    ellipse: "شكل بيضاوي", circle: "دائرة", rectangle: "مستطيل",
    square: "مربع", triangle: "مثلث", diamond: "معين",
    pentagon: "خماسي", hexagon: "سداسي",
  };
  return labels[shape];
}
