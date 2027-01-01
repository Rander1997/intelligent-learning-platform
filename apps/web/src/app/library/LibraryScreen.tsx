"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../../components/icon";
import { loadLocalLearnerWorkspace, saveLocalLearnerWorkspace, type LocalLearnerWorkspace, type LocalNotebook } from "../../lib/local-learner-store";
import { listLocalPdfs, updateLocalPdfFolder, type LocalPdfDocument } from "../../lib/local-pdf-store";
import { pickPdf } from "../../lib/pick-pdf";
import { Thumb } from "../../components/Thumb";
import { editorId, syncEditorNotebooks } from "../../lib/editor-library";
import "./library.css";

const subjects = [
  { keys: ["arabic", "عربي", "اللغة العربية"], color: "#a65d43", glyph: "ض", template: "ruled" },
  { keys: ["english", "انجليزي", "إنجليزي", "لغة إنجليزية"], color: "#4b70c8", glyph: "Aa", template: "english" },
  { keys: ["math", "رياضيات", "mathematics"], color: "#8064c9", glyph: "π", template: "grid" },
  { keys: ["physics", "فيزياء"], color: "#278b9a", glyph: "∿", template: "grid" },
  { keys: ["chemistry", "كيمياء"], color: "#31966d", glyph: "◇", template: "grid" },
  { keys: ["biology", "أحياء", "احياء"], color: "#71964a", glyph: "⌁", template: "ruled" },
  { keys: ["history", "تاريخ"], color: "#b17a43", glyph: "◷", template: "ruled" },
  { keys: ["geography", "جغرافية", "جغرافيا"], color: "#398c83", glyph: "⌖", template: "ruled" },
] as const;
const fallback = { color: "#64748b", glyph: "N", template: "blank" as const };
function subjectStyle(subject: string) {
  const normalized = subject.trim().toLowerCase();
  return subjects.find((item) => item.keys.some((key) => normalized.includes(key.toLowerCase()))) ?? fallback;
}
function stamp(value?: string) {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `visit` grows each time the screen is shown again; local data is re-read quietly. */
export default function LibraryScreen({ visit }: { visit: number }) {
  const router = useRouter();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [workspace, setWorkspace] = useState<LocalLearnerWorkspace | null>(null);
  const [pdfs, setPdfs] = useState<LocalPdfDocument[]>([]);
  const [query, setQuery] = useState("");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState<"all" | "favorites" | "unfiled">("all");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const loadedWorkspace = loadLocalLearnerWorkspace([]);
      setWorkspace(loadedWorkspace);
      if (visit === 1) {
        const requestedFolder = new URLSearchParams(window.location.search).get("folder");
        setFolderId(requestedFolder && loadedWorkspace.folders.some((folder) => folder.id === requestedFolder) ? requestedFolder : null);
      }
    } catch {
      setWorkspace(null);
    }
    // Add anything written in the editor, then show the updated list.
    void syncEditorNotebooks().then(() => setWorkspace(loadLocalLearnerWorkspace([]))).catch(() => undefined);
    void listLocalPdfs().then(setPdfs).catch(() => undefined).finally(() => setReady(true));
  }, [visit]);

  const folders = workspace?.folders ?? [];
  const notebooks = workspace?.notebooks ?? [];
  const visibleNotebooks = useMemo(() => notebooks.filter((note) => {
    const prefix = `${note.id}:page:`;
    const hasDrawings = Object.entries(workspace?.drawings ?? {}).some(([key, strokes]) => key.startsWith(prefix) && strokes.length > 0);
    const hasAnnotations = Object.entries(workspace?.annotations ?? {}).some(([key, items]) => key.startsWith(prefix) && items.length > 0);
    const hasBeenUsed = Boolean(workspace?.progress?.[note.id]?.lastOpenedAt);
    const hasRealContent = hasDrawings || hasAnnotations || hasBeenUsed ||
      (note.pageCount ?? 1) > 1 || Object.keys(note.pageTitles ?? {}).length > 0;
    if (!hasRealContent) return false;
    const inFolder = folderId ? note.folderId === folderId : filter === "favorites" ? Boolean(note.isFavorite) : filter === "unfiled" ? !note.folderId : true;
    const text = `${note.title} ${note.subject} ${note.meta}`.toLowerCase();
    return inFolder && text.includes(query.trim().toLowerCase());
  }).sort((a, b) => stamp(workspace?.progress?.[b.id]?.lastOpenedAt ?? b.lastActivityAt ?? b.createdAt ?? b.date) - stamp(workspace?.progress?.[a.id]?.lastOpenedAt ?? a.lastActivityAt ?? a.createdAt ?? a.date)), [notebooks, workspace, folderId, filter, query]);

  const visiblePdfs = useMemo(() => pdfs.filter((pdf) => {
    const inFolder = folderId ? pdf.folderId === folderId : filter === "unfiled" ? !pdf.folderId : filter === "favorites" ? false : true;
    return inFolder && pdf.name.toLowerCase().includes(query.trim().toLowerCase());
  }).sort((a, b) => stamp(b.lastActivityAt ?? b.updatedAt) - stamp(a.lastActivityAt ?? a.updatedAt)), [pdfs, folderId, filter, query]);

  function persistNotebooks(next: LocalNotebook[]): boolean {
    if (!workspace) {
      window.alert("تعذر تحميل مكتبتك المحلية. أعد تحميل الصفحة قبل إنشاء دفتر جديد.");
      return false;
    }
    const activeNotebookId = next.some((item) => item.id === workspace.activeNotebookId) ? workspace.activeNotebookId : next[0]?.id ?? "";
    const updated = { ...workspace, notebooks: next, activeNotebookId, updatedAt: new Date().toISOString() };
    try { saveLocalLearnerWorkspace(updated); setWorkspace(updated); return true; }
    catch (error) {
      window.alert(error instanceof Error ? error.message : "تعذر حفظ التغييرات على هذا الجهاز.");
      return false;
    }
  }

  function addFolder() {
    if (!workspace) return;
    const title = window.prompt("اسم المجلد الجديد");
    if (!title?.trim()) return;
    const folder = { id: `folder-${crypto.randomUUID()}`, title: title.trim(), color: ["#6f8ef4", "#39a58e", "#a17be7", "#d59b4a"][folders.length % 4], createdAt: new Date().toISOString(), parentId: null };
    const updated = { ...workspace, folders: [...folders, folder], updatedAt: new Date().toISOString() };
    try { saveLocalLearnerWorkspace(updated); setWorkspace(updated); setFolderId(folder.id); setFilter("all"); }
    catch (error) { window.alert(error instanceof Error ? error.message : "تعذر إنشاء المجلد."); }
  }

  function moveNotebook(note: LocalNotebook, nextFolder: string) {
    persistNotebooks(notebooks.map((item) => item.id === note.id ? { ...item, folderId: nextFolder || null, lastActivityAt: new Date().toISOString() } : item));
  }
  async function movePdf(pdf: LocalPdfDocument, nextFolder: string) {
    try {
      await updateLocalPdfFolder(pdf.id, nextFolder || null);
      setPdfs(await listLocalPdfs());
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "تعذر نقل ملف PDF.");
    }
  }

  function newNotebook(template: string, subject: string) {
    const title = window.prompt("اسم الدفتر", `دفتر ${subject}`);
    if (!title?.trim()) return;
    const id = `note-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const created: LocalNotebook = { id, title: title.trim(), subject, meta: "دفتر شخصي", date: "Today", template: template as LocalNotebook["template"], pageCount: 1, folderId, createdAt: now, lastActivityAt: now };
    if (!persistNotebooks([...notebooks, created])) return;
    router.push(`/notebooks?notebook=${encodeURIComponent(id)}`);
  }

  return (
    <main className="library-page" dir="rtl">
      <aside className="library-sidebar">
        <Link href="/dashboard" className="library-brand"><span className="library-brand-mark"><Icon name="brand" size={24}/></span><span><strong>راندَر</strong><small>مساحة التعلّم</small></span></Link>
        <nav className="library-navrow" aria-label="القائمة الرئيسية">
        <Link href="/dashboard" className="library-nav"><Icon name="home" size={18}/> الرئيسية</Link>
        <Link href="/library" className="library-nav active"><Icon name="book" size={18}/> دفاتري</Link>
        <Link href="/gallery" className="library-nav"><Icon name="image" size={18}/> المعرض</Link>
        <Link href="/curriculum" className="library-nav"><Icon name="graduation-cap" size={18}/> المناهج</Link>
        </nav>
        <div className="library-folder-heading"><span>المجلدات</span><button onClick={addFolder} aria-label="إضافة مجلد"><Icon name="plus" size={18}/></button></div>
        <button className={!folderId && filter === "all" ? "library-folder active" : "library-folder"} onClick={() => {setFolderId(null);setFilter("all");}}><Icon name="library" size={16}/> كل الدفاتر <small>{notebooks.length + pdfs.length}</small></button>
        <button className={!folderId && filter === "favorites" ? "library-folder active" : "library-folder"} onClick={() => {setFolderId(null);setFilter("favorites");}}><Icon name="bookmark" size={16}/> المفضلة <small>{notebooks.filter((n)=>n.isFavorite).length}</small></button>
        <button className={!folderId && filter === "unfiled" ? "library-folder active" : "library-folder"} onClick={() => {setFolderId(null);setFilter("unfiled");}}><Icon name="file" size={16}/> غير مصنّف</button>
        <div className="library-folder-list">{folders.map((folder)=><button key={folder.id} className={folderId === folder.id ? "library-folder active" : "library-folder"} onClick={()=>{setFolderId(folder.id);setFilter("all");}}><i style={{background:folder.color}}/><span>{folder.title}</span></button>)}</div>
        <div className="library-sidebar-foot">تُحفظ دفاترك محلياً على هذا الجهاز</div>
      </aside>
      <section className="library-main">
        <header className="library-topbar"><span>المكتبة <b>/</b> دفاتري</span><Link href="/dashboard">العودة للرئيسية</Link></header>
        <div className="library-content">
          <div className="library-heading"><div><span>مكتبتك الدراسية</span><h1>{folderId ? folders.find((f)=>f.id===folderId)?.title ?? "المجلد" : filter === "favorites" ? "دفاترك المفضلة" : filter === "unfiled" ? "دفاتر غير مصنّفة" : "دفاتري"}</h1><p>اختر دفتراً للمتابعة. كل مادة لها هوية واضحة ومساحة كتابة تناسبها.</p></div><button className="library-create" onClick={()=>setPickerOpen(true)}><Icon name="plus" size={18}/> دفتر جديد</button></div>
          <div className="library-controls"><label><Icon name="search" size={18}/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="ابحث عن دفتر أو مادة..." /></label><div className="library-view-toggle"><button className={view==="grid"?"active":""} onClick={()=>setView("grid")} aria-label="عرض شبكي"><Icon name="layers" size={17}/></button><button className={view==="list"?"active":""} onClick={()=>setView("list")} aria-label="عرض قائمة"><Icon name="library" size={17}/></button></div></div>
          <section className="library-items"><div className="library-section-title"><h2>دفاترك وملفاتك</h2><span>{visibleNotebooks.length + visiblePdfs.length} عنصر</span></div>
            {!ready ? <div className="library-empty">جارٍ تحميل المكتبة...</div> : visibleNotebooks.length + visiblePdfs.length === 0 ? <div className="library-empty"><strong>لا توجد دفاتر في هذا العرض</strong><p>أنشئ دفتراً جديداً أو غيّر المجلد المحدد.</p></div> :
            <div className={view==="grid"?"library-cards":"library-rows"}>
              {visibleNotebooks.map((note)=>{const style=subjectStyle(note.subject);return <article className="library-card" key={note.id}><Link href={`/notebooks?notebook=${encodeURIComponent(note.id)}`} className="library-card-open"><span className="library-cover" style={{background:style.color}}><i/><b>{style.glyph}</b><small>{note.subject}</small><Thumb id={editorId(note.id)} /></span><span className="library-card-copy"><strong>{note.title}</strong><small>{note.subject} · {note.meta}</small><small>{note.pageCount ?? 1} صفحة</small></span></Link><div className="library-card-actions"><label title="نقل إلى مجلد"><Icon name="library" size={15}/><select value={note.folderId ?? ""} onChange={(e)=>moveNotebook(note,e.target.value)} aria-label={`مجلد ${note.title}`}><option value="">بدون مجلد</option>{folders.map((f)=><option key={f.id} value={f.id}>{f.title}</option>)}</select></label><Link href={`/notebooks?notebook=${encodeURIComponent(note.id)}`} aria-label={`فتح ${note.title}`}><Icon name="arrow-left" size={16}/></Link></div></article>})}
              {visiblePdfs.map((pdf)=><article className="library-card pdf-card" key={pdf.id}><Link href={`/editor?pdf=${encodeURIComponent(pdf.id)}`} className="library-card-open"><span className="library-cover pdf-cover"><Icon name="file" size={30}/><small>PDF</small><Thumb id={`pdf-${pdf.id}`} pdfId={pdf.id} /></span><span className="library-card-copy"><strong>{pdf.name}</strong><small>ملف PDF · {pdf.pageCount} صفحة</small><small>ملف مستورد</small></span></Link><div className="library-card-actions"><label title="نقل إلى مجلد"><Icon name="library" size={15}/><select value={pdf.folderId ?? ""} onChange={(e)=>void movePdf(pdf,e.target.value)} aria-label={`مجلد ${pdf.name}`}><option value="">بدون مجلد</option>{folders.map((f)=><option key={f.id} value={f.id}>{f.title}</option>)}</select></label><Link href={`/editor?pdf=${encodeURIComponent(pdf.id)}`} aria-label={`فتح ${pdf.name}`}><Icon name="arrow-left" size={16}/></Link></div></article>)}
            </div>}
          </section>
        </div>
      </section>
      {pickerOpen && <div className="library-picker-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)setPickerOpen(false);}}>
        <section className="library-picker" role="dialog" aria-modal="true" aria-labelledby="library-picker-title">
          <header><div><small>أنشئ دفترًا جديدًا</small><h2 id="library-picker-title">اختر نوع الدفتر</h2></div><button onClick={()=>setPickerOpen(false)} aria-label="إغلاق"><Icon name="x" size={20}/></button></header>
          <div className="library-picker-grid">{subjects.map((item)=>{const name=item.keys[0]==="english"?"اللغة الإنجليزية":item.keys[0]==="arabic"?"اللغة العربية":item.keys[0]==="math"?"الرياضيات":item.keys[0]==="physics"?"الفيزياء":item.keys[0]==="chemistry"?"الكيمياء":item.keys[0]==="biology"?"الأحياء":item.keys[0]==="history"?"التاريخ":"الجغرافية";return <button key={item.keys[0]} onClick={()=>{setPickerOpen(false);newNotebook(item.template,name);}}><span style={{background:item.color}}>{item.glyph}</span><strong>{name}</strong></button>;})}
          <button onClick={()=>{setPickerOpen(false);newNotebook("ruled","دفتر مسطّر");}}><span style={{background:"#59667e"}}>≡</span><strong>مسطّر</strong></button>
          <button onClick={()=>{setPickerOpen(false);newNotebook("grid","دفتر مربعات");}}><span style={{background:"#92712c"}}>▦</span><strong>مربعات</strong></button>
          <button onClick={()=>{setPickerOpen(false);newNotebook("blank","دفتر فارغ");}}><span style={{background:"#9a496c"}}>✎</span><strong>فارغ</strong></button></div>
          <button className="library-picker-pdf" onClick={()=>{setPickerOpen(false);pickPdf(router.push, folderId);}}><Icon name="upload" size={19}/> استيراد ملف PDF من الجهاز</button>
        </section>
      </div>}
    </main>
  );
}
