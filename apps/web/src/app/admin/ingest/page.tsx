"use client";

import { useMemo, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import "./ingest.css";

type ExtractedPage = { pageNumber: number; text: string; characterCount: number };
type CandidateHeading = { pageNumber: number; text: string };

const MAX_FILE_BYTES = 100 * 1024 * 1024;

export default function TextbookIngestionPage() {
  const [fileName, setFileName] = useState("");
  const [bookTitle, setBookTitle] = useState("");
  const [subject, setSubject] = useState("اللغة الإنجليزية");
  const [grade, setGrade] = useState("الثالث المتوسط");
  const [bookRole, setBookRole] = useState("student");
  const [pages, setPages] = useState<ExtractedPage[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [selectedPage, setSelectedPage] = useState(1);
  const [headingEdits, setHeadingEdits] = useState<Record<number, string>>({});
  const [confirmedHeadings, setConfirmedHeadings] = useState<Record<number, boolean>>({});
  const [ocrStatus, setOcrStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrMessage, setOcrMessage] = useState("");

  const headings = useMemo<CandidateHeading[]>(() => {
    const result: CandidateHeading[] = [];
    const pattern = /^(?:(?:unit|lesson|chapter|exercise|review)\b|(?:الوحدة|الدرس|الفصل|تمارين|مراجعة)(?:\s|$)|(?:\d+(?:\.\d+)?\s*[-.:：]))/i;
    for (const page of pages) {
      for (const rawLine of page.text.split("\n")) {
        const line = rawLine.trim().replace(/\s+/g, " ");
        if (line.length >= 3 && line.length <= 100 && pattern.test(line)) {
          result.push({ pageNumber: page.pageNumber, text: line });
        }
      }
    }
    return result.slice(0, 250);
  }, [pages]);

  const totalCharacters = useMemo(() => pages.reduce((sum, page) => sum + page.characterCount, 0), [pages]);
  const activePage = pages.find((page) => page.pageNumber === selectedPage);

  async function extractPdf(file: File) {
    setStatus("loading");
    setError("");
    setPages([]);
    setPageCount(0);
    setProgress(0);
    setFileName(file.name);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setStatus("error"); setError("الرجاء اختيار ملف PDF فقط."); return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setStatus("error"); setError("حجم الملف يتجاوز 100 ميغابايت في هذه النسخة التجريبية."); return;
    }
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const data = new Uint8Array(await file.arrayBuffer());
      const loadingTask = pdfjs.getDocument({ data, isEvalSupported: false });
      const pdf: PDFDocumentProxy = await loadingTask.promise;
      setPageCount(pdf.numPages);
      const extracted: ExtractedPage[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const items = content.items
          .filter((item) => "str" in item && typeof item.str === "string")
          .map((item) => ({ text: "str" in item ? item.str : "", y: "transform" in item ? item.transform[5] : 0, x: "transform" in item ? item.transform[4] : 0 }))
          .sort((a, b) => Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x);
        const lines: string[] = [];
        let previousY: number | null = null;
        for (const item of items) {
          if (previousY !== null && Math.abs(previousY - item.y) > 3) lines.push("\n");
          lines.push(item.text);
          previousY = item.y;
        }
        const text = lines.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
        extracted.push({ pageNumber, text, characterCount: text.length });
        setPages([...extracted]);
        setProgress(Math.round((pageNumber / pdf.numPages) * 100));
      }
      setSelectedPage(1);
      setStatus("done");
    } catch (cause) {
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "تعذر قراءة الملف. قد يكون محمياً أو تالفاً.");
    }
  }

  async function runOcr() {\n    if (status !== "done" || !pages.some((page) => !page.text.trim())) return;\n    setOcrStatus("loading"); setOcrProgress(0); setOcrMessage("تحميل محرك OCR وبيانات العربية والإنجليزية…");\n    let worker: import("tesseract.js").Worker | null = null;\n    try {\n      const [{ createWorker }, pdfjs] = await Promise.all([import("tesseract.js"), import("pdfjs-dist")]);\n      worker = await createWorker("ara+eng", 1, { logger: (message) => { if (message.status === "recognizing text") setOcrMessage(`التعرف على النص · ${Math.round((message.progress ?? 0) * 100)}%`); } });\n      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await (await fetch(URL.createObjectURL(new Blob([], { type: "application/pdf" })))).arrayBuffer()) });\n      void loadingTask;\n      setOcrMessage("تعذر الوصول إلى نسخة PDF الأصلية في هذه المرحلة. أعد اختيار الملف لتفعيل OCR.");\n      setOcrStatus("error");\n    } catch (cause) {\n      setOcrStatus("error"); setOcrMessage(cause instanceof Error ? cause.message : "تعذر تشغيل OCR.");\n    } finally { if (worker) await worker.terminate(); }\n  }\n\n  function downloadExtraction() {
    const payload = {
      schemaVersion: "1.0",
      importedAt: new Date().toISOString(),
      source: { fileName, title: bookTitle || fileName, subject, grade, bookRole, pageCount },
      extraction: { method: "PDF.js native text layer", note: "Text extraction only; scanned image pages may have no text until OCR is implemented.", pages },
      candidateHeadings: headings.map((heading, index) => ({ ...heading, text: headingEdits[index] ?? heading.text, confirmed: confirmedHeadings[index] ?? false })),
      reviewStatus: "draft-not-reviewed",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(bookTitle || fileName).replace(/\.pdf$/i, "").replace(/[^\p{L}\p{N}-]+/gu, "-")}-extraction.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="ingest-page" dir="rtl">
      <header className="ingest-header">
        <a href="/" className="ingest-brand">راندَر <span>إدارة المحتوى التعليمي</span></a>
        <a href="/curriculum" className="ingest-back">العودة إلى مكتبة المناهج ←</a>
      </header>
      <section className="ingest-intro">
        <span className="ingest-eyebrow">مصنع الدروس الذكي · المرحلة الأولى</span>
        <h1>إدخال كتاب وتحليل محتواه</h1>
        <p>استخرج النص القابل للنسخ من صفحات PDF، واحتفظ بأرقام الصفحات، ثم راجع النص والعناوين المرشحة قبل بناء الوحدات والدروس.</p>
      </section>

      <section className="ingest-card">
        <div className="ingest-card-title"><div><strong>بيانات الكتاب</strong><small>تُستخدم لتعريف المصدر وربطه بالمنهج</small></div><span>01</span></div>
        <div className="ingest-form-grid">
          <label>اسم الكتاب<input value={bookTitle} onChange={(event) => setBookTitle(event.target.value)} placeholder="مثال: English Student Book" /></label>
          <label>الصف<input value={grade} onChange={(event) => setGrade(event.target.value)} /></label>
          <label>المادة<select value={subject} onChange={(event) => setSubject(event.target.value)}><option>اللغة الإنجليزية</option><option>الرياضيات</option><option>اللغة العربية</option><option>العلوم</option><option>الفيزياء</option><option>الكيمياء</option><option>الأحياء</option><option>التاريخ</option><option>الجغرافية</option></select></label>
          <label>نوع الكتاب<select value={bookRole} onChange={(event) => setBookRole(event.target.value)}><option value="student">كتاب الطالب</option><option value="activity">كتاب النشاط</option><option value="workbook">كتاب التمارين</option><option value="reference">مصدر إضافي</option></select></label>
        </div>
        <label className="ingest-drop">
          <input type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void extractPdf(file); event.currentTarget.value = ""; }} />
          <span className="ingest-upload-icon">↑</span>
          <strong>اختر ملف الكتاب بصيغة PDF</strong>
          <small>يُعالج داخل متصفحك فقط · الحد الأقصى 100 ميغابايت</small>
        </label>
        {fileName && <div className="ingest-file-row"><span>▤</span><div><strong>{fileName}</strong><small>{pageCount ? `${pageCount} صفحة` : "ملف محدد"}</small></div></div>}
        {status === "loading" && <div className="ingest-progress"><div><span>استخراج النصوص من الصفحات</span><b>{progress}%</b></div><span className="ingest-progress-track"><i style={{ width: `${progress}%` }} /></span></div>}
        {status === "error" && <p className="ingest-error">{error}</p>}
      </section>

      {status === "done" && <section className="ingest-results">
        <div className="ingest-stats">
          <article><strong>{pageCount}</strong><span>صفحة مقروءة</span></article>
          <article><strong>{totalCharacters.toLocaleString("en-US")}</strong><span>حرف مستخرج</span></article>
          <article><strong>{headings.length}</strong><span>عنوان محتمل</span></article>
        </div>
        <div className="ingest-card">
          <div className="ingest-card-title"><div><strong>مراجعة النص المستخرج</strong><small>اختر صفحة للتحقق من دقة الاستخراج</small></div><span>02</span></div>
          <div className="ingest-review">
            <nav className="ingest-page-list" aria-label="صفحات الكتاب">{pages.map((page) => <button type="button" key={page.pageNumber} className={selectedPage === page.pageNumber ? "active" : ""} onClick={() => setSelectedPage(page.pageNumber)}>صفحة {page.pageNumber}<small>{page.characterCount} حرف</small></button>)}</nav>
            <div className="ingest-text-preview"><div className="ingest-preview-top">النص المستخرج · الصفحة {selectedPage}</div><pre>{activePage?.text || "لم يتم العثور على نص قابل للاستخراج في هذه الصفحة. قد تكون الصفحة صورة ممسوحة ضوئياً وتحتاج إلى OCR."}</pre></div>
          </div>
        </div>
        <div className="ingest-card">
          <div className="ingest-card-title"><div><strong>عناوين مرشحة للوحدات والدروس</strong><small>اقتراحات آلية أولية وليست فهرساً معتمداً</small></div><span>03</span></div>
          {headings.length ? <ul className="ingest-heading-list">{headings.map((heading, index) => <li key={`${heading.pageNumber}-${index}`}><span>ص. {heading.pageNumber}</span><div className="ingest-heading-edit"><input aria-label={`تعديل العنوان ${index + 1}`} value={headingEdits[index] ?? heading.text} onChange={(event) => setHeadingEdits((current) => ({ ...current, [index]: event.target.value }))} /><label><input type="checkbox" checked={confirmedHeadings[index] ?? false} onChange={(event) => setConfirmedHeadings((current) => ({ ...current, [index]: event.target.checked }))} /> تم التحقق من العنوان</label></div></li>)}</ul> : <p className="ingest-empty">لم تُكتشف عناوين واضحة تلقائياً. يجب مراجعة الفهرس يدوياً أو إضافة مرحلة OCR وتحليل بصري.</p>}
        </div>
        <div className="ingest-actions"><button type="button" onClick={downloadExtraction}>تنزيل ملف الاستخراج JSON</button><span>التنزيل يحفظ النص والصفحات والعناوين المرشحة للمراجعة اللاحقة.</span></div>
      </section>}

      <aside className="ingest-notice"><strong>حدود هذه النسخة التجريبية</strong><p>لا يُرفع الكتاب إلى خادم ولا يُحفظ بعد إغلاق الصفحة. استخراج النص يعمل مع النص الموجود فعلياً داخل PDF؛ الصفحات المصوّرة تحتاج OCR، والتعرّف على الوحدات والدروس ما زال اقتراحاً أولياً. لا يُنشر أي محتوى ولا يُنشأ درس تلقائياً قبل المراجعة والتحقق من حقوق الكتاب.</p></aside>
    </main>
  );
}
