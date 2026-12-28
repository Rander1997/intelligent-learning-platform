"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { loadLocalLearnerWorkspace, saveLocalLearnerWorkspace, type LocalLearnerWorkspace } from "../../lib/local-learner-store";
import "./dashboard.css";

const nav = [
  { href: "/dashboard", label: "Home", icon: "home" as const },
  { href: "/notebooks", label: "Notebooks", icon: "book" as const },
  { href: "/curriculum", label: "Curriculum", icon: "graduation-cap" as const },
  { href: "/gallery", label: "Gallery", icon: "image" as const },
];

const dateLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });

export default function DashboardPage() {
  const [workspace, setWorkspace] = useState<LocalLearnerWorkspace | null>(null);
  const [query, setQuery] = useState("");
  const [foldersOpen, setFoldersOpen] = useState(true);

  useEffect(() => {
    try { setWorkspace(loadLocalLearnerWorkspace([])); }
    catch { /* The home screen remains usable when local storage is unavailable. */ }
  }, []);

  const notebooks = workspace?.notebooks ?? [];
  const folders = workspace?.folders ?? [];
  const shown = notebooks.filter((item) => `${item.title} ${item.subject} ${item.meta}`.toLowerCase().includes(query.trim().toLowerCase()));
  const last = notebooks.find((item) => item.id === workspace?.activeNotebookId) ?? notebooks[0];

  function createFolder() {
    const title = window.prompt("Folder name");
    if (!title?.trim() || !workspace) return;
    const folder = {
      id: `folder-${crypto.randomUUID()}`,
      title: title.trim(),
      color: ["#6c83ed", "#3eaa9b", "#a17be7", "#d59b4a"][folders.length % 4],
      createdAt: new Date().toISOString(),
      parentId: null,
    };
    const next = { ...workspace, folders: [...folders, folder] };
    try {
      saveLocalLearnerWorkspace(next);
      setWorkspace({ ...next, updatedAt: new Date().toISOString() });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "The folder could not be saved on this device.");
    }
  }

  return (
    <main className="orbit" dir="ltr">
      <aside className="orbit-side">
        <Link href="/dashboard" className="orbit-brand">
          <span className="orbit-brand-mark"><Icon name="brand" size={25} /></span>
          <span><strong>Rander</strong><small>Study workspace</small></span>
        </Link>

        <label className="orbit-search">
          <Icon name="search" size={16} />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your library" aria-label="Search your library" />
          <kbd>⌘ K</kbd>
        </label>

        <nav className="orbit-nav" aria-label="Main navigation">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={item.href === "/dashboard" ? "active" : undefined}>
              <Icon name={item.icon} size={18} /><span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="orbit-section-heading">
          <button type="button" className="orbit-section-toggle" onClick={() => setFoldersOpen((value) => !value)} aria-expanded={foldersOpen}>
            <Icon name="chevron-down" size={14} /> Folders
          </button>
          <button type="button" className="orbit-add-folder" onClick={createFolder} aria-label="Create folder" title="Create folder"><Icon name="plus" size={16} /></button>
        </div>
        {foldersOpen && <div className="orbit-folder-list">
          {folders.map((folder) => <button type="button" key={folder.id} className="orbit-folder">
            <span className="orbit-folder-mark" style={{ background: folder.color }} />
            <span>{folder.title}</span>
          </button>)}
          {folders.length === 0 && <p className="orbit-folder-empty">No folders yet</p>}
        </div>}

        <div className="orbit-side-bottom">
          <span className="orbit-avatar">R</span>
          <span><strong>My workspace</strong><small>On this device</small></span>
          <button type="button" aria-label="More options"><Icon name="more" size={18} /></button>
        </div>
      </aside>

      <section className="orbit-main">
        <header className="orbit-topbar">
          <div className="orbit-breadcrumb"><span>Library</span><b>/</b><strong>Home</strong></div>
          <div className="orbit-top-actions"><span className="orbit-date">{dateLabel.format(new Date())}</span><span className="orbit-avatar small">R</span></div>
        </header>

        <div className="orbit-content">
          <section className="orbit-welcome">
            <div><span className="orbit-eyebrow">YOUR LEARNING SPACE</span><h1>Welcome back</h1><p>Everything you need for a focused study session.</p></div>
            <details className="orbit-new-menu">
              <summary className="orbit-primary"><Icon name="plus" size={17} /> New <Icon name="chevron-down" size={14} /></summary>
              <div className="orbit-new-menu-panel">
                <Link href="/notebooks?new=blank"><span className="orbit-menu-icon"><Icon name="pen" size={16} /></span><span><strong>Blank notebook</strong><small>Start with an empty page</small></span></Link>
                <Link href="/notebooks?new=ruled"><span className="orbit-menu-icon"><Icon name="file-text" size={16} /></span><span><strong>Ruled notebook</strong><small>Classic writing lines</small></span></Link>
                <Link href="/notebooks?new=english"><span className="orbit-menu-icon"><Icon name="book-open" size={16} /></span><span><strong>English notebook</strong><small>Language learning layout</small></span></Link>
                <Link href="/notebooks?new=grid"><span className="orbit-menu-icon"><Icon name="shapes" size={16} /></span><span><strong>Grid notebook</strong><small>For math and diagrams</small></span></Link>
                <Link href="/gallery"><span className="orbit-menu-icon"><Icon name="upload" size={16} /></span><span><strong>Import PDF</strong><small>Open and organize a document</small></span></Link>
                <Link href="/curriculum"><span className="orbit-menu-icon"><Icon name="graduation-cap" size={16} /></span><span><strong>From curriculum</strong><small>Choose a subject and lesson</small></span></Link>
              </div>
            </details>
          </section>

          <section className="orbit-resume">
            <div className="orbit-section-title"><div><span className="orbit-eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>Continue studying</h2></div>{last && <Link href={`/notebooks?notebook=${encodeURIComponent(last.id)}`}>Open notebooks <Icon name="arrow-up-right" size={14} /></Link>}</div>
            {last ? <Link href={`/notebooks?notebook=${encodeURIComponent(last.id)}`} className="orbit-resume-card">
              <span className="orbit-resume-cover"><Icon name="book-open" size={28} /></span>
              <span className="orbit-resume-copy"><small>RECENT NOTEBOOK</small><strong>{last.title}</strong><span>{last.subject} · {last.meta}</span></span>
              <span className="orbit-resume-meta">Last opened <strong>{workspace?.currentPage ? `Page ${workspace.currentPage}` : "Recently"}</strong></span>
              <span className="orbit-resume-arrow"><Icon name="arrow-up-right" size={18} /></span>
            </Link> : <div className="orbit-empty-state"><span><Icon name="book-open" size={25} /></span><strong>Your workspace is ready</strong><p>Create a notebook or import a PDF to begin.</p><Link href="/notebooks?new=blank">Create your first notebook</Link></div>}
          </section>

          <section className="orbit-notebooks">
            <div className="orbit-section-title"><div><span className="orbit-eyebrow">YOUR LIBRARY</span><h2>Recent notebooks</h2></div><Link href="/notebooks">View all <Icon name="arrow-up-right" size={14} /></Link></div>
            {shown.length ? <div className="orbit-notebook-list">{shown.slice(0, 6).map((note, index) => <Link key={note.id} href={`/notebooks?notebook=${encodeURIComponent(note.id)}`} className="orbit-notebook-row">
              <span className={`orbit-note-icon tone-${index % 4}`}><Icon name="file-text" size={19} /></span>
              <span className="orbit-note-copy"><strong>{note.title}</strong><small>{note.subject} · {note.meta}</small></span>
              <span className="orbit-note-date">{note.date}</span><Icon name="chevron-right" size={16} />
            </Link>)}</div> : <p className="orbit-folder-empty">{notebooks.length ? "No notebooks match your search." : "Your recent notebooks will appear here."}</p>}
          </section>
        </div>
      </section>
    </main>
  );
}
