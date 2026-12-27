"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import LearningProgressPanel from "../../components/LearningProgressPanel";
import { loadLocalLearnerWorkspace, type LocalLearnerWorkspace } from "../../lib/local-learner-store";
import "./dashboard.css";

const THEME_KEY = "rander-orbit-theme";
const covers = ["#2f7fd0", "#f09330", "#7a5ce0", "#1f9d7a", "#d0527a"];
const nav = [
  { href: "/dashboard", label: "الرئيسية", icon: "home" as const },
  { href: "/", label: "دفاتري", icon: "book" as const },
  { href: "/curriculum", label: "المناهج", icon: "graduation-cap" as const },
  { href: "/reader", label: "الكتب وملفات PDF", icon: "book-open" as const },
];

export default function DashboardPage() {
  const [workspace, setWorkspace] = useState<LocalLearnerWorkspace | null>(null);
  const [query, setQuery] = useState("");
  const [light, setLight] = useState(false);

  useEffect(() => {
    try {
      setLight(localStorage.getItem(THEME_KEY) === "light");
      setWorkspace(loadLocalLearnerWorkspace([]));
    } catch { /* التخزين غير متاح: تبقى الصفحة فارغة. */ }
  }, []);

  function toggleTheme() {
    setLight(!light);
    try { localStorage.setItem(THEME_KEY, light ? "dark" : "light"); } catch { /* تجاهل */ }
  }

  const notebooks = workspace?.notebooks ?? [];
  const shown = notebooks.filter((n) => `${n.title} ${n.subject}`.includes(query.trim()));
  const last = notebooks.find((n) => n.id === workspace?.activeNotebookId) ?? notebooks[0];
  const color = (id: string) => covers[Math.max(0, notebooks.findIndex((n) => n.id === id)) % covers.length];

  return (
    <div className="orbit" data-theme={light ? "light" : "dark"} dir="rtl">
      <nav className="orbit-side" aria-label="التنقل الرئيسي">
        <button type="button" className="orbit-toggle" onClick={toggleTheme} aria-label="تبديل الوضع الفاتح أو الداكن">{light ? "☾" : "☀"}</button>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في دفاترك" aria-label="ابحث في دفاترك" />
        {nav.map((item) => (
          <Link key={item.href} href={item.href} className={item.href === "/dashboard" ? "active" : undefined}>
            <Icon name={item.icon} size={18} /> {item.label}
          </Link>
        ))}
        {!!workspace?.folders.length && <h2>المجلدات</h2>}
        {workspace?.folders.map((f) => <span key={f.id} className="orbit-folder"><i style={{ background: f.color }} />{f.title}</span>)}
      </nav>

      <main className="orbit-main">
        <svg className="orbit-sky" viewBox="0 0 900 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          <g fill="none" stroke="#5b8fe0" strokeOpacity=".25" transform="rotate(-10 450 110)">
            <ellipse cx="450" cy="110" rx="190" ry="60" /><ellipse cx="450" cy="110" rx="330" ry="115" />
          </g>
          <circle cx="262" cy="145" r="9" fill="#2f7fd0" /><circle cx="752" cy="68" r="14" fill="#f09330" />
        </svg>

        <header className="orbit-hero">
          <span className="orbit-mark"><Icon name="brand" size={44} /></span>
          <h1>لنبدأ</h1>
          <p>خطوة صغيرة اليوم تقرّبك من هدفك.</p>
        </header>

        <div className={last ? "orbit-columns has-last" : "orbit-columns"}>
          <div className="orbit-center">
            <div className="orbit-actions">
              <Link href="/reader" className="blue"><Icon name="upload" size={24} />استيراد ملف</Link>
              <Link href="/" className="orange"><Icon name="pen" size={24} />افتح الدفتر</Link>
              <Link href="/curriculum"><Icon name="library" size={24} />تصفّح المناهج</Link>
            </div>

            <h2>آخر الدفاتر</h2>
            {shown.length ? (
              <div className="orbit-shelf">
                {shown.map((n) => (
                  <Link key={n.id} href={`/?notebook=${encodeURIComponent(n.id)}`} className="orbit-book">
                    <span style={{ background: color(n.id) }} />
                    <strong>{n.title}</strong>
                    <small>{n.subject}</small>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="orbit-empty">{notebooks.length ? "لا يوجد دفتر يطابق بحثك." : "لا توجد دفاتر محفوظة بعد. افتح الدفتر وابدأ الكتابة."}</p>
            )}
          </div>

          {last && (
            <aside className="orbit-last" aria-label="تابع الدراسة">
              <h2>تابع الدراسة</h2>
              <span style={{ background: color(last.id) }} />
              <strong>{last.title}</strong>
              <small>{last.subject} — الصفحة {workspace?.currentPage ?? 1}</small>
              <Link href="/">متابعة</Link>
            </aside>
          )}
        </div>

        <LearningProgressPanel />
      </main>
    </div>
  );
}
