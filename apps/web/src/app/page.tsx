const subjects = [
  { name: "اللغة الإنجليزية", detail: "المفردات والقواعد والقراءة", icon: "A", tone: "blue" },
  { name: "الرياضيات", detail: "الفهم والحلول خطوة بخطوة", icon: "∑", tone: "violet" },
  { name: "اللغة العربية", detail: "القواعد والنصوص والتطبيق", icon: "ض", tone: "amber" },
];

const steps = [
  { number: "01", title: "اختر منهجك", detail: "حدد الدولة والصف والمادة." },
  { number: "02", title: "تعلّم مع المدرّس", detail: "شرح واضح وأمثلة تفاعلية." },
  { number: "03", title: "اختبر فهمك", detail: "أسئلة وتغذية راجعة بعد كل درس." },
];

export default function HomePage() {
  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="منصة التعلّم الذكية">
          <span className="brand-mark">ع</span>
          <span>منصة التعلّم <b>الذكية</b></span>
        </a>
        <nav className="top-nav" aria-label="التنقل الرئيسي">
          <a href="#how-it-works">كيف تعمل المنصة؟</a>
          <a href="#subjects">المواد</a>
        </nav>
        <a className="header-action" href="#start">ابدأ التعلّم <span aria-hidden="true">←</span></a>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="status-dot" /> جيل جديد من التعلّم</div>
          <h1>افهم الدرس.<br /><span>لا تحفظه فقط.</span></h1>
          <p className="hero-description">
            تجربة تعليمية ذكية تحوّل المنهج إلى شرح مبسّط، وأمثلة واضحة،
            وتدريبات تساعدك على بناء فهم حقيقي خطوة بخطوة.
          </p>
          <div className="hero-actions" id="start">
            <a className="primary-button" href="#subjects">استكشف المواد <span aria-hidden="true">←</span></a>
            <a className="quiet-link" href="#how-it-works">اكتشف كيف تعمل</a>
          </div>
          <div className="hero-note"><span className="note-icon">✓</span> نبدأ بالمناهج العراقية، ونبني لمنظومة تعليم عالمية.</div>
        </div>

        <div className="teacher-stage" aria-label="مساحة عرض المدرّس الافتراضي">
          <div className="stage-glow" />
          <div className="stage-label"><span className="live-dot" /> مساحة المدرّس الافتراضي</div>
          <div className="teacher-placeholder">
            <div className="teacher-orbit orbit-one" />
            <div className="teacher-orbit orbit-two" />
            <div className="teacher-symbol">م</div>
            <div className="teacher-caption">
              <strong>مدرّسك الذكي</strong>
              <span>شخصية تعليمية تشرح وتتفاعل معك</span>
            </div>
          </div>
          <div className="floating-card card-top"><span className="mini-check">✓</span><span>شرح منظّم وواضح</span></div>
          <div className="floating-card card-bottom"><span className="mini-spark">✳</span><span>تعلّم حسب مستواك</span></div>
          <div className="stage-footnote">تصميم أولي لمساحة الشخصية — الحركة والصوت التفاعلي قيد التطوير.</div>
        </div>
      </section>

      <section className="trust-strip" aria-label="مبادئ المنصة">
        <div><b>01</b><span>مرتبط بالمنهج</span></div>
        <div><b>02</b><span>شرح تفاعلي</span></div>
        <div><b>03</b><span>تقييم للفهم</span></div>
        <div><b>04</b><span>تقدّم قابل للقياس</span></div>
      </section>

      <section className="subjects-section" id="subjects">
        <div className="section-heading">
          <div><span className="eyebrow">مساحة التعلّم</span><h2>كل مادة، بطريقة شرحها</h2></div>
          <p>تختلف طريقة فهم الرياضيات عن اللغات والعلوم؛ لذلك نختار أسلوب الشرح وفق طبيعة كل مادة.</p>
        </div>
        <div className="subject-grid">
          {subjects.map((subject) => (
            <article className="subject-card" key={subject.name}>
              <div className={`subject-icon ${subject.tone}`}>{subject.icon}</div>
              <div><h3>{subject.name}</h3><p>{subject.detail}</p></div>
              <span className="subject-arrow" aria-hidden="true">↙</span>
            </article>
          ))}
        </div>
      </section>

      <section className="workflow-section" id="how-it-works">
        <div className="section-heading">
          <div><span className="eyebrow">رحلتك التعليمية</span><h2>من أول صفحة إلى إتقان الدرس</h2></div>
        </div>
        <div className="workflow-grid">
          {steps.map((step) => (
            <article className="workflow-card" key={step.number}>
              <span>{step.number}</span><h3>{step.title}</h3><p>{step.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="footer">
        <a className="brand" href="/"><span className="brand-mark">ع</span><span>منصة التعلّم <b>الذكية</b></span></a>
        <span>نبني تجربة تعليمية يكون الفهم فيها هو الأساس.</span>
        <span className="footer-status"><i /> نسخة تأسيسية قيد البناء</span>
      </footer>
    </main>
  );
}
