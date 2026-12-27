"use client";

import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { NotebookCard } from "@/components/notes/NotebookCard";
import { NotesHeader } from "@/components/notes/NotesHeader";
import { NotesToolbar } from "@/components/notes/NotesToolbar";
import { FontSettings } from "@/components/notes/FontSettings";
import { useNotesPreferences } from "@/hooks/useNotesPreferences";
import { useNotesLibrary } from "@/hooks/useNotesLibrary";
import { normalizeNotesSearch } from "@/lib/notes/search";
import styles from "./notes.module.css";

type NotesPageStyle = CSSProperties & { [key: `--${string}`]: string | number };

export default function NotesHomePage() {
  const [query, setQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { preferences, updatePreference, ready: preferencesReady } = useNotesPreferences();
  const { subjects: notebookSubjects, ready: catalogueReady } = useNotesLibrary();

  const subjects = useMemo(() => {
    const normalizedQuery = normalizeNotesSearch(query);
    return normalizedQuery
      ? notebookSubjects.filter((subject) => normalizeNotesSearch(subject.name).includes(normalizedQuery))
      : notebookSubjects;
  }, [query, notebookSubjects]);

  const pageStyle: NotesPageStyle = {
    "--notes-font-family": preferences.fontFamily === "book"
      ? "serif"
      : preferences.fontFamily === "clear"
        ? "Tahoma, sans-serif"
        : "'IBM Plex Sans Arabic', Tahoma, sans-serif",
    "--notes-font-size": `${preferences.fontSize}px`,
  };

  return (
    <main className={styles.page} style={pageStyle} data-ready={preferencesReady && catalogueReady ? "true" : "false"}>
      <div className={styles.ambient} aria-hidden="true" />
      <div className={styles.shell}>
        <NotesHeader />
        <section className={styles.intro} aria-labelledby="notes-title">
          <h1 id="notes-title">دفاتري</h1>
        </section>

        <section className={styles.workspace} aria-label="مكتبة الدفاتر">
          <NotesToolbar
            query={query}
            onQueryChange={setQuery}
            view={preferences.view}
            onViewChange={(view) => updatePreference("view", view)}
            onSettingsClick={() => setSettingsOpen((open) => !open)}
            settingsOpen={settingsOpen}
          />
          <FontSettings
            hidden={!settingsOpen}
            fontFamily={preferences.fontFamily}
            fontSize={preferences.fontSize}
            onFontFamilyChange={(fontFamily) => updatePreference("fontFamily", fontFamily)}
            onFontSizeChange={(fontSize) => updatePreference("fontSize", fontSize)}
            onClose={() => setSettingsOpen(false)}
          />

          <div className={styles.sectionHeading}>
            <h2>دفاتر المواد</h2>
            <span className={styles.resultCount} role="status" aria-live="polite">
              {subjects.length.toLocaleString("ar")} دفتر
            </span>
          </div>

          {subjects.length > 0 ? (
            <div className={preferences.view === "grid" ? styles.grid : styles.list}>
              {subjects.map((subject, index) => (
                <NotebookCard key={subject.id} subject={subject} index={index} view={preferences.view} />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState} role="status">
              <span className={styles.emptyIcon}><SearchEmptyIcon /></span>
              <h3>لم نعثر على دفتر بهذا الاسم</h3>
              <p>تحقق من كتابة اسم المادة أو جرّب كلمة أخرى.</p>
              <button type="button" onClick={() => setQuery("")}>مسح البحث</button>
            </div>
          )}
        </section>

        <footer className={styles.footer}>
          <span>راندَر · مساحة الدفاتر</span>
          <span>تُحفظ تفضيلاتك على هذا الجهاز</span>
        </footer>
      </div>
    </main>
  );
}

function SearchEmptyIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>;
}
