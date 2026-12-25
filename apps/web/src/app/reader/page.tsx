"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { deleteLocalPdf, listLocalPdfs, readLocalPdf, saveLocalPdf } from "../../lib/local-pdf-store";
import type { LocalPdfDocument } from "../../lib/local-pdf-store";
import "./reader.css";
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
      setPdf(loaded); setActiveId(id); setPageCount(loaded.numPages); setPageNumber(1); setStatus("");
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
        <div className="pdf-page-stage">{pdf ? <canvas ref={canvasRef} aria-label={`صفحة PDF رقم ${pageNumber}`} /> : <div className="pdf-placeholder">ستظهر صفحات الكتاب هنا بعد الاستيراد.</div>}</div>
        {status && <p className="pdf-status">{status}</p>}
      </section>
    </main>
  );
}
