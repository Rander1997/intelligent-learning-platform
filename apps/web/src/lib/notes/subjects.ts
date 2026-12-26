import type { NotebookSubject } from "./types";
export const NOTEBOOK_SUBJECTS: readonly NotebookSubject[] = [
{ id:"mathematics",name:"الرياضيات",description:"الأرقام، المعادلات، والأفكار المنطقية.",color:"#6E8BFF",softColor:"rgba(110,139,255,.15)",icon:"math" },
{ id:"physics",name:"الفيزياء",description:"اكتشف قوانين الطبيعة والحركة والطاقة.",color:"#42D6D0",softColor:"rgba(66,214,208,.14)",icon:"physics" },
{ id:"chemistry",name:"الكيمياء",description:"العناصر والتفاعلات وعالم الجزيئات.",color:"#B58AFF",softColor:"rgba(181,138,255,.15)",icon:"chemistry" },
{ id:"biology",name:"الأحياء",description:"الحياة والكائنات والأنظمة الحيوية.",color:"#76D69A",softColor:"rgba(118,214,154,.14)",icon:"biology" },
{ id:"arabic",name:"اللغة العربية",description:"اللغة والقواعد والأدب والتعبير.",color:"#F0B86B",softColor:"rgba(240,184,107,.14)",icon:"arabic" },
{ id:"english",name:"اللغة الإنكليزية",description:"المفردات والقواعد ومهارات اللغة.",color:"#69AFFF",softColor:"rgba(105,175,255,.15)",icon:"english" },
{ id:"history",name:"التاريخ",description:"الأحداث والحضارات والخط الزمني.",color:"#F18EAD",softColor:"rgba(241,142,173,.14)",icon:"history" },
{ id:"geography",name:"الجغرافيا",description:"الأماكن والخرائط والظواهر الطبيعية.",color:"#69C6B4",softColor:"rgba(105,198,180,.14)",icon:"geography" }
] as const;

export const NOTEBOOKS_STORAGE_KEY = "rander.notes.notebooks.v1";

export function normalizeNotebookSubjects(value: unknown): NotebookSubject[] {
  if (!Array.isArray(value)) return NOTEBOOK_SUBJECTS.map((item) => ({ ...item }));
  const stored = new Map<string, Record<string, unknown>>();
  for (const entry of value) {
    if (entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).id === "string") {
      stored.set((entry as Record<string, unknown>).id as string, entry as Record<string, unknown>);
    }
  }
  return NOTEBOOK_SUBJECTS.map((base) => {
    const item = stored.get(base.id);
    if (!item) return { ...base };
    const color = typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : base.color;
    const description = typeof item.description === "string" ? item.description.slice(0, 120) : base.description;
    const name = typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 60) : base.name;
    return { ...base, name, description, color };
  });
}
