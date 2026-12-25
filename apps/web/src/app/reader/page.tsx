"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { deleteLocalPdf, deletePdfInkForDocument, listLocalPdfs, readLocalPdf, readPdfPageInk, saveLocalPdf, savePdfPageInk } from "../../lib/local-pdf-store";
import type { PdfInkStroke } from "../../lib/local-pdf-store";
import type { LocalPdfDocument } from "../../lib/local-pdf-store";
import "./reader.css";

const MAX_PDF_BYTES = 100 * 1024 * 1024;

export default function PdfReaderPage() {
  const [documents, setDocuments] = useState<LocalPdfDocument[]>([]);
  const [activeId, setActiveId] = useState("");
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState("اختر كتاب PDF لبدء القراءة.");
  const [busy, setBusy] = useState(false);
  const [inkTool, setInkTool] = useState<"off" | "pen" | "highlight" | "eraser">("off");
  const [ink, setInk] = useState<PdfInkStroke[]>([]);
  const [inkLoadedKey, setInkLoadedKey] = useState("");
  const [currentInk, setCurrentInk] = useState<PdfInkStroke | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkKey = activeId ? `${activeId}:${pageNumber}` : "";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const refreshDocuments = useCallback(async () => {
    try { setDocuments(await listLocalPdfs()); }
    catch { setStatus("تعذر قراءة مكتبة PDF المحلية في هذا المتصفح."); }
  }, []);

  useEffect(() => { void refreshDocuments(); }, [refreshDocuments]);

  const openDocument = useCallback(async (id: string) => {
    setBusy(true); setStatus("جارٍ فتح الكتاب…");
    try {
      const stored = await readLocalPdf(id);
      if (!stored) throw new Error("لم يتم العثور على الملف المحفوظ.");
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loaded = await pdfjs.getDocument({ data: new Uint8Array(stored.data), isEvalSupported: false }).promise;
      setPdf(loaded); setActiveId(id); setPageCount(loaded.numPages); setPageNumber(1); setInkTool("off"); setStatus("");
    } catch (error) { setStatus(error instanceof Error ? error.message : "تعذر فتح الكتاب."); }
    finally { setBusy(false); }
  }, []);

  async function importPdf(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setStatus("اختر ملف PDF صالحاً."); return; }
    if (file.size > MAX_PDF_BYTES) { setStatus("الحد الأقصى لحجم الملف 100 ميغابايت."); return; }
    setBusy(true); setStatus("جارٍ فحص ملف PDF وحفظه محلياً…");
    try {
      const bytes = await file.arrayBuffer();
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const loaded = await pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const item: LocalPdfDocument = { id: crypto.randomUUID(), name: file.name, size: file.size, pageCount: loaded.numPages, updatedAt: new Date().toISOString() };
      await saveLocalPdf({ ...item, data: bytes });
      await loaded.destroy();
      await refreshDocuments();
      await openDocument(item.id);
    } catch (error) { setStatus(error instanceof Error ? error.message : "تعذر استيراد الكتاب. تحقق من مساحة التخزين."); }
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
        if (!context) throw new Error("تعذر تجهيز مساحة عرض الصفحة.");
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const task = page.render({ canvasContext: context, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) setStatus("");
      } catch (error) {
        if (error instanceof Error && error.name !== "RenderingCancelledException" && !cancelled) setStatus("تعذر عرض هذه الصفحة.");
      }
    }
    void renderPage();
    return () => { cancelled = true; renderTaskRef.current?.cancel(); };
  }, [pdf, pageNumber, zoom]);

  async function removeDocument(id: string) {
    if (!window.confirm("حذف نسخة PDF المحفوظة من هذا الجهاز؟")) return;
    await deleteLocalPdf(id);
    if (activeId === id) { setPdf(null); setActiveId(""); setPageCount(0); }
    await refreshDocuments();
  }

  useEffect(() => {
    let cancelled = false;
    if (!inkKey) { setInk([]); setInkLoadedKey(""); return; }
    setInkLoadedKey("");
    void readPdfPageInk(inkKey).then((saved) => { if (!cancelled) { setInk(saved); setInkLoadedKey(inkKey); } }).catch(() => { if (!cancelled) setStatus("تعذر تحميل ملاحظات الصفحة."); });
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
        context.beginPath();
        context.moveTo(stroke.points[0].x * rect.width, stroke.points[0].y * rect.height);
        stroke.points.slice(1).forEach((point) => context.lineTo(point.x * rect.width, point.y * rect.height));
        if (stroke.points.length === 1) context.lineTo(stroke.points[0].x * rect.width + .1, stroke.points[0].y * rect.height + .1);
        context.stroke(); context.restore();
      });
    };
    draw();
    const observer = new ResizeObserver(draw); observer.observe(canvas);
    return () => observer.disconnect();
  }, [ink, currentInk, pdf, pageNumber, zoom]);

  useEffect(() => {
    if (!inkKey || currentInk || inkLoadedKey !== inkKey) return;
    const timeout = window.setTimeout(() => { void savePdfPageInk(inkKey, ink).catch(() => setStatus("تعذر حفظ حبر الصفحة محلياً.")); }, 300);
    return () => window.clearTimeout(timeout);
  }, [inkKey, ink, currentInk, inkLoadedKey]);

  function startInk(event: React.PointerEvent<HTMLCanvasElement>) {
    if (inkTool === "off") return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    const erase = inkTool === "eraser";
    setCurrentInk({ points: [{ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }], color: inkTool === "highlight" ? "rgba(255, 215, 55, .38)" : "#2457d6", width: inkTool === "highlight" ? 16 : erase ? 20 : 2.5, erase });
  }
  function moveInk(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!currentInk) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
    setCurrentInk((stroke) => stroke ? { ...stroke, points: [...stroke.points, point] } : null);
  }
  function finishInk() {
    if (currentInk) setInk((existing) => [...existing, currentInk]);
    setCurrentInk(null);
  }
  function undoInk() { setInk((existing) => existing.slice(0, -1)); }

  const activeDocument = documents.find((item) => item.id === activeId);
  return (
    <main className="pdf-reader" dir="rtl">
      <header className="pdf-reader-header">
        <Link href="/" className="pdf-reader-brand">راندَر <span>مساحة التعلّم</span></Link>
        <Link href="/curriculum" className="pdf-reader-back">مكتبة المناهج</Link>
      </header>
      <section className="pdf-reader-intro">
        <span>مكتبة الكتب · قارئ PDF</span>
        <h1>اقرأ كتابك داخل مساحة الدراسة</h1>
        <p>استورد ملفات PDF واعرض صفحاتها مع التنقل والتكبير. تُحفظ الملفات في قاعدة بيانات المتصفح على هذا الجهاز فقط.</p>
      </section>
      <section className="pdf-library-panel">
        <label className="pdf-import-button">＋ استيراد كتاب PDF<input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { void importPdf(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <span className="pdf-local-note">حتى 100 ميغابايت · لا يتم رفع الملف إلى الخادم</span>
        {documents.length > 0 ? <div className="pdf-document-list">{documents.map((item) => <div className={activeId === item.id ? "pdf-document active" : "pdf-document"} key={item.id}><button onClick={() => void openDocument(item.id)} disabled={busy}><strong>{item.name}</strong><small>{item.pageCount} صفحة · {(item.size / 1024 / 1024).toFixed(1)} MB</small></button><button className="pdf-delete" onClick={() => void removeDocument(item.id)} aria-label="حذف الكتاب">×</button></div>)}</div> : <p className="pdf-empty">لم تستورد أي كتاب بعد.</p>}
      </section>
      <section className="pdf-viewer">
        <div className="pdf-viewer-toolbar">
          <strong>{activeDocument?.name ?? "معاينة الكتاب"}</strong>
          <div className="pdf-viewer-controls">
            <button onClick={() => setZoom((value) => Math.max(.6, +(value - .1).toFixed(1)))} disabled={!pdf}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((value) => Math.min(2, +(value + .1).toFixed(1)))} disabled={!pdf}>＋</button>
            <button onClick={() => setPageNumber((value) => Math.max(1, value - 1))} disabled={!pdf || pageNumber <= 1}>السابق</button>
            <span>{pdf ? `صفحة ${pageNumber} / ${pageCount}` : "—"}</span>
            <button onClick={() => setPageNumber((value) => Math.min(pageCount, value + 1))} disabled={!pdf || pageNumber >= pageCount}>التالي</button>
          </div>
        </div>
        <div className="pdf-ink-toolbar"><button className={inkTool === "off" ? "active" : ""} onClick={() => setInkTool("off")}>تصفح</button><button className={inkTool === "pen" ? "active" : ""} onClick={() => setInkTool("pen")}>قلم</button><button className={inkTool === "highlight" ? "active" : ""} onClick={() => setInkTool("highlight")}>تمييز</button><button className={inkTool === "eraser" ? "active" : ""} onClick={() => setInkTool("eraser")}>ممحاة</button><button onClick={undoInk} disabled={!ink.length}>تراجع</button></div>\n        <div className="pdf-page-stage">{pdf ? <div className="pdf-annotated-page"><canvas ref={canvasRef} aria-label={`صفحة PDF رقم ${pageNumber}`} /><canvas ref={inkCanvasRef} className={inkTool === "off" ? "pdf-ink-layer" : "pdf-ink-layer enabled"} onPointerDown={startInk} onPointerMove={moveInk} onPointerUp={finishInk} onPointerCancel={finishInk} aria-label="طبقة الكتابة والتظليل" /></div> : <div className="pdf-placeholder">ستظهر صفحات الكتاب هنا بعد الاستيراد.</div>}</div>
        {status && <p className="pdf-status">{status}</p>}
      </section>
    </main>
  );
}
