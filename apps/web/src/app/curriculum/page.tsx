"use client";

import Link from "next/link";
import { Icon } from "../../components/icon";
import { useMemo, useState } from "react";
import { curriculumCatalog, getLinkedBook } from "@/lib/curriculum";
import "./catalog.css";

export default function CurriculumPage() {
  const system = curriculumCatalog[0];
  const [gradeId, setGradeId] = useState(system.grades[0]?.id ?? "");
  const grade = system.grades.find((item) => item.id === gradeId) ?? system.grades[0];
  const [subjectId, setSubjectId] = useState(grade?.subjects[0]?.id ?? "");
  const subject = grade?.subjects.find((item) => item.id === subjectId) ?? grade?.subjects[0];
  const [bookId, setBookId] = useState(subject?.books[0]?.id ?? "");
  const book = subject?.books.find((item) => item.id === bookId) ?? subject?.books[0];
  const [unitId, setUnitId] = useState(book?.units[0]?.id ?? "");
  const unit = book?.units.find((item) => item.id === unitId) ?? book?.units[0];
  const [lessonId, setLessonId] = useState(unit?.lessons[0]?.id ?? "");
  const lesson = unit?.lessons.find((item) => item.id === lessonId) ?? unit?.lessons[0];
  const linkedBook = useMemo(() => book ? getLinkedBook(book, grade?.subjects ?? []) : undefined, [book, grade]);

  const chooseSubject = (id: string) => {
    setSubjectId(id);
    const next = grade?.subjects.find((item) => item.id === id);
    setBookId(next?.books[0]?.id ?? "");
    setUnitId(next?.books[0]?.units[0]?.id ?? "");
    setLessonId(next?.books[0]?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseBook = (id: string) => {
    setBookId(id);
    const next = subject?.books.find((item) => item.id === id);
    setUnitId(next?.units[0]?.id ?? "");
    setLessonId(next?.units[0]?.lessons[0]?.id ?? "");
  };
  const chooseUnit = (id: string) => {
    setUnitId(id);
    setLessonId(book?.units.find((item) => item.id === id)?.lessons[0]?.id ?? "");
  };

  return (
    <main className="catalog-page" dir="rtl">
      <header className="catalog-header">
        <Link className="catalog-brand" href="/">راندَر <span>منصة التعلّم الذكي</span></Link>
        <div className="catalog-header-links"><Link className="catalog-back" href="/admin/ingest">إدخال كتاب وتحليل محتواه</Link><Link className="catalog-back" href="/"><Icon name="arrow-left" size={14} /> العودة إلى مساحة الدراسة</Link></div>
      </header>
      <section className="catalog-intro">
        <span className="catalog-eyebrow">مكتبة المناهج والكتب</span>
        <h1>ابدأ من منهجك، واختر درسك</h1>
        <p>حدد المرحلة والمادة والكتاب والوحدة والدرس. سيُستخدم هذا الترتيب لاحقاً لربط شرح الدرس بمصدره وتمارينه في كتاب النشاط.</p>
      </section>

      <section className="catalog-panel">
        <div className="catalog-panel-heading"><div><strong>تحديد المحتوى الدراسي</strong><small>تسلسل الاختيار من المنهج إلى الدرس</small></div><span className="catalog-step">01 — 05</span></div>
        <div className="catalog-fields">
          <label>الدولة والمنهج<input value={system.title} readOnly /></label>
          <label>الصف<select value={gradeId} onChange={(event) => { setGradeId(event.target.value); const next = system.grades.find((item) => item.id === event.target.value); setSubjectId(next?.subjects[0]?.id ?? ""); setBookId(next?.subjects[0]?.books[0]?.id ?? ""); setUnitId(next?.subjects[0]?.books[0]?.units[0]?.id ?? ""); setLessonId(next?.subjects[0]?.books[0]?.units[0]?.lessons[0]?.id ?? ""); }}>{system.grades.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>المادة<select value={subjectId} onChange={(event) => chooseSubject(event.target.value)}>{grade?.subjects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>الكتاب<select value={bookId} onChange={(event) => chooseBook(event.target.value)}>{subject?.books.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>الوحدة / الفصل<select value={unitId} onChange={(event) => chooseUnit(event.target.value)}>{book?.units.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
          <label>الدرس<select value={lessonId} onChange={(event) => setLessonId(event.target.value)}>{unit?.lessons.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        </div>
        <div className="catalog-selection">
          <div><span>اختيارك الحالي</span><strong>{subject?.title} / {book?.title}</strong><small>{unit?.title} · {lesson?.title}</small></div>
          <span className="catalog-pill">بيانات تجريبية</span>
        </div>
      </section>

      <section className="book-link-panel">
        <div className="book-link-icon"><Icon name="book" size={21} /></div>
        <div className="book-link-copy"><span>الكتاب المرتبط</span><strong>{linkedBook?.title ?? "لا يوجد كتاب مرتبط بعد"}</strong><small>{linkedBook ? "يُستخدم كمصدر تمارين وتطبيقات عند اعتماد محتواه وربطه بالدرس." : "يمكن ربط كتاب نشاط أو كتاب عمل من لوحة إدارة المناهج."}</small></div>
        <span className="link-state">{linkedBook ? "مرتبط تجريبياً" : "غير مرتبط"}</span>
      </section>

      <section className="catalog-next-grid">
        <article><span className="next-number">02</span><h2>مصدر الدرس</h2><p>سيحتفظ النظام بمرجع الكتاب والطبعة ورقم الصفحة لكل فكرة أو قاعدة مستخرجة.</p></article>
        <article><span className="next-number">03</span><h2>مصنع الدروس الذكي</h2><p>شرح منظم، أمثلة، ملخص وأسئلة، مع فصل محتوى كتاب الطالب عن تمارين كتاب النشاط.</p></article>
        <article><span className="next-number">04</span><h2>مراجعة واعتماد</h2><p>لا يظهر المحتوى للطلاب كدرس رسمي قبل التحقق من مطابقته للمصدر ومراجعته.</p></article>
      </section>
      <footer className="catalog-disclaimer">تنبيه: هذه شاشة نموذجية لاختيار الهيكل فقط. أسماء الوحدات والدروس الظاهرة عناصر تجريبية وليست نقلاً عن كتاب عراقي معتمد. لن يُنشأ محتوى منهجي فعلي قبل إدخال نسخة الكتاب والتحقق من طبعتها وحقوق استخدامها.</footer>
    </main>
  );
}
