"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import {
  compileLessonPresentation,
  getPresentationPlaybackState,
  type CompiledLessonPresentation,
  type CompiledPresentationScene,
  type LessonPresentation,
  type PresentationVisual,
  type VisualPlaybackState,
} from "../lib/lesson-presentation-engine";
import type { UniversalLesson } from "../lib/learning-content";
import LearningExercise from "./LearningExercise";
import { projectApprovedQuestionBankItemsToLearningExercises } from "../lib/question-bank-exercise-adapter";
import { getOrCreateLocalLearnerId } from "../lib/local-learner-store";
import { toAsciiDigits } from "../lib/numeral-policy";
import { compileGeometryConstruction, getGeometryConstructionState, type GeometryPrimitive } from "../lib/lesson-visual-construction-engine";
import styles from "./LessonPresentationPlayer.module.css";

type Props = {
  lesson: UniversalLesson;
  presentation?: LessonPresentation;
  /** Trusted asset resolver output. Asset IDs in lesson data are never treated as URLs. */
  assetUrls?: Record<string, string>;
  className?: string;
  /** Approved bank items loaded by a trusted delivery boundary, never by browser-authored approval JSON. */
  approvedQuestionBankItems?: unknown[];
  /** The matching teacher-approved activity blueprint loaded from the same trusted boundary. */
  approvedActivityBlueprint?: unknown;
  /** Admin/editor-only preview switch; server authorization is still required. */
  allowDraftPreview?: boolean;
};

function getBlockCaption(lesson: UniversalLesson, blockId: string): string | undefined {
  const block = lesson.blocks.find((item) => item.id === blockId);
  if (!block) return undefined;
  switch (block.type) {
    case "explanation": return [block.title, block.body].filter(Boolean).join("\n");
    case "vocabulary": return [block.term, block.meaning, block.pronunciation, ...(block.examples ?? [])].filter(Boolean).join(" — ");
    case "formula": return [block.expression, ...(block.conditions ?? []), ...(block.variables ?? []).map((item) => item.symbol + ": " + item.meaning)].join("\n");
    case "worked-example": return [block.prompt, ...block.steps, block.answer].filter(Boolean).join("\n");
    case "experiment": return [block.objective, ...(Array.isArray(block.materials) ? block.materials : []), ...(Array.isArray(block.procedure) ? block.procedure : []), ...(Array.isArray(block.observations) ? block.observations : [])].filter(Boolean).join("\n");
    case "timeline": return (Array.isArray(block.events) ? block.events : []).map((event) => [event.date, event.title, event.description].filter(Boolean).join(" — ")).join("\n");
    case "map": case "diagram": return [block.title, block.description, ...(block.labels ?? [])].filter(Boolean).join(" — ");
    case "table": return [(Array.isArray(block.columns) ? block.columns : []).join(" | "), ...(Array.isArray(block.rows) ? block.rows : []).map((row) => Array.isArray(row) ? row.join(" | ") : "")].join("\n");
    case "exercise": return block.prompt;
    case "media": return block.caption;
    case "source-analysis": return [block.context, block.sourceText, ...(Array.isArray(block.questions) ? block.questions : [])].filter(Boolean).join("\n");
    case "custom": return undefined;
  }
}

function getBlockSourceLabel(lesson: UniversalLesson, blockId: string): string | undefined {
  const block = lesson.blocks.find((item) => item.id === blockId);
  if (!block) return undefined;
  if (!Array.isArray(block.citations)) return undefined;
  const labels = block.citations.filter((citation) => citation && typeof citation.sourceTitle === "string").map((citation) =>
    toAsciiDigits(citation.sourceTitle) + (typeof citation.pageNumber === "number" ? " — صفحة " + toAsciiDigits(String(citation.pageNumber)) : "")
  );
  return labels.length ? "المصدر: " + [...new Set(labels)].join("؛ ") : undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getSceneState(
  compiled: CompiledLessonPresentation,
  entry: CompiledPresentationScene,
  timeMs: number,
) {
  const localScene: CompiledPresentationScene = {
    ...entry,
    startMs: 0,
    endMs: entry.scene.durationMs,
    transitionStartMs: 0,
    transitionEndMs: 0,
  };
  return getPresentationPlaybackState({
    ...compiled,
    durationMs: entry.scene.durationMs,
    scenes: [localScene],
  }, clamp(timeMs - entry.startMs, 0, entry.scene.durationMs));
}

function renderShape(visual: Extract<PresentationVisual, { type: "shape" }>) {
  const points = visual.points?.map((point) => `${point.x * 1000},${point.y * 1000}`).join(" ");
  const fill = visual.fill ?? "none";
  const stroke = visual.stroke ?? "currentColor";
  const strokeWidth = visual.strokeWidth ?? 3;
  return (
    <svg className={styles.shape} viewBox="0 0 1000 1000" role="img" aria-label={toAsciiDigits(visual.altText)}>
      {visual.shape === "rectangle" && <rect x="40" y="40" width="920" height="920" rx="8" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />}
      {visual.shape === "ellipse" && <ellipse cx="500" cy="500" rx="450" ry="450" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />}
      {visual.shape === "line" && <line x1={(visual.points?.[0]?.x ?? 0.04) * 1000} y1={(visual.points?.[0]?.y ?? 0.5) * 1000} x2={(visual.points?.[1]?.x ?? 0.96) * 1000} y2={(visual.points?.[1]?.y ?? 0.5) * 1000} stroke={stroke} strokeWidth={strokeWidth} />}
      {(visual.shape === "polygon" || visual.shape === "triangle") && (
        <polygon points={points ?? "500,40 960,960 40,960"} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      )}
    </svg>
  );
}

function renderChart(visual: Extract<PresentationVisual, { type: "chart" }>, progress = 1) {
  const allValues = visual.series.flatMap((series) => series.values);
  const max = Math.max(1, ...allValues.map((value) => Math.abs(value)));
  if (visual.chartType === "pie") {
    const values = visual.series[0].values;
    const total = values.reduce((sum, value) => sum + value, 0);
    const circumference = 2 * Math.PI * 350;
    let offset = 0;
    const segments = values.map((value, index) => {
      const fullLength = value / total * circumference;
      const length = fullLength * progress;
      const segment = <circle key={visual.categories[index]} className={styles.pieSegment}
        cx="500" cy="500" r="350" fill="none" strokeWidth="180"
        strokeDasharray={String(length) + " " + String(circumference - length)}
        strokeDashoffset={-offset} />;
      offset += fullLength;
      return segment;
    });
    return (
      <div className={styles.pieWrap}>
        <svg className={styles.pieSvg} viewBox="0 0 1000 1000" role="img" aria-label={toAsciiDigits(visual.title ?? visual.altText)}>
          <g transform="rotate(-90 500 500)">{segments}</g>
        </svg>
        <ul>{visual.categories.map((category, index) => <li key={category + index}>{toAsciiDigits(category)}: {toAsciiDigits(String(values[index]))}</li>)}</ul>
      </div>
    );
  }
  if (visual.chartType === "line") {
    const width = 1000;
    const height = 620;
    const lines = visual.series.map((series) => {
      const min = Math.min(0, ...series.values);
      const maxValue = Math.max(0, ...series.values);
      const span = Math.max(1, maxValue - min);
      const points = series.values.map((value, index) => {
        const x = visual.categories.length < 2 ? width / 2 : 40 + index * (width - 80) / (visual.categories.length - 1);
        const y = height - 40 - ((value - min) / span) * (height - 100);
        return `${x},${y}`;
      }).join(" ");
      return <polyline key={series.id} points={points} pathLength="1" strokeDasharray={`${progress} 1`} fill="none" stroke="currentColor" strokeWidth="8" />;
    });
    return <svg className={styles.chartSvg} viewBox="0 0 1000 620" role="img" aria-label={toAsciiDigits(visual.title ?? visual.altText)}>{lines}</svg>;
  }
  return (
    <div className={styles.chartRows}>
      {visual.categories.map((category, index) => (
        <div className={styles.chartRow} key={category + index}>
          <span>{category}</span>
          <div className={styles.chartBars}>
            {visual.series.map((series) => (
              <div className={styles.chartBarTrack} key={series.id}>
                <div className={styles.chartBar} style={{ width: `${Math.max(0, Math.abs(series.values[index]) / max) * 100}%` }} />
                <small>{series.label}: {series.values[index]}</small>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}


function renderGeometry(visual: Extract<PresentationVisual, { type: "geometry" }>, primitives: GeometryPrimitive[]) {
  const anchorFor = (id: string) => {
    const target = primitives.find((item) => item.id === id);
    if (!target) return { x: 0.5, y: 0.5 };
    if (target.kind === "point") return { x: target.x, y: target.y };
    if (target.kind === "circle") return target.center;
    if (target.kind === "angle") return target.vertex;
    if (target.kind === "path") return target.points[0] ?? { x: 0.5, y: 0.5 };
    return { x: 0.5, y: 0.5 };
  };
  const xy = (point: { x: number; y: number }) => `${point.x * 1000},${point.y * 1000}`;
  const anglePath = (item: Extract<GeometryPrimitive, { kind: "angle" }>) => {
    const a = Math.atan2(item.from.y - item.vertex.y, item.from.x - item.vertex.x);
    const b = Math.atan2(item.to.y - item.vertex.y, item.to.x - item.vertex.x);
    let delta = b - a;
    while (delta <= -Math.PI) delta += Math.PI * 2;
    while (delta > Math.PI) delta -= Math.PI * 2;
    const start = { x: item.vertex.x + Math.cos(a) * item.radius, y: item.vertex.y + Math.sin(a) * item.radius };
    const end = { x: item.vertex.x + Math.cos(a + delta) * item.radius, y: item.vertex.y + Math.sin(a + delta) * item.radius };
    return `M ${xy(start)} A ${item.radius * 1000} ${item.radius * 1000} 0 ${Math.abs(delta) > Math.PI ? 1 : 0} ${delta >= 0 ? 1 : 0} ${xy(end)}`;
  };
  return <svg className={styles.geometrySvg} viewBox="0 0 1000 1000" role="img" aria-label={toAsciiDigits(visual.altText)}>
    {primitives.map((item) => {
      const opacity = item.emphasis === "ghost" ? 0.28 : 1;
      const strokeWidth = item.emphasis === "focus" ? 7 : 4;
      if (item.kind === "point") return <g key={item.id} opacity={opacity}>
        <circle cx={item.x * 1000} cy={item.y * 1000} r="9" fill="currentColor" />
        {item.label && <text x={item.x * 1000 + 14} y={item.y * 1000 - 14}>{toAsciiDigits(item.label)}</text>}
      </g>;
      if (item.kind === "path") return <g key={item.id} opacity={opacity}>
        <polyline points={item.points.map(xy).join(" ")} fill={item.closed ? "rgb(49 93 232 / 10%)" : "none"} stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" />
        {item.label && <text x={item.points[0].x * 1000} y={item.points[0].y * 1000 - 14}>{toAsciiDigits(item.label)}</text>}
      </g>;
      if (item.kind === "circle") return <g key={item.id} opacity={opacity}>
        <circle cx={item.center.x * 1000} cy={item.center.y * 1000} r={item.radius * 1000} fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
        {item.label && <text x={item.center.x * 1000 + item.radius * 1000} y={item.center.y * 1000}>{toAsciiDigits(item.label)}</text>}
      </g>;
      if (item.kind === "angle") return <path key={item.id} d={anglePath(item)} fill="none" stroke="currentColor" strokeWidth={strokeWidth} opacity={opacity} />;
      const anchor = anchorFor(item.targetId);
      return <text key={item.id} x={(anchor.x + item.offset.x) * 1000} y={(anchor.y + item.offset.y) * 1000} opacity={opacity}>{toAsciiDigits(item.text)}</text>;
    })}
  </svg>;
}

function VisualElement({
  visual,
  state,
  assetUrls,
  sceneVisuals,
  reducedMotion,
}: {
  visual: PresentationVisual;
  state: VisualPlaybackState;
  assetUrls: Record<string, string>;
  sceneVisuals: PresentationVisual[];
  reducedMotion: boolean;
}) {
  const compiledGeometry = useMemo(
    () => visual.type === "geometry"
      ? compileGeometryConstruction(visual.construction.lessonId, visual.sourceBlockIds, visual.construction)
      : null,
    [visual],
  );
  const geometryPrimitives = useMemo(
    () => visual.type === "geometry" && compiledGeometry
      ? getGeometryConstructionState(compiledGeometry, (visual.construction.stepCount - 1) * clamp(state.progress, 0, 1), reducedMotion)
      : [],
    [visual, compiledGeometry, state.progress, reducedMotion],
  );
  const isConnector = visual.type === "connector";
  const resolvedAssetUrl = visual.type === "image" ? assetUrls[visual.assetRef] : undefined;
  const safeAssetUrl = typeof resolvedAssetUrl === "string" &&
    (resolvedAssetUrl.startsWith("https://") || resolvedAssetUrl.startsWith("http://") ||
     resolvedAssetUrl.startsWith("/") || resolvedAssetUrl.startsWith("blob:")) &&
    !resolvedAssetUrl.startsWith("//") && !resolvedAssetUrl.startsWith("javascript:");
  const from = visual.type === "connector" ? sceneVisuals.find((item) => item.id === visual.fromElementId) : undefined;
  const to = visual.type === "connector" ? sceneVisuals.find((item) => item.id === visual.toElementId) : undefined;
  const style: CSSProperties = {
    left: `${state.x * 100}%`,
    top: `${state.y * 100}%`,
    width: isConnector ? "100%" : `${visual.bounds.width * 100}%`,
    height: isConnector ? "100%" : `${visual.bounds.height * 100}%`,
    ...(isConnector ? { left: "0%", top: "0%" } : {}),
    opacity: state.opacity,
    transform: `scale(${state.scale}) rotate(${state.rotation}deg)`,
    clipPath: `inset(0 ${(1 - state.reveal) * 100}% 0 0)`,
    zIndex: visual.layer ?? 0,
  };

  return (
    <div className={styles.visual} style={style} data-visual-id={visual.id}>
      {visual.type === "text" && <div className={styles.textVisual} data-role={visual.role} style={{ textAlign: visual.align === "start" ? "start" : visual.align === "end" ? "end" : visual.align ?? "start" }} dir="auto">{toAsciiDigits(visual.text)}</div>}
      {visual.type === "image" && (
        safeAssetUrl
          ? <img className={styles.imageVisual} src={resolvedAssetUrl} alt={toAsciiDigits(visual.altText)} loading="lazy" />
          : <div className={styles.missingAsset} role="img" aria-label={toAsciiDigits(visual.altText)}>الصورة غير متاحة في هذا العرض</div>
      )}
      {visual.type === "formula" && <div className={styles.formulaVisual} dir="auto"><span>{toAsciiDigits(visual.expression)}</span><small>{toAsciiDigits(visual.description)}</small></div>}
      {visual.type === "shape" && renderShape(visual)}
      {visual.type === "geometry" && renderGeometry(visual, geometryPrimitives)}
      {visual.type === "connector" && from && to && (
        <svg className={styles.connectorSvg} viewBox="0 0 1000 1000" aria-hidden="true">
          {visual.routing === "elbow" ? (
            <polyline
              points={String((from.bounds.x + from.bounds.width / 2) * 1000) + "," + String((from.bounds.y + from.bounds.height / 2) * 1000) + " " + String((from.bounds.x + from.bounds.width / 2) * 1000) + "," + String((to.bounds.y + to.bounds.height / 2) * 1000) + " " + String((to.bounds.x + to.bounds.width / 2) * 1000) + "," + String((to.bounds.y + to.bounds.height / 2) * 1000)}
              fill="none" stroke="currentColor" strokeWidth="5"
            />
          ) : (
            <line
              x1={(from.bounds.x + from.bounds.width / 2) * 1000}
              y1={(from.bounds.y + from.bounds.height / 2) * 1000}
              x2={(to.bounds.x + to.bounds.width / 2) * 1000}
              y2={(to.bounds.y + to.bounds.height / 2) * 1000}
              stroke="currentColor" strokeWidth="5"
            />
          )}
        </svg>
      )}
      {visual.type === "chart" && renderChart(visual, state.progress)}
      {visual.type === "table" && (
        <div className={styles.tableWrap}><table><thead><tr>{visual.columns.map((column, index) => <th key={column + index}>{toAsciiDigits(column)}</th>)}</tr></thead>
          <tbody>{visual.rows.slice(0, Math.ceil(visual.rows.length * state.progress)).map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{toAsciiDigits(cell)}</td>)}</tr>)}</tbody></table></div>
      )}
      {visual.type === "timeline" && (
        <ol className={styles.timeline}>{visual.events.filter((event) => event.position <= state.progress).map((event, index) => (
          <li key={event.label + index} style={{ insetInlineStart: `${event.position * 100}%` }}>
            <strong>{toAsciiDigits(event.label)}</strong>{event.detail && <small>{toAsciiDigits(event.detail)}</small>}
          </li>
        ))}</ol>
      )}
    </div>
  );
}

function SceneLayer({
  compiled,
  entry,
  timeMs,
  assetUrls,
  zIndex,
  transitionProgress,
  isEntering,
}: {
  compiled: CompiledLessonPresentation;
  entry: CompiledPresentationScene;
  timeMs: number;
  assetUrls: Record<string, string>;
  zIndex: number;
  transitionProgress: number;
  isEntering: boolean;
}) {
  const state = getSceneState(compiled, entry, timeMs);
  const visualStates = new Map(state.visuals.map((item) => [item.elementId, item]));
  let opacity = 1;
  let transform = "none";
  let clipPath = "none";
  if (isEntering && entry.scene.transitionIn.type === "fade") opacity = transitionProgress;
  if (isEntering && entry.scene.transitionIn.type === "slide-left") transform = `translateX(${(1 - transitionProgress) * 100}%)`;
  if (isEntering && entry.scene.transitionIn.type === "slide-right") transform = `translateX(-${(1 - transitionProgress) * 100}%)`;
  if (isEntering && entry.scene.transitionIn.type === "wipe") clipPath = `inset(0 ${(1 - transitionProgress) * 100}% 0 0)`;
  return (
    <section className={styles.sceneLayer} aria-label={toAsciiDigits(entry.title)} style={{ opacity, transform, clipPath, zIndex }}>
      {entry.scene.visuals.map((visual) => {
        const visualState = visualStates.get(visual.id);
        return visualState ? <VisualElement key={visual.id} visual={visual} state={visualState} assetUrls={assetUrls} sceneVisuals={entry.scene.visuals} reducedMotion={compiled.reducedMotion === true} /> : null;
      })}
    </section>
  );
}

export default function LessonPresentationPlayer({
  lesson,
  presentation = lesson.presentation,
  assetUrls = {},
  className,
  approvedQuestionBankItems,
  approvedActivityBlueprint,
  allowDraftPreview = false,
}: Props) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [motionOverride, setMotionOverride] = useState<boolean | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timeRef = useRef(0);
  const playerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localLearner, setLocalLearner] = useState<{ learnerId: string; sessionId: string } | null>(null);
  const effectiveReducedMotion = motionOverride ?? reducedMotion;
  const compiled = useMemo(
    () => presentation ? compileLessonPresentation(lesson, presentation, { reducedMotion: effectiveReducedMotion }) : null,
    [lesson, presentation, effectiveReducedMotion],
  );

  useEffect(() => {
    if (allowDraftPreview || (lesson.status !== "approved" && lesson.status !== "published") || lesson.review.required) {
      setLocalLearner(null);
      return;
    }
    try {
      setLocalLearner({
        learnerId: getOrCreateLocalLearnerId(),
        sessionId: crypto.randomUUID(),
      });
    } catch {
      setLocalLearner(null);
    }
  }, [lesson.id, lesson.status, allowDraftPreview]);

  useEffect(() => {
    setPlaying(false);
    timeRef.current = 0;
    setTimeMs(0);
  }, [lesson.id, presentation?.lessonId]);

  useEffect(() => {
    if (!compiled) return;
    if (timeRef.current > compiled.durationMs) {
      timeRef.current = compiled.durationMs;
      setTimeMs(compiled.durationMs);
    }
  }, [compiled?.durationMs]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === playerRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const exercises = useMemo(
    () => lesson.blocks.filter((block): block is Extract<UniversalLesson["blocks"][number], { type: "exercise" }> =>
      block.type === "exercise"),
    [lesson.blocks],
  );
  const approvedQuestionPractice = useMemo(() => {
    if (!approvedQuestionBankItems || !approvedActivityBlueprint) return null;
    return projectApprovedQuestionBankItemsToLearningExercises(
      lesson, approvedQuestionBankItems, approvedActivityBlueprint,
    );
  }, [lesson, approvedQuestionBankItems, approvedActivityBlueprint]);
  const textbookEditions = useMemo(
    () => [...new Set(lesson.blocks.flatMap(block => block.citations
      .map(citation => citation.edition).filter((edition): edition is string => typeof edition === "string" && edition.trim().length > 0)))],
    [lesson.blocks],
  );
  const exerciseContext = localLearner ? {
    learnerId: localLearner.learnerId,
    lessonId: lesson.id,
    subjectId: lesson.curriculum.subjectId,
    sessionId: localLearner.sessionId,
    assistance: { hintLevel: 0 as const, usedWorkedExample: false, revealedAnswer: false },
    ...(lesson.curriculum.curriculumId ? { curriculumId: lesson.curriculum.curriculumId } : {}),
    ...(textbookEditions.length === 1 ? { textbookEditionId: textbookEditions[0] } : {}),
  } : null;
  const bankExercises = approvedQuestionPractice?.ready ? approvedQuestionPractice.exercises : [];
  const totalExerciseCount = exercises.length + bankExercises.length;
  const exerciseSection = totalExerciseCount > 0 || Boolean(approvedQuestionPractice?.issues.length) ? (
    <section className={styles.exerciseSection} aria-labelledby="lesson-exercises-title" dir="rtl">
      <div className={styles.exerciseHeading}>
        <div><span>تطبيق ما تعلمته</span><h2 id="lesson-exercises-title">تمارين الدرس</h2></div>
        <small>{toAsciiDigits(String(totalExerciseCount))} تمارين</small>
      </div>
      {exerciseContext ? <>
        {exercises.map(exercise =>
          <LearningExercise key={exercise.id} exercise={exercise} context={exerciseContext} />
        )}
        {bankExercises.map(exercise =>
          <LearningExercise key={exercise.id} exercise={exercise} context={exerciseContext} />
        )}
      </> : (
        <p className={styles.exerciseNotice}>تتوفر المحاولات في وضع الطالب للدرس المعتمد فقط، وتُحفظ محلياً على هذا الجهاز.</p>
      )}
      {approvedQuestionPractice?.issues.map((issue, index) =>
        <p className={styles.exerciseNotice} role="status" key={issue.code + "-" + (issue.questionId ?? index)}>
          تعذر إتاحة سؤال معتمد للتدريب: {issue.detail}
        </p>
      )}
      <p className={styles.exercisePrivacy}>سجل المحاولات محلي على هذا الجهاز حالياً، وليس مزامنة مع حساب سحابي. هذه وصلة تدريب محلي وليست تسليماً آمناً لاختبار أو إثباتاً سحابياً للإجابة.</p>
    </section>
  ) : null;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const update = () => setReducedMotion(query.matches);
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!playing || !compiled || compiled.issues.length || compiled.durationMs <= 0) return;
    let frame = 0;
    let previous = 0;
    const tick = (now: number) => {
      if (!previous) previous = now;
      const next = Math.min(compiled.durationMs, timeRef.current + Math.max(0, now - previous) * playbackRate);
      previous = now;
      timeRef.current = next;
      setTimeMs(next);
      if (next >= compiled.durationMs) {
        setPlaying(false);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, compiled, playbackRate]);

  if (!allowDraftPreview && ((lesson.status !== "approved" && lesson.status !== "published") || lesson.review.required)) {
    return <div className={styles.emptyState}>هذا الدرس لم يُعتمد للنشر بعد.</div>;
  }
  if (!presentation || !compiled) {
    return <div className={styles.deliveryShell}>
      <div className={styles.emptyState}>لا يتوفر عرض مرئي لهذا الدرس حالياً.</div>
      {exerciseSection}
    </div>;
  }
  if (compiled.issues.length) {
    return <div className={styles.deliveryShell}>
      <div className={styles.errorState} role="alert">تعذر تشغيل العرض: {compiled.issues[0].message}</div>
      {exerciseSection}
    </div>;
  }

  const active = compiled.scenes.filter((entry) =>
    timeMs >= entry.startMs && (timeMs < entry.endMs || timeMs === compiled.durationMs && entry.endMs === compiled.durationMs));
  const visible = active;
  const current = visible[visible.length - 1];
  const currentSceneIndex = current ? compiled.scenes.findIndex((entry) => entry.id === current.id) : -1;
  const cue = current ? current.scene.narration?.find((item) => {
    const local = timeMs - current.startMs;
    return local >= item.startMs && local < item.endMs;
  }) : undefined;
  const seek = (next: number) => {
    const value = clamp(next, 0, compiled.durationMs);
    timeRef.current = value;
    setTimeMs(value);
  };
  const jumpScene = (direction: -1 | 1) => {
    if (!current) return;
    const index = compiled.scenes.findIndex((entry) => entry.id === current.id);
    const target = compiled.scenes[clamp(index + direction, 0, compiled.scenes.length - 1)];
    seek(target.startMs);
  };
  const progress = compiled.durationMs ? timeMs / compiled.durationMs : 0;
  const handlePlayerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, input, select, textarea, a, [contenteditable='true']")) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === " ") {
      event.preventDefault();
      if (timeMs >= compiled.durationMs) seek(0);
      setPlaying((value) => !value);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seek(timeMs + 5000);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seek(timeMs - 5000);
    } else if (event.key === "Home") {
      event.preventDefault();
      seek(0);
    } else if (event.key === "End") {
      event.preventDefault();
      seek(compiled.durationMs);
      setPlaying(false);
    }
  };

  return (
    <div ref={playerRef} role="region" tabIndex={0} onKeyDown={handlePlayerKeyDown}
      aria-keyshortcuts="Space ArrowLeft ArrowRight Home End"
      aria-label="مشغل شرح الدرس. استخدم المسافة للتشغيل والإيقاف، والأسهم للتقديم والترجيع، وHome للبداية وEnd للنهاية."
      className={`${styles.player} ${className ?? ""}`} dir="rtl">
      <div className={styles.stage} aria-label={toAsciiDigits(lesson.title)}>
        {visible.map((entry, index) => {
          const entering = index === visible.length - 1 && entry.transitionEndMs > entry.transitionStartMs &&
            timeMs < entry.transitionEndMs;
          const transitionProgress = entering
            ? clamp((timeMs - entry.transitionStartMs) / (entry.transitionEndMs - entry.transitionStartMs), 0, 1)
            : 1;
          return <SceneLayer key={entry.id} compiled={compiled} entry={entry} timeMs={timeMs}
            assetUrls={assetUrls} zIndex={index} transitionProgress={transitionProgress} isEntering={entering} />;
        })}
        {cue && <div className={styles.caption} aria-live="polite" dir="auto"><span>{toAsciiDigits(cue.text || getBlockCaption(lesson, cue.blockId) || "")}</span><small>{getBlockSourceLabel(lesson, cue.blockId)}</small></div>}
      </div>
      <div className={styles.controls}>
        <div className={styles.transport}>
          <button type="button" onClick={() => seek(0)} aria-label="إعادة العرض من البداية">إعادة</button>
          <button type="button" onClick={() => jumpScene(-1)} aria-label="المشهد السابق">السابق</button>
          <button type="button" onClick={() => seek(timeMs - 10000)} aria-label="الرجوع عشر ثوانٍ">−10 ث</button>
          <button type="button" className={styles.primaryControl} aria-pressed={playing} onClick={() => {
            if (timeMs >= compiled.durationMs) seek(0);
            setPlaying((value) => !value);
          }}>{playing ? "إيقاف مؤقت" : "تشغيل"}</button>
          <button type="button" onClick={() => seek(timeMs + 10000)} aria-label="التقدم عشر ثوانٍ">+10 ث</button>
          <button type="button" onClick={() => jumpScene(1)} aria-label="المشهد التالي">التالي</button>
        </div>
        <div className={styles.seekRow}>
          <span>{toAsciiDigits(String(Math.floor(timeMs / 1000)))} ث</span>
          <input aria-label="موضع العرض" aria-valuetext={toAsciiDigits(String(Math.floor(timeMs / 1000))) + " ثانية من " + toAsciiDigits(String(Math.ceil(compiled.durationMs / 1000))) + " ثانية"}
            type="range" min={0} max={compiled.durationMs} step={100}
            value={timeMs} onChange={(event) => seek(Number(event.target.value))} />
          <span>{toAsciiDigits(String(Math.ceil(compiled.durationMs / 1000)))} ث</span>
        </div>
        <div className={styles.sceneMeta}>
          <span aria-live="polite" aria-atomic="true">{toAsciiDigits(current?.title ?? "بداية الدرس")} · مشهد {toAsciiDigits(String(current ? currentSceneIndex + 1 : 0))} من {toAsciiDigits(String(compiled.scenes.length))}</span>
          <span>{toAsciiDigits(String(Math.round(progress * 100)))}%</span>
        </div>
        <nav className={styles.sceneNavigator} aria-label="التنقل بين مشاهد الدرس">
          {compiled.scenes.map((scene, index) => (
            <button key={scene.id} type="button" className={index === currentSceneIndex ? styles.sceneActive : index < currentSceneIndex ? styles.sceneCompleted : styles.sceneUpcoming}
              aria-current={index === currentSceneIndex ? "step" : undefined}
              aria-label={toAsciiDigits(`الانتقال إلى المشهد ${index + 1}: ${scene.title}`)}
              onClick={() => { seek(scene.startMs); setPlaying(false); }}>
              <span>{toAsciiDigits(String(index + 1))}</span><small>{toAsciiDigits(scene.title)}</small>
            </button>
          ))}
        </nav>
        <p className={styles.keyboardHint}>اختصارات لوحة المفاتيح: المسافة تشغيل/إيقاف · ← و→ خمس ثوانٍ · Home البداية · End النهاية</p>
        <div className={styles.preferenceRow}>
          <label>سرعة الشرح
            <select aria-label="سرعة الشرح" value={playbackRate} onChange={(event) => setPlaybackRate(Number(event.target.value))}>
              <option value={0.75}>0.75×</option><option value={1}>1×</option><option value={1.25}>1.25×</option><option value={1.5}>1.5×</option>
            </select>
          </label>
          <button type="button" className={styles.motionControl} aria-pressed={effectiveReducedMotion}
            onClick={() => setMotionOverride((current) => !(current ?? reducedMotion))}>
            {effectiveReducedMotion ? "الحركة مخفّفة" : "الحركة الكاملة"}
          </button>
          <button type="button" className={styles.motionControl} aria-pressed={isFullscreen}
            onClick={() => {
              if (document.fullscreenElement === playerRef.current) void document.exitFullscreen?.();
              else void playerRef.current?.requestFullscreen?.();
            }}>
            {isFullscreen ? "إنهاء ملء الشاشة" : "عرض سينمائي"}
          </button>
        </div>
        <div className={styles.progressTrack}><span style={{ width: `${progress * 100}%` }} /></div>
      </div>
      {exerciseSection}
    </div>
  );
}
