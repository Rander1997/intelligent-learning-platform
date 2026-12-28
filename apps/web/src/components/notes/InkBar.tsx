"use client";
import { useEffect, useState } from "react";

export type InkPick = { color: string; rgb: string; scale: number };
type Cfg = { c: string; w: number; a: number };
const TOOLS: Record<string, [string, string, number]> = {
  browse: ["تصفح", "#38e8ff", 1], fountain: ["قلم حبر", "#1b2a6b", 1], ball: ["قلم جاف", "#1746d1", 1], gel: ["قلم جل", "#111111", 1], fine: ["تحديد رفيع", "#111111", 1], pencil: ["رصاص", "#444444", .65],
  marker: ["تظليل", "#ffd400", .38], eraser: ["ممحاة", "#ff8fb3", 1], lasso: ["تحديد بالحلقة", "#38e8ff", 1], text: ["نص", "#17243b", 1], shape: ["أشكال", "#315de8", 1],
};
const FACTOR: Record<string, number> = { fountain: 1.2, ball: .9, gel: 1.5, fine: .5, pencil: .8 };
export const PENS = ["fountain", "ball", "gel", "fine", "pencil"];

function art(id: string, c: string) {
  const metal = "url(#ib-m)", navy = "url(#ib-n)";
  if (id === "browse") return <path d="M5 2l15 12-7 1-3 7z" fill={metal} stroke={c} />;
  if (id === "lasso") return <><ellipse cx="11" cy="9" rx="9" ry="6.5" fill="none" stroke={c} strokeWidth="2" strokeDasharray="3 2" /><path d="M13 11l9 5-4 1 3 5-2 1-3-5-3 3z" fill={metal} /></>;
  if (id === "text") return <path d="M4 3h16v5h-2l-1-2h-3v13l2 1v2H8v-2l2-1V6H7L6 8H4z" fill={metal} />;
  if (id === "shape") return <><rect x="2" y="3" width="12" height="12" rx="2" fill={navy} /><circle cx="16" cy="9" r="6" fill={c} /><path d="M12 11l7 11H5z" fill={metal} /></>;
  return <g transform="rotate(45 12 12)">{id === "eraser" ? <><rect x="7" y="0" width="10" height="14" rx="3" fill={c} /><rect x="7" y="11" width="10" height="3" fill={metal} /><rect x="7" y="14" width="10" height="11" rx="2" fill={navy} /></>
    : id === "marker" ? <><rect x="7" y="0" width="10" height="17" rx="2" fill={navy} /><rect x="7" y="5" width="10" height="6" fill={c} /><path d="M9.5 17h5v6l-5 3z" fill={c} /></>
    : <><rect x="8.8" y="-1" width="6.4" height="20" rx="2" fill={id === "pencil" ? "#ffc933" : id === "fountain" ? navy : metal} /><rect x="11" y="1" width="2" height="16" fill={c} /><path d={id === "fountain" ? "M9.5 19h5q1 3-2.5 8q-3.5-5-2.5-8z" : "M8.8 19h6.4L12 26z"} fill={id === "pencil" ? "#e9c08a" : metal} /><circle cx="12" cy="25.5" r={id === "gel" ? 1.4 : .9} fill={c} /></>}</g>;
}

export function InkBar({ tools, active, onPick }: { tools: string[]; active: string; onPick: (id: string, pick: InkPick) => void }) {
  const [saved, setSaved] = useState<Record<string, Cfg>>({});
  const [open, setOpen] = useState(false);
  const [pen, setPen] = useState("ball");
  useEffect(() => { try { setSaved(JSON.parse(localStorage.getItem("inkbar") || "{}")); } catch {} }, []);
  const cfg = (id: string): Cfg => saved[id] ?? { c: TOOLS[id][1], w: 1, a: TOOLS[id][2] };
  const current = PENS.includes(active) ? pen : active;
  const send = (id: string, v: Cfg) => {
    const n = parseInt(v.c.slice(1), 16);
    onPick(id, { rgb: v.c, color: `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${v.a})`, scale: v.w * (FACTOR[id] ?? 1) });
  };
  const change = (patch: Partial<Cfg>) => {
    const next = { ...cfg(current), ...patch };
    const all = { ...saved, [current]: next };
    setSaved(all); try { localStorage.setItem("inkbar", JSON.stringify(all)); } catch {}
    send(current, next);
  };
  const box = { display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", justifyContent: "center", background: "#171a26", color: "#fff", borderRadius: 22, padding: 4 } as const;
  return (
    <div dir="rtl" style={{ display: "grid", gap: 4, justifyItems: "center", maxWidth: "100%" }}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><defs>
        <linearGradient id="ib-m"><stop stopColor="#6b7689" /><stop offset=".4" stopColor="#fff" /><stop offset="1" stopColor="#7d889c" /></linearGradient>
        <linearGradient id="ib-n"><stop stopColor="#0b1440" /><stop offset=".4" stopColor="#5b7cff" /><stop offset="1" stopColor="#101c5c" /></linearGradient>
      </defs></svg>
      <div style={box} role="toolbar" aria-label="أدوات التحرير">
        {tools.map((id) => (
          <button key={id} type="button" title={TOOLS[id][0]} aria-label={TOOLS[id][0]} aria-pressed={current === id}
            style={{ width: 36, height: 40, padding: 6, background: "none", border: 0, borderBottom: current === id ? "2px solid #38e8ff" : "2px solid transparent" }}
            onClick={() => { setOpen(current === id && !open); if (PENS.includes(id)) setPen(id); send(id, cfg(id)); }}>
            <svg width="23" height="23" viewBox="0 0 24 24" style={{ overflow: "visible", fill: "none", stroke: "none" }} aria-hidden="true">{art(id, cfg(id).c)}</svg>
          </button>
        ))}
      </div>
      {open && !["browse", "lasso"].includes(current) && TOOLS[current] && (
        <div style={{ ...box, padding: 8, gap: 8 }}>
          {current !== "eraser" && <input type="color" aria-label="اللون" value={cfg(current).c} onChange={(e) => change({ c: e.target.value })} />}
          <label>الحجم <input type="range" min=".3" max="4" step=".1" value={cfg(current).w} onChange={(e) => change({ w: Number(e.target.value) })} /></label>
          {![ "eraser", "text"].includes(current) && <label>الشفافية <input type="range" min=".1" max="1" step=".05" value={cfg(current).a} onChange={(e) => change({ a: Number(e.target.value) })} /></label>}
        </div>
      )}
    </div>
  );
}
