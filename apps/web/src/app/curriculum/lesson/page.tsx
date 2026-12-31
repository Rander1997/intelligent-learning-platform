"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadPublishedLessonWithCache } from "@/lib/official-curriculum-cache";
import "./lesson.css";

type Evidence = { id: string; pageNumber: number; text: string };
type LessonSection = { type?: string; title?: string; content?: string; sourceSpanIds?: string[] };
type Question = {
  id?: string;
  type?: string;
  prompt: string;
  choices?: Array<{ text: string }>;
  correctAnswer: string;
  explanation: string;
  sourceSpanIds?: string[];
};
type ActivityLessonLink = {
  id: string;
  bookTitle: string;
  lessonTitle: string;
  pageNumbers: number[];
  contentPath: string;
  reviewerNote?: string;
  reviewedAt?: string;
};

type LessonArtifact = {
  status?: "published" | "reviewed" | "ready-for-review";
  lessonTitle: string;
  bookTitle: string;
  subject: string;
  grade: string;
  learningObjectives: Array<{ text: string; sourceSpanIds?: string[] }>;
  sections: LessonSection[];
  keyPoints: Array<{ text: string; sourceSpanIds?: string[] }>;
  summary: { short: string; detailed: string; sourceSpanIds?: string[] };
  workedExamples: Array<{ title?: string; problem?: string; steps?: string[]; answer?: string; sourceSpanIds?: string[] }>;
  questions: Question[];
  exercises: Array<{ instruction: string; expectedAnswer?: string; sourceSpanIds?: string[] }>;
  visualLessons: Array<{ title: string; description?: string; steps?: Array<{ caption: string; elements?: Array<{ label?: string; relation?: string }>; sourceSpanIds?: string[] }>; sourceSpanIds?: string[] }>;
  sourceEvidence: Evidence[];
  activityLinks?: ActivityLessonLink[];
};

export default function PublishedCurriculumLessonPage() {
  const [artifact, setArtifact] = useState<LessonArtifact | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadedFromCache, setLoadedFromCache] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [activityArtifacts, setActivityArtifacts] = useState<Array<{ link: ActivityLessonLink; artifact: LessonArtifact }>>([]);

  useEffect(() => {
    const path = new URLSearchParams(window.location.search).get("path") || "";
    if (!path.startsWith("curricula/books/") || path.includes("..") || path.includes("\\") || !path.endsWith(".json")) {
      setError("مسار محتوى الدرس غير صالح.");
      setLoading(false);
      return;
    }
    const basePath = window.location.pathname.startsWith("/intelligent-learning-platform/")
      ? "/intelligent-learning-platform" : "";
    void (async () => {
      try {
        const loaded = await loadPublishedLessonWithCache(path, { basePath });
        const value = loaded.payload as LessonArtifact;
        if (!value || value.status !== "published" || !Array.isArray(value.questions) || !Array.isArray(value.sections)) {
          throw new Error("ملف الدرس المنشور لا يطابق المخطط المطلوب.");
        }
        setArtifact(value);
        setLoadedFromCache(loaded.fromCache);
        const links = Array.isArray(value.activityLinks) ? value.activityLinks.filter((link) =>
          typeof link?.contentPath === "string" &&
          link.contentPath.startsWith("curricula/books/") &&
          link.contentPath.endsWith(".json") &&
          !link.contentPath.includes("..") &&
          !link.contentPath.includes("\\")
        ) : [];
        const related = await Promise.all(links.map(async (link) => {
          try {
            const result = await loadPublishedLessonWithCache(link.contentPath, { basePath });
            const relatedArtifact = result.payload as LessonArtifact;
            if (relatedArtifact?.status !== "published" ||
                !Array.isArray(relatedArtifact.exercises) ||
                !Array.isArray(relatedArtifact.questions)) return null;
            return { link, artifact: relatedArtifact };
          } catch {
            return null;
          }
        }));
        setActivityArtifacts(related.filter((item): item is { link: ActivityLessonLink; artifact: LessonArtifact } => item !== null));
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "تعذر تحميل الدرس.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const sourcePages = (ids?: string[]) => {
    const selected = new Set(ids ?? []);
    return [...new Set((artifact?.sourceEvidence ?? []).filter((item) => selected.has(item.id)).map((item) => item.pageNumber))]
      .sort((a, b) => a - b);
  };
  const citations = (ids?: string[]) => {
    const pages = sourcePages(ids);
    return pages.length ? <small className="lesson-citation">المصدر: صفحة {pages.join("، ")}</small> : null;
  };

  return (
    <main className="published-lesson" dir="rtl">
      <header className="published-lesson-header">
        <Link href="/curriculum" className="lesson-back">العودة إلى المناهج</Link>
        <span>Rander · الدرس المنشور {loadedFromCache && <small className="lesson-offline-badge">محفوظ على هذا الجهاز</small>}</span>
      </header>
      {loading ? <p className="lesson-state">جارٍ تحميل الدرس...</p> : error ? <section className="lesson-state lesson-error">{error}</section> : artifact ? (
        <article className="lesson-paper">
          <div className="lesson-eyebrow">{artifact.bookTitle} · {artifact.subject} · {artifact.grade}</div>
          <h1>{artifact.lessonTitle}</h1>
          <section className="lesson-section lesson-objectives">
            <h2>أهداف التعلم</h2>
            <ul>{artifact.learningObjectives.map((item, index) => <li key={index}>{item.text}</li>)}</ul>
          </section>
          {artifact.sections.map((section, index) => (
            <section className="lesson-section" key={index}>
              <h2>{section.title || "شرح الدرس"}</h2>
              <p>{section.content}</p>
              {citations(section.sourceSpanIds)}
            </section>
          ))}
          <section className="lesson-section">
            <h2>النقاط الرئيسة</h2>
            <ul>{artifact.keyPoints.map((item, index) => <li key={index}>{item.text} {citations(item.sourceSpanIds)}</li>)}</ul>
          </section>
          <section className="lesson-section lesson-summary">
            <h2>ملخص الدرس</h2>
            <p className="lesson-summary-short">{artifact.summary.short}</p>
            <p>{artifact.summary.detailed}</p>
            {citations(artifact.summary.sourceSpanIds)}
          </section>
          {artifact.workedExamples.length > 0 && <section className="lesson-section">
            <h2>أمثلة محلولة</h2>
            {artifact.workedExamples.map((item, index) => (
              <div className="lesson-example" key={index}>
                <h3>{item.title || "مثال"}</h3>
                {item.problem && <p>{item.problem}</p>}
                {item.steps && <ol>{item.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol>}
                {item.answer && <p><strong>الإجابة:</strong> {item.answer}</p>}
                {citations(item.sourceSpanIds)}
              </div>
            ))}
          </section>}
          {artifact.visualLessons.length > 0 && <section className="lesson-section">
            <h2>شرح بصري متدرج</h2>
            {artifact.visualLessons.map((visual, index) => (
              <div className="lesson-visual" key={index}>
                <h3>{visual.title}</h3><p>{visual.description}</p>
                <ol>{(visual.steps || []).map((step, stepIndex) => (
                  <li key={stepIndex}><b>{step.caption}</b>
                    {step.elements?.map((element, elementIndex) => <span className="lesson-visual-chip" key={elementIndex}>{element.label}{element.relation ? " · " + element.relation : ""}</span>)}
                    {citations(step.sourceSpanIds)}
                  </li>
                ))}</ol>
                {citations(visual.sourceSpanIds)}
              </div>
            ))}
          </section>}
          <section className="lesson-section">
            <h2>اختبر فهمك</h2>
            {artifact.questions.map((question, index) => {
              const key = question.id || String(index);
              const show = !!revealed[key];
              return <div className="lesson-question" key={key}>
                <h3>{index + 1}. {question.prompt}</h3>
                {question.choices?.map((choice, choiceIndex) => <p className="lesson-choice" key={choiceIndex}>{String.fromCharCode(65 + choiceIndex)}. {choice.text}</p>)}
                <button type="button" className="lesson-reveal" onClick={() => setRevealed((current) => ({ ...current, [key]: !current[key] }))}>
                  {show ? "إخفاء الإجابة" : "اعرض الإجابة والتفسير"}
                </button>
                {show && <div className="lesson-answer"><strong>الإجابة الصحيحة:</strong> {question.correctAnswer}<p>{question.explanation}</p></div>}
                {citations(question.sourceSpanIds)}
              </div>;
            })}
          </section>
          {artifact.exercises.length > 0 && <section className="lesson-section">
            <h2>تمارين وتطبيقات</h2>
            {artifact.exercises.map((exercise, index) => {
              const key = "exercise-" + index;
              const show = !!revealed[key];
              return <div className="lesson-example" key={key}>
                <h3>التمرين {index + 1}</h3><p>{exercise.instruction}</p>
                <button type="button" className="lesson-reveal" onClick={() => setRevealed((current) => ({ ...current, [key]: !current[key] }))}>{show ? "إخفاء الإجابة المقترحة" : "عرض الإجابة المقترحة"}</button>
                {show && <p className="lesson-answer">{exercise.expectedAnswer}</p>}
                {citations(exercise.sourceSpanIds)}
              </div>;
            })}
          </section>}
          {activityArtifacts.length > 0 && <section className="lesson-section lesson-activity-book">
            <h2>تمارين مرتبطة من كتاب النشاط</h2>
            <p>هذه الأنشطة مرتبطة يدوياً بموضوع الدرس، بعد مراجعة نص المصدر في كتاب الطالب وكتاب النشاط.</p>
            {activityArtifacts.map(({ link, artifact: activity }, linkIndex) => (
              <section className="lesson-activity-link" key={link.id}>
                <h3>{link.bookTitle} · {link.lessonTitle}</h3>
                {link.pageNumbers?.length > 0 && <small>صفحات كتاب النشاط: {link.pageNumbers.join("، ")}</small>}
                {activity.sections.slice(0, 3).map((section, sectionIndex) => (
                  <div key={sectionIndex}>
                    <h4>{section.title || "نشاط مرتبط"}</h4>
                    <p>{section.content}</p>
                  </div>
                ))}
                {activity.exercises.map((exercise, exerciseIndex) => {
                  const key = "activity-" + linkIndex + "-" + exerciseIndex;
                  const show = !!revealed[key];
                  return <div className="lesson-example" key={key}>
                    <h4>تمرين {exerciseIndex + 1}</h4>
                    <p>{exercise.instruction}</p>
                    <button type="button" className="lesson-reveal" onClick={() => setRevealed((current) => ({ ...current, [key]: !current[key] }))}>
                      {show ? "إخفاء الإجابة المقترحة" : "عرض الإجابة المقترحة"}
                    </button>
                    {show && <p className="lesson-answer">{exercise.expectedAnswer}</p>}
                  </div>;
                })}
                {activity.questions.map((question, questionIndex) => {
                  const key = "activity-question-" + linkIndex + "-" + questionIndex;
                  const show = !!revealed[key];
                  return <div className="lesson-question" key={key}>
                    <h4>{questionIndex + 1}. {question.prompt}</h4>
                    {question.choices?.map((choice, choiceIndex) => <p className="lesson-choice" key={choiceIndex}>{String.fromCharCode(65 + choiceIndex)}. {choice.text}</p>)}
                    <button type="button" className="lesson-reveal" onClick={() => setRevealed((current) => ({ ...current, [key]: !current[key] }))}>
                      {show ? "إخفاء الإجابة" : "اعرض الإجابة والتفسير"}
                    </button>
                    {show && <div className="lesson-answer"><strong>الإجابة الصحيحة:</strong> {question.correctAnswer}<p>{question.explanation}</p></div>}
                  </div>;
                })}
              </section>
            ))}
          </section>}
          <footer className="lesson-footer">تم إعداد هذا المحتوى من المنهج الرسمي المعتمد مع الاحتفاظ بمراجع صفحات المصدر.</footer>
        </article>
      ) : null}
    </main>
  );
}