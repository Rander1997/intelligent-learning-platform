"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { readPdfLearningGraph, savePdfLearningGraph, savePdfLearningActivities, listPdfLearningActivities, setPdfLearningActivityStatus, updatePdfLearningActivityDraft, recordPdfLearningActivityReview } from "../lib/local-pdf-store";
import type { PdfOcrWordBox } from "../lib/local-pdf-store";
import { validatePdfLearningGraph } from "../lib/pdf-learning-graph";
import { generatePdfLearningActivities } from "../lib/pdf-learning-activities";
import type { PdfLearningActivity } from "../lib/pdf-learning-activities";
import { selectDuePdfLearningActivities } from "../lib/pdf-learning-activity-bank";
import type { StoredPdfLearningActivity, PdfLearningReviewRating } from "../lib/pdf-learning-activity-bank";
import type { PdfLearningEdge, PdfLearningGraph, PdfLearningNode, PdfLearningNodeKind, PdfLearningRelation } from "../lib/pdf-learning-graph";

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

function nodeKindLabel(kind: PdfLearningNodeKind): string {
  const labels: Record<PdfLearningNodeKind, string> = {
    document: "مستند", section: "قسم", lesson: "درس", paragraph: "فقرة", heading: "عنوان",
    question: "سؤال", option: "اختيار", answer: "إجابة", explanation: "شرح",
    term: "مصطلح", definition: "تعريف", example: "مثال", figure: "شكل", table: "جدول", "table-cell": "خلية جدول",
  };
  return labels[kind];
}

function relationLabel(relation: PdfLearningRelation): string {
  const labels: Record<PdfLearningRelation, string> = {
    contains: "يحتوي", "has-option": "له اختيار", answers: "يجيب عن", explains: "يشرح",
    defines: "يعرّف", "example-of": "مثال على", illustrates: "يوضح", "cell-of": "خلية ضمن",
  };
  return labels[relation];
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
  const [generatedActivities, setGeneratedActivities] = useState<PdfLearningActivity[]>([]);
  const [generationMessage, setGenerationMessage] = useState("");
  const [activityBank, setActivityBank] = useState<StoredPdfLearningActivity[]>([]);
  const [activityBankMessage, setActivityBankMessage] = useState("");
  const [activityBankBusy, setActivityBankBusy] = useState(false);
  const [reviewSessionLimit, setReviewSessionLimit] = useState(20);
  const [reviewClock, setReviewClock] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setReviewClock(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [activityDraft, setActivityDraft] = useState({ prompt: "", optionsText: "", expectedAnswer: "", explanation: "" });
  const [newNodeKind, setNewNodeKind] = useState<PdfLearningNodeKind>("question");
  const [newNodeText, setNewNodeText] = useState("");
  const [edgeFrom, setEdgeFrom] = useState("");
  const [edgeTo, setEdgeTo] = useState("");
  const [edgeRelation, setEdgeRelation] = useState<PdfLearningRelation>("has-option");
  const latestGraphRef = useRef<PdfLearningGraph | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setGraph(null);
    setPreviousGraph(null);
    setGeneratedActivities([]);
    setGenerationMessage("");
    setActivityBank([]);
    setActivityBankMessage("");
    void listPdfLearningActivities(documentId).then((items) => { if (!cancelled) setActivityBank(items); }).catch((error) => { if (!cancelled) setActivityBankMessage(error instanceof Error ? error.message : "تعذرت قراءة بنك الأنشطة."); });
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
  const pageEdges = useMemo(
    () => (graph?.edges ?? []).filter((edge) => edge.evidence.pageNumber === pageNumber),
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

  const dueActivities = useMemo(
    () => selectDuePdfLearningActivities(activityBank, new Date(reviewClock), reviewSessionLimit),
    [activityBank, reviewSessionLimit, reviewClock],
  );
  const dueActivityIds = useMemo(() => new Set(dueActivities.map((activity) => activity.id)), [dueActivities]);
  const dueTotal = useMemo(
    () => activityBank.filter((activity) => activity.status === "approved" && Date.parse(activity.dueAt) <= reviewClock).length,
    [activityBank, reviewClock],
  );

  const counts = useMemo(() => ({
    proposed: graph?.nodes.filter((node) => node.reviewState === "proposed").length ?? 0,
    reviewed: graph?.nodes.filter((node) => node.reviewState === "reviewed").length ?? 0,
    confirmed: graph?.nodes.filter((node) => node.reviewState === "confirmed").length ?? 0,
    rejected: graph?.nodes.filter((node) => node.reviewState === "rejected").length ?? 0,
  }), [graph]);

  function generateActivities() {
    if (!graph) return;
    if (!saved) { setGenerationMessage("احفظ خريطة المعرفة أولاً حتى ترتبط الأنشطة بمصدر محفوظ."); return; }
    const result = generatePdfLearningActivities(graph);
    setGeneratedActivities(result.activities);
    const skippedCount = result.skipped.lowConfidence + result.skipped.missingAnswer + result.skipped.ambiguousAnswer + result.skipped.duplicates;
    setGenerationMessage(`تم إعداد ${result.activities.length} نشاطاً للمراجعة. تم تجاوز ${skippedCount} حالة وفق قواعد الدقة؛ راجع أسباب التجاوز قبل تعديل المصدر.`);
  }

  async function saveGeneratedActivities() {
    if (!generatedActivities.length || activityBankBusy) return;
    setActivityBankBusy(true);
    try {
      const inserted = await savePdfLearningActivities(generatedActivities);
      const records = await listPdfLearningActivities(documentId);
      setActivityBank(records);
      setActivityBankMessage(`حُفظ ${inserted} نشاط جديد. الأنشطة الموجودة مسبقاً احتفظت بحالة مراجعتها وجدولها.`);
    } catch (error) {
      setActivityBankMessage(error instanceof Error ? error.message : "تعذر حفظ الأنشطة.");
    } finally {
      setActivityBankBusy(false);
    }
  }

  async function decideActivity(activityId: string, status: "approved" | "rejected") {
    if (activityBankBusy) return;
    setActivityBankBusy(true);
    try {
      await setPdfLearningActivityStatus(activityId, status);
      setActivityBank(await listPdfLearningActivities(documentId));
      setActivityBankMessage(status === "approved" ? "اعتمدت النشاط وأصبح مؤهلاً للمراجعة المتباعدة." : "رُفض النشاط ولن يدخل جدول المراجعة.");
    } catch (error) {
      setActivityBankMessage(error instanceof Error ? error.message : "تعذر حفظ قرار المراجعة.");
    } finally {
      setActivityBankBusy(false);
    }
  }

  function beginEditActivity(activity: StoredPdfLearningActivity) {
    setEditingActivityId(activity.id);
    setActivityDraft({
      prompt: activity.prompt,
      optionsText: activity.options.join("\n"),
      expectedAnswer: activity.expectedAnswer,
      explanation: activity.explanation ?? "",
    });
  }

  async function saveActivityDraft(activity: StoredPdfLearningActivity) {
    if (activityBankBusy || editingActivityId !== activity.id) return;
    setActivityBankBusy(true);
    try {
      await updatePdfLearningActivityDraft(activity.id, {
        prompt: activityDraft.prompt,
        options: activity.kind === "multiple-choice"
          ? activityDraft.optionsText.split("\n").map((option) => option.trim()).filter(Boolean)
          : [],
        expectedAnswer: activityDraft.expectedAnswer,
        explanation: activityDraft.explanation.trim() || null,
      });
      setActivityBank(await listPdfLearningActivities(documentId));
      setEditingActivityId(null);
      setActivityBankMessage("حُفظ تعديل النشاط. بقي دليل المصدر كما هو، ولن يدخل المراجعة حتى تعتمد النسخة المعدلة.");
    } catch (error) {
      setActivityBankMessage(error instanceof Error ? error.message : "تعذر حفظ تعديل النشاط.");
    } finally {
      setActivityBankBusy(false);
    }
  }

  async function reviewActivity(activityId: string, rating: PdfLearningReviewRating) {
    if (activityBankBusy) return;
    setActivityBankBusy(true);
    try {
      await recordPdfLearningActivityReview(activityId, rating);
      setActivityBank(await listPdfLearningActivities(documentId));
      setActivityBankMessage("حُفظ تقييم الاستذكار وحُسب موعد المراجعة التالي.");
    } catch (error) {
      setActivityBankMessage(error instanceof Error ? error.message : "تعذر تسجيل المراجعة.");
    } finally {
      setActivityBankBusy(false);
    }
  }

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
    if (graph.nodes.some((node) => node.kind === "paragraph" && node.evidence.pageNumber === pageNumber && node.evidence.evidenceText === sourceText.trim())) {
      setMessage("هذا المقطع موجود بالفعل في خريطة الصفحة الحالية.");
      return;
    }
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

  function addTypedNode() {
    if (!graph || !newNodeText.trim() || !sourceText.trim()) return;
    if (graph.nodes.some((node) => node.kind === newNodeKind && node.evidence.pageNumber === pageNumber && node.text.trim() === newNodeText.trim())) {
      setMessage("يوجد عنصر مطابق من النوع نفسه في هذه الصفحة.");
      return;
    }
    const node: PdfLearningNode = {
      id: nodeId(), documentId, kind: newNodeKind, text: newNodeText.trim(),
      evidence: { pageNumber, sourceWordIndexes: words.map((_, index) => index), evidenceText: sourceText.trim(), confidence },
      reviewState: "proposed",
    };
    changeGraph({ ...graph, nodes: [...graph.nodes, node] });
    setNewNodeText("");
  }

  function addRelation() {
    if (!graph || !edgeFrom || !edgeTo || !sourceText.trim()) return;
    const edge: PdfLearningEdge = {
      id: "edge-" + nodeId().slice(5), documentId, fromNodeId: edgeFrom, toNodeId: edgeTo,
      relation: edgeRelation,
      evidence: { pageNumber, sourceWordIndexes: words.map((_, index) => index), evidenceText: sourceText.trim(), confidence },
      reviewState: "proposed",
    };
    if (graph.edges.some((item) => item.fromNodeId === edge.fromNodeId && item.toNodeId === edge.toNodeId && item.relation === edge.relation)) {
      setMessage("هذه العلاقة موجودة بالفعل بين العنصرين.");
      return;
    }
    const next = { ...graph, edges: [...graph.edges, edge] };
    const issues = validatePdfLearningGraph(next);
    if (issues.length) {
      setMessage("لم تُضف العلاقة: " + issues.slice(0, 2).map((issue) => issue.message).join(" "));
      return;
    }
    changeGraph(next);
  }

  function updateEdge(edgeIdValue: string, update: Partial<PdfLearningEdge>) {
    if (!graph) return;
    changeGraph({ ...graph, edges: graph.edges.map((edge) => edge.id === edgeIdValue ? { ...edge, ...update } : edge) });
  }

  function removeNode(nodeIdValue: string) {
    if (!graph) return;
    changeGraph({ ...graph, nodes: graph.nodes.filter((node) => node.id !== nodeIdValue), edges: graph.edges.filter((edge) => edge.fromNodeId !== nodeIdValue && edge.toNodeId !== nodeIdValue) });
  }

  function removeEdge(edgeIdValue: string) {
    if (!graph) return;
    changeGraph({ ...graph, edges: graph.edges.filter((edge) => edge.id !== edgeIdValue) });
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
    const issues = validatePdfLearningGraph(graph);
    if (issues.length) {
      setMessage("تعذر الحفظ: " + issues.slice(0, 3).map((issue) => issue.message).join(" "));
      return;
    }
    setSaving(true);
    const graphBeingSaved = graph;
    try {
      await savePdfLearningGraph(graphBeingSaved);
      if (latestGraphRef.current === graphBeingSaved) {
        dirtyRef.current = false;
        setSaved(true);
        setPreviousGraph(null);
        setMessage("حُفظت خريطة المعرفة محلياً مع ملف PDF الشخصي.");
      } else {
        setMessage("حُفظت النسخة السابقة، لكن توجد تغييرات أحدث لم تُحفظ بعد.");
      }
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
          <span>معتمدة {counts.confirmed}</span><span>مرفوضة {counts.rejected}</span><span>العلاقات {graph?.edges.length ?? 0}</span>
        </div>
        {loading ? <p className="pdf-learning-empty">جارٍ تحميل خريطة المعرفة…</p> : <>
          <div className="pdf-learning-actions">
            <button type="button" onClick={addSourceProposal} disabled={!sourceText.trim() || !graph}>إنشاء مقترح فقرة من OCR</button>
            <button type="button" onClick={undo} disabled={!previousGraph || saving}>تراجع</button>
            <button type="button" onClick={() => void save()} disabled={!graph || saved || saving}>{saving ? "جارٍ الحفظ…" : "حفظ المراجعة"}</button>
            <button type="button" onClick={generateActivities} disabled={!graph || !saved || counts.confirmed === 0}>توليد أنشطة من العناصر المعتمدة</button>
          </div>
          <section className="pdf-learning-builder" aria-label="معاينة الأنشطة التعليمية">
            <strong>معاينة الأنشطة المولّدة</strong>
            <small>تُنشأ الأنشطة كمقترحات فقط. لا تُنشر ولا تدخل جدول المراجعة قبل اعتمادك لها.</small>
            {generationMessage && <p role="status">{generationMessage}</p>}
            {generatedActivities.length > 0 && <button type="button" onClick={() => void saveGeneratedActivities()} disabled={activityBankBusy}>حفظ المقترحات في بنك هذا الملف</button>}
            {generatedActivities.length > 0 && <ol className="pdf-learning-node-list">
              {generatedActivities.map((activity) => <li key={activity.id}>
                <div className="pdf-learning-node-meta">
                  <span>{activity.kind === "multiple-choice" ? "اختيار من متعدد" : activity.kind === "short-answer" ? "إجابة قصيرة" : "بطاقة تعليمية"}</span>
                  <span className="pdf-learning-state proposed">مقترح للمراجعة</span>
                </div>
                <strong dir="auto">{activity.prompt}</strong>
                {activity.options.length > 0 && <ol>{activity.options.map((option, index) => <li key={index} dir="auto">{option}</li>)}</ol>}
                <details className="pdf-learning-evidence">
                  <summary>كشف الإجابة والدليل</summary>
                  <p dir="auto"><strong>الإجابة:</strong> {activity.expectedAnswer}</p>
                  {activity.explanation && <p dir="auto"><strong>الشرح:</strong> {activity.explanation}</p>}
                  {activity.evidence.map((item, index) => <blockquote key={index} dir="auto">الصفحة {item.pageNumber}: {item.evidenceText}<small>مؤشرات كلمات OCR: {item.sourceWordIndexes.join("، ") || "لا توجد"}</small></blockquote>)}
                </details>
              </li>)}
            </ol>}
            {generationMessage && generatedActivities.length === 0 && <p className="pdf-learning-empty">لم ينتج نشاط صالح من العناصر المعتمدة حالياً. تحقق من علاقات السؤال والإجابة والخيارات أو من روابط المصطلح والتعريف.</p>}
          </section>
          <section className="pdf-learning-builder" aria-label="بنك أنشطة الملف الشخصي">
            <strong>بنك أنشطة هذا الملف</strong>
            <small>الأنشطة خاصة بهذا الملف وحده. الاعتماد قرار يدوي، والجدولة لا تعمل إلا بعد الاعتماد.</small>
            {activityBankMessage && <p role="status">{activityBankMessage}</p>}
            <div className="pdf-learning-builder-row pdf-learning-session-controls">
              <label htmlFor="pdf-learning-session-limit">حجم جلسة المراجعة</label>
              <select id="pdf-learning-session-limit" value={reviewSessionLimit} onChange={(event) => setReviewSessionLimit(Number(event.target.value))}>
                <option value={5}>5 أنشطة</option>
                <option value={10}>10 أنشطة</option>
                <option value={20}>20 نشاطاً</option>
                <option value={40}>40 نشاطاً</option>
              </select>
            </div>
            <small>الجلسة الحالية: {dueActivities.length} من {dueTotal} نشاط مستحق. يمكنك تقليل العدد أو زيادته؛ لا تُحذف الأنشطة المتبقية ولا تتغير مواعيدها.</small>
            <p>الإجمالي: {activityBank.length} · المقترحة: {activityBank.filter((item) => item.status === "proposed").length} · المعتمدة: {activityBank.filter((item) => item.status === "approved").length} · المرفوضة: {activityBank.filter((item) => item.status === "rejected").length}</p>
            {activityBank.length === 0 ? <p className="pdf-learning-empty">لا توجد أنشطة محفوظة لهذا الملف بعد.</p> :
              <ol className="pdf-learning-node-list">
                {activityBank.map((activity) => <li key={activity.id}>
                  <div className="pdf-learning-node-meta">
                    <span>{activity.kind === "multiple-choice" ? "اختيار من متعدد" : activity.kind === "short-answer" ? "إجابة قصيرة" : "بطاقة تعليمية"}</span>
                    <span className={"pdf-learning-state " + activity.status}>{activity.status === "approved" ? "معتمد" : activity.status === "rejected" ? "مرفوض" : "بانتظار المراجعة"}</span>
                  </div>
                  <strong dir="auto">{activity.prompt}</strong>
                  {activity.options.length > 0 && <ol>{activity.options.map((option, index) => <li key={index} dir="auto">{option}</li>)}</ol>}
                  <details className="pdf-learning-evidence">
                    <summary>الإجابة ودليل المصدر · الصفحة {activity.evidence[0]?.pageNumber}</summary>
                    <p dir="auto"><strong>الإجابة:</strong> {activity.expectedAnswer}</p>
                    {activity.explanation && <p dir="auto"><strong>الشرح:</strong> {activity.explanation}</p>}
                    {activity.evidence.map((item, index) => <blockquote key={index} dir="auto">الصفحة {item.pageNumber}: {item.evidenceText}</blockquote>)}
                  </details>
                  {activity.status === "proposed" && editingActivityId === activity.id && <div className="pdf-learning-builder">
                    <label>نص السؤال أو وجه البطاقة
                      <textarea dir="auto" rows={3} value={activityDraft.prompt} onChange={(event) => setActivityDraft((current) => ({ ...current, prompt: event.target.value }))} />
                    </label>
                    {activity.kind === "multiple-choice" && <label>الاختيارات — كل اختيار في سطر مستقل
                      <textarea dir="auto" rows={4} value={activityDraft.optionsText} onChange={(event) => setActivityDraft((current) => ({ ...current, optionsText: event.target.value }))} />
                    </label>}
                    <label>الإجابة الصحيحة
                      <textarea dir="auto" rows={2} value={activityDraft.expectedAnswer} onChange={(event) => setActivityDraft((current) => ({ ...current, expectedAnswer: event.target.value }))} />
                    </label>
                    <label>الشرح (اختياري)
                      <textarea dir="auto" rows={3} value={activityDraft.explanation} onChange={(event) => setActivityDraft((current) => ({ ...current, explanation: event.target.value }))} />
                    </label>
                    <small>تعديل النص لا يغيّر الصفحة أو مقتطف الدليل أو روابط المصدر. في أسئلة الاختيار يجب أن تطابق الإجابة خياراً واحداً فقط.</small>
                    <div className="pdf-learning-builder-row">
                      <button type="button" disabled={activityBankBusy} onClick={() => void saveActivityDraft(activity)}>حفظ التعديل</button>
                      <button type="button" className="reject" disabled={activityBankBusy} onClick={() => setEditingActivityId(null)}>إلغاء</button>
                    </div>
                  </div>}
                  {activity.status === "proposed" && editingActivityId !== activity.id && <div className="pdf-learning-builder-row">
                    <button type="button" disabled={activityBankBusy} onClick={() => beginEditActivity(activity)}>تعديل المقترح</button>
                  </div>}
                  {activity.status === "proposed" && <div className="pdf-learning-builder-row">
                    <button type="button" disabled={activityBankBusy || editingActivityId === activity.id} onClick={() => void decideActivity(activity.id, "approved")}>اعتماد وإدخال للمراجعة</button>
                    <button type="button" disabled={activityBankBusy} onClick={() => void decideActivity(activity.id, "rejected")}>رفض</button>
                  </div>}
                  {activity.status === "approved" && <div className="pdf-learning-builder">
                    <small>موعد المراجعة: {new Date(activity.dueAt).toLocaleString()}</small>
                    {dueActivityIds.has(activity.id) ? <>
                      <strong>هذا النشاط ضمن جلسة المراجعة الحالية</strong>
                      <div className="pdf-learning-builder-row">
                        <button type="button" disabled={activityBankBusy} onClick={() => void reviewActivity(activity.id, "again")}>لم أتذكر</button>
                        <button type="button" disabled={activityBankBusy} onClick={() => void reviewActivity(activity.id, "hard")}>صعب</button>
                        <button type="button" disabled={activityBankBusy} onClick={() => void reviewActivity(activity.id, "good")}>جيد</button>
                        <button type="button" disabled={activityBankBusy} onClick={() => void reviewActivity(activity.id, "easy")}>سهل</button>
                      </div>
                    </> : <small>{Date.parse(activity.dueAt) <= Date.now() ? "مستحق، لكنه ضمن الأنشطة المتبقية خارج حجم الجلسة المختار." : "لم يحن موعد مراجعته بعد؛ لن يظهر ضمن جلسة اليوم."}</small>}
                  </div>}
                </li>)}
              </ol>}
          </section>
          <section className="pdf-learning-builder" aria-label="إضافة عنصر تعليمي">
            <strong>إضافة عنصر تعليمي</strong>
            <div className="pdf-learning-builder-row">
              <select value={newNodeKind} onChange={(event) => setNewNodeKind(event.target.value as PdfLearningNodeKind)} aria-label="نوع العنصر">
                <option value="question">سؤال</option><option value="option">اختيار</option><option value="answer">إجابة</option><option value="explanation">شرح</option><option value="term">مصطلح</option><option value="definition">تعريف</option><option value="example">مثال</option><option value="heading">عنوان</option><option value="paragraph">فقرة</option>
              </select>
              <input value={newNodeText} onChange={(event) => setNewNodeText(event.target.value)} placeholder="اكتب نص العنصر" aria-label="نص العنصر التعليمي" />
              <button type="button" onClick={addTypedNode} disabled={!newNodeText.trim() || !sourceText.trim() || !graph}>إضافة كمقترح</button>
            </div>
            <small>يرتبط العنصر بدليل OCR للصفحة الحالية ويبدأ بحالة مقترح.</small>
          </section>
          {pageNodes.length === 0 ? <p className="pdf-learning-empty">لا توجد عناصر في هذه الصفحة بعد. أنشئ فقرة أو أضف سؤالاً أو مصطلحاً مع دليل الصفحة.</p> :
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
                  <button type="button" className="reject" onClick={() => removeNode(node.id)}>حذف العنصر</button>
                </div>
              </li>)}
            </ol>}
        </>}
        <section className="pdf-learning-builder" aria-label="ربط العناصر التعليمية">
          <strong>إنشاء علاقة بين عنصرين</strong>
          <div className="pdf-learning-builder-row">
            <select value={edgeFrom} onChange={(event) => setEdgeFrom(event.target.value)} aria-label="العنصر الأول"><option value="">العنصر الأول</option>{pageNodes.map((node) => <option key={node.id} value={node.id}>{nodeKindLabel(node.kind)} — {node.text.slice(0, 55)}</option>)}</select>
            <select value={edgeRelation} onChange={(event) => setEdgeRelation(event.target.value as PdfLearningRelation)} aria-label="نوع العلاقة"><option value="has-option">له اختيار</option><option value="answers">يجيب عن</option><option value="explains">يشرح</option><option value="defines">يعرّف</option><option value="example-of">مثال على</option><option value="contains">يحتوي</option><option value="illustrates">يوضح</option><option value="cell-of">خلية في جدول</option></select>
            <select value={edgeTo} onChange={(event) => setEdgeTo(event.target.value)} aria-label="العنصر الثاني"><option value="">العنصر الثاني</option>{pageNodes.map((node) => <option key={node.id} value={node.id}>{nodeKindLabel(node.kind)} — {node.text.slice(0, 55)}</option>)}</select>
            <button type="button" onClick={addRelation} disabled={!edgeFrom || !edgeTo || edgeFrom === edgeTo || !sourceText.trim()}>إضافة العلاقة</button>
          </div>
          <small>تُفحص توافقات أنواع العلاقات عند الحفظ. العلاقة لا تصبح معتمدة تلقائياً.</small>
        </section>
        {pageEdges.length > 0 && <section className="pdf-learning-edge-list" aria-label="العلاقات في الصفحة"><strong>العلاقات</strong>{pageEdges.map((edge) => {
          const from = graph?.nodes.find((node) => node.id === edge.fromNodeId);
          const to = graph?.nodes.find((node) => node.id === edge.toNodeId);
          return <div className="pdf-learning-edge" key={edge.id}><div><span>{from?.text ?? "عنصر غير معروف"}</span><b>{relationLabel(edge.relation)}</b><span>{to?.text ?? "عنصر غير معروف"}</span></div><small>{stateLabel(edge.reviewState)} · دليل الصفحة {edge.evidence.pageNumber}</small><div className="pdf-learning-node-actions"><button type="button" onClick={() => updateEdge(edge.id, { reviewState: "reviewed" })} disabled={edge.reviewState === "reviewed"}>مراجعة العلاقة</button><button type="button" onClick={() => updateEdge(edge.id, { reviewState: "confirmed" })} disabled={edge.reviewState === "confirmed"}>اعتماد العلاقة</button><button type="button" className="reject" onClick={() => updateEdge(edge.id, { reviewState: "rejected" })} disabled={edge.reviewState === "rejected"}>رفض العلاقة</button><button type="button" className="reject" onClick={() => removeEdge(edge.id)}>حذف</button></div></div>;
        })}</section>}
        <p className="pdf-learning-message" role="status" aria-live="polite">{message || "كل المقاطع تبدأ كمقترحات. الاعتماد قرار يدوي، ولا يعني أن النص المستخرج خالٍ من أخطاء OCR."}</p>
      </>}
    </section>
  );
}
