import type { SubjectIconName } from "@/lib/notes/types";
export function SubjectIcon({name}:{name:SubjectIconName}){
 const p={fill:"none",stroke:"currentColor",strokeWidth:1.7,strokeLinecap:"round" as const,strokeLinejoin:"round" as const};
 switch(name){
 case "math":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><path d="M11 13h26M11 35h26M18 8 30 40M30 8 18 40"/></svg>;
 case "physics":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(32 24 24)"/><ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(-32 24 24)"/><circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/></svg>;
 case "chemistry":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><path d="M18 8h12M21 8v13L11 38a2 2 0 0 0 2 3h22a2 2 0 0 0 2-3L27 21V8M16 32h16"/></svg>;
 case "biology":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><path d="M13 8c23 4 23 28 0 32M35 8C12 12 12 36 35 40M16 14h16M13 23h22M16 33h16M18 9l12 30M30 9 18 39"/></svg>;
 case "arabic":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><path d="M10 12h28M10 20h20M10 28h28M10 36h18M34 17v17M30 34h8"/></svg>;
 case "english":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><path d="M10 39 23 9l13 30M15 28h16M29 31l5 8M33 9h5M36 9v22"/></svg>;
 case "history":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><circle cx="24" cy="24" r="17"/><path d="M24 14v11l8 5M9 9l5 5M39 9l-5 5"/></svg>;
 case "geography":return <svg viewBox="0 0 48 48" aria-hidden="true" {...p}><circle cx="24" cy="24" r="17"/><path d="M7 24h34M24 7c9 9 9 25 0 34M24 7c-9 9-9 25 0 34M10 15h28M10 33h28"/></svg>;
 }
}