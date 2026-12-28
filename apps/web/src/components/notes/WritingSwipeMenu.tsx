"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./WritingSwipeMenu.module.css";
import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";
import { loadDocument } from "@/lib/notes/editor/storage";
import { listLocalPdfs } from "@/lib/local-pdf-store";

type Props = { title: string; kind: "notebook" | "pdf" };

export default function WritingSwipeMenu({ title, kind }: Props) {
  const [level, setLevel] = useState<0 | 1 | 2>(0);
  const [tab, setTab] = useState("All Notes");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Array<{ id: string; title: string; kind: "notebook" | "pdf"; updatedAt: string; color: string; folder?: string | null }>>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (kind === "notebook") {
          const stored = await Promise.all(NOTEBOOK_SUBJECTS.map(async (subject) => ({ subject, document: await loadDocument(subject.id) })));
          if (cancelled) return;
          setItems(stored.filter((entry) => entry.document).map(({ subject, document }) => ({ id: subject.id, title: document?.subjectName ?? subject.name, kind: "notebook" as const, updatedAt: new Date(document?.updatedAt ?? Date.now()).toISOString(), color: subject.color })));
        } else {
          const pdfs = await listLocalPdfs();
          if (cancelled) return;
          setItems(pdfs.map((pdf) => ({ id: pdf.id, title: pdf.name, kind: "pdf" as const, updatedAt: pdf.lastActivityAt ?? pdf.updatedAt, color: "#4d7cff", folder: pdf.folderId ?? null })));
        }
      } catch { if (!cancelled) setItems([]); }
    };
    void load();
    return () => { cancelled = true; };
  }, [kind]);

  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let activeTouch = false;
    const onStart = (event: PointerEvent) => {
      activeTouch = event.pointerType === "touch";
      if (!activeTouch) return;
      startX = event.clientX;
      startY = event.clientY;
    };
    const onEnd = (event: PointerEvent) => {
      if (!activeTouch || event.pointerType !== "touch") return;
      activeTouch = false;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      if (dx < 0) setLevel(0);
      else setLevel((current) => current === 0 ? 1 : 2);
    };
    document.addEventListener("pointerdown", onStart, { passive: true });
    document.addEventListener("pointerup", onEnd, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onStart);
      document.removeEventListener("pointerup", onEnd);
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
              <button type="button" aria-label="Main menu" onClick={() => setLevel(2)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button>
              <button type="button" aria-label="Close" onClick={() => setLevel(0)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
            </div>
            <Link href="/notes" className={styles.newButton}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg> New</Link>
            <h2>Recent Notes</h2><p className={styles.currentNote}>Open now: {title}</p>
            <input className={styles.searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes" aria-label="Search notes" />
            <div className={styles.tabs}>{["All Notes", "Recents", "Favorites", "Unfiled"].map((item) => <button type="button" key={item} className={tab === item ? styles.activeTab : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
            <div className={styles.noteList}>
              {tab !== "Favorites" && items.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()) && (tab !== "Unfiled" || !item.folder)).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).map((item) => <Link href={item.kind === "pdf" ? "/reader" : `/notes/${item.id}`} key={item.id} className={styles.noteItem}>
                <span className={styles.thumb} style={{ borderTop: `3px solid ${item.color}` }}>{item.kind === "pdf" ? "PDF" : "Aa"}</span>
                <span className={styles.noteCopy}><strong>{item.title}</strong><small>{new Date(item.updatedAt).toLocaleDateString("en-US")}</small><i style={{ backgroundColor: `${item.color}30`, color: item.color }}>{item.kind === "pdf" ? "PDF" : "Notebook"}</i></span>
              </Link>)}
              {items.length === 0 && <p className={styles.folderHint}>No saved notes were found on this device.</p>}
              {tab === "Favorites" && <p className={styles.folderHint}>Favorites are not available in the current local notes model yet.</p>}
            </div>
            <Link href="/notes" className={styles.allNotes}>Browse all notes</Link>
          </>
        ) : (
          <>
            <div className={styles.topIcons}><button type="button" aria-label="Back to recent notes" onClick={() => setLevel(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button><button type="button" aria-label="Close" onClick={() => setLevel(0)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></div>
            <nav className={styles.mainNav}>
              <Link href="/notes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg><span>Search</span></Link>
              <Link href="/dashboard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-8 9 8v10h-6v-6H9v6H3z" /></svg><span>Home</span></Link>
              <Link href="/notes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v15H5zM16 3v4h4M8 11h8M8 15h8" /></svg><span>Notes <small>{items.length}</small></span></Link>
              <Link href="/reader"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m4 18 6-5 4 3 3-4 4 5" /></svg><span>Gallery</span></Link>
            </nav>
            <div className={styles.folderHeading}><strong>Folders</strong><Link href="/notes" aria-label="Add folder"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></Link></div>
            <p className={styles.folderHint}>Your folders are available in the Notes library.</p>
            <Link href="/notes" className={styles.allNotes}>Open Notes library</Link>
          </>
        )}
      </aside>
    </div>
  );
}
