"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { readPdfLearningGraph, savePdfLearningGraph } from "../lib/local-pdf-store";
import type { PdfOcrWordBox } from "../lib/local-pdf-store";
import type { PdfLearningGraph, PdfLearningNode } from "../lib/pdf-learning-graph";

type Props = {
  documentId: string;
  pageNumber: number;
  pageCount: number;
  sourceText: string;
  words: PdfOcrWordBox[];
  confidence: number | null;
};

function emptyGraph(documentId: string): PdfLearningGraph {
  return { schemaVersion: 1, scope: "personal-pdf", documentId, nodes: [], edges: [] };
}

function nodeId(): string {
  return "node-" + (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
}

function stateLabel(state: PdfLearningNode["reviewState"]): string {
  if (state === "confirmed") return "معتمد";
  if (state === "rejected") return "مرفوض";
  if (state === "reviewed") return "تمت مراجعته";
  return "مقترح";
}

export default function PdfLearningGraphReview({
  documentId, pageNumber, pageCount, sourceText, words, confidence,
}: Props) {
  const [graph, setGraph] = useState<PdfLearningGraph | null>(null);
  const [previousGraph, setPreviousGraph] = useState<PdfLearningGraph | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(true);
  const latestGraphRef = useRef<PdfLearningGraph | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setGraph(null);
    setPreviousGraph(null);
    setSaved(true);
    setMessage("");
    latestGraphRef.current = null;
    dirtyRef.current = false;
    void readPdfLearningGraph(documentId).then((stored) => {
      if (cancelled) return;
      const initial = stored ?? emptyGraph(documentId);
      latestGraphRef.current = initial;
      setGraph(initial);
    }).catch((error) => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : "تعذرت قراءة خريطة المعرفة.");
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
      const pending = latestGraphRef.current;
      if (dirtyRef.current && pending?.documentId === documentId) {
        void savePdfLearningGraph(pending).catch(() => undefined);
      }
    };
  }, [documentId]);

  const pageNodes = useMemo(
    () => (graph?.nodes ?? []).filter((node) => node.evidence.pageNumber === pageNumber),
    [graph, pageNumber],
  );
  useEffect(() => {
    if (saved) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [saved]);

  const counts = useMemo(() => ({
    proposed: graph?.nodes.filter((node) => node.reviewState === "proposed").length ?? 0,
    reviewed: graph?.nodes.filter((node) => node.reviewState === "reviewed").length ?? 0,
    confirmed: graph?.nodes.filter((node) => node.reviewState === "confirmed").length ?? 0,
    rejected: graph?.nodes.filter((node) => node.reviewState === "rejected").length ?? 0,
  }), [graph]);

  function changeGraph(next: PdfLearningGraph) {
    if (!graph) return;
    setPreviousGraph(graph);
    latestGraphRef.current = next;
    dirtyRef.current = true;
    setGraph(next);
    setSaved(false);
    setMessage("توجد تغييرات لم تُحفظ بعد.");
  }

  function addSourceProposal() {
    if (!graph || !sourceText.trim()) return;
    const node: PdfLearningNode = {
      id: nodeId(),
      documentId,
      kind: "paragraph",
      text: sourceText.trim(),
      evidence: {
        pageNumber,
        sourceWordIndexes: words.map((_, index) => index),
        evidenceText: sourceText.trim(),
        confidence,
      },
      reviewState: "proposed",
    };
    changeGraph({ ...graph, nodes: [...graph.nodes, node] });
  }

  function updateNode(nodeIdValue: string, update: Partial<PdfLearningNode>) {
    if (!graph) return;
    changeGraph({
      ...graph,
      nodes: graph.nodes.map((node) => node.id === nodeIdValue ? { ...node, ...update } : node),
    });
  }

  function undo() {
    if (!graph || !previousGraph) return;
    latestGraphRef.current = previousGraph;
    dirtyRef.current = true;
    setGraph(previousGraph);
    setPreviousGraph(null);
    setSaved(false);
    setMessage("تم التراجع عن آخر تعديل؛ احفظ التغيير عند الانتهاء.");
  }

  async function save() {
    if (!graph || saving || saved) return;
    setSaving(true);
    const graphBeingSaved = graph;
    try {
      await savePdfLearningGraph(graphBeingSaved);
      if (latestGraphRef.current === graphBeingSaved) {
        dirtyRef.current = false;
        setSaved(true);
      }
      setPreviousGraph(null);
      setMessage("حُفظت خريطة المعرفة محلياً مع ملف PDF الشخصي.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حفظ خريطة المعرفة.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="pdf-learning-review" aria-label="مراجعة خريطة المعرفة">
      <div className="pdf-learning-review-heading">
        <div>
          <strong>خريطة المعرفة للملف الشخصي</strong>
          <small>مقاطع مرتبطة بمصدرها في الصفحة {pageNumber} من {pageCount}. لا تُضاف إلى المناهج الرسمية.</small>
        </div>
        <button type="button" className="pdf-learning-toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
          {expanded ? "طي المراجعة" : "فتح المراجعة"}
        </button>
      </div>
      {expanded && <>
        <div className="pdf-learning-counts" aria-label="ملخص حالات المراجعة">
          <span>مقترحات {counts.proposed}</span><span>مراجعة {counts.reviewed}</span>
          <span>معتمدة {counts.confirmed}</span><span>مرفوضة {counts.rejected}</span>
        </div>
        {loading ? <p className="pdf-learning-empty">جارٍ تحميل خريطة المعرفة…</p> : <>
          <div className="pdf-learning-actions">
            <button type="button" onClick={addSourceProposal} disabled={!sourceText.trim() || !graph}>إنشاء مقترح من نص OCR الحالي</button>
            <button type="button" onClick={undo} disabled={!previousGraph || saving}>تراجع</button>
            <button type="button" onClick={() => void save()} disabled={!graph || saved || saving}>{saving ? "جارٍ الحفظ…" : "حفظ المراجعة"}</button>
          </div>
          {pageNodes.length === 0 ? <p className="pdf-learning-empty">لا توجد مقاطع معرفة في هذه الصفحة. افحص الصفحة باستخدام OCR، ثم أنشئ مقترحاً من النص المستخرج. لا تُنشأ إجابات أو علاقات تلقائياً.</p> :
            <ol className="pdf-learning-node-list">
              {pageNodes.map((node) => <li key={node.id}>
                <div className="pdf-learning-node-meta">
                  <span>مقطع نصي · الصفحة {node.evidence.pageNumber}</span>
                  <span className={"pdf-learning-state " + node.reviewState}>{stateLabel(node.reviewState)}</span>
                  <span>ثقة OCR {node.evidence.confidence === null ? "غير متاحة" : Math.round(node.evidence.confidence * 100) + "٪"}</span>
                </div>
                <textarea dir="auto" rows={3} value={node.text} aria-label="تحرير المقطع المقترح" onChange={(event) => updateNode(node.id, { text: event.target.value, reviewState: "reviewed" })} />
                <details className="pdf-learning-evidence">
                  <summary>عرض دليل المصدر · {node.evidence.sourceWordIndexes.length} كلمة</summary>
                  <blockquote dir="auto">{node.evidence.evidenceText}</blockquote>
                  <small>المؤشر إلى الكلمات محفوظ بالنسبة إلى ترتيب OCR في الصفحة. راجع الصفحة الأصلية قبل الاعتماد.</small>
                </details>
                <div className="pdf-learning-node-actions">
                  <button type="button" onClick={() => updateNode(node.id, { reviewState: "reviewed" })} disabled={node.reviewState === "reviewed"}>تمت المراجعة</button>
                  <button type="button" onClick={() => updateNode(node.id, { reviewState: "confirmed" })} disabled={node.reviewState === "confirmed"}>اعتماد المقطع</button>
                  <button type="button" className="reject" onClick={() => updateNode(node.id, { reviewState: "rejected" })} disabled={node.reviewState === "rejected"}>رفض المقترح</button>
                </div>
              </li>)}
            </ol>}
        </>}
        <p className="pdf-learning-message" role="status" aria-live="polite">{message || "كل المقاطع تبدأ كمقترحات. الاعتماد قرار يدوي، ولا يعني أن النص المستخرج خالٍ من أخطاء OCR."}</p>
      </>}
    </section>
  );
}
