import Link from "next/link";
import styles from "@/app/notes/notes.module.css";

export function NotesHeader() {
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/dashboard" aria-label="راندَر — الصفحة الرئيسية">
        <span className={styles.brandMark} aria-hidden="true">
          <svg viewBox="0 0 32 32">
            <path d="M7.5 6.5h12.8a4.2 4.2 0 0 1 4.2 4.2v14.8H11.7a4.2 4.2 0 0 1-4.2-4.2z"/>
            <path d="M7.5 6.5v14.8a4.2 4.2 0 0 0 4.2 4.2M12 11h8M12 15h8M12 19h5"/>
          </svg>
        </span>
        <span className={styles.brandCopy}><strong>راندَر</strong><small>مساحة الدفاتر</small></span>
      </Link>
      <div className={styles.headerMeta}>
        <span className={styles.statusDot} />
        <span>مساحة شخصية</span>
        <span className={styles.headerDivider} />
        <span className={styles.headerDate}>دفاترك في مكان واحد</span>
      </div>
    </header>
  );
}
