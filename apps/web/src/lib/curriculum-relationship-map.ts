/**
 * Curriculum relationship map.
 *
 * Converts confirmed book structures into a reviewable cross-book learning map.
 * It never guesses a final Student Book ↔ Activity Book relationship: all links
 * remain suggestions until a human approves them. Matching is deterministic,
 * source-locatable and deliberately conservative (not semantic AI).
 */
export type CurriculumBookRole = "student" | "activity" | "workbook";
export type CurriculumNodeKind =
  | "part" | "unit" | "chapter" | "topic" | "lesson"
  | "section" | "exercise" | "review";
export type CurriculumSourceRef = {
  bookId: string;
  bookRole: CurriculumBookRole;
  pageStart: number;
  pageEnd: number;
  editionId?: string;
};
export type CurriculumStructureNode = {
  id: string;
  kind: CurriculumNodeKind;
  title: string;
  /** Optional extracted lesson/exercise text used as additional matching evidence. */
  contentText?: string;
  order: number;
  parentId?: string;
  source: CurriculumSourceRef;
  confirmed: boolean;
};
export type CurriculumBook = {
  id: string;
  role: CurriculumBookRole;
  editionId?: string;
  linkedBookId?: string;
  nodes: CurriculumStructureNode[];
};
export type RelationshipIssue = {
  code: "invalid-book" | "book-role-mismatch" | "missing-parent" |
    "parent-cycle" | "unconfirmed-node" | "invalid-source-range" |
    "duplicate-node-id" | "no-lesson-nodes" | "no-activity-nodes";
  bookId?: string;
  nodeId?: string;
  message: string;
};
export type ActivityMatchCandidate = {
  lessonId: string;
  activityNodeId: string;
  score: number;
  evidence: {
    sharedTitleTerms: string[];
    sharedContentTerms: string[];
    sameNamedParent: boolean;
    sameOrderWithinParent: boolean;
    rationale: string[];
  };
  lessonSource: CurriculumSourceRef;
  activitySource: CurriculumSourceRef;
};
export type ActivityLessonRelationship = {
  activityNodeId: string;
  status: "suggested" | "ambiguous" | "unmatched";
  candidates: ActivityMatchCandidate[];
  approvedLessonId?: never;
  requiresHumanApproval: true;
};
export type CurriculumRelationshipMap = {
  schemaVersion: "rander-curriculum-relationship-map/1.0";
  status: "review-required";
  studentBookId: string;
  activityBookId: string;
  relationships: ActivityLessonRelationship[];
  issues: RelationshipIssue[];
  summary: {
    lessons: number;
    activityNodes: number;
    suggested: number;
    ambiguous: number;
    unmatched: number;
    requiringApproval: number;
  };
  publication: { publishable: false; requiresOwnerApproval: true };
};

const STOP = new Set([
  "the","and","for","with","from","that","this","are","was","were","you","your",
  "من","في","على","الى","إلى","عن","هذا","هذه","ذلك","تلك","هو","هي","ثم","ما",
  "ماذا","هل","كم","كان","كانت","مع","او","أو","و","ب","ل","الذي","التي",
  "درس","الدرس","موضوع","الموضوع","نشاط","النشاط","تمرين","تمارين","exercise",
  "activity","lesson","unit","chapter","part","topic","review","section"
]);
const clean = (value: string) => value.normalize("NFKC")
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي")
  .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
  .toLocaleLowerCase().replace(/\s+/g, " ").trim();
function tokens(value: string): Set<string> {
  return new Set(clean(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/)
    .map((word) => word.replace(/^ال/, "")).filter((word) => word.length > 2 && !STOP.has(word)));
}
function overlap(a: Set<string>, b: Set<string>): { shared: string[]; jaccard: number; containment: number } {
  const shared = [...a].filter((item) => b.has(item));
  const union = new Set([...a, ...b]).size;
  return { shared, jaccard: union ? shared.length / union : 0,
    containment: Math.min(a.size, b.size) ? shared.length / Math.min(a.size, b.size) : 0 };
}
function ancestors(node: CurriculumStructureNode, nodes: Map<string, CurriculumStructureNode>): CurriculumStructureNode[] {
  const result: CurriculumStructureNode[] = [];
  const seen = new Set<string>([node.id]);
  let parentId = node.parentId;
  while (parentId) {
    if (seen.has(parentId)) break;
    seen.add(parentId);
    const parent = nodes.get(parentId);
    if (!parent) break;
    result.push(parent);
    parentId = parent.parentId;
  }
  return result;
}
function parentContext(node: CurriculumStructureNode, nodes: Map<string, CurriculumStructureNode>): string {
  return ancestors(node, nodes).filter((item) => ["part","unit","chapter","topic"].includes(item.kind))
    .map((item) => item.title).join(" ");
}
function validateBook(book: CurriculumBook, issues: RelationshipIssue[]): Map<string, CurriculumStructureNode> {
  const map = new Map<string, CurriculumStructureNode>();
  if (!book || typeof book.id !== "string" || !book.id.trim() ||
      !["student","activity","workbook"].includes(book.role) || !Array.isArray(book.nodes)) {
    issues.push({ code: "invalid-book", bookId: book?.id, message: "بيانات الكتاب أو نوعه غير صالحة." });
    return map;
  }
  for (const node of book.nodes) {
    if (!node || typeof node.id !== "string" || !node.id.trim() || map.has(node.id)) {
      issues.push({ code: "duplicate-node-id", bookId: book.id, nodeId: node?.id, message: "معرّف عنصر بنية الكتاب مفقود أو مكرر." });
      continue;
    }
    if (!node.source || node.source.bookId !== book.id || node.source.bookRole !== book.role ||
        !Number.isSafeInteger(node.source.pageStart) || !Number.isSafeInteger(node.source.pageEnd) ||
        node.source.pageStart < 1 || node.source.pageEnd < node.source.pageStart) {
      issues.push({ code: "invalid-source-range", bookId: book.id, nodeId: node.id, message: "مرجع صفحات العنصر غير صالح أو لا يطابق الكتاب." });
      continue;
    }
    if (!node.confirmed) issues.push({ code: "unconfirmed-node", bookId: book.id, nodeId: node.id, message: "عنصر بنية مقترح ولم يؤكد بعد." });
    map.set(node.id, node);
  }
  for (const node of map.values()) {
    if (node.parentId && !map.has(node.parentId)) issues.push({
      code: "missing-parent", bookId: book.id, nodeId: node.id, message: "العنصر مرتبط بأب غير موجود."
    });
    const visited = new Set([node.id]);
    let parentId = node.parentId;
    while (parentId && map.has(parentId)) {
      if (visited.has(parentId)) {
        issues.push({ code: "parent-cycle", bookId: book.id, nodeId: node.id, message: "توجد حلقة في التسلسل الهرمي للكتاب." });
        break;
      }
      visited.add(parentId);
      parentId = map.get(parentId)?.parentId;
    }
  }
  return map;
}
function scorePair(
  lesson: CurriculumStructureNode, activity: CurriculumStructureNode,
  studentNodes: Map<string, CurriculumStructureNode>, activityNodes: Map<string, CurriculumStructureNode>
): ActivityMatchCandidate {
  const lessonTitle = tokens(lesson.title);
  const activityTitle = tokens(activity.title);
  const title = overlap(lessonTitle, activityTitle);
  const content = overlap(tokens(lesson.contentText ?? ""), tokens(activity.contentText ?? ""));
  const lessonParent = tokens(parentContext(lesson, studentNodes));
  const activityParent = tokens(parentContext(activity, activityNodes));
  const parent = overlap(lessonParent, activityParent);
  const sameNamedParent = parent.shared.length > 0 && parent.containment >= 0.5;
  const sameOrderWithinParent = Number.isSafeInteger(lesson.order) && lesson.order === activity.order &&
    Boolean(lesson.parentId && activity.parentId);
  const rationale: string[] = [];
  let score = 0;
  if (title.shared.length) {
    score += Math.round(title.containment * 45);
    rationale.push("تطابق في مفردات عنوان الدرس والنشاط.");
  }
  if (content.shared.length) {
    score += Math.round(content.containment * 30);
    rationale.push("تطابق في مفردات المحتوى المستخرج من الدرس والنشاط.");
  }
  if (parent.shared.length) {
    score += Math.round(parent.containment * 17);
    rationale.push("تطابق في سياق الوحدة أو الفصل أو الموضوع.");
  }
  if (sameOrderWithinParent && (title.shared.length || content.shared.length)) {
    score += 8;
    rationale.push("توافق ترتيب العنصرين داخل أبويهما؛ إشارة مساعدة وليست دليلاً مستقلاً.");
  }
