"use client";

import { EDITOR_TOOL_ORDER, InkBar, PENS } from "@/components/notes/InkBar";
import NotebookTemplateLibrary from "@/components/notes/NotebookTemplateLibrary";
import NotebookPagePreview from "@/components/notes/NotebookPagePreview";
import VirtualizedNotebookPages from "@/components/notes/VirtualizedNotebookPages";
import { getNotebookTemplate, type NotebookTemplateId } from "../lib/notebook-templates";
import { getNotebookThumbnailPageNumbers, normalizeNotebookPageCount } from "../lib/notebook-page-virtualization";
import { estimateNotebookPageStorage, loadNotebookPageMaps, MAX_NOTEBOOK_PAGES, migrateLegacyNotebookPageMaps, requestNotebookStoragePersistence, saveNotebookPageMaps } from "../lib/notebook-page-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import NextImage from "next/image";
import { Icon } from "../components/icon";
import GeometryInstruments from "../components/GeometryInstruments";
import GeometryProblemBuilder from "../components/GeometryProblemBuilder";
import CurriculumContextEditor from "../components/CurriculumContextEditor";
import AlgebraProblemBuilder from "../components/AlgebraProblemBuilder";
import type { MouseEvent, PointerEvent } from "react";
import type { LearnerId } from "../lib/account-data";
import { NOTEBOOK_FONT_SIZES, NOTEBOOK_LINE_HEIGHTS, getNotebookTextStylePatch, normalizeNotebookFontSize, normalizeNotebookLineHeight, type NotebookTextStyleId } from "../lib/notebook-typography";
import { clearLocalWorkspaceRecovery, getLocalWorkspaceBackup, getLocalWorkspaceRecovery, loadLocalLearnerWorkspace, restoreLocalWorkspaceBackup, saveLocalLearnerWorkspace } from "../lib/local-learner-store";
import type { LocalAnnotation, LocalAnnotationMap, LocalFolder, NotebookProgress, NotebookCurriculumLink } from "../lib/local-learner-store";
import { listLocalPdfs } from "../lib/local-pdf-store";
import { defaultShapeControlPoints, editableShapePath, recognizeGeometry } from "../lib/shape-recognition";
import { validatePolygon, analyzePolygon, createAngleShape, isClosedPolygonShape, measurePolygonAngles, measurePolygonGeometry, measureThreePointAngle, parsePolygonCalibration, formatPolygonMeasure } from "../lib/geometry-measurements";
import LinkedPdfPage from "./LinkedPdfPage";
import { drawPressureSmoothStroke, drawSmoothStroke } from "../lib/smooth-stroke";
import { appendStrokeSamples, normalizeStrokeSmoothing } from "../lib/stroke-processing";
import { collectPointerPoints, drawEraserPreview, drawLiveStrokeSamples, drawPressureStrokeSamples, isActiveDrawingPointer, shouldAcceptDrawingPointer } from "../lib/drawing-input";
import { useEditHistory } from "../lib/use-edit-history";
import { deleteNotebookPage, deletePageTitle, duplicateNotebookPage, moveNotebookPage, movePageTitles } from "../lib/notebook-pages";

const initialNotes: Notebook[] = [];

const lessonContent: Record<string, { title: string; subtitle: string; heading: string; body: string; example: string; note: string }> = {
  english: {
    title: "Unit 1 · My day",
    subtitle: "English / Grade 9 / Unit 1",
    heading: "Present Simple",
    body: "We use the present simple to talk about habits, regular actions, and general facts.",
    example: "I go to school every day.\nShe reads a book in the evening.",
    note: "With he / she / it, we usually add -s to the verb in affirmative sentences.",
  },
  math: {
    title: "Linear equations",
    subtitle: "Mathematics / Grade 9 / Chapter 1",
    heading: "Solving an equation",
    body: "Our goal is to find the unknown value that makes both sides equal. Keep the equation balanced by applying the same operation to both sides.",
    example: "x + 5 = 12\nx = 12 - 5\nx = 7",
    note: "Check the solution by substitution: 7 + 5 = 12.",
  },
  arabic: {
    title: "Subject and predicate",
    subtitle: "Arabic / Grade 8 / Grammar",
    heading: "The nominal sentence",
    body: "A nominal sentence begins with a noun and is built around a subject and a predicate.",
    example: "Knowledge is light.\nThe student is hardworking.",
    note: "Ask: Who or what are we talking about? That is the subject. What do we say about it? That is the predicate.",
  },
};

type Point = { x: number; y: number; pressure?: number };
type Stroke = { points: Point[]; color: string; width: number; erase?: boolean };
type DrawingMap = Record<string, Stroke[]>;
type Notebook = { id: string; title: string; subject: string; meta: string; date: string; createdAt?: string; lastActivityAt?: string; template?: NotebookTemplateId | "ruled" | "english" | "lesson"; pageCount?: number; pageTitles?: Record<string, string>; folderId?: string | null; isFavorite?: boolean; bookmarkedPages?: number[]; curriculumLink?: NotebookCurriculumLink };
const drawingKey = (noteId: string, page: number) => `${noteId}:page:${page}`;
const shapeColorOptions = ["#315de8", "#242832", "#d64b55", "#21866b", "#8b5cf6"];
const shapeWidthOptions = [1.5, 2.5, 4, 6];
const EMPTY_STROKES: Stroke[] = [];
const EMPTY_ANNOTATIONS: LocalAnnotation[] = [];

export default function HomePage() {
  const [notebooks, setNotebooks] = useState<Notebook[]>(initialNotes);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [pageStoreReady, setPageStoreReady] = useState(false);
  const [storagePersistenceDenied, setStoragePersistenceDenied] = useState(false);
  const [folders, setFolders] = useState<LocalFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [expandedFolderIds, setExpandedFolderIds] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [activeTool, setActiveTool] = useState("pen");
  const [penColor, setPenColor] = useState("#315de8");
  const [penWidth, setPenWidth] = useState(2.6);
  const [highlighterColor, setHighlighterColor] = useState("rgba(255, 220, 74, 0.38)");
  const [highlighterWidth, setHighlighterWidth] = useState(18);
  const [smartShapes, setSmartShapes] = useState(true);
  const [strokeSmoothing, setStrokeSmoothing] = useState(0.25);
  const ignoreTouchWhileDrawing = true;

  const [query, setQuery] = useState("");
  const [showOutline, setShowOutline] = useState(true);
  const [showCurriculumEditor, setShowCurriculumEditor] = useState(false);
  const [showPageNavigator, setShowPageNavigator] = useState(false);
  const [pageSelectMode, setPageSelectMode] = useState(false);
  const [selectedPageNumbers, setSelectedPageNumbers] = useState<number[]>([]);
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [drawings, setDrawings] = useState<DrawingMap>({});
  const [progress, setProgress] = useState<Record<string, NotebookProgress>>({});
  const [annotations, setAnnotations] = useState<LocalAnnotationMap>({});
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>([]);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [geometryAnalysisOpen, setGeometryAnalysisOpen] = useState(false);
  const [measuringAngle, setMeasuringAngle] = useState(false);
  const [anglePoints, setAnglePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [geometryPlacement, setGeometryPlacement] = useState<{ kind: "line" } | { kind: "circle"; radiusPercent: number } | { kind: "polygon"; shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square" } | null>(null);
  const geometryPlacementStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [learnerId, setLearnerId] = useState<LearnerId | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const livePendingPointsRef = useRef<Point[]>([]);
  const lastLivePointRef = useRef<Point | null>(null);
  const liveFrameRef = useRef<number | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [saveStatus, setSaveStatus] = useState("Loading notebooks");
  const [recoveryRaw, setRecoveryRaw] = useState<string | null>(null);
  const [backupRaw, setBackupRaw] = useState<string | null>(null);
  const [recoveryExported, setRecoveryExported] = useState(false);
  const [linkedPdf, setLinkedPdf] = useState<{ id: string; name: string } | null>(null);
  const [splitView, setSplitView] = useState(false);
  const isSplitView = Boolean(linkedPdf && splitView);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [splitPdfPage, setSplitPdfPage] = useState(1);
  const [pdfAspectRatio, setPdfAspectRatio] = useState("612 / 792");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const resizingAnnotationId = useRef<string | null>(null);
  const annotationGroupDrag = useRef<{ pointerId: number; startX: number; startY: number; origins: Array<{ id: string; x: number; y: number }> } | null>(null);
  const resizeStart = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const shapePointDrag = useRef<{ annotationId: string; pointIndex: number; pointerId: number } | null>(null);
  const shapeRotationDrag = useRef<{ annotationId: string; pointerId: number; centerX: number; centerY: number; startAngle: number; startRotation: number } | null>(null);
  const activeKey = drawingKey(selected, page);
  const strokes = useMemo(() => drawings[activeKey] ?? [], [drawings, activeKey]);
  const pageAnnotations = annotations[activeKey] ?? [];
  const selectedAnnotation = pageAnnotations.find((item) => item.id === selectedAnnotationId);
  const selectedShapeAnnotation = pageAnnotations.find((item): item is Extract<LocalAnnotation, { type: "shape" }> => item.id === selectedAnnotationId && item.type === "shape");

  const activeStrokes = drawings[activeKey] ?? EMPTY_STROKES;
  const activeAnnotations = annotations[activeKey] ?? EMPTY_ANNOTATIONS;
  const historySnapshot = useMemo(() => ({ strokes: activeStrokes, annotations: activeAnnotations }), [activeStrokes, activeAnnotations]);
  const restoreHistory = useCallback((snapshot: typeof historySnapshot) => {
    setDrawings((existing) => ({ ...existing, [activeKey]: snapshot.strokes }));
    setAnnotations((existing) => ({ ...existing, [activeKey]: snapshot.annotations }));
    setSaveStatus("An edit was restored from history.");
  }, [activeKey]);
  const history = useEditHistory(activeKey, historySnapshot, restoreHistory, hydrated);
  const isDrawing = ["pen", "highlighter", "eraser", "blue-ink", "black-ink", "yellow-highlight"].includes(activeTool);

  useEffect(() => {
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
    setMultiSelectMode(false);
    annotationGroupDrag.current = null;
  }, [activeKey]);

  useEffect(() => {
    try {
      const saved = loadLocalLearnerWorkspace(initialNotes);
      const recoveredPayload = getLocalWorkspaceRecovery();
      setRecoveryRaw(recoveredPayload);
      setBackupRaw(getLocalWorkspaceBackup());
      setLearnerId(saved.learnerId);
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("notebook");
      const requestedFolderId = params.get("folderId");
      const targetFolderId = requestedFolderId && saved.folders.some((folder) => folder.id === requestedFolderId) ? requestedFolderId : null;
      const requestedTemplate = params.get("new");
      const templateDefinition = getNotebookTemplate(requestedTemplate);
      const template = templateDefinition?.id ?? null;
      const requestedSubject = params.get("subject") || templateDefinition?.subject || "Personal notes";
      const requestedTitle = params.get("title") || (templateDefinition ? templateDefinition.name + " notebook" : "New notebook");
      const created = template ? { id: `note-${crypto.randomUUID()}`, title: requestedTitle, subject: requestedSubject, meta: params.get("grade") || "Personal notebook", date: "Today", template, pageCount: 100, folderId: targetFolderId, createdAt: new Date().toISOString(), lastActivityAt: new Date().toISOString() } satisfies Notebook : null;
      const loadedNotebooks = (created ? [...saved.notebooks, created] : saved.notebooks)
        .map((notebook) => ({ ...notebook, pageCount: Math.max(100, notebook.pageCount ?? 1) }));
      setNotebooks(loadedNotebooks);
      setFolders(saved.folders ?? []);
      setDrawings(saved.drawings);
      setProgress(saved.progress);
      setAnnotations(saved.annotations ?? {});
      setSelected(created?.id ?? (saved.notebooks.some((note) => note.id === requested) ? requested! : saved.activeNotebookId));
      if (template) window.history.replaceState({}, "", window.location.pathname);
      setPage(created ? 1 : saved.currentPage);
      setSaveStatus(recoveredPayload
        ? "Recovery data was found. Auto-save is paused to protect the original. Export the recovery copy first."
        : "Workspace loaded from this device");
      try {
        const rawToolSettings = window.localStorage.getItem("rander.drawing-tools.v1");
        if (rawToolSettings) {
          const settings = JSON.parse(rawToolSettings) as {
            penColor?: unknown; penWidth?: unknown; highlighterColor?: unknown; highlighterWidth?: unknown; smartShapes?: unknown; strokeSmoothing?: unknown;
          };
          if (typeof settings.penColor === "string") setPenColor(settings.penColor);
          if (typeof settings.penWidth === "number" && settings.penWidth >= 1 && settings.penWidth <= 8) setPenWidth(settings.penWidth);
          if (typeof settings.highlighterColor === "string") setHighlighterColor(settings.highlighterColor);
          if (typeof settings.highlighterWidth === "number" && settings.highlighterWidth >= 6 && settings.highlighterWidth <= 32) setHighlighterWidth(settings.highlighterWidth);
          if (typeof settings.smartShapes === "boolean") setSmartShapes(settings.smartShapes);
          if (typeof settings.strokeSmoothing === "number") setStrokeSmoothing(normalizeStrokeSmoothing(settings.strokeSmoothing));
        }
      } catch {
        // Ignore invalid local tool preferences and keep safe defaults.
      }
    } catch {
      setSaveStatus("Could not load the local workspace.");
    } finally {
      setHydrated(true);
    }
  // Load the local learner workspace once when the workspace starts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated || !learnerId) return;
    let cancelled = false;
    void (async () => {
      try {
        const persistent = await requestNotebookStoragePersistence();
        if (!cancelled) setStoragePersistenceDenied(persistent === false);
        const legacySnapshot = loadLocalLearnerWorkspace(initialNotes);
        await migrateLegacyNotebookPageMaps({ drawings, annotations }, legacySnapshot.updatedAt);
        const stored = await loadNotebookPageMaps<Stroke, LocalAnnotation>();
        if (cancelled) return;
        const allPageKeys = [...new Set([
          ...Object.keys(drawings), ...Object.keys(annotations),
          ...Object.keys(stored.drawings), ...Object.keys(stored.annotations),
        ])];
        setNotebooks((items) => items.map((notebook) => {
          const prefix = notebook.id + ":page:";
          const highestStoredPage = allPageKeys.reduce((highest, key) => {
            if (!key.startsWith(prefix)) return highest;
            const number = Number(key.slice(prefix.length));
            return Number.isInteger(number) && number > highest ? number : highest;
          }, 0);
          return { ...notebook, pageCount: normalizeNotebookPageCount(notebook.pageCount, highestStoredPage) };
        }));
        setDrawings((legacy) => ({ ...legacy, ...stored.drawings }));
        setAnnotations((legacy) => ({ ...legacy, ...stored.annotations }));
        setPageStoreReady(true);
      } catch {
        if (cancelled) return;
        const legacyPageKeys = [...new Set([...Object.keys(drawings), ...Object.keys(annotations)])];
        setNotebooks((items) => items.map((notebook) => {
          const prefix = notebook.id + ":page:";
          const highestStoredPage = legacyPageKeys.reduce((highest, key) => {
            if (!key.startsWith(prefix)) return highest;
            const number = Number(key.slice(prefix.length));
            return Number.isInteger(number) && number > highest ? number : highest;
          }, 0);
          return { ...notebook, pageCount: normalizeNotebookPageCount(notebook.pageCount, highestStoredPage) };
        }));
        setPageStoreReady(true);
        setSaveStatus("IndexedDB is unavailable. The protected local storage fallback will be used.");
      }
    })();
    return () => { cancelled = true; };
    // The migration runs once after the existing workspace snapshot has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, learnerId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem("rander.drawing-tools.v1", JSON.stringify({
        penColor, penWidth, highlighterColor, highlighterWidth, smartShapes, strokeSmoothing,
      }));
    } catch {
      // Tool preferences are optional; drawing and notebook data remain unaffected.
    }
  }, [penColor, penWidth, highlighterColor, highlighterWidth, smartShapes, strokeSmoothing, hydrated]);

  useEffect(() => {
    if (!hydrated || !pageStoreReady || !learnerId || recoveryRaw) return;
    setSaveStatus("Saving…");
    const timeout = window.setTimeout(() => {
      void (async () => {
        const activityTime = new Date().toISOString();
        const notebooksWithActivity = notebooks.map((item) => item.id === selected ? { ...item, lastActivityAt: activityTime } : item);
        try {
          await saveNotebookPageMaps({ drawings, annotations });
          let storageNearLimit = false;
          try {
            const storageEstimate = await estimateNotebookPageStorage();
            storageNearLimit = Boolean(storageEstimate.usage && storageEstimate.quota && storageEstimate.usage / storageEstimate.quota > 0.9);
          } catch {
            // Storage estimates are advisory; a successful IndexedDB write remains authoritative.
          }
          saveLocalLearnerWorkspace({
            learnerId, notebooks: notebooksWithActivity, folders, drawings: {}, annotations: {},
            progress, activeNotebookId: selected, currentPage: page,
          }, { preserveBackup: false });
          setBackupRaw(getLocalWorkspaceBackup());
          setSaveStatus(storageNearLimit ? "Saved in IndexedDB. Device storage is nearly full; export a backup soon." : storagePersistenceDenied ? "Saved in IndexedDB. Browser persistence was not granted; export backups regularly." : "Page content saved in IndexedDB; notebook library saved on this device.");
        } catch (indexedDbError) {
          try {
            saveLocalLearnerWorkspace({
              learnerId, notebooks: notebooksWithActivity, folders, drawings, annotations,
              progress, activeNotebookId: selected, currentPage: page,
            });
            setBackupRaw(getLocalWorkspaceBackup());
            setSaveStatus(indexedDbError instanceof Error && indexedDbError.name === "QuotaExceededError" ? "Device storage is full. The local fallback saved this workspace; export a backup and free device storage soon." : "IndexedDB could not save. The local storage fallback saved this workspace.");
          } catch (fallbackError) {
            setSaveStatus(fallbackError instanceof Error ? fallbackError.message : indexedDbError instanceof Error ? indexedDbError.message : "Could not confirm that notebook changes were saved.");
          }
        }
      })();
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [notebooks, folders, drawings, annotations, progress, selected, page, learnerId, hydrated, recoveryRaw, pageStoreReady, storagePersistenceDenied]);

  useEffect(() => {
    if (!hydrated || !selected) return;
    setProgress((existing) => {
      const current = existing[selected];
      const visitedPages = Array.from(new Set([...(current?.visitedPages ?? []), page])).sort((a, b) => a - b);
      if (current?.lastPage === page && visitedPages.length === (current.visitedPages ?? []).length) return existing;
      return {
        ...existing,
        [selected]: { lastPage: page, visitedPages, lastOpenedAt: new Date().toISOString() },
      };
    });
  }, [selected, page, hydrated]);

  useEffect(() => {
    if (!hydrated || !selected) return;
    let cancelled = false;
    listLocalPdfs().then((documents) => {
      if (cancelled) return;
      const linked = documents.find((document) => document.linkedNotebookId === selected);
      setLinkedPdf(linked ? { id: linked.id, name: linked.name } : null);
      setPdfPageCount(linked?.pageCount ?? 0);
      setSplitPdfPage((current) => Math.min(Math.max(1, current), linked?.pageCount ?? 1));
      setPage((currentPage) => linked ? Math.min(currentPage, linked.pageCount) : Math.min(currentPage, Math.max(1, notebooks.find((item) => item.id === selected)?.pageCount ?? 3)));
    }).catch(() => {
      if (!cancelled) setLinkedPdf(null);
    });
    return () => { cancelled = true; };
  }, [selected, hydrated, notebooks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const syncLiveCanvas = () => {
      if (!liveCanvas) return;
      const rect = liveCanvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (liveCanvas.width !== width || liveCanvas.height !== height) {
        liveCanvas.width = width;
        liveCanvas.height = height;
      }
      const liveContext = liveCanvas.getContext("2d");
      liveContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      strokes.forEach((stroke) => {
        if (!stroke.points.length) return;
        context.save();
        context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
        context.strokeStyle = stroke.color;
        context.lineWidth = stroke.width;
        context.lineCap = "round";
        context.lineJoin = "round";
        if (stroke.points.some((point) => typeof point.pressure === "number")) {
          context.fillStyle = stroke.color;
          drawPressureSmoothStroke(context, stroke.points, stroke.width, strokeSmoothing);
        } else {
          drawSmoothStroke(context, stroke.points, strokeSmoothing);
        }
        context.restore();
      });
      syncLiveCanvas();
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [strokes, strokeSmoothing]);

  useEffect(() => () => {
    if (liveFrameRef.current !== null) window.cancelAnimationFrame(liveFrameRef.current);
  }, []);

  const downloadWorkspaceSnapshot = (raw: string, filename: string) => {
    const blob = new Blob([raw], { type: "application/json;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  const exportCurrentWorkspace = () => {
    if (!learnerId) return;
    const snapshot = {
      learnerId, notebooks, folders, drawings, annotations, progress,
      activeNotebookId: selected, currentPage: page, updatedAt: new Date().toISOString(),
    };
    downloadWorkspaceSnapshot(JSON.stringify(snapshot, null, 2), `rander-workspace-${new Date().toISOString().slice(0, 10)}.json`);
    setSaveStatus("A copy of the current notebook workspace is ready to download.");
  };

  const exportDamagedWorkspace = () => {
    if (!recoveryRaw) return;
    downloadWorkspaceSnapshot(recoveryRaw, `rander-workspace-recovery-${new Date().toISOString().slice(0, 10)}.json`);
    if (window.confirm("The recovery file download was requested. Confirm that it appears in your downloads and is stored safely.")) {
      setRecoveryExported(true);
      setSaveStatus("Recovery copy confirmed. You can now clear the local copy after reviewing it.");
    } else {
      setSaveStatus("The recovery copy was not confirmed. The local copy will remain untouched.");
    }
  };

  const clearExportedRecovery = () => {
    if (!recoveryRaw || !recoveryExported) return;
    if (!window.confirm("Have you exported the recovery copy and do you want to clear the local copy? This cannot be undone.")) return;
    try { clearLocalWorkspaceRecovery(); }
    catch { setSaveStatus("Could not clear the recovery copy. It remains saved on this device."); return; }
    setRecoveryRaw(null);
    setRecoveryExported(false);
    setSaveStatus("The local recovery copy was cleared after export.");
  };

  const restorePreviousWorkspace = () => {
    if (!backupRaw) return;
    if (!window.confirm("The current notebooks will be replaced by the previous copy. The current state will be saved as a backup before restoring. Continue?")) return;
    try {
      restoreLocalWorkspaceBackup();
      const restored = loadLocalLearnerWorkspace(initialNotes);
      setLearnerId(restored.learnerId);
      setNotebooks(restored.notebooks);
      setFolders(restored.folders);
      setDrawings(restored.drawings);
      setAnnotations(restored.annotations);
      setProgress(restored.progress);
      setSelected(restored.activeNotebookId);
      setPage(restored.currentPage);
      setBackupRaw(getLocalWorkspaceBackup());
      setSaveStatus("The previous copy was restored and validated.");
    } catch (error) {
      setSaveStatus(error instanceof Error ? error.message : "Could not restore the previous copy.");
    }
  };

  const addAnnotationAt = (event: MouseEvent<HTMLElement>) => {
    if (!hydrated) return;
    if (measuringAngle) {
      if ((event.target as HTMLElement).closest(".annotation-object, .geometry-instruments")) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const point = {
        x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
        y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
      };
      const next = [...anglePoints, point];
      if (next.length < 3) {
        setAnglePoints(next);
        setSaveStatus(`Select Angle: point ${next.length} of 3`);
        return;
      }
      const angle = createAngleShape(next);
      setAnglePoints([]);
      setMeasuringAngle(false);
      if (!angle) {
        setSaveStatus("These points cannot define an angle. Try again.");
        return;
      }
      const item: LocalAnnotation = {
        id: crypto.randomUUID(), type: "shape", shape: "angle",
        x: angle.x, y: angle.y, width: angle.width, height: angle.height,
        controlPoints: angle.controlPoints, color: penColor, strokeWidth: penWidth,
      };
      setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), item] }));
      setSelectedAnnotationId(item.id);
      setActiveTool("cursor");
      setSaveStatus(`Angle measured: ${Math.round(angle.degrees)}°`);
      return;
    }
    if (activeTool !== "text" && activeTool !== "shape") return;
    if ((event.target as HTMLElement).closest(".annotation-object")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;
    if (activeTool === "text") {
      const text = window.prompt("Enter the text to add:");
      if (!text?.trim()) return;
      const item: LocalAnnotation = { id: crypto.randomUUID(), type: "text", x, y, text: text.trim(), color: "#26334d", ...getNotebookTextStylePatch("body") };
      setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), item] }));
      setSelectedAnnotationId(item.id);
      return;
    }
    const choice = window.prompt("Choose a shape: rectangle, ellipse, or line", "rectangle");
    const shape = choice === "ellipse" || choice === "line" ? choice : "rectangle";
    const item: LocalAnnotation = { id: crypto.randomUUID(), type: "shape", shape, x, y, width: shape === "line" ? 22 : 18, height: shape === "line" ? 0 : 10, color: "#536fe4", strokeWidth: 2 };
    setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), item] }));
    setSelectedAnnotationId(item.id);
  };


  const addGeometryLine = () => {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setActiveTool("cursor");
    setGeometryPlacement({ kind: "line" });
    setSaveStatus("Ruler ready: drag from the start point to the end point.");
  };

  const addGeometryPolygon = (shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square") => {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setActiveTool("cursor");
    setGeometryPlacement({ kind: "polygon", shape });
    setSaveStatus("Drag on the page to set the size and position of the geometric shape.");
  };

  const addCompassCircle = (radiusPercent: number) => {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setActiveTool("cursor");
    setGeometryPlacement({ kind: "circle", radiusPercent });
    setSaveStatus("Compass ready: drag from the circle center to its circumference.");
  };

  const cancelGeometryPlacement = () => {
    geometryPlacementStart.current = null;
    setGeometryPlacement(null);
    setSaveStatus("Geometry tool cancelled.");
  };

  const startGeometryPlacement = (event: PointerEvent<HTMLElement>) => {
    if (!geometryPlacement || (event.target as HTMLElement).closest(".geometry-instruments, .annotation-object")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    geometryPlacementStart.current = {
      pointerId: event.pointerId,
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100,
    };
  };

  const finishGeometryPlacement = (event: PointerEvent<HTMLElement>) => {
    const start = geometryPlacementStart.current;
    const mode = geometryPlacement;
    if (!start || !mode || start.pointerId !== event.pointerId) return;
    geometryPlacementStart.current = null;
    const bounds = event.currentTarget.getBoundingClientRect();
    const end = {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    };
    let item: LocalAnnotation;
    if (mode.kind === "line") {
      const width = Math.max(2, Math.abs(end.x - start.x));
      const height = Math.max(2, Math.abs(end.y - start.y));
      const x = Math.max(width / 2, Math.min(100 - width / 2, (start.x + end.x) / 2));
      const y = Math.max(height / 2, Math.min(100 - height / 2, (start.y + end.y) / 2));
      const controlPoints = [start, end].map((point) => ({
        x: Math.max(0, Math.min(100, ((point.x - (x - width / 2)) / width) * 100)),
        y: Math.max(0, Math.min(100, ((point.y - (y - height / 2)) / height) * 100)),
      }));
      if (Math.hypot(end.x - start.x, end.y - start.y) < 1) {
        setSaveStatus("Drag farther to draw the line.");
        return;
      }
      item = { id: crypto.randomUUID(), type: "shape", shape: "line", x, y, width, height, controlPoints, color: penColor, strokeWidth: penWidth };
    } else if (mode.kind === "polygon") {
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      let width = Math.max(3, maxX - minX);
      let height = Math.max(3, maxY - minY);
      if (mode.shape === "square") {
        const side = Math.min(width * bounds.width / 100, height * bounds.height / 100);
        width = side / bounds.width * 100;
        height = side / bounds.height * 100;
      }
      if (maxX - minX < 2 || maxY - minY < 2) { setSaveStatus("Drag farther to create the shape."); return; }
      item = { id: crypto.randomUUID(), type: "shape", shape: mode.shape, x: (minX + maxX) / 2, y: (minY + maxY) / 2, width, height, controlPoints: defaultShapeControlPoints(mode.shape), color: penColor, strokeWidth: penWidth };
    } else {
      const radiusPx = Math.hypot((end.x - start.x) * bounds.width / 100, (end.y - start.y) * bounds.height / 100);
      const fallbackRadius = mode.radiusPercent * bounds.width / 100;
      const radius = Math.min(radiusPx < 8 ? fallbackRadius : radiusPx,
        start.x * bounds.width / 100, (100 - start.x) * bounds.width / 100,
        start.y * bounds.height / 100, (100 - start.y) * bounds.height / 100);
      if (radius < 4) {
        setSaveStatus("Choose a center slightly away from the page edges to draw the circle.");
        return;
      }
      const diameter = radius * 2;
      item = { id: crypto.randomUUID(), type: "shape", shape: "circle", x: start.x, y: start.y, width: diameter / bounds.width * 100, height: diameter / bounds.height * 100, color: penColor, strokeWidth: penWidth };
    }
    setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), item] }));
    setSelectedAnnotationId(item.id);
    setGeometryPlacement(null);
    setSaveStatus(mode.kind === "line" ? "The line was drawn at the selected position." : mode.kind === "polygon" ? "The geometric shape was created." : "The circle was drawn from the selected center.");
  };

  const addImageFromFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > 8 * 1024 * 1024) { window.alert("The image is too large. Choose an image under 8 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        const item: LocalAnnotation = { id: crypto.randomUUID(), type: "image", x: 50, y: 50, width: Math.min(42, (canvas.width / canvas.height) * 28), height: 28, dataUrl, alt: file.name };
        setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), item] }));
        setSelectedAnnotationId(item.id); setActiveTool("cursor");
      };
      image.onerror = () => window.alert("Could not read the image.");
      image.src = String(reader.result);
    };
    reader.onerror = () => window.alert("Could not load the image.");
    reader.readAsDataURL(file);
  };
  const startAnnotationDrag = (event: PointerEvent<HTMLButtonElement>, annotationId: string) => {
    event.stopPropagation();
    let ids: string[];
    if ((event.shiftKey || multiSelectMode) && selectedAnnotationIds.includes(annotationId)) {
      ids = selectedAnnotationIds.filter((id) => id !== annotationId);
      setSelectedAnnotationIds(ids);
      setSelectedAnnotationId(ids.at(-1) ?? null);
      return;
    } else if (event.shiftKey || multiSelectMode) {
      ids = [...selectedAnnotationIds, annotationId];
      setSelectedAnnotationIds(ids);
      setSelectedAnnotationId(annotationId);
    } else {
      ids = selectedAnnotationIds.includes(annotationId) ? selectedAnnotationIds : [annotationId];
      setSelectedAnnotationIds(ids);
      setSelectedAnnotationId(annotationId);
    }
    if (activeTool !== "cursor" || !paperRef.current || !ids.length) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    annotationGroupDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origins: pageAnnotations.filter((item) => ids.includes(item.id)).map((item) => ({ id: item.id, x: item.x, y: item.y })),
    };
  };

  const moveAnnotation = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = annotationGroupDrag.current;
    if (activeTool !== "cursor" || !drag || drag.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId) || !paperRef.current) return;
    event.preventDefault();
    const bounds = paperRef.current.getBoundingClientRect();
    let dx = ((event.clientX - drag.startX) / bounds.width) * 100;
    let dy = ((event.clientY - drag.startY) / bounds.height) * 100;
    const minX = Math.min(...drag.origins.map((origin) => origin.x));
    const maxX = Math.max(...drag.origins.map((origin) => origin.x));
    const minY = Math.min(...drag.origins.map((origin) => origin.y));
    const maxY = Math.max(...drag.origins.map((origin) => origin.y));
    dx = Math.max(-minX, Math.min(100 - maxX, dx));
    dy = Math.max(-minY, Math.min(100 - maxY, dy));
    const origins = new Map(drag.origins.map((origin) => [origin.id, origin]));
    setAnnotations((items) => ({
      ...items,
      [activeKey]: (items[activeKey] ?? []).map((item) => {
        const origin = origins.get(item.id);
        return origin ? { ...item, x: Math.max(0, Math.min(100, origin.x + dx)), y: Math.max(0, Math.min(100, origin.y + dy)) } : item;
      }),
    }));
  };

  const startAnnotationResize = (event: PointerEvent<HTMLSpanElement>, item: Extract<LocalAnnotation, { type: "shape" | "image" }>) => {
    if (activeTool !== "cursor" || !paperRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    resizingAnnotationId.current = item.id;
    resizeStart.current = { x: event.clientX, y: event.clientY, width: item.width, height: item.height };
    const target = event.currentTarget.parentElement;
    target?.setPointerCapture(event.pointerId);
    setSelectedAnnotationId(item.id);
  };

  const resizeAnnotation = (event: PointerEvent<HTMLButtonElement>, annotationId: string) => {
    const start = resizeStart.current;
    if (!start || resizingAnnotationId.current !== annotationId || !event.currentTarget.hasPointerCapture(event.pointerId) || !paperRef.current) return;
    event.preventDefault();
    const bounds = paperRef.current.getBoundingClientRect();
    const deltaX = ((event.clientX - start.x) / bounds.width) * 200;
    const deltaY = ((event.clientY - start.y) / bounds.height) * 200;
    setAnnotations((items) => ({
      ...items,
      [activeKey]: (items[activeKey] ?? []).map((item) => {
        if (item.id !== annotationId || (item.type !== "shape" && item.type !== "image")) return item;
        const nextWidth = Math.max(2, Math.min(100, start.width + deltaX));
        const nextHeight = item.type === "shape" && item.shape === "line" ? Math.max(1.5, start.height) : Math.max(2, Math.min(100, start.height + deltaY));
        if (item.type === "shape" && (item.shape === "square" || item.shape === "circle")) {
          const sidePixels = Math.max(nextWidth * bounds.width / 100, nextHeight * bounds.height / 100);
          return { ...item, width: Math.min(100, sidePixels / bounds.width * 100), height: Math.min(100, sidePixels / bounds.height * 100) };
        }
        return { ...item, width: nextWidth, height: nextHeight };
      }),
    }));
  };

  const finishAnnotationResize = (event: PointerEvent<HTMLButtonElement>, annotationId: string) => {
    annotationGroupDrag.current = null;
    if (resizingAnnotationId.current !== annotationId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    resizingAnnotationId.current = null;
    resizeStart.current = null;
    annotationGroupDrag.current = null;
  };

  const startShapePointEdit = (event: PointerEvent<SVGCircleElement>, annotationId: string, pointIndex: number) => {
    if (activeTool !== "cursor") return;
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    shapePointDrag.current = { annotationId, pointIndex, pointerId: event.pointerId };
    setSelectedAnnotationId(annotationId);
  };

  const moveShapePoint = (event: PointerEvent<SVGCircleElement>) => {
    const drag = shapePointDrag.current;
    if (!drag || drag.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault(); event.stopPropagation();
    const bounds = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    const point = {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    };
    setAnnotations((items) => ({ ...items, [activeKey]: (items[activeKey] ?? []).map((item) => {
      if (item.id !== drag.annotationId || item.type !== "shape") return item;
      const points = item.controlPoints ?? defaultShapeControlPoints(item.shape);
      return { ...item, controlPoints: points.map((entry, index) => index === drag.pointIndex ? point : entry) };
    }) }));
  };

  const finishShapePointEdit = (event: PointerEvent<SVGCircleElement>) => {
    if (shapePointDrag.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    shapePointDrag.current = null;
  };

  const editSelectedAnnotation = () => {
    const selectedItem = pageAnnotations.find((item) => item.id === selectedAnnotationId);
    if (!selectedItem || selectedItem.type !== "text") return;
    const text = window.prompt("Edit text:", selectedItem.text);
    if (text === null || !text.trim()) return;
    setAnnotations((items) => ({ ...items, [activeKey]: (items[activeKey] ?? []).map((item) => item.id === selectedItem.id && item.type === "text" ? { ...item, text: text.trim() } : item) }));
  };

  const updateSelectedTextAnnotation = (patch: Partial<Pick<Extract<LocalAnnotation, { type: "text" }>, "fontSize" | "lineHeight" | "fontWeight" | "stylePreset">>) => {
    if (!selectedAnnotationId) return;
    setAnnotations((items) => ({
      ...items,
      [activeKey]: (items[activeKey] ?? []).map((item) =>
        item.id === selectedAnnotationId && item.type === "text" ? { ...item, ...patch } : item
      ),
    }));
  };

  const duplicateSelectedAnnotation = () => {
    const selectedIds = selectedAnnotationIds.length ? selectedAnnotationIds : selectedAnnotationId ? [selectedAnnotationId] : [];
    const copies = pageAnnotations.filter((item) => selectedIds.includes(item.id)).map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      x: Math.min(94, item.x + 3),
      y: Math.min(94, item.y + 3),
    } as LocalAnnotation));
    if (!copies.length) return;
    setAnnotations((items) => ({ ...items, [activeKey]: [...(items[activeKey] ?? []), ...copies] }));
    setSelectedAnnotationIds(copies.map((item) => item.id));
    setSelectedAnnotationId(copies[0].id);
    setSaveStatus(copies.length > 1 ? "Selected items were duplicated as a group." : "An independent copy of the items was created.");
  };

  const deleteSelectedAnnotation = () => {
    const selectedIds = selectedAnnotationIds.length ? selectedAnnotationIds : selectedAnnotationId ? [selectedAnnotationId] : [];
    if (!selectedIds.length) return;
    setAnnotations((items) => ({ ...items, [activeKey]: (items[activeKey] ?? []).filter((item) => !selectedIds.includes(item.id)) }));
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
  };

  const updateSelectedShape = (patch: Partial<Extract<LocalAnnotation, { type: "shape" }>>) => {
    if (!selectedAnnotationId) return;
    setAnnotations((items) => ({ ...items, [activeKey]: (items[activeKey] ?? []).map((item) => item.id === selectedAnnotationId && item.type === "shape" ? { ...item, ...patch } : item) }));
  };


  const calibrateSelectedShape = () => {
    if (!selectedShapeAnnotation || !isClosedPolygonShape(selectedShapeAnnotation.shape)) return;
    const page = paperRef.current?.getBoundingClientRect();
    const aspect = page ? (selectedShapeAnnotation.width / selectedShapeAnnotation.height) * (page.width / page.height) : selectedShapeAnnotation.width / selectedShapeAnnotation.height;
    const measure = measurePolygonGeometry(selectedShapeAnnotation.controlPoints ?? defaultShapeControlPoints(selectedShapeAnnotation.shape), aspect);
    const firstSide = measure?.sides[0]?.length ?? 0;
    if (firstSide <= 0) return;
    const entered = window.prompt("Enter the real length of the first side and its unit, for example 5 cm, 120 mm, or 1.2 m", selectedShapeAnnotation.measurementScale && selectedShapeAnnotation.measurementUnit ? `5 ${selectedShapeAnnotation.measurementUnit}` : "5 cm");
    if (entered === null) return;
    const calibration = parsePolygonCalibration(entered, firstSide);
    if (!calibration) {
      window.alert("Invalid format. Enter a positive number followed by mm, cm, or m, for example 5 cm.");
      return;
    }
    updateSelectedShape({ measurementScale: calibration.scale, measurementUnit: calibration.unit, showSideMeasures: true, showAreaMeasures: true });
  };

  const clearSelectedShapeCalibration = () => updateSelectedShape({ measurementScale: undefined, measurementUnit: undefined });
  const startShapeRotation = (event: PointerEvent<HTMLSpanElement>, item: Extract<LocalAnnotation, { type: "shape" }>) => {
    if (activeTool !== "cursor" || !paperRef.current) return;
    event.preventDefault(); event.stopPropagation();
    const bounds = paperRef.current.getBoundingClientRect();
    const centerX = bounds.left + (item.x / 100) * bounds.width;
    const centerY = bounds.top + (item.y / 100) * bounds.height;
    const startAngle = Math.atan2(event.clientY - centerY, event.clientX - centerX);
    shapeRotationDrag.current = { annotationId: item.id, pointerId: event.pointerId, centerX, centerY, startAngle, startRotation: item.rotation ?? 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedAnnotationId(item.id);
  };

  const moveShapeRotation = (event: PointerEvent<HTMLSpanElement>) => {
    const drag = shapeRotationDrag.current;
    if (!drag || drag.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault(); event.stopPropagation();
    const angle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX);
    let angleDelta = angle - drag.startAngle;
    if (angleDelta > Math.PI) angleDelta -= Math.PI * 2;
    if (angleDelta < -Math.PI) angleDelta += Math.PI * 2;
    const delta = (angleDelta * 180) / Math.PI;
    updateSelectedShape({ rotation: drag.startRotation + delta });
  };

  const finishShapeRotation = (event: PointerEvent<HTMLSpanElement>) => {
    if (shapeRotationDrag.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    shapeRotationDrag.current = null;
  };

  const clearLiveCanvas = () => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (context) context.clearRect(0, 0, canvas.width, canvas.height);
    livePendingPointsRef.current = [];
    lastLivePointRef.current = null;
    if (liveFrameRef.current !== null) {
      window.cancelAnimationFrame(liveFrameRef.current);
      liveFrameRef.current = null;
    }
  };

  const flushLiveInk = () => {
    liveFrameRef.current = null;
    const stroke = activeStrokeRef.current;
    const canvas = liveCanvasRef.current;
    if (!stroke || !canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    const resized = canvas.width !== width || canvas.height !== height;
    if (resized) {
      canvas.width = width;
      canvas.height = height;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      lastLivePointRef.current = null;
      livePendingPointsRef.current = [...stroke.points];
    }
    const points = livePendingPointsRef.current;
    if (!points.length) return;
    if (stroke.erase) {
      drawEraserPreview(
        context,
        canvasRef.current,
        stroke.points,
        stroke.width,
        rect.width,
        rect.height,
      );
    } else {
      context.save();
      context.globalCompositeOperation = "source-over";
      context.strokeStyle = stroke.color;
      context.fillStyle = stroke.color;
      context.globalAlpha = stroke.color.toLowerCase() === "#fff59d" ? 0.52 : 1;
      context.lineWidth = stroke.width;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.fillStyle = stroke.color;
      lastLivePointRef.current = drawPressureStrokeSamples(context, lastLivePointRef.current, points, stroke.width);
      context.restore();
    }
    livePendingPointsRef.current = [];
  };

  const scheduleLiveInk = () => {
    if (liveFrameRef.current !== null) return;
    liveFrameRef.current = window.requestAnimationFrame(flushLiveInk);
  };

  const startDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !hydrated || !shouldAcceptDrawingPointer(event.pointerType, ignoreTouchWhileDrawing)) return;
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerIdRef.current = event.pointerId;
    const color = activeTool === "highlighter" || activeTool === "yellow-highlight"
      ? highlighterColor
      : activeTool === "black-ink" ? "#242832"
      : activeTool === "blue-ink" ? "#315de8"
      : penColor;
    const width = activeTool === "eraser" ? 22
      : activeTool === "highlighter" || activeTool === "yellow-highlight" ? highlighterWidth
      : penWidth;
    const rect = event.currentTarget.getBoundingClientRect();
    const points = collectPointerPoints(event.nativeEvent, rect);
    const first = points[0] ?? { x: event.clientX - rect.left, y: event.clientY - rect.top };
    activeStrokeRef.current = { points: [first], color, width, erase: activeTool === "eraser" };
    clearLiveCanvas();
    livePendingPointsRef.current = [first];
    scheduleLiveInk();
  };

  const continueDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current;
    if (!stroke || !isActiveDrawingPointer(activePointerIdRef.current, event.pointerId)) return;
    const points = collectPointerPoints(event.nativeEvent, event.currentTarget.getBoundingClientRect());
    const appended = appendStrokeSamples([stroke.points[stroke.points.length - 1]], points);
    if (appended.length < 2) return;
    const freshPoints = appended.slice(1);
    stroke.points.push(...freshPoints);
    livePendingPointsRef.current.push(...freshPoints);
    scheduleLiveInk();
  };

  const cancelDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isActiveDrawingPointer(activePointerIdRef.current, event.pointerId)) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    clearLiveCanvas();
    setSaveStatus("Incomplete drawing cancelled.");
  };

  const finishDrawing = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isActiveDrawingPointer(activePointerIdRef.current, event.pointerId)) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const completedStroke = activeStrokeRef.current;
    if (completedStroke) {
      if (liveFrameRef.current !== null) {
        window.cancelAnimationFrame(liveFrameRef.current);
        liveFrameRef.current = null;
      }
      const finalPoints = collectPointerPoints(event.nativeEvent, event.currentTarget.getBoundingClientRect());
      const finalAppended = appendStrokeSamples([completedStroke.points[completedStroke.points.length - 1]], finalPoints);
      if (finalAppended.length > 1) {
        const finalSamples = finalAppended.slice(1);
        completedStroke.points.push(...finalSamples);
        livePendingPointsRef.current.push(...finalSamples);
      }
      flushLiveInk();
      const committedStroke = { ...completedStroke, points: [...completedStroke.points] };
      const canRecognize = smartShapes && !committedStroke.erase && activeTool !== "highlighter" && activeTool !== "yellow-highlight";
      const recognized = canRecognize ? recognizeGeometry(committedStroke.points) : null;
      const canvasBounds = canvasRef.current?.getBoundingClientRect();
      const paperBounds = paperRef.current?.getBoundingClientRect();
      if (recognized && recognized.confidence >= 0.82 && canvasBounds && paperBounds && paperBounds.width > 0 && paperBounds.height > 0) {
        const item: LocalAnnotation = {
          id: crypto.randomUUID(),
          type: "shape",
          shape: recognized.shape,
          x: ((canvasBounds.left - paperBounds.left + recognized.centerX) / paperBounds.width) * 100,
          y: ((canvasBounds.top - paperBounds.top + recognized.centerY) / paperBounds.height) * 100,
          width: Math.max(2, (recognized.width / paperBounds.width) * 100),
          height: Math.max(1.5, (recognized.height / paperBounds.height) * 100),
          color: committedStroke.color,
          strokeWidth: Math.max(1.5, committedStroke.width),
          rotation: recognized.rotation,
          ...(recognized.controlPoints ? { controlPoints: recognized.controlPoints } : {}),
        };
        const shapeNames: Record<string, string> = {
          line: "Line", arrow: "Arrow", arc: "Arc", curve: "Curve",
          ellipse: "Ellipse", circle: "Circle", rectangle: "Rectangle",
          square: "Square", triangle: "Triangle", diamond: "Diamond",
          pentagon: "Pentagon", hexagon: "Hexagon",
        };
        setAnnotations((existing) => ({ ...existing, [activeKey]: [...(existing[activeKey] ?? []), item] }));
        setSelectedAnnotationId(item.id);
        setActiveTool("cursor");
        setSaveStatus(`Smart recognition converted the drawing into ${shapeNames[recognized.shape] ?? "geometric shape"} that can be edited.`);
        clearLiveCanvas();
      } else {
        setDrawings((existing) => ({
          ...existing,
          [activeKey]: [...(existing[activeKey] ?? []), committedStroke],
        }));
      }
    }
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
  };

  useEffect(() => {
    if (!activeStrokeRef.current) clearLiveCanvas();
  }, [strokes]);

  const folderDescendants = useCallback((folderId: string): Set<string> => {
    const found = new Set<string>([folderId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const folder of folders) if (folder.parentId && found.has(folder.parentId) && !found.has(folder.id)) { found.add(folder.id); changed = true; }
    }
    return found;
  }, [folders]);

  const allFolderRows = useMemo(() => {
    const rows: Array<{ folder: LocalFolder; depth: number }> = [];
    const visited = new Set<string>();
    const walk = (parentId: string | null, depth: number) => {
      for (const folder of folders.filter((item) => (item.parentId ?? null) === parentId)) {
        if (visited.has(folder.id)) continue;
        visited.add(folder.id); rows.push({ folder, depth }); walk(folder.id, depth + 1);
      }
    };
    walk(null, 0);
    for (const folder of folders) if (!visited.has(folder.id)) rows.push({ folder, depth: 0 });
    return rows;
  }, [folders]);

  const folderRows = useMemo(() => {
    const rows: Array<{ folder: LocalFolder; depth: number }> = [];
    const visited = new Set<string>();
    const walk = (parentId: string | null, depth: number) => {
      for (const folder of folders.filter((item) => (item.parentId ?? null) === parentId)) {
        if (visited.has(folder.id)) continue;
        visited.add(folder.id); rows.push({ folder, depth });
        if (expandedFolderIds.includes(folder.id)) walk(folder.id, depth + 1);
      }
    };
    walk(null, 0);
    for (const folder of folders) if (!visited.has(folder.id)) rows.push({ folder, depth: 0 });
    return rows;
  }, [folders, expandedFolderIds]);

  const notes = useMemo(
    () => notebooks.filter((note) => {
      const descendants = activeFolderId && !["__unfiled__", "__favorites__"].includes(activeFolderId) ? folderDescendants(activeFolderId) : null;
      const inFolder = activeFolderId === "__unfiled__" ? !note.folderId : activeFolderId === "__favorites__" ? Boolean(note.isFavorite) : descendants ? Boolean(note.folderId && descendants.has(note.folderId)) : true;
      const needle = query.trim().toLowerCase();
      const matchesQuery = !needle || (note.title + note.subject + note.meta).toLowerCase().includes(needle) || Object.values(note.pageTitles ?? {}).some((title) => title.toLowerCase().includes(needle));
      return inFolder && matchesQuery;
    }),
    [query, notebooks, activeFolderId, folderDescendants],
  );
  const activeNotebook = notebooks.find((note) => note.id === selected) ?? notebooks[0];
  const pageCount = linkedPdf ? (pdfPageCount || 1) : Math.max(1, activeNotebook?.pageCount ?? 1);
  const visiblePageNumbers = useMemo(() => getNotebookThumbnailPageNumbers(pageCount, page, activeNotebook?.bookmarkedPages ?? [], showBookmarkedOnly), [pageCount, page, showBookmarkedOnly, activeNotebook?.bookmarkedPages]);
  useEffect(() => { setSelectedPageNumbers([]); setPageSelectMode(false); setShowBookmarkedOnly(false); }, [selected]);
  const createFolder = () => {
    const title = window.prompt("New folder name:");
    if (!title?.trim()) return;
    const parentId = activeFolderId && !["__unfiled__", "__favorites__"].includes(activeFolderId) ? activeFolderId : null;
    const folder: LocalFolder = { id: `folder-${Date.now()}`, title: title.trim(), color: ["#6c83ed", "#3eaa9b", "#a17be7", "#d59b4a"][folders.length % 4], createdAt: new Date().toISOString(), parentId };
    setFolders((items) => [...items, folder]);
    setActiveFolderId(folder.id);
    if (parentId) setExpandedFolderIds((items) => items.includes(parentId) ? items : [...items, parentId]);
  };

  const renameActiveFolder = () => {
    const folder = folders.find((item) => item.id === activeFolderId);
    if (!folder) return;
    const title = window.prompt("Folder name:", folder.title);
    if (title?.trim()) setFolders((items) => items.map((item) => item.id === folder.id ? { ...item, title: title.trim() } : item));
  };

  const deleteActiveFolder = () => {
    const folder = folders.find((item) => item.id === activeFolderId);
    if (!folder || !window.confirm(`Delete folder "${folder.title}"? Its notebooks will remain in the library without a folder.`)) return;
    setFolders((items) => items.filter((item) => item.id !== folder.id).map((item) => item.parentId === folder.id ? { ...item, parentId: folder.parentId ?? null } : item));
    setNotebooks((items) => items.map((item) => item.folderId === folder.id ? { ...item, folderId: folder.parentId ?? null } : item));
    setExpandedFolderIds((items) => items.filter((id) => id !== folder.id));
    setActiveFolderId(null);
  };

  const moveNotebookToFolder = (folderId: string) => {
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, folderId: folderId || null } : item));
    setActiveFolderId(folderId || "__unfiled__");
    if (folderId) setExpandedFolderIds(allFolderRows.map((row) => row.folder.id));
  };
  const toggleNotebookFavorite = () => setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, isFavorite: !item.isFavorite } : item));
  const saveCurriculumLink = (curriculumLink: NotebookCurriculumLink) => {
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, curriculumLink } : item));
    setShowCurriculumEditor(false);
    setSaveStatus("The notebook is linked to the curriculum and lesson source.");
  };
  const openCurriculumSource = () => {
    const source = activeNotebook?.curriculumLink;
    if (!linkedPdf || !source?.pdfPageStart) return;
    if (source.pdfDocumentId && source.pdfDocumentId !== linkedPdf.id) {
      setSaveStatus("The linked PDF has changed. Update the lesson link to select source pages from the current file.");
      return;
    }
    setSplitPdfPage(Math.min(Math.max(1, source.pdfPageStart), pdfPageCount || source.pdfPageStart));
    setSplitView(true);
    setSaveStatus("The lesson source page is open beside the notebook.");
  };
  const clearCurriculumLink = () => {
    if (!window.confirm("Remove this notebook's curriculum link? Notes and pages will not be deleted.")) return;
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, curriculumLink: undefined } : item));
    setShowCurriculumEditor(false);
  };
  const togglePageBookmark = () => setNotebooks((items) => items.map((item) => { if (item.id !== selected) return item; const pages = new Set(item.bookmarkedPages ?? []); if (pages.has(page)) pages.delete(page); else pages.add(page); return { ...item, bookmarkedPages: [...pages].sort((a, b) => a - b) }; }));
  const toggleFolderExpanded = (folderId: string) => setExpandedFolderIds((items) => items.includes(folderId) ? items.filter((id) => id !== folderId) : [...items, folderId]);

  const lesson = lessonContent[selected] ?? { title: activeNotebook?.title ?? "New notebook", subtitle: activeNotebook ? `${activeNotebook.subject} / ${activeNotebook.meta}` : "Personal notebook", heading: activeNotebook?.title ?? "My notes", body: activeNotebook ? `مساحة تدوين مخصصة لمادة ${activeNotebook.subject}. اكتب ملاحظاتك وارسم المخططات وأضف الصور على الصفحة مباشرة.` : "ابدأ بإنشاء دفتر جديد لتدوين ملاحظاتك.", example: "", note: "يمكنك الكتابة والرسم وإضافة الأشكال والصور بحرية. تُحفظ تغييراتك على هذا الجهاز." };
  const isSampleLesson = Object.prototype.hasOwnProperty.call(lessonContent, selected);
  const notebookTemplate = getNotebookTemplate(activeNotebook?.template)?.id ?? (/رياضيات|math|فيزياء|physics|كيمياء|chemistry/i.test(activeNotebook?.subject ?? "") ? "grid" : /انجليزي|إنجليزي|english/i.test(activeNotebook?.subject ?? "") ? "english-four-line" : "lined");
  const notebookPageCount = Math.max(1, activeNotebook?.pageCount ?? 1);
  const toolNames: Record<string, string> = {
    cursor: "Select", pen: "Pen", highlighter: "Highlighter", eraser: "Eraser", text: "Text",
    shape: "Shapes", image: "Image", "blue-ink": "Blue ink", "black-ink": "Black ink", "yellow-highlight": "Highlighter Yellow",
  };

  const createNotebookFromTemplate = (templateId: NotebookTemplateId) => {
    const definition = getNotebookTemplate(templateId);
    if (!definition) return;
    const now = new Date().toISOString();
    const id = `note-${crypto.randomUUID()}`;
    const created: Notebook = {
      id, title: definition.name + " notebook", subject: definition.subject, meta: "Personal notebook",
      date: "Today", template: templateId, pageCount: 100,
      folderId: activeFolderId && !["__unfiled__", "__favorites__"].includes(activeFolderId) ? activeFolderId : null,
      createdAt: now, lastActivityAt: now,
    };
    setNotebooks((items) => [...items, created]);
    setSelected(id);
    setPage(1);
    setShowPageNavigator(false);
    setTemplatePickerOpen(false);
    setSaveStatus("A new 100-page notebook is ready.");
    void requestNotebookStoragePersistence().then((persistent) => {
      if (persistent === false) setStoragePersistenceDenied(true);
      else setStoragePersistenceDenied(false);
    });
  };

  const addNotebookPage = () => {
    if (linkedPdf || !activeNotebook) return;
    if (pageCount >= MAX_NOTEBOOK_PAGES) { window.alert(`This notebook has reached the current local limit of ${MAX_NOTEBOOK_PAGES} pages.`); return; }
    const nextPage = pageCount + 1;
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, pageCount: nextPage, pageTitles: { ...item.pageTitles, [String(nextPage)]: "New page" } } : item));
    setPage(nextPage);
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
    setSaveStatus("A new page was added to the notebook.");
  };

  const duplicateCurrentPage = () => {
    if (linkedPdf || !activeNotebook) return;
    if (pageCount >= MAX_NOTEBOOK_PAGES) { window.alert(`This notebook has reached the current local limit of ${MAX_NOTEBOOK_PAGES} pages.`); return; }
    const nextPage = pageCount + 1;
    setDrawings((items) => duplicateNotebookPage(items, selected, page, nextPage));
    setAnnotations((items) => duplicateNotebookPage(items, selected, page, nextPage));
    const sourceTitle = activeNotebook.pageTitles?.[String(page)] ?? `Page ${page}`;
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, pageCount: nextPage, pageTitles: { ...item.pageTitles, [String(nextPage)]: `${sourceTitle} - Copy` } } : item));
    setPage(nextPage);
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
    setSaveStatus("The page was duplicated with its drawings and annotations.");
  };

  const deleteCurrentPage = () => {
    if (linkedPdf || !activeNotebook || pageCount <= 1) return;
    if (!window.confirm(`Delete page ${page} and all its contents? This cannot be undone after the page history is closed.`)) return;
    setDrawings((items) => deleteNotebookPage(items, selected, page));
    setAnnotations((items) => deleteNotebookPage(items, selected, page));
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, pageCount: pageCount - 1, pageTitles: deletePageTitle(item.pageTitles, page), bookmarkedPages: (item.bookmarkedPages ?? []).filter((value) => value !== page).map((value) => value > page ? value - 1 : value) } : item));
    setProgress((items) => {
      const current = items[selected];
      if (!current) return items;
      const visitedPages = current.visitedPages.filter((value) => value !== page).map((value) => value > page ? value - 1 : value);
      return { ...items, [selected]: { ...current, lastPage: Math.min(pageCount - 1, Math.max(1, current.lastPage > page ? current.lastPage - 1 : current.lastPage === page ? Math.min(page, pageCount - 1) : current.lastPage)), visitedPages } };
    });
    setPage((current) => Math.max(1, current > page ? current - 1 : current === page ? Math.min(page, pageCount - 1) : current));
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
    setSaveStatus("The page was deleted and the remaining pages were reordered.");
  };

  const togglePageSelection = (pageNumber: number) => setSelectedPageNumbers((items) => items.includes(pageNumber) ? items.filter((value) => value !== pageNumber) : [...items, pageNumber].sort((a, b) => a - b));

  const deleteSelectedPages = () => {
    if (linkedPdf || !activeNotebook || selectedPageNumbers.length === 0) return;
    if (selectedPageNumbers.length >= pageCount) { window.alert("At least one page must remain in the notebook."); return; }
    const removed = [...selectedPageNumbers].sort((a, b) => b - a);
    if (!window.confirm(`Delete ${removed.length} selected pages and all their contents?`)) return;
    setDrawings((current) => removed.reduce((map, pageNumber) => deleteNotebookPage(map, selected, pageNumber), current));
    setAnnotations((current) => removed.reduce((map, pageNumber) => deleteNotebookPage(map, selected, pageNumber), current));
    const removedAscending = [...removed].sort((a, b) => a - b);
    const nextCount = pageCount - removed.length;
    const remap = (value: number) => value - removedAscending.filter((removedPage) => removedPage < value).length;
    const currentWasRemoved = removedAscending.includes(page);
    const nextPage = currentWasRemoved ? Math.min(page, nextCount) : Math.max(1, remap(page));
    setNotebooks((items) => items.map((item) => {
      if (item.id !== selected) return item;
      let titles = item.pageTitles;
      let bookmarks = item.bookmarkedPages ?? [];
      for (const pageNumber of removed) {
        titles = deletePageTitle(titles, pageNumber);
        bookmarks = bookmarks.filter((value) => value !== pageNumber).map((value) => value > pageNumber ? value - 1 : value);
      }
      return { ...item, pageCount: nextCount, pageTitles: titles, bookmarkedPages: bookmarks };
    }));
    setProgress((items) => {
      const current = items[selected];
      if (!current) return items;
      const visitedPages = current.visitedPages.filter((value) => !removedAscending.includes(value)).map(remap).sort((a, b) => a - b);
      return { ...items, [selected]: { ...current, lastPage: removedAscending.includes(current.lastPage) ? nextPage : remap(current.lastPage), visitedPages } };
    });
    setPage(nextPage);
    setSelectedPageNumbers([]);
    setPageSelectMode(false);
    setSaveStatus("Selected pages were deleted and the notebook content was reordered.");
  };

  const renameCurrentPage = () => {
    if (linkedPdf || !activeNotebook) return;
    const currentTitle = activeNotebook.pageTitles?.[String(page)] ?? `Page ${page}`;
    const title = window.prompt("Page name:", currentTitle);
    if (!title?.trim()) return;
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, pageTitles: { ...item.pageTitles, [String(page)]: title.trim() } } : item));
  };

  const reorderCurrentPage = (direction: -1 | 1) => {
    if (linkedPdf || !activeNotebook) return;
    const target = page + direction;
    if (target < 1 || target > pageCount) return;
    setDrawings((items) => moveNotebookPage(items, selected, pageCount, page, target));
    setAnnotations((items) => moveNotebookPage(items, selected, pageCount, page, target));
    setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, pageTitles: movePageTitles(item.pageTitles, pageCount, page, target), bookmarkedPages: (item.bookmarkedPages ?? []).map((value) => value === page ? target : direction > 0 && value > page && value <= target ? value - 1 : direction < 0 && value >= target && value < page ? value + 1 : value).sort((a, b) => a - b) } : item));
    setProgress((items) => {
      const current = items[selected];
      if (!current) return items;
      const move = (value: number) => value === page ? target : direction > 0 && value > page && value <= target ? value - 1 : direction < 0 && value >= target && value < page ? value + 1 : value;
      return { ...items, [selected]: { ...current, lastPage: move(current.lastPage), visitedPages: current.visitedPages.map(move).sort((a, b) => a - b) } };
    });
    setPage(target);
    setSelectedAnnotationId(null);
    setSelectedAnnotationIds([]);
    setSaveStatus("The page and its contents were reordered.");
  };

  const undo = history.undo;
  const redo = history.redo;

  useEffect(() => {
    const handleWorkspaceKeys = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing = target instanceof HTMLElement && (
        target.isContentEditable || Boolean(target.closest("input, textarea, select, [contenteditable='true']"))
      );
      if (isEditing) return;

      if ((event.metaKey || event.ctrlKey) && ((event.key.toLowerCase() === "z" && event.shiftKey) || event.key.toLowerCase() === "y")) {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
        return;
      }
      if (event.key === "Escape") {
        if (geometryPlacement) cancelGeometryPlacement();
        if (measuringAngle) {
          setMeasuringAngle(false);
          setAnglePoints([]);
        }
        setSelectedAnnotationId(null);
        setActiveTool("cursor");
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const shortcuts: Record<string, string> = {
        v: "cursor",
        p: "pen",
        h: "highlighter",
        e: "eraser",
        t: "text",
        s: "shape",
      };
      const nextTool = shortcuts[event.key.toLowerCase()];
      if (nextTool) {
        event.preventDefault();
        setActiveTool(nextTool);
      }
    };
    window.addEventListener("keydown", handleWorkspaceKeys);
    return () => window.removeEventListener("keydown", handleWorkspaceKeys);
  // Workspace shortcuts intentionally operate on the current page and selected notebook.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, geometryPlacement, measuringAngle, undo, redo]);

  if (hydrated && !activeNotebook) {
    return (
      <main className="workspace" dir="rtl">
        <section className="main-area" style={{ minHeight: "100svh", alignItems: "center", justifyContent: "center", padding: 32 }}>
          <div style={{ width: "min(100%, 520px)", textAlign: "center", padding: 36, border: "1px solid #344363", borderRadius: 24, background: "#151e33", color: "#eaf0ff" }}>
            <Icon name="book" size={34} />
            <h1 style={{ margin: "18px 0 8px", fontSize: 24 }}>لا توجد دفاتر مفتوحة</h1>
            <p style={{ margin: "0 0 22px", color: "#aab8d8", lineHeight: 1.8 }}>أنشئ دفتراً من المكتبة، وستظهر هنا دفاترك التي بدأت باستخدامها.</p>
            <Link href="/library" className="new-note" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", padding: "0 22px" }}>فتح دفاتري</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="workspace" dir="ltr">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-symbol"><Icon name="brand" size={28} strokeWidth={2.5} /></div>
          <div><strong>Rander</strong><span>Learning Space</span></div>
        </div>
        {hydrated && <section className="workspace-recovery" aria-label="Notebook data recovery">
          <strong>Your data protection</strong>
          <button type="button" onClick={exportCurrentWorkspace} disabled={!learnerId || Boolean(recoveryRaw)}>Export current notebooks</button>
          {recoveryRaw && <div className="workspace-recovery-warning">
            <p>Study workspace data needs review. Export the damaged copy before clearing or attempting repairs.</p>
            <button type="button" onClick={exportDamagedWorkspace}>Export recovery copy</button>
            {recoveryExported && <button type="button" className="workspace-recovery-secondary" onClick={clearExportedRecovery}>Clear copy after export</button>}
          </div>}
          {backupRaw && <div className="workspace-recovery-backup">
            <p>A previous backup is saved on this device.</p>
            <button type="button" onClick={restorePreviousWorkspace}>Restore previous copy</button>
            <button type="button" className="workspace-recovery-secondary" onClick={() => downloadWorkspaceSnapshot(backupRaw, `rander-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`)}>Export backup copy</button>
          </div>}
        </section>}
        <button className="new-note" type="button" onClick={() => setTemplatePickerOpen(true)}><Icon name="plus" size={17} /> <span>New notebook</span></button>
        <nav className="workspace-nav" aria-label="Main navigation">
          <Link className="workspace-nav-link" href="/dashboard"><Icon name="home" size={17} /> Home</Link>
          <Link className="workspace-nav-link" href="/library"><Icon name="pen" size={17} /> Notebooks</Link>
          <Link className="workspace-nav-link" href="/curriculum"><Icon name="library" size={17} /> Curriculum</Link>
          <Link className="workspace-nav-link" href="/reader"><Icon name="book" size={17} /> PDF Library</Link>
        </nav>
        <div className="sidebar-section-title"><span>My Library</span><span className="sidebar-section-actions"><button aria-label="Create folder" title="Create folder" onClick={createFolder}><Icon name="plus" size={14} /></button><button aria-label="Show or hide the list" onClick={() => setShowOutline(!showOutline)}><Icon name={showOutline ? "chevron-down" : "chevron-right"} size={16} /></button></span></div>
        {showOutline && <>
          <div className="folder-filter-list">
              <button className={activeFolderId === null ? "folder-filter active" : "folder-filter"} onClick={() => setActiveFolderId(null)}><Icon name="library" size={14} /><span>All notebooks</span><small>{notebooks.length}</small></button>
              <button className={activeFolderId === "__favorites__" ? "folder-filter active" : "folder-filter"} onClick={() => setActiveFolderId("__favorites__")}><Icon name="bookmark" size={14} /><span>Favorites</span><small>{notebooks.filter((note) => note.isFavorite).length}</small></button>
              {folderRows.map(({folder,depth}) => <div className="folder-filter-row" key={folder.id}>
                <button className={activeFolderId === folder.id ? "folder-filter active" : "folder-filter"} style={{ paddingInlineStart: 9 + depth * 13 }} onClick={() => setActiveFolderId(folder.id)}><span className="folder-color-dot" style={{ background: folder.color }} /><span>{folder.title}</span><small>{notebooks.filter((note) => note.folderId === folder.id).length}</small></button>
                <span className="folder-inline-actions"><button onClick={() => toggleFolderExpanded(folder.id)} title="Expand or collapse folder" aria-label="Expand or collapse folder"><Icon name={expandedFolderIds.includes(folder.id) ? "chevron-down" : "chevron-right"} size={12} /></button>{activeFolderId === folder.id && <><button onClick={createFolder} title="Create subfolder" aria-label="Create subfolder"><Icon name="plus" size={12} /></button><button onClick={renameActiveFolder} title="Rename folder" aria-label="Rename folder"><Icon name="type" size={12} /></button><button onClick={deleteActiveFolder} title="Delete folder" aria-label="Delete folder"><Icon name="trash" size={12} /></button></>}</span>
              </div>)}
              <button className={activeFolderId === "__unfiled__" ? "folder-filter active" : "folder-filter"} onClick={() => setActiveFolderId("__unfiled__")}><Icon name="file" size={14} /><span>Unfiled</span><small>{notebooks.filter((note) => !note.folderId).length}</small></button>
            </div>
            <label className="search-box"><Icon name="search" size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notebooks" /></label>
          <div className="note-list">
            {notes.map((note) => { const pageMatch = query.trim() ? Object.entries(note.pageTitles ?? {}).find(([, title]) => title.toLowerCase().includes(query.trim().toLowerCase())) : undefined; return <button key={note.id} className={selected === note.id ? "note-item selected" : "note-item"} onClick={() => { setSelected(note.id); setPage(pageMatch ? Number(pageMatch[0]) : 1); }}>
              <span className="note-file-icon"><Icon name="file" size={19} /></span><span className="note-item-copy"><strong>{note.title}</strong><small>{note.subject} · {note.meta}</small>{pageMatch && <small className="note-page-match">Match on {pageMatch[1]}</small>}</span><span className="note-date">{note.date}</span>
            </button>; })}
            {notes.length === 0 && <p className="empty-search">No matching notebooks.</p>}
          </div>
        </>}
        <div className="sidebar-bottom"><div className="profile-avatar">R</div><div><strong>Student workspace</strong><small>Local demo account</small></div><span className="more-dots"><Icon name="more" size={18} /></span></div>
      </aside>

      <section className="main-area">
        <header className="top-header">
          <div className="breadcrumb"><span>My Library</span><b>/</b><strong>{lesson.title}</strong></div>
          <div className="header-actions"><Link className="catalog-shortcut" href="/curriculum">Curriculum</Link><Link className="catalog-shortcut" href="/reader">PDF Reader</Link><span className="save-state"><i /> {saveStatus}</span><button className="share-button" onClick={() => window.print()}>Export / Print <Icon name="arrow-up-right" size={14} /></button><button className="avatar-small" aria-label="Profile">R</button></div>
        </header>

        <div className="document-header">
          <div><div className="document-kicker">Lesson notebook <span>•</span> {lesson.subtitle}</div><h1>{lesson.title}</h1></div>
          <div className="notebook-actions"><label className="notebook-folder-select"><span>Folder</span><select value={activeNotebook?.folderId ?? ""} onChange={(event) => moveNotebookToFolder(event.target.value)} aria-label="Move notebook to folder"><option value="">No folder</option>{allFolderRows.map(({folder,depth}) => <option key={folder.id} value={folder.id}>{"— ".repeat(depth)}{folder.title}</option>)}</select></label><button className={activeNotebook?.isFavorite ? "small-action favorite-action active" : "small-action favorite-action"} onClick={toggleNotebookFavorite} aria-pressed={Boolean(activeNotebook?.isFavorite)} title="Add notebook to favorites"><Icon name="bookmark" size={14} /> {activeNotebook?.isFavorite ? "In favorites" : "Add to favorites"}</button>
            {linkedPdf && <button className={isSplitView ? "small-action split-view-toggle active" : "small-action split-view-toggle"} type="button" aria-pressed={isSplitView} onClick={() => { if (isSplitView) setPage(splitPdfPage); else setSplitPdfPage(page); setSplitView(!isSplitView); }}><Icon name="library" size={15} /> {isSplitView ? "Show book only" : "Split book and notebook"}</button>}
            <button className={activeNotebook?.curriculumLink ? "small-action curriculum-link-action active" : "small-action curriculum-link-action"} onClick={() => setShowCurriculumEditor((value) => !value)} aria-expanded={showCurriculumEditor}><Icon name="library" size={14} /> {activeNotebook?.curriculumLink ? "Edit curriculum link" : "Link curriculum"}</button><button className="small-action" onClick={() => { const title = window.prompt("New notebook name:", lesson.title); if (title?.trim()) setNotebooks((items) => items.map((item) => item.id === selected ? { ...item, title: title.trim() } : item)); }}>Rename</button>
            <button className="small-action danger-action" disabled={notebooks.length <= 1} onClick={() => { if (!window.confirm("Delete this notebook and its saved drawings?")) return; setNotebooks((items) => items.filter((item) => item.id !== selected)); setDrawings((items) => Object.fromEntries(Object.entries(items).filter(([key]) => !key.startsWith(selected + ":page:")))); setAnnotations((items) => Object.fromEntries(Object.entries(items).filter(([key]) => !key.startsWith(selected + ":page:")))); const next = notebooks.find((item) => item.id !== selected); if (next) { setSelected(next.id); setPage(1); } }}>Delete</button>
          </div>
        </div>
        {showCurriculumEditor && activeNotebook && <CurriculumContextEditor value={activeNotebook.curriculumLink} defaultSubject={activeNotebook.subject} defaultGrade={activeNotebook.meta} linkedPdf={linkedPdf ? { ...linkedPdf, pageCount: pdfPageCount } : undefined} onSave={saveCurriculumLink} onCancel={() => setShowCurriculumEditor(false)} />}
        {activeNotebook?.curriculumLink && !showCurriculumEditor && <div className="curriculum-link-summary"><span><Icon name="book-open" size={15} /> {activeNotebook.curriculumLink.curriculum || "Unspecified curriculum"} / {activeNotebook.curriculumLink.grade || activeNotebook.curriculumLink.stage || "Unspecified grade"} / {activeNotebook.curriculumLink.subject || activeNotebook.subject}</span><span>{[activeNotebook.curriculumLink.textbook, activeNotebook.curriculumLink.unit, activeNotebook.curriculumLink.lesson].filter(Boolean).join(" · ")}</span>{activeNotebook.curriculumLink.sourcePages && <span>Printed pages: {activeNotebook.curriculumLink.sourcePages}</span>}{activeNotebook.curriculumLink.pdfPageStart && <span>PDF pages: {activeNotebook.curriculumLink.pdfPageStart}{activeNotebook.curriculumLink.pdfPageEnd && activeNotebook.curriculumLink.pdfPageEnd !== activeNotebook.curriculumLink.pdfPageStart ? `–${activeNotebook.curriculumLink.pdfPageEnd}` : ""}</span>}{linkedPdf && activeNotebook.curriculumLink.pdfPageStart && <button type="button" className="curriculum-source-open" onClick={openCurriculumSource}><Icon name="book-open" size={14} /> Open lesson source</button>}<button type="button" onClick={clearCurriculumLink} aria-label="Remove curriculum link" title="Remove link"><Icon name="x" size={14} /></button></div>}

        <InkBar
          tools={EDITOR_TOOL_ORDER}
          active={activeTool === "cursor" ? "lasso" : activeTool === "highlighter" ? "marker" : activeTool}
          onBack={() => window.location.assign("/notes")}
          onUndo={undo}
          onRedo={redo}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onAddPage={linkedPdf ? undefined : addNotebookPage}
          onShare={() => { const data = { title: activeNotebook?.title ?? "Rander", url: window.location.href }; if (navigator.share) void navigator.share(data).catch(() => undefined); else if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(data.url); }}
          onMore={() => setShowPageNavigator((value) => !value)}
          contextContent={<>
            <span className="ribbon-divider" />
<button type="button" className={smartShapes ? "smart-shape-toggle active" : "smart-shape-toggle"} onClick={() => setSmartShapes((value) => !value)} aria-pressed={smartShapes} title="Toggle freehand-to-shape conversion"><Icon name="shapes" size={16} /><span>Smart shape recognition</span></button>
                      
                      {selectedShapeAnnotation && <div className="shape-edit-controls" role="group" aria-label="Selected shape settings"><div className="shape-edit-colors">{shapeColorOptions.map((color) => <button key={color} type="button" className={selectedShapeAnnotation.color === color ? "shape-edit-color active" : "shape-edit-color"} style={{ backgroundColor: color }} onClick={() => updateSelectedShape({ color })} aria-label={`Color ${color}`} aria-pressed={selectedShapeAnnotation.color === color} />)}</div><div className="shape-edit-widths">{shapeWidthOptions.map((width) => <button key={width} type="button" className={selectedShapeAnnotation.strokeWidth === width ? "shape-edit-width active" : "shape-edit-width"} onClick={() => updateSelectedShape({ strokeWidth: width })} aria-label={"Width " + width} aria-pressed={selectedShapeAnnotation.strokeWidth === width}><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 6H22" stroke="currentColor" strokeWidth={width} strokeLinecap="round" /></svg></button>)}</div><div className="shape-angle-actions"><button type="button" className={selectedShapeAnnotation.showAngleMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={() => updateSelectedShape({ showAngleMeasures: !selectedShapeAnnotation.showAngleMeasures })}>Measure angles</button><button type="button" className={selectedShapeAnnotation.showAngleMarks ? "active" : ""} disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={() => updateSelectedShape({ showAngleMarks: !selectedShapeAnnotation.showAngleMarks })}>Angle markers</button><button type="button" className={selectedShapeAnnotation.showSideMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={() => updateSelectedShape({ showSideMeasures: !selectedShapeAnnotation.showSideMeasures })}>Measure sides</button><button type="button" className={selectedShapeAnnotation.showAreaMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={() => updateSelectedShape({ showAreaMeasures: !selectedShapeAnnotation.showAreaMeasures })}>Area and perimeter</button><button type="button" disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={calibrateSelectedShape}>Calibrate units</button><button type="button" className={geometryAnalysisOpen ? "active" : ""} disabled={!isClosedPolygonShape(selectedShapeAnnotation.shape)} onClick={() => setGeometryAnalysisOpen((value) => !value)} aria-expanded={geometryAnalysisOpen}>Analyze shape</button>{selectedShapeAnnotation.measurementScale && <button type="button" onClick={clearSelectedShapeCalibration}>Clear calibration</button>}</div>{geometryAnalysisOpen && isClosedPolygonShape(selectedShapeAnnotation.shape) && (() => { const pageRect = paperRef.current?.getBoundingClientRect(); const aspect = pageRect ? (selectedShapeAnnotation.width / selectedShapeAnnotation.height) * (pageRect.width / pageRect.height) : selectedShapeAnnotation.width / selectedShapeAnnotation.height; const validation = validatePolygon(selectedShapeAnnotation.controlPoints ?? defaultShapeControlPoints(selectedShapeAnnotation.shape)); const analysis = validation ? null : analyzePolygon(selectedShapeAnnotation.controlPoints ?? defaultShapeControlPoints(selectedShapeAnnotation.shape), aspect, selectedShapeAnnotation.measurementScale && selectedShapeAnnotation.measurementUnit ? { scale: selectedShapeAnnotation.measurementScale, unit: selectedShapeAnnotation.measurementUnit } : undefined); return validation ? <section className="geometry-analysis-panel" aria-live="polite"><h3>Geometry analysis unavailable</h3><p>{validation}</p></section> : analysis ? <section className="geometry-analysis-panel" aria-live="polite"><h3>{analysis.classification}</h3><p>{analysis.sidePattern} · {analysis.anglePattern}</p><ol>{analysis.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></section> : null; })()}</div>}
          </>}
          onPick={(id, p) => {
            const nextTool = id === "lasso" || ["hand", "laser", "mic"].includes(id) ? "cursor" : PENS.includes(id) ? "pen" : id === "marker" || id === "tape" ? "highlighter" : id === "note" ? "text" : id === "ruler" ? "shape" : id;
            setActiveTool(nextTool);
            if (PENS.includes(id)) { setPenColor(p.color); setPenWidth(2.6 * p.scale); }
            if (id === "marker" || id === "tape") { setHighlighterColor(p.color); setHighlighterWidth(18 * p.scale); }
            if (id === "image") imageInputRef.current?.click();
          }}
        />
        <div className={isSplitView ? "canvas-wrap split-canvas-wrap" : "canvas-wrap"}>
          <section className="page-management" aria-label="Notebook pages">
            <div className="page-controls">
              <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} aria-label="Previous page"><Icon name="chevron-right" size={16} /></button>
              <span>{activeNotebook?.pageTitles?.[String(page)] ?? `Page ${page}`} · {page} / {pageCount}</span>
              <button onClick={() => setPage(Math.min(pageCount, page + 1))} disabled={page >= pageCount} aria-label="Next page"><Icon name="chevron-left" size={16} /></button>
              {!linkedPdf && <>
                
                <button onClick={duplicateCurrentPage} title="Duplicate current page" aria-label="Duplicate page"><Icon name="copy" size={15} /></button>
                <button onClick={renameCurrentPage} title="Rename page" aria-label="Rename page"><Icon name="type" size={15} /></button><button className={(activeNotebook?.bookmarkedPages ?? []).includes(page) ? "page-bookmark-button active" : "page-bookmark-button"} onClick={togglePageBookmark} aria-pressed={(activeNotebook?.bookmarkedPages ?? []).includes(page)} title="Add page bookmark" aria-label="Add page bookmark"><Icon name="bookmark" size={15} /></button>
                <button onClick={() => reorderCurrentPage(-1)} disabled={page <= 1} title="Move page up" aria-label="Move page up"><Icon name="arrow-up" size={15} /></button>
                <button onClick={() => reorderCurrentPage(1)} disabled={page >= pageCount} title="Move page down" aria-label="Move page down"><Icon name="arrow-down" size={15} /></button>
                <button onClick={deleteCurrentPage} disabled={pageCount <= 1} title="Delete page" aria-label="Delete page"><Icon name="trash" size={15} /></button>
              </>}
              <button onClick={() => { setShowPageNavigator((value) => !value); setPageSelectMode(false); setSelectedPageNumbers([]); }} aria-expanded={showPageNavigator} title="Show all pages" aria-label="Show all pages"><Icon name="layers" size={15} /></button>{!linkedPdf && <button className={pageSelectMode ? "page-select-toggle active" : "page-select-toggle"} onClick={() => { setPageSelectMode((value) => !value); setSelectedPageNumbers([]); setShowPageNavigator(true); }} aria-pressed={pageSelectMode} title="Select multiple pages"><Icon name="check" size={15} /></button>}{pageSelectMode && <button onClick={deleteSelectedPages} disabled={selectedPageNumbers.length === 0 || selectedPageNumbers.length >= pageCount} title="Delete selected pages"><Icon name="trash" size={15} /> {selectedPageNumbers.length}</button>}
            </div>
            {showPageNavigator && <><div className="page-thumbnail-tools">{!linkedPdf && <button className={showBookmarkedOnly ? "active" : ""} onClick={() => setShowBookmarkedOnly((value) => !value)} aria-pressed={showBookmarkedOnly}><Icon name="bookmark" size={13} /> {showBookmarkedOnly ? "Show all pages" : "Bookmarks"}</button>}<span>{showBookmarkedOnly ? `${visiblePageNumbers.length} Bookmarks` : `Pages ${visiblePageNumbers[0] ?? 0}–${visiblePageNumbers[visiblePageNumbers.length - 1] ?? 0} / ${pageCount}`}</span></div><div className="page-thumbnail-strip">
              {visiblePageNumbers.map((pageNumber) => {
                const key = `${selected}:page:${pageNumber}`;
                const drawingCount = drawings[key]?.length ?? 0;
                const annotationCount = annotations[key]?.length ?? 0;
                return <button type="button" key={pageNumber} className={[ "page-thumbnail", pageNumber === page ? "active" : "", selectedPageNumbers.includes(pageNumber) ? "selected-for-bulk" : "" ].filter(Boolean).join(" ")} aria-pressed={pageSelectMode ? selectedPageNumbers.includes(pageNumber) : pageNumber === page} onClick={() => pageSelectMode ? togglePageSelection(pageNumber) : setPage(pageNumber)}>
                  <span className="page-thumbnail-preview"><Icon name="file-text" size={18} /></span>
                  <strong>{(activeNotebook?.bookmarkedPages ?? []).includes(pageNumber) && <Icon name="bookmark" size={11} />} {activeNotebook?.pageTitles?.[String(pageNumber)] ?? `Page ${pageNumber}`}</strong>
                  <small>{drawingCount + annotationCount} items · {pageNumber}</small>
                </button>;
              })}
            </div></>}
          </section>
          {linkedPdf && !isSplitView && <div className="linked-book-label">Linked book: {linkedPdf.name}</div>}
          <div className={isSplitView ? "split-study-layout" : "single-study-layout"}>
          <VirtualizedNotebookPages
            enabled={!linkedPdf || isSplitView}
            pageCount={notebookPageCount}
            currentPage={page}
            onPageChange={setPage}
            templateClassName={"template-" + notebookTemplate}
            renderPlaceholder={(pageNumber, pageHeight) => {
              const key = drawingKey(activeNotebook.id, pageNumber);
              return (
                <NotebookPagePreview
                  key={pageNumber}
                  pageNumber={pageNumber}
                  pageCount={notebookPageCount}
                  pageHeight={pageHeight}
                  templateClassName={"template-" + notebookTemplate}
                  subject={activeNotebook.subject}
                  strokes={drawings[key] ?? EMPTY_STROKES}
                  annotations={annotations[key] ?? EMPTY_ANNOTATIONS}
                  strokeSmoothing={strokeSmoothing}
                />
              );
            }}
          >
            <article ref={paperRef} className={linkedPdf && !isSplitView ? "paper-page pdf-paper-page" : `paper-page notebook-paper-page template-${notebookTemplate}`} style={{ ...(linkedPdf && !isSplitView ? { aspectRatio: pdfAspectRatio } : {}), ...(geometryPlacement ? { cursor: "crosshair", touchAction: "none" as const } : {}) }} onClick={addAnnotationAt} onPointerDown={startGeometryPlacement} onPointerUp={finishGeometryPlacement} onPointerCancel={cancelGeometryPlacement}>
            {linkedPdf && !isSplitView && <LinkedPdfPage documentId={linkedPdf.id} pageNumber={page} onPageCount={setPdfPageCount} onAspectRatio={setPdfAspectRatio} />}
            <GeometryInstruments onDrawCircle={addCompassCircle} onDrawLine={addGeometryLine} onDrawPolygon={addGeometryPolygon} onCancelPlacement={cancelGeometryPlacement} placementMode={geometryPlacement?.kind ?? null} onMeasureAngle={() => { setAnglePoints([]); setMeasuringAngle((value) => !value); setActiveTool("cursor"); }} measuringAngle={measuringAngle} />
            <details className="problem-lab">
              <summary><Icon name="shapes" size={16} /> Math tools</summary>
              <div className="problem-lab-content"><GeometryProblemBuilder /><AlgebraProblemBuilder /></div>
            </details>
            {pageAnnotations.map((item) => item.type === "text" ? (
              <button key={item.id} type="button" className={(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) ? "annotation-object text-annotation selected" : "annotation-object text-annotation"} style={{ left: `${item.x}%`, top: `${item.y}%`, color: item.color, fontSize: normalizeNotebookFontSize(item.fontSize), lineHeight: normalizeNotebookLineHeight(item.lineHeight), fontWeight: item.fontWeight ?? 400 }} onPointerDown={(event) => startAnnotationDrag(event, item.id)} onPointerMove={moveAnnotation} onPointerUp={() => { annotationGroupDrag.current = null; }} onPointerCancel={() => { annotationGroupDrag.current = null; }} onClick={(event) => { event.stopPropagation(); if (!event.shiftKey && !multiSelectMode) { setSelectedAnnotationId(item.id); setSelectedAnnotationIds([item.id]); } }} title="Hold Shift to add items to the selection">{item.text}</button>
            ) : item.type === "shape" ? (
              <button key={item.id} type="button" aria-label={item.shape} className={(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) ? `annotation-object shape-annotation ${item.shape} selected` : `annotation-object shape-annotation ${item.shape}`} style={{ left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`, color: item.color, transform: `translate(-50%, -50%) rotate(${item.rotation ?? 0}deg)` }} onPointerDown={(event) => startAnnotationDrag(event, item.id)} onPointerMove={(event) => { if (resizingAnnotationId.current === item.id) resizeAnnotation(event, item.id); else moveAnnotation(event); }} onPointerUp={(event) => finishAnnotationResize(event, item.id)} onPointerCancel={(event) => finishAnnotationResize(event, item.id)} onClick={(event) => { event.stopPropagation(); setSelectedAnnotationId(item.id); if (!event.shiftKey && !multiSelectMode) setSelectedAnnotationIds([item.id]); }}><svg className="recognized-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ strokeWidth: item.strokeWidth ?? 2.8 }}>
                   {item.shape === "angle" ? <><path d={editableShapePath(item.shape, item.controlPoints ?? defaultShapeControlPoints(item.shape))} />{(() => { const measurement = measureThreePointAngle(item.controlPoints ?? []); return measurement ? <><path className="angle-arc-marker" d={measurement.arcPath} /><text className="angle-degree-label" x={measurement.labelX} y={measurement.labelY}>{Math.round(measurement.degrees)}°</text></> : null; })()}</> : item.shape === "circle" ? <circle cx="50" cy="50" r="45" /> :
                   item.shape === "ellipse" ? <ellipse cx="50" cy="50" rx="45" ry="45" /> :
                   <path d={editableShapePath(item.shape, item.controlPoints ?? defaultShapeControlPoints(item.shape))} />}
                   {(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) && (item.shape === "arc" || item.shape === "curve") && <path className="shape-control-guide" d={item.shape === "arc" ? `M ${item.controlPoints?.[0]?.x ?? 0} ${item.controlPoints?.[0]?.y ?? 0} L ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} M ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} L ${item.controlPoints?.[2]?.x ?? 0} ${item.controlPoints?.[2]?.y ?? 0}` : `M ${item.controlPoints?.[0]?.x ?? 0} ${item.controlPoints?.[0]?.y ?? 0} L ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} M ${item.controlPoints?.[3]?.x ?? 0} ${item.controlPoints?.[3]?.y ?? 0} L ${item.controlPoints?.[2]?.x ?? 0} ${item.controlPoints?.[2]?.y ?? 0}`} />}
                   {(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) && (item.controlPoints ?? defaultShapeControlPoints(item.shape)).map((point, pointIndex) => <circle key={pointIndex} className="shape-control-point" cx={point.x} cy={point.y} r="3.5" onPointerDown={(event) => startShapePointEdit(event, item.id, pointIndex)} onPointerMove={moveShapePoint} onPointerUp={finishShapePointEdit} onPointerCancel={finishShapePointEdit} />)}
                 {(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) && isClosedPolygonShape(item.shape) && (item.showAngleMeasures || item.showAngleMarks) && <g className="shape-angle-overlay">{measurePolygonAngles(item.controlPoints ?? defaultShapeControlPoints(item.shape)).map((angle) => <g key={angle.index}>{item.showAngleMarks && (Math.abs(angle.degrees - 90) <= 4 ? <path className="right-angle-marker" d={angle.rightAnglePath} /> : <><path className="angle-arc-marker" d={angle.arcPath} />{angle.equalCount > 1 && <path className="angle-arc-marker" d={angle.equalArcPath} />}</>)}{item.showAngleMeasures && <text className="angle-degree-label" x={angle.labelX} y={angle.labelY}>{Math.round(angle.degrees)}°</text>}</g>)}</g>}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) && isClosedPolygonShape(item.shape) && (item.showSideMeasures || item.showAreaMeasures) && (() => { const page = paperRef.current?.getBoundingClientRect(); const aspect = page ? (item.width / item.height) * (page.width / page.height) : item.width / item.height; const measure = measurePolygonGeometry(item.controlPoints ?? defaultShapeControlPoints(item.shape), aspect); return measure ? <g className="polygon-dimension-overlay">{item.showSideMeasures && measure.sides.map((side) => <text key={`side-${side.index}`} className="polygon-side-label" x={side.labelX} y={side.labelY}>{(item.measurementScale ? formatPolygonMeasure(side.length * item.measurementScale) + " " + item.measurementUnit : side.length.toFixed(1) + " u")}</text>)}{item.showAreaMeasures && <><text className="polygon-area-label" x={measure.areaLabelX} y={measure.areaLabelY}>{item.measurementScale ? `A ${formatPolygonMeasure(measure.area * item.measurementScale * item.measurementScale)} ${item.measurementUnit}²` : `A ${measure.area.toFixed(1)} u²`}</text><text className="polygon-area-label" x={measure.areaLabelX} y={measure.areaLabelY + 8}>{item.measurementScale ? `P ${formatPolygonMeasure(measure.perimeter * item.measurementScale)} ${item.measurementUnit}` : `P ${measure.perimeter.toFixed(1)} u`}</text></>}</g> : null; })()}</svg><span className="shape-rotate-handle" onPointerDown={(event) => startShapeRotation(event, item)} onPointerMove={moveShapeRotation} onPointerUp={finishShapeRotation} onPointerCancel={finishShapeRotation} aria-label="Rotate shape"><Icon name="rotate-ccw" size={13} /></span><span className="annotation-resize-handle" onPointerDown={(event) => startAnnotationResize(event, item)} aria-label="Resize shape" /></button>
            ) : (
              <button key={item.id} type="button" aria-label={`Image: ${item.alt}`} className={(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotationId === item.id) ? "annotation-object image-annotation selected" : "annotation-object image-annotation"} style={{ left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%` }} onPointerDown={(event) => startAnnotationDrag(event, item.id)} onPointerMove={(event) => { if (resizingAnnotationId.current === item.id) resizeAnnotation(event, item.id); else moveAnnotation(event); }} onPointerUp={(event) => finishAnnotationResize(event, item.id)} onPointerCancel={(event) => finishAnnotationResize(event, item.id)} onClick={(event) => { event.stopPropagation(); setSelectedAnnotationId(item.id); if (!event.shiftKey && !multiSelectMode) setSelectedAnnotationIds([item.id]); }}><NextImage src={item.dataUrl} alt={item.alt} width={1200} height={900} unoptimized draggable={false} /><span className="annotation-resize-handle" onPointerDown={(event) => startAnnotationResize(event, item)} aria-label="Resize image" /></button>
            ))}
            {selectedAnnotation && (selectedAnnotationIds.length > 0 || selectedAnnotationId) && <div className="annotation-context-toolbar" role="toolbar" aria-label="Selected item actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              <span className="annotation-context-label">{selectedAnnotationIds.length > 1 ? `${selectedAnnotationIds.length} items selected` : selectedAnnotation.type === "text" ? "Selected text" : selectedAnnotation.type === "image" ? "Selected image" : "Selected shape"}</span>
              <button type="button" onClick={() => { if (!multiSelectMode) setSelectedAnnotationIds((ids) => ids.length ? ids : selectedAnnotationId ? [selectedAnnotationId] : []); setMultiSelectMode((value) => !value); }} aria-pressed={multiSelectMode}><Icon name="cursor" size={15} /><span>{multiSelectMode ? "Disable multi-select" : "Multi-select"}</span></button>
              {selectedAnnotationIds.length === 1 && selectedAnnotation.type === "text" && <>
                <label className="annotation-type-control"><span>Style</span><select aria-label="Text style" value={selectedAnnotation.stylePreset ?? "custom"} onChange={(event) => {
                  const value = event.target.value as NotebookTextStyleId | "custom";
                  if (value !== "custom") updateSelectedTextAnnotation(getNotebookTextStylePatch(value));
                  else updateSelectedTextAnnotation({ stylePreset: undefined });
                }}><option value="custom">Custom</option><option value="title">Title</option><option value="heading">Heading</option><option value="body">Body text</option><option value="caption">Caption</option></select></label>
                <label className="annotation-type-control"><span>Size</span><select aria-label="Font size" value={String(normalizeNotebookFontSize(selectedAnnotation.fontSize))} onChange={(event) => updateSelectedTextAnnotation({ fontSize: normalizeNotebookFontSize(Number(event.target.value)), stylePreset: undefined })}>{NOTEBOOK_FONT_SIZES.map((size) => <option key={size} value={size}>{size}px</option>)}</select></label>
                <label className="annotation-type-control"><span>Line spacing</span><select aria-label="Line spacing" value={String(normalizeNotebookLineHeight(selectedAnnotation.lineHeight))} onChange={(event) => updateSelectedTextAnnotation({ lineHeight: normalizeNotebookLineHeight(Number(event.target.value)), stylePreset: undefined })}>{NOTEBOOK_LINE_HEIGHTS.map((height) => <option key={height} value={height}>{height.toFixed(2)}×</option>)}</select></label>
                <button type="button" onClick={editSelectedAnnotation}><Icon name="type" size={15} /><span>Edit text</span></button>
              </>}
              <button type="button" onClick={duplicateSelectedAnnotation}><Icon name="plus" size={15} /><span>Duplicate</span></button>
              <button type="button" className="annotation-context-danger" onClick={deleteSelectedAnnotation}><Icon name="trash" size={15} /><span>Delete</span></button>
              <button type="button" className="annotation-context-close" onClick={() => { setSelectedAnnotationId(null); setSelectedAnnotationIds([]); }} aria-label="Close item tools"><Icon name="x" size={15} /></button>
            </div>}
            <canvas ref={canvasRef} className={isDrawing ? "drawing-layer drawing-enabled" : "drawing-layer"} aria-label="Drawing and handwriting area" onPointerDown={startDrawing} onPointerMove={continueDrawing} onPointerUp={finishDrawing} onPointerCancel={cancelDrawing} />
            <canvas ref={liveCanvasRef} className="live-ink-layer" aria-hidden="true" />
            {(!linkedPdf || isSplitView) && <>
              <div className="paper-topline"><span>Rander · {activeNotebook?.subject ?? "Personal notebook"}</span><span>{String(page).padStart(2, "0")} / {String(notebookPageCount).padStart(2, "0")}</span></div>
              <div className="lesson-tag">{activeNotebook?.subject ?? lesson.subtitle}</div>
              {isSampleLesson ? <>
                <h2>{page === 1 ? lesson.heading : page === 2 ? "Examples and practice" : "Test your understanding"}</h2>
                {page === 1 ? <><p className="lesson-paragraph">{lesson.body}</p><div className="example-panel"><span className="example-label">Examples</span><pre>{lesson.example}</pre></div><div className="teacher-tip"><span className="teacher-tip-icon"><Icon name="sparkles" size={19} /></span><div><strong>Teacher note</strong><p>{lesson.note}</p></div></div></> :
                  page === 2 ? <><p className="lesson-paragraph">Review the examples, then choose the rule that applies. Write your solution steps or explain your choice.</p><div className="example-panel"><span className="example-label">Guided practice</span><pre>{lesson.example}</pre></div><div className="writing-lines"><i /><i /><i /><i /></div></> :
                  <><p className="lesson-paragraph">Answer the following question to check your understanding.</p><div className="question-card"><strong>Quick question</strong><p>{selected === "english" ? "Choose the correct sentence:" : selected === "math" ? "If x - 3 = 4, what is the value of x?" : "Identify the subject in: The sky is clear."}</p><div className="answer-placeholder">Your answer</div></div></>}
              </> : <div className="notebook-writing-surface"><h2>{activeNotebook?.title ?? "دفتر جديد"}</h2><p>ابدأ الكتابة أو الرسم على هذه الصفحة.</p></div>}
              <div className="paper-footer"><span>{activeNotebook?.title ?? "Rander notebook"}</span><span>{page}</span></div>
            </>}
          </article>
          </VirtualizedNotebookPages>
          {isSplitView && linkedPdf && <aside className="split-pdf-pane" aria-label="Study book">
            <header className="split-pane-header"><span><Icon name="book" size={16} /> Study book</span><strong>{linkedPdf.name}</strong></header>
            <div className="split-pdf-page" style={{ aspectRatio: pdfAspectRatio }}><LinkedPdfPage documentId={linkedPdf.id} pageNumber={splitPdfPage} onPageCount={setPdfPageCount} onAspectRatio={setPdfAspectRatio} /></div>
            <footer className="split-pane-footer"><button type="button" onClick={() => setSplitPdfPage((value) => Math.max(1, value - 1))} disabled={splitPdfPage <= 1} aria-label="Previous book page"><Icon name="chevron-right" size={15} /></button><span>Book page {splitPdfPage} of {pdfPageCount || "…"}</span><button type="button" onClick={() => setSplitPdfPage((value) => Math.min(pdfPageCount, value + 1))} disabled={!pdfPageCount || splitPdfPage >= pdfPageCount} aria-label="Page Book next"><Icon name="chevron-left" size={15} /></button></footer>
          </aside>}
          </div>
        </div>
        <footer className="statusbar"><span>Study notebook</span><span>100%</span><span>English (US)</span><span className="status-spacer" /><span className="keyboard-hint">Draw directly on the page · Automatically saved on this device</span></footer>
      </section>
          {templatePickerOpen && <NotebookTemplateLibrary onClose={() => setTemplatePickerOpen(false)} onSelect={createNotebookFromTemplate} />}
</main>
  );
}
