"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./WritingSwipeMenu.module.css";
import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";
import { loadDocument } from "@/lib/notes/editor/storage";
import { listLocalPdfs, readLocalPdf } from "@/lib/local-pdf-store";

type Props = { title: string };

function createNotebookThumbnail(document: NonNullable<Awaited<ReturnType<typeof loadDocument>>>): string {
  const canvas = window.document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 210;
  const context = canvas.getContext("2d");
  if (!context) return "";
  const page = document.pages[0];
  context.fillStyle = page?.background === "night" ? "#172235" : "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (page?.background === "lined") {
    context.strokeStyle = page.background === "night" ? "#52647e" : "#dce5f1";
    context.lineWidth = 0.7;
    for (let y = 24; y < 210; y += 12) { context.beginPath(); context.moveTo(0, y); context.lineTo(160, y); context.stroke(); }
  } else if (page?.background === "grid" || page?.background === "dotted") {
    context.fillStyle = page.background === "night" ? "#65758d" : "#d7e0ed";
    for (let y = 12; y < 210; y += 12) for (let x = 8; x < 160; x += 12) {
      if (page.background === "grid") { context.fillRect(x, y, 0.6, 0.6); }
      else { context.beginPath(); context.arc(x, y, 0.65, 0, Math.PI * 2); context.fill(); }
    }
  }
  for (const element of page?.elements ?? []) {
    if (element.type === "text") {
      context.fillStyle = element.color;
      context.font = `${Math.max(5, Math.min(13, element.fontSize * 0.35))}px Arial`;
      context.textAlign = element.align === "left" ? "left" : element.align === "center" ? "center" : "right";
      const lines = element.text.split("\\n").slice(0, 5);
      lines.forEach((line, index) => context.fillText(line.slice(0, 45), element.x * 160, element.y * 210 + index * 9, Math.max(12, element.width * 160)));
    } else {
      const points = element.type === "ink" ? element.points : element.sourceStroke.points;
      if (points.length < 2) continue;
      context.strokeStyle = element.type === "ink" ? element.color : element.sourceStroke.color;
      context.lineWidth = Math.max(0.7, (element.type === "ink" ? element.width : element.sourceStroke.width) * 0.35);
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();
      context.moveTo((points[0].x / 1000) * 160, (points[0].y / 1000) * 210);
      for (const point of points.slice(1)) context.lineTo((point.x / 1000) * 160, (point.y / 1000) * 210);
      context.stroke();
    }
  }
  const preview = canvas.toDataURL("image/webp", 0.78);
  canvas.width = 0;
  canvas.height = 0;
  return preview;
}

export default function WritingSwipeMenu({ title }: Props) {
  const [level, setLevel] = useState<0 | 1 | 2>(0);
  const [tab, setTab] = useState("All Notes");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Array<{ id: string; title: string; kind: "notebook" | "pdf" | "workspace"; updatedAt: string; color: string; folder?: string | null; favorite?: boolean }>>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [folders, setFolders] = useState<Array<{ id: string; title: string; color: string }>>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [stored, pdfs] = await Promise.all([
          Promise.all(NOTEBOOK_SUBJECTS.map(async (subject) => ({ subject, document: await loadDocument(subject.id) }))),
          listLocalPdfs(),
        ]);
        if (cancelled) return;
        let notebookMeta = new Map<string, { folderId?: string | null; isFavorite?: boolean }>();
        let workspaceNotebooks: Array<{ id: string; title: string; subject?: string; meta?: string; date?: string; createdAt?: string; lastActivityAt?: string; folderId?: string | null; isFavorite?: boolean }> = [];
        let folderMeta = new Map<string, { title: string; color: string }>();
        try {
          const raw = window.localStorage.getItem("rander.learner-workspace.v1");
          const workspace = raw ? JSON.parse(raw) as { notebooks?: Array<{ id: string; title: string; subject?: string; meta?: string; date?: string; createdAt?: string; lastActivityAt?: string; folderId?: string | null; isFavorite?: boolean }>; folders?: Array<{ id: string; title: string; color: string }> } : null;
          if (Array.isArray(workspace?.notebooks)) { workspaceNotebooks = workspace.notebooks; notebookMeta = new Map(workspace.notebooks.map((note) => [note.id, { folderId: note.folderId, isFavorite: note.isFavorite }])); }
          if (Array.isArray(workspace?.folders)) {
            setFolders(workspace.folders.filter((folder) => folder && typeof folder.id === "string" && typeof folder.title === "string" && typeof folder.color === "string"));
            folderMeta = new Map(workspace.folders.map((folder) => [folder.id, { title: folder.title, color: folder.color }]));
          } else setFolders([]);
        } catch { setFolders([]); }
        const workspaceItems = workspaceNotebooks.map((note) => {
          const folder = note.folderId ? folderMeta.get(note.folderId) : undefined;
          const fallbackDate = note.createdAt ?? (note.date && Number.isFinite(Date.parse(note.date)) ? note.date : new Date().toISOString());
          return {
            id: note.id,
            title: note.title,
            kind: "workspace" as const,
            updatedAt: note.lastActivityAt ?? fallbackDate,
            color: folder?.color ?? "#7d93c8",
            folder: folder?.title ?? null,
            favorite: note.isFavorite === true,
          };
        });
        const workspaceIds = new Set(workspaceNotebooks.map((note) => note.id));
        const notebookItems = stored.filter((entry) => entry.document && !workspaceIds.has(entry.subject.id)).map(({ subject, document }) => {
          const meta = notebookMeta.get(subject.id);
          const folder = meta?.folderId ? folderMeta.get(meta.folderId) : undefined;
          return {
            id: subject.id,
            title: document?.subjectName ?? subject.name,
            kind: "notebook" as const,
            updatedAt: new Date(document?.updatedAt ?? Date.now()).toISOString(),
            color: folder?.color ?? subject.color,
            folder: folder?.title ?? null,
            favorite: meta?.isFavorite === true,
          };
        });
        const pdfItems = pdfs.map((pdf) => {
          const folder = pdf.folderId ? folderMeta.get(pdf.folderId) : undefined;
          return {
            id: pdf.id,
            title: pdf.name,
            kind: "pdf" as const,
            updatedAt: pdf.lastActivityAt ?? pdf.updatedAt,
            color: folder?.color ?? "#4d7cff",
            folder: folder?.title ?? null,
            favorite: false,
          };
        });
        const orderedItems = [...workspaceItems, ...notebookItems, ...pdfItems].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
        setItems(orderedItems);
        const recentNotebooks = [...notebookItems].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 6);
        const notebookPreviews: Record<string, string> = {};
        for (const item of recentNotebooks) {
          const entry = stored.find((candidate) => candidate.subject.id === item.id);
          if (entry?.document) notebookPreviews[item.id] = createNotebookThumbnail(entry.document);
        }
        if (Object.keys(notebookPreviews).length) setThumbnails((current) => ({ ...current, ...notebookPreviews }));
        const recentPdfs = [...pdfItems].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 6);
        void (async () => {
          if (!recentPdfs.length) return;
          try {
            const pdfjs = await import("pdfjs-dist");
            pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
            const rendered: Record<string, string> = {};
            for (const item of recentPdfs) {
              if (cancelled) return;
              const storedPdf = await readLocalPdf(item.id);
              if (!storedPdf) continue;
              const document = await pdfjs.getDocument({ data: new Uint8Array(storedPdf.data), isEvalSupported: false }).promise;
              try {
                const page = await document.getPage(1);
                const base = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: Math.min(0.28, 150 / base.width) });
                const canvas = window.document.createElement("canvas");
                canvas.width = Math.ceil(viewport.width);
                canvas.height = Math.ceil(viewport.height);
                const context = canvas.getContext("2d");
                if (!context) continue;
                await page.render({ canvasContext: context, viewport }).promise;
                rendered[item.id] = canvas.toDataURL("image/webp", 0.78);
                canvas.width = 0;
                canvas.height = 0;
              } finally {
                await document.destroy();
              }
            }
            if (!cancelled) setThumbnails((current) => ({ ...current, ...rendered }));
          } catch { /* Keep the lightweight document fallback when a preview cannot be rendered. */ }
        })();
      } catch { if (!cancelled) setItems([]); }
    };
    void load();
    return () => { cancelled = true; };
  }, []);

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
            <Link href="/notebooks?new=blank" className={styles.newButton}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg> New</Link>
            <h2>Recent Notes</h2><p className={styles.currentNote}>Open now: {title}</p>
            <input className={styles.searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes" aria-label="Search notes" />
            <div className={styles.tabs}>{["All Notes", "Recents", "Favorites", "Unfiled"].map((item) => <button type="button" key={item} className={tab === item ? styles.activeTab : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
            <div className={styles.noteList}>
              {items.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()) && (tab !== "Unfiled" || !item.folder) && (tab !== "Favorites" || item.favorite)).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).map((item) => <Link href={item.kind === "pdf" ? "/reader?document=" + encodeURIComponent(item.id) : item.kind === "workspace" ? "/notebooks?notebook=" + encodeURIComponent(item.id) : "/notes/" + item.id} key={item.id} className={styles.noteItem}>
                <span className={styles.thumb} style={{ borderTop: `3px solid ${item.color}` }}>{thumbnails[item.id] ? <img src={thumbnails[item.id]} alt="" /> : item.kind === "pdf" ? "PDF" : "Aa"}</span>
                <span className={styles.noteCopy}><strong>{item.title}</strong><small>{new Date(item.updatedAt).toLocaleDateString("en-US")}</small><i style={{ backgroundColor: `${item.color}30`, color: item.color }}>{item.folder || (item.kind === "pdf" ? "PDF" : "Notebook")}</i></span>
              </Link>)}
              {items.length === 0 && <p className={styles.folderHint}>No saved notes were found on this device.</p>}
              {tab === "Favorites" && !items.some((item) => item.favorite) && <p className={styles.folderHint}>No favorite notes yet.</p>}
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
            <div className={styles.folderHeading}><strong>Folders</strong><Link href="/notebooks?createFolder=1" aria-label="Add folder"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></Link></div>
            <div className={styles.folderList}>{folders.map((folder) => <Link href="/notebooks" key={folder.id} className={styles.folderItem}><span style={{ backgroundColor: folder.color }} /><strong>{folder.title}</strong></Link>)}{folders.length === 0 && <p className={styles.folderHint}>No folders yet.</p>}</div>
            <Link href="/notes" className={styles.allNotes}>Open Notes library</Link>
          </>
        )}
      </aside>
    </div>
  );
}
