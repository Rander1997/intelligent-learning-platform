"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { TextBox } from "@/components/notes/editor/TextBox";
import { ShapeObject } from "@/components/notes/editor/ShapeObject";
import { appendStrokeSamples, prepareStrokePoints, normalizeStrokeSmoothing } from "@/lib/stroke-processing";
import { drawPressureSmoothStroke } from "@/lib/smooth-stroke";
import { useEditHistory } from "@/lib/use-edit-history";
import { getNotebookTextStylePatch, NOTEBOOK_TEXT_STYLES } from "@/lib/notebook-typography";
import { clonePage, createEmptyDocument, createId, createPage, loadDocument, MAX_DOCUMENT_ELEMENTS, MAX_DOCUMENT_POINTS, MAX_DOCUMENT_TEXT_LENGTH, MAX_NOTEBOOK_PAGES, MAX_NOTE_TEXT_LENGTH, MAX_PAGE_ELEMENTS, saveDocument } from "@/lib/notes/editor/storage";
import { createTextElement, toNormalizedPoint } from "@/lib/notes/editor/geometry";
import { eraseStrokeAtPoint, isPointNearStroke } from "@/lib/notes-eraser";
import { duplicateNoteElements, getSelectionBounds, hitTestNoteElements, lassoSelectElements, normalizeLasso, resizeNoteElements, rotateNoteElements, translateNoteElement } from "@/lib/notes-selection";
import { recognizeInkStroke, restoreShapeSource } from "@/lib/notes/editor/shapes";
import { normalizeToolOrder } from "@/lib/notes/editor/tool-order";
import { NOTEBOOK_SUBJECTS } from "@/lib/notes/subjects";
import type { InkStroke, NoteDocument, NotePage, PageBackground, ShapeElement, TextElement } from "@/lib/notes/editor/types";
import styles from "@/components/notes/editor/editor.module.css";

type Tool = "select" | "lasso" | "text" | "pen" | "eraser";
type ActiveErase = { pointerId: number; lastX: number; lastY: number };
type SaveState = "loading" | "saved" | "saving" | "local" | "memory";
type ActiveStroke = { pointerId: number; stroke: InkStroke };
type ActiveGroupMove = { pointerId: number; startX: number; startY: number; bounds: { x: number; y: number; width: number; height: number }; elements: NotePage["elements"] };
type ActiveGroupResize = { pointerId: number; startX: number; startY: number; bounds: { x: number; y: number; width: number; height: number }; elements: NotePage["elements"]; ids: string[] };
type ActiveGroupRotate = { pointerId: number; centerX: number; centerY: number; startAngle: number; elements: NotePage["elements"]; ids: string[] };
const PEN_PREFERENCES_KEY = "rander.notes.editor.pen.v1";
const TOOL_ORDER_KEY = "rander.notes.editor.tool-order.v1";
const DEFAULT_TOOL_ORDER: Tool[] = ["select", "lasso", "text", "pen", "eraser"];

export default function NotebookEditorPage() {
  const params = useParams<{ subjectId: string }>();
  const subject = NOTEBOOK_SUBJECTS.find((item) => item.id === params.subjectId);
  const [document, setDocument] = useState<NoteDocument | null>(null);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [tool, setTool] = useState<Tool>("text");
  const [toolOptionsOpen, setToolOptionsOpen] = useState(false);
  const [toolOrder, setToolOrder] = useState<Tool[]>(DEFAULT_TOOL_ORDER);
  const [reorderingTools, setReorderingTools] = useState(false);
  const [pickedTool, setPickedTool] = useState<Tool | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lassoPoints, setLassoPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [inkColor, setInkColor] = useState("#17243b");
  const [inkWidth, setInkWidth] = useState(3);
  const [eraserSize, setEraserSize] = useState(18);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);
  const [smoothing, setSmoothing] = useState(0.25);
  const [ignoreFingerTouch, setIgnoreFingerTouch] = useState(false);
  const [smartRecognition, setSmartRecognition] = useState(true);
  const [penPreferencesReady, setPenPreferencesReady] = useState(false);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(TOOL_ORDER_KEY) || "null") as unknown;
      setToolOrder(normalizeToolOrder(stored, DEFAULT_TOOL_ORDER));
    } catch { /* Keep the default order when storage is unavailable or invalid. */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(TOOL_ORDER_KEY, JSON.stringify(toolOrder)); }
    catch { /* The current session remains reorderable if storage is blocked. */ }
  }, [toolOrder]);
  const pageRef = useRef<HTMLDivElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDocument = useRef<NoteDocument | null>(null);
  const strokeRef = useRef<ActiveStroke | null>(null);
  const eraserRef = useRef<ActiveErase | null>(null);
  const lassoRef = useRef<{ pointerId: number; points: Array<{ x: number; y: number }> } | null>(null);
  const groupMoveRef = useRef<ActiveGroupMove | null>(null);
  const groupResizeRef = useRef<ActiveGroupResize | null>(null);
  const groupRotateRef = useRef<ActiveGroupRotate | null>(null);
  useEffect(() => {
    if (tool !== "eraser") {
      eraserRef.current = null;
      setEraserCursor(null);
    }
  }, [tool]);

  const handleToolPress = useCallback((nextTool: Tool) => {
    if (reorderingTools) {
      if (!pickedTool) {
        setPickedTool(nextTool);
        return;
      }
      if (pickedTool === nextTool) {
        setPickedTool(null);
        return;
      }
      setToolOrder((current) => {
        const next = current.filter((item) => item !== pickedTool);
        const targetIndex = next.indexOf(nextTool);
        next.splice(targetIndex < 0 ? next.length : targetIndex, 0, pickedTool);
        return next;
      });
      setPickedTool(null);
      return;
    }
    if (tool === nextTool) {
      setToolOptionsOpen((open) => !open);
      return;
    }
    setTool(nextTool);
    setToolOptionsOpen(false);
  }, [pickedTool, reorderingTools, tool]);

  const frameRef = useRef<number | null>(null);
  latestDocument.current = document;

  useEffect(() => {
    if (!subject) return;
    let cancelled = false;
    loadDocument(subject.id).then((stored) => {
      if (cancelled) return;
      setDocument(stored ?? createEmptyDocument(subject.id, subject.name));
      setReady(true);
      setSaveState("saved");
    });
    return () => { cancelled = true; };
  }, [subject]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PEN_PREFERENCES_KEY);
      if (!raw) return;
      const value = JSON.parse(raw) as Record<string, unknown>;
      setSmoothing(normalizeStrokeSmoothing(typeof value.smoothing === "number" ? value.smoothing : 0.25));
      setIgnoreFingerTouch(value.ignoreFingerTouch === true);
      setSmartRecognition(value.smartRecognition !== false);
    } catch { /* Defaults remain usable when local preferences are blocked. */ }
    finally { setPenPreferencesReady(true); }
  }, []);

  useEffect(() => {
    if (!penPreferencesReady) return;
    try { localStorage.setItem(PEN_PREFERENCES_KEY, JSON.stringify({ smoothing, ignoreFingerTouch, smartRecognition })); }
    catch { /* Current-session settings remain available. */ }
  }, [smoothing, ignoreFingerTouch, smartRecognition, penPreferencesReady]);

  useEffect(() => {
    const flush = () => {
      if (latestDocument.current) void saveDocument(latestDocument.current);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      flush();
    };
  }, []);

  useEffect(() => {
    if (!document || !ready) return;
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const snapshot = document;
    saveTimer.current = setTimeout(async () => {
      const result = await saveDocument(snapshot);
      // A previous queued save must not overwrite the status of a newer edit.
      if (latestDocument.current !== snapshot) return;
      setSaveState(result === "indexeddb" ? "saved" : result === "localstorage" ? "local" : "memory");
    }, 550);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [document, ready]);

  const historyFallback = useMemo(() => createEmptyDocument(subject?.id ?? "missing", subject?.name ?? "دفتر"), [subject]);
  const restoreHistory = useCallback((snapshot: NoteDocument) => {
    setDocument(snapshot);
    setSelectedId(null);
    setSelectedIds([]);
  }, []);
  const history = useEditHistory(subject?.id ?? "missing", document ?? historyFallback, restoreHistory, ready && document !== null);
  const activePage = useMemo(() => {
    if (!document) return null;
    return document.pages.find((page) => page.id === document.activePageId) ?? document.pages[0] ?? null;
  }, [document]);
  const selectionBounds = useMemo(() => getSelectionBounds(activePage?.elements ?? [], selectedIds), [activePage, selectedIds]);
  const selectedText = activePage?.elements.find((element): element is TextElement => element.type === "text" && element.id === selectedId) ?? null;
  const selectedInk = activePage?.elements.find((element): element is InkStroke => element.type === "ink" && element.id === selectedId) ?? null;
  const selectedShape = activePage?.elements.find((element): element is ShapeElement => element.type === "shape" && element.id === selectedId) ?? null;
  const selectedInkShape = selectedInk ? recognizeInkStroke(selectedInk, 0.78) : null;
  const documentUsage = useMemo(() => {
    let elementCount = 0;
    let textLength = 0;
    let pointCount = 0;
    let activeTextLength = 0;
    let activePointCount = 0;
    for (const page of document?.pages ?? []) {
      elementCount += page.elements.length;
      for (const item of page.elements) {
        if (item.type === "text") {
          textLength += item.text.length;
          if (page.id === activePage?.id) activeTextLength += item.text.length;
        } else {
          const points = item.type === "ink" ? item.points.length : item.sourceStroke.points.length;
          pointCount += points;
          if (page.id === activePage?.id) activePointCount += points;
        }
      }
    }
    return { elementCount, textLength, pointCount, activeTextLength, activePointCount };
  }, [document, activePage?.id]);
  const documentElementCount = documentUsage.elementCount;
  const documentTextLength = documentUsage.textLength;
  const documentPointCount = documentUsage.pointCount;
  const activePageTextLength = documentUsage.activeTextLength;
  const activePagePointCount = documentUsage.activePointCount;
  const canAddElement = Boolean(activePage && activePage.elements.length < MAX_PAGE_ELEMENTS && documentElementCount < MAX_DOCUMENT_ELEMENTS);
  const canAddText = canAddElement && documentTextLength < MAX_DOCUMENT_TEXT_LENGTH;
  const canAddInk = canAddElement && documentPointCount < MAX_DOCUMENT_POINTS;

  const updatePage = (updater: (page: NotePage) => NotePage) => {
    setDocument((current) => {
      if (!current) return current;
      const page = current.pages.find((item) => item.id === current.activePageId) ?? current.pages[0];
      if (!page) return current;
      const nextPage = updater(page);
      return { ...current, pages: current.pages.map((item) => item.id === page.id ? nextPage : item) };
    });
  };

  const updateText = useCallback((next: TextElement) => {
    setDocument((current) => {
      if (!current) return current;
      const page = current.pages.find((item) => item.id === current.activePageId) ?? current.pages[0];
      if (!page) return current;
      return { ...current, pages: current.pages.map((item) => item.id === page.id ? { ...page, elements: page.elements.map((entry) => entry.id === next.id ? next : entry) } : item) };
    });
  }, []);

  const updateShape = useCallback((next: ShapeElement) => {
    setDocument((current) => {
      if (!current) return current;
      const page = current.pages.find((item) => item.id === current.activePageId) ?? current.pages[0];
      if (!page) return current;
      return { ...current, pages: current.pages.map((item) => item.id === page.id ? { ...page, elements: page.elements.map((entry) => entry.id === next.id && entry.type === "shape" ? next : entry) } : item) };
    });
  }, []);

  const convertSelectedStroke = () => {
    if (!selectedInk) return;
    const shape = recognizeInkStroke(selectedInk, 0.78);
    if (!shape) return;
    updatePage((page) => ({ ...page, elements: page.elements.map((item) => item.id === selectedInk.id ? shape : item) }));
    setSelectedId(shape.id);
    setSelectedIds([shape.id]);
  };

  const restoreSelectedShape = () => {
    if (!selectedShape) return;
    const stroke = restoreShapeSource(selectedShape);
    updatePage((page) => ({ ...page, elements: page.elements.map((item) => item.id === selectedShape.id ? stroke : item) }));
    setSelectedId(stroke.id);
    setSelectedIds([stroke.id]);
  };

  const eraseAt = (x: number, y: number) => {
    const page = pageRef.current;
    if (!page) return;
    const rect = page.getBoundingClientRect();
    const radius = (eraserSize / 2 / Math.max(1, rect.width)) * 1000;
    const verticalScale = rect.width / Math.max(1, rect.height);
    updatePage((current) => {
      const elements: NotePage["elements"] = [];
      let changed = false;
      for (const item of current.elements) {
        if (item.type === "text") {
          const nearestX = Math.max(item.x * 1000, Math.min(x, (item.x + item.width) * 1000));
          const nearestY = Math.max(item.y * 1000, Math.min(y, (item.y + item.height) * 1000));
          if (Math.hypot(x - nearestX, (y - nearestY) * verticalScale) <= radius) { changed = true; continue; }
          elements.push(item);
          continue;
        }
        const source = item.type === "shape" ? item.sourceStroke : item;
        const strokeRadius = radius + (source.width / 2 / Math.max(1, rect.width)) * 1000;
        if (!isPointNearStroke(source, { x, y }, radius, verticalScale, (source.width / 2 / Math.max(1, rect.width)) * 1000)) { elements.push(item); continue; }
        const fragments = eraseStrokeAtPoint(source, { x, y }, strokeRadius, verticalScale);
        changed = true;
        elements.push(...fragments);
      }
      return changed ? { ...current, elements } : current;
    });
    clearSelection();
  };

  const startGroupMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePage || !selectionBounds || selectedIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const selected = new Set(selectedIds);
    const elements = activePage.elements.filter((element) => selected.has(element.id));
    groupMoveRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, bounds: selectionBounds, elements };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveGroup = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = groupMoveRef.current;
    const page = pageRef.current;
    if (!active || active.pointerId !== event.pointerId || !page) return;
    const rect = page.getBoundingClientRect();
    const rawX = (event.clientX - active.startX) / Math.max(1, rect.width) * 1000;
    const rawY = (event.clientY - active.startY) / Math.max(1, rect.height) * 1000;
    const dx = Math.max(-active.bounds.x, Math.min(1000 - active.bounds.x - active.bounds.width, rawX));
    const dy = Math.max(-active.bounds.y, Math.min(1000 - active.bounds.y - active.bounds.height, rawY));
    const originals = new Map<string, NotePage["elements"][number]>(active.elements.map((element) => [element.id, element] as const));
    const ids = new Set(originals.keys());
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => ids.has(element.id) ? translateNoteElement(originals.get(element.id) ?? element, { x: dx, y: dy }) : element) }));
  };

  const endGroupMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (groupMoveRef.current?.pointerId === event.pointerId) groupMoveRef.current = null;
  };

  const startGroupResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!activePage || !selectionBounds || selectedIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const selected = new Set(selectedIds);
    const elements = activePage.elements.filter((element) => selected.has(element.id));
    groupResizeRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, bounds: selectionBounds, elements, ids: [...selectedIds] };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveGroupResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = groupResizeRef.current;
    const page = pageRef.current;
    if (!active || active.pointerId !== event.pointerId || !page) return;
    const rect = page.getBoundingClientRect();
    const dx = (event.clientX - active.startX) / Math.max(1, rect.width) * 1000;
    const dy = (event.clientY - active.startY) / Math.max(1, rect.height) * 1000;
    const initialWidth = Math.max(1, active.bounds.width);
    const initialHeight = Math.max(1, active.bounds.height);
    const scale = Math.max(0.12, ((initialWidth + dx) * initialWidth + (initialHeight + dy) * initialHeight) / (initialWidth * initialWidth + initialHeight * initialHeight));
    const result = resizeNoteElements(active.elements, active.ids, scale, scale, true);
    if (!result) return;
    const transformed = new Map(result.elements.filter((element) => active.ids.includes(element.id)).map((element) => [element.id, element] as const));
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => transformed.get(element.id) ?? element) }));
  };

  const endGroupResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (groupResizeRef.current?.pointerId === event.pointerId) groupResizeRef.current = null;
  };

  const startGroupRotate = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!activePage || !selectionBounds || selectedIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const page = pageRef.current;
    if (!page) return;
    const rect = page.getBoundingClientRect();
    const centerX = rect.left + (selectionBounds.x + selectionBounds.width / 2) / 1000 * rect.width;
    const centerY = rect.top + (selectionBounds.y + selectionBounds.height / 2) / 1000 * rect.height;
    const selected = new Set(selectedIds);
    groupRotateRef.current = {
      pointerId: event.pointerId,
      centerX,
      centerY,
      startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX),
      elements: activePage.elements.filter((element) => selected.has(element.id)),
      ids: [...selectedIds],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveGroupRotate = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = groupRotateRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const angle = Math.atan2(event.clientY - active.centerY, event.clientX - active.centerX);
    const radians = Math.atan2(Math.sin(angle - active.startAngle), Math.cos(angle - active.startAngle));
    const rotated = rotateNoteElements(active.elements, active.ids, radians * 180 / Math.PI);
    if (!rotated) return;
    const transformed = new Map(rotated.filter((element) => active.ids.includes(element.id)).map((element) => [element.id, element] as const));
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => transformed.get(element.id) ?? element) }));
  };

  const endGroupRotate = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (groupRotateRef.current?.pointerId === event.pointerId) groupRotateRef.current = null;
  };

  const rotateGroupByKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const degrees = event.shiftKey ? 10 : 2;
    const delta = event.key === "ArrowRight" ? degrees : event.key === "ArrowLeft" ? -degrees : null;
    if (delta === null || !activePage || selectedIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const rotated = rotateNoteElements(activePage.elements, selectedIds, delta);
    if (!rotated) return;
    const transformed = new Map(rotated.filter((element) => selectedIds.includes(element.id)).map((element) => [element.id, element] as const));
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => transformed.get(element.id) ?? element) }));
  };

  const resizeGroupByKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const factor = event.shiftKey ? 1.1 : 1.025;
    const scale = event.key === "ArrowRight" || event.key === "ArrowDown" ? factor
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? 1 / factor : null;
    if (scale === null || !activePage || selectedIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const result = resizeNoteElements(activePage.elements, selectedIds, scale, scale, true);
    if (!result) return;
    const transformed = new Map(result.elements.filter((element) => selectedIds.includes(element.id)).map((element) => [element.id, element] as const));
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => transformed.get(element.id) ?? element) }));
  };

  const moveGroupByKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 2;
    const delta = event.key === "ArrowLeft" ? { x: -step, y: 0 }
      : event.key === "ArrowRight" ? { x: step, y: 0 }
      : event.key === "ArrowUp" ? { x: 0, y: -step }
      : event.key === "ArrowDown" ? { x: 0, y: step } : null;
    if (!delta || !activePage || !selectionBounds || selectedIds.length < 2) return;
    event.preventDefault();
    const boundedDelta = {
      x: Math.max(-selectionBounds.x, Math.min(1000 - selectionBounds.x - selectionBounds.width, delta.x)),
      y: Math.max(-selectionBounds.y, Math.min(1000 - selectionBounds.y - selectionBounds.height, delta.y)),
    };
    const originals = activePage.elements.filter((element) => selectedIds.includes(element.id));
    const moved = new Map(originals.map((element) => [element.id, translateNoteElement(element, boundedDelta)] as const));
    updatePage((current) => ({ ...current, elements: current.elements.map((element) => moved.get(element.id) ?? element) }));
  };

  const startLasso = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "lasso" || !pageRef.current || event.target !== pageRef.current) return;
    event.preventDefault();
    const point = toNormalizedPoint(event.clientX, event.clientY, pageRef.current.getBoundingClientRect());
    const points = [{ x: point.x * 1000, y: point.y * 1000 }];
    lassoRef.current = { pointerId: event.pointerId, points };
    setLassoPoints(points);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveLasso = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = lassoRef.current;
    const page = pageRef.current;
    if (!active || active.pointerId !== event.pointerId || !page) return;
    let samples: PointerEvent[] = [];
    try { samples = event.nativeEvent.getCoalescedEvents?.() ?? []; } catch { samples = []; }
    if (!samples.length) samples = [event.nativeEvent];
    for (const sample of samples) {
      const point = toNormalizedPoint(sample.clientX, sample.clientY, page.getBoundingClientRect());
      active.points.push({ x: point.x * 1000, y: point.y * 1000 });
    }
    active.points = normalizeLasso(active.points, 2);
    setLassoPoints(active.points);
  };

  const endLasso = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = lassoRef.current;
    if (!active || active.pointerId !== event.pointerId || !activePage) return;
    const ids = lassoSelectElements(activePage.elements, active.points);
    setSelectedIds(ids);
    setSelectedId(ids.length === 1 ? ids[0] : null);
    lassoRef.current = null;
    setLassoPoints([]);
  };

  const clearSelection = () => { setSelectedId(null); setSelectedIds([]); };

  const deleteSelection = () => {
    if (!selectedIds.length) return;
    const ids = new Set(selectedIds);
    updatePage((page) => ({ ...page, elements: page.elements.filter((element) => !ids.has(element.id)) }));
    clearSelection();
  };

  const duplicateSelection = () => {
    if (!activePage || !selectedIds.length || documentElementCount + selectedIds.length > MAX_DOCUMENT_ELEMENTS || activePage.elements.length + selectedIds.length > MAX_PAGE_ELEMENTS) return;
    const selected = activePage.elements.filter((element) => selectedIds.includes(element.id));
    const addedText = selected.reduce((total, element) => total + (element.type === "text" ? element.text.length : 0), 0);
    const addedPoints = selected.reduce((total, element) => total + (element.type === "text" ? 0 : element.type === "ink" ? element.points.length : element.sourceStroke.points.length), 0);
    if (documentTextLength + addedText > MAX_DOCUMENT_TEXT_LENGTH || documentPointCount + addedPoints > MAX_DOCUMENT_POINTS) return;
    const copies = duplicateNoteElements(activePage.elements, selectedIds, createId);
    if (!copies.length) return;
    updatePage((page) => ({ ...page, elements: [...page.elements, ...copies] }));
    const ids = copies.map((element) => element.id);
    setSelectedIds(ids);
    setSelectedId(ids.length === 1 ? ids[0] : null);
  };

  const startEraser = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "eraser" || !pageRef.current) return;
    event.preventDefault();
    const point = toNormalizedPoint(event.clientX, event.clientY, pageRef.current.getBoundingClientRect());
    const active = { pointerId: event.pointerId, lastX: point.x * 1000, lastY: point.y * 1000 };
    eraserRef.current = active;
    setEraserCursor({ x: point.x, y: point.y });
    event.currentTarget.setPointerCapture(event.pointerId);
    eraseAt(active.lastX, active.lastY);
  };

  const moveEraser = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = eraserRef.current;
    const page = pageRef.current;
    if (!active || active.pointerId !== event.pointerId || !page) return;
    const rect = page.getBoundingClientRect();
    let events: PointerEvent[] = [];
    try { events = event.nativeEvent.getCoalescedEvents?.() ?? []; } catch { events = []; }
    if (!events.length) events = [event.nativeEvent];
    for (const sample of events) {
      const point = toNormalizedPoint(sample.clientX, sample.clientY, rect);
      const x = point.x * 1000;
      const y = point.y * 1000;
      if (Math.hypot(x - active.lastX, y - active.lastY) < 2) continue;
      eraseAt(x, y);
      active.lastX = x;
      active.lastY = y;
    }
    setEraserCursor({ x: active.lastX / 1000, y: active.lastY / 1000 });
  };

  const endEraser = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (eraserRef.current?.pointerId === event.pointerId) { eraserRef.current = null; setEraserCursor(null); }
  };

  const createTextAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "text" || !pageRef.current || event.target !== pageRef.current || !canAddText) return;
    const point = toNormalizedPoint(event.clientX, event.clientY, pageRef.current.getBoundingClientRect());
    const element = createTextElement(createId(), point);
    flushSync(() => {
      updatePage((page) => ({ ...page, elements: [...page.elements, element] }));
      setSelectedId(element.id);
      setSelectedIds([element.id]);
    });
    window.document.getElementById("rander-note-text-" + element.id)?.focus({ preventScroll: true });
  };

  const drawLiveStroke = useCallback(() => {
    const canvas = liveCanvasRef.current;
    const page = pageRef.current;
    if (!canvas || !page) return;
    const rect = page.getBoundingClientRect();
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(canvas.width / 1000, 0, 0, canvas.height / 1000, 0, 0);
    context.clearRect(0, 0, 1000, 1000);
    const active = strokeRef.current?.stroke;
    if (!active) return;
    context.strokeStyle = active.color;
    context.fillStyle = active.color;
    context.lineCap = "round";
    context.lineJoin = "round";
    drawPressureSmoothStroke(context, active.points, active.width, smoothing);
  }, [smoothing]);

  const scheduleLiveDraw = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      drawLiveStroke();
    });
  }, [drawLiveStroke]);

  useEffect(() => {
    const page = pageRef.current;
    if (!page || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => scheduleLiveDraw());
    observer.observe(page);
    return () => {
      observer.disconnect();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [scheduleLiveDraw]);

  const incomingSamples = (event: ReactPointerEvent<HTMLDivElement>) => {
    const page = pageRef.current;
    const active = strokeRef.current;
    if (!page || !active || active.pointerId !== event.pointerId) return;
    const rect = page.getBoundingClientRect();
    let events: PointerEvent[] = [];
    try { events = event.nativeEvent.getCoalescedEvents?.() ?? []; } catch { events = []; }
    if (!events.length) events = [event.nativeEvent];
    const samples = events.map((sample) => {
      const point = toNormalizedPoint(sample.clientX, sample.clientY, rect);
      return { x: point.x * 1000, y: point.y * 1000, pressure: sample.pressure > 0 ? sample.pressure : 0.5 };
    });
    const points = appendStrokeSamples(active.stroke.points, samples, 0.35, Math.max(1, Math.min(12000, MAX_DOCUMENT_POINTS - documentPointCount)));
    strokeRef.current = { ...active, stroke: { ...active.stroke, points } };
    scheduleLiveDraw();
  };

  const startInk = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "pen" || !pageRef.current || !canAddInk) return;
    if (ignoreFingerTouch && event.pointerType === "touch") return;
    event.preventDefault();
    const point = toNormalizedPoint(event.clientX, event.clientY, pageRef.current.getBoundingClientRect());
    const pressure = event.pressure > 0 ? event.pressure : 0.5;
    const stroke: InkStroke = { id: createId(), type: "ink", points: [{ x: point.x * 1000, y: point.y * 1000, pressure }], color: inkColor, width: inkWidth };
    strokeRef.current = { pointerId: event.pointerId, stroke };
    event.currentTarget.setPointerCapture(event.pointerId);
    scheduleLiveDraw();
  };

  const finishInk = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!strokeRef.current || strokeRef.current.pointerId !== event.pointerId) return;
    incomingSamples(event);
    const stroke = strokeRef.current.stroke;
    strokeRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    drawLiveStroke();
    const canvas = liveCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (context && canvas) context.clearRect(0, 0, canvas.width, canvas.height);
    if (stroke.points.length > 0) {
      const recognized = smartRecognition ? recognizeInkStroke(stroke) : null;
      const element = recognized ?? stroke;
      updatePage((page) => ({ ...page, elements: [...page.elements, element] }));
      setSelectedId(element.id);
      setSelectedIds([element.id]);
    }
  };

  const cancelInk = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!strokeRef.current || strokeRef.current.pointerId !== event.pointerId) return;
    strokeRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    const canvas = liveCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (context && canvas) context.clearRect(0, 0, canvas.width, canvas.height);
  };

  const changeBackground = (background: PageBackground) => updatePage((page) => ({ ...page, background }));
  const addPage = () => {
    if (!document) return;
    const page = createPage(activePage?.background ?? "dotted");
    setDocument({ ...document, pages: [...document.pages, page], activePageId: page.id });
    clearSelection();
  };
  const duplicatePage = () => {
    if (!document || !activePage || document.pages.length >= MAX_NOTEBOOK_PAGES || documentElementCount + activePage.elements.length > MAX_DOCUMENT_ELEMENTS || documentTextLength + activePageTextLength > MAX_DOCUMENT_TEXT_LENGTH || documentPointCount + activePagePointCount > MAX_DOCUMENT_POINTS) return;
    const page = clonePage(activePage);
    const index = document.pages.findIndex((item) => item.id === activePage.id);
    const pages = [...document.pages];
    pages.splice(index + 1, 0, page);
    setDocument({ ...document, pages, activePageId: page.id });
    clearSelection();
  };

  const deletePage = () => {
    if (!document || !activePage || document.pages.length <= 1) return;
    if (!window.confirm("هل تريد حذف هذه الصفحة ومحتوياتها؟ لن يمكن استعادتها بعد إغلاق الدفتر.")) return;
    const index = document.pages.findIndex((item) => item.id === activePage.id);
    const pages = document.pages.filter((item) => item.id !== activePage.id);
    const nextPage = pages[Math.max(0, index - 1)] ?? pages[0];
    setDocument({ ...document, pages, activePageId: nextPage.id });
    clearSelection();
  };

  const changePage = (direction: -1 | 1) => {
    if (!document || !activePage) return;
    const index = document.pages.findIndex((page) => page.id === activePage.id);
    const next = document.pages[index + direction];
    if (next) {
      setDocument({ ...document, activePageId: next.id });
      clearSelection();
    }
  };
  const formatSelected = (patch: Partial<TextElement>) => {
    if (!selectedText) return;
    updatePage((page) => ({ ...page, elements: page.elements.map((item) => item.id === selectedText.id && item.type === "text" ? { ...item, ...patch, stylePreset: "custom" } : item) }));
  };

  if (!subject) return <main className={styles.missing}><h1>هذا الدفتر غير متاح</h1><Link href="/notes">العودة إلى الدفاتر</Link></main>;
  if (!document || !activePage) return <main className={styles.loading}>جارٍ فتح الدفتر…</main>;

  const pageNumber = document.pages.findIndex((page) => page.id === activePage.id) + 1;
  const renderStroke = (stroke: InkStroke) => {
    const points = prepareStrokePoints(stroke.points, smoothing);
    if (points.length === 1) {
      const pressure = points[0].pressure ?? 0.5;
      return <circle key={stroke.id} cx={points[0].x} cy={points[0].y} r={stroke.width * (0.55 + pressure * 0.9) / 2} fill={stroke.color} onPointerDown={(event) => { event.stopPropagation(); setSelectedId(stroke.id); setSelectedIds([stroke.id]); }} />;
    }
    return <g key={stroke.id} fill="none" stroke={stroke.color} strokeLinecap="round" strokeLinejoin="round" onPointerDown={(event) => { event.stopPropagation(); setSelectedId(stroke.id); setSelectedIds([stroke.id]); }} className={selectedId === stroke.id ? styles.shapeSelected : undefined}>
      {points.slice(1).map((point, index) => {
        const previous = points[index];
        const pressure = ((previous.pressure ?? 0.5) + (point.pressure ?? 0.5)) / 2;
        return <line key={stroke.id + "-" + index} x1={previous.x} y1={previous.y} x2={point.x} y2={point.y} strokeWidth={stroke.width * (0.55 + pressure * 0.9)} />;
      })}
    </g>;
  };

  return (
    <main className={styles.editorShell}>
      <header className={styles.header}>
        <div className={styles.titleBlock}><strong>{subject.name}</strong><span role="status" aria-live="polite">{saveStateLabel(saveState)}</span></div>
        <div className={styles.headerActions}>
          <button type="button" onClick={addPage} className={styles.addPage} disabled={document.pages.length >= MAX_NOTEBOOK_PAGES} aria-label="إضافة صفحة"><AddIcon /><span>صفحة</span></button>
        </div>
      </header>

      <nav className={styles.toolDock} aria-label="أدوات الصفحة">
        <div className={styles.fixedTools}>
          <Link href="/notes" className={styles.fixedToolButton} aria-label="العودة إلى الدفاتر"><BackIcon /></Link>
          <button type="button" className={styles.fixedToolButton} onClick={history.undo} disabled={!history.canUndo} aria-label="تراجع"><UndoIcon /></button>
          <button type="button" className={styles.fixedToolButton} onClick={history.redo} disabled={!history.canRedo} aria-label="إعادة"><RedoIcon /></button>
        </div>
        <div className={styles.toolScroller}>
          <div className={styles.toolGroup}>
            {toolOrder.map((item) => (
              <ToolButton key={item} active={tool === item} label={item === "select" ? "تحديد" : item === "lasso" ? "تحديد حر" : item === "text" ? "نص" : item === "pen" ? "قلم" : "ممحاة ذكية"} picked={pickedTool === item} onClick={() => handleToolPress(item)}>
                {item === "select" ? <SelectIcon /> : item === "lasso" ? <LassoIcon /> : item === "text" ? <TextIcon /> : item === "pen" ? <PenIcon /> : <EraserIcon />}
              </ToolButton>
            ))}
            <button type="button" className={reorderingTools ? styles.toolActive : styles.reorderButton} aria-label="إعادة ترتيب الأدوات" aria-pressed={reorderingTools} onClick={() => { setReorderingTools((active) => !active); setPickedTool(null); setToolOptionsOpen(false); }}><ReorderIcon /></button>
          </div>
        </div>
        {tool === "eraser" && toolOptionsOpen && <div className={styles.eraserSettings}>
          <label>حجم الممحاة<input aria-label="حجم الممحاة" type="range" min="6" max="40" step="2" value={eraserSize} onChange={(event) => setEraserSize(Number(event.target.value))} /></label>
          <span>{eraserSize.toLocaleString("ar")} px</span>
          <span>تمحو أجزاء الرسم بدقة</span>
        </div>}
        {tool === "pen" && toolOptionsOpen && <div className={styles.penSettings}>
          {(["#17243b", "#d32f2f", "#1565c0", "#2e7d32", "#8e24aa"] as const).map((color) => <button key={color} type="button" className={styles.colorDot} style={{ background: color }} aria-label={"لون " + color} aria-pressed={inkColor === color} onClick={() => setInkColor(color)} />)}
          <label className={styles.miniSetting}>السماكة<input aria-label="سماكة القلم" type="range" min="1" max="8" step="0.2" value={inkWidth} onChange={(event) => setInkWidth(Number(event.target.value))} /></label>
          <label className={styles.miniSetting}>تنعيم<input aria-label="تنعيم الخط" type="range" min="0" max="100" step="5" value={smoothing * 100} onChange={(event) => setSmoothing(normalizeStrokeSmoothing(Number(event.target.value) / 100))} /></label>
          <label className={styles.touchSetting}><input type="checkbox" checked={ignoreFingerTouch} onChange={(event) => setIgnoreFingerTouch(event.target.checked)} /> تجاهل الإصبع</label>
          <label className={styles.smartToggle}><input type="checkbox" checked={smartRecognition} onChange={(event) => setSmartRecognition(event.target.checked)} /> تحويل الأشكال الذكي</label>
        </div>}
        {selectedIds.length > 1 && <div className={styles.shapeActions}>
          <span>{selectedIds.length.toLocaleString("ar")} عناصر محددة</span>
          <button type="button" onClick={duplicateSelection}>نسخ المجموعة</button>
          <button type="button" className={styles.secondary} onClick={deleteSelection}>حذف المجموعة</button>
          <button type="button" className={styles.secondary} onClick={clearSelection}>إلغاء التحديد</button>
        </div>}
        {selectedInk && <div className={styles.shapeActions}>
          <button type="button" onClick={convertSelectedStroke} disabled={!selectedInkShape}>تحويل إلى شكل هندسي</button>
          <button type="button" className={styles.secondary} onClick={() => { updatePage((page) => ({ ...page, elements: page.elements.filter((item) => item.id !== selectedInk.id) })); clearSelection(); }}>حذف الرسم</button>
          <button type="button" className={styles.secondary} onClick={clearSelection}>إلغاء التحديد</button>
        </div>}
        {selectedShape && <div className={styles.shapeActions}>
          <span title="درجة ملاءمة المحرك الهندسي، وليست احتمالاً إحصائياً">تعرّف {Math.round(selectedShape.confidence * 100)}٪</span>
          <button type="button" onClick={restoreSelectedShape}>استعادة الرسم الأصلي</button>
          <button type="button" className={styles.secondary} onClick={() => { updatePage((page) => ({ ...page, elements: page.elements.filter((item) => item.id !== selectedShape.id) })); clearSelection(); }}>حذف الشكل</button>
        </div>}
        {selectedText && <div className={styles.textSettings} aria-label="تنسيق النص">
          <select aria-label="نمط النص" value={selectedText.stylePreset} onChange={(event) => {
            const preset = event.target.value as "title" | "heading" | "body" | "caption";
            const patch = getNotebookTextStylePatch(preset);
            updatePage((page) => ({ ...page, elements: page.elements.map((item) => item.id === selectedText.id && item.type === "text" ? { ...item, ...patch } : item) }));
          }}>
            {NOTEBOOK_TEXT_STYLES.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
            {selectedText.stylePreset === "custom" && <option value="custom">مخصص</option>}
          </select>
          <button type="button" aria-label="غامق" aria-pressed={selectedText.fontWeight === 700} onClick={() => formatSelected({ fontWeight: selectedText.fontWeight === 700 ? 400 : 700 })}><strong>B</strong></button>
          <button type="button" aria-label="مائل" aria-pressed={selectedText.italic} onClick={() => formatSelected({ italic: !selectedText.italic })}><em>I</em></button>
          <button type="button" aria-label="تحته خط" aria-pressed={selectedText.underline} onClick={() => formatSelected({ underline: !selectedText.underline })}><u>U</u></button>
          <select aria-label="محاذاة النص" value={selectedText.align} onChange={(event) => formatSelected({ align: event.target.value as TextElement["align"] })}><option value="right">يمين</option><option value="center">وسط</option><option value="left">يسار</option></select>
          <label className={styles.miniSetting}>الحجم<input aria-label="حجم النص" type="range" min="12" max="36" value={selectedText.fontSize} onChange={(event) => formatSelected({ fontSize: Number(event.target.value) })} /></label>
          <select aria-label="تباعد الأسطر" value={selectedText.lineHeight} onChange={(event) => formatSelected({ lineHeight: Number(event.target.value) })}><option value="1.25">1.25</option><option value="1.4">1.40</option><option value="1.55">1.55</option><option value="1.7">1.70</option><option value="1.85">1.85</option><option value="2">2.00</option></select>
        </div>}
        <div className={styles.paperSettings}>
          <label htmlFor="paper-style">نمط الورق</label>
          <select id="paper-style" value={activePage.background} onChange={(event) => changeBackground(event.target.value as PageBackground)}>
            <option value="dotted">منقّط</option><option value="lined">مسطّر</option><option value="grid">مربعات</option><option value="plain">أبيض</option><option value="night">ليلي</option>
          </select>
          <button type="button" className={styles.pageActionButton} onClick={duplicatePage} disabled={document.pages.length >= MAX_NOTEBOOK_PAGES || documentElementCount + activePage.elements.length > MAX_DOCUMENT_ELEMENTS || documentTextLength + activePageTextLength > MAX_DOCUMENT_TEXT_LENGTH || documentPointCount + activePagePointCount > MAX_DOCUMENT_POINTS}>تكرار</button>
          <button type="button" className={styles.pageActionButton} onClick={deletePage} disabled={document.pages.length <= 1}>حذف الصفحة</button>
          <button type="button" className={styles.pageActionButton} onClick={() => window.print()}>تصدير PDF</button>
        </div>
      </nav>

      <section className={styles.canvasStage} aria-label="صفحة الدفتر">
        <div
          ref={pageRef}
          className={styles.paper + " " + styles["paper_" + activePage.background]}
          data-tool={tool}
          onPointerDown={(event) => { if (tool === "text") createTextAt(event); else if (tool === "pen") startInk(event); else if (tool === "eraser") startEraser(event); else if (tool === "lasso") startLasso(event); else if (tool === "select" && event.target === pageRef.current && pageRef.current) { const rect = pageRef.current.getBoundingClientRect(); const point = toNormalizedPoint(event.clientX, event.clientY, rect); const hit = hitTestNoteElements(activePage.elements, { x: point.x * 1000, y: point.y * 1000 }, 18 / Math.max(1, rect.width) * 1000); if (hit) { setSelectedId(hit); setSelectedIds([hit]); } else clearSelection(); } else if (event.target === pageRef.current) clearSelection(); }}
          onPointerMove={(event) => { if (tool === "eraser") moveEraser(event); else if (tool === "lasso") moveLasso(event); else incomingSamples(event); }}
          onPointerUp={(event) => { if (tool === "eraser") endEraser(event); else if (tool === "lasso") endLasso(event); else finishInk(event); }}
          onPointerCancel={(event) => { if (tool === "eraser") endEraser(event); else if (tool === "lasso") { lassoRef.current = null; setLassoPoints([]); } else cancelInk(event); }}
        >
          <svg className={styles.inkLayer} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
            {activePage.elements.filter((item): item is InkStroke => item.type === "ink").map(renderStroke)}
          </svg>
          <canvas ref={liveCanvasRef} className={styles.liveInkCanvas} aria-hidden="true" />
          {tool === "lasso" && lassoPoints.length > 1 && <svg className={styles.lassoOverlay} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polyline points={lassoPoints.map((point) => point.x + "," + point.y).join(" ")} /></svg>}
          {tool === "select" && selectedIds.length > 1 && selectionBounds && <div className={styles.groupSelection} style={{ left: selectionBounds.x / 10 + "%", top: selectionBounds.y / 10 + "%", width: selectionBounds.width / 10 + "%", height: selectionBounds.height / 10 + "%" }} onPointerDown={startGroupMove} onPointerMove={moveGroup} onPointerUp={endGroupMove} onPointerCancel={endGroupMove} onKeyDown={moveGroupByKeyboard} role="group" tabIndex={0} aria-label="المجموعة المحددة، استخدم الأسهم لتحريكها"><button type="button" className={styles.groupRotateHandle} aria-label="تدوير المجموعة، استخدم السهمين الأيمن والأيسر للتدوير" onPointerDown={startGroupRotate} onPointerMove={moveGroupRotate} onPointerUp={endGroupRotate} onPointerCancel={endGroupRotate} onKeyDown={rotateGroupByKeyboard} /><button type="button" className={styles.groupResizeHandle} aria-label="تغيير حجم المجموعة مع الحفاظ على تناسبها، استخدم الأسهم للتكبير والتصغير" onPointerDown={startGroupResize} onPointerMove={moveGroupResize} onPointerUp={endGroupResize} onPointerCancel={endGroupResize} onKeyDown={resizeGroupByKeyboard} /></div>}
          {tool === "eraser" && eraserCursor && <div className={styles.eraserCursor} style={{ left: eraserCursor.x * 100 + "%", top: eraserCursor.y * 100 + "%", width: eraserSize, height: eraserSize }} aria-hidden="true" />}
          {activePage.elements.filter((item): item is ShapeElement => item.type === "shape").map((element) => (
            <ShapeObject key={element.id} element={element} selected={selectedId === element.id} pageRef={pageRef} onSelect={() => { setSelectedId(element.id); setSelectedIds([element.id]); }} onChange={updateShape} />
          ))}
          {activePage.elements.filter((item): item is TextElement => item.type === "text").map((element) => (
            <TextBox
              key={element.id}
              element={element}
              selected={selectedId === element.id}
              pageRef={pageRef}
              onSelect={() => { setSelectedId(element.id); setSelectedIds([element.id]); }}
              onChange={updateText}
              maxLength={Math.min(MAX_NOTE_TEXT_LENGTH, Math.max(element.text.length, MAX_DOCUMENT_TEXT_LENGTH - (documentTextLength - element.text.length)))}
              onDelete={() => { updatePage((page) => ({ ...page, elements: page.elements.filter((item) => item.id !== element.id) })); clearSelection(); }}
            />
          ))}
          {activePage.elements.length === 0 && <span className={styles.pageHint}>{tool === "text" ? "المس الصفحة مرة واحدة لبدء الكتابة" : tool === "pen" ? "اكتب أو ارسم بالقلم على الصفحة" : "اختر أداة للبدء"}</span>}
        </div>
      </section>

      <footer className={styles.pageFooter}>
        <button type="button" onClick={() => changePage(-1)} disabled={pageNumber <= 1}>السابقة</button>
        <span>صفحة {pageNumber.toLocaleString("ar")} من {document.pages.length.toLocaleString("ar")}</span>
        <button type="button" onClick={() => changePage(1)} disabled={pageNumber >= document.pages.length}>التالية</button>
      </footer>
    </main>
  );
}

function saveStateLabel(state: SaveState) {
  if (state === "loading") return "جارٍ التحميل";
  if (state === "saving") return "جارٍ الحفظ";
  if (state === "local") return "حُفظ محلياً";
  if (state === "memory") return "الحفظ غير متاح على هذا الجهاز";
  return "تم الحفظ";
}

function ToolButton({ active, label, picked, onClick, children }: { active: boolean; label: string; picked: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className={picked ? styles.toolPicked : active ? styles.toolActive : styles.toolButton} aria-label={label} aria-pressed={active} onClick={onClick}>{children}</button>;
}

function BackIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg>; }
function ReorderIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4m-4 12 4 4 4-4" /></svg>; }
function UndoIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h9a7 7 0 0 1 0 14h-2" /></svg>; }
function RedoIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 14 5-5-5-5m5 5h-9a7 7 0 0 0 0 14h2" /></svg>; }
function AddIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>; }
function SelectIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 3 14 11-7 1-3 6z" /></svg>; }
function TextIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6V4h16v2M12 4v16m-4 0h8" /></svg>; }
function PenIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16zM14.5 6.5l3 3" /></svg>; }
function EraserIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 14.5 8.8-9a2 2 0 0 1 2.9 0l3.3 3.3a2 2 0 0 1 0 2.9l-8.8 9H8.2l-3.7-3.7a1.8 1.8 0 0 1 0-2.5ZM8.5 10.5l7 7M12.5 20.7h8" /></svg>; }
function LassoIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9.5c0 4.1-4 7.5-9 7.5S1.5 13.6 1.5 9.5 5.5 2 10.5 2s9 3.4 9 7.5ZM19.5 9.5c0 2.5-2.5 4.5-5.5 4.5M14 14l3 7 2-2 2 1-3-7" /></svg>; }
