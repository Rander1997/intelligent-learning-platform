"use client";

import { useState } from "react";
import type { NotebookCurriculumLink } from "../lib/local-learner-store";
import { Icon } from "./icon";

type Props = {
  value?: NotebookCurriculumLink;
  defaultSubject?: string;
  defaultGrade?: string;
  onSave: (value: NotebookCurriculumLink) => void;
  onCancel: () => void;
};

const fields: Array<{ key: keyof NotebookCurriculumLink; label: string; placeholder: string }> = [
  { key: "curriculum", label: "الدولة أو المنهج", placeholder: "مثال: المنهج العراقي" },
  { key: "stage", label: "المرحلة الدراسية", placeholder: "مثال: المرحلة المتوسطة" },
  { key: "grade", label: "الصف", placeholder: "مثال: الثالث المتوسط" },
  { key: "subject", label: "المادة", placeholder: "مثال: اللغة الإنجليزية" },
  { key: "textbook", label: "الكتاب والطبعة", placeholder: "مثال: كتاب الطالب — طبعة 2026" },
  { key: "unit", label: "الوحدة أو الفصل", placeholder: "مثال: الوحدة الأولى" },
  { key: "lesson", label: "الدرس", placeholder: "مثال: الدرس الأول" },
  { key: "sourcePages", label: "صفحات المصدر", placeholder: "مثال: 12–15 أو 12, 14, 18" },
];

export default function CurriculumContextEditor({ value, defaultSubject = "", defaultGrade = "", onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<NotebookCurriculumLink>({
    curriculum: value?.curriculum ?? "",
    stage: value?.stage ?? "",
    grade: value?.grade ?? defaultGrade,
    subject: value?.subject ?? defaultSubject,
    textbook: value?.textbook ?? "",
    unit: value?.unit ?? "",
    lesson: value?.lesson ?? "",
    sourcePages: value?.sourcePages ?? "",
  });

  const update = (key: keyof NotebookCurriculumLink, next: string) => setDraft((current) => ({ ...current, [key]: next }));
  const complete = Object.values(draft).filter((item) => item.trim()).length;

  return (
    <section className="curriculum-context-editor" aria-labelledby="curriculum-context-title">
      <div className="curriculum-context-heading">
        <div><span className="curriculum-context-eyebrow">هوية الدرس ومصدره</span><h2 id="curriculum-context-title">ربط الدفتر بالمنهج</h2><p>أدخل المسار الدراسي ومراجع الكتاب. الحقول اختيارية ويمكن تعديلها لاحقاً.</p></div>
        <span className="curriculum-context-count">{complete} / 8</span>
      </div>
      <div className="curriculum-context-fields">
        {fields.map((field) => (
          <label key={field.key}>
            <span>{field.label}</span>
            <input value={draft[field.key] ?? ""} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} />
          </label>
        ))}
      </div>
      <div className="curriculum-context-actions">
        <button type="button" className="curriculum-context-cancel" onClick={onCancel}>إلغاء</button>
        <button type="button" className="curriculum-context-save" onClick={() => onSave(Object.fromEntries(Object.entries(draft).map(([key, item]) => [key, item.trim()])) as NotebookCurriculumLink)}><Icon name="check" size={15} /> حفظ ارتباط الدرس</button>
      </div>
    </section>
  );
}
