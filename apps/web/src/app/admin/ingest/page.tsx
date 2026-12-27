"use client";

import Link from "next/link";
import { Icon } from "../../../components/icon";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { normalizeOcrConfidence } from "../../../lib/ocr-confidence";
import { proposeCurriculumStructure } from "../../../lib/curriculum-structure-proposal";
import "./ingest.css";

type ExtractedPage = {
  pageNumber: number; text: string; characterCount: number;
  extractionMethod: "native" | "ocr" | "manual" | "empty"; ocrConfidence?: number;
  ocrRegions?: Array<{ id: string; text: string; bbox: { x: number; y: number; width: number; height: number } | null; confidence: number | null }>;
};
type CandidateHeading = { pageNumber: number; text: string };

const MAX_FILE_BYTES = 100 * 1024 * 1024;

export default function TextbookIngestionPage() {
  const [fileName, setFileName] = useState("");
  const [sourceDocumentRef, setSourceDocumentRef] = useState("");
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

  const structureProposal = useMemo(() => proposeCurriculumStructure(pages.map((page) => ({
    pageNumber: page.pageNumber, text: page.text, extractionMethod: page.extractionMethod,
    ...(typeof page.ocrConfidence === "number" ? { ocrConfidence: page.ocrConfidence } : {}), reviewed: false,
  })), { maximumCandidates: 500 }), [pages]);

  const totalCharacters = useMemo(() => pages.reduce((sum, page) => sum + page.characterCount, 0), [pages]);
  const activePage = pages.find((page) => page.pageNumber === selectedPage);

  function updateActivePageText(value: string) {
    setPages((current) => current.map((page) => page.pageNumber === selectedPage
      ? { ...page, text: value, characterCount: value.length, extractionMethod: "manual" }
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
      setSourceDocumentRef(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `local-${Date.now()}`);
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
        extracted.push({ pageNumber, text, characterCount: text.length, extractionMethod: text ? "native" : "empty" });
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
    const emptyPages = pages.filter((page) => !page.text.trim());
    if (!emptyPages.length) {
      setOcrStatus("done");
      setOcrMessage("لا توجد صفحات فارغة تحتاج إلى OCR.");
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
      for (const target of emptyPages) {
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
        const rawLines = (result.data as unknown as { lines?: Array<{
          text?: string; confidence?: number;
          bbox?: { x0: number; y0: number; x1: number; y1: number };
        }> }).lines ?? [];
        const ocrRegions = rawLines.flatMap((line, index) => {
          const text = (line.text ?? "").trim();
          if (!text) return [];
          const rawBox = line.bbox;
          const bbox = rawBox &&
            [rawBox.x0, rawBox.y0, rawBox.x1, rawBox.y1].every(Number.isFinite) &&
            rawBox.x1 > rawBox.x0 && rawBox.y1 > rawBox.y0 &&
            rawBox.x0 >= 0 && rawBox.y0 >= 0 &&
            rawBox.x1 <= canvas.width && rawBox.y1 <= canvas.height
            ? {
                x: rawBox.x0 / canvas.width,
                y: rawBox.y0 / canvas.height,
                width: (rawBox.x1 - rawBox.x0) / canvas.width,
                height: (rawBox.y1 - rawBox.y0) / canvas.height,
              }
            : null;
          return [{
            id: `page-${target.pageNumber}-line-${index + 1}`,
            text,
            bbox,
            confidence: typeof line.confidence === "number" && Number.isFinite(line.confidence) &&
              line.confidence >= 0 && line.confidence <= 100
              ? normalizeOcrConfidence(line.confidence) : null,
          }];
        });
        setPages((current) => current.map((item) =>
          item.pageNumber === target.pageNumber && !item.text.trim()
            ? {
                ...item, text: recognized, characterCount: recognized.length,
                extractionMethod: "ocr", ocrConfidence: normalizeOcrConfidence(result.data.confidence),
                ocrRegions,
              }
            : item
        ));
        canvas.width = 0;
        canvas.height = 0;
        completed += 1;
        setOcrProgress(Math.round((completed / emptyPages.length) * 100));
      }
      setOcrStatus("done");
      setOcrMessage(`اكتمل OCR لـ ${completed} صفحة. راجع النصوص قبل اعتمادها.`);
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

  function downloadOcrReviewEvidence() {
    const page = pages.find((item) => item.pageNumber === selectedPage);
    if (!page || !sourceDocumentRef) return;
    const lines = page.ocrRegions?.length ? page.ocrRegions : page.text.split(/\\r?\\n/).map((text, index) => ({
      id: `page-${page.pageNumber}-text-${index + 1}`,
      text: text.trim(), bbox: null, confidence: null,
    })).filter((line) => line.text);
    const regions = (lines.length ? lines : [{
      id: `page-${page.pageNumber}-empty`, text: "", bbox: null, confidence: null,
    }]).map((line) => ({
      id: line.id,
      kind: "text",
      text: line.text,
      bbox: line.bbox,
      confidence: { text: line.confidence, layout: null, combined: null },
      parseStatus: page.extractionMethod === "empty" ? "unknown" : "parsed",
    }));
    const payload = {
      schemaVersion: "rander-pdf-ocr-provider-evidence/1.0",
      provider: page.extractionMethod === "ocr" ? "tesseract.js-local" : "pdfjs-native-text",
      pageNumber: page.pageNumber,
      sourcePageRef: `local-pdf:${sourceDocumentRef}:page:${page.pageNumber}`,
      pageConfidence: { text: page.ocrConfidence ?? null, layout: null, combined: null },
      status: "review-required",
      regions,
      relationships: [],
      rejectedRegionCount: 0,
      rejectedRelationshipCount: 0,
      warnings: page.ocrRegions?.some((region) => !region.bbox)
        ? ["بعض مناطق OCR لا تحتوي على حدود هندسية صالحة؛ راجع النص مقابل صورة الصفحة."]
        : ["يجب مطابقة ملف PDF الأصلي والطبعة يدويًا قبل اعتماد مناطق OCR."],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rander-ocr-page-${page.pageNumber}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="ingest-page" dir="rtl">
      <header className="ingest-header">
        <Link href="/" className="ingest-brand">راندَر <span>إدارة المحتوى التعليمي</span></Link>
        <div className="ingest-header-links"><Link href="/admin/curriculum-library" className="ingest-back"><Icon name="library" size={14} /> مدير مكتبة المناهج</Link><Link href="/admin/ocr-review" className="ingest-back"><Icon name="scan-search" size={14} /> مراجعة OCR</Link><Link href="/curriculum" className="ingest-back"><Icon name="arrow-left" size={14} /> العودة إلى مكتبة المناهج</Link></div>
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
            <nav className="ingest-page-list" aria-label="صفحات الكتاب">{pages.map((page) => <button type="button" key={page.pageNumber} className={selectedPage === page.pageNumber ? "active" : ""} onClick={() => setSelectedPage(page.pageNumber)}>صفحة {page.pageNumber}<small>{page.characterCount} حرف</small></button>)}</nav>
            <div className="ingest-review-workspace"><section className="ingest-page-image"><div className="ingest-preview-top">صورة الصفحة الأصلية · {selectedPage}</div><div className="ingest-page-image-inner"><canvas ref={previewCanvasRef} />{previewStatus && <small>{previewStatus}</small>}</div></section><section className="ingest-text-preview"><div className="ingest-preview-top">النص المستخرج والقابل للتصحيح · الصفحة {selectedPage}</div><div className="ingest-review-meta"><span>طريقة الاستخراج: {activePage?.extractionMethod === "native" ? "نص PDF" : activePage?.extractionMethod === "ocr" ? "OCR" : activePage?.extractionMethod === "manual" ? "مراجعة يدوية" : "لا يوجد نص"}</span>{typeof activePage?.ocrConfidence === "number" && <span>ثقة OCR التقريبية: {Math.round(activePage.ocrConfidence * 100)}% · {activePage.ocrConfidence < 0.85 ? "منخفضة — يلزم تصحيح النص يدوياً" : "مؤشر آلي فقط — يلزم التحقق من الصفحة الأصلية"}</span>}{activePage?.extractionMethod === "ocr" && typeof activePage.ocrConfidence !== "number" && <span>درجة الثقة غير متاحة — لا تعتمد النص قبل مراجعته يدوياً.</span>}</div><textarea aria-label="مراجعة النص المستخرج" value={activePage?.text ?? ""} onChange={(event) => updateActivePageText(event.target.value)} placeholder="لا يوجد نص بعد. شغّل OCR للصفحات المصوّرة أو أدخل النص يدوياً." /></section></div>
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
        <div className="ingest-actions">{pages.some((page) => !page.text.trim()) && <button type="button" onClick={() => void runOcr()} disabled={ocrStatus === "loading"}>{ocrStatus === "loading" ? `جارٍ تشغيل OCR ${ocrProgress}%` : "تشغيل OCR للصفحات المصوّرة"}</button>}<button type="button" onClick={downloadExtraction}>تنزيل ملف الاستخراج JSON</button><button type="button" onClick={downloadOcrReviewEvidence} disabled={!pages.find((page) => page.pageNumber === selectedPage)?.text.trim()}>تصدير الصفحة المحددة للمراجعة</button><span>صدّر الصفحة الحالية إلى Workbench لمراجعة النصوص ومناطق OCR مقابل ملف المصدر.</span></div>{ocrMessage && <p className={ocrStatus === "error" ? "ingest-error" : "ingest-ocr-status"}>{ocrMessage}</p>}
      </section>}

      <aside className="ingest-notice"><strong>حدود هذه النسخة التجريبية</strong><p>لا يُرفع الكتاب إلى خادم ولا يُحفظ بعد إغلاق الصفحة. استخراج النص يعمل مع النص الموجود فعلياً داخل PDF؛ يمكن تشغيل OCR تجريبي للصفحات المصوّرة بالعربية والإنجليزية؛ نتائجه آلية وتحتاج مراجعة بشرية. التعرّف على الوحدات والدروس ما زال اقتراحاً أولياً. لا يُنشر أي محتوى ولا يُنشأ درس تلقائياً قبل المراجعة والتحقق من حقوق الكتاب.</p></aside>
    </main>
  );
}
