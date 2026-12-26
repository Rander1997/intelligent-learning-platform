import Link from "next/link";
import { Icon } from "../../components/icon";
import LearningProgressPanel from "../../components/LearningProgressPanel";
import "./dashboard.css";

const subjectGroups = [
  { title: "اللغات", description: "العربية والإنجليزية وسائر اللغات", detail: "قراءة · قواعد · مفردات · كتابة", icon: "book" as const },
  { title: "الرياضيات", description: "من المفاهيم الأساسية إلى المسائل المتقدمة", detail: "فهم · تدريب · حلول متدرجة", icon: "shapes" as const },
  { title: "العلوم الطبيعية", description: "الفيزياء والكيمياء والأحياء والعلوم", detail: "تجارب · نماذج · تفسيرات", icon: "sparkles" as const },
  { title: "العلوم الإنسانية", description: "التاريخ والجغرافيا والاجتماعيات", detail: "خرائط · أحداث · مصادر", icon: "library" as const },
  { title: "التقنية والحاسوب", description: "الحاسوب والبرمجة والتقنيات", detail: "مفاهيم · تطبيقات · مهارات", icon: "file" as const },
  { title: "الفنون والمهارات", description: "الفنون والاقتصاد والمهارات الأخرى", detail: "استكشاف · ممارسة · إنتاج", icon: "image" as const },
];

export default function DashboardPage() {
  return (
    <main className="dashboard-page" dir="rtl">
      <header className="dashboard-header">
        <Link href="/dashboard" className="dashboard-brand" aria-label="راندَر، الرئيسية">
          <span className="dashboard-brand-mark"><Icon name="brand" size={25} strokeWidth={2.4} /></span>
          <span><strong>راندَر</strong><small>منصة التعلّم الذكي</small></span>
        </Link>
        <nav className="dashboard-nav" aria-label="التنقل الرئيسي">
          <Link className="current" href="/dashboard"><Icon name="home" size={16} /> الرئيسية</Link>
          <Link href="/curriculum"><Icon name="library" size={16} /> المناهج</Link>
          <Link href="/reader"><Icon name="book" size={16} /> الكتب</Link>
          <Link href="/"><Icon name="pen" size={16} /> مساحة الدراسة</Link>
        </nav>
        <span className="dashboard-local-state"><span /> يعمل على هذا الجهاز</span>
      </header>
      <div className="dashboard-content">
        <section className="dashboard-welcome">
          <div><span className="dashboard-eyebrow">مساحتك التعليمية</span><h1>تعلّم بوضوح. تقدّم بثقة.</h1><p>مكان واحد لمناهجك، وكتبك، ودروسك، وملاحظاتك — مهما كانت المادة التي تدرسها.</p></div>
          <div className="dashboard-welcome-mark" aria-hidden="true"><span className="welcome-orbit orbit-one" /><span className="welcome-orbit orbit-two" /><span className="welcome-core"><Icon name="brand" size={48} strokeWidth={1.8} /></span></div>
        </section>
        <section className="dashboard-continue" aria-labelledby="continue-title">
          <div className="continue-copy"><span className="dashboard-section-kicker">ابدأ من هنا</span><h2 id="continue-title">مساحة الدراسة</h2><p>افتح دفترك، اكتب ملاحظاتك، ارسم أفكارك، واربط عملك بالكتاب الذي تدرسه.</p><div className="continue-actions"><Link className="dashboard-primary-action" href="/">افتح مساحة الدراسة <Icon name="arrow-left" size={16} /></Link><Link className="dashboard-secondary-action" href="/curriculum">استكشف المناهج</Link></div></div>
          <div className="continue-preview" aria-hidden="true"><div className="preview-sheet"><div className="preview-sheet-top"><span /><span /><span /></div><div className="preview-title-line" /><div className="preview-line wide" /><div className="preview-line medium" /><div className="preview-equation"><span /><b /><span /></div><div className="preview-line short" /></div><div className="preview-note"><Icon name="pen" size={17} /><span>دفترك، بطريقتك</span></div></div>
        </section>
        <section className="dashboard-quick" aria-label="الوصول السريع">
          <Link href="/curriculum" className="quick-link"><span className="quick-icon"><Icon name="library" size={21} /></span><span><strong>مكتبة المناهج</strong><small>اختر الدولة والصف والمادة والدرس</small></span><Icon name="chevron-left" size={17} /></Link>
          <Link href="/reader" className="quick-link"><span className="quick-icon"><Icon name="book" size={21} /></span><span><strong>الكتب وملفات PDF</strong><small>استورد كتبك واقرأها ودوّن عليها</small></span><Icon name="chevron-left" size={17} /></Link>
          <Link href="/" className="quick-link"><span className="quick-icon"><Icon name="pen" size={21} /></span><span><strong>دفاتري وملاحظاتي</strong><small>تابع الكتابة والرسم من مكان واحد</small></span><Icon name="chevron-left" size={17} /></Link>
        </section>
        <LearningProgressPanel />
        <section className="dashboard-subjects">
          <div className="dashboard-section-heading"><div><span className="dashboard-section-kicker">تعلّم بلا حدود</span><h2>جميع المواد في مساحة واحدة</h2></div><Link href="/curriculum">تصفّح مكتبة المناهج <Icon name="arrow-left" size={15} /></Link></div>
          <div className="subject-grid">{subjectGroups.map((subject) => <Link href="/curriculum" className="subject-card" key={subject.title}><span className="subject-icon"><Icon name={subject.icon} size={21} /></span><strong>{subject.title}</strong><span className="subject-description">{subject.description}</span><small>{subject.detail}</small><span className="subject-arrow"><Icon name="arrow-left" size={15} /></span></Link>)}</div>
        </section>
        <footer className="dashboard-footer"><span>مصممة لتخدم كل مادة، وكل منهج، وكل طريقة تعلّم.</span><span>المحتوى والملفات المحلية محفوظة على هذا الجهاز حالياً.</span></footer>
      </div>
    </main>
  );
}
