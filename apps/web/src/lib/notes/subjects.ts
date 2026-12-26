import type { NotebookSubject } from "./types";

export const NOTEBOOK_SUBJECTS: readonly NotebookSubject[] = [
  { id: "mathematics", name: "الرياضيات", description: "دفتر القواعد والمعادلات والحلول.", color: "#19C7B5", softColor: "rgba(25,199,181,.16)", icon: "math" },
  { id: "physics", name: "الفيزياء", description: "دفتر القوانين والتجارب والملاحظات.", color: "#FF6B4A", softColor: "rgba(255,107,74,.16)", icon: "physics" },
  { id: "chemistry", name: "الكيمياء", description: "دفتر العناصر والتفاعلات والمركبات.", color: "#C65BFF", softColor: "rgba(198,91,255,.16)", icon: "chemistry" },
  { id: "biology", name: "الأحياء", description: "دفتر الخلايا والأجهزة والكائنات الحية.", color: "#55C94F", softColor: "rgba(85,201,79,.16)", icon: "biology" },
  { id: "english", name: "اللغة الإنكليزية", description: "دفتر المفردات والقواعد واللغة.", color: "#4D7CFF", softColor: "rgba(77,124,255,.16)", icon: "english" },
  { id: "arabic", name: "اللغة العربية", description: "دفتر القواعد والنصوص والتعبير.", color: "#F0B429", softColor: "rgba(240,180,41,.16)", icon: "arabic" },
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
