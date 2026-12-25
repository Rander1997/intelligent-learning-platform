"use client";

import Link from "next/link";
import { useState } from "react";
import { buildLessonDraft, type GeneratedLessonDraft } from "@/lib/lesson-factory";
import "./factory.css";

export default function LessonFactoryPage() {
  const [studentJson, setStudentJson] = useState("");
  const [activityJson, setActivityJson] = useState("");
  const [output, setOutput] = useState("");
  const [draft, setDraft] = useState<GeneratedLessonDraft | null>(null);
  const [decisions, setDecisions] = useState<Record<string, "confirmed" | "rejected">>({});
  const [error, setError] = useState("");
  function generate() {
    setError("");
    setOutput("");
    setDraft(null);
    setDecisions({});
    try {
      const student = JSON.parse(studentJson);
      const activity = activityJson.trim() ? JSON.parse(activityJson) : undefined;
      const nextDraft = buildLessonDraft(student, activity);
      setDraft(nextDraft);
      setOutput(JSON.stringify({ ...nextDraft, teacherDecisions: {} }, null, 2));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إنشاء المسودة. تحقق من ملفات JSON.");
    }
  }
  function recordDecision(exerciseId: string, decision: "confirmed" | "rejected") {
    if (!draft) return;
    const next = { ...decisions, [exerciseId]: decision };
    setDecisions(next);
    setOutput(JSON.stringify({ ...draft, teacherDecisions: next }, null, 2));
  }
  function download() {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output], { type: "application/json;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lesson-draft.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="factory-page" dir="rtl">
    <header><Link href="/">راندَر · منصة التعلّم الذكي</Link><Link href="/admin/ingest">العودة إلى إدخال الكتب ←</Link></header>
    <section className="factory-intro"><span>مصنع الدروس · نموذج أولي عامل</span><h1>إنشاء مسودة درس من مصادر الكتاب</h1><p>أدخل ملف JSON الناتج من شاشة تحليل PDF. يحافظ المصنع على نصوص الصفحات ومراجعها، ويفصل كتاب الطالب عن كتاب النشاط.</p></section>
    <section className="factory-notice"><strong>مهم: هذه مرحلة تنظيم واستخراج، وليست مولداً لشرح مختلق.</strong><p>لن يضيف النظام قواعد أو أمثلة أو إجابات غير موجودة في صفحات المصدر. يجب أن تكون حالة مراجعة الملف reviewed حتى يقبلها المصنع.</p></section>
    <section className="factory-grid">
      <label>ملف كتاب الطالب (JSON)<textarea value={studentJson} onChange={e=>setStudentJson(e.target.value)} placeholder="الصق هنا محتوى ملف استخراج كتاب الطالب..." /></label>
      <label>ملف كتاب النشاط / التمارين (اختياري)<textarea value={activityJson} onChange={e=>setActivityJson(e.target.value)} placeholder="الصق هنا محتوى ملف استخراج كتاب النشاط..." /></label>
    </section>
    <div className="factory-actions"><button onClick={generate}>إنشاء مسودة الدرس</button><button className="secondary" onClick={download} disabled={!output}>تنزيل JSON</button></div>
    {error && <p className="factory-error">{error}</p>}
    {draft && draft.exerciseAlignment.length > 0 && <section className="factory-output"><h2>مراجعة اقتراحات ربط التمارين</h2><p>كل نتيجة أدناه اقتراح نصي أولي. التأكيد أو الرفض قرار يدوي منك، ويُضمّن في ملف JSON عند تنزيله.</p>{draft.exerciseAlignment.map((item) => <article key={item.exerciseId} style={{ border: "1px solid #d7dce2", borderRadius: 12, padding: 14, margin: "12px 0" }}><strong>{item.exerciseId}</strong><p>{item.rationale}</p><p>درجة التداخل النصي: {item.confidence}% · الحالة: {item.status === "suggested" ? "اقتراح للمراجعة" : "غير مرتبط"}</p><p>صفحة التمرين: {item.exerciseCitations.map((citation) => citation.pageNumber).join("، ") || "—"} · صفحات الدرس المرشح: {item.matchedCitations.map((citation) => citation.pageNumber).join("، ") || "—"}</p><p>قرار المعلم: {decisions[item.exerciseId] === "confirmed" ? "مؤكد" : decisions[item.exerciseId] === "rejected" ? "مرفوض" : "لم يُراجع بعد"}</p><div className="factory-actions"><button onClick={() => recordDecision(item.exerciseId, "confirmed")} disabled={item.status !== "suggested"}>تأكيد الربط</button><button className="secondary" onClick={() => recordDecision(item.exerciseId, "rejected")}>رفض الاقتراح</button></div></article>)}</section>}
    {output && <section className="factory-output"><h2>المسودة الناتجة</h2><pre>{output}</pre></section>}
    <footer>المسودات محلية داخل المتصفح في هذه النسخة. لا يتم رفع الكتب إلى الخادم أو حفظها في حساب بعد إغلاق الصفحة.</footer>
  </main>;
}
