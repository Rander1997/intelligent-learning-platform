import type { NotesView } from "@/lib/notes/types";
import styles from "@/app/notes/notes.module.css";

type Props = {
  query: string;
  onQueryChange: (value: string) => void;
  view: NotesView;
  onViewChange: (view: NotesView) => void;
  onSettingsClick: () => void;
  settingsOpen: boolean;
};

export function NotesToolbar({ query, onQueryChange, view, onViewChange, onSettingsClick, settingsOpen }: Props) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.search} role="search">
        <label className={styles.srOnly} htmlFor="notebook-search">ابحث عن دفتر أو مادة</label>
        <SearchIcon />
        <input
          id="notebook-search"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="ابحث عن ملف..."
          autoComplete="off"
          enterKeyHint="search"
        />
        {query && (
          <button className={styles.clearSearch} type="button" onClick={() => onQueryChange("")} aria-label="مسح البحث">
            <CloseIcon />
          </button>
        )}
      </div>

      <div className={styles.toolbarActions}>
        <div className={styles.viewSwitch} role="group" aria-label="طريقة عرض الدفاتر">
          <button type="button" className={view === "grid" ? styles.viewActive : ""} onClick={() => onViewChange("grid")} aria-pressed={view === "grid"} aria-label="عرض شبكي">
            <GridIcon />
          </button>
          <button type="button" className={view === "list" ? styles.viewActive : ""} onClick={() => onViewChange("list")} aria-pressed={view === "list"} aria-label="عرض قائمة">
            <ListIcon />
          </button>
        </div>
        <button
          type="button"
          className={settingsOpen ? styles.settingsButtonActive : styles.settingsButton}
          onClick={onSettingsClick}
          aria-expanded={settingsOpen}
          aria-controls="notes-font-settings"
        >
          <SlidersIcon />
          <span>إعدادات الخط</span>
        </button>
      </div>
    </div>
  );
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>;
}
function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>;
}
function GridIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1.4"/><rect x="14" y="4" width="6" height="6" rx="1.4"/><rect x="4" y="14" width="6" height="6" rx="1.4"/><rect x="14" y="14" width="6" height="6" rx="1.4"/></svg>;
}
function ListIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="12" r=".8"/><circle cx="4.5" cy="18" r=".8"/></svg>;
}
function SlidersIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>;
}
