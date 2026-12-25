"use client";

import { useMemo, useState } from "react";

const initialNotes = [
  { id: "english", title: "Unit 1 · My day", subject: "اللغة الإنجليزية", meta: "الصف الثالث المتوسط", date: "اليوم" },
  { id: "math", title: "المعادلات الخطية", subject: "الرياضيات", meta: "الصف الثالث المتوسط", date: "أمس" },
  { id: "arabic", title: "المبتدأ والخبر", subject: "اللغة العربية", meta: "الصف الثاني المتوسط", date: "الأحد" },
];

const lessonContent: Record<string, { title: string; subtitle: string; heading: string; body: string; example: string; note: string }> = {
  english: {
    title: "Unit 1 · My day",
    subtitle: "اللغة الإنجليزية  /  الصف الثالث المتوسط  /  الوحدة الأولى",
    heading: "Present Simple",
    body: "نستخدم زمن المضارع البسيط للتحدث عن العادات والأفعال التي تتكرر بانتظام، وكذلك الحقائق العامة.",
    example: "I go to school every day.\nShe reads a book in the evening.",
    note: "مع he / she / it نضيف غالباً s إلى الفعل في الجملة المثبتة.",
  },
  math: {
    title: "المعادلات الخطية",
    subtitle: "الرياضيات  /  الصف الثالث المتوسط  /  الفصل الأول",
    heading: "حل المعادلة",
    body: "هدفنا إيجاد قيمة المجهول التي تجعل طرفي المعادلة متساويين. نحافظ على التوازن بإجراء العملية نفسها على الطرفين.",
    example: "س + ٥ = ١٢\nس = ١٢ − ٥\nس = ٧",
    note: "تحقق من الحل بالتعويض: ٧ + ٥ = ١٢ ✓",
  },
  arabic: {
    title: "المبتدأ والخبر",
    subtitle: "اللغة العربية  /  الصف الثاني المتوسط  /  القواعد",
    heading: "الجملة الاسمية",
    body: "الجملة الاسمية هي الجملة التي تبدأ باسم، وتتكون في صورتها الأساسية من مبتدأ وخبر، وكلاهما مرفوع.",
    example: "العلمُ نورٌ.\nالطالبُ مجتهدٌ.",
    note: "اسأل: عمّن نتحدث؟ هذا هو المبتدأ. ماذا نقول عنه؟ هذا هو الخبر.",
  },
};

export default function HomePage() {
  const [selected, setSelected] = useState("english");
  const [activeTool, setActiveTool] = useState("pen");
  const [query, setQuery] = useState("");
  const [showOutline, setShowOutline] = useState(true);
  const [page, setPage] = useState(1);
  const notes = useMemo(() => initialNotes.filter((note) => (note.title + note.subject + note.meta).toLowerCase().includes(query.toLowerCase())), [query]);
  const lesson = lessonContent[selected];

  return (
    <main className="workspace" dir="rtl">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-symbol">ر</div>
          <div><strong>راندَر</strong><span>مساحة التعلّم</span></div>
        </div>
        <button className="new-note" onClick={() => { setSelected("english"); setPage(1); }}>＋ <span>ملاحظة جديدة</span></button>
        <div className="sidebar-section-title"><span>مكتبتي</span><button aria-label="إظهار أو إخفاء القائمة" onClick={() => setShowOutline(!showOutline)}>{showOutline ? "⌄" : "›"}</button></div>
        {showOutline && <>
          <label className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في ملاحظاتك" /></label>
          <div className="note-list">
            {notes.map((note) => <button key={note.id} className={selected === note.id ? "note-item selected" : "note-item"} onClick={() => { setSelected(note.id); setPage(1); }}>
              <span className="note-file-icon">▤</span><span className="note-item-copy"><strong>{note.title}</strong><small>{note.subject} · {note.meta}</small></span><span className="note-date">{note.date}</span>
            </button>)}
            {notes.length === 0 && <p className="empty-search">لا توجد ملاحظات مطابقة.</p>}
          </div>
        </>}
        <div className="sidebar-bottom"><div className="profile-avatar">ط</div><div><strong>مساحة الطالب</strong><small>حساب تجريبي محلي</small></div><span className="more-dots">•••</span></div>
      </aside>

      <section className="main-area">
        <header className="top-header">
          <div className="breadcrumb"><span>مكتبتي</span><b>/</b><strong>{lesson.title}</strong></div>
          <div className="header-actions"><span className="save-state"><i /> محفوظ محلياً في هذه المعاينة</span><button className="share-button" onClick={() => window.print()}>تصدير / طباعة ↗</button><button className="avatar-small" aria-label="الملف الشخصي">ط</button></div>
        </header>

        <div className="document-header">
          <div><div className="document-kicker">دفتر الدروس <span>•</span> {lesson.subtitle}</div><h1>{lesson.title}</h1></div>
          <button className="more-button" aria-label="المزيد">•••</button>
        </div>

        <nav className="tool-ribbon" aria-label="أدوات تدوين الملاحظات">
          <div className="tool-group">
            {[["cursor", "↖", "تحديد"], ["pen", "✎", "قلم"], ["highlighter", "▰", "تمييز"], ["eraser", "▱", "ممحاة"]].map(([id, icon, label]) =>
              <button key={id} title={label} aria-label={label} className={activeTool === id ? "tool-button active" : "tool-button"} onClick={() => setActiveTool(id)}>{icon}</button>
            )}
          </div>
          <span className="ribbon-divider" />
          <div className="tool-group">
            <button className="tool-button" title="إضافة نص" onClick={() => setActiveTool("text")}>T</button>
            <button className="tool-button" title="أشكال" onClick={() => setActiveTool("shape")}>◇</button>
            <button className="tool-button" title="صورة" onClick={() => setActiveTool("image")}>▧</button>
          </div>
          <span className="ribbon-divider" />
          <div className="tool-group color-tools"><button className="color-dot blue-dot" onClick={() => setActiveTool("blue-ink")} aria-label="حبر أزرق" /><button className="color-dot black-dot" onClick={() => setActiveTool("black-ink")} aria-label="حبر أسود" /><button className="color-dot yellow-dot" onClick={() => setActiveTool("yellow-highlight")} aria-label="تمييز أصفر" /></div>
          <div className="ribbon-spacer" />
          <span className="active-tool-label">الأداة: {({ cursor: "تحديد", pen: "قلم", highlighter: "تمييز", eraser: "ممحاة", text: "نص", shape: "أشكال", image: "صورة", "blue-ink": "حبر أزرق", "black-ink": "حبر أسود", "yellow-highlight": "تمييز أصفر" } as Record<string, string>)[activeTool]}</span>
          <button className="undo-button" onClick={() => setActiveTool("pen")} title="إعادة ضبط الأداة">↶</button>
        </nav>

        <div className="canvas-wrap">
          <div className="page-controls"><button onClick={() => setPage(Math.max(1, page - 1))}>›</button><span>صفحة {page} من 3</span><button onClick={() => setPage(Math.min(3, page + 1))}>‹</button></div>
          <article className="paper-page">
            <div className="paper-topline"><span>راندَر · دفتر المادة</span><span>{String(page).padStart(2, "0")} / 03</span></div>
            <div className="lesson-tag">{lesson.subtitle}</div>
            <h2>{page === 1 ? lesson.heading : page === 2 ? "أمثلة وتطبيق" : "اختبر فهمك"}</h2>
            {page === 1 ? <><p className="lesson-paragraph">{lesson.body}</p><div className="example-panel"><span className="example-label">أمثلة</span><pre>{lesson.example}</pre></div><div className="teacher-tip"><span>✦</span><div><strong>ملاحظة المدرّس</strong><p>{lesson.note}</p></div></div></> :
              page === 2 ? <><p className="lesson-paragraph">لاحظ الأمثلة التالية، ثم حاول تحديد القاعدة التي تنطبق عليها. اكتب خطوات الحل أو سبب اختيارك.</p><div className="example-panel"><span className="example-label">تطبيق موجّه</span><pre>{lesson.example}</pre></div><div className="writing-lines"><i /><i /><i /><i /></div></> :
              <><p className="lesson-paragraph">أجب عن السؤال التالي للتأكد من فهمك للدرس.</p><div className="question-card"><strong>سؤال سريع</strong><p>{selected === "english" ? "اختر الجملة الصحيحة:" : selected === "math" ? "إذا كان س − ٣ = ٤، فما قيمة س؟" : "حدّد المبتدأ في: السماءُ صافيةٌ."}</p><div className="answer-placeholder">مساحة إجابتك</div></div></>}
            <div className="paper-footer"><span>افهم الفكرة، ثم طبّقها بنفسك.</span><span>{page}</span></div>
          </article>
        </div>
        <footer className="statusbar"><span>دفتر دراسي</span><span>100%</span><span>العربية (العراق)</span><span className="status-spacer" /><span className="keyboard-hint">واجهة أولية تفاعلية · أدوات تدوين تجريبية</span></footer>
      </section>
    </main>
  );
}
