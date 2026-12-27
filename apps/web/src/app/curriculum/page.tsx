"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/icon";
import { curriculumCatalog, getLinkedBook, toPublishedCurriculumCatalog } from "@/lib/curriculum";
import { loadCurriculumRegistry } from "@/lib/curriculum-registry";
import "./catalog.css";

const steps = [
  ["01", "المنهج", "الدولة والنظام الدراسي"],
  ["02", "الصف", "المرحلة والصف"],
  ["03", "المادة", "المادة التي تدرسها"],
  ["04", "الكتاب", "كتاب الطالب أو النشاط"],
  ["05", "بنية الكتاب", "الفصل أو الوحدة أو الموضوع"],
  ["06", "الدرس", "موضوع التعلّم"],
];

export default function CurriculumPage() {
  const [catalog, setCatalog] = useState(curriculumCatalog);
  const [managedRegistryLoaded, setManagedRegistryLoaded] = useState(false);
  const [systemId, setSystemId] = useState(curriculumCatalog[0]?.id ?? "");
  const system = catalog.find((item) => item.id === systemId) ?? catalog[0];
  const [gradeId, setGradeId] = useState(system?.grades[0]?.id ?? "");
  const grade = system?.grades.find((item) => item.id === gradeId) ?? system?.grades[0];
  const [subjectId, setSubjectId] = useState(grade?.subjects[0]?.id ?? "");
  const subject = grade?.subjects.find((item) => item.id === subjectId) ?? grade?.subjects[0];
  const [bookId, setBookId] = useState(subject?.books[0]?.id ?? "");
  const book = subject?.books.find((item) => item.id === bookId) ?? subject?.books[0];
  const [unitId, setUnitId] = useState(book?.units[0]?.id ?? "");
  const unit = book?.units.find((item) => item.id === unitId) ?? book?.units[0];
  const [lessonId, setLessonId] = useState(unit?.lessons[0]?.id ?? "");
  useEffect(() => {
    const registry = loadCurriculumRegistry();
    if (registry.systems.length) {
      const publishedCatalog = toPublishedCurriculumCatalog(registry);
      setCatalog(publishedCatalog);
      setManagedRegistryLoaded(true);
      setSystemId(publishedCatalog[0]?.id ?? "");
      setGradeId(publishedCatalog[0]?.grades[0]?.id ?? "");
      setSubjectId(publishedCatalog[0]?.grades[0]?.subjects[0]?.id ?? "");
      setBookId(publishedCatalog[0]?.grades[0]?.subjects[0]?.books[0]?.id ?? "");
      setUnitId(publishedCatalog[0]?.grades[0]?.subjects[0]?.books[0]?.units[0]?.id ?? "");
      setLessonId(publishedCatalog[0]?.grades[0]?.subjects[0]?.books[0]?.units[0]?.lessons[0]?.id ?? "");
    }
  }, []);
  const lesson = unit?.lessons.find((item) => item.id === lessonId) ?? unit?.lessons[0];
  const linkedBook = useMemo(() => book ? getLinkedBook(book, grade?.subjects ?? []) : undefined, [book, grade]);

  const chooseSystem = (id: string) => {
    const next = catalog.find((item) => item.id === id);
    setSystemId(id);
    setGradeId(next?.grades[0]?.id ?? "");
    setSubjectId(next?.grades[0]?.subjects[0]?.id ?? "");
    setBookId(next?.grades[0]?.subjects[0]?.books[0]?.id ?? "");
    setUnitId(next?.grades[0]?.subjects[0]?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.grades[0]?.subjects[0]?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseGrade = (id: string) => {
    const next = system?.grades.find((item) => item.id === id);
    setGradeId(id);
    setSubjectId(next?.subjects[0]?.id ?? "");
    setBookId(next?.subjects[0]?.books[0]?.id ?? "");
    setUnitId(next?.subjects[0]?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.subjects[0]?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseSubject = (id: string) => {
    const next = grade?.subjects.find((item) => item.id === id);
    setSubjectId(id);
    setBookId(next?.books[0]?.id ?? "");
    setUnitId(next?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseBook = (id: string) => {
    const next = subject?.books.find((item) => item.id === id);
    setBookId(id);
    setUnitId(next?.units[0]?.id ?? "");
    setLessonId(next?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseUnit = (id: string) => {
    const next = book?.units.find((item) => item.id === id);
    setUnitId(id);
    setLessonId(next?.lessons[0]?.id ?? "");
  };
  const structureLabels: Record<string, string> = { part: "الجزء", unit: "الوحدة", chapter: "الفصل", topic: "الموضوع", section: "القسم" };
  const structureLabel = unit?.kind ? structureLabels[unit.kind] ?? "القسم" : "الوحدة أو الفصل";
  const structurePath = unit?.path?.length ? unit.path : unit?.title ? [unit.title] : [];
  const path = [system?.title, grade?.title, subject?.title, book?.title, ...structurePath, lesson?.title].filter(Boolean);
  const selectedCount = [system, grade, subject, book, unit, lesson].filter(Boolean).length;

  return (
    <main className="catalog-page" dir="rtl">
      <header className="catalog-header">
        <Link className="catalog-brand" href="/dashboard"><span className="catalog-brand-mark"><Icon name="brand" size={23} /></span><span>راندَر<small>منصة التعلّم الذكي</small></span></Link>
        <nav className="catalog-header-links" aria-label="التنقل">
           
          <Link className="catalog-header-link" href="/reader"><Icon name="book" size={15} /> الكتب</Link>
          <Link className="catalog-header-link" href="/"><Icon name="pen" size={15} /> مساحة الدراسة</Link>
          <Link className="catalog-back" href="/dashboard"><Icon name="arrow-left" size={14} /> الرئيسية</Link>
        </nav>
      </header>
      <div className="catalog-content">
        <section className="catalog-intro">
          <span className="catalog-eyebrow"><Icon name="library" size={14} /> مكتبة التعلّم</span>
          <h1>أين تريد أن تبدأ؟</h1>
          <p>اختر منهجك خطوة بخطوة. سنرتّب الكتب والوحدات والدروس بحسب المادة التي تريد دراستها.</p>
        </section>
        {system ? <div className="catalog-layout">
          <section className="catalog-picker" aria-labelledby="picker-title">
            <div className="catalog-picker-heading">
              <div><span className="catalog-overline">اختيار المحتوى</span><h2 id="picker-title">حدّد درسك</h2><p>يمكنك تغيير أي اختيار، وستتحدّث الخيارات التالية تلقائياً.</p></div>
              <span className="catalog-progress-count">{selectedCount} <small>/ 6</small></span>
            </div>
            <div className="catalog-progress-track" aria-hidden="true"><span style={{ width: String((selectedCount / 6) * 100) + "%" }} /></div>
            <div className="catalog-step-list" aria-label="مراحل اختيار الدرس">
              {steps.map((step, index) => <div className="catalog-step-item" key={step[0]}><span className={index < selectedCount ? "catalog-step-number complete" : "catalog-step-number"}>{index < selectedCount ? <Icon name="check" size={13} /> : step[0]}</span><span><strong>{step[1]}</strong><small>{step[2]}</small></span></div>)}
            </div>
            <div className="catalog-fields">
              <label><span><b>1</b> الدولة والمنهج</span><div className="catalog-input-wrap"><Icon name="globe" size={16} /><select value={system?.id ?? ""} onChange={(event) => chooseSystem(event.target.value)} disabled={!catalog.length} aria-label="الدولة والمنهج">{catalog.map((item) => <option key={item.id} value={item.id}>{item.countryName} — {item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>2</b> الصف الدراسي</span><div className="catalog-input-wrap"><Icon name="graduation-cap" size={16} /><select value={gradeId} onChange={(event) => chooseGrade(event.target.value)}>{system?.grades.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>3</b> المادة</span><div className="catalog-input-wrap"><Icon name="book-open" size={16} /><select value={subjectId} onChange={(event) => chooseSubject(event.target.value)}>{grade?.subjects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>4</b> الكتاب</span><div className="catalog-input-wrap"><Icon name="book" size={16} /><select value={bookId} onChange={(event) => chooseBook(event.target.value)}>{subject?.books.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>5</b> {structureLabel}</span><div className="catalog-input-wrap"><Icon name="layers" size={16} /><select value={unitId} onChange={(event) => chooseUnit(event.target.value)}>{book?.units.map((item) => <option key={item.id} value={item.id}>{item.path?.join(" › ") ?? item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
              <label><span><b>6</b> الدرس</span><div className="catalog-input-wrap"><Icon name="file-text" size={16} /><select value={lessonId} onChange={(event) => setLessonId(event.target.value)}>{unit?.lessons.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><Icon name="chevron-down" size={15} /></div></label>
            </div>
            {!managedRegistryLoaded && <div className="catalog-demo-note"><Icon name="info" size={15} /><span>المحتوى المعروض حالياً تجريبي، وليس قائمة رسمية مكتملة للمناهج.</span></div>}
          </section>
          <aside className="catalog-summary">
            <div className="catalog-summary-top"><span className="catalog-summary-icon"><Icon name="bookmark" size={20} /></span><span className="catalog-summary-label">ملخص اختيارك</span></div>
            <h2>{lesson?.title ?? "لم تختر درساً بعد"}</h2>
            <p className="catalog-summary-subject">{subject?.title ?? "المادة"} · {grade?.title ?? "الصف"}</p>
            <div className="catalog-breadcrumb">{path.map((part, index) => <span key={part + index}>{index > 0 && <Icon name="chevron-left" size={12} />}{part}</span>)}</div>
            <div className="catalog-summary-divider" />
            <div className="catalog-related-book"><span className="catalog-related-icon"><Icon name="book-open" size={17} /></span><div><small>الكتاب المرافق</small><strong>{linkedBook?.title ?? "لا يوجد كتاب مرتبط"}</strong><p>{linkedBook ? "تُعرض تمارينه للدرس بعد ربطها واعتمادها تحريرياً." : "لا يوجد كتاب مرافق معتمد لهذا الكتاب."}</p></div></div>
            <div className="catalog-summary-foot"><Icon name="shield-check" size={15} /><span>لن يُعتمد أي شرح قبل مراجعته وربطه بمصدره.</span></div>
          </aside>
        </div> : <section className="catalog-picker"><h2>لا توجد دروس منشورة بعد</h2><p>توجد بيانات في إدارة المناهج، لكنها لم تجتز بعد مراجعة المحتوى واعتماد حقوق المصادر وتوثيق صفحات الدروس.</p></section>}
        <footer className="catalog-footer"><span>راندَر — تعلّم منظّم لكل مادة ومنهج.</span><span>البيانات التجريبية لا تمثل إصداراً رسمياً للكتاب.</span></footer>
      </div>
    </main>
  );
}
