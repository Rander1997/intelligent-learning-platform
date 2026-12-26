"use client";
import { useMemo,useState } from "react";
import { NotebookCard } from "@/components/notes/NotebookCard";
import { NotesHeader } from "@/components/notes/NotesHeader";
import { NotesToolbar } from "@/components/notes/NotesToolbar";
import { FontSettings } from "@/components/notes/FontSettings";
import { useNotesPreferences } from "@/hooks/useNotesPreferences";
import { useNotesLibrary } from "@/hooks/useNotesLibrary";
import styles from "./notes.module.css";
export default function NotesHomePage(){
 const [query,setQuery]=useState("");const [settingsOpen,setSettingsOpen]=useState(false);
 const {preferences,updatePreference,ready}=useNotesPreferences();
 const {subjects: notebookSubjects}=useNotesLibrary();
 const subjects=useMemo(()=>{const q=query.trim().toLocaleLowerCase("ar");return q?notebookSubjects.filter(s=>s.name.toLocaleLowerCase("ar").includes(q)):notebookSubjects;},[query,notebookSubjects]);
 return <main className={styles.page} data-ready={ready?"true":"false"}><div className={styles.ambient} aria-hidden="true"/><div className={styles.shell}>
 <NotesHeader/><section className={styles.intro} aria-labelledby="notes-title"><div><p className={styles.eyebrow}>مساحتك الخاصة للتعلّم</p><h1 id="notes-title">دفاتري</h1><p className={styles.subtitle}>كل مادة لها دفترها، وكل أفكارك في مكان واحد.</p></div><div className={styles.summary} aria-label={`${notebookSubjects.length} دفاتر مواد`}><span className={styles.summaryNumber}>{notebookSubjects.length.toLocaleString("ar")}</span><span>دفاتر المواد</span></div></section>
 <section className={styles.workspace} aria-label="مكتبة الدفاتر"><NotesToolbar query={query} onQueryChange={setQuery} view={preferences.view} onViewChange={v=>updatePreference("view",v)} onSettingsClick={()=>setSettingsOpen(o=>!o)} settingsOpen={settingsOpen}/>
 {settingsOpen&&<FontSettings fontFamily={preferences.fontFamily} fontSize={preferences.fontSize} onFontFamilyChange={v=>updatePreference("fontFamily",v)} onFontSizeChange={v=>updatePreference("fontSize",v)} onClose={()=>setSettingsOpen(false)}/>}
 <div className={styles.sectionHeading}><div><h2>دفاتر المواد الدراسية</h2><p>اختر المادة التي تريد تنظيم ملاحظاتك فيها.</p></div><span className={styles.resultCount}>{subjects.length.toLocaleString("ar")} {subjects.length === 1 ? "دفتر" : "دفاتر"}</span></div>
 {subjects.length?<div className={preferences.view==="grid"?styles.grid:styles.list}>{subjects.map((s,i)=><NotebookCard key={s.id} subject={s} index={i} view={preferences.view} fontFamily={preferences.fontFamily} fontSize={preferences.fontSize}/>)}</div>:<div className={styles.emptyState} role="status"><span className={styles.emptyIcon}><SearchEmptyIcon/></span><h3>لم نعثر على دفتر بهذا الاسم</h3><p>جرّب البحث باسم مادة أخرى.</p><button type="button" onClick={()=>setQuery("")}>مسح البحث</button></div>}</section>
 <footer className={styles.footer}><span>راندَر · مساحة الدفاتر</span><span>تُحفظ إعدادات العرض وبيانات الدفاتر على هذا الجهاز</span></footer></div></main>;
}
function SearchEmptyIcon(){return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2M8.5 10.8h4.6"/></svg>}