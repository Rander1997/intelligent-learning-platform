"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

export type InkPick = { color: string; rgb: string; scale: number; shapeKind: Cfg["shape"]; eraseMode: Cfg["erase"] };
type Cfg = { c: string; w: number; a: number; erase: "part" | "whole" | "highlight"; shape: "line" | "arrow" | "rect" | "oval" | "tri" };
const TOOL_META: Record<string, { label: string; color: string; alpha: number }> = {
  fountain: { label: "قلم حبر", color: "#1b2a6b", alpha: 1 },
  ball: { label: "قلم جاف", color: "#1746d1", alpha: 1 },
  gel: { label: "قلم جل", color: "#111111", alpha: 1 },
  fine: { label: "قلم تحديد رفيع", color: "#111111", alpha: 1 },
  calli: { label: "قلم خط عربي", color: "#111111", alpha: 1 },
  neon: { label: "قلم نيون", color: "#00b8ff", alpha: 1 },
  brush: { label: "فرشاة", color: "#d62d4a", alpha: 1 },
  pencil: { label: "قلم رصاص", color: "#444444", alpha: .65 },
  marker: { label: "تظليل", color: "#ffd400", alpha: .38 },
  tape: { label: "شريط إخفاء", color: "#9bb4e8", alpha: 1 },
  eraser: { label: "ممحاة", color: "#ff8fb3", alpha: 1 },
  lasso: { label: "تحديد ونقل", color: "#38e8ff", alpha: 1 },
  shape: { label: "أشكال هندسية", color: "#315de8", alpha: 1 },
  text: { label: "نص", color: "#17243b", alpha: 1 },
  note: { label: "ملاحظة", color: "#ffd400", alpha: 1 },
  image: { label: "صورة", color: "#38a7e8", alpha: 1 },
  ruler: { label: "مسطرة", color: "#9fd8ff", alpha: 1 },
  laser: { label: "مؤشر ليزر", color: "#ff2d55", alpha: 1 },
  hand: { label: "الكتابة بالإصبع", color: "#c98560", alpha: 1 },
  mic: { label: "تسجيل صوتي", color: "#38e8ff", alpha: 1 },
};
export const PENS = ["fountain", "ball", "gel", "fine", "calli", "neon", "brush", "pencil"];
export const EDITOR_TOOL_ORDER = ["fountain", "ball", "gel", "fine", "calli", "neon", "brush", "pencil", "marker", "eraser", "text", "tape", "mic", "laser", "ruler", "hand", "lasso", "shape", "note", "image"];
const FACTOR: Record<string, number> = { fountain: 1.2, ball: .9, gel: 1.5, fine: .5, pencil: .8, calli: 1.15, neon: 1.7, brush: 1.4 };
const DEFAULT_CFG: Cfg = { c: "#1746d1", w: 1, a: 1, erase: "part", shape: "rect" };
const PALETTE = ["#111111", "#1b2a6b", "#1746d1", "#d62d4a", "#087a58", "#7b3fc4", "#d96a00", "#ffd400"];

function art(id: string, color: string) {
  const metal = "url(#rander-ink-metal)", navy = "url(#rander-ink-navy)";
  if (id === "lasso") return <><ellipse cx="11" cy="9" rx="9" ry="6.5" fill="#38e8ff22" stroke={color} strokeWidth="2" strokeDasharray="3 2" /><path d="m13 11 9 5-4 1 3 5-2 1-3-5-3 3z" fill={metal} /></>;
  if (id === "text") return <path d="M4 3h16v5h-2l-1-2h-3v13l2 1v2H8v-2l2-1V6H7L6 8H4z" fill={metal} />;
  if (id === "shape") return <><rect x="2" y="3" width="12" height="12" rx="2" fill={navy} /><circle cx="16" cy="9" r="6" fill={color} /><path d="M12 11 19 22H5z" fill={metal} /></>;
  if (id === "note") return <><path d="M4 3h16v12l-6 6H4z" fill="#ffd84a" stroke="#a87900" /><path d="M14 21v-6h6" stroke="#a87900" /></>;
  if (id === "image") return <><rect x="2" y="4" width="20" height="16" rx="2" fill="#69b9ef" stroke="#d9f0ff" /><circle cx="16" cy="9" r="2" fill="#ffe477" /><path d="m4 18 6-7 5 5 2-2 3 4" fill="#247a59" /></>;
  if (id === "ruler") return <><rect x="5" y="2" width="14" height="20" rx="1" fill="#b9e2ff" stroke="#416e9a" /><path d="M7 5h5M7 8h3M7 11h5M7 14h3M7 17h5" stroke="#416e9a" /></>;
  if (id === "laser") return <><path d="M12 22V8" stroke={color} strokeWidth="3" /><path d="m8 12 4-10 4 10z" fill={metal} /><circle cx="12" cy="3" r="2" fill={color} /></>;
  if (id === "hand") return <path d="M8 13V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v9-5a2 2 0 0 1 4 0v9c0 5-3 8-8 8-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-3z" fill="#e9b18e" stroke="#9a6347" />;
  if (id === "mic") return <><rect x="8" y="2" width="8" height="14" rx="4" fill={metal} /><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" stroke={color} /></>;
  if (id === "tape") return <><circle cx="11" cy="11" r="9" fill={color} /><circle cx="11" cy="11" r="4" fill={metal} /><path d="m13 17 8 5" stroke={metal} strokeWidth="3" /></>;
  if (id === "eraser") return <g transform="rotate(45 12 12)"><rect x="7" y="0" width="10" height="14" rx="3" fill={color} /><path d="M7 12h10v3H7z" fill={metal} /><rect x="7" y="15" width="10" height="10" rx="2" fill={navy} /></g>;
  if (id === "marker") return <g transform="rotate(45 12 12)"><rect x="7" y="0" width="10" height="17" rx="2" fill={navy} /><rect x="7" y="5" width="10" height="6" fill={color} /><path d="M9 17h6v6l-6 3z" fill={color} /></g>;
  return <g transform="rotate(45 12 12)"><rect x="8.8" y="-1" width="6.4" height="20" rx="2" fill={id === "pencil" ? "#ffc933" : id === "fountain" ? navy : metal} /><rect x="11" y="1" width="2" height="16" fill={color} /><path d="M8.8 19h6.4L12 26z" fill={id === "pencil" ? "#e9c08a" : metal} /><circle cx="12" cy="25.5" r=".9" fill={color} /></g>;
}

export function InkBar({
  tools = EDITOR_TOOL_ORDER, active, onPick, onBack, onUndo, onRedo, canUndo = true, canRedo = true,
  onShare, onMore, onPaper, onAddPage, contextContent, disabledTools = [], optionlessTools = [], newPageLabel = "صفحة جديدة", moreLabel = "المزيد", paperLabel = "نوع الورق", compactWritingMode = false,
}: {
  tools?: string[]; active: string; onPick: (id: string, pick: InkPick) => void;
  onBack?: () => void; onUndo?: () => void; onRedo?: () => void; canUndo?: boolean; canRedo?: boolean;
  onShare?: () => void; onMore?: () => void; onPaper?: () => void; onAddPage?: () => void;
  contextContent?: ReactNode; disabledTools?: string[]; optionlessTools?: string[]; newPageLabel?: string; moreLabel?: string; paperLabel?: string; compactWritingMode?: boolean;
}) {
  const [saved, setSaved] = useState<Record<string, Cfg>>({});
  const [open, setOpen] = useState(false);
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const previousActive = useRef(active);
  const [pen, setPen] = useState("ball");
  const [shape, setShape] = useState<Cfg["shape"]>("line");
  const [erase, setErase] = useState<Cfg["erase"]>("part");
  const toolStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => { try { setSaved(JSON.parse(localStorage.getItem("rander.editor-tools.v2") || "{}")); } catch {} }, []);
  const cfg = (id: string): Cfg => ({ ...DEFAULT_CFG, ...(saved[id] ?? {}), c: saved[id]?.c ?? TOOL_META[id]?.color ?? DEFAULT_CFG.c, a: saved[id]?.a ?? TOOL_META[id]?.alpha ?? DEFAULT_CFG.a });
  useEffect(() => {
    if (previousActive.current === active) return;
    const matches = Boolean(selectedTool && (
      (PENS.includes(selectedTool) && active === "pen") ||
      ((selectedTool === "marker" || selectedTool === "tape") && ["highlighter", "pen", "marker"].includes(active)) ||
      (selectedTool === "lasso" && ["cursor", "select", "lasso", "off"].includes(active)) ||
      (selectedTool === "shape" && ["shape", "pen", "rectangle", "ellipse"].includes(active)) ||
      ((selectedTool === "text" || selectedTool === "note") && active === "text") ||
      (["image", "mic", "laser", "hand"].includes(selectedTool) && ["cursor", "select", "off", "lasso"].includes(active)) ||
      (selectedTool === "ruler" && ["shape", "pen", "cursor", "lasso"].includes(active))
    ));
    if (!matches) setSelectedTool(null);
    previousActive.current = active;
  }, [active, selectedTool]);
  const current = selectedTool ?? (active === "highlighter" ? "marker" : PENS.includes(active) ? active : active === "pen" ? pen : active === "cursor" || active === "select" || active === "off" ? "lasso" : active);
  const send = (id: string, v: Cfg) => {
    const n = Number.parseInt(v.c.slice(1), 16);
    onPick(id, { rgb: v.c, color: `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${v.a})`, scale: v.w * (FACTOR[id] ?? 1), shapeKind: v.shape, eraseMode: v.erase });
  };
  const change = (id: string, patch: Partial<Cfg>) => {
    const next = { ...cfg(id), ...patch };
    const all = { ...saved, [id]: next };
    setSaved(all); try { localStorage.setItem("rander.editor-tools.v2", JSON.stringify(all)); } catch {}
    send(id, next);
  };
  const select = (id: string) => {
    const nextPen = PENS.includes(id);
    setSelectedTool(id);
    if (nextPen) setPen(id);
    if (id === "shape") setShape(cfg(id).shape);
    if (id === "eraser") setErase(cfg(id).erase);
    const wasCurrent = current === id;
    setOpen(wasCurrent ? !open : false);
    send(id, cfg(id));
  };
  const iconButton = (label: string, action: (() => void) | undefined, disabled = false, glyph?: ReactNode) => (
    <button type="button" aria-label={label} title={label} disabled={disabled || !action} onClick={action} style={{ ...fixedButton, opacity: disabled || !action ? .35 : 1, cursor: disabled || !action ? "not-allowed" : "pointer" }}>{glyph}</button>
  );
  const buttonStyle = (id: string): CSSProperties => ({
    width: 40, minWidth: 40, height: 42, padding: 7, display: "grid", placeItems: "center", flex: "0 0 auto",
    color: current === id ? "#38e8ff" : "#edf1fb", background: current === id ? "#38e8ff20" : "transparent",
    border: 0, borderBottom: current === id ? "2px solid #38e8ff" : "2px solid transparent", borderRadius: 9, cursor: "pointer",
  });
  return (
    <div dir="ltr" className="rander-editor-toolbar" style={{ width: "100%", minWidth: 0, display: "grid", gap: 5, color: "#eef1fb", position: "sticky", top: 6, zIndex: 30 }}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><defs>
        <linearGradient id="rander-ink-metal"><stop stopColor="#6b7689" /><stop offset=".4" stopColor="#fff" /><stop offset="1" stopColor="#7d889c" /></linearGradient>
        <linearGradient id="rander-ink-navy"><stop stopColor="#0b1440" /><stop offset=".4" stopColor="#5b7cff" /><stop offset="1" stopColor="#101c5c" /></linearGradient>
      </defs></svg>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, width: "100%" }}>
        {onBack && <div style={fixedGroup}>{iconButton("رجوع", onBack, false, <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4m6-6-6 6 6 6" /></svg>)}</div>}
        <div ref={toolStripRef} role="toolbar" aria-label="أدوات التحرير" style={{ display: "flex", alignItems: "center", flex: "1 1 0", minWidth: 0, height: 48, padding: "2px 7px", gap: 2, overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none", overscrollBehaviorInline: "contain", background: "#9a9a9ecc", backdropFilter: "blur(14px)", borderRadius: 24 }}>
          {tools.filter((id) => TOOL_META[id]).map((id) => {
            const disabled = disabledTools.includes(id);
            return <button key={id} type="button" title={TOOL_META[id].label} aria-label={TOOL_META[id].label} aria-pressed={current === id} aria-disabled={disabled}
              disabled={disabled} style={{ ...buttonStyle(id), opacity: disabled ? .32 : 1, cursor: disabled ? "not-allowed" : "pointer" }} onClick={() => { if (!disabled) select(id); }}>
              <svg width="24" height="24" viewBox="0 0 24 24" style={{ overflow: "visible", fill: "none", stroke: "none" }} aria-hidden="true">{art(id, cfg(id).c)}</svg>
            </button>;
          })}
          <button type="button" aria-label={newPageLabel} title={newPageLabel} disabled={!onAddPage} onClick={onAddPage} style={{ ...buttonStyle("add-page"), color: "#edf1fb", borderBottom: 0, opacity: onAddPage ? 1 : .35 }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 7v10M7 12h10" /></svg></button>
          <button type="button" aria-label="الأدوات التالية" title="الأدوات التالية" onClick={() => { const strip = toolStripRef.current; if (!strip) return; const max = strip.scrollWidth - strip.clientWidth; strip.scrollTo({ left: strip.scrollLeft >= max - 2 ? 0 : strip.scrollLeft + 200, behavior: "smooth" }); }} style={{ ...buttonStyle("next-tools"), color: "#edf1fb", borderBottom: 0 }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 7 7-7 7" /></svg></button>
        </div>
        <div style={fixedGroup}>
          {iconButton("تراجع", onUndo, !canUndo, <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M8 6 4 10l4 4M4 10h11a5 4.5 0 0 1 0 9h-3" /></svg>)}
          {iconButton("إعادة", onRedo, !canRedo, <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m16 6 4 4-4 4m4-4H9a5 4.5 0 0 0 0 9h3" /></svg>)}
          {iconButton("مشاركة", onShare, false, <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M8 10H5v11h14V10h-3M12 15V3m-4 4 4-4 4 4" /></svg>)}
          {iconButton(moreLabel, onMore, false, compactWritingMode ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9.5" /><path d="M12 10.5v6M12 7.2v.1" /></svg> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 7v.1M12 12v.1M12 17v.1" /></svg>)}
          {iconButton(paperLabel, onPaper, false, compactWritingMode ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h10l3 3v15H4V3zM17 3v4h4M8 12h8M8 16h8" /></svg> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h12v18H5V8zM7 3v5H5m4 5h8m-8 4h8" /></svg>)}
        </div>
      </div>
      {open && TOOL_META[current] && !optionlessTools.includes(current) && !["lasso", "image", "mic", "hand", "laser", "ruler"].includes(current) && (
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 9, maxWidth: "100%", overflowX: "auto", padding: "5px 9px", color: "#eef1fb", background: "#171a26f2", borderRadius: 20, boxShadow: "0 10px 30px #0b102040" }}>
          {current === "eraser" ? <>
            {([["part", "ممحاة دقيقة"], ["whole", "مسح الخط"], ["highlight", "مسح التظليل"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => { setErase(value); change(current, { erase: value }); }} style={optionButton(erase === value)}>{label}</button>)}
          </> : current === "shape" ? <>
            {([["line", "خط"], ["arrow", "سهم"], ["rect", "مستطيل"], ["oval", "دائرة"], ["tri", "مثلث"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => { setShape(value); change(current, { shape: value }); }} style={optionButton(shape === value)}>{label}</button>)}
          </> : null}
          {current !== "eraser" && <>
            {PALETTE.map((color) => <button key={color} type="button" aria-label={`لون ${color}`} title={color} onClick={() => change(current, { c: color })} style={{ width: 25, height: 25, minWidth: 25, borderRadius: "50%", background: color, border: cfg(current).c === color ? "3px solid #fff" : "1px solid #ffffff66", padding: 0 }} />)}
            <input type="color" aria-label="لون مخصص" value={cfg(current).c} onChange={(event) => change(current, { c: event.target.value })} style={{ width: 30, height: 30, padding: 0, border: 0, background: "transparent" }} />
          </>}
          <label style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", fontSize: 12 }}>السماكة<input aria-label="السماكة" type="range" min=".3" max="4" step=".1" value={cfg(current).w} onChange={(event) => change(current, { w: Number(event.target.value) })} /></label>
          {current !== "eraser" && <label style={{ display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", fontSize: 12 }}>الشفافية<input aria-label="الشفافية" type="range" min=".1" max="1" step=".05" value={cfg(current).a} onChange={(event) => change(current, { a: Number(event.target.value) })} /></label>}
        </div>
      )}
      {contextContent && <div dir="rtl" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, padding: 5, borderRadius: 14, background: "#171a26e8" }}>{contextContent}</div>}
    </div>
  );
}

const fixedGroup: CSSProperties = { display: "flex", alignItems: "center", flex: "0 0 auto", gap: 2, height: 48, padding: "2px 5px", borderRadius: 24, background: "#9a9a9ecc", backdropFilter: "blur(14px)" };
const fixedButton: CSSProperties = { width: 36, minWidth: 36, height: 42, padding: 7, display: "grid", placeItems: "center", border: 0, borderRadius: 18, color: "#f7f8fb", background: "transparent", cursor: "pointer" };
function optionButton(active: boolean): CSSProperties { return { minHeight: 34, padding: "0 10px", border: 0, borderRadius: 14, color: "#eef1fb", background: active ? "#ffffff26" : "transparent", whiteSpace: "nowrap", cursor: "pointer" }; }
