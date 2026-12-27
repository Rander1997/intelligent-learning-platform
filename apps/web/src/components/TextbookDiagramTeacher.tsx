"use client";

import { useMemo, useState } from "react";
import {
  getDiagramTeachingStepState,
  type CompiledDiagramTeaching,
  type CompiledDiagramMark,
} from "../lib/textbook-diagram-teaching-engine";
import styles from "./TextbookDiagramTeacher.module.css";

type LessonExplanation = { id: string; title?: string; body?: string };
type Props = {
  diagram: CompiledDiagramTeaching;
  lessonBlocks: LessonExplanation[];
  /** URL must come from the trusted official-textbook asset resolver. */
  sourcePageImageUrl?: string;
};

const stepTitles: Record<string, string> = {
  overview: "الصورة الكاملة",
  "part-focus": "نتعرّف على جزء",
  relationship: "نفهم العلاقة",
  reconstruction: "نعيد بناء الرسم",
  "active-recall": "اختبر ذاكرتك",
};

function renderMark(mark: CompiledDiagramMark, focused: Set<string>) {
  if (mark.kind === "region") {
    const isFocused = focused.has(mark.nodeId);
    return (
      <polygon
        key={mark.id}
        points={mark.points.map((point) => point.x + "," + point.y).join(" ")}
        className={isFocused ? styles.focusedRegion : styles.region}
        aria-label={mark.label}
      />
    );
  }
  if (mark.kind === "connector") {
    return (
      <line
        key={mark.id}
        x1={mark.from.x}
        y1={mark.from.y}
        x2={mark.to.x}
        y2={mark.to.y}
        className={styles.connector}
        markerEnd="url(#diagram-arrow)"
      />
    );
  }
  return (
    <text key={mark.id} x={mark.at.x} y={mark.at.y} className={styles.diagramLabel} fontSize={0.025}
      textAnchor="middle" dominantBaseline="middle">
      {mark.text}
    </text>
  );
}

/** A safe, source-grounded student-facing diagram teaching player. */
export default function TextbookDiagramTeacher({ diagram, lessonBlocks, sourcePageImageUrl }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const state = useMemo(
    () => getDiagramTeachingStepState(diagram, stepIndex),
    [diagram, stepIndex],
  );
  if (diagram.issues.length || !state) {
    return <section className={styles.unavailable} role="status">لا يمكن عرض هذا الرسم قبل استكمال التحقق من مصدره.</section>;
  }
  const explanationMap = new Map(lessonBlocks.map((block) => [block.id, block] as const));
  const explanations = state.step.explanationBlockIds
    .map((id) => explanationMap.get(id))
    .filter((block): block is LessonExplanation => Boolean(block));
  const focused = new Set(state.focusedNodeIds);
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= diagram.steps.length - 1;

  return (
    <section className={styles.root} dir="rtl" aria-label="درس الرسم من الكتاب">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>تعلّم من رسم المنهج</p>
          <h2>{diagram.title}</h2>
          <p className={styles.source}>المصدر: صفحة {diagram.pageNumber}</p>
        </div>
        <div className={styles.counter}>{stepIndex + 1} / {diagram.steps.length}</div>
      </header>

      <div className={styles.stage} aria-label="الرسم التعليمي">
        <svg viewBox="0 0 1 1" style={{ aspectRatio: String(diagram.pageAspectRatio) }} role="img" aria-label={diagram.title} preserveAspectRatio="none">
          <defs>
            <marker id="diagram-arrow" markerWidth="0.025" markerHeight="0.025" refX="0.018" refY="0.0125" orient="auto">
              <path d="M 0 0 L 0.025 0.0125 L 0 0.025 z" className={styles.arrowHead} />
            </marker>
          </defs>
          {sourcePageImageUrl ? (
            <image href={sourcePageImageUrl} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
          ) : <rect x="0" y="0" width="1" height="1" className={styles.canvas} />}
          <g>{state.visibleMarks.map((mark) => renderMark(mark, focused))}</g>
        </svg>
        {state.step.kind === "active-recall" && (
          <div className={styles.recallPrompt}>حاول تسمية الأجزاء وتحديد مواقعها قبل إظهار الإجابة.</div>
        )}
      </div>

      <div className={styles.stepHeader}>
        <span className={styles.stepType}>{stepTitles[state.step.kind]}</span>
        <span className={styles.stepNumber}>الخطوة {stepIndex + 1}</span>
      </div>
      <div className={styles.explanations}>
        {explanations.length ? explanations.map((block) => (
          <article key={block.id} className={styles.explanation}>
            {block.title && <h3>{block.title}</h3>}
            {block.body && <p>{block.body}</p>}
          </article>
        )) : (
          <p className={styles.missingExplanation}>لم تُربط بهذه الخطوة كتلة شرح نصية من الدرس بعد.</p>
        )}
      </div>

      <nav className={styles.controls} aria-label="التنقل بين خطوات الرسم">
        <button type="button" onClick={() => setStepIndex((value) => Math.max(0, value - 1))} disabled={isFirst}>
          السابق
        </button>
        <button type="button" onClick={() => setStepIndex(0)} disabled={isFirst}>إعادة الدرس</button>
        <button type="button" onClick={() => setStepIndex((value) => Math.min(diagram.steps.length - 1, value + 1))} disabled={isLast}>
          التالي
        </button>
      </nav>
    </section>
  );
}
