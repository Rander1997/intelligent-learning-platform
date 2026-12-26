import type { SubjectIconName } from "@/lib/notes/types";

export function SubjectIcon({ name }: { name: SubjectIconName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "math": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M2 13h3l3 7 4-16h10M14 11l6 8M20 11l-6 8"/></svg>;
    case "physics": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/></svg>;
    case "chemistry": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M9 3h6M10 3v6l-6 10a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10"/></svg>;
    case "biology": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><path d="M7 2c0 7 10 9 10 20M17 2c0 7-10 9-10 20M9 6h6M9 18h6M10 10h4M10 14h4"/></svg>;
    case "english": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><text x="12" y="17" textAnchor="middle" fontSize="14" fill="currentColor" stroke="none">Aa</text></svg>;
    case "arabic": return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}><text x="12" y="17" textAnchor="middle" fontSize="14" fill="currentColor" stroke="none">ض</text></svg>;
    default: return null;
  }
}