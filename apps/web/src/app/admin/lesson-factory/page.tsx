"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../../../components/icon";
import { compileLessonPresentation, inspectLessonPresentation } from "@/lib/lesson-presentation-engine";
import LessonPresentationEditor from "../../../components/LessonPresentationEditor";
import {
  buildLessonDraft, convertGeneratedDraftToUniversalLesson, inspectDraftQuality,
  validateGeneratedLessonDraft, type GeneratedLessonDraft,
} from "@/lib/lesson-factory";
import {
  approveLesson, createLessonLifecycle, publishLesson, returnLessonToDraft,
  submitLessonForReview, validateLessonLifecycle, type LessonLifecycleRecord,
} from "@/lib/lesson-lifecycle";
import "./factory.css";

const STORAGE_KEY = "rander.lesson-factory.review.v1";
const LIFECYCLE_KEY = "rander.lesson-factory.lifecycle.v1";
type TeacherDecision = "confirmed" | "rejected";
type SavedReview = {
  version: 1;
  savedAt: string;
  draft: GeneratedLessonDraft;
  decisions: Record<string, TeacherDecision>;
};
function isTeacherDecision(value: unknown): value is TeacherDecision {
  return value === "confirmed" || value === "rejected";
}
function eventInput(actor: string, note?: string) {
  return { actor, at: new Date().toISOString(), eventId: crypto.randomUUID(), ...(note?.trim() ? { note } : {}) };
}
const lifecycleLabels: Record<string, string> = {
  draft: "مسودة", "needs-review": "بانتظار مراجعة المعلم", approved: "معتمد", published: "منشور",
};

export default function LessonFactoryPage() {
  const [studentJson, setStudentJson] = useState("");
  const [activityJson, setActivityJson] = useState("");
  const [output, setOutput] = useState("");
  const [draft, setDraft] = useState<GeneratedLessonDraft | null>(null);
  const [decisions, setDecisions] = useState<Record<string, TeacherDecision>>({});
  const [lifecycle, setLifecycle] = useState<LessonLifecycleRecord | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [language, setLanguage] = useState("ar");
  const [objectivesText, setObjectivesText] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [error, setError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [storageMessage, setStorageMessage] = useState("جارٍ فحص الحفظ المحلي…");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedReview>;
        if (saved.version === 1 && validateGeneratedLessonDraft(saved.draft)) {
          const knownExerciseIds = new Set(saved.draft.exerciseItems.map((item) => item.id));
          const validDecisions = Object.fromEntries(
            Object.entries(saved.decisions ?? {}).filter((entry): entry is [string, TeacherDecision] =>
              knownExerciseIds.has(entry[0]) && isTeacherDecision(entry[1])),
          );
          setDraft(saved.draft);
          setDecisions(validDecisions);
          setOutput(JSON.stringify({ ...saved.draft, teacherDecisions: validDecisions }, null, 2));
        } else {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }
      const savedLifecycle = window.localStorage.getItem(LIFECYCLE_KEY);
      if (savedLifecycle) {
        const parsed: unknown = JSON.parse(savedLifecycle);
        if (validateLessonLifecycle(parsed)) setLifecycle(parsed);
        else window.localStorage.removeItem(LIFECYCLE_KEY);
      }
      setStorageMessage("تُحفظ المسودة وسجل المراجعة محلياً على هذا الجهاز.");
    } catch {
      setStorageMessage("تعذر قراءة الحفظ المحلي؛ يمكنك متابعة العمل وتنزيل JSON.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      if (draft) {
        const saved: SavedReview = { version: 1, savedAt: new Date().toISOString(), draft, decisions };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      }
      if (lifecycle) window.localStorage.setItem(LIFECYCLE_KEY, JSON.stringify(lifecycle));
      else window.localStorage.removeItem(LIFECYCLE_KEY);
      setStorageMessage("حُفظت المسودة وسجل دورة الاعتماد محلياً على هذا الجهاز.");
    } catch {
      setStorageMessage("تعذر الحفظ المحلي؛ نزّل ملف JSON للاحتفاظ بنسخة.");
    }
  }, [storageReady, draft, decisions, lifecycle]);

  function generate() {
    setError("");
    setOutput("");
    setDraft(null);
    setDecisions({});
    setLifecycle(null);
    try {
      const student = JSON.parse(studentJson);
      const activity = activityJson.trim() ? JSON.parse(activityJson) : undefined;
      const nextDraft = buildLessonDraft(student, activity);
      if (!validateGeneratedLessonDraft(nextDraft)) {
        throw new Error("تعذر اعتماد بنية المسودة الناتجة؛ تحقق من بيانات المصدر.");
      }
      setDraft(nextDraft);
      setOutput(JSON.stringify({ ...nextDraft, teacherDecisions: {} }, null, 2));
      const lesson = convertGeneratedDraftToUniversalLesson(nextDraft, {
        subjectId: subjectId.trim() || nextDraft.metadata.subject?.trim() || "unclassified",
        language,
        learningObjectives: objectivesText.split("\n").filter((item) => item.trim()),
      });
      setLifecycle(createLessonLifecycle(lesson, eventInput(teacherName.trim() || "منشئ المسودة", "إنشاء أولي من مصنع الدروس")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إنشاء المسودة. تحقق من ملفات JSON.");
    }
  }

  const qualityIssues = draft ? inspectDraftQuality(draft) : [];
  function recordDecision(exerciseId: string, decision: TeacherDecision) {
    if (!draft || !draft.exerciseItems.some((item) => item.id === exerciseId)) return;
    const next = { ...decisions, [exerciseId]: decision };
    setDecisions(next);
    setOutput(JSON.stringify({ ...draft, teacherDecisions: next }, null, 2));
  }
  function runTransition(action: "submit" | "approve" | "publish" | "return") {
    if (!lifecycle) return;
    const actor = teacherName.trim();
    if (!actor) { setError("أدخل اسم المعلم أو مراجع المحتوى قبل تنفيذ قرار المراجعة."); return; }
    setError("");
    try {
      if (action === "submit" && lifecycle.lesson.presentation) {
        const presentationIssues = [
          ...inspectLessonPresentation(lifecycle.lesson, lifecycle.lesson.presentation),
          ...compileLessonPresentation(lifecycle.lesson, lifecycle.lesson.presentation).issues,
        ];
        if (presentationIssues.length) {
          setError("لا يمكن إرسال العرض للمراجعة قبل إصلاحه: " + presentationIssues[0].message);
          return;
        }
      }
      const input = eventInput(actor, reviewNote);
      const next = action === "submit" ? submitLessonForReview(lifecycle, input)
        : action === "approve" ? approveLesson(lifecycle, input)
        : action === "publish" ? publishLesson(lifecycle, input)
        : returnLessonToDraft(lifecycle, input);
      setLifecycle(next);
      setOutput(JSON.stringify({ ...draft, universalLesson: next.lesson, lifecycle: next }, null, 2));
      setReviewNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تنفيذ انتقال حالة الدرس.");
    }
  }
  function saveLessonPresentation(presentation: NonNullable<LessonLifecycleRecord["lesson"]["presentation"]>) {
    if (!lifecycle || lifecycle.lesson.status !== "draft") return;
    const next = { ...lifecycle, lesson: { ...lifecycle.lesson, presentation } };
    setLifecycle(next);
    setOutput(JSON.stringify({ ...draft, universalLesson: next.lesson, lifecycle: next }, null, 2));
  }
  function download() {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output], { type: "application/json;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lesson-review-package.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <main className="factory-page" dir="rtl">
    <header><Link href="/">راندَر · منصة التعلّم الذكي</Link><Link href="/admin/ingest"><Icon name="arrow-left" size={14} /> العودة إلى إدخال الكتب</Link></header>
    <section className="factory-intro"><span>مصنع الدروس · مراجعة واعتماد</span><h1>إنشاء درس موثق من مصادر الكتاب</h1><p>ينظم النصوص المستخرجة إلى محتوى تعليمي قابل للمراجعة، مع الحفاظ على ارتباط كل فقرة وتمرين بصفحة المصدر.</p></section>
    <section className="factory-notice"><strong>لا ينشئ المصنع محتوى غير موجود في المصدر.</strong><p>يجب أن تكون ملفات الاستخراج مراجعة. لا تُنشر الدروس تلقائياً، ويظل قرار المعلم منفصلاً عن إنشاء المسودة.</p></section>
    <section className="factory-grid">
      <label>ملف كتاب الطالب (JSON)<textarea value={studentJson} onChange={e=>setStudentJson(e.target.value)} placeholder="الصق ملف استخراج كتاب الطالب..." /></label>
      <label>ملف كتاب النشاط / التمارين (اختياري)<textarea value={activityJson} onChange={e=>setActivityJson(e.target.value)} placeholder="الصق ملف استخراج كتاب النشاط..." /></label>
    </section>
    <section className="factory-review-fields">
      <label>معرّف المادة<input value={subjectId} onChange={e=>setSubjectId(e.target.value)} placeholder="مثال: english أو physics أو biology" /></label>
      <label>لغة الدرس<input value={language} onChange={e=>setLanguage(e.target.value)} placeholder="ar أو en" /></label>
      <label>الأهداف التعليمية (هدف في كل سطر)<textarea value={objectivesText} onChange={e=>setObjectivesText(e.target.value)} placeholder="اكتب أهدافاً قابلة للتحقق؛ لا تُنشأ تلقائياً من نص الكتاب." /></label>
      <label>اسم المعلم / المراجع<input value={teacherName} onChange={e=>setTeacherName(e.target.value)} placeholder="اسم الشخص الذي يتخذ قرار المراجعة" /></label>
    </section>
    <div className="factory-actions"><button onClick={generate}>إنشاء مسودة وربطها بدورة الاعتماد</button><button className="secondary" onClick={download} disabled={!output}>تنزيل حزمة الدرس</button></div>
    {error && <p className="factory-error" role="alert">{error}</p>}
    <p role="status" aria-live="polite" className="factory-storage-status">{storageMessage}</p>
    {draft && <section className="factory-quality" aria-live="polite">
      <div className="factory-quality-heading"><h2>فحص سلامة المسودة</h2><strong>{draft.sections.length} أقسام مصدر · {draft.exerciseItems.length} عناصر تمرين · {draft.exerciseAlignment.filter((item) => item.status === "suggested").length} اقتراحات ربط</strong></div>
      <p className="factory-quality-ok">اجتازت المسودة فحص البنية والروابط الداخلية. هذا لا يثبت صحة المحتوى؛ يلزم تدقيقه مع صفحات الكتاب.</p>
      {qualityIssues.length > 0 ? <ul>{qualityIssues.map((issue, index) => <li key={issue.code + "-" + (issue.pageNumber ?? index)} data-severity={issue.severity}>{issue.message}</li>)}</ul> : <p>لم تُكتشف إشارات جودة إضافية في البيانات المتاحة.</p>}
      <p className="factory-quality-footnote">التحذيرات إرشادية، ولا تُعد حكماً آلياً على صحة OCR أو صحة المعلومة.</p>
    </section>}
    {lifecycle && <section className="factory-lifecycle">
      <div className="factory-quality-heading"><h2>دورة اعتماد الدرس</h2><strong>{lifecycleLabels[lifecycle.lesson.status]} · الإصدار {lifecycle.version}</strong></div>
      <p>المادة: {lifecycle.lesson.curriculum.subjectTitle} · اللغة: {lifecycle.lesson.curriculum.language} · المصادر: {lifecycle.lesson.curriculum.textbookIds.length}</p>
      <p>الأهداف التعليمية: {lifecycle.lesson.learningObjectives.length} · كتل الدرس: {lifecycle.lesson.blocks.length}</p>
      <label>ملاحظة المراجع<textarea value={reviewNote} onChange={e=>setReviewNote(e.target.value)} placeholder="سبب الإرجاع أو ملاحظات الاعتماد (اختياري)" /></label>
      <div className="factory-actions">
        <button onClick={()=>runTransition("submit")} disabled={lifecycle.lesson.status!=="draft"}>إرسال للمراجعة</button>
        <button onClick={()=>runTransition("approve")} disabled={lifecycle.lesson.status!=="needs-review"}>اعتماد الدرس</button>
        <button onClick={()=>runTransition("publish")} disabled={lifecycle.lesson.status!=="approved"}>نشر الدرس</button>
        <button className="secondary" onClick={()=>runTransition("return")} disabled={!["needs-review","approved"].includes(lifecycle.lesson.status)}>إرجاع للمسودة</button>
      </div>
      {lifecycle.lesson.status === "draft" ? <section className="factory-presentation-editor">
        <div className="factory-quality-heading"><h2>استوديو عرض الشرح والرسوم</h2><strong>مسودة · لا تنشر تلقائياً</strong></div>
        <p>أنشئ المشاهد والرسوم والحركات واربط كل عنصر بكتلة من محتوى الدرس. تُحفظ التعديلات ضمن المسودة المحلية نفسها.</p>
        <LessonPresentationEditor lesson={lifecycle.lesson} presentation={lifecycle.lesson.presentation}
          onChange={saveLessonPresentation} />
      </section> : <p className="factory-quality-footnote">تعديل العرض متاح في حالة المسودة فقط. أعد الدرس إلى المسودة قبل إجراء تغييرات على عرض درس قيد المراجعة أو معتمد أو منشور.</p>}
      <h3>سجل المراجعة والإصدارات</h3>
      <ol className="factory-audit">{lifecycle.events.map((event)=><li key={event.id}><strong>{event.action}</strong><span>{event.actor} · {new Date(event.at).toLocaleString("ar")}</span><span>{event.from ?? "—"} ← {event.to} · الإصدار {event.version}</span>{event.note&&<p>{event.note}</p>}</li>)}</ol>
      <p className="factory-quality-footnote">هذا المسار يعمل حالياً بحفظ محلي على الجهاز، وهو نموذج سير عمل إداري وليس نظام صلاحيات موثقاً أو نشراً عاماً على الخادم.</p>
    </section>}
    {draft && draft.exerciseAlignment.length > 0 && <section className="factory-output"><h2>مراجعة اقتراحات ربط التمارين</h2><p>كل نتيجة اقتراح نصي أولي. التأكيد أو الرفض قرار يدوي يُضمّن في الحزمة المنزّلة.</p>{draft.exerciseAlignment.map((item) => <article key={item.exerciseId} style={{ border: "1px solid #d7dce2", borderRadius: 12, padding: 14, margin: "12px 0" }}><strong>{item.exerciseId}</strong><p>{draft.exerciseItems.find((exercise) => exercise.id === item.exerciseId)?.text}</p><p>{item.rationale}</p><p>درجة التداخل النصي: {item.confidence}% · الحالة: {item.status === "suggested" ? "اقتراح للمراجعة" : "غير مرتبط"}</p><p>صفحة التمرين: {item.exerciseCitations.map((citation) => citation.pageNumber).join("، ") || "—"} · صفحات الدرس المرشح: {item.matchedCitations.map((citation) => citation.pageNumber).join("، ") || "—"}</p><p>قرار المعلم: {decisions[item.exerciseId] === "confirmed" ? "مؤكد" : decisions[item.exerciseId] === "rejected" ? "مرفوض" : "لم يُراجع بعد"}</p><div className="factory-actions"><button onClick={() => recordDecision(item.exerciseId, "confirmed")} disabled={item.status !== "suggested"}>تأكيد الربط</button><button className="secondary" onClick={() => recordDecision(item.exerciseId, "rejected")}>رفض الاقتراح</button></div></article>)}</section>}
    {output && <section className="factory-output"><h2>حزمة الدرس</h2><pre>{output}</pre></section>}
    <footer>الحفظ الحالي محلي في المتصفح وعلى هذا الجهاز فقط؛ لا تُرفع الكتب أو المسودات إلى الخادم ولا تتزامن بين الأجهزة. نزّل حزمة الدرس للاحتفاظ بنسخة قابلة للنقل.</footer>
  </main>;
}
