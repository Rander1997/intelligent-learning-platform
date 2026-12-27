"use client";

import { useEffect, useState } from "react";
import { loadCurriculumRegistry, type CurriculumRegistry } from "../lib/curriculum-registry";
import type { NotebookCurriculumLink } from "../lib/local-learner-store";
import { Icon } from "./icon";

type TextKey = "curriculum" | "stage" | "grade" | "subject" | "textbook" | "unit" | "lesson" | "sourcePages";
type Props = {
  value?: NotebookCurriculumLink;
  defaultSubject?: string;
  defaultGrade?: string;
  linkedPdf?: { id: string; name: string; pageCount: number };
  onSave: (value: NotebookCurriculumLink) => void;
  onCancel: () => void;
};

const fields: Array<{ key: TextKey; label: string; placeholder: string }> = [
  { key: "curriculum", label: "الدولة أو المنهج", placeholder: "مثال: المنهج العراقي" },
  { key: "stage", label: "المرحلة الدراسية", placeholder: "مثال: المرحلة المتوسطة" },
  { key: "grade", label: "الصف", placeholder: "مثال: الثالث المتوسط" },
  { key: "subject", label: "المادة", placeholder: "مثال: اللغة الإنجليزية" },
  { key: "textbook", label: "الكتاب والطبعة", placeholder: "مثال: كتاب الطالب — طبعة 2026" },
  { key: "unit", label: "الوحدة أو الفصل", placeholder: "مثال: الوحدة الأولى" },
  { key: "lesson", label: "الدرس", placeholder: "مثال: الدرس الأول" },
  { key: "sourcePages", label: "صفحات المصدر المطبوعة", placeholder: "مثال: 12–15 أو 12, 14, 18" },
];

export default function CurriculumContextEditor({ value, defaultSubject = "", defaultGrade = "", linkedPdf, onSave, onCancel }: Props) {
  const [registry, setRegistry] = useState<CurriculumRegistry | null>(null);
  const [systemId, setSystemId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [bookId, setBookId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [draft, setDraft] = useState<NotebookCurriculumLink>({
    curriculum: value?.curriculum ?? "",
    stage: value?.stage ?? "",
    grade: value?.grade ?? defaultGrade,
    subject: value?.subject ?? defaultSubject,
    textbook: value?.textbook ?? "",
    unit: value?.unit ?? "",
    lesson: value?.lesson ?? "",
    sourcePages: value?.sourcePages ?? "",
    pdfDocumentId: value?.pdfDocumentId ?? linkedPdf?.id,
    pdfPageStart: value?.pdfPageStart,
    pdfPageEnd: value?.pdfPageEnd,
  });

  useEffect(() => {
    const loaded = loadCurriculumRegistry();
    setRegistry(loaded);
  }, []);

  const selectedSystem = registry?.systems.find((item) => item.id === systemId);
  const selectedGrade = selectedSystem?.grades.find((item) => item.id === gradeId);
  const selectedSubject = selectedGrade?.subjects.find((item) => item.id === subjectId);
  const selectedBook = selectedSubject?.books.find((item) => item.id === bookId);
  const selectedUnit = selectedBook?.units.find((item) => item.id === unitId);

  const applyLessonFromRegistry = (lessonId: string) => {
    const lesson = selectedUnit?.lessons.find((item) => item.id === lessonId);
    if (!selectedSystem || !selectedGrade || !selectedSubject || !selectedBook || !selectedUnit || !lesson) return;
    setDraft((current) => ({
      ...current,
      curriculum: selectedSystem.title,
      stage: "",
      grade: selectedGrade.title,
      subject: selectedSubject.title,
      textbook: selectedBook.title,
      unit: selectedUnit.title,
      lesson: lesson.title,
      sourcePages: "",
      pdfDocumentId: selectedBook.sourceDocumentId,
      pdfPageStart: lesson.sourceStartPage,
      pdfPageEnd: lesson.sourceEndPage,
    }));
  };

  const update = (key: TextKey, next: string) => setDraft((current) => ({ ...current, [key]: next }));
  const complete = fields.filter((field) => draft[field.key].trim()).length;
  const updatePdfPage = (key: "pdfPageStart" | "pdfPageEnd", raw: string) => {
    const parsed = raw.trim() ? Number(raw) : undefined;
    setDraft((current) => ({ ...current, [key]: parsed === undefined || (Number.isInteger(parsed) && parsed >= 1 && parsed <= (linkedPdf?.pageCount || 100000)) ? parsed : current[key] }));
  };

  return (
    <section className="curriculum-context-editor" aria-labelledby="curriculum-context-title">
      <div className="curriculum-context-heading">
        <div><span className="curriculum-context-eyebrow">هوية الدرس ومصدره</span><h2 id="curriculum-context-title">ربط الدفتر بالمنهج</h2><p>أدخل المسار الدراسي وحدد موضع الدرس داخل ملف الكتاب المرتبط، إن توفر.</p></div>
        <span className="curriculum-context-count">{complete} / 8</span>
      </div>
      {registry && registry.systems.length > 0 && <div className="curriculum-registry-picker">
        <div className="curriculum-pdf-source-heading"><Icon name="library" size={16}/><strong>اختيار درس من فهرس المناهج</strong></div>
        <p>اختر مساراً سبق إدخاله في مدير مكتبة المناهج؛ ستُملأ بيانات الدفتر ومراجع PDF المسجلة تلقائياً.</p>
        <div className="curriculum-registry-selects">
          <label><span>المنهج</span><select value={systemId} onChange={event=>{setSystemId(event.target.value);setGradeId("");setSubjectId("");setBookId("");setUnitId("");}}><option value="">اختر المنهج</option>{registry.systems.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label><span>الصف</span><select value={gradeId} disabled={!selectedSystem} onChange={event=>{setGradeId(event.target.value);setSubjectId("");setBookId("");setUnitId("");}}><option value="">اختر الصف</option>{selectedSystem?.grades.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label><span>المادة</span><select value={subjectId} disabled={!selectedGrade} onChange={event=>{setSubjectId(event.target.value);setBookId("");setUnitId("");}}><option value="">اختر المادة</option>{selectedGrade?.subjects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label><span>الكتاب</span><select value={bookId} disabled={!selectedSubject} onChange={event=>{setBookId(event.target.value);setUnitId("");}}><option value="">اختر الكتاب</option>{selectedSubject?.books.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label><span>الوحدة</span><select value={unitId} disabled={!selectedBook} onChange={event=>setUnitId(event.target.value)}><option value="">اختر الوحدة</option>{selectedBook?.units.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label><span>الدرس وتطبيقه</span><select value="" disabled={!selectedUnit || !selectedUnit.lessons.length} onChange={event=>applyLessonFromRegistry(event.target.value)}><option value="">اختر درساً لملء البيانات</option>{selectedUnit?.lessons.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        </div>
      </div>}
      <div className="curriculum-context-fields">
        {fields.map((field) => (
          <label key={field.key}>
            <span>{field.label}</span>
            <input value={draft[field.key]} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder} />
          </label>
        ))}
      </div>
      <div className="curriculum-pdf-source-fields">
        <div className="curriculum-pdf-source-heading"><Icon name="file-text" size={16} /><strong>موضع الدرس داخل ملف PDF</strong></div>
        {linkedPdf ? <>
          <p className="curriculum-pdf-name">{linkedPdf.name} · {linkedPdf.pageCount} صفحة</p>{draft.pdfDocumentId && draft.pdfDocumentId !== linkedPdf.id && <small className="curriculum-pdf-mismatch">ملف الدرس المختار في فهرس المناهج ليس هو الملف المرتبط بهذا الدفتر. اربط الملف الصحيح قبل فتح المرجع.</small>}
          <div className="curriculum-pdf-page-inputs">
            <label><span>من صفحة PDF</span><input type="number" min="1" max={linkedPdf.pageCount} value={draft.pdfPageStart ?? ""} onChange={(event) => updatePdfPage("pdfPageStart", event.target.value)} placeholder="رقم الصفحة" /></label>
            <label><span>إلى صفحة PDF</span><input type="number" min="1" max={linkedPdf.pageCount} value={draft.pdfPageEnd ?? ""} onChange={(event) => updatePdfPage("pdfPageEnd", event.target.value)} placeholder="اختياري" /></label>
          </div>
          <small>هذه أرقام صفحات الملف الفعلية، وليست أرقام الصفحات المطبوعة داخل الكتاب.</small>
        </> : <p className="curriculum-pdf-unavailable">اربط ملف PDF بهذا الدفتر من مكتبة الكتب أولاً حتى تتمكن من تحديد صفحة المصدر المباشرة.</p>}
      </div>
      <div className="curriculum-context-actions">
        <button type="button" className="curriculum-context-cancel" onClick={onCancel}>إلغاء</button>
        <button type="button" className="curriculum-context-save" onClick={() => onSave({ ...draft, pdfDocumentId: draft.pdfDocumentId ?? linkedPdf?.id, pdfPageEnd: draft.pdfPageEnd && draft.pdfPageStart && draft.pdfPageEnd < draft.pdfPageStart ? draft.pdfPageStart : draft.pdfPageEnd })}><Icon name="check" size={15} /> حفظ ارتباط الدرس</button>
      </div>
    </section>
  );
}
