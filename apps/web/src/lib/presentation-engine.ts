export type PresentationScope = {
  subjectId: string;
  curriculumId: string;
  gradeId: string;
  textbookEditionId: string;
  lessonId: string;
};

export type ReviewedPresentationPage = { sourceId: string; pageNumber: number; text: string };

export type PresentationEvidence = {
  id: string;
  sourceId: string;
  pageNumber: number;
  quote: string;
};

export type PresentationElement = {
  id: string;
  role: "text" | "label" | "shape" | "arrow" | "formula" | "image" | "chart" | "timeline-event";
  text?: string;
  accessibleText: string;
  evidenceIds: string[];
};

export type PresentationTransition = {
  id: string;
  fromElementId: string;
  toElementId: string;
  kind: "reveal" | "move" | "highlight" | "trace" | "connect" | "transform";
  durationMs: number;
  evidenceIds: string[];
};

export type PresentationScene = {
  schemaVersion: "presentation-scene/1.0";
  id: string;
  order: number;
  type: "text" | "diagram" | "whiteboard" | "timeline" | "comparison" | "map" | "process" | "checkpoint";
  status: "draft" | "needs-review" | "approved";
  scope: PresentationScope;
  title: string;
  body: string;
  bodyEvidenceIds: string[];
  objectiveIds: string[];
  evidence: PresentationEvidence[];
  elements: PresentationElement[];
  transitions: PresentationTransition[];
  narration?: {
    text: string;
    evidenceIds: string[];
    language: string;
  };
  fallback: {
    mode: "static" | "stepwise";
    description: string;
  };
  accessibility: {
    reducedMotionSupported: boolean;
    pauseSupported: boolean;
    captionsAvailable: boolean;
  };
};

export type PresentationIssueCode =
  | "invalid-scene"
  | "scope-mismatch"
  | "missing-objectives"
  | "missing-evidence"
  | "unknown-evidence"
  | "evidence-not-verbatim"
  | "duplicate-id"
  | "invalid-element-reference"
  | "missing-accessible-description"
  | "invalid-transition"
  | "motion-accessibility"
  | "missing-static-fallback"
  | "narration-without-evidence"
  | "unapproved-scene";

export type PresentationIssue = {
  code: PresentationIssueCode;
  message: string;
  itemId?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText);

export function normalizePresentationEvidence(value: string): string {
  return value.normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function sameScope(a: PresentationScope, b: PresentationScope): boolean {
  return a.subjectId === b.subjectId &&
    a.curriculumId === b.curriculumId &&
    a.gradeId === b.gradeId &&
    a.textbookEditionId === b.textbookEditionId &&
    a.lessonId === b.lessonId;
}

function validScope(value: unknown): value is PresentationScope {
  return isRecord(value) && isText(value.subjectId) &&
    isText(value.curriculumId) && isText(value.gradeId) &&
    isText(value.textbookEditionId) && isText(value.lessonId);
}

const elementRoles = ["text", "label", "shape", "arrow", "formula", "image", "chart", "timeline-event"];
const transitionKinds = ["reveal", "move", "highlight", "trace", "connect", "transform"];
const sceneTypes = ["text", "diagram", "whiteboard", "timeline", "comparison", "map", "process", "checkpoint"];

/**
 * Deterministic structural/provenance gate for presentation scenes.
 * Verbatim excerpts establish provenance only; semantic entailment and teacher approval
 * remain separate required checks.
 */
export function inspectPresentationScene(
  raw: unknown,
  selectedScope: PresentationScope,
  reviewedPages: ReviewedPresentationPage[] = [],
): PresentationIssue[] {
  const issues: PresentationIssue[] = [];
  if (!isRecord(raw) || raw.schemaVersion !== "presentation-scene/1.0" ||
      !isText(raw.id) || !Number.isInteger(raw.order) || Number(raw.order) < 0 ||
      !sceneTypes.includes(String(raw.type)) ||
      !["draft", "needs-review", "approved"].includes(String(raw.status)) ||
      !validScope(raw.scope) || !isText(raw.title) || !isText(raw.body) ||
      !isStringArray(raw.bodyEvidenceIds) || !isStringArray(raw.objectiveIds) ||
      !Array.isArray(raw.evidence) || !Array.isArray(raw.elements) ||
      !Array.isArray(raw.transitions) || !isRecord(raw.fallback) ||
      !["static", "stepwise"].includes(String(raw.fallback.mode)) ||
      !isText(raw.fallback.description) || !isRecord(raw.accessibility) ||
      typeof raw.accessibility.reducedMotionSupported !== "boolean" ||
      typeof raw.accessibility.pauseSupported !== "boolean" ||
      typeof raw.accessibility.captionsAvailable !== "boolean") {
    return [{ code: "invalid-scene", message: "مشهد العرض لا يطابق مخطط العرض التعليمي المعتمد." }];
  }

  if (!sameScope(raw.scope, selectedScope)) {
    issues.push({ code: "scope-mismatch", message: "المشهد لا يطابق المادة والمنهج والصف والطبعة والدرس المحدد." });
  }
  if (raw.objectiveIds.length === 0) {
    issues.push({ code: "missing-objectives", message: "يجب ربط المشهد بهدف تعليمي واحد على الأقل." });
  }
  if (raw.bodyEvidenceIds.length === 0) {
    issues.push({ code: "missing-evidence", message: "يجب إسناد نص الشرح إلى دليل من صفحات المصدر." });
  }

  const evidenceById = new Map<string, PresentationEvidence>();
  const pageIndex = new Map<string, ReviewedPresentationPage>();
  for (const page of reviewedPages) {
    if (isText(page.sourceId) && Number.isSafeInteger(page.pageNumber) && page.pageNumber > 0 && typeof page.text === "string") {
      pageIndex.set(page.sourceId + "#" + page.pageNumber, page);
    }
  }
  for (const item of raw.evidence) {
    if (!isRecord(item) || !isText(item.id) || !isText(item.sourceId) ||
        !Number.isSafeInteger(item.pageNumber) || Number(item.pageNumber) < 1 || !isText(item.quote)) {
      issues.push({ code: "invalid-scene", message: "يوجد مرجع مصدر غير صالح." });
      continue;
    }
    if (evidenceById.has(item.id)) {
      issues.push({ code: "duplicate-id", itemId: item.id, message: "معرّف الدليل مكرر." });
    }
    const evidence = item as unknown as PresentationEvidence;
    evidenceById.set(item.id, evidence);
    const page = pageIndex.get(evidence.sourceId + "#" + evidence.pageNumber);
    if (!page) {
      issues.push({ code: "unknown-evidence", itemId: evidence.id, message: "مرجع الدليل لا ينتمي إلى صفحة معتمدة في المصدر المحدد." });
    } else if (!normalizePresentationEvidence(page.text).includes(normalizePresentationEvidence(evidence.quote))) {
      issues.push({ code: "evidence-not-verbatim", itemId: evidence.id, message: "اقتباس الدليل غير موجود حرفياً في نص الصفحة المعتمدة." });
    }
  }

  const verifyEvidence = (ids: unknown, itemId: string, required: boolean) => {
    if (!isStringArray(ids) || (required && ids.length === 0)) {
      issues.push({ code: "missing-evidence", itemId, message: "هذا العنصر يحتاج إلى دليل من المصدر." });
      return;
    }
    for (const evidenceId of ids) {
      if (!evidenceById.has(evidenceId)) {
        issues.push({ code: "unknown-evidence", itemId, message: "يشير العنصر إلى دليل غير موجود في هذا المشهد." });
      }
    }
  };
  verifyEvidence(raw.bodyEvidenceIds, String(raw.id), true);

  const elementIds = new Set<string>();
  for (const element of raw.elements) {
    if (!isRecord(element) || !isText(element.id) ||
        !elementRoles.includes(String(element.role)) ||
        !isText(element.accessibleText) || !isStringArray(element.evidenceIds)) {
      issues.push({ code: "invalid-scene", message: "يوجد عنصر بصري لا يطابق المخطط." });
      continue;
    }
    if (elementIds.has(element.id)) {
      issues.push({ code: "duplicate-id", itemId: element.id, message: "معرّف العنصر مكرر." });
    }
    elementIds.add(element.id);
    if (element.role !== "shape" && element.role !== "image" && !isText(element.text)) {
      issues.push({ code: "missing-evidence", itemId: element.id, message: "العنصر النصي أو الدلالي يحتاج إلى محتوى واضح." });
    }
    if (element.evidenceIds.length === 0) {
      issues.push({ code: "missing-evidence", itemId: element.id, message: "كل عنصر بصري ذي معنى يجب أن يحمل مرجعاً للمصدر." });
    }
    verifyEvidence(element.evidenceIds, element.id, true);
  }

  const transitionIds = new Set<string>();
  for (const transition of raw.transitions) {
    if (!isRecord(transition) || !isText(transition.id) ||
        !isText(transition.fromElementId) || !isText(transition.toElementId) ||
        !transitionKinds.includes(String(transition.kind)) ||
        !Number.isInteger(transition.durationMs) || Number(transition.durationMs) < 0 ||
        Number(transition.durationMs) > 10000 || !isStringArray(transition.evidenceIds)) {
      issues.push({ code: "invalid-transition", message: "يوجد انتقال حركي غير صالح." });
      continue;
    }
    if (transitionIds.has(transition.id)) {
      issues.push({ code: "duplicate-id", itemId: transition.id, message: "معرّف الانتقال مكرر." });
    }
    transitionIds.add(transition.id);
    if (!elementIds.has(transition.fromElementId) || !elementIds.has(transition.toElementId)) {
      issues.push({ code: "invalid-element-reference", itemId: transition.id, message: "الانتقال يشير إلى عنصر غير موجود." });
    }
    if (transition.evidenceIds.length === 0) {
      issues.push({ code: "missing-evidence", itemId: transition.id, message: "يجب إسناد التغيير أو العلاقة التي يعرضها الانتقال إلى المصدر." });
    }
    verifyEvidence(transition.evidenceIds, transition.id, true);
  }

  if (raw.transitions.length > 0 &&
      (!raw.accessibility.pauseSupported || !raw.accessibility.reducedMotionSupported)) {
    issues.push({ code: "motion-accessibility", message: "المشاهد المتحركة يجب أن تدعم الإيقاف وتقليل الحركة." });
  }
  if (!isText(raw.fallback.description)) {
    issues.push({ code: "missing-static-fallback", message: "يجب توفير بديل مفهوم عند تعذر تشغيل الحركة." });
  }

  if (raw.narration !== undefined) {
    if (!isRecord(raw.narration) || !isText(raw.narration.text) ||
        !isText(raw.narration.language) || !isStringArray(raw.narration.evidenceIds) ||
        raw.narration.evidenceIds.length === 0) {
      issues.push({ code: "narration-without-evidence", message: "يجب إسناد نص التعليق الصوتي إلى دليل من المصدر." });
    } else {
      verifyEvidence(raw.narration.evidenceIds, String(raw.id) + ":narration", true);
    }
  }

  return issues;
}

export function validatePresentationScene(raw: unknown, selectedScope: PresentationScope, reviewedPages: ReviewedPresentationPage[]): boolean {
  return inspectPresentationScene(raw, selectedScope, reviewedPages).length === 0;
}

export function getPresentationApprovalBlockers(
  raw: unknown,
  selectedScope: PresentationScope,
  reviewedPages: ReviewedPresentationPage[],
): PresentationIssue[] {
  const issues = inspectPresentationScene(raw, selectedScope, reviewedPages);
  if (isRecord(raw) && raw.status !== "approved") {
    issues.push({ code: "unapproved-scene", itemId: isText(raw.id) ? raw.id : undefined,
      message: "لا يجوز عرض المشهد بوصفه محتوى رسمياً منشوراً قبل المراجعة والاعتماد." });
  }
  return issues;
}
