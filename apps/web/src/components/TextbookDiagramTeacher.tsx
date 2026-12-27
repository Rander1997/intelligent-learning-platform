"use client";

import { useId, useMemo, useState } from "react";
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
  diagramRegion?: { x: number; y: number; width: number; height: number };
};

const stepTitles: Record<string, string> = {
  overview: "الصورة الكاملة",
  "part-focus": "نتعرّف على جزء",
  relationship: "نفهم العلاقة",
  reconstruction: "نعيد بناء الرسم",
  "active-recall": "اختبر ذاكرتك",
  "answer-review": "راجع الإجابة",
};

function renderMark(mark: CompiledDiagramMark, focused: Set<string>, markerId: string,
  selectedNodeId: string | null, onSelectNode: (nodeId: string) => void, interactive: boolean) {
  if (mark.kind === "region") {
    const isFocused = focused.has(mark.nodeId);
    return (
      <polygon
        key={mark.id}
        points={mark.points.map((point) => point.x + "," + point.y).join(" ")}
        className={selectedNodeId === mark.nodeId ? styles.selectedRegion : isFocused ? styles.focusedRegion : styles.region}
        aria-label={mark.label + "، اضغط لعرض الشرح"}
        role={interactive ? "button" : undefined}
        tabIndex={interactive ? 0 : -1}
        onClick={interactive ? () => onSelectNode(mark.nodeId) : undefined}
        onKeyDown={interactive ? (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelectNode(mark.nodeId);
          }
        } : undefined}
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
        markerEnd={`url(#${markerId})`}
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
export default function TextbookDiagramTeacher({ diagram, lessonBlocks, sourcePageImageUrl, diagramRegion }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const markerId = "diagram-arrow-" + useId().replace(/:/g, "");
  const activeStepIndex = Math.min(stepIndex, Math.max(0, diagram.steps.length - 1));
  const crop = diagramRegion ?? { x: 0, y: 0, width: 1, height: 1 };
  const state = useMemo(
    () => getDiagramTeachingStepState(diagram, activeStepIndex),
    [diagram, activeStepIndex],
  );
  if (diagram.issues.length || !state) {
    return <section className={styles.unavailable} role="status">لا يمكن عرض هذا الرسم قبل استكمال التحقق من مصدره.</section>;
  }
  const explanationMap = new Map(lessonBlocks.map((block) => [block.id, block] as const));
  const explanations = state.step.explanationBlockIds
    .map((id) => explanationMap.get(id))
    .filter((block): block is LessonExplanation => Boolean(block));
  const focused = new Set(state.focusedNodeIds);
  const interactive = state.step.kind !== "active-recall";
  const showSourceImage = Boolean(sourcePageImageUrl) && state.step.kind !== "reconstruction" && state.step.kind !== "active-recall";
  const selectedNode = interactive ? state.visibleMarks.find((mark) => mark.kind === "region" && mark.nodeId === selectedNodeId) : undefined;
  const selectedExplanations = selectedNode?.kind === "region"
    ? selectedNode.explanationBlockIds.map((id) => explanationMap.get(id)).filter((block): block is LessonExplanation => Boolean(block))
    : [];
  const isFirst = activeStepIndex <= 0;
  const isLast = activeStepIndex >= diagram.steps.length - 1;

  return (
    <section className={styles.root} dir="rtl" aria-label="درس الرسم من الكتاب">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>تعلّم من رسم المنهج</p>
          <h2>{diagram.title}</h2>
          <p className={styles.source}>المصدر: صفحة {diagram.pageNumber}</p>
        </div>
        <div className={styles.counter}>{activeStepIndex + 1} / {diagram.steps.length}</div>
      </header>

      <div className={styles.stage} aria-label="الرسم التعليمي">
        <svg viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`} style={{ aspectRatio: String(diagram.pageAspectRatio * crop.width / crop.height) }} role="group" aria-label={diagram.title} preserveAspectRatio="none">
          <defs>
            <marker id={markerId} markerUnits="userSpaceOnUse" markerWidth="0.025" markerHeight="0.025" refX="0.018" refY="0.0125" orient="auto">
              <path d="M 0 0 L 0.025 0.0125 L 0 0.025 z" className={styles.arrowHead} />
            </marker>
          </defs>
          {showSourceImage && sourcePageImageUrl ? (
            <image href={sourcePageImageUrl} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
          ) : <rect x="0" y="0" width="1" height="1" className={styles.canvas} />}
          <g>{state.visibleMarks.map((mark) => renderMark(mark, focused, markerId, selectedNodeId, setSelectedNodeId, interactive))}</g>
        </svg>
        {state.step.kind === "active-recall" && (
          <div className={styles.recallPrompt}>حاول تسمية الأجزاء وتحديد مواقعها قبل إظهار الإجابة.</div>
        )}
      </div>

      {selectedNode?.kind === "region" && (
        <aside className={styles.selectedExplanation} aria-live="polite">
          <h3>شرح الجزء: {selectedNode.label}</h3>
          {selectedExplanations.length ? selectedExplanations.map((block) => (
            <p key={block.id}>{block.body ?? block.title}</p>
          )) : <p>لا توجد كتلة شرح مرتبطة بهذا الجزء في الدرس.</p>}
        </aside>
      )}

      <div className={styles.stepHeader}>
        <span className={styles.stepType}>{stepTitles[state.step.kind]}</span>
        <span className={styles.stepNumber}>الخطوة {activeStepIndex + 1}</span>
      </div>
      <div className={styles.explanations}>
        {state.step.kind === "active-recall" ? (
          <p className={styles.missingExplanation}>حاول إعادة تسمية الأجزاء ورسم العلاقات من الذاكرة، ثم انتقل لمراجعة الإجابة.</p>
        ) : explanations.length ? explanations.map((block) => (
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
        <button type="button" onClick={() => setStepIndex((value) => Math.min(diagram.steps.length - 1, activeStepIndex + 1))} disabled={isLast}>
          التالي
        </button>
      </nav>
    </section>
  );
}
