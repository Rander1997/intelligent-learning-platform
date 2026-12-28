"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/icon";
import { listLocalPdfs } from "../../../lib/local-pdf-store";
import {
  countRegistryItems, createRegistryItem, emptyCurriculumRegistry, loadCurriculumRegistry,
  getCurriculumRegistryRecovery, clearCurriculumRegistryRecovery,
  parseCurriculumRegistryImport, saveCurriculumRegistry,
  type CurriculumRegistry, type RegistrySystem, type RegistryGrade, type RegistrySubject,
  type RegistryBook, type RegistryUnit, type RegistryLesson,
} from "../../../lib/curriculum-registry";
import "./library.css";

type LocalPdf = { id: string; name: string; pageCount: number };
function nextOrder(items: Array<{ order: number }>): number { return items.reduce((highest, item) => Math.max(highest, item.order), 0) + 1; }
type ColumnProps = { title: string; items: Array<{id:string;title:string}>; selectedId: string; onSelect:(id:string)=>void; onAdd:()=>void; onRename:()=>void; onDelete:()=>void; disabled?:boolean; addLabel:string };

function HierarchyColumn({title,items,selectedId,onSelect,onAdd,onRename,onDelete,disabled,addLabel}:ColumnProps) {
  return <section className="registry-column">
    <header><strong>{title}</strong><span>{items.length}</span></header>
    <div className="registry-column-list">
      {items.map(item=><button type="button" key={item.id} className={selectedId===item.id?"registry-item active":"registry-item"} onClick={()=>onSelect(item.id)} title={item.title}><span>{item.title}</span>{selectedId===item.id&&<Icon name="chevron-left" size={14}/>}</button>)}
      {!items.length&&<p className="registry-empty-column">لا توجد عناصر بعد.</p>}
    </div>
    <div className="registry-column-actions">
      <button type="button" onClick={onAdd} disabled={disabled}><Icon name="plus" size={14}/>{addLabel}</button>
      <button type="button" onClick={onRename} disabled={!selectedId}><Icon name="pen" size={13}/>تعديل</button>
      <button type="button" onClick={onDelete} disabled={!selectedId} aria-label={`حذف ${title}`}><Icon name="trash" size={13}/></button>
    </div>
  </section>;
}

export default function CurriculumLibraryPage() {
  const [registry,setRegistry]=useState<CurriculumRegistry>(emptyCurriculumRegistry());
  const [pdfs,setPdfs]=useState<LocalPdf[]>([]);
  const [ready,setReady]=useState(false);
  const [recoveryAvailable,setRecoveryAvailable]=useState(false);
  const [status,setStatus]=useState("جارٍ تحميل الفهرس المحلي…");
  const [systemId,setSystemId]=useState("");
  const [gradeId,setGradeId]=useState("");
  const [subjectId,setSubjectId]=useState("");
  const [bookId,setBookId]=useState("");
  const [unitId,setUnitId]=useState("");
  const [lessonId,setLessonId]=useState("");
  const importRef=useRef<HTMLInputElement>(null);

  useEffect(()=>{
    const loaded=loadCurriculumRegistry();
    const recovery = getCurriculumRegistryRecovery();
    setRecoveryAvailable(Boolean(recovery));
    setRegistry(loaded);
    setSystemId(loaded.systems[0]?.id??"");
    void listLocalPdfs().then(items=>setPdfs(items.map(item=>({id:item.id,name:item.name,pageCount:item.pageCount})))).catch(()=>setPdfs([]));
    setReady(true);
    setStatus(recovery ? "عُثر على بيانات استرداد محفوظة؛ نزّلها قبل متابعة التعديل." : loaded.systems.length?"تم استرجاع فهرس المناهج من هذا المتصفح.":"ابدأ بإضافة أول منهج إلى الفهرس.");
  },[]);

  const system=registry.systems.find(x=>x.id===systemId);
  const grade=system?.grades.find(x=>x.id===gradeId);
  const subject=grade?.subjects.find(x=>x.id===subjectId);
  const book=subject?.books.find(x=>x.id===bookId);
  const unit=book?.units.find(x=>x.id===unitId);
  const lesson=unit?.lessons.find(x=>x.id===lessonId);
  const stats=useMemo(()=>countRegistryItems(registry),[registry]);

  function commit(next:CurriculumRegistry,message:string) {
    try { saveCurriculumRegistry(next); setRegistry({...next,updatedAt:new Date().toISOString()}); setStatus(message); }
    catch(error) { setStatus(error instanceof Error?error.message:"تعذر حفظ الفهرس."); }
  }
  function addSystem() {
    const countryName=window.prompt("اسم الدولة أو المنطقة التعليمية:");
    if(!countryName?.trim())return;
    const countryCode=(window.prompt("رمز الدولة (مثال IQ):","IQ")??"").trim().toUpperCase();
    const title=window.prompt("اسم المنهج:",`المنهج ${countryName.trim()}`);
    if(!title?.trim())return;
    const item:RegistrySystem=createRegistryItem({order:nextOrder(registry.systems),countryCode:countryCode||"XX",countryName:countryName.trim(),title:title.trim(),language:"العربية",grades:[]});
    const next={...registry,systems:[...registry.systems,item]};
    commit(next,"أُضيف المنهج الجديد.");setSystemId(item.id);setGradeId("");setSubjectId("");setBookId("");setUnitId("");setLessonId("");
  }
  function addGrade() {
    if(!system)return;
    const title=window.prompt("اسم المرحلة أو الصف:");
    if(!title?.trim())return;
    const item:RegistryGrade=createRegistryItem({order:nextOrder(system.grades),title:title.trim(),subjects:[]});
    const next={...registry,systems:registry.systems.map(x=>x.id===system.id?{...x,grades:[...x.grades,item]}:x)};
    commit(next,"أُضيف الصف.");setGradeId(item.id);setSubjectId("");setBookId("");setUnitId("");setLessonId("");
  }
  function addSubject() {
    if(!system||!grade)return;
    const title=window.prompt("اسم المادة:");
    if(!title?.trim())return;
    const domain=window.prompt("مجال المادة أو محرك التعلم (اختياري):","general")??"general";
    const item:RegistrySubject=createRegistryItem({order:nextOrder(grade.subjects),title:title.trim(),domain:domain.trim()||"general",capabilities:[],books:[]});
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:[...g.subjects,item]})})};
    commit(next,"أُضيفت المادة.");setSubjectId(item.id);setBookId("");setUnitId("");setLessonId("");
  }
  function addBook() {
    if(!system||!grade||!subject)return;
    const title=window.prompt("اسم الكتاب:");
    if(!title?.trim())return;
    const role=(window.prompt("نوع الكتاب: student / activity / workbook / reference","student")??"student").trim();
    if(!["student","activity","workbook","reference"].includes(role)){setStatus("نوع الكتاب غير معروف؛ استخدم student أو activity أو workbook أو reference.");return;}
    const item:RegistryBook=createRegistryItem({order:nextOrder(subject.books),title:title.trim(),role:role as RegistryBook["role"],editionLabel:"غير محددة",language:"العربية",rightsStatus:"pending",units:[]});
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:[...sub.books,item]})})})};
    commit(next,"أُضيف الكتاب.");setBookId(item.id);setUnitId("");setLessonId("");
  }
  function addUnit() {
    if(!system||!grade||!subject||!book)return;
    const title=window.prompt("اسم الوحدة أو الفصل:");
    if(!title?.trim())return;
    const item:RegistryUnit=createRegistryItem({title:title.trim(),order:nextOrder(book.units),lessons:[]});
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:sub.books.map(b=>b.id===book.id?{...b,units:[...b.units,item]}:b)})})})};
    commit(next,"أُضيفت الوحدة.");setUnitId(item.id);setLessonId("");
  }
  function addLesson() {
    if(!system||!grade||!subject||!book||!unit)return;
    const title=window.prompt("عنوان الدرس:");
    if(!title?.trim())return;
    const startRaw=window.prompt("رقم صفحة PDF الفعلية (اختياري):","");
    const start=startRaw?.trim()?Number(startRaw):undefined;
    if(start!==undefined&&(!Number.isInteger(start)||start<1)){setStatus("رقم صفحة المصدر يجب أن يكون عدداً صحيحاً موجباً.");return;}
    const endRaw=start!==undefined?window.prompt("آخر صفحة PDF للدرس (اختياري):",String(start)):null;
    const end=endRaw?.trim()?Number(endRaw):start;
    if(end!==undefined&&(!Number.isInteger(end)||end<1||(start!==undefined&&end<start))){setStatus("نطاق صفحات المصدر غير صالح.");return;}
    const sourcePdf=pdfs.find(item=>item.id===book.sourceDocumentId);
    if(end!==undefined&&sourcePdf&&end>sourcePdf.pageCount){setStatus(`الصفحة ${end} تتجاوز عدد صفحات ملف PDF المرتبط (${sourcePdf.pageCount}).`);return;}
    const item:RegistryLesson=createRegistryItem({title:title.trim(),order:nextOrder(unit.lessons),sourceStartPage:start,sourceEndPage:end,reviewStatus:"pending"});
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:sub.books.map(b=>b.id!==book.id?b:{...b,units:b.units.map(u=>u.id===unit.id?{...u,lessons:[...u.lessons,item]}:u)})})})})};
    commit(next,"أُضيف الدرس مع مرجع صفحاته.");setLessonId(item.id);
  }
  function renameSelected(kind:"system"|"grade"|"subject"|"book"|"unit"|"lesson") {
    const current=kind==="system"?system:kind==="grade"?grade:kind==="subject"?subject:kind==="book"?book:kind==="unit"?unit:lesson;
    if(!current)return;
    const title=window.prompt("الاسم الجديد:",current.title);
    if(!title?.trim())return;
    const update=<T extends {id:string;title:string}>(item:T):T=>item.id===current.id?({...item,title:title.trim()} as T):item;
    const next={...registry,systems:registry.systems.map(s=>({
      ...update(s),
      grades:s.grades.map(g=>({...update(g),subjects:g.subjects.map(sub=>({...update(sub),books:sub.books.map(b=>({...update(b),units:b.units.map(u=>({...update(u),lessons:u.lessons.map(l=>update(l))}))}))}))}))
    }))};
    commit(next,"تم تحديث الاسم.");
  }
  function deleteSelected(kind:"system"|"grade"|"subject"|"book"|"unit"|"lesson") {
    const current=kind==="system"?system:kind==="grade"?grade:kind==="subject"?subject:kind==="book"?book:kind==="unit"?unit:lesson;
    if(!current||!window.confirm(`حذف «${current.title}» وكل العناصر التابعة له من فهرس المناهج؟ لا يحذف ذلك ملفات PDF المخزنة.`))return;
    const next={...registry,systems:registry.systems.flatMap(s=>{
      if(kind==="system")return s.id===current.id?[]:[s];
      return [{...s,grades:s.grades.flatMap(g=>{
        if(s.id!==systemId)return [g];
        if(kind==="grade")return g.id===current.id?[]:[g];
        return [{...g,subjects:g.subjects.flatMap(sub=>{
          if(g.id!==gradeId)return [sub];
          if(kind==="subject")return sub.id===current.id?[]:[sub];
          return [{...sub,books:sub.books.flatMap(b=>{
            if(sub.id!==subjectId)return [b];
            if(kind==="book")return b.id===current.id?[]:[b];
            return [{...b,units:b.units.flatMap(u=>{
              if(b.id!==bookId)return [u];
              if(kind==="unit")return u.id===current.id?[]:[u];
              return [{...u,lessons:u.lessons.filter(l=>l.id!==current.id)}];
            })}];
          })}];
        })}];
      })}];
    })};
    commit(next,"حُذف العنصر المحدد من الفهرس.");
    if(kind==="system"){setSystemId(next.systems[0]?.id??"");setGradeId("");setSubjectId("");setBookId("");setUnitId("");setLessonId("");}
    if(kind==="grade"){setGradeId("");setSubjectId("");setBookId("");setUnitId("");setLessonId("");}
    if(kind==="subject"){setSubjectId("");setBookId("");setUnitId("");setLessonId("");}
    if(kind==="book"){setBookId("");setUnitId("");setLessonId("");}
    if(kind==="unit"){setUnitId("");setLessonId("");}
    if(kind==="lesson")setLessonId("");
  }
  function updateBookSource(documentId:string) {
    if(!system||!grade||!subject||!book)return;
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:sub.books.map(b=>b.id===book.id?{...b,sourceDocumentId:documentId||undefined}:b)})})})};
    commit(next,"تم ربط الكتاب بملف PDF محلي.");
  }
  function updateBookMetadata(patch:Partial<Pick<RegistryBook,"role"|"editionLabel"|"language"|"rightsStatus">>) {
    if(!system||!grade||!subject||!book)return;
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:sub.books.map(b=>b.id===book.id?{...b,...patch}:b)})})})};
    commit(next,"تم تحديث بيانات الكتاب وحالة حقوقه.");
  }
  function updateLessonStatus(value:RegistryLesson["reviewStatus"]) {
    if(!system||!grade||!subject||!book||!unit||!lesson)return;
    const next={...registry,systems:registry.systems.map(s=>s.id!==system.id?s:{...s,grades:s.grades.map(g=>g.id!==grade.id?g:{...g,subjects:g.subjects.map(sub=>sub.id!==subject.id?sub:{...sub,books:sub.books.map(b=>b.id!==book.id?b:{...b,units:b.units.map(u=>u.id!==unit.id?u:{...u,lessons:u.lessons.map(l=>l.id===lesson.id?{...l,reviewStatus:value}:l)})})})})})};
    commit(next,"تم تحديث حالة مراجعة الدرس.");
  }
  function exportJson() {
    const blob=new Blob([JSON.stringify(registry,null,2)],{type:"application/json;charset=utf-8"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="rander-curriculum-registry.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function exportRecovery() {
    const raw = getCurriculumRegistryRecovery();
    if (!raw) { setRecoveryAvailable(false); setStatus("لا توجد نسخة استرداد متاحة."); return; }
    const blob = new Blob([raw], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "rander-curriculum-recovery.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("تم تنزيل نسخة الاسترداد. احتفظ بها قبل حذفها أو متابعة التعديل.");
  }
  function removeRecoveryCopy() {
    if (!window.confirm("حذف نسخة الاسترداد المحلية نهائياً؟ تأكد من تنزيلها وفحصها أولاً.")) return;
    clearCurriculumRegistryRecovery();
    setRecoveryAvailable(false);
    setStatus("حُذفت نسخة الاسترداد بعد تأكيدك.");
  }
  async function importJson(file?:File) {
    if(!file)return;
    try {if(file.size>8_000_000)throw new Error("حجم ملف الاستيراد يتجاوز 8 ميغابايت. قسّم الملف قبل تحميله لتجنب استهلاك الذاكرة.");const next=parseCurriculumRegistryImport(await file.text());if(!window.confirm("استبدال الفهرس المحلي الحالي بالبيانات المستوردة؟ نزّل نسخة احتياطية أولاً إن لزم الأمر."))return;commit(next,"تم استيراد فهرس المناهج.");setSystemId(next.systems[0]?.id??"");setGradeId("");setSubjectId("");setBookId("");setUnitId("");setLessonId("");}
    catch(error){setStatus(error instanceof Error?error.message:"تعذر استيراد الملف.");}
    finally{if(importRef.current)importRef.current.value="";}
  }

  const path=[system?.title,grade?.title,subject?.title,book?.title,unit?.title,lesson?.title].filter(Boolean);
  return <main className="registry-page" dir="rtl">
    <header className="registry-header"><Link href="/dashboard" className="registry-brand"><Icon name="brand" size={23}/>راندَر <span>إدارة المحتوى</span></Link><nav><Link href="/curriculum"><Icon name="library" size={15}/> مكتبة الطالب</Link><Link href="/admin/ingest"><Icon name="upload" size={15}/> إدخال كتاب</Link><Link href="/admin/ocr-review"><Icon name="scan-search" size={15}/> مراجعة OCR</Link><Link href="/admin/lesson-factory"><Icon name="sparkles" size={15}/> مصنع الدروس</Link></nav></header>
    <section className="registry-hero"><span>بنية المناهج · إدارة المصادر</span><h1>مدير مكتبة المناهج والكتب</h1><p>أنشئ شجرة المناهج والصفوف والمواد والكتب والوحدات والدروس، واربط الكتب بملفات PDF المحلية وحدد صفحات مصادر الدروس.</p></section>
    <section className="registry-stats">{[["المناهج",stats.systems],["الصفوف",stats.grades],["المواد",stats.subjects],["الكتب",stats.books],["الوحدات",stats.units],["الدروس",stats.lessons]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</section>
    <section className="registry-toolbar"><div><strong>الفهرس المحلي</strong><small>الحفظ على هذا المتصفح فقط — صدّر نسخة احتياطية عند الحاجة.</small></div><div><input ref={importRef} type="file" accept="application/json,.json" hidden onChange={e=>void importJson(e.target.files?.[0])}/><button type="button" onClick={()=>importRef.current?.click()}><Icon name="upload" size={15}/> استيراد JSON</button>{recoveryAvailable&&<><button type="button" onClick={exportRecovery}><Icon name="download" size={15}/> تنزيل نسخة الاسترداد</button><button type="button" onClick={removeRecoveryCopy}><Icon name="trash" size={14}/> حذف نسخة الاسترداد</button></>}<button type="button" onClick={exportJson} disabled={!registry.systems.length}><Icon name="download" size={15}/> تصدير نسخة</button><button type="button" className="registry-primary" onClick={addSystem}><Icon name="plus" size={15}/> إضافة منهج</button></div></section>
    <section className="registry-workspace">
      <HierarchyColumn title="المناهج" items={registry.systems.map(x=>({id:x.id,title:x.title}))} selectedId={systemId} onSelect={id=>{setSystemId(id);setGradeId("");setSubjectId("");setBookId("");setUnitId("");setLessonId("");}} onAdd={addSystem} onRename={()=>renameSelected("system")} onDelete={()=>deleteSelected("system")} addLabel="منهج"/>
      <HierarchyColumn title="الصفوف" items={system?.grades.map(x=>({id:x.id,title:x.title}))??[]} selectedId={gradeId} onSelect={id=>{setGradeId(id);setSubjectId("");setBookId("");setUnitId("");setLessonId("");}} onAdd={addGrade} onRename={()=>renameSelected("grade")} onDelete={()=>deleteSelected("grade")} addLabel="صف" disabled={!system}/>
      <HierarchyColumn title="المواد" items={grade?.subjects.map(x=>({id:x.id,title:x.title}))??[]} selectedId={subjectId} onSelect={id=>{setSubjectId(id);setBookId("");setUnitId("");setLessonId("");}} onAdd={addSubject} onRename={()=>renameSelected("subject")} onDelete={()=>deleteSelected("subject")} addLabel="مادة" disabled={!grade}/>
      <HierarchyColumn title="الكتب" items={subject?.books.map(x=>({id:x.id,title:x.title}))??[]} selectedId={bookId} onSelect={id=>{setBookId(id);setUnitId("");setLessonId("");}} onAdd={addBook} onRename={()=>renameSelected("book")} onDelete={()=>deleteSelected("book")} addLabel="كتاب" disabled={!subject}/>
      <HierarchyColumn title="الوحدات" items={book?.units.map(x=>({id:x.id,title:x.title}))??[]} selectedId={unitId} onSelect={id=>{setUnitId(id);setLessonId("");}} onAdd={addUnit} onRename={()=>renameSelected("unit")} onDelete={()=>deleteSelected("unit")} addLabel="وحدة" disabled={!book}/>
      <HierarchyColumn title="الدروس" items={unit?.lessons.map(x=>({id:x.id,title:x.title}))??[]} selectedId={lessonId} onSelect={setLessonId} onAdd={addLesson} onRename={()=>renameSelected("lesson")} onDelete={()=>deleteSelected("lesson")} addLabel="درس" disabled={!unit}/>
    </section>
    {book&&<section className="registry-detail registry-book-detail"><div><span className="registry-detail-kicker">إعدادات الكتاب المحدد</span><h2>{book.title}</h2><p>اربط نسخة PDF الموجودة على هذا الجهاز، وسجّل الطبعة واللغة وحالة حقوق الاستخدام قبل إتاحته للمحتوى التعليمي.</p></div><label>ملف PDF المصدر<select value={book.sourceDocumentId??""} onChange={e=>updateBookSource(e.target.value)}><option value="">لا يوجد ملف مرتبط</option>{pdfs.map(pdf=><option key={pdf.id} value={pdf.id}>{pdf.name} · {pdf.pageCount} صفحة</option>)}</select></label><label>نوع الكتاب<select value={book.role} onChange={e=>updateBookMetadata({role:e.target.value as RegistryBook["role"]})}><option value="student">كتاب الطالب</option><option value="activity">كتاب النشاط</option><option value="workbook">كتاب التمارين</option><option value="reference">مصدر إضافي</option></select></label><label>الطبعة<input value={book.editionLabel} onChange={e=>updateBookMetadata({editionLabel:e.target.value})} /></label><label>لغة الكتاب<input value={book.language} onChange={e=>updateBookMetadata({language:e.target.value})} /></label><label>حالة الحقوق<select value={book.rightsStatus} onChange={e=>updateBookMetadata({rightsStatus:e.target.value as RegistryBook["rightsStatus"]})}><option value="pending">بانتظار التحقق</option><option value="approved">مصرّح بالاستخدام</option><option value="restricted">مقيّد الاستخدام</option></select></label><small>تغيير الارتباط لا يحذف أي ملف. ملفات PDF مخزنة في مساحة المتصفح ولا تنتقل تلقائياً مع تصدير JSON. حالة «مصرّح» تحتاج تحققاً بشرياً ولا تمنح حق نشر تلقائياً.</small></section>}
    {lesson&&<section className="registry-detail lesson-detail"><div><span className="registry-detail-kicker">مراجعة مصدر الدرس</span><h2>{lesson.title}</h2><p>صفحات PDF الفعلية: {lesson.sourceStartPage?lesson.sourceStartPage+(lesson.sourceEndPage&&lesson.sourceEndPage!==lesson.sourceStartPage?"–"+lesson.sourceEndPage:""):"لم تحدد"} · لا يعتمد الدرس تلقائياً قبل المراجعة.</p></div><label>حالة المراجعة<select value={lesson.reviewStatus} onChange={e=>updateLessonStatus(e.target.value as RegistryLesson["reviewStatus"])}><option value="pending">بانتظار المراجعة</option><option value="reviewed">تمت المراجعة</option><option value="approved">معتمد من المعلم</option></select></label></section>}
    <footer className="registry-footer"><div><Icon name="shield-check" size={16}/><span>{status}</span></div><span>{path.join(" / ")||"لم يتم تحديد مسار بعد"}</span></footer>
    <p className="registry-disclaimer">هذا مدير فهرسة محلي في المرحلة الحالية. لا يرفع الكتب إلى خادم، ولا يثبت حقوق نشرها، ولا ينشر المحتوى للطلاب تلقائياً. راجع أرقام الصفحات وحالة الحقوق قبل اعتماد أي مصدر.</p>
  </main>;
}
