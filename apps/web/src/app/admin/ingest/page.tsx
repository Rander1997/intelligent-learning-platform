"use client";

import Link from "next/link";
import { Icon } from "../../../components/icon";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { normalizeOcrConfidence } from "../../../lib/ocr-confidence";
import { preferRecognizedText, shouldAttemptOcr } from "../../../lib/pdf-ocr-quality";
import { proposeCurriculumStructure } from "../../../lib/curriculum-structure-proposal";
import "./ingest.css";

type ExtractedPage = { pageNumber: number; text: string; characterCount: number; extractionMethod: "native" | "ocr" | "manual" | "empty"; ocrConfidence?: number; needsOcr?: boolean; ocrAttempted?: boolean; headingHints?: Array<{ lineNumber: number; kind: "lesson"; title: string; confidence: number }> };
type CandidateHeading = { pageNumber: number; text: string };

const MAX_FILE_BYTES = 100 * 1024 * 1024;

export default function TextbookIngestionPage() {
  const [fileName, setFileName] = useState("");
  const [bookTitle, setBookTitle] = useState("");
  const [subject, setSubject] = useState("اللغة الإنجليزية");
  const [grade, setGrade] = useState("الثالث المتوسط");
  const [country, setCountry] = useState("العراق");
  const [curriculum, setCurriculum] = useState("المنهج العراقي");
  const [edition, setEdition] = useState("");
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
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewStatus, setPreviewStatus] = useState("جارٍ تجهيز معاينة الصفحة…");

  const structureProposal = useMemo(() => proposeCurriculumStructure(pages.map((page) => ({
    pageNumber: page.pageNumber, text: page.text, extractionMethod: page.extractionMethod,
    ...(typeof page.ocrConfidence === "number" ? { ocrConfidence: page.ocrConfidence } : {}),
    ...(page.headingHints?.length ? { headingHints: page.headingHints } : {}), reviewed: false,
  })), { maximumCandidates: 500 }), [pages]);

  const headings = useMemo<CandidateHeading[]>(() => structureProposal.candidates
    .map((candidate) => ({ pageNumber: candidate.startPage, text: candidate.title }))
    .slice(0, 250), [structureProposal]);

  const totalCharacters = useMemo(() => pages.reduce((sum, page) => sum + page.characterCount, 0), [pages]);
  const activePage = pages.find((page) => page.pageNumber === selectedPage);

  function updateActivePageText(value: string) {
    setPages((current) => current.map((page) => page.pageNumber === selectedPage
      ? { ...page, text: value, characterCount: value.length, extractionMethod: "manual", needsOcr: false, ocrAttempted: true }
      : page));
  }

  useEffect(() => {
    let cancelled = false;
    async function renderPreview() {
      if (!pdfData || !previewCanvasRef.current || !pageCount || status !== "done") return;
      setPreviewStatus("جارٍ تجهيز معاينة الصفحة…");
      try {
        const pdfjs = await import("pdfjs-dist");
        const pdf = await pdfjs.getDocument({ data: pdfData.slice() }).promise;
        const page = await pdf.getPage(selectedPage);
        const viewport = page.getViewport({ scale: 1.15 });
        const canvas = previewCanvasRef.current;
        if (!canvas || cancelled) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("تعذر عرض صورة الصفحة.");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: context, viewport }).promise;
        if (!cancelled) setPreviewStatus("");
      } catch {
        if (!cancelled) setPreviewStatus("تعذر عرض صورة هذه الصفحة.");
      }
    }
    void renderPreview();
    return () => { cancelled = true; };
  }, [pdfData, selectedPage, pageCount, status]);

  async function extractPdf(file: File) {
    setStatus("loading");
    setError("");
    setPages([]);
    setPdfData(null);
    setOcrStatus("idle");
    setOcrProgress(0);
    setOcrMessage("");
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
      setPdfData(data.slice());
      const loadingTask = pdfjs.getDocument({ data, isEvalSupported: false });
      const pdf: PDFDocumentProxy = await loadingTask.promise;
      setPageCount(pdf.numPages);
      const extracted: ExtractedPage[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const items = content.items
          .filter((item) => "str" in item && typeof item.str === "string")
          .map((item) => ({ text: "str" in item ? item.str : "", y: "transform" in item ? item.transform[5] : 0, x: "transform" in item ? item.transform[4] : 0, fontSize: "transform" in item ? Math.max(5, Math.hypot(item.transform[2], item.transform[3]) || 10) : 10 }))
          .sort((a, b) => Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x);
        const rows: Array<{ y: number; parts: string[]; sizes: number[] }> = [];
        for (const item of items) {
          let row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= 3);
          if (!row) { row = { y: item.y, parts: [], sizes: [] }; rows.push(row); }
          row.parts.push(item.text.trim());
          row.sizes.push(item.fontSize);
        }
        const lineRecords = rows.map((row) => ({
          text: row.parts.filter(Boolean).join(" ").replace(/\s+([،؛:.!?؟])/g, "$1").replace(/\s+/g, " ").trim(),
          y: row.y,
          fontSize: row.sizes.reduce((sum, value) => sum + value, 0) / Math.max(1, row.sizes.length),
        })).filter((row) => row.text);
        const text = lineRecords.map((row) => row.text).join("\n").replace(/\n{3,}/g, "\n\n").trim();
        const orderedSizes = lineRecords.map((row) => row.fontSize).sort((a, b) => a - b);
        const medianFont = orderedSizes.length ? orderedSizes[Math.floor(orderedSizes.length / 2)] : 10;
        const pageHeight = Math.max(1, page.view[3] - page.view[1]);
        const headingHints = lineRecords.flatMap((row, index) => {
          const line = row.text;
          const topRatio = Math.max(0, Math.min(1, (page.view[3] - row.y) / pageHeight));
          const words = line.match(/\S+/g) ?? [];
          const explicit = /^(?:unit|lesson|chapter|part|topic|section)\b|^(?:الوحدة|الدرس|الفصل|الجزء|الموضوع|القسم)(?:\s|$)/i.test(line);
          const shortTitle = line.length >= 3 && line.length <= 100 && words.length <= 14 && !/[.!?؟؛。]$/.test(line);
          return !explicit && shortTitle && topRatio <= 0.4 && row.fontSize >= medianFont * 1.12
            ? [{ lineNumber: index + 1, kind: "lesson" as const, title: line, confidence: 0.68 }]
            : [];
        }).slice(0, 2);
        extracted.push({ pageNumber, text, characterCount: text.length, extractionMethod: text ? "native" : "empty",
          needsOcr: shouldAttemptOcr(text), ocrAttempted: false, ...(headingHints.length ? { headingHints } : {}) });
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

  async function runOcr() {
    if (!pdfData || status !== "done") return;
    const pagesNeedingOcr = pages.filter((page) => page.needsOcr && !page.ocrAttempted);
    if (!pagesNeedingOcr.length) {
      setOcrStatus("done");
      setOcrMessage("لا توجد صفحات منخفضة التغطية تحتاج إلى محاولة OCR جديدة. راجع صور الصفحات عند الشك.");
      return;
    }
    setOcrStatus("loading");
    setOcrProgress(0);
    setOcrMessage("تحميل محرك OCR وبيانات العربية والإنجليزية…");
    let worker: import("tesseract.js").Worker | null = null;
    try {
      const [{ createWorker }, pdfjs] = await Promise.all([
        import("tesseract.js"),
        import("pdfjs-dist"),
      ]);
      worker = await createWorker("ara+eng", 1, {
        logger: (message) => {
          if (message.status === "recognizing text") {
            setOcrMessage(`التعرف على النص · ${Math.round((message.progress ?? 0) * 100)}%`);
          }
        },
      });
      const pdf = await pdfjs.getDocument({ data: pdfData.slice() }).promise;
      let completed = 0;
      for (const target of pagesNeedingOcr) {
        const page = await pdf.getPage(target.pageNumber);
        const viewport = page.getViewport({ scale: 1.6 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("تعذر إنشاء مساحة معالجة الصفحة.");
        await page.render({ canvasContext: context, viewport }).promise;
        const result = await worker.recognize(canvas);
        const recognized = result.data.text.trim();
        setPages((current) => current.map((item) => {
          if (item.pageNumber !== target.pageNumber) return item;
          const improved = preferRecognizedText(item.text, recognized);
          return improved
            ? { ...item, text: recognized, characterCount: recognized.length, extractionMethod: "ocr",
                ocrConfidence: normalizeOcrConfidence(result.data.confidence), needsOcr: false, ocrAttempted: true }
            : { ...item, needsOcr: false, ocrAttempted: true };
        }));
        canvas.width = 0;
        canvas.height = 0;
        completed += 1;
        setOcrProgress(Math.round((completed / emptyPages.length) * 100));
      }
      setOcrStatus("done");
      setOcrMessage(`اكتملت محاولة OCR لـ ${completed} صفحة منخفضة التغطية. استُخدم النص الضوئي حيث تحسنت القراءة فقط، واحتُفظ بالنص الأصلي في غير ذلك. راجع صور الصفحات قبل الاعتماد.`);
    } catch (cause) {
      setOcrStatus("error");
      setOcrMessage(cause instanceof Error ? cause.message : "تعذر تشغيل OCR.");
    } finally {
      if (worker) await worker.terminate();
    }
  }

  function downloadExtraction() {
    const payload = {
      schemaVersion: "1.0",
      importedAt: new Date().toISOString(),
      source: { fileName, title: bookTitle || fileName, subject, grade, country, curriculum, ...(edition.trim() ? { edition: edition.trim() } : {}), bookRole, pageCount },
      extraction: { method: "PDF.js native text layer with optional Tesseract.js OCR", note: "OCR results are machine-generated and require human review; OCR language data is downloaded by the browser when first used.", pages },
      candidateHeadings: headings.map((heading, index) => ({ ...heading, text: headingEdits[index] ?? heading.text, confirmed: confirmedHeadings[index] ?? false })),
      proposedCurriculumStructure: structureProposal,
      reviewStatus: "draft-not-reviewed",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(bookTitle || fileName).replace(/\.pdf$/i, "").replace(/[^\p{L}\p{N}-]+/gu, "-")}-extraction.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="ingest-page" dir="rtl">
      <header className="ingest-header">
        <Link href="/" className="ingest-brand">راندَر <span>إدارة المحتوى التعليمي</span></Link>
        <div className="ingest-header-links"><Link href="/admin/curriculum-library" className="ingest-back"><Icon name="library" size={14} /> مدير مكتبة المناهج</Link><Link href="/curriculum" className="ingest-back"><Icon name="arrow-left" size={14} /> العودة إلى مكتبة المناهج</Link></div>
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
          <label>الدولة<input value={country} onChange={(event) => setCountry(event.target.value)} placeholder="مثال: العراق" /></label>
          <label>المنهج الدراسي<input value={curriculum} onChange={(event) => setCurriculum(event.target.value)} placeholder="اسم المنهج أو النظام التعليمي" /></label>
          <label>الطبعة / سنة الإصدار<input value={edition} onChange={(event) => setEdition(event.target.value)} placeholder="اختياري — مثال: 2026" /></label>
          <label>المادة الدراسية<input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="اكتب اسم أي مادة دراسية" list="curriculum-subject-suggestions" /><datalist id="curriculum-subject-suggestions"><option value="اللغة الإنجليزية" /><option value="الرياضيات" /><option value="اللغة العربية" /><option value="الفيزياء" /><option value="الكيمياء" /><option value="الأحياء" /><option value="التاريخ" /><option value="الجغرافيا" /><option value="الحاسوب" /><option value="التربية الإسلامية" /><option value="الاقتصاد" /></datalist></label>
          <label>نوع الكتاب<select value={bookRole} onChange={(event) => setBookRole(event.target.value)}><option value="student">كتاب الطالب</option><option value="activity">كتاب النشاط</option><option value="workbook">كتاب التمارين</option><option value="reference">مصدر إضافي</option></select></label>
        </div>
        <label className="ingest-drop">
          <input type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void extractPdf(file); event.currentTarget.value = ""; }} />
          <span className="ingest-upload-icon"><Icon name="upload" size={23} /></span>
          <strong>اختر ملف الكتاب بصيغة PDF</strong>
          <small>يُعالج داخل متصفحك فقط · الحد الأقصى 100 ميغابايت</small>
        </label>
        {fileName && <div className="ingest-file-row"><span><Icon name="file" size={20} /></span><div><strong>{fileName}</strong><small>{pageCount ? `${pageCount} صفحة` : "ملف محدد"}</small></div></div>}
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
            <nav className="ingest-page-list" aria-label="صفحات الكتاب">{pages.map((page) => <button type="button" key={page.pageNumber} className={selectedPage === page.pageNumber ? "active" : ""} onClick={() => setSelectedPage(page.pageNumber)}>صفحة {page.pageNumber}<small>{page.characterCount} حرف{page.needsOcr ? " · تغطية منخفضة — تحتاج OCR/فحصاً بصرياً" : page.ocrAttempted ? " · تمت محاولة OCR" : ""}</small></button>)}</nav>
            <div className="ingest-review-workspace"><section className="ingest-page-image"><div className="ingest-preview-top">صورة الصفحة الأصلية · {selectedPage}</div><div className="ingest-page-image-inner"><canvas ref={previewCanvasRef} />{previewStatus && <small>{previewStatus}</small>}</div></section><section className="ingest-text-preview"><div className="ingest-preview-top">النص المستخرج والقابل للتصحيح · الصفحة {selectedPage}</div><div className="ingest-review-meta"><span>طريقة الاستخراج: {activePage?.extractionMethod === "native" ? "نص PDF" : activePage?.extractionMethod === "ocr" ? "OCR" : activePage?.extractionMethod === "manual" ? "مراجعة يدوية" : "لا يوجد نص قابل للتحديد"}</span>{activePage?.needsOcr && <span>هذه الصفحة ليست بالضرورة فارغة؛ التقط محرك PDF نصاً قليلاً فقط. افحص الصورة الأصلية وشغّل OCR.</span>}{activePage?.ocrAttempted && activePage?.extractionMethod !== "ocr" && <span>حاول OCR ولم يقدم نصاً أفضل؛ احتُفظ بالنص الأصلي وتبقى مراجعة الصورة مهمة.</span>}{typeof activePage?.ocrConfidence === "number" && <span>ثقة OCR التقريبية: {Math.round(activePage.ocrConfidence * 100)}% · {activePage.ocrConfidence < 0.85 ? "منخفضة — يلزم تصحيح النص يدوياً" : "مؤشر آلي فقط — يلزم التحقق من الصفحة الأصلية"}</span>}{activePage?.extractionMethod === "ocr" && typeof activePage.ocrConfidence !== "number" && <span>درجة الثقة غير متاحة — لا تعتمد النص قبل مراجعته يدوياً.</span>}</div><textarea aria-label="مراجعة النص المستخرج" value={activePage?.text ?? ""} onChange={(event) => updateActivePageText(event.target.value)} placeholder="لا يوجد نص بعد. شغّل OCR للصفحات المصوّرة أو أدخل النص يدوياً." /></section></div>
          </div>
        </div>
        <div className="ingest-card">
          <div className="ingest-card-title"><div><strong>المخطط البنيوي المقترح</strong><small>تحليل هرمي تجريبي مع دليل الصفحة والسطر · غير معتمد</small></div><span>03</span></div>
          <div className="ingest-stats">
            <article><strong>{structureProposal.summary.parts}</strong><span>جزء</span></article>
            <article><strong>{structureProposal.summary.units}</strong><span>وحدة</span></article>
            <article><strong>{structureProposal.summary.chapters}</strong><span>فصل</span></article>
            <article><strong>{structureProposal.summary.topics}</strong><span>موضوع</span></article>
            <article><strong>{structureProposal.summary.lessons}</strong><span>درس مرشح</span></article>
            <article><strong>{structureProposal.summary.requiringReview}</strong><span>عنصر يحتاج مراجعة</span></article>
          </div>
          {structureProposal.candidates.length ? <ul className="ingest-heading-list">{structureProposal.candidates.map((candidate) => <li key={candidate.id}>
            <span>ص. {candidate.startPage}–{candidate.endPage}</span>
            <div className="ingest-heading-edit"><strong>{candidate.kind === "part" ? "جزء" : candidate.kind === "unit" ? "وحدة" : candidate.kind === "chapter" ? "فصل" : candidate.kind === "topic" ? "موضوع" : candidate.kind === "lesson" ? "درس" : candidate.kind === "section" ? "قسم" : candidate.kind === "exercise" ? "تمرين" : "مراجعة"} · {candidate.title}</strong>
              <small>السطر {candidate.evidence.lineNumber} · ثقة {Math.round(candidate.confidence * 100)}% · {candidate.confidenceBand === "high" ? "مرتفعة نسبياً" : candidate.confidenceBand === "medium" ? "متوسطة" : "منخفضة"} · {candidate.evidence.extractionMethod === "ocr" ? "OCR" : candidate.evidence.extractionMethod === "native" ? "نص PDF" : candidate.evidence.extractionMethod === "manual" ? "نص مصحح" : "مصدر غير محدد"}</small>
              <small>الدليل الأصلي: {candidate.evidence.exactText}</small>
              {candidate.reviewReasons.length > 0 && <small>تنبيهات: {candidate.reviewReasons.join("، ")}</small>}
            </div>
          </li>)}</ul> : <p className="ingest-empty">لم يتم العثور على عناوين بنيوية واضحة. لا تُستنتج بنية الكتاب من النص العادي وحده.</p>}
          {structureProposal.issues.length > 0 && <p className="ingest-ocr-status">تنبيهات البنية: {structureProposal.issues.length} · {structureProposal.issues.slice(0, 4).map((issue) => issue.detail).join(" · ")}</p>}
          <p className="ingest-empty">جميع الحدود مؤقتة وغير مؤكدة. لا يمكن اعتماد اقتراحات الصفحة الواحدة عندما توجد عناوين متعددة فيها؛ يجب مراجعة صورة الصفحة الأصلية قبل إنشاء الدروس.</p>
        </div>
        <div className="ingest-card">
          <div className="ingest-card-title"><div><strong>عناوين مرشحة للوحدات والدروس</strong><small>اقتراحات آلية أولية وليست فهرساً معتمداً</small></div><span>03</span></div>
          {headings.length ? <ul className="ingest-heading-list">{headings.map((heading, index) => <li key={`${heading.pageNumber}-${index}`}><span>ص. {heading.pageNumber}</span><div className="ingest-heading-edit"><input aria-label={`تعديل العنوان ${index + 1}`} value={headingEdits[index] ?? heading.text} onChange={(event) => setHeadingEdits((current) => ({ ...current, [index]: event.target.value }))} /><label><input type="checkbox" checked={confirmedHeadings[index] ?? false} onChange={(event) => setConfirmedHeadings((current) => ({ ...current, [index]: event.target.checked }))} /> تم التحقق من العنوان</label></div></li>)}</ul> : <p className="ingest-empty">لم تُكتشف عناوين واضحة تلقائياً. يجب مراجعة الفهرس يدوياً أو إضافة مرحلة OCR وتحليل بصري.</p>}
        </div>
        <div className="ingest-actions">{pages.some((page) => page.needsOcr && !page.ocrAttempted) && <button type="button" onClick={() => void runOcr()} disabled={ocrStatus === "loading"}>{ocrStatus === "loading" ? `جارٍ تشغيل OCR ${ocrProgress}%` : "تشغيل OCR للصفحات المصوّرة"}</button>}<button type="button" onClick={downloadExtraction}>تنزيل ملف الاستخراج JSON</button><span>التنزيل يحفظ النص والصفحات والعناوين المرشحة للمراجعة اللاحقة.</span></div>{ocrMessage && <p className={ocrStatus === "error" ? "ingest-error" : "ingest-ocr-status"}>{ocrMessage}</p>}
      </section>}

      <aside className="ingest-notice"><strong>حدود هذه النسخة التجريبية</strong><p>لا يُرفع الكتاب إلى خادم ولا يُحفظ بعد إغلاق الصفحة. استخراج النص يعمل مع النص الموجود فعلياً داخل PDF؛ يمكن تشغيل OCR تجريبي للصفحات المصوّرة بالعربية والإنجليزية؛ نتائجه آلية وتحتاج مراجعة بشرية. التعرّف على الوحدات والدروس ما زال اقتراحاً أولياً. لا يُنشر أي محتوى ولا يُنشأ درس تلقائياً قبل المراجعة والتحقق من حقوق الكتاب.</p></aside>
    </main>
  );
}
