"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { UniversalLesson } from "../lib/learning-content";
import {
  commitPresentationEdit,
  createPresentationHistory,
  getPresentationAuthoringSummary,
  redoPresentationEdit,
  undoPresentationEdit,
  type PresentationEditCommand,
  type PresentationHistory,
} from "../lib/lesson-presentation-authoring";
import type { LessonPresentation, PresentationVisual } from "../lib/lesson-presentation-engine";
import LessonPresentationPlayer from "./LessonPresentationPlayer";
import styles from "./LessonPresentationEditor.module.css";
import { EDITOR_TOOL_ORDER, InkBar } from "./notes/InkBar";

type Props = {
  lesson: UniversalLesson;
  presentation?: LessonPresentation;
  assetUrls?: Record<string, string>;
  onChange?: (presentation: LessonPresentation) => void;
};

function getSourceText(block: UniversalLesson["blocks"][number]): string | null {
  if ("body" in block && typeof block.body === "string") return block.body;
  if ("expression" in block && typeof block.expression === "string") return block.expression;
  if ("term" in block && typeof block.term === "string") return block.term;
  if ("prompt" in block && typeof block.prompt === "string") return block.prompt;
  if ("description" in block && typeof block.description === "string") return block.description;
  if ("title" in block && typeof block.title === "string") return block.title;
  return null;
}

function createInitialPresentation(lesson: UniversalLesson): LessonPresentation {
  return {
    schemaVersion: "lesson-presentation/1.0",
    lessonId: lesson.id,
    scenes: [{
      id: "scene-1",
      title: "المشهد الأول",
      durationMs: 6000,
      transitionIn: { type: "cut", durationMs: 0 },
      visuals: [],
      narration: [],
    }],
  };
}

export default function LessonPresentationEditor({ lesson, presentation, assetUrls = {}, onChange }: Props) {
  const initial = presentation ?? lesson.presentation ?? createInitialPresentation(lesson);
  const [history, setHistory] = useState<PresentationHistory>(() => createPresentationHistory(initial));
  const [selectedSceneId, setSelectedSceneId] = useState(initial.scenes[0]?.id ?? "scene-1");
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(initial.scenes[0]?.visuals[0]?.id ?? null);
  const [selectedBlockId, setSelectedBlockId] = useState(lesson.blocks[0]?.id ?? "");
  const [activeAuthoringTool, setActiveAuthoringTool] = useState("none");
  const sequence = useRef(0);
  const lastEmittedPresentation = useRef<LessonPresentation | undefined>(undefined);

  useEffect(() => {
    const next = presentation ?? lesson.presentation ?? createInitialPresentation(lesson);
    if (presentation && presentation === lastEmittedPresentation.current) {
      lastEmittedPresentation.current = undefined;
      return;
    }
    lastEmittedPresentation.current = undefined;
    setHistory(createPresentationHistory(next));
    setSelectedSceneId(next.scenes[0]?.id ?? "");
    setSelectedVisualId(next.scenes[0]?.visuals[0]?.id ?? null);
  }, [lesson.id, presentation]);

  const current = history.present;
  const selectedScene = current.scenes.find((scene) => scene.id === selectedSceneId) ?? current.scenes[0];
  const selectedVisual = selectedScene?.visuals.find((visual) => visual.id === selectedVisualId);
  const summary = useMemo(() => getPresentationAuthoringSummary(current), [current]);
  const sourceBlock = lesson.blocks.find((block) => block.id === selectedBlockId) ?? lesson.blocks[0];
  const formulaBlock = lesson.blocks.find((block) => block.type === "formula");
  const sourceText = sourceBlock ? getSourceText(sourceBlock) : null;
  const nextId = (prefix: string) => {
    sequence.current += 1;
    return prefix + "-" + Date.now().toString(36) + "-" + sequence.current.toString(36);
  };

  const execute = (command: PresentationEditCommand) => {
    const committed = commitPresentationEdit(lesson, history, command);
    if (!committed.changed) return;
    setHistory(committed.history);
    lastEmittedPresentation.current = committed.history.present;
    onChange?.(committed.history.present);
  };
  const addScene = () => {
    const id = nextId("scene");
    execute({
      type: "add-scene",
      afterSceneId: selectedScene?.id,
      scene: {
        id, title: "مشهد جديد", durationMs: 5000,
        transitionIn: { type: "fade", durationMs: 500 },
        visuals: [], narration: [],
      },
    });
    setSelectedSceneId(id);
    setSelectedVisualId(null);
  };
  const addVisual = (visual: PresentationVisual) => {
    if (!selectedScene || !sourceBlock) return;
    execute({ type: "add-visual", sceneId: selectedScene.id, visual });
    setSelectedVisualId(visual.id);
  };
  const addText = () => {
    if (!sourceBlock || !sourceText) return;
    addVisual({
      id: nextId("text"), type: "text",
      bounds: { x: 0.12, y: 0.12, width: 0.76, height: 0.22 },
      sourceBlockIds: [sourceBlock.id], altText: "نص تعليمي مرتبط بالدرس",
      text: sourceText.slice(0, 180),
      role: "body", align: "start", animations: [],
    });
  };
  const addShape = () => {
    if (!sourceBlock) return;
    addVisual({
      id: nextId("shape"), type: "shape", shape: "rectangle",
      bounds: { x: 0.3, y: 0.3, width: 0.4, height: 0.3 },
      sourceBlockIds: [sourceBlock.id], altText: "شكل توضيحي",
      fill: "#e8efff", stroke: "#315de8", strokeWidth: 3, animations: [],
    });
  };
  const addGeometry = () => {
    const block = sourceBlock;
    if (!block || !selectedScene) return;
    addVisual({
      id: nextId("geometry"), type: "geometry",
      bounds: { x: 0.12, y: 0.08, width: 0.76, height: 0.84 },
      sourceBlockIds: [block.id], altText: "إنشاء هندسي لمثلث",
      construction: {
        schemaVersion: "lesson-geometry/1.0", lessonId: lesson.id, stepCount: 4,
        constructions: [
          { id: "point-a", type: "point", at: { x: 0.2, y: 0.78 }, label: "A", sourceBlockIds: [block.id], visibleFromStep: 0 },
          { id: "point-b", type: "point", at: { x: 0.8, y: 0.78 }, label: "B", sourceBlockIds: [block.id], visibleFromStep: 1 },
          { id: "point-c", type: "point", at: { x: 0.5, y: 0.18 }, label: "C", sourceBlockIds: [block.id], visibleFromStep: 2 },
          { id: "triangle", type: "polygon", points: ["point-a", "point-b", "point-c"], closed: true, label: "المثلث ABC", sourceBlockIds: [block.id], visibleFromStep: 3 },
        ],
      },
      animations: [{ id: nextId("reveal"), property: "progress", from: 0, to: 1, startMs: 500, durationMs: Math.min(3500, selectedScene.durationMs - 500), easing: "ease-in-out" }],
    });
  };
  const addFormula = () => {
    if (!formulaBlock || formulaBlock.type !== "formula") return;
    addVisual({
      id: nextId("formula"), type: "formula",
      bounds: { x: 0.12, y: 0.3, width: 0.76, height: 0.3 },
      sourceBlockIds: [formulaBlock.id], altText: "صيغة رياضية من محتوى الدرس",
      expression: formulaBlock.expression,
      description: [...(formulaBlock.conditions ?? []), ...(formulaBlock.variables ?? []).map((item) => item.symbol + ": " + item.meaning)].join("؛ "),
      animations: [],
    });
  };
  const addFade = () => {
    if (!selectedScene || !selectedVisual) return;
    execute({
      type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
      animation: {
        id: nextId("fade"), property: "opacity", from: 0, to: 1,
        startMs: 0, durationMs: Math.min(800, selectedScene.durationMs),
        easing: "ease-out",
      },
    });
  };
  const addSlideIn = () => {
    if (!selectedScene || !selectedVisual) return;
    execute({
      type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
      animation: {
        id: nextId("slide"), property: "y",
        from: Math.min(1.8, selectedVisual.bounds.y + 0.12), to: selectedVisual.bounds.y,
        startMs: 0, durationMs: Math.min(700, selectedScene.durationMs), easing: "ease-out",
      },
    });
  };
  const addScaleIn = () => {
    if (!selectedScene || !selectedVisual) return;
    execute({
      type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
      animation: {
        id: nextId("scale"), property: "scale", from: 0.85, to: 1,
        startMs: 0, durationMs: Math.min(700, selectedScene.durationMs), easing: "ease-out",
      },
    });
  };
  const addNarrationCue = () => {
    if (!selectedScene || !sourceBlock) return;
    execute({
      type: "upsert-narration-cue", sceneId: selectedScene.id,
      cue: { id: nextId("cue"), blockId: sourceBlock.id, startMs: 0, endMs: Math.min(3000, selectedScene.durationMs) },
    });
  };
  const updateSelected = (patch: Partial<PresentationVisual>) => {
    if (!selectedScene || !selectedVisual) return;
    execute({ type: "update-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, patch });
  };
  const undo = () => {
    const next = undoPresentationEdit(history);
    if (next !== history) {
      setHistory(next);
      lastEmittedPresentation.current = next.present;
      onChange?.(next.present);
    }
  };
  const redo = () => {
    const next = redoPresentationEdit(history);
    if (next !== history) {
      setHistory(next);
      lastEmittedPresentation.current = next.present;
      onChange?.(next.present);
    }
  };

  return (
    <section className={styles.editor} dir="rtl" aria-label="محرر عرض الدرس">
      <header className={styles.header}>
        <div>
          <strong>استوديو شرح الدرس</strong>
          <p>{lesson.title}</p>
        </div>
      </header>

      <div className={styles.summary} aria-live="polite">
        <span>{summary.sceneCount} مشاهد</span>
        <span>{summary.visualCount} عناصر مرئية</span>
        <span>{summary.animationCount} حركات</span>
        <span>{Math.ceil(summary.durationMs / 1000)} ثانية</span>
      </div>

      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <div className={styles.sectionHeading}><strong>المشاهد</strong></div>
          <ol className={styles.sceneList}>
            {current.scenes.map((scene, index) => (
              <li key={scene.id}>
                <button type="button" className={scene.id === selectedScene?.id ? styles.selected : ""}
                  onClick={() => { setSelectedSceneId(scene.id); setSelectedVisualId(scene.visuals[0]?.id ?? null); }}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span>{scene.title}</span>
                  <small>{Math.ceil(scene.durationMs / 1000)} ث</small>
                </button>
              </li>
            ))}
          </ol>
          {selectedScene && <div className={styles.sceneSettings}>
            <label>عنوان المشهد
              <input key={selectedScene.id} defaultValue={selectedScene.title} maxLength={200}
                onBlur={(event) => execute({ type: "rename-scene", sceneId: selectedScene.id, title: event.target.value })} />
            </label>
            <label>المدة بالمللي ثانية
              <input type="number" min={1} max={600000} step={250} key={selectedScene.id + selectedScene.durationMs} defaultValue={selectedScene.durationMs}
                onBlur={(event) => execute({ type: "set-scene-duration", sceneId: selectedScene.id, durationMs: Number(event.target.value) })} />
            </label>
            <label>الانتقال
              <select value={selectedScene.transitionIn.type} onChange={(event) => {
                const type = event.target.value as "cut" | "fade" | "slide-left" | "slide-right" | "wipe";
                execute({ type: "set-transition", sceneId: selectedScene.id,
                  transition: type === "cut" ? { type, durationMs: 0 } : { type, durationMs: 500 } });
              }}>
                <option value="cut">قطع مباشر</option><option value="fade">تلاشي</option>
                <option value="slide-left">انزلاق يسار</option><option value="slide-right">انزلاق يمين</option><option value="wipe">كشف تدريجي</option>
              </select>
            </label>
            <label>مدة الانتقال بالمللي ثانية
              <input type="number" min={0} max={5000} step={50}
                key={selectedScene.id + "-transition-" + selectedScene.transitionIn.durationMs}
                defaultValue={selectedScene.transitionIn.durationMs}
                onBlur={(event) => {
                  const durationMs = Math.max(0, Math.min(5000, Number(event.target.value)));
                  const type = selectedScene.transitionIn.type;
                  execute({ type: "set-transition", sceneId: selectedScene.id,
                    transition: type === "cut" ? { type, durationMs: 0 } : { type, durationMs: Math.max(1, durationMs) } });
                }} />
            </label>
            <div className={styles.inlineActions}>
              <button type="button" onClick={() => {
                const id = nextId("scene");
                execute({ type: "duplicate-scene", sceneId: selectedScene.id, newSceneId: id });
                setSelectedSceneId(id);
              }}>نسخ المشهد</button>
              <button type="button" className={styles.danger} disabled={current.scenes.length <= 1}
                onClick={() => { execute({ type: "remove-scene", sceneId: selectedScene.id }); setSelectedSceneId(current.scenes.find((item) => item.id !== selectedScene.id)?.id ?? ""); setSelectedVisualId(null); }}>حذف</button>
            </div>
          </div>}
        </aside>

        <main className={styles.canvasColumn}>
          <InkBar
            tools={EDITOR_TOOL_ORDER}
            disabledTools={EDITOR_TOOL_ORDER.filter((id) => !["text", "shape", "ruler", "note"].includes(id))}
            optionlessTools={["text", "note", "ruler"]}
            active={activeAuthoringTool}
            onBack={() => window.history.back()}
            onUndo={undo}
            onRedo={redo}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onShare={() => { const data = { title: lesson.title, url: window.location.href }; if (navigator.share) void navigator.share(data).catch(() => undefined); else if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(data.url); }}
            onAddPage={addScene}
            newPageLabel="مشهد جديد"
            contextContent={<>
              <label className={styles.sourcePicker}>مرجع المحتوى
                <select value={selectedBlockId} onChange={(event) => setSelectedBlockId(event.target.value)}>
                  {lesson.blocks.map((block) => <option key={block.id} value={block.id}>{("title" in block && typeof block.title === "string" ? block.title : block.id)}</option>)}
                </select>
              </label>
              {formulaBlock && <button type="button" onClick={addFormula}>صيغة من الدرس</button>}
            </>}
            onPick={(id, pick) => {
              if (activeAuthoringTool !== id) {
                setActiveAuthoringTool(id);
                if (id === "text") addText();
                else if (id === "shape") addShape();
                else if (id === "ruler") addGeometry();
                else if (id === "note") addNarrationCue();
                return;
              }
              if (id === "shape" && selectedScene && selectedVisual?.type === "shape") {
                const shape = pick.shapeKind === "oval" ? "ellipse" : pick.shapeKind === "tri" ? "triangle" : pick.shapeKind === "line" ? "line" : "rectangle";
                updateSelected({ fill: pick.rgb, stroke: pick.rgb, strokeWidth: pick.scale, shape });
              }
            }}
          />
          <div className={styles.preview}>
            <LessonPresentationPlayer lesson={lesson} presentation={current} assetUrls={assetUrls} allowDraftPreview />
          </div>
          <div className={styles.timeline}>
            <div className={styles.sectionHeading}><strong>مسار العناصر</strong><small>{selectedScene?.visuals.length ?? 0} عناصر في المشهد</small></div>
            <div className={styles.lanes}>
              {selectedScene?.visuals.map((visual, index) => (
                <button type="button" key={visual.id} className={visual.id === selectedVisual?.id ? styles.activeLane : ""}
                  onClick={() => setSelectedVisualId(visual.id)}>
                  <span>{index + 1}. {visual.type === "geometry" ? "رسم هندسي" : visual.type === "shape" ? "شكل" : visual.type === "formula" ? "صيغة" : visual.type === "text" ? "نص" : visual.type}</span>
                  <small>{visual.animations?.length ?? 0} حركات</small>
                </button>
              ))}
              {!selectedScene?.visuals.length && <p className={styles.empty}>أضف عنصراً من أدوات التأليف ليظهر هنا.</p>}
            </div>
          </div>
        </main>

        <aside className={styles.inspector}>
          <strong>خصائص العنصر</strong>
          {!selectedVisual || !selectedScene ? <p className={styles.empty}>اختر عنصراً من مسار العناصر لتعديل خصائصه.</p> : <>
            <div className={styles.selectedName}>{selectedVisual.type} · {selectedVisual.id}</div>
            {selectedVisual.type === "text" && <label>محتوى النص
              <textarea key={selectedVisual.id + selectedVisual.text} defaultValue={selectedVisual.text} rows={4}
                onBlur={(event) => updateSelected({ text: event.target.value })} />
            </label>}
            <label>الوصف البديل
              <input value={selectedVisual.altText} maxLength={500}
                onChange={(event) => updateSelected({ altText: event.target.value })} />
            </label>
            <label>المصدر
              <select value={selectedVisual.sourceBlockIds[0]} onChange={(event) => updateSelected({ sourceBlockIds: [event.target.value] })}>
                {lesson.blocks.map((block) => <option key={block.id} value={block.id}>{("title" in block && typeof block.title === "string" ? block.title : getSourceText(block) ?? block.id)}</option>)}
              </select>
            </label>
            <label>الموضع الأفقي
              <input type="range" min={0} max={1 - selectedVisual.bounds.width} step={0.01} value={selectedVisual.bounds.x}
                onChange={(event) => execute({ type: "move-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, x: Number(event.target.value), y: selectedVisual.bounds.y })} />
            </label>
            <label>الموضع العمودي
              <input type="range" min={0} max={1 - selectedVisual.bounds.height} step={0.01} value={selectedVisual.bounds.y}
                onChange={(event) => execute({ type: "move-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, x: selectedVisual.bounds.x, y: Number(event.target.value) })} />
            </label>
            <label>العرض
              <input type="range" min={0.05} max={1} step={0.01} value={selectedVisual.bounds.width}
                onChange={(event) => execute({ type: "resize-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, width: Number(event.target.value), height: selectedVisual.bounds.height })} />
            </label>
            <label>الارتفاع
              <input type="range" min={0.05} max={1} step={0.01} value={selectedVisual.bounds.height}
                onChange={(event) => execute({ type: "resize-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, width: selectedVisual.bounds.width, height: Number(event.target.value) })} />
            </label>
            <label>ترتيب الطبقة
              <input type="number" min={-10000} max={10000} value={selectedVisual.layer ?? 0}
                onChange={(event) => execute({ type: "set-visual-layer", sceneId: selectedScene.id, visualId: selectedVisual.id, layer: Number(event.target.value) })} />
            </label>
            <div className={styles.inlineActions}>
              <button type="button" onClick={addFade}>تلاشي</button>
              <button type="button" onClick={addSlideIn}>دخول من الأسفل</button>
              <button type="button" onClick={addScaleIn}>تكبير تدريجي</button>
              <button type="button" onClick={() => {
                const id = nextId("visual");
                execute({ type: "duplicate-visual", sceneId: selectedScene.id, visualId: selectedVisual.id, newVisualId: id });
                setSelectedVisualId(id);
              }}>نسخ</button>
              <button type="button" className={styles.danger} onClick={() => { execute({ type: "remove-visual", sceneId: selectedScene.id, visualId: selectedVisual.id }); setSelectedVisualId(null); }}>حذف</button>
            </div>
            {selectedVisual.animations?.map((animation) => (
              <div className={styles.animationRow} key={animation.id}>
                <strong>{animation.property}</strong>
                <label>من
                  <input type="number" step="0.05" key={animation.id + "-from-" + animation.from}
                    defaultValue={animation.from}
                    onBlur={(event) => execute({ type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
                      animation: { ...animation, from: Number(event.target.value) } })} />
                </label>
                <label>إلى
                  <input type="number" step="0.05" key={animation.id + "-to-" + animation.to}
                    defaultValue={animation.to}
                    onBlur={(event) => execute({ type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
                      animation: { ...animation, to: Number(event.target.value) } })} />
                </label>
                <label>البداية
                  <input type="number" min={0} max={selectedScene.durationMs} step={50} key={animation.id + "-start-" + animation.startMs}
                    defaultValue={animation.startMs}
                    onBlur={(event) => execute({ type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
                      animation: { ...animation, startMs: Number(event.target.value) } })} />
                </label>
                <label>المدة
                  <input type="number" min={0} max={selectedScene.durationMs} step={50} key={animation.id + "-duration-" + animation.durationMs}
                    defaultValue={animation.durationMs}
                    onBlur={(event) => execute({ type: "upsert-animation", sceneId: selectedScene.id, visualId: selectedVisual.id,
                      animation: { ...animation, durationMs: Number(event.target.value) } })} />
                </label>
                <button type="button" onClick={() => execute({ type: "remove-animation", sceneId: selectedScene.id, visualId: selectedVisual.id, animationId: animation.id })}>إزالة</button>
              </div>
            ))}
          </>}
          <div className={styles.validation}>
            <strong>التحقق من المصدر</strong>
            <p>كل عنصر مرتبط بكتلة من هذا الدرس. ستُرفض المراجع غير الموجودة قبل تشغيل العرض أو اعتماده.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
