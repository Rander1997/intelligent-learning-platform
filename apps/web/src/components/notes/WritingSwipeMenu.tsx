"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./WritingSwipeMenu.module.css";

type Props = { title: string; kind: "notebook" | "pdf" };

export default function WritingSwipeMenu({ title, kind }: Props) {
  const [level, setLevel] = useState<0 | 1 | 2>(0);
  const [tab, setTab] = useState("All Notes");

  useEffect(() => {
    let startX = 0;
    let startY = 0;
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };
    const onEnd = (event: TouchEvent) => {
      if (!event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      if (dx < 0) setLevel(0);
      else setLevel((current) => current === 0 ? 1 : 2);
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.writingDrawer = level ? String(level) : "";
    return () => { delete document.documentElement.dataset.writingDrawer; };
  }, [level]);

  if (!level) return <button type="button" className={styles.edgeHandle} aria-label="Open notes menu" onClick={() => setLevel(1)} />;
  return (
    <div className={styles.layer} data-level={level}>
      <button type="button" className={styles.scrim} aria-label="Close menu" onClick={() => setLevel(0)} />
      <aside className={styles.panel} dir="ltr">
        {level === 1 ? (
          <>
            <div className={styles.topIcons}>
              <button type="button" aria-label="Main menu" onClick={() => setLevel(2)}>☰</button>
              <button type="button" aria-label="Close" onClick={() => setLevel(0)}>×</button>
            </div>
            <Link href="/notes" className={styles.newButton}>＋ New</Link>
            <h2>Recent Notes</h2>
            <div className={styles.tabs}>{["All Notes", "Recents", "Favorites", "Unfiled"].map((item) => <button type="button" key={item} className={tab === item ? styles.activeTab : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
            <Link href={kind === "pdf" ? "/reader" : "/notes"} className={styles.noteItem}>
              <span className={styles.thumb}>{kind === "pdf" ? "PDF" : "Aa"}</span>
              <span className={styles.noteCopy}><strong>{title}</strong><small>Opened recently</small><i>{kind === "pdf" ? "PDF" : "Notebook"}</i></span>
            </Link>
            <Link href="/notes" className={styles.allNotes}>Browse all notes</Link>
          </>
        ) : (
          <>
            <div className={styles.topIcons}><button type="button" aria-label="Back to recent notes" onClick={() => setLevel(1)}>‹</button><button type="button" aria-label="Close" onClick={() => setLevel(0)}>×</button></div>
            <nav className={styles.mainNav}>
              <Link href="/search">⌕ <span>Search</span></Link>
              <Link href="/dashboard">⌂ <span>Home</span></Link>
              <Link href="/notes">▤ <span>Notes <small>1</small></span></Link>
              <Link href="/gallery">▧ <span>Gallery</span></Link>
            </nav>
            <div className={styles.folderHeading}><strong>Folders</strong><Link href="/notes" aria-label="Add folder">＋</Link></div>
            <p className={styles.folderHint}>Your folders are available in the Notes library.</p>
            <Link href="/notes" className={styles.allNotes}>Open Notes library</Link>
          </>
        )}
      </aside>
    </div>
  );
}
