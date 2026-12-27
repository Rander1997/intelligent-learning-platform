"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/icon";
import {
  appendPdfOcrReviewDecision,
  createPdfOcrReviewSession,
  projectPdfOcrReviewSession,
  type PdfOcrReviewChange,
  type PdfOcrReviewSession,
} from "../../../lib/pdf-ocr-review";
import { buildPdfOcrReviewWorkbenchModel } from "../../../lib/pdf-ocr-review-workbench";
import { toAsciiDigits } from "../../../lib/numeral-policy";
import "./ocr-review.css";

const STORAGE_KEY = "rander:pdf-ocr-review-session:v1";
const MAX_JSON_BYTES = 12 * 1024 * 1024;
const MAX_PDF_BYTES = 100 * 1024 * 1024;

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `review-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", {
    dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}
function regionLabel(kind: string) {
  const labels: Record<string, string> = {
    heading: "عنوان", text: "نص", paragraph: "فقرة", figure: "رسم",
    table: "جدول", caption: "تسمية توضيحية", equation: "معادلة",
    footnote: "هامش", list: "قائمة",
  };
  return labels[kind] ?? kind;
}

export default function OcrReviewPage() {
  const [session, setSession] = useState<PdfOcrReviewSession | null>(null);
  const [draftText, setDraftText] = useState("");
  const [reason, setReason] = useState("تمت المقارنة مع صورة الصفحة الأصلية.");
  const [selectedRegionId, setSelectedRegionId] = useState("");
  const [status, setStatus] = useState("استورد ملف بيانات OCR لبدء المراجعة.");
  const [pdfName, setPdfName] = useState("");
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [renderStatus, setRenderStatus] = useState("ارفع ملف الكتاب PDF لعرض الصفحة الأصلية ومناطق OCR فوقها.");
  const [sourceMatchConfirmed, setSourceMatchConfirmed] = useState(false);
  const [regionFilter, setRegionFilter] = useState<"all" | "pending" | "verified" | "excluded">("all");
  const [regionSort, setRegionSort] = useState<"priority" | "source">("priority");
  const [regionQuery, setRegionQuery] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const evidenceInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const model = useMemo(
    () => session ? buildPdfOcrReviewWorkbenchModel(session) : null,
    [session],
  );
  const selectedRegion = model?.regions.find((region) => region.id === selectedRegionId) ?? null;
  const visibleRegions = useMemo(() => {
    if (!model) return [];
    const query = regionQuery.trim().toLocaleLowerCase("ar");
    const filtered = model.regions.filter((region) => {
      const matchesStatus = regionFilter === "all" || region.status === regionFilter;
      const searchable = [region.id, region.kind, region.currentText ?? "", region.fallbackReason ?? ""]
        .join(" ").toLocaleLowerCase("ar");
      return matchesStatus && (!query || searchable.includes(query));
    });
    return regionSort === "source" ? [...filtered].sort((a, b) => a.sourceOrder - b.sourceOrder) : filtered;
  }, [model, regionFilter, regionQuery, regionSort]);
  const sourcePageAvailable = Boolean(model && Number.isSafeInteger(model.pageNumber) &&
    model.pageNumber >= 1 && model.pageNumber <= pdfPageCount);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as PdfOcrReviewSession;
      const nextProjection = projectPdfOcrReviewSession(parsed);
      setSession(parsed);
      const firstRegionId = nextProjection.pendingRegionIds[0] ?? parsed.original.regions[0]?.id ?? "";
      setSelectedRegionId(firstRegionId);
      setDraftText(nextProjection.evidence.regions.find((region) => region.id === firstRegionId)?.text ?? "");
      setStatus("استُعيدت جلسة المراجعة المحلية من هذا المتصفح.");
    } catch {
      setStatus("تعذر استعادة الجلسة المحفوظة؛ استورد ملف جلسة صالحًا للمتابعة.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | undefined;
    let loadedPdf: { destroy: () => Promise<void> } | undefined;
    async function renderPage() {
      if (!pdfData || !canvasRef.current || !model) return;
      const pageNumber = model.pageNumber;
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdfPageCount) {
        setRenderStatus("رقم الصفحة في سجل OCR لا يطابق صفحات ملف PDF المرفوع.");
        return;
      }
      setRenderStatus("جارٍ عرض الصفحة الأصلية...");
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url,
        ).toString();
        const pdf = await pdfjs.getDocument({ data: pdfData.slice(), isEvalSupported: false }).promise;
        loadedPdf = pdf;
        if (cancelled) { void pdf.destroy(); return; }
        const page = await pdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1.35, 920 / baseViewport.width);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("تعذر تهيئة لوحة عرض PDF.");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        renderTask = page.render({ canvasContext: context, viewport });
        await (renderTask as { promise: Promise<void> }).promise;
        if (!cancelled) setRenderStatus("");
      } catch {
        if (!cancelled) setRenderStatus("تعذر عرض هذه الصفحة من ملف PDF.");
      }
    }
    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      if (loadedPdf) void loadedPdf.destroy();
    };
  }, [pdfData, model?.pageNumber, pdfPageCount]);

  const persist = useCallback((next: PdfOcrReviewSession, message: string) => {
    try {
      const serialized = JSON.stringify(next);
      if (new Blob([serialized]).size > MAX_JSON_BYTES) throw new Error("حجم جلسة المراجعة أكبر من الحد المحلي المسموح.");
      localStorage.setItem(STORAGE_KEY, serialized);
      setSession(next);
      setStatus(message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "تعذر حفظ الجلسة محليًا.");
    }
  }, []);

  function record(change: PdfOcrReviewChange, successMessage: string) {
    if (!session || !reason.trim()) {
      setStatus("اكتب سبب الإجراء قبل تسجيله في سجل التدقيق.");
      return;
    }
    try {
      const next = appendPdfOcrReviewDecision(session, {
        eventId: newId(),
        actorId: "local-reviewer",
        occurredAt: new Date().toISOString(),
        reason: reason.trim(),
        decision: "accepted",
        change,
      });
      persist(next, successMessage);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "تعذر تسجيل القرار.");
    }
  }

  async function importEvidence(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_JSON_BYTES) throw new Error("ملف بيانات OCR يتجاوز الحد المسموح وهو 12 ميغابايت.");
      const raw: unknown = JSON.parse(await file.text());
      let next: PdfOcrReviewSession;
      if (isRecord(raw) && raw.schemaVersion === "rander-pdf-ocr-review/1.0") {
        next = raw as unknown as PdfOcrReviewSession;
        projectPdfOcrReviewSession(next);
      } else {
        next = createPdfOcrReviewSession(
          raw, newId(), new Date().toISOString(),
        );
      }
      setSession(next);
      const nextModel = buildPdfOcrReviewWorkbenchModel(next);
      const firstRegionId = nextModel.regions.find((region) => region.status === "pending")?.id ?? nextModel.regions[0]?.id ?? "";
      setSelectedRegionId(firstRegionId);
      setDraftText(nextModel.regions.find((region) => region.id === firstRegionId)?.currentText ?? "");
      setSourceMatchConfirmed(false);
      persist(next, "تم تحميل بيانات OCR وإنشاء جلسة مراجعة محلية.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "ملف OCR غير صالح.");
    } finally {
      if (evidenceInputRef.current) evidenceInputRef.current.value = "";
    }
  }

  async function loadPdf(file?: File) {
    if (!file) return;
    setSourceMatchConfirmed(false);
    setPdfData(null);
    setPdfPageCount(0);
    setPdfName("");
    setRenderStatus("جارٍ تحميل ملف PDF المصدر...");
    try {
      if (file.size > MAX_PDF_BYTES) throw new Error("حجم ملف PDF يتجاوز 100 ميغابايت.");
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        throw new Error("اختر ملف PDF صالحًا.");
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url,
      ).toString();
      const pdf = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
      const pageCount = pdf.numPages;
      await pdf.destroy();
      setPdfData(bytes);
      setPdfPageCount(pageCount);
      setSourceMatchConfirmed(false);
      setPdfName(file.name);
      setStatus("تم تحميل ملف PDF محليًا. لم يُرفع إلى خادم.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر فتح ملف PDF.";
      setStatus(message);
      setRenderStatus(message);
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  function exportSession() {
    if (!session) return;
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rander-ocr-review-${session.sessionId}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("تم تصدير سجل المراجعة كاملًا، بما في ذلك القرارات المرفوضة.");
  }

  function chooseRegion(regionId: string) {
    setSelectedRegionId(regionId);
    const region = model?.regions.find((item) => item.id === regionId);
    setDraftText(region?.currentText ?? "");
  }

  function clearSession() {
    if (!window.confirm("حذف جلسة المراجعة المحلية من هذا المتصفح؟ تأكد من تصديرها أولًا.")) return;
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setSourceMatchConfirmed(false);
    setSelectedRegionId("");
    setDraftText("");
    setStatus("حُذفت الجلسة المحلية من هذا المتصفح.");
  }

  return <main className="ocr-review-page" dir="rtl">
    <header className="ocr-review-header">
      <Link href="/admin/curriculum-library" className="ocr-review-brand"><Icon name="brand" size={22}/>راندَر <span>مراجعة OCR</span></Link>
      <nav>
        <Link href="/admin/curriculum-library"><Icon name="library" size={15}/> مكتبة المناهج</Link>
        <Link href="/admin/ingest"><Icon name="upload" size={15}/> إدخال كتاب</Link>
        <Link href="/admin/lesson-factory"><Icon name="sparkles" size={15}/> مصنع الدروس</Link>
      </nav>
    </header>

    <section className="ocr-review-hero">
      <div><span>مصادر المنهج · تدقيق بشري</span><h1>مراجعة النص المستخرج من الكتاب</h1>
        <p>قارن مناطق OCR بصورة الصفحة الأصلية، صحّح النص أو استبعد المنطقة، ثم أكّد الصفحة بعد فحص جميع مناطقها.</p></div>
      <div className="ocr-review-actions">
        <input ref={evidenceInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => void importEvidence(event.target.files?.[0])}/>
        <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => void loadPdf(event.target.files?.[0])}/>
        <button type="button" onClick={() => evidenceInputRef.current?.click()}><Icon name="file-up" size={15}/> استيراد بيانات OCR</button>
        <button type="button" onClick={() => pdfInputRef.current?.click()}><Icon name="file" size={15}/> تحميل PDF المصدر</button>
        <button type="button" onClick={exportSession} disabled={!session}><Icon name="download" size={15}/> تصدير سجل المراجعة</button>
      </div>
    </section>

    {model && <>
      <section className="ocr-review-overview">
        <div><strong>{toAsciiDigits(model.provider)}</strong><span>المزوّد</span></div>
        <div><strong>{model.pageNumber}</strong><span>صفحة المصدر</span></div>
        <div><strong>{model.totalRegionCount}</strong><span>مناطق الصفحة</span></div>
        <div><strong>{model.verifiedCount}</strong><span>مؤكدة</span></div>
        <div><strong>{model.excludedCount}</strong><span>مستبعدة</span></div>
        <div><strong>{model.pendingCount}</strong><span>بانتظار الفحص</span></div>
      </section>
      <section className="ocr-review-quality-strip" aria-label="مؤشرات جودة الاستخراج">
        <span>أولوية حرجة: <strong>{model.priorityCounts.critical}</strong></span>
        <span>أولوية عالية: <strong>{model.priorityCounts.high}</strong></span>
        <span>بلا حدود هندسية: <strong>{model.missingGeometryCount}</strong></span>
        <span>ثقة غير معروفة: <strong>{model.unknownConfidenceCount}</strong></span>
        <span>تحويل إلى صورة: <strong>{model.fallbackCount}</strong></span>
        <span>فشل OCR: <strong>{model.failedCount}</strong></span>
      </section>
      {(model.warnings.length > 0 || model.rejectedRegionCount > 0 || model.rejectedRelationshipCount > 0) &&
        <section className="ocr-review-warnings" role="status">
          <strong>تنبيهات تتطلب الانتباه قبل اعتماد الصفحة</strong>
          {(model.rejectedRegionCount > 0 || model.rejectedRelationshipCount > 0) &&
            <p>رفض المصدر {model.rejectedRegionCount} منطقة و{model.rejectedRelationshipCount} علاقة. لا يمكن تأكيد الصفحة قبل إعادة معالجة هذه الأدلة.</p>}
          {model.warnings.length > 0 && <ul>{model.warnings.map((warning, index) =>
            <li key={String(index) + warning}>{toAsciiDigits(warning)}</li>)}</ul>}
        </section>
      }
    </>}

    {!model ? <section className="ocr-review-empty">
      <Icon name="file-search" size={34}/>
      <h2>ابدأ جلسة مراجعة جديدة</h2>
      <p>استورد ملف JSON يحتوي على صفحة OCR وفق عقد Rander المحايد، أو ملف جلسة مراجعة سبق تصديره. حمّل PDF الأصلي أيضًا لعرض حدود المناطق فوق صورة الصفحة.</p>
      <button type="button" onClick={() => evidenceInputRef.current?.click()}>اختيار ملف بيانات OCR</button>
    </section> : <>
      <section className="ocr-review-workspace">
        <div className="ocr-review-source panel">
          <div className="panel-heading"><div><span>01 · المصدر الأصلي</span><h2>صورة صفحة الكتاب</h2></div><small>{pdfName ? toAsciiDigits(pdfName) : "لم يتم تحميل PDF"}</small></div>
          <div className="ocr-source-confirm"><label><input type="checkbox" checked={sourceMatchConfirmed} disabled={!pdfData || !sourcePageAvailable} onChange={(event) => setSourceMatchConfirmed(event.target.checked)}/> أؤكد أن ملف PDF هو نفس الطبعة والكتاب المرتبطان ببيانات OCR.</label><small>مرجع صفحة OCR: {model.sourcePageRef ? toAsciiDigits(model.sourcePageRef) : "غير محدد"}</small></div>
          <div className="ocr-page-stage">
            <div className="ocr-page-overlay">
              <canvas ref={canvasRef} role="img" aria-label="صورة صفحة الكتاب المصدر"/>
              {(sourceMatchConfirmed && sourcePageAvailable ? model.regions : []).filter((region) => region.bbox).map((region) => {
                const box = region.bbox!;
                return <button key={region.id} type="button"
                  className={`ocr-region-box ${region.status} ${selectedRegionId === region.id ? "selected" : ""}`}
                  style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
                  onClick={() => chooseRegion(region.id)} aria-label={`اختيار المنطقة ${toAsciiDigits(region.id)}`}>
                  <span>{toAsciiDigits(region.id)}</span>
                </button>;
              })}
            </div>
            {renderStatus && <div className="ocr-preview-message">{renderStatus}</div>}
            {!renderStatus && pdfData && !sourceMatchConfirmed && <div className="ocr-preview-message">راجع اسم الكتاب والطبعة وملف المصدر، ثم أكد التطابق لإظهار حدود OCR فوق الصفحة.</div>}
          </div>
          <div className="ocr-source-footnote">الإطار يحدد موضع المنطقة بحسب إحداثيات OCR النسبية. لا تُعد درجات الثقة إثباتًا لصحة النص.</div>
        </div>

        <aside className="ocr-review-regions panel">
          <div className="panel-heading"><div><span>02 · قائمة المراجعة</span><h2>مناطق الصفحة</h2></div><small>{model.regions.length} منطقة</small></div>
          <div className="ocr-region-controls">
            <input type="search" value={regionQuery} onChange={(event) => setRegionQuery(toAsciiDigits(event.target.value))}
              placeholder="ابحث في النص أو معرّف المنطقة..." aria-label="البحث في مناطق OCR"/>
            <select value={regionFilter} onChange={(event) => setRegionFilter(event.target.value as typeof regionFilter)} aria-label="تصفية حالة المراجعة">
              <option value="all">كل الحالات ({model.totalRegionCount})</option>
              <option value="pending">بانتظار الفحص ({model.pendingCount})</option>
              <option value="verified">مؤكدة ({model.verifiedCount})</option>
              <option value="excluded">مستبعدة ({model.excludedCount})</option>
            </select>
            <select value={regionSort} onChange={(event) => setRegionSort(event.target.value as typeof regionSort)} aria-label="ترتيب مناطق OCR">
              <option value="priority">ترتيب أولوية المراجعة</option>
              <option value="source">ترتيب المصدر الأصلي</option>
            </select>
          </div>
          <div className="ocr-region-list">
            {visibleRegions.map((region) => <button type="button" key={region.id}
              className={`ocr-region-item ${selectedRegionId === region.id ? "active" : ""}`}
              onClick={() => chooseRegion(region.id)}>
              <span className={`ocr-region-state ${region.status}`}/>
              <span className="ocr-region-copy"><strong>{toAsciiDigits(regionLabel(region.kind))} · {toAsciiDigits(region.id)}</strong><small>ترتيب المصدر {region.sourceOrder + 1} · {toAsciiDigits(region.currentText || "لا يوجد نص مستخرج")}</small><small>الحالة {region.status === "verified" ? "مؤكدة" : region.status === "excluded" ? "مستبعدة" : "بانتظار الفحص"} · الأولوية {region.priority} · {region.bbox ? "حدود متاحة" : "بلا حدود هندسية"}</small></span>
              <span className="ocr-region-confidence">{region.confidence.combined === null ? "غير معروفة" : Math.round(region.confidence.combined * 100) + "%"}</span>
            </button>)}
            {visibleRegions.length === 0 && <p className="ocr-empty-note">لا توجد مناطق تطابق البحث والتصفية الحاليين.</p>}
          </div>
        </aside>

        <section className="ocr-review-editor panel">
          <div className="panel-heading"><div><span>03 · التحقق والتصحيح</span><h2>تفاصيل المنطقة</h2></div>
            {selectedRegion && <span className={`ocr-status-pill ${selectedRegion.status}`}>{selectedRegion.status === "verified" ? "مؤكدة" : selectedRegion.status === "excluded" ? "مستبعدة" : "بانتظار الفحص"}</span>}
          </div>
          {!selectedRegion ? <p className="ocr-empty-note">اختر منطقة من القائمة لعرض تفاصيلها.</p> : <>
            <div className="ocr-region-meta"><span>النوع: {toAsciiDigits(regionLabel(selectedRegion.kind))}</span><span>الحالة: {toAsciiDigits(selectedRegion.parseStatus)}</span><span>الأولوية: {selectedRegion.priority}</span><span>ترتيب القراءة: {selectedRegion.sourceOrder + 1}</span></div>
            <label className="ocr-field"><span>النص الأصلي من OCR</span><textarea readOnly value={selectedRegion.originalText ?? "لا يوجد نص أصلي."}/></label>
            <label className="ocr-field"><span>النص الحالي / التصحيح المقترح</span><textarea value={draftText} onChange={(event) => setDraftText(toAsciiDigits(event.target.value))} placeholder="النص المصحح..."/></label>
            <div className="ocr-correction-diff">{selectedRegion.textCorrected ? "توجد تعديلات محفوظة مقارنة بنص OCR الأصلي." : "لم يُسجل تصحيح للنص الأصلي."}</div>
            <label className="ocr-field"><span>سبب القرار (يُحفظ في سجل التدقيق)</span><input value={reason} onChange={(event) => setReason(toAsciiDigits(event.target.value))} maxLength={1000}/></label>
            <div className="ocr-review-buttons">
              <button type="button" disabled={selectedRegion.sourceOrder === 0 || model.reviewConfirmed}
                onClick={() => record({ type: "move-region", regionId: selectedRegion.id, targetIndex: selectedRegion.sourceOrder - 1 }, "تم تقديم المنطقة في ترتيب قراءة الصفحة؛ أُعيد فتح مراجعة المناطق المتأثرة.")}>
                <Icon name="arrow-up" size={14}/> تقديم في القراءة
              </button>
              <button type="button" disabled={selectedRegion.sourceOrder >= model.totalRegionCount - 1 || model.reviewConfirmed}
                onClick={() => record({ type: "move-region", regionId: selectedRegion.id, targetIndex: selectedRegion.sourceOrder + 1 }, "تم تأخير المنطقة في ترتيب قراءة الصفحة؛ أُعيد فتح مراجعة المناطق المتأثرة.")}>
                <Icon name="arrow-down" size={14}/> تأخير في القراءة
              </button>
              <button type="button" className="primary" disabled={draftText === (selectedRegion.currentText ?? "") || model.reviewConfirmed}
                onClick={() => record({ type: "replace-text", regionId: selectedRegion.id, value: draftText }, "تم حفظ التصحيح في سجل المراجعة.")}>
                <Icon name="save" size={15}/> حفظ التصحيح
              </button>
              <button type="button" className="verify" disabled={selectedRegion.status === "verified" || model.reviewConfirmed}
                onClick={() => record({ type: "review-region", regionId: selectedRegion.id, disposition: "verified" }, "تم تأكيد مراجعة المنطقة.")}>
                <Icon name="check" size={15}/> تأكيد المنطقة
              </button>
              <button type="button" className="exclude" disabled={selectedRegion.status === "excluded" || model.reviewConfirmed}
                onClick={() => record({ type: "review-region", regionId: selectedRegion.id, disposition: "excluded" }, "تم استبعاد المنطقة من المحتوى التعليمي.")}>
                <Icon name="ban" size={15}/> استبعاد
              </button>
            </div>
            <div className="ocr-region-details">
              <span>ثقة النص: {selectedRegion.confidence.text === null ? "—" : `${Math.round(selectedRegion.confidence.text * 100)}%`}</span>
              <span>ثقة التخطيط: {selectedRegion.confidence.layout === null ? "—" : `${Math.round(selectedRegion.confidence.layout * 100)}%`}</span>
              <span>الهندسة: {selectedRegion.bbox ? "متاحة" : "غير متوفرة؛ لا تُنشأ حدود تقديرية"}</span>
              <span>مرجع الصورة: {selectedRegion.sourceImageRef ? toAsciiDigits(selectedRegion.sourceImageRef) : "غير متوفر"}</span>
              {selectedRegion.fallbackReason && <span>سبب التحويل: {toAsciiDigits(selectedRegion.fallbackReason)}</span>}
            </div>
          </>}
        </section>
      </section>

      <section className="ocr-review-completion panel">
        <div><span>04 · إغلاق المراجعة</span><h2>تأكيد اكتمال الصفحة</h2>
          <p>يجب فحص كل منطقة. المناطق المستبعدة تُسجل للمراجعة لكنها لا تصلح مصدرًا للشرح أو الأسئلة.</p></div>
        <div className="ocr-completion-status">
          <strong>{model.pendingCount === 0 ? "اكتملت مراجعة المناطق" : `تبقى ${model.pendingCount} منطقة`}</strong>
          {(model.unresolvedProviderRegionCount + model.unresolvedProviderRelationshipCount) > 0 && <small>توجد سجلات مصدر مرفوضة: مناطق {model.unresolvedProviderRegionCount}، علاقات {model.unresolvedProviderRelationshipCount}. أعد معالجة المصدر قبل التأكيد.</small>}
          <button type="button" className="primary" disabled={!model.canConfirm || !session}
            onClick={() => record({ type: "confirm-review" }, "تم تأكيد الصفحة بعد مراجعة جميع المناطق.")}>
            <Icon name="shield-check" size={16}/> تأكيد الصفحة نهائيًا
          </button>
        </div>
      </section>

      <section className="ocr-review-audit panel">
        <div className="panel-heading"><div><span>05 · سجل التدقيق</span><h2>تسلسل قرارات المراجعة</h2></div><small>{model.auditTimeline.length} حدث</small></div>
        {!model.auditTimeline.length ? <p className="ocr-empty-note">لم تُسجل قرارات بعد.</p> : <ol>
          {model.auditTimeline.map((entry) => <li key={entry.eventId} className={entry.decision}>
            <span className="audit-revision">R{entry.revision}</span>
            <div><strong>{toAsciiDigits(entry.changeType)}</strong><p>{toAsciiDigits(entry.reason)}</p><small>{toAsciiDigits(entry.actorId)} · {formatTime(entry.occurredAt)} · {toAsciiDigits(entry.regionIds.join("، ")) || "مستوى الصفحة"}</small></div>
            <span className={`audit-decision ${entry.decision}`}>{entry.decision === "accepted" ? "مقبول" : "مرفوض"}</span>
          </li>)}
        </ol>}
      </section>
    </>}

    <footer className="ocr-review-footer" aria-live="polite">
      <div><Icon name="info" size={16}/><span>{status}</span></div>
      <div><span>جلسة محلية على هذا المتصفح فقط</span><button type="button" onClick={clearSession} disabled={!session}>حذف الجلسة</button></div>
    </footer>
    <p className="ocr-review-disclaimer">هذه شاشة مراجعة محلية أولية: لا تُنشئ هوية مدرس موثقة، ولا ترفع الملفات إلى الخادم، ولا تمنح اعتمادًا رسميًا للنشر. صدّر الجلسة للاحتفاظ بسجلها. لا يصبح المحتوى قابلًا للنشر بمجرد تأكيد OCR.</p>
  </main>;
}
