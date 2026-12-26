"use client";

import { useState } from "react";
import type { PointerEvent } from "react";

type Instrument = "ruler" | "protractor" | "compass";

type GeometryInstrumentsProps = {
  onDrawCircle: (radiusPercent: number) => void;
  onDrawLine: () => void;\n  onDrawPolygon: (shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square") => void;
  onMeasureAngle: () => void;
  onCancelPlacement: () => void;
  placementMode: "line" | "circle" | "polygon" | null;
  measuringAngle?: boolean;
};

export default function GeometryInstruments({ onDrawCircle, onDrawLine, onDrawPolygon, onMeasureAngle, onCancelPlacement, placementMode, measuringAngle = false }: GeometryInstrumentsProps) {
  const [instrument, setInstrument] = useState<Instrument>("ruler");
  const [open, setOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [radius, setRadius] = useState(14);\n  const [polygonShape, setPolygonShape] = useState<"triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square">("triangle");
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ pointerId: number; x: number; y: number; originX: number; originY: number } | null>(null);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button,input")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: position.x, originY: position.y });
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragStart || dragStart.pointerId !== event.pointerId) return;
    setPosition({
      x: Math.max(-180, Math.min(180, dragStart.originX + event.clientX - dragStart.x)),
      y: Math.max(-120, Math.min(120, dragStart.originY + event.clientY - dragStart.y)),
    });
  };
  const stopDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart?.pointerId === event.pointerId && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragStart(null);
  };

  return (
    <div className="geometry-instruments" dir="rtl" onClick={(event) => event.stopPropagation()}>
      <div className="geometry-instrument-actions">
        <button type="button" className={open ? "active" : ""} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="أدوات الهندسة">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 18 3l3 3L6 21H3zM7 17l2 2m2-6 2 2m2-6 2 2" /></svg>
          <span>أدوات الهندسة</span>
        </button>
        {open && <button type="button" className="geometry-close" onClick={() => setOpen(false)} aria-label="إغلاق أدوات الهندسة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>}
      </div>
      {open && <section className="geometry-instrument-panel" aria-label="المسطرة والمنقلة والفرجار">
        <div className="geometry-instrument-tabs">
          <button type="button" className={instrument === "ruler" ? "active" : ""} onClick={() => setInstrument("ruler")}>مسطرة</button>
          <button type="button" className={instrument === "protractor" ? "active" : ""} onClick={() => setInstrument("protractor")}>منقلة</button>
          <button type="button" className={instrument === "compass" ? "active" : ""} onClick={() => setInstrument("compass")}>فرجار</button>
        </div>
        <div className="geometry-instrument-stage">
          <div
            className={`geometry-instrument geometry-${instrument}`}
            style={{ transform: `translate(${position.x}px, ${position.y}px) rotate(${rotation}deg)` }}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
          >
            {instrument === "ruler" && <svg viewBox="0 0 420 74" role="img" aria-label="مسطرة مدرجة">
              <rect x="2" y="2" width="416" height="70" rx="7" />
              {Array.from({ length: 41 }, (_, index) => <g key={index}><path d={`M ${10 + index * 10} 5 v${index % 10 === 0 ? 30 : index % 5 === 0 ? 22 : 12}`} /><title>{index / 10}</title>{index % 10 === 0 && <text x={10 + index * 10} y="53">{index / 10}</text>}</g>)}
              <path className="instrument-edge" d="M10 64H410" />
            </svg>}
            {instrument === "protractor" && <svg viewBox="0 0 320 190" role="img" aria-label="منقلة نصف دائرية مدرجة">
              <path d="M20 165 A140 140 0 0 1 300 165 Z" />
              {Array.from({ length: 19 }, (_, index) => {
                const angle = Math.PI + (Math.PI * index) / 18;
                const x1 = 160 + Math.cos(angle) * 116;
                const y1 = 165 + Math.sin(angle) * 116;
                const x2 = 160 + Math.cos(angle) * 137;
                const y2 = 165 + Math.sin(angle) * 137;
                const tx = 160 + Math.cos(angle) * 96;
                const ty = 165 + Math.sin(angle) * 96;
                return <g key={index}><path d={`M ${x1} ${y1} L ${x2} ${y2}`} /><text x={tx} y={ty}>{index * 10}</text></g>;
              })}
              <path className="instrument-edge" d="M20 165H300" />
              <circle cx="160" cy="165" r="3" />
            </svg>}
            {instrument === "compass" && <svg viewBox="0 0 210 180" role="img" aria-label="فرجار هندسي">
              <path d="M103 20 48 151M107 20 163 151" />
              <path d="M94 20 Q105 8 116 20L110 34H100Z" />
              <circle cx="105" cy="20" r="8" />
              <path d="M42 151l12-4-5 12zM157 159l-5-12 12 4z" />
              <path className="instrument-adjust" d="M75 88 Q105 104 135 88M105 28V94" />
            </svg>}
          </div>
        </div>
        <div className="geometry-instrument-controls">
          <button type="button" onClick={() => setRotation((value) => (value + 15) % 360)} aria-label="تدوير الأداة 15 درجة">تدوير 15°</button>
          <button type="button" onClick={() => { setRotation(0); setPosition({ x: 0, y: 0 }); }}>إعادة ضبط</button>
        </div>
        {instrument === "ruler" && <><button type="button" className={`geometry-primary-action ${placementMode === "line" ? "active" : ""}`} onClick={placementMode === "line" ? onCancelPlacement : onDrawLine}>{placementMode === "line" ? "إلغاء رسم الخط" : "تحديد الخط بالسحب على الصفحة"}</button><div className="geometry-polygon-controls"><label htmlFor="geometry-polygon-shape">إنشاء شكل هندسي</label><select id="geometry-polygon-shape" value={polygonShape} onChange={(event) => setPolygonShape(event.target.value as typeof polygonShape)}><option value="triangle">مثلث</option><option value="rectangle">مستطيل</option><option value="square">مربع</option><option value="diamond">معين</option><option value="pentagon">خماسي</option><option value="hexagon">سداسي</option></select><button type="button" className={`geometry-primary-action ${placementMode === "polygon" ? "active" : ""}`} onClick={() => placementMode === "polygon" ? onCancelPlacement() : onDrawPolygon(polygonShape)}>{placementMode === "polygon" ? "إلغاء إنشاء الشكل" : "ارسم الشكل بالسحب على الصفحة"}</button></div></>}
        <button type="button" className="geometry-primary-action" onClick={onMeasureAngle}>{measuringAngle ? "إلغاء قياس الزاوية" : "قياس زاوية بثلاث نقاط"}</button>
        {measuringAngle && <p className="geometry-instrument-hint">انقر على طرف الضلع الأول، ثم رأس الزاوية، ثم طرف الضلع الثاني على الصفحة.</p>}
        {placementMode && <p className="geometry-instrument-hint">{placementMode === "line" ? "المسطرة: اضغط على الصفحة واسحب لتحديد طول الخط واتجاهه." : placementMode === "polygon" ? "الشكل الهندسي: اسحب على الصفحة لتحديد مساحة الشكل وحجمه." : "الفرجار: اضغط لتحديد المركز ثم اسحب لتحديد نصف القطر. الشريط يحدد نصف القطر الافتراضي عند النقر فقط."}</p>}
        {instrument === "compass" && <div className="geometry-compass-controls">
          <label htmlFor="compass-radius">نصف قطر الدائرة</label>
          <input id="compass-radius" type="range" min="5" max="24" value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
          <span>{radius}%</span>
          <button type="button" className={`geometry-primary-action ${placementMode === "circle" ? "active" : ""}`} onClick={placementMode === "circle" ? onCancelPlacement : () => onDrawCircle(radius)}>{placementMode === "circle" ? "إلغاء رسم الدائرة" : "ارسم بالسحب من المركز إلى المحيط"}</button>
        </div>}
        {instrument === "protractor" && <p className="geometry-instrument-hint">حرّك المنقلة ودوّرها لمطابقة ضلع الزاوية، ثم اقرأ التدريج عند الضلع الآخر.</p>}
      </section>}
    </div>
  );
}
