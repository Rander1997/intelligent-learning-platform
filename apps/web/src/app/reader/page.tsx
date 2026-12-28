"use client";

import { InkBar, PENS } from "@/components/notes/InkBar";
import WritingSwipeMenu from "@/components/notes/WritingSwipeMenu";
import Link from "next/link";
import NextImage from "next/image";
import { Icon } from "../../components/icon";
import { defaultShapeControlPoints, editableShapePath, recognizeGeometry } from "../../lib/shape-recognition";
import { validatePolygon, analyzePolygon, createAngleShape, isClosedPolygonShape, measurePolygonAngles, measurePolygonGeometry, measureThreePointAngle, parsePolygonCalibration, formatPolygonMeasure } from "../../lib/geometry-measurements";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { deleteLocalPdf, deletePdfInkForDocument, exportLocalPdfArchive, importLocalPdfArchive, listLocalPdfs, listPdfPageSnapshots, readLocalPdf, readPdfPageAnnotations, readPdfPageInk, restorePdfPageSnapshot, saveLocalPdf, savePdfPageAnnotations, savePdfPageInk, touchLocalPdfActivity, updateLocalPdfNotebookLink, readPdfOcrPage, savePdfOcrPage, listPdfOcrPages } from "../../lib/local-pdf-store";
import type { PdfInkStroke, PdfPageAnnotation, PdfPageSnapshot, PdfOcrWordBox } from "../../lib/local-pdf-store";
import type { LocalPdfDocument } from "../../lib/local-pdf-store";
import "./reader.css";
import { drawSmoothStroke } from "../../lib/smooth-stroke";
import { useEditHistory } from "../../lib/use-edit-history";
import { analyzePdfPageText } from "../../lib/pdf-page-study-analysis";
import type { PdfPageStudyAnalysis } from "../../lib/pdf-page-study-analysis";
import { assessPdfOcr, normalizeOcrText } from "../../lib/pdf-ocr-quality";
import type { PdfOcrQuality } from "../../lib/pdf-ocr-quality";
import { parsePdfOcrHocr } from "../../lib/pdf-ocr-layout";
import { findPdfOcrPhraseWordIndexes } from "../../lib/pdf-ocr-search";
import { analyzePdfOcrPageStructure } from "../../lib/pdf-ocr-structure";
import { detectPdfOcrTableCandidates } from "../../lib/pdf-ocr-table";
import PdfOcrTableReview from "../../components/PdfOcrTableReview";
import PdfLearningGraphReview from "../../components/PdfLearningGraphReview";

const MAX_PDF_BYTES = 100 * 1024 * 1024;

function PdfPagePreview({ pdf, pageNumber, zoom }: { pdf: PDFDocumentProxy; pageNumber: number; zoom: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [heightRatio, setHeightRatio] = useState(1.414);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;
    let rendered = false;
    const render = async () => {
      if (rendered || cancelled) return;
      try {
        const page = await pdf.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: zoom * Math.min(1.5, 1000 / base.width) });
        if (cancelled) return;
        setHeightRatio(viewport.height / viewport.width);
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const task = page.render({ canvasContext: context, viewport });
        renderTask = task;
        await task.promise;
        rendered = true;
      } catch (error) {
        if (!cancelled && error instanceof Error && error.name !== "RenderingCancelledException") {
          if (canvasRef.current) canvasRef.current.dataset.renderError = "true";
        }
      }
    };
    const host = hostRef.current;
    const root = host?.closest(".pdf-page-stage") ?? null;
    if (host && typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            void render();
          } else if (rendered) {
            renderTask?.cancel();
            renderTask = null;
            rendered = false;
            const canvas = canvasRef.current;
            if (canvas) { canvas.width = 0; canvas.height = 0; }
          }
        }
      }, { root, rootMargin: "900px 0px" });
      observer.observe(host);
      return () => { cancelled = true; observer.disconnect(); renderTask?.cancel(); };
    }
    void render();
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, pageNumber, zoom]);

  return <div ref={hostRef} className="pdf-static-page" data-pdf-page={pageNumber} style={{ aspectRatio: `1 / ${heightRatio}` }}>
    <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} />
  </div>;
}

export default function PdfReaderPage() {
  const [documents, setDocuments] = useState<LocalPdfDocument[]>([]);
  const [notebooks, setNotebooks] = useState<Array<{ id: string; title: string }>>([]);
  const [activeId, setActiveId] = useState("");
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [documentInfoOpen, setDocumentInfoOpen] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState("Choose a PDF to start reading.");
  const [pageSnapshots, setPageSnapshots] = useState<PdfPageSnapshot[]>([]);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [restoringSnapshot, setRestoringSnapshot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ page: number; snippet: string }>>([]);
  const [searching, setSearching] = useState(false);
  const [pageStudyAnalysis, setPageStudyAnalysis] = useState<PdfPageStudyAnalysis | null>(null);
  const [analyzingPage, setAnalyzingPage] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [pageOcrQuality, setPageOcrQuality] = useState<PdfOcrQuality | null>(null);
  const [pageOcrText, setPageOcrText] = useState("");
  const [ocrEditedText, setOcrEditedText] = useState("");
  const [ocrSavedAt, setOcrSavedAt] = useState<string | null>(null);
  const [ocrPersistedText, setOcrPersistedText] = useState("");
  const [ocrSaving, setOcrSaving] = useState(false);
  const [ocrIndexCount, setOcrIndexCount] = useState(0);
  const [ocrWordLayout, setOcrWordLayout] = useState<PdfOcrWordBox[]>([]);
  const [ocrWordLayoutKey, setOcrWordLayoutKey] = useState("");
  const [ocrWordOverlayEnabled, setOcrWordOverlayEnabled] = useState(false);
  const [selectedOcrWordIndex, setSelectedOcrWordIndex] = useState<number | null>(null);
  const [ocrProgress, setOcrProgress] = useState<{ completed: number; total: number } | null>(null);
  const ocrRequestRef = useRef(0);
  const ocrWorkerRef = useRef<Awaited<ReturnType<typeof import("tesseract.js").createWorker>> | null>(null);
  const [inkTool, setInkTool] = useState<"off" | "pen" | "highlight" | "eraser">("off");
  const [inkStyle, setInkStyle] = useState({ color: "#2457d6", scale: 1 });
  const [smartShapes, setSmartShapes] = useState(true);
  const [ink, setInk] = useState<PdfInkStroke[]>([]);
  const [inkLoadedKey, setInkLoadedKey] = useState("");
  const [pageAnnotations, setPageAnnotations] = useState<PdfPageAnnotation[]>([]);
  const [annotationTool, setAnnotationTool] = useState<"off" | "text" | "rectangle" | "ellipse">("off");
  const [selectedAnnotation, setSelectedAnnotation] = useState<string | null>(null);
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<string[]>([]);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [geometryAnalysisOpen, setGeometryAnalysisOpen] = useState(false);
  const [measuringAngle, setMeasuringAngle] = useState(false);
  const [anglePoints, setAnglePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [geometryPlacement, setGeometryPlacement] = useState<{ kind: "line" } | { kind: "circle"; radiusPercent: number } | { kind: "polygon"; shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square" } | null>(null);
  const geometryPlacementStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const imagePickerRef = useRef<HTMLInputElement>(null);
  const backupPickerRef = useRef<HTMLInputElement>(null);
  const objectDragRef = useRef<{ ids: string[]; pointerId: number; startX: number; startY: number; origins: Array<{ id: string; x: number; y: number }> } | null>(null);
  const objectResizeRef = useRef<{ id: string; pointerId: number; startX: number; startY: number; width: number; height: number } | null>(null);
  const shapePointDragRef = useRef<{ id: string; pointIndex: number; pointerId: number } | null>(null);
  const shapeRotationDragRef = useRef<{ id: string; pointerId: number; centerX: number; centerY: number; startAngle: number; startRotation: number } | null>(null);
  const [currentInk, setCurrentInk] = useState<PdfInkStroke | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkKey = activeId ? `${activeId}:${pageNumber}` : "";

  const pdfHistorySnapshot = useMemo(() => ({ ink, annotations: pageAnnotations }), [ink, pageAnnotations]);
  const restorePdfHistory = useCallback((snapshot: typeof pdfHistorySnapshot) => {
    setInk(snapshot.ink);
    setPageAnnotations(snapshot.annotations);
    setStatus("A page edit was restored from history.");
  }, []);
  const history = useEditHistory(inkKey, pdfHistorySnapshot, restorePdfHistory, Boolean(inkKey && inkLoadedKey === inkKey));

  useEffect(() => {
    ocrRequestRef.current += 1;
    const runningWorker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (runningWorker) void runningWorker.terminate().catch(() => undefined);
    setOcrBusy(false);
    setAnalyzingPage(false);
    setPageOcrQuality(null);
    setPageOcrText("");
    setOcrEditedText("");
    setOcrSavedAt(null);
    setOcrPersistedText("");
    setOcrWordLayout([]);
    setOcrWordLayoutKey("");
    setOcrWordOverlayEnabled(false);
    setSelectedOcrWordIndex(null);
    setOcrProgress(null);
    setPageStudyAnalysis(null);
  }, [activeId, pageNumber]);

  useEffect(() => {
    if (!activeId) { setOcrIndexCount(0); return; }
    let cancelled = false;
    const document = documents.find((item) => item.id === activeId);
    if (!document) return;
    void Promise.all([
      readPdfOcrPage(activeId, pageNumber, document.size, document.pageCount),
      listPdfOcrPages(activeId),
    ]).then(([record, records]) => {
      if (cancelled) return;
      setOcrIndexCount(records.length);
      setOcrWordLayout(record?.layout ?? []);
      setOcrWordLayoutKey(`${activeId}:${pageNumber}`);
      setSelectedOcrWordIndex(null);
      if (!record) return;
      setPageOcrText(record.originalText);
      setOcrEditedText(record.text);
      setPageOcrQuality({ confidence: record.confidence, band: record.band, wordCount: record.wordCount, warnings: record.warnings });
      setOcrSavedAt(record.updatedAt);
      setOcrPersistedText(record.text);
      setPageStudyAnalysis(analyzePdfPageText(pageNumber, record.text));
    }).catch((error) => { if (!cancelled) setStatus(error instanceof Error ? error.message : "Could not load saved OCR text."); });
    return () => { cancelled = true; };
  }, [activeId, pageNumber, documents]);

  useEffect(() => {
    setSelectedAnnotation(null);
    setSelectedAnnotationIds([]);
    setMultiSelectMode(false);
    setPageSnapshots([]);
    setSnapshotsOpen(false);
    objectDragRef.current = null;
  }, [inkKey]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfStageRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const navigateToPdfPage = useCallback((target: number) => {
    const safeTarget = Math.max(1, Math.min(pageCount, target));
    const stage = pdfStageRef.current;
    const page = stage?.querySelector<HTMLElement>(`[data-pdf-page="${safeTarget}"]`);
    if (stage && page) {
      const top = page.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop - 12;
      stage.scrollTo({ top, behavior: "smooth" });
    }
    setPageNumber(safeTarget);
  }, [pageCount]);

  const refreshDocuments = useCallback(async () => {
    try { setDocuments(await listLocalPdfs()); }
    catch { setStatus("Could not read the local PDF library in this browser."); }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("rander.drawing-tools.v1");
      const settings = raw ? JSON.parse(raw) as { smartShapes?: unknown } : null;
      if (typeof settings?.smartShapes === "boolean") setSmartShapes(settings.smartShapes);
    } catch { /* Keep smart recognition enabled by default. */ }
    void refreshDocuments();
    try {
      const raw = localStorage.getItem("rander.learner-workspace.v1");
      const parsed = raw ? JSON.parse(raw) as { notebooks?: Array<{ id: string; title: string }> } : null;
      if (Array.isArray(parsed?.notebooks)) setNotebooks(parsed.notebooks.filter((item) => item && typeof item.id === "string" && typeof item.title === "string"));
    } catch { setNotebooks([]); }
  }, [refreshDocuments]);

  const openDocument = useCallback(async (id: string) => {
    setBusy(true); setStatus("Opening book…");
    try {
      const stored = await readLocalPdf(id);
      if (!stored) throw new Error("The saved file could not be found.");
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loaded = await pdfjs.getDocument({ data: new Uint8Array(stored.data), isEvalSupported: false }).promise;
      setPdf(loaded); setActiveId(id); setPageCount(loaded.numPages); setPageNumber(1); setInkTool("off"); setStatus("");
      void touchLocalPdfActivity(id).then(refreshDocuments).catch(() => undefined);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not open the book."); }
    finally { setBusy(false); }
  }, [refreshDocuments]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("document");
    if (requested && documents.some((item) => item.id === requested) && activeId !== requested && !busy) {
      void openDocument(requested);
    }
  }, [documents, activeId, busy, openDocument]);

  async function exportEditableBackup() {
    if (!activeId || busy) return;
    setBusy(true);
    setStatus("Preparing an editable backup…");
    try {
      const backup = await exportLocalPdfArchive(activeId);
      const url = URL.createObjectURL(backup);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = (activeDocument?.name ?? "book").replace(/\.pdf$/i, "") + ".rander-backup.json";
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setStatus("The original backup is ready. Keep a copy outside this device.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not create the backup.");
    } finally { setBusy(false); }
  }

  async function importEditableBackup(file?: File) {
    if (!file) return;
    if (file.size > 160 * 1024 * 1024) { setStatus("The backup exceeds the supported limit (160 MB)."); return; }
    setBusy(true);
    setStatus("Validating the backup and restoring its data…");
    try {
      const restored = await importLocalPdfArchive(await file.text(), async (document) => {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const checked = await pdfjs.getDocument({ data: new Uint8Array(document.data.slice(0)), isEvalSupported: false }).promise;
        try {
          if (checked.numPages !== document.pageCount) throw new Error("The PDF page count does not match the backup metadata.");
        } finally { await checked.destroy(); }
      });
      await refreshDocuments();
      await openDocument(restored.id);
      setStatus("Restore complete: the book, ink, annotations, and version history are stored locally.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not import the backup.");
    } finally { setBusy(false); }
  }
  async function importPdf(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setStatus("Choose a valid PDF file."); return; }
    if (file.size > MAX_PDF_BYTES) { setStatus("The maximum file size is 100 MB."); return; }
    setBusy(true); setStatus("Checking the PDF and saving it locally…");
    try {
      const bytes = await file.arrayBuffer();
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loaded = await pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const params = new URLSearchParams(window.location.search);
      const requestedFolderId = params.get("folderId");
      const item: LocalPdfDocument = { id: crypto.randomUUID(), name: file.name, size: file.size, pageCount: loaded.numPages, updatedAt: new Date().toISOString(), lastActivityAt: new Date().toISOString(), ...(requestedFolderId ? { folderId: requestedFolderId } : {}) };
      await saveLocalPdf({ ...item, data: bytes });
      await loaded.destroy();
      await refreshDocuments();
      await openDocument(item.id);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not import the book. Check available storage."); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    let cancelled = false;
    async function renderPage() {
      if (!pdf || !canvasRef.current) return;
      renderTaskRef.current?.cancel();
      try {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: zoom * Math.min(1.5, 1000 / page.getViewport({ scale: 1 }).width) });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare the page display area.");
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const task = page.render({ canvasContext: context, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) setStatus("");
      } catch (error) {
        if (error instanceof Error && error.name !== "RenderingCancelledException" && !cancelled) setStatus("Could not render this page.");
      }
    }
    void renderPage();
    return () => { cancelled = true; renderTaskRef.current?.cancel(); };
  }, [pdf, pageNumber, zoom]);

  async function searchDocument() {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!pdf || !query) {
      setSearchResults([]);
      if (!query) setStatus("Enter a word or phrase to search this book.");
      return;
    }
    setSearching(true);
    setSearchResults([]);
    setStatus("Searching book pages…");
    const matches: Array<{ page: number; snippet: string }> = [];
    try {
      for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex += 1) {
        const page = await pdf.getPage(pageIndex);
        const content = await page.getTextContent();
        const text = content.items
          .filter((item): item is typeof item & { str: string } => "str" in item)
          .map((item) => item.str)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        const normalized = text.toLocaleLowerCase();
        const matchIndex = normalized.indexOf(query);
        if (matchIndex >= 0) {
          const start = Math.max(0, matchIndex - 65);
          const end = Math.min(text.length, matchIndex + query.length + 100);
          matches.push({ page: pageIndex, snippet: `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}` });
        }
        if (pageIndex % 20 === 0) setStatus(`Checking page ${pageIndex} of ${pdf.numPages}…`);
      }
      let ocrIndexUnavailable = false;
      if (activeId) {
        try {
          const indexedOcr = await listPdfOcrPages(activeId);
          const matchedPages = new Set(matches.map((match) => match.page));
          for (const record of indexedOcr) {
            if (matchedPages.has(record.pageNumber)) continue;
            const text = record.text;
            const matchIndex = text.toLocaleLowerCase().indexOf(query);
            if (matchIndex < 0) continue;
            const start = Math.max(0, matchIndex - 65);
            const end = Math.min(text.length, matchIndex + query.length + 100);
            matches.push({ page: record.pageNumber, snippet: `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""} · OCR` });
          }
        } catch { ocrIndexUnavailable = true; }
      }
      matches.sort((a, b) => a.page - b.page);
      setSearchResults(matches);
      setStatus(ocrIndexUnavailable
        ? `Search completed in embedded text (${matches.length} results), but the OCR index could not be read.`
        : matches.length ? `Found ${matches.length} results in embedded text and saved OCR.`
          : "No matches were found in embedded text or indexed OCR pages.");
    } catch {
      setStatus("Could not complete the search in this file.");
    } finally {
      setSearching(false);
    }
  }

  async function recognizeCurrentPage() {
    if (!pdf || ocrBusy) return;
    const requestId = ++ocrRequestRef.current;
    setOcrBusy(true);
    setPageOcrQuality(null);
    setPageStudyAnalysis(null);
    setStatus("Preparing the page for local OCR…");
    let worker: Awaited<ReturnType<typeof import("tesseract.js").createWorker>> | null = null;
    try {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2.2, 2400 / baseViewport.width);
      const viewport = page.getViewport({ scale });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Could not prepare the page image for OCR.");
      await page.render({ canvasContext: context, viewport }).promise;
      if (requestId !== ocrRequestRef.current) return;
      setStatus("Loading the Arabic and English OCR engine…");
      const tesseract = await import("tesseract.js");
      worker = await tesseract.createWorker("ara+eng");
      ocrWorkerRef.current = worker;
      if (requestId !== ocrRequestRef.current) return;
      setStatus("Recognizing page text. This may take a while depending on image quality and device performance…");
      const result = await worker.recognize(canvas, {}, { hocr: true });
      if (requestId !== ocrRequestRef.current) return;
      const recognizedText = normalizeOcrText(result.data.text);
      const quality = assessPdfOcr(recognizedText, result.data.confidence);
      const layout = parsePdfOcrHocr(result.data.hocr ?? "", canvas.width, canvas.height);
      setOcrWordLayout(layout);
      setOcrWordLayoutKey(`${activeId}:${pageNumber}`);
      setSelectedOcrWordIndex(null);
      const analysis = analyzePdfPageText(pageNumber, recognizedText);
      setPageOcrText(recognizedText);
      setOcrEditedText(recognizedText);
      setPageOcrQuality(quality);
      setPageStudyAnalysis(analysis);
      if (activeDocument) {
        const savedAt = new Date().toISOString();
        await savePdfOcrPage({ id: `${activeId}:${pageNumber}`, documentId: activeId, pageNumber, sourceSize: activeDocument.size, sourcePageCount: activeDocument.pageCount, text: recognizedText, originalText: recognizedText, confidence: quality.confidence, band: quality.band, wordCount: quality.wordCount, warnings: quality.warnings, updatedAt: savedAt, layout });
        if (requestId !== ocrRequestRef.current) return;
        setOcrSavedAt(savedAt);
        setOcrPersistedText(recognizedText);
        setOcrIndexCount((await listPdfOcrPages(activeId)).length);
        if (requestId !== ocrRequestRef.current) return;
        setStatus(quality.band === "high" ? "OCR is complete and the text is saved locally. Review it before relying on it." : "OCR is complete and saved locally with warnings. Review the text manually.");
      } else {
        setStatus("OCR is complete, but no book record was available to save the text.");
      }
    } catch (error) {
      if (requestId === ocrRequestRef.current) setStatus(error instanceof Error ? error.message : "Could not run OCR on this page.");
    } finally {
      if (worker) { try { await worker.terminate(); } catch { /* Cleanup must not hide the OCR result. */ } if (ocrWorkerRef.current === worker) ocrWorkerRef.current = null; }
      if (requestId === ocrRequestRef.current) setOcrBusy(false);
    }
  }
  async function indexEntireDocument() {
    if (!pdf || !activeDocument || ocrBusy) return;
    const requestId = ++ocrRequestRef.current;
    setOcrBusy(true);
    setPageOcrQuality(null);
    setPageOcrText("");
    setOcrEditedText("");
    setPageStudyAnalysis(null);
    let worker: Awaited<ReturnType<typeof import("tesseract.js").createWorker>> | null = null;
    try {
      const existing = await listPdfOcrPages(activeId);
      const indexedPages = new Set(existing.map((record) => record.pageNumber));
      const total = pdf.numPages;
      let completed = indexedPages.size;
      setOcrProgress({ completed, total });
      setStatus("Preparing book indexing. Previously indexed pages will be skipped.");
      if (completed >= total) {
        setStatus("All pages in this book are already indexed. You can search the saved text.");
        return;
      }
      const tesseract = await import("tesseract.js");
      worker = await tesseract.createWorker("ara+eng");
      ocrWorkerRef.current = worker;
      for (let pageNumberToScan = 1; pageNumberToScan <= total; pageNumberToScan += 1) {
        if (requestId !== ocrRequestRef.current) break;
        if (indexedPages.has(pageNumberToScan)) continue;
        const page = await pdf.getPage(pageNumberToScan);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2.2, 2400 / baseViewport.width);
        const viewport = page.getViewport({ scale });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Could not prepare one of the book pages for OCR.");
        await page.render({ canvasContext: context, viewport }).promise;
        if (requestId !== ocrRequestRef.current) { canvas.width = 0; canvas.height = 0; break; }
        setStatus("Indexing page " + pageNumberToScan + " of " + total + "…");
        const result = await worker.recognize(canvas, {}, { hocr: true });
        const renderedWidth = canvas.width;
        const renderedHeight = canvas.height;
        canvas.width = 0;
        canvas.height = 0;
        if (requestId !== ocrRequestRef.current) break;
        const text = normalizeOcrText(result.data.text);
        const quality = assessPdfOcr(text, result.data.confidence);
        const layout = parsePdfOcrHocr(result.data.hocr ?? "", renderedWidth, renderedHeight);
        if (pageNumberToScan === pageNumber) {
          setOcrWordLayout(layout);
          setOcrWordLayoutKey(`${activeId}:${pageNumberToScan}`);
          setSelectedOcrWordIndex(null);
        }
        const savedAt = new Date().toISOString();
        await savePdfOcrPage({ id: activeId + ":" + pageNumberToScan, documentId: activeId, pageNumber: pageNumberToScan, sourceSize: activeDocument.size, sourcePageCount: activeDocument.pageCount, text, originalText: text, confidence: quality.confidence, band: quality.band, wordCount: quality.wordCount, warnings: quality.warnings, updatedAt: savedAt, layout });
        completed += 1;
        indexedPages.add(pageNumberToScan);
        setOcrProgress({ completed, total });
      }
      if (requestId === ocrRequestRef.current) {
        setOcrIndexCount((await listPdfOcrPages(activeId)).length);
        setStatus(completed >= total ? "Book indexing complete: " + completed + " of " + total + " Page." : "Indexing stopped after saving " + completed + " of " + total + " pages. You can resume later without reprocessing saved pages.");
      }
    } catch (error) {
      if (requestId === ocrRequestRef.current) setStatus(error instanceof Error ? error.message : "Could not index the book.");
    } finally {
      if (worker) { try { await worker.terminate(); } catch { /* Keep saved OCR records even if worker cleanup fails. */ } }
      if (ocrWorkerRef.current === worker) ocrWorkerRef.current = null;
      if (requestId === ocrRequestRef.current) {
        try { setOcrIndexCount((await listPdfOcrPages(activeId)).length); } catch { /* Keep the last known index count. */ }
        setOcrBusy(false);
        setOcrProgress(null);
      }
    }
  }

  function cancelOcrIndexing() {
    if (!ocrProgress) return;
    ocrRequestRef.current += 1;
    const worker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (worker) void worker.terminate().catch(() => undefined);
    setOcrBusy(false);
    setOcrProgress(null);
    void listPdfOcrPages(activeId).then((records) => setOcrIndexCount(records.length)).catch(() => undefined);
    setStatus("Indexing stopped. Completed pages are saved, and you can resume the remaining pages later.");
  }

  async function analyzeCorrectedOcrText() {
    const requestId = ocrRequestRef.current;
    const documentId = activeId;
    const page = pageNumber;
    const corrected = normalizeOcrText(ocrEditedText);
    setOcrEditedText(corrected);
    setPageStudyAnalysis(analyzePdfPageText(pageNumber, corrected));
    if (!activeDocument || !pageOcrQuality) { setStatus("Preview updated; there is not enough data to save the correction."); return; }
    setOcrSaving(true);
    try {
      const correctedQuality = assessPdfOcr(corrected, pageOcrQuality.confidence === null ? null : pageOcrQuality.confidence * 100);
      const savedAt = new Date().toISOString();
      const previousRecord = await readPdfOcrPage(documentId, page, activeDocument.size, activeDocument.pageCount);
      await savePdfOcrPage({ id: `${documentId}:${page}`, documentId, pageNumber: page, sourceSize: activeDocument.size, sourcePageCount: activeDocument.pageCount, text: corrected, originalText: pageOcrText, confidence: correctedQuality.confidence, band: correctedQuality.band, wordCount: correctedQuality.wordCount, warnings: correctedQuality.warnings, updatedAt: savedAt, ...(previousRecord?.layout ? { layout: previousRecord.layout } : {}) });
      if (requestId !== ocrRequestRef.current) return;
      setPageOcrQuality(correctedQuality);
      setOcrSavedAt(savedAt);
      setOcrPersistedText(corrected);
      setStatus("Corrected text saved locally for this book and page. The original PDF is unchanged.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save the OCR correction."); }
    finally { setOcrSaving(false); }
  }

  async function searchSavedOcr() {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!activeId || !query) return;
    setSearching(true);
    try {
      const records = await listPdfOcrPages(activeId);
      const results = records.flatMap((record) => {
        const index = record.text.toLocaleLowerCase().indexOf(query);
        if (index < 0) return [];
        const start = Math.max(0, index - 65);
        return [{ page: record.pageNumber, snippet: record.text.slice(start, Math.min(record.text.length, index + query.length + 90)) }];
      });
      setSearchResults(results);
      setStatus(results.length ? `Found the phrase in ${results.length} OCR-indexed pages.` : "No match found in saved OCR pages. Run OCR on pages that are not indexed.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not search the OCR index."); }
    finally { setSearching(false); }
  }

  async function copyOcrText() {
    try {
      await navigator.clipboard.writeText(ocrEditedText);
      setStatus("Copied the recognized text after your review.");
    } catch {
      setStatus("Automatic copy failed. You can select and copy the text manually.");
    }
  }

  async function analyzeCurrentPage() {
    if (!pdf || analyzingPage) return;
    const requestId = ocrRequestRef.current;
    setAnalyzingPage(true);
    setPageOcrQuality(null);
    setPageOcrText("");
    setOcrEditedText("");
    setPageStudyAnalysis(null);
    try {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      if (requestId !== ocrRequestRef.current) return;
      const extracted = content.items.map((item) => {
        if (!("str" in item)) return "";
        return item.str + ("hasEOL" in item && item.hasEOL ? "\n" : " ");
      }).join("");
      if (requestId === ocrRequestRef.current) setPageStudyAnalysis(analyzePdfPageText(pageNumber, extracted));
    } catch {
      setStatus("Could not inspect extracted page text. You can continue reading the PDF.");
    } finally {
      if (requestId === ocrRequestRef.current) setAnalyzingPage(false);
    }
  }

  async function linkDocumentToNotebook(notebookId: string) {
    if (!activeId) return;
    try {
      await updateLocalPdfNotebookLink(activeId, notebookId || null);
      await refreshDocuments();
      setStatus(notebookId ? "The book is linked to the notebook on this device." : "The book was unlinked from the notebook.");
    } catch { setStatus("Could not save the book-to-notebook link."); }
  }

  async function restorePageRevision(snapshot: PdfPageSnapshot) {
    if (restoringSnapshot) return;
    setRestoringSnapshot(true);
    try {
      await restorePdfPageSnapshot(snapshot.id);
      const [restoredInk, restoredAnnotations, revisions] = await Promise.all([
        readPdfPageInk(snapshot.pageId), readPdfPageAnnotations(snapshot.pageId), listPdfPageSnapshots(snapshot.pageId),
      ]);
      setInk(restoredInk);
      setPageAnnotations(restoredAnnotations);
      setPageSnapshots(revisions);
      setSelectedAnnotation(null);
      setSelectedAnnotationIds([]);
      setStatus("The page version was restored, and the replaced state was saved in version history.");
      setSnapshotsOpen(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not restore the page version.");
    } finally { setRestoringSnapshot(false); }
  }

  async function removeDocument(id: string) {
    if (!window.confirm("Delete the saved PDF from this device?")) return;
    await deletePdfInkForDocument(id);
    await deleteLocalPdf(id);
    if (activeId === id) { setPdf(null); setActiveId(""); setPageCount(0); setPageNumber(1); setInk([]); setPageAnnotations([]); setSearchResults([]); }
    await refreshDocuments();
  }

  useEffect(() => {
    let cancelled = false;
    if (!inkKey) { setInk([]); setInkLoadedKey(""); return; }
    setInkLoadedKey("");
    Promise.all([readPdfPageInk(inkKey), readPdfPageAnnotations(inkKey), listPdfPageSnapshots(inkKey)]).then(([savedInk, savedAnnotations, snapshots]) => { if (!cancelled) { setInk(savedInk); setPageAnnotations(savedAnnotations); setPageSnapshots(snapshots); setSelectedAnnotation(null); setInkLoadedKey(inkKey); } }).catch(() => { if (!cancelled) setStatus("Could not load page notes or revision history."); });
    return () => { cancelled = true; };
  }, [inkKey]);

  useEffect(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      [...ink, ...(currentInk ? [currentInk] : [])].forEach((stroke) => {
        if (!stroke.points.length) return;
        context.save();
        context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
        context.strokeStyle = stroke.color; context.lineWidth = stroke.width;
        context.lineCap = "round"; context.lineJoin = "round";
        drawSmoothStroke(context, stroke.points.map((point) => ({ x: point.x * rect.width, y: point.y * rect.height })));
        context.restore();
      });
    };
    draw();
    const observer = new ResizeObserver(draw); observer.observe(canvas);
    return () => observer.disconnect();
  }, [ink, currentInk, pdf, pageNumber, zoom]);

  useEffect(() => {
    if (!inkKey || currentInk || inkLoadedKey !== inkKey) return;
    const timeout = window.setTimeout(() => {
      void (async () => {
        try { await savePdfPageInk(inkKey, ink); await touchLocalPdfActivity(activeId); setPageSnapshots(await listPdfPageSnapshots(inkKey)); }
        catch { setStatus("Could not save page ink or create a safe version."); }
      })();
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [inkKey, ink, currentInk, inkLoadedKey, activeId]);


  useEffect(() => {
    if (!inkKey || inkLoadedKey !== inkKey) return;
    const timeout = window.setTimeout(() => {
      void (async () => {
        try { await savePdfPageAnnotations(inkKey, pageAnnotations); await touchLocalPdfActivity(activeId); setPageSnapshots(await listPdfPageSnapshots(inkKey)); }
        catch { setStatus("Could not save page items or create a safe version."); }
      })();
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [inkKey, pageAnnotations, inkLoadedKey, activeId]);


  function addGeometryLine() {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setInkTool("off");
    setAnnotationTool("off");
    setGeometryPlacement({ kind: "line" });
    setStatus("Ruler ready: drag across the page from the start point to the end point.");
  }

  function addGeometryPolygon(shape: "triangle" | "diamond" | "pentagon" | "hexagon" | "rectangle" | "square") {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setInkTool("off");
    setAnnotationTool("off");
    setGeometryPlacement({ kind: "polygon", shape });
    setStatus("Drag on the page to set the size and position of the shape.");
  }

  function addCompassCircle(radiusPercent: number) {
    setMeasuringAngle(false);
    setAnglePoints([]);
    setInkTool("off");
    setAnnotationTool("off");
    setGeometryPlacement({ kind: "circle", radiusPercent });
    setStatus("Compass ready: drag from the circle center to its circumference.");
  }

  function cancelGeometryPlacement() {
    geometryPlacementStart.current = null;
    setGeometryPlacement(null);
    setStatus("Geometry tool cancelled.");
  }

  function startGeometryPlacement(event: ReactPointerEvent<HTMLDivElement>) {
    if (!geometryPlacement || (event.target as HTMLElement).closest(".geometry-instruments, .pdf-object")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    geometryPlacementStart.current = {
      pointerId: event.pointerId,
      x: ((event.clientX - bounds.left) / bounds.width) * 100,
      y: ((event.clientY - bounds.top) / bounds.height) * 100,
    };
  }

  function finishGeometryPlacement(event: ReactPointerEvent<HTMLDivElement>) {
    const start = geometryPlacementStart.current;
    const mode = geometryPlacement;
    if (!start || !mode || start.pointerId !== event.pointerId) return;
    geometryPlacementStart.current = null;
    const bounds = event.currentTarget.getBoundingClientRect();
    const end = {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    };
    let item: PdfPageAnnotation;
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
        setStatus("Drag farther to draw the line.");
        return;
      }
      item = { id: crypto.randomUUID(), type: "shape", shape: "line", x, y, width, height, controlPoints, color: "#2457d6", strokeWidth: 2.5 };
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
      if (maxX - minX < 2 || maxY - minY < 2) { setStatus("Drag farther to create the shape."); return; }
      item = { id: crypto.randomUUID(), type: "shape", shape: mode.shape, x: (minX + maxX) / 2, y: (minY + maxY) / 2, width, height, controlPoints: defaultShapeControlPoints(mode.shape), color: "#2457d6", strokeWidth: 2.5 };
    } else {
      const radiusPx = Math.hypot((end.x - start.x) * bounds.width / 100, (end.y - start.y) * bounds.height / 100);
      const fallbackRadius = mode.radiusPercent * bounds.width / 100;
      const radius = Math.min(radiusPx < 8 ? fallbackRadius : radiusPx,
        start.x * bounds.width / 100, (100 - start.x) * bounds.width / 100,
        start.y * bounds.height / 100, (100 - start.y) * bounds.height / 100);
      if (radius < 4) {
        setStatus("Choose a center slightly farther from the page edges to draw the circle.");
        return;
      }
      const diameter = radius * 2;
      item = { id: crypto.randomUUID(), type: "shape", shape: "circle", x: start.x, y: start.y, width: diameter / bounds.width * 100, height: diameter / bounds.height * 100, color: "#2457d6", strokeWidth: 2.5 };
    }
    setPageAnnotations((items) => [...items, item]);
    setSelectedAnnotation(item.id);
    setGeometryPlacement(null);
    setStatus(mode.kind === "line" ? "The line was drawn at the selected position." : mode.kind === "polygon" ? "The geometric shape was created." : "The circle was drawn from the selected center.");
  }

  function addPageAnnotation(event: React.MouseEvent<HTMLDivElement>) {
    if (measuringAngle) {
      if ((event.target as HTMLElement).closest(".pdf-object, .geometry-instruments")) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const point = {
        x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
        y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
      };
      const next = [...anglePoints, point];
      if (next.length < 3) {
        setAnglePoints(next);
        setStatus(`Angle selection: point ${next.length} of 3`);
        return;
      }
      const angle = createAngleShape(next);
      setAnglePoints([]);
      setMeasuringAngle(false);
      if (!angle) {
        setStatus("These points cannot define an angle. Try again.");
        return;
      }
      const item: PdfPageAnnotation = {
        id: crypto.randomUUID(), type: "shape", shape: "angle",
        x: angle.x, y: angle.y, width: angle.width, height: angle.height,
        controlPoints: angle.controlPoints, color: "#2457d6", strokeWidth: 2.5,
      };
      setPageAnnotations((items) => [...items, item]);
      setSelectedAnnotation(item.id);
      setStatus(`Angle measurement: ${Math.round(angle.degrees)}°`);
      return;
    }
    if (annotationTool === "off") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));
    if (annotationTool === "text") {
      const text = window.prompt("Enter your page note:");
      if (!text?.trim()) return;
      const item: PdfPageAnnotation = { id: crypto.randomUUID(), type: "text", x, y, text: text.trim(), color: "#1f2937" };
      setPageAnnotations((items) => [...items, item]); setSelectedAnnotation(item.id);
    } else {
      const item: PdfPageAnnotation = { id: crypto.randomUUID(), type: "shape", shape: annotationTool, x, y, width: 18, height: 10, color: "#315de8", strokeWidth: 2.8 };
      setPageAnnotations((items) => [...items, item]); setSelectedAnnotation(item.id);
    }
  }
  function addPageImage(file?: File) {
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > 8 * 1024 * 1024) { setStatus("The image must not exceed 8 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d"); if (!context) return;
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const item: PdfPageAnnotation = { id: crypto.randomUUID(), type: "image", x: 50, y: 50, width: 24, height: 22, dataUrl: canvas.toDataURL("image/jpeg", .8), alt: file.name };
        setPageAnnotations((items) => [...items, item]); setSelectedAnnotation(item.id); setAnnotationTool("off");
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function startObjectDrag(event: React.PointerEvent<HTMLButtonElement>, item: PdfPageAnnotation) {
    if ((event.target as HTMLElement).closest(".pdf-object-resize")) return;
    event.stopPropagation();
    if ((event.shiftKey || multiSelectMode) && selectedAnnotationIds.includes(item.id)) {
      const remaining = selectedAnnotationIds.filter((id) => id !== item.id);
      setSelectedAnnotationIds(remaining);
      setSelectedAnnotation(remaining.at(-1) ?? null);
      return;
    }
    const ids = event.shiftKey || multiSelectMode
      ? [...selectedAnnotationIds, item.id]
      : (selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) ? selectedAnnotationIds : [item.id];
    setSelectedAnnotationIds(ids);
    setSelectedAnnotation(ids.includes(item.id) ? item.id : ids.at(-1) ?? null);
    if (!ids.length) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    objectDragRef.current = {
      ids,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origins: pageAnnotations.filter((entry) => ids.includes(entry.id)).map((entry) => ({ id: entry.id, x: entry.x, y: entry.y })),
    };
  }
  function moveObjectPointer(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = objectDragRef.current; const resize = objectResizeRef.current; if (!drag && !resize) return;
    const page = event.currentTarget.parentElement?.parentElement; if (!page) return; const bounds = page.getBoundingClientRect();
    if (drag && drag.pointerId === event.pointerId) {
      let dx = ((event.clientX - drag.startX) / bounds.width) * 100; let dy = ((event.clientY - drag.startY) / bounds.height) * 100;
      const minX = Math.min(...drag.origins.map((origin) => origin.x)); const maxX = Math.max(...drag.origins.map((origin) => origin.x));
      const minY = Math.min(...drag.origins.map((origin) => origin.y)); const maxY = Math.max(...drag.origins.map((origin) => origin.y));
      dx = Math.max(-minX, Math.min(100 - maxX, dx)); dy = Math.max(-minY, Math.min(100 - maxY, dy));
      const origins = new Map(drag.origins.map((origin) => [origin.id, origin]));
      setPageAnnotations((items) => items.map((item) => {
        const origin = origins.get(item.id);
        return origin ? { ...item, x: Math.max(0, Math.min(100, origin.x + dx)), y: Math.max(0, Math.min(100, origin.y + dy)) } : item;
      }));
    } else if (resize && resize.pointerId === event.pointerId) {
      const dw = ((event.clientX - resize.startX) / bounds.width) * 100; const dh = ((event.clientY - resize.startY) / bounds.height) * 100;
      setPageAnnotations((items) => items.map((item) => {
        if (item.id !== resize.id) return item;
        const width = Math.max(3, Math.min(90, resize.width + dw));
        const height = Math.max(3, Math.min(90, resize.height + dh));
        if (item.type === "shape" && (item.shape === "square" || item.shape === "circle")) {
          const sidePixels = Math.max(width * bounds.width / 100, height * bounds.height / 100);
          return { ...item, width: Math.min(90, sidePixels / bounds.width * 100), height: Math.min(90, sidePixels / bounds.height * 100) };
        }
        return { ...item, width, height };
      }));
    }
  }
  function startObjectResize(event: React.PointerEvent<HTMLSpanElement>, item: PdfPageAnnotation) {
    event.preventDefault(); event.stopPropagation(); (event.currentTarget.parentElement as HTMLButtonElement | null)?.setPointerCapture(event.pointerId); objectDragRef.current = null;
    objectResizeRef.current = { id: item.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, width: item.width ?? 18, height: item.height ?? 10 };
  }
  function finishObjectPointer(event: React.PointerEvent<HTMLButtonElement>) { if (objectDragRef.current?.pointerId === event.pointerId) objectDragRef.current = null; if (objectResizeRef.current?.pointerId === event.pointerId) objectResizeRef.current = null; }

  function startPdfShapePointEdit(event: React.PointerEvent<SVGCircleElement>, itemId: string, pointIndex: number) {
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    shapePointDragRef.current = { id: itemId, pointIndex, pointerId: event.pointerId };
    setSelectedAnnotation(itemId);
  }
  function movePdfShapePoint(event: React.PointerEvent<SVGCircleElement>) {
    const drag = shapePointDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault(); event.stopPropagation();
    const bounds = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    const point = { x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)), y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)) };
    setPageAnnotations((items) => items.map((item) => {
      if (item.id !== drag.id || item.type !== "shape" || !item.shape) return item;
      const points = item.controlPoints ?? defaultShapeControlPoints(item.shape);
      return { ...item, controlPoints: points.map((entry, index) => index === drag.pointIndex ? point : entry) };
    }));
  }
  function finishPdfShapePointEdit(event: React.PointerEvent<SVGCircleElement>) {
    if (shapePointDragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    shapePointDragRef.current = null;
  }

  function startPdfShapeRotation(event: React.PointerEvent<HTMLSpanElement>, item: PdfPageAnnotation) {
    event.preventDefault(); event.stopPropagation();
    const bounds = event.currentTarget.closest(".pdf-annotated-page")?.getBoundingClientRect();
    if (!bounds) return;
    const centerX = bounds.left + (item.x / 100) * bounds.width;
    const centerY = bounds.top + (item.y / 100) * bounds.height;
    shapeRotationDragRef.current = { id: item.id, pointerId: event.pointerId, centerX, centerY, startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX), startRotation: item.rotation ?? 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedAnnotation(item.id);
  }
  function movePdfShapeRotation(event: React.PointerEvent<HTMLSpanElement>) {
    const drag = shapeRotationDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault(); event.stopPropagation();
    const angle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX);
    let angleDelta = angle - drag.startAngle;
    if (angleDelta > Math.PI) angleDelta -= Math.PI * 2;
    if (angleDelta < -Math.PI) angleDelta += Math.PI * 2;
    const rotation = drag.startRotation + (angleDelta * 180) / Math.PI;
    setPageAnnotations((items) => items.map((item) => item.id === drag.id ? { ...item, rotation } : item));
  }
  function finishPdfShapeRotation(event: React.PointerEvent<HTMLSpanElement>) {
    if (shapeRotationDragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    shapeRotationDragRef.current = null;
  }
  function updateSelectedPdfShape(patch: Partial<PdfPageAnnotation>) {
    if (!selectedAnnotation) return;
    setPageAnnotations((items) => items.map((item) => item.id === selectedAnnotation && item.type === "shape" ? { ...item, ...patch } : item));
  }

  function duplicateSelectedPdfAnnotation() {
    const ids = selectedAnnotationIds.length ? selectedAnnotationIds : selectedAnnotation ? [selectedAnnotation] : [];
    const copies = pageAnnotations.filter((item) => ids.includes(item.id)).map((source) => ({
      ...source, id: crypto.randomUUID(), x: Math.min(94, source.x + 3), y: Math.min(94, source.y + 3),
    }));
    if (!copies.length) return;
    setPageAnnotations((items) => [...items, ...copies]);
    setSelectedAnnotationIds(copies.map((item) => item.id));
    setSelectedAnnotation(copies[0].id);
    setStatus(copies.length > 1 ? "Selected items were copied as a group." : "An independent copy of the item was created.");
  }

  function editSelectedPdfAnnotation() {
    const source = pageAnnotations.find((item) => item.id === selectedAnnotation);
    if (!source || source.type !== "text") return;
    const value = window.prompt("Edit note:", source.text ?? "");
    if (value?.trim()) setPageAnnotations((items) => items.map((item) => item.id === source.id ? { ...item, text: value.trim() } : item));
  }

  function deleteSelectedPdfAnnotation() {
    const ids = selectedAnnotationIds.length ? selectedAnnotationIds : selectedAnnotation ? [selectedAnnotation] : [];
    if (!ids.length) return;
    setPageAnnotations((items) => items.filter((item) => !ids.includes(item.id)));
    setSelectedAnnotation(null);
    setSelectedAnnotationIds([]);
  }


  function calibrateSelectedPdfShape() {
    if (!selectedPdfShape?.shape || !isClosedPolygonShape(selectedPdfShape.shape)) return;
    const page = canvasRef.current?.getBoundingClientRect();
    const aspect = page && selectedPdfShape.width && selectedPdfShape.height ? (selectedPdfShape.width / selectedPdfShape.height) * (page.width / page.height) : (selectedPdfShape.width ?? 1) / (selectedPdfShape.height ?? 1);
    const measure = measurePolygonGeometry(selectedPdfShape.controlPoints ?? defaultShapeControlPoints(selectedPdfShape.shape), aspect);
    const firstSide = measure?.sides[0]?.length ?? 0;
    if (firstSide <= 0) return;
    const entered = window.prompt("Enter the real length of the first side and its unit, for example 5 cm, 120 mm, or 1.2 m", selectedPdfShape.measurementScale && selectedPdfShape.measurementUnit ? `5 ${selectedPdfShape.measurementUnit}` : "5 cm");
    if (entered === null) return;
    const calibration = parsePolygonCalibration(entered, firstSide);
    if (!calibration) {
      window.alert("Invalid format. Enter a positive number followed by mm, cm, or m, for example 5 cm.");
      return;
    }
    updateSelectedPdfShape({ measurementScale: calibration.scale, measurementUnit: calibration.unit, showSideMeasures: true, showAreaMeasures: true });
  }

  function clearSelectedPdfShapeCalibration() {
    updateSelectedPdfShape({ measurementScale: undefined, measurementUnit: undefined });
  }
  function startInk(event: React.PointerEvent<HTMLCanvasElement>) {
    if (inkTool === "off" || event.pointerType !== "pen") return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    const erase = inkTool === "eraser";
    setCurrentInk({ points: [{ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }], color: inkStyle.color, width: (inkTool === "highlight" ? 16 : erase ? 20 : 2.5) * inkStyle.scale, erase });
  }
  function moveInk(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!currentInk) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nativeEvent = event.nativeEvent;
    const samples = typeof nativeEvent.getCoalescedEvents === "function" ? nativeEvent.getCoalescedEvents() : [nativeEvent];
    const points = samples.map((sample) => ({
      x: Math.max(0, Math.min(1, (sample.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (sample.clientY - rect.top) / rect.height)),
    }));
    setCurrentInk((stroke) => stroke ? { ...stroke, points: [...stroke.points, ...points] } : null);
  }
  function finishInk() {
    if (currentInk) {
      const rect = inkCanvasRef.current?.getBoundingClientRect();
      const canRecognize = false;
      const recognized = canRecognize && rect
        ? recognizeGeometry(currentInk.points.map((point) => ({ x: point.x * rect.width, y: point.y * rect.height })))
        : null;
      if (recognized && rect && rect.width > 0 && rect.height > 0) {
        const item: PdfPageAnnotation = {
          id: crypto.randomUUID(), type: "shape", shape: recognized.shape,
          x: (recognized.centerX / rect.width) * 100,
          y: (recognized.centerY / rect.height) * 100,
          width: Math.max(2, (recognized.width / rect.width) * 100),
          height: Math.max(1.5, (recognized.height / rect.height) * 100),
          color: currentInk.color, strokeWidth: currentInk.width, rotation: recognized.rotation,
          ...(recognized.controlPoints ? { controlPoints: recognized.controlPoints } : {}),
        };
        setPageAnnotations((items) => [...items, item]);
        setSelectedAnnotation(item.id);
        setInkTool("off");
        setStatus("The drawing was converted into a movable, resizable geometric shape.");
      } else {
        setInk((existing) => [...existing, currentInk]);
      }
    }
    setCurrentInk(null);
  }
  function toggleSmartShapes() {
    setSmartShapes((value) => {
      const next = !value;
      try {
        const raw = localStorage.getItem("rander.drawing-tools.v1");
        const existing = raw ? JSON.parse(raw) as Record<string, unknown> : {};
        localStorage.setItem("rander.drawing-tools.v1", JSON.stringify({ ...existing, smartShapes: next }));
      } catch { /* The current session setting still works if storage is unavailable. */ }
      return next;
    });
  }
  const undoInk = history.undo;
  const redoInkStroke = history.redo;

  useEffect(() => {
    const handleInkHistoryKeys = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))) return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && event.shiftKey || key === "y") {
        event.preventDefault();
        redoInkStroke();
      } else if (key === "z") {
        event.preventDefault();
        undoInk();
      }
    };
    window.addEventListener("keydown", handleInkHistoryKeys);
    return () => window.removeEventListener("keydown", handleInkHistoryKeys);
  }, [undoInk, redoInkStroke]);

  const activeDocument = documents.find((item) => item.id === activeId);
  const selectedPdfAnnotation = pageAnnotations.find((item) => item.id === selectedAnnotation);
  const selectedPdfShape = pageAnnotations.find((item) => item.id === selectedAnnotation && item.type === "shape");
  const ocrLayoutIsCurrent = Boolean(inkKey && ocrWordLayoutKey === inkKey);
  const selectedOcrWord = !ocrLayoutIsCurrent || selectedOcrWordIndex === null ? null : ocrWordLayout[selectedOcrWordIndex] ?? null;
  const ocrSearchMatchIndexes = useMemo(() => findPdfOcrPhraseWordIndexes(ocrWordLayout, searchQuery), [ocrWordLayout, searchQuery]);
  const ocrPageStructure = useMemo(() => ocrLayoutIsCurrent ? analyzePdfOcrPageStructure(ocrWordLayout) : null, [ocrLayoutIsCurrent, ocrWordLayout]);
  const ocrTableCandidates = useMemo(() => ocrLayoutIsCurrent ? detectPdfOcrTableCandidates(ocrWordLayout) : [], [ocrLayoutIsCurrent, ocrWordLayout]);
  return (
    <main className="pdf-reader" dir="rtl">
      <header className="pdf-reader-header">
        <Link href="/dashboard" className="pdf-reader-brand"><span className="pdf-reader-brand-mark"><Icon name="brand" size={22} /></span><span>Rander<small>Intelligent Learning Platform</small></span></Link>
        <nav className="pdf-reader-nav" aria-label="Main navigation">
          <Link href="/dashboard"><Icon name="home" size={15} /> Home</Link>
          <Link href="/curriculum"><Icon name="library" size={15} /> Curriculum</Link>
          <Link href="/" ><Icon name="pen" size={15} /> Notebooks</Link>
        </nav>
      </header>
      <section className="pdf-reader-intro">
        <span>PDF Library · Reader</span>
        <h1>Read your books in Notebooks</h1>
        <p>Import PDFs and view pages with navigation and zoom. Files are stored in this browser on this device only.</p>
      </section>
      <section className="pdf-library-panel">
        <label className="pdf-import-button"><Icon name="plus" size={16} /> Import PDF<input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { void importPdf(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <span className="pdf-local-note">Up to 100 MB · Files are not uploaded to a server</span>
        <div className="pdf-backup-actions"><button type="button" onClick={() => void exportEditableBackup()} disabled={!activeId || busy}>Create editable backup</button><label className="pdf-import-backup-button">Restore backup<input ref={backupPickerRef} type="file" accept=".rander-backup.json,application/json" disabled={busy} onChange={(event) => { void importEditableBackup(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
        {documents.length > 0 ? <div className="pdf-document-list">{documents.map((item) => <div className={activeId === item.id ? "pdf-document active" : "pdf-document"} key={item.id}><button onClick={() => void openDocument(item.id)} disabled={busy}><strong>{item.name}</strong><small>{item.pageCount} Page · {(item.size / 1024 / 1024).toFixed(1)} MB</small></button><button className="pdf-delete" onClick={() => void removeDocument(item.id)} aria-label="Delete Book"><Icon name="x" size={16} /></button></div>)}</div> : <p className="pdf-empty">No documents have been imported yet.</p>}
      </section>
      <section className="pdf-viewer">
        <div className="pdf-viewer-toolbar">
          <strong>{activeDocument?.name ?? "Book preview"}</strong>
          <div className="pdf-viewer-controls">
            <button onClick={() => setZoom((value) => Math.max(.6, +(value - .1).toFixed(1)))} disabled={!pdf} aria-label="Zoom out"><Icon name="minus" size={15} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((value) => Math.min(2, +(value + .1).toFixed(1)))} disabled={!pdf} aria-label="Zoom in"><Icon name="plus" size={15} /></button>
            <button onClick={() => navigateToPdfPage(pageNumber - 1)} disabled={!pdf || pageNumber <= 1}>Previous</button>
            <span>{pdf ? `Page ${pageNumber} / ${pageCount}` : "—"}</span>
            <button onClick={() => navigateToPdfPage(pageNumber + 1)} disabled={!pdf || pageNumber >= pageCount}>Next</button>
          </div>
          <label className="pdf-notebook-link">Link to notebook
            <select value={activeDocument?.linkedNotebookId ?? ""} disabled={!activeId || notebooks.length === 0} onChange={(event) => void linkDocumentToNotebook(event.target.value)}>
              <option value="">Not linked</option>
              {notebooks.map((notebook) => <option key={notebook.id} value={notebook.id}>{notebook.title}</option>)}
            </select>
          </label>
        </div>
        <div className="pdf-search-panel">
          <form className="pdf-search-form" onSubmit={(event) => { event.preventDefault(); void searchDocument(); }}>
            <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search for a word or phrase in the book…" disabled={!pdf || searching} aria-label="Search within book" />
            <button type="submit" disabled={!pdf || searching || !searchQuery.trim()}>{searching ? "Searching…" : "Search book"}</button>
          </form>
          <div className="pdf-ocr-index-tools"><span>{ocrIndexCount} pages indexed with saved OCR text</span><button type="button" disabled={!activeId || searching || !searchQuery.trim()} onClick={() => void searchSavedOcr()}>Search saved OCR</button></div>
          {searchResults.length > 0 && <div className="pdf-search-results" aria-live="polite">
            {searchResults.map((result) => <button key={result.page} type="button" onClick={() => navigateToPdfPage(result.page)} className={pageNumber === result.page ? "active" : ""}><strong>Page {result.page}</strong><span>{result.snippet}</span></button>)}
          </div>}
        </div>
        <section className="pdf-study-analysis" aria-label="Inspect page content">
          <div className="pdf-study-analysis-heading">
            <div><strong>Understand page content</strong><small>Text extraction and OCR run in your browser and do not change the original file.</small></div>
            <div className="pdf-study-analysis-actions">
              <button type="button" onClick={() => void analyzeCurrentPage()} disabled={!pdf || analyzingPage || ocrBusy}>{analyzingPage ? "Inspecting page…" : "Inspect embedded text"}</button>
              <button type="button" onClick={() => void recognizeCurrentPage()} disabled={!pdf || analyzingPage || ocrBusy}>{ocrBusy && !ocrProgress ? "Running OCR…" : "OCR current page"}</button>
              {ocrProgress ? <button type="button" onClick={cancelOcrIndexing}>Stop indexing</button> : <button type="button" onClick={() => void indexEntireDocument()} disabled={!pdf || !activeDocument || ocrBusy}>Index unprocessed pages</button>}
            </div>
          </div>
          {ocrProgress && <div className="pdf-ocr-progress" role="status" aria-live="polite"><div><span>Book indexing progress</span><strong>{ocrProgress.completed} / {ocrProgress.total}</strong></div><progress max={ocrProgress.total} value={ocrProgress.completed} /><small>Each page is saved when processing finishes. If you stop the process, already saved pages will be kept.</small></div>}
          {pageStudyAnalysis && <div className="pdf-study-analysis-result" aria-live="polite">
            <div className="pdf-study-analysis-meta"><span>page {pageStudyAnalysis.pageNumber}</span><span>{pageStudyAnalysis.wordCount} extracted words</span><span>{pageStudyAnalysis.characterCount} characters</span></div>
            {pageOcrQuality && <div className={"pdf-ocr-quality " + pageOcrQuality.band}><strong>OCR result: {pageOcrQuality.band === "high" ? "Provisionally good" : pageOcrQuality.band === "review" ? "Needs review" : "Unreliable"}</strong><span>Confidence: {pageOcrQuality.confidence === null ? "unavailable" : Math.round(pageOcrQuality.confidence * 100) + "%"}</span><span>{pageOcrQuality.wordCount} words</span>{pageOcrQuality.warnings.length > 0 && <ul>{pageOcrQuality.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}</div>}
            {pageOcrQuality && <section className="pdf-ocr-text-review" aria-label="Review OCR text">
              <div className="pdf-ocr-text-review-heading"><div><strong>Extracted page text</strong><small>Review words, numbers, and symbols. Corrections are saved locally with the book and do not change the original PDF.</small></div><span>{pageOcrText.length.toLocaleString("en-US")} characters</span></div>
              <textarea dir="auto" value={ocrEditedText} onChange={(event) => setOcrEditedText(event.target.value)} rows={8} spellCheck={false} aria-label="Editable extracted text" />
              <div className="pdf-ocr-text-actions"><button type="button" onClick={() => void analyzeCorrectedOcrText()} disabled={!ocrEditedText.trim() || ocrSaving}>{ocrSaving ? "Saving correction…" : "Save correction and refresh study points"}</button><button type="button" onClick={() => void copyOcrText()} disabled={!ocrEditedText}>Copy text</button><button type="button" onClick={() => setOcrEditedText(pageOcrText)} disabled={ocrEditedText === pageOcrText}>Restore original OCR text</button></div><small className="pdf-ocr-saved-state">{ocrEditedText === ocrPersistedText && ocrSavedAt ? `Saved locally: ${new Date(ocrSavedAt).toLocaleString("en-US")}` : "Unsaved edits"}</small>
            </section>}
            {pageStudyAnalysis.quality === "usable" ? <p className="pdf-study-quality">Extracted text is suitable for previewing study points, but it should be visually reviewed.</p> : <p className="pdf-study-quality warning">{pageStudyAnalysis.quality === "scanned-or-empty" ? "No extractable text was found. This page may need OCR; no replacement text was invented." : "Extraction quality is limited. Review the original page before relying on any point."}</p>}
            {pageStudyAnalysis.warnings.length > 0 && <ul className="pdf-study-warnings">{pageStudyAnalysis.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
            {pageStudyAnalysis.keyPoints.length > 0 && <><h4>Highlights from the original text</h4><ol>{pageStudyAnalysis.keyPoints.map((point) => <li key={point.startOffset}><button type="button" onClick={() => navigateToPdfPage(point.pageNumber)}>{point.text}</button><small>Source: page {point.pageNumber} · Position in extracted text {point.startOffset}–{point.endOffset}</small></li>)}</ol><h4>Text self-review</h4><ul>{pageStudyAnalysis.reviewPrompts.map((prompt) => <li key={prompt.startOffset}>{prompt.text}</li>)}</ul></>}
            <p className="pdf-study-disclaimer">OCR results are estimates, not a guarantee of accuracy. Visually review names, numbers, equations, and diagrams. This is a local extraction preview, not an AI-generated explanation or an assessment with approved answers.</p>
          </div>}
        </section>
        {activeDocument && <PdfLearningGraphReview
          documentId={activeDocument.id}
          pageNumber={pageNumber}
          pageCount={activeDocument.pageCount}
          sourceText={pageOcrText}
          words={ocrLayoutIsCurrent ? ocrWordLayout : []}
          confidence={pageOcrQuality?.confidence ?? null}
        />}
        <div className="pdf-ink-toolbar"><div className="pdf-ink-pill pdf-back-pill"><Link href="/notes" className="pdf-writing-back" aria-label="Back to notes"><Icon name="arrow-left" size={18} /></Link></div><div className="pdf-ink-pill pdf-tools-pill"><InkBar tools={["browse", ...PENS, "marker", "eraser", "text"]} active={annotationTool === "text" ? "text" : annotationTool !== "off" ? "shape" : inkTool === "off" ? "browse" : inkTool === "highlight" ? "marker" : inkTool} onPick={(id, p) => {
          setInkTool(PENS.includes(id) ? "pen" : id === "marker" ? "highlight" : id === "eraser" ? "eraser" : "off");
          setAnnotationTool(id === "text" ? "text" : id === "shape" ? "rectangle" : "off");
          setInkStyle({ color: p.color, scale: p.scale });
        }} /></div><div className="pdf-ink-pill pdf-actions-pill"><button onClick={undoInk} disabled={!history.canUndo} title="Undo last edit" aria-label="Undo"><Icon name="undo" size={15} /></button><button onClick={redoInkStroke} disabled={!history.canRedo} title="Redo last edit" aria-label="Redo"><Icon name="redo" size={15} /></button><button type="button" className="pdf-writing-share" aria-label="Share" onClick={() => { const payload = { title: activeDocument?.name ?? "Rander PDF", url: window.location.href }; if (navigator.share) void navigator.share(payload).catch(() => undefined); else if (navigator.clipboard) void navigator.clipboard.writeText(payload.url).catch(() => undefined); }}><Icon name="arrow-up-right" size={16} /></button><button type="button" className="pdf-writing-info" aria-label="Document information" title="Document information" aria-expanded={documentInfoOpen} aria-controls="pdf-document-info" disabled={!activeDocument} onClick={() => setDocumentInfoOpen((open) => !open)}><Icon name="info" size={16} /></button>{documentInfoOpen && activeDocument && <div className="pdf-document-info-popover" id="pdf-document-info" role="dialog" aria-label="Document information"><div className="pdf-document-info-heading"><strong>Document information</strong><button type="button" onClick={() => setDocumentInfoOpen(false)} aria-label="Close document information"><Icon name="x" size={14} /></button></div><dl><dt>File</dt><dd>{activeDocument.name}</dd><dt>Pages</dt><dd>{pageCount}</dd><dt>Current page</dt><dd>{pageNumber}</dd><dt>File size</dt><dd>{(activeDocument.size / (1024 * 1024)).toFixed(1)} MB</dd><dt>Last updated</dt><dd>{new Date(activeDocument.updatedAt).toLocaleDateString("en-US")}</dd></dl></div>}</div><div className="pdf-hidden-actions"><button type="button" disabled={!pdf} onClick={() => setSnapshotsOpen((value) => !value)} aria-expanded={snapshotsOpen} aria-controls="pdf-page-revisions" title="Page version history">Revisions ({pageSnapshots.length})</button><button className={smartShapes ? "active smart-pdf-shapes" : "smart-pdf-shapes"} onClick={toggleSmartShapes} aria-pressed={smartShapes}>Smart shape recognition</button>{selectedPdfShape && <><span className="pdf-tool-divider" /><div className="pdf-shape-edit-controls" role="group" aria-label="Selected shape settings"><div className="pdf-shape-edit-colors">{["#315de8", "#242832", "#d64b55", "#21866b", "#8b5cf6"].map((color) => <button key={color} type="button" className={selectedPdfShape.color === color ? "active" : ""} style={{ backgroundColor: color }} onClick={() => updateSelectedPdfShape({ color })} aria-label={`Color ${color}`} aria-pressed={selectedPdfShape.color === color} />)}</div><div className="pdf-shape-edit-widths">{[1.5, 2.5, 4, 6].map((width) => <button key={width} type="button" className={(selectedPdfShape.strokeWidth ?? 2.8) === width ? "active" : ""} onClick={() => updateSelectedPdfShape({ strokeWidth: width })} aria-label={"Width " + width} aria-pressed={(selectedPdfShape.strokeWidth ?? 2.8) === width}><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 6H22" stroke="currentColor" strokeWidth={width} strokeLinecap="round" /></svg></button>)}</div><div className="pdf-angle-actions"><button type="button" className={selectedPdfShape.showAngleMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={() => updateSelectedPdfShape({ showAngleMeasures: !selectedPdfShape.showAngleMeasures })}>Measure angles</button><button type="button" className={selectedPdfShape.showAngleMarks ? "active" : ""} disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={() => updateSelectedPdfShape({ showAngleMarks: !selectedPdfShape.showAngleMarks })}>Angle markers</button><button type="button" className={selectedPdfShape.showSideMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={() => updateSelectedPdfShape({ showSideMeasures: !selectedPdfShape.showSideMeasures })}>Measure sides</button><button type="button" className={selectedPdfShape.showAreaMeasures ? "active" : ""} disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={() => updateSelectedPdfShape({ showAreaMeasures: !selectedPdfShape.showAreaMeasures })}>Area and perimeter</button><button type="button" disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={calibrateSelectedPdfShape}>Calibrate units</button><button type="button" className={geometryAnalysisOpen ? "active" : ""} disabled={!isClosedPolygonShape(selectedPdfShape.shape ?? "")} onClick={() => setGeometryAnalysisOpen((value) => !value)} aria-expanded={geometryAnalysisOpen}>Analyze shape</button>{selectedPdfShape.measurementScale && <button type="button" onClick={clearSelectedPdfShapeCalibration}>Clear calibration</button>}</div>{geometryAnalysisOpen && selectedPdfShape.shape && isClosedPolygonShape(selectedPdfShape.shape) && (() => { const pageRect = canvasRef.current?.getBoundingClientRect(); const aspect = pageRect && selectedPdfShape.width && selectedPdfShape.height ? (selectedPdfShape.width / selectedPdfShape.height) * (pageRect.width / pageRect.height) : (selectedPdfShape.width ?? 1) / (selectedPdfShape.height ?? 1); const validation = validatePolygon(selectedPdfShape.controlPoints ?? defaultShapeControlPoints(selectedPdfShape.shape)); const analysis = validation ? null : analyzePolygon(selectedPdfShape.controlPoints ?? defaultShapeControlPoints(selectedPdfShape.shape), aspect, selectedPdfShape.measurementScale && selectedPdfShape.measurementUnit ? { scale: selectedPdfShape.measurementScale, unit: selectedPdfShape.measurementUnit } : undefined); return validation ? <section className="geometry-analysis-panel" aria-live="polite"><h3>Geometry analysis unavailable</h3><p>{validation}</p></section> : analysis ? <section className="geometry-analysis-panel" aria-live="polite"><h3>{analysis.classification}</h3><p>{analysis.sidePattern} · {analysis.anglePattern}</p><ol>{analysis.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></section> : null; })()}</div></>}<span className="pdf-tool-divider" /><button onClick={() => imagePickerRef.current?.click()}>Image</button><input ref={imagePickerRef} type="file" accept="image/*" hidden onChange={(event) => { addPageImage(event.target.files?.[0]); event.currentTarget.value = ""; }} /></div></div>
        <div className="pdf-ocr-word-toolbar" role="group" aria-label="OCR word layer">
          <button type="button" disabled={!ocrLayoutIsCurrent || !ocrWordLayout.length} className={ocrWordOverlayEnabled && ocrLayoutIsCurrent ? "active" : ""} aria-pressed={ocrWordOverlayEnabled} onClick={() => { setOcrWordOverlayEnabled((value) => !value); setSelectedOcrWordIndex(null); }}>
            {ocrWordOverlayEnabled ? "Hide word positions" : "Show word positions"}{ocrWordLayout.length ? ` · ${ocrWordLayout.length.toLocaleString("en-US")}` : ""}
          </button>
          {selectedOcrWord && <>
            <span className="pdf-ocr-word-selected" dir="auto" aria-live="polite">{selectedOcrWord.text}</span>
            <button type="button" onClick={() => { const word = selectedOcrWord; if (!word) return; if (!navigator.clipboard?.writeText) { setStatus("Clipboard access is unavailable here. Select and copy the word manually."); return; } void navigator.clipboard.writeText(word.text).then(() => setStatus("Selected words copied."), () => setStatus("Could not copy words. Check clipboard permission.")); }}>Copy words</button>
            <small>Direction {selectedOcrWord.direction === "rtl" ? "right to left" : "left to right"} · Confidence {selectedOcrWord.confidence === null ? "unavailable" : Math.round(selectedOcrWord.confidence * 100) + "%"}</small>
          </>}
          {ocrWordOverlayEnabled && <small>Click words to select and copy them. Search matches are highlighted on the page.</small>}
          {ocrWordOverlayEnabled && ocrWordLayout.length > 5000 && <small>The first 5,000 positions are shown to maintain page performance.</small>}
        </div>
        {ocrPageStructure && ocrPageStructure.regions.length > 0 && <details className="pdf-ocr-structure">
          <summary>Extracted page structure · {ocrPageStructure.lines.length} lines · {ocrPageStructure.regions.length} regions</summary>
          <p>This approximate layout is based on word positions. Open a region to locate its start on the page; review the original image before relying on column or table order.</p>
          <ol>
            {ocrPageStructure.regions.map((region, index) => {
              const firstLine = ocrPageStructure.lines[region.lineIndexes[0]];
              const firstWordIndex = firstLine?.wordIndexes[0];
              return <li key={`${region.kind}-${index}`}>
                <button type="button" disabled={firstWordIndex === undefined} onClick={() => {
                  if (firstWordIndex === undefined) return;
                  setOcrWordOverlayEnabled(true);
                  setSelectedOcrWordIndex(firstWordIndex);
                }}>
                  <span>{region.kind === "heading" ? "Possible heading" : region.kind === "short-line" ? "Short line" : "Possible paragraph"}</span>
                  <strong dir="auto">{region.text.slice(0, 220)}</strong>
                  {region.reviewSuggested && <small>OCR accuracy review recommended</small>}
                </button>
              </li>;
            })}
          </ol>
          {ocrPageStructure.mixedDirection && <small>This page contains Arabic and English lines. Mixed-direction line order may need review.</small>}
        </details>}
        {ocrTableCandidates.length > 0 && <PdfOcrTableReview candidates={ocrTableCandidates} pageNumber={pageNumber} />}
        {snapshotsOpen && <section id="pdf-page-revisions" className="pdf-page-revisions" aria-label="Page version history"><div className="pdf-page-revisions-heading"><strong>Current page versions</strong><span>Editable copies · saved on this device</span></div>{pageSnapshots.length ? <ol>{pageSnapshots.map((snapshot) => <li key={snapshot.id}><span><strong>{new Date(snapshot.createdAt).toLocaleString("en-US")}</strong><small>{snapshot.record.strokes.length} pen strokes · {(snapshot.record.annotations ?? []).length} annotations</small></span><button type="button" disabled={restoringSnapshot || inkLoadedKey !== inkKey} onClick={() => void restorePageRevision(snapshot)}>Restore this version</button></li>)}</ol> : <p>There are no previous versions of this page yet. A previous copy will be created automatically after the first saved edit.</p>}</section>}<div ref={pdfStageRef} className="pdf-page-stage" onScroll={(event) => {
          const stage = event.currentTarget;
          const center = stage.getBoundingClientRect().top + stage.clientHeight * 0.46;
          const pages = Array.from(stage.querySelectorAll<HTMLElement>("[data-pdf-page]"));
          let nearest = pageNumber;
          let nearestDistance = Number.POSITIVE_INFINITY;
          for (const page of pages) {
            const rect = page.getBoundingClientRect();
            const distance = center < rect.top ? rect.top - center : center > rect.bottom ? center - rect.bottom : 0;
            if (distance < nearestDistance) { nearestDistance = distance; nearest = Number(page.dataset.pdfPage); }
          }
          if (nearest > 0 && nearest !== pageNumber) setPageNumber(nearest);
        }}>{pdf ? <div className="pdf-page-stack">{Array.from({ length: pageCount }, (_, index) => {
          const renderedPage = index + 1;
          return renderedPage === pageNumber ? <div className="pdf-annotated-page" data-pdf-page={renderedPage} key={renderedPage} onClick={addPageAnnotation} onPointerDown={startGeometryPlacement} onPointerUp={finishGeometryPlacement} onPointerCancel={cancelGeometryPlacement} style={geometryPlacement ? { cursor: "crosshair", touchAction: "none" } : undefined}>
            <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} />
            {ocrWordOverlayEnabled && ocrLayoutIsCurrent && ocrWordLayout.length > 0 && inkTool === "off" && annotationTool === "off" && !geometryPlacement && !measuringAngle && <div className="pdf-ocr-word-layer" aria-label="Extracted word positions" dir="ltr">
              {ocrWordLayout.slice(0, 5000).map((word, index) => {
                const isSelected = selectedOcrWordIndex === index;
                const isSearchHit = ocrSearchMatchIndexes.has(index);
                return <button key={index} type="button" className={`pdf-ocr-word-box${isSelected ? " selected" : ""}${isSearchHit ? " search-hit" : ""}`} style={{ left: `${word.x * 100}%`, top: `${word.y * 100}%`, width: `${word.width * 100}%`, height: `${word.height * 100}%` }} title={`${word.text} · ${word.direction.toUpperCase()}${word.confidence === null ? "" : ` · ${Math.round(word.confidence * 100)}%`}`} aria-label={`Select word: ${word.text}`} onClick={(event) => { event.stopPropagation(); setSelectedOcrWordIndex(index); }}>
                  <span className="pdf-ocr-word-box-label">{word.text}</span>
                </button>;
              })}
            </div>}
            <div className="pdf-object-layer">{pageAnnotations.map((item) => <button key={item.id} type="button" className={`pdf-object ${item.type} ${item.shape ?? ""} ${(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) ? "selected" : ""}`} style={{ left: `${item.x}%`, top: `${item.y}%`, width: item.width ? `${item.width}%` : undefined, height: item.height ? `${item.height}%` : undefined, color: item.color, transform: item.type === "shape" ? `translate(-50%, -50%) rotate(${item.rotation ?? 0}deg)` : undefined }} onPointerDown={(event) => startObjectDrag(event, item)} onPointerMove={moveObjectPointer} onPointerUp={finishObjectPointer} onPointerCancel={finishObjectPointer} onClick={(event) => { event.stopPropagation(); if (!event.shiftKey && !multiSelectMode) { setSelectedAnnotation(item.id); setSelectedAnnotationIds([item.id]); } }} onDoubleClick={(event) => { event.stopPropagation(); if (item.type === "text") { const value = window.prompt("Edit note:", item.text ?? ""); if (value?.trim()) setPageAnnotations((items) => items.map((entry) => entry.id === item.id ? { ...entry, text: value.trim() } : entry)); } }}>{item.type === "text" ? item.text : item.type === "image" ? <NextImage src={item.dataUrl ?? ""} alt={item.alt ?? "Added image"} width={1200} height={900} unoptimized /> : <svg className="pdf-recognized-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ strokeWidth: item.strokeWidth ?? 2.8 }}>{item.shape === "angle" ? <><path d={editableShapePath(item.shape, item.controlPoints ?? defaultShapeControlPoints(item.shape))} />{(() => { const measurement = measureThreePointAngle(item.controlPoints ?? []); return measurement ? <><path className="angle-arc-marker" d={measurement.arcPath} /><text className="angle-degree-label" x={measurement.labelX} y={measurement.labelY}>{Math.round(measurement.degrees)}°</text></> : null; })()}</> : item.shape === "circle" ? <circle cx="50" cy="50" r="45" /> : item.shape === "ellipse" ? <ellipse cx="50" cy="50" rx="45" ry="45" /> : <path d={editableShapePath(item.shape ?? "rectangle", item.controlPoints ?? defaultShapeControlPoints(item.shape ?? "rectangle"))} />}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && (item.shape === "arc" || item.shape === "curve") && <path className="pdf-shape-control-guide" d={item.shape === "arc" ? `M ${item.controlPoints?.[0]?.x ?? 0} ${item.controlPoints?.[0]?.y ?? 0} L ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} M ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} L ${item.controlPoints?.[2]?.x ?? 0} ${item.controlPoints?.[2]?.y ?? 0}` : `M ${item.controlPoints?.[0]?.x ?? 0} ${item.controlPoints?.[0]?.y ?? 0} L ${item.controlPoints?.[1]?.x ?? 0} ${item.controlPoints?.[1]?.y ?? 0} M ${item.controlPoints?.[3]?.x ?? 0} ${item.controlPoints?.[3]?.y ?? 0} L ${item.controlPoints?.[2]?.x ?? 0} ${item.controlPoints?.[2]?.y ?? 0}`} />}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && (item.controlPoints ?? defaultShapeControlPoints(item.shape ?? "rectangle")).map((point, pointIndex) => <circle key={pointIndex} className="pdf-shape-control-point" cx={point.x} cy={point.y} r="3.5" onPointerDown={(event) => startPdfShapePointEdit(event, item.id, pointIndex)} onPointerMove={movePdfShapePoint} onPointerUp={finishPdfShapePointEdit} onPointerCancel={finishPdfShapePointEdit} />)}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && item.type === "shape" && item.shape && isClosedPolygonShape(item.shape) && (item.showAngleMeasures || item.showAngleMarks) && <g className="shape-angle-overlay">{measurePolygonAngles(item.controlPoints ?? defaultShapeControlPoints(item.shape)).map((angle) => <g key={angle.index}>{item.showAngleMarks && (Math.abs(angle.degrees - 90) <= 4 ? <path className="right-angle-marker" d={angle.rightAnglePath} /> : <><path className="angle-arc-marker" d={angle.arcPath} />{angle.equalCount > 1 && <path className="angle-arc-marker" d={angle.equalArcPath} />}</>)}{item.showAngleMeasures && <text className="angle-degree-label" x={angle.labelX} y={angle.labelY}>{Math.round(angle.degrees)}°</text>}</g>)}</g>}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && item.type === "shape" && item.shape && isClosedPolygonShape(item.shape) && (item.showSideMeasures || item.showAreaMeasures) && (() => { const page = canvasRef.current?.getBoundingClientRect(); const aspect = page && item.width && item.height ? (item.width / item.height) * (page.width / page.height) : (item.width ?? 1) / (item.height ?? 1); const measure = measurePolygonGeometry(item.controlPoints ?? defaultShapeControlPoints(item.shape), aspect); return measure ? <g className="polygon-dimension-overlay">{item.showSideMeasures && measure.sides.map((side) => <text key={`side-${side.index}`} className="polygon-side-label" x={side.labelX} y={side.labelY}>{(item.measurementScale ? formatPolygonMeasure(side.length * item.measurementScale) + " " + item.measurementUnit : side.length.toFixed(1) + " u")}</text>)}{item.showAreaMeasures && <><text className="polygon-area-label" x={measure.areaLabelX} y={measure.areaLabelY}>{item.measurementScale ? `A ${formatPolygonMeasure(measure.area * item.measurementScale * item.measurementScale)} ${item.measurementUnit}²` : `A ${measure.area.toFixed(1)} u²`}</text><text className="polygon-area-label" x={measure.areaLabelX} y={measure.areaLabelY + 8}>{item.measurementScale ? `P ${formatPolygonMeasure(measure.perimeter * item.measurementScale)} ${item.measurementUnit}` : `P ${measure.perimeter.toFixed(1)} u`}</text></>}</g> : null; })()}</svg>}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && item.type === "shape" ? <span className="pdf-shape-rotate-handle" onPointerDown={(event) => startPdfShapeRotation(event, item)} onPointerMove={movePdfShapeRotation} onPointerUp={finishPdfShapeRotation} onPointerCancel={finishPdfShapeRotation} aria-label="Rotate shape"><Icon name="rotate-ccw" size={13} /></span> : null}{(selectedAnnotationIds.length ? selectedAnnotationIds.includes(item.id) : selectedAnnotation === item.id) && item.type !== "text" ? <span className="pdf-object-resize" onPointerDown={(event) => startObjectResize(event, item)} /> : null}</button>)}
            {selectedPdfAnnotation && (selectedAnnotationIds.length > 0 || selectedAnnotation) && <div className="pdf-object-context-toolbar" role="toolbar" aria-label="Selected item actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              <span>{selectedAnnotationIds.length > 1 ? `${selectedAnnotationIds.length} items selected` : selectedPdfAnnotation.type === "text" ? "Selected text" : selectedPdfAnnotation.type === "image" ? "Selected image" : "Selected shape"}</span>
              <button type="button" onClick={() => { if (!multiSelectMode) setSelectedAnnotationIds((ids) => ids.length ? ids : selectedAnnotation ? [selectedAnnotation] : []); setMultiSelectMode((value) => !value); }} aria-pressed={multiSelectMode}><Icon name="cursor" size={14} /><span>{multiSelectMode ? "Exit multi-select" : "Multi-select"}</span></button>
              {selectedAnnotationIds.length === 1 && selectedPdfAnnotation.type === "text" && <button type="button" onClick={editSelectedPdfAnnotation}><Icon name="type" size={14} /><span>Edit</span></button>}
              <button type="button" onClick={duplicateSelectedPdfAnnotation}><Icon name="plus" size={14} /><span>Duplicate</span></button>
              <button type="button" className="danger" onClick={deleteSelectedPdfAnnotation}><Icon name="trash" size={14} /><span>Delete</span></button>
              <button type="button" onClick={() => { setSelectedAnnotation(null); setSelectedAnnotationIds([]); }} aria-label="Close item tools"><Icon name="x" size={14} /></button>
            </div>}
            </div><canvas ref={inkCanvasRef} className={inkTool === "off" ? "pdf-ink-layer" : "pdf-ink-layer enabled"} onPointerDown={startInk} onPointerMove={moveInk} onPointerUp={finishInk} onPointerCancel={finishInk} aria-label="Handwriting and highlighting layer" /></div> : <PdfPagePreview key={renderedPage} pdf={pdf} pageNumber={renderedPage} zoom={zoom} />; })}</div> : <div className="pdf-placeholder">Book pages will appear here after import.</div>}</div>
        <div className="pdf-page-navigator" dir="ltr" aria-label="PDF page navigation">
          <button type="button" onClick={() => navigateToPdfPage(pageNumber - 1)} disabled={!pdf || pageNumber <= 1} aria-label="Previous page"><Icon name="arrow-up" size={16} /></button>
          <span><strong>{pageNumber}</strong><i />{pageCount}</span>
          <button type="button" onClick={() => navigateToPdfPage(pageNumber + 1)} disabled={!pdf || pageNumber >= pageCount} aria-label="Next page"><Icon name="chevron-down" size={16} /></button>
        </div>
        {status && <p className="pdf-status">{status}</p>}
      </section>
          {activeDocument && <WritingSwipeMenu title={activeDocument.name} />}
</main>
  );
}
