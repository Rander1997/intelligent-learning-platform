import type { LearnerId } from "./account-data";

export type NotebookCurriculumLink = {
  curriculum: string;
  stage: string;
  grade: string;
  subject: string;
  textbook: string;
  unit: string;
  lesson: string;
  sourcePages: string;
  pdfDocumentId?: string;
  pdfPageStart?: number;
  pdfPageEnd?: number;
};

export type LocalNotebook = {
  id: string;
  title: string;
  subject: string;
  meta: string;
  date: string;
  pageCount?: number;
  pageTitles?: Record<string, string>;
  folderId?: string | null;
  isFavorite?: boolean;
  bookmarkedPages?: number[];
  curriculumLink?: NotebookCurriculumLink;
};

export type LocalFolder = { id: string; title: string; color: string; createdAt: string; parentId?: string | null };

export type LocalStroke = {
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
  erase?: boolean;
};

export type LocalDrawingMap = Record<string, LocalStroke[]>;

export type LocalTextAnnotation = {
  id: string; type: "text"; x: number; y: number;
  text: string; fontSize: number; color: string;
};
export type LocalShapeAnnotation = {
  id: string; type: "shape"; shape: "rectangle" | "square" | "ellipse" | "circle" | "line" | "arrow" | "angle" | "arc" | "curve" | "triangle" | "diamond" | "pentagon" | "hexagon";
  x: number; y: number; width: number; height: number;
  color: string; strokeWidth: number; rotation?: number; controlPoints?: Array<{ x: number; y: number }>;
  showAngleMeasures?: boolean; showAngleMarks?: boolean; showSideMeasures?: boolean; showAreaMeasures?: boolean;
  measurementScale?: number; measurementUnit?: "mm" | "cm" | "m";
};
export type LocalImageAnnotation = {
  id: string; type: "image"; x: number; y: number; width: number; height: number;
  dataUrl: string; alt: string;
};
export type LocalAnnotation = LocalTextAnnotation | LocalShapeAnnotation | LocalImageAnnotation;
export type LocalAnnotationMap = Record<string, LocalAnnotation[]>;

export type NotebookProgress = {
  lastPage: number;
  visitedPages: number[];
  lastOpenedAt: string;
};

export type LocalLearnerWorkspace = {
  learnerId: LearnerId;
  notebooks: LocalNotebook[];
  folders: LocalFolder[];
  drawings: LocalDrawingMap;
  annotations: LocalAnnotationMap;
  progress: Record<string, NotebookProgress>;
  activeNotebookId: string;
  currentPage: number;
  updatedAt: string;
};

const LEARNER_ID_KEY = "rander.local-learner-id.v1";
const WORKSPACE_KEY = "rander.learner-workspace.v1";
const LEGACY_NOTEBOOKS_KEY = "rander-notebooks-v1";
const LEGACY_DRAWINGS_KEY = "rander-notes-drawings-v1";

function createId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Creates a device-local learner identifier; it is not an authenticated account. */
export function getOrCreateLocalLearnerId(): LearnerId {
  const existing = window.localStorage.getItem(LEARNER_ID_KEY);
  if (existing) return existing as LearnerId;
  const created = `local:${createId()}` as LearnerId;
  window.localStorage.setItem(LEARNER_ID_KEY, created);
  return created;
}

function isNotebookList(value: unknown): value is LocalNotebook[] {
  return Array.isArray(value) && value.every((item) =>
    item && typeof item.id === "string" && typeof item.title === "string" &&
    typeof item.subject === "string" && typeof item.meta === "string" &&
    typeof item.date === "string" &&
    (item.pageCount === undefined || (Number.isInteger(item.pageCount) && item.pageCount >= 1 && item.pageCount <= 500)) &&
    (item.pageTitles === undefined || (!!item.pageTitles && typeof item.pageTitles === "object" && !Array.isArray(item.pageTitles) && Object.values(item.pageTitles).every((title) => typeof title === "string"))) &&
    (item.isFavorite === undefined || typeof item.isFavorite === "boolean") &&
    (item.bookmarkedPages === undefined || (Array.isArray(item.bookmarkedPages) && item.bookmarkedPages.every((page: number) => Number.isInteger(page) && page >= 1 && page <= 500))) &&
    (item.curriculumLink === undefined || (!!item.curriculumLink && typeof item.curriculumLink === "object" && ["curriculum", "stage", "grade", "subject", "textbook", "unit", "lesson", "sourcePages"].every((key) => typeof (item.curriculumLink as Record<string, unknown>)[key] === "string") && ((item.curriculumLink as Record<string, unknown>).pdfDocumentId === undefined || typeof (item.curriculumLink as Record<string, unknown>).pdfDocumentId === "string") && ((item.curriculumLink as Record<string, unknown>).pdfPageStart === undefined || (Number.isInteger((item.curriculumLink as Record<string, unknown>).pdfPageStart) && Number((item.curriculumLink as Record<string, unknown>).pdfPageStart) >= 1)) && ((item.curriculumLink as Record<string, unknown>).pdfPageEnd === undefined || (Number.isInteger((item.curriculumLink as Record<string, unknown>).pdfPageEnd) && Number((item.curriculumLink as Record<string, unknown>).pdfPageEnd) >= 1))))
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function isNotebookList(value: unknown): value is LocalNotebook[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every((item) => {
    if (!item || typeof item.id !== "string" || ids.has(item.id)) return false;
    ids.add(item.id);
    return typeof item.title === "string" && typeof item.subject === "string" &&
      typeof item.meta === "string" && typeof item.date === "string" &&
      (item.pageCount === undefined || (Number.isInteger(item.pageCount) && item.pageCount >= 1 && item.pageCount <= 500)) &&
      (item.pageTitles === undefined || (isRecord(item.pageTitles) && Object.values(item.pageTitles).every((title) => typeof title === "string"))) &&
      (item.isFavorite === undefined || typeof item.isFavorite === "boolean") &&
      (item.bookmarkedPages === undefined || (Array.isArray(item.bookmarkedPages) && item.bookmarkedPages.every((page: number) => Number.isInteger(page) && page >= 1 && page <= (item.pageCount ?? 500)))) &&
      (item.curriculumLink === undefined || (isRecord(item.curriculumLink) &&
        ["curriculum", "stage", "grade", "subject", "textbook", "unit", "lesson", "sourcePages"].every((key) => typeof item.curriculumLink[key] === "string") &&
        (item.curriculumLink.pdfDocumentId === undefined || typeof item.curriculumLink.pdfDocumentId === "string") &&
        (item.curriculumLink.pdfPageStart === undefined || (Number.isInteger(item.curriculumLink.pdfPageStart) && Number(item.curriculumLink.pdfPageStart) >= 1)) &&
        (item.curriculumLink.pdfPageEnd === undefined || (Number.isInteger(item.curriculumLink.pdfPageEnd) && Number(item.curriculumLink.pdfPageEnd) >= 1)) &&
        (item.curriculumLink.pdfPageStart === undefined || item.curriculumLink.pdfPageEnd === undefined || Number(item.curriculumLink.pdfPageEnd) >= Number(item.curriculumLink.pdfPageStart))));
  });
}

/** Keep valid pages when one damaged drawing is found instead of discarding the whole notebook. */
function sanitizeDrawingMap(value: unknown): LocalDrawingMap {
  if (!isRecord(value)) return {};
  const next: LocalDrawingMap = {};
  for (const [key, strokes] of Object.entries(value)) {
    if (!Array.isArray(strokes)) continue;
    const valid = strokes.filter((stroke): stroke is LocalStroke =>
      isRecord(stroke) && typeof stroke.color === "string" && stroke.color.length <= 100 &&
      isFiniteNumber(stroke.width) && stroke.width > 0 && stroke.width <= 100 &&
      (stroke.erase === undefined || typeof stroke.erase === "boolean") &&
      Array.isArray(stroke.points) && stroke.points.length <= 20000 &&
      stroke.points.every((point) => isRecord(point) && isFiniteNumber(point.x) && isFiniteNumber(point.y) &&
        Math.abs(point.x) <= 100000 && Math.abs(point.y) <= 100000)
    );
    if (valid.length) next[key] = valid;
  }
  return next;
}

const validAnnotation = (item: unknown): item is LocalAnnotation => {
  if (!isRecord(item) || typeof item.id !== "string" || !item.id ||
      !isFiniteNumber(item.x) || !isFiniteNumber(item.y) ||
      Math.abs(item.x) > 100000 || Math.abs(item.y) > 100000) return false;
  if (item.type === "text") return typeof item.text === "string" && item.text.length <= 20000 &&
    isFiniteNumber(item.fontSize) && item.fontSize >= 1 && item.fontSize <= 200 &&
    typeof item.color === "string" && item.color.length <= 100;
  if (item.type === "image") return typeof item.dataUrl === "string" &&
    item.dataUrl.length <= 12_000_000 && typeof item.alt === "string" && item.alt.length <= 1000 &&
    isFiniteNumber(item.width) && item.width > 0 && isFiniteNumber(item.height) && item.height > 0;
  if (item.type !== "shape") return false;
  const shapes = ["rectangle", "square", "ellipse", "circle", "line", "arrow", "angle", "arc", "curve", "triangle", "diamond", "pentagon", "hexagon"];
  return shapes.includes(String(item.shape)) && isFiniteNumber(item.width) && isFiniteNumber(item.height) &&
    item.width >= 0 && item.height >= 0 && item.width <= 100000 && item.height <= 100000 &&
    typeof item.color === "string" && item.color.length <= 100 &&
    isFiniteNumber(item.strokeWidth) && item.strokeWidth > 0 && item.strokeWidth <= 100 &&
    (item.rotation === undefined || isFiniteNumber(item.rotation)) &&
    (item.controlPoints === undefined || (Array.isArray(item.controlPoints) && item.controlPoints.length <= 100 &&
      item.controlPoints.every((point) => isRecord(point) && isFiniteNumber(point.x) && isFiniteNumber(point.y))));
};

function sanitizeAnnotationMap(value: unknown): LocalAnnotationMap {
  if (!isRecord(value)) return {};
  const next: LocalAnnotationMap = {};
  for (const [key, items] of Object.entries(value)) {
    if (!Array.isArray(items)) continue;
    const valid = items.filter(validAnnotation);
    if (valid.length) next[key] = valid;
  }
  return next;
}

function sanitizeProgress(value: unknown): Record<string, NotebookProgress> {
  if (!isRecord(value)) return {};
  const next: Record<string, NotebookProgress> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!isRecord(item) || !Number.isInteger(item.lastPage) || Number(item.lastPage) < 1 ||
        !Array.isArray(item.visitedPages) ||
        !item.visitedPages.every((page) => Number.isInteger(page) && Number(page) >= 1 && Number(page) <= 500) ||
        typeof item.lastOpenedAt !== "string") continue;
    next[key] = {
      lastPage: Number(item.lastPage),
      visitedPages: Array.from(new Set(item.visitedPages as number[])).sort((a, b) => a - b),
      lastOpenedAt: item.lastOpenedAt,
    };
  }
  return next;
}

/** Reads the learner workspace and migrates the previous device-wide keys once. */
export function loadLocalLearnerWorkspace(
  initialNotebooks: LocalNotebook[],
): LocalLearnerWorkspace {
  const learnerId = getOrCreateLocalLearnerId();
  const raw = window.localStorage.getItem(WORKSPACE_KEY);
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const value = parsed as Partial<LocalLearnerWorkspace>;
        if (value.learnerId === learnerId && isNotebookList(value.notebooks) &&
            isRecord(value.drawings) && typeof value.activeNotebookId === "string") {
          return {
            learnerId,
            notebooks: value.notebooks,
            folders: Array.isArray(value.folders) ? value.folders.filter((folder): folder is LocalFolder => Boolean(folder && typeof folder.id === "string" && typeof folder.title === "string" && typeof folder.color === "string" && typeof folder.createdAt === "string" && (folder.parentId === undefined || folder.parentId === null || typeof folder.parentId === "string"))) : [],
            drawings: sanitizeDrawingMap(value.drawings),
            annotations: sanitizeAnnotationMap(value.annotations),
            progress: sanitizeProgress(value.progress),
            activeNotebookId: value.activeNotebookId,
            currentPage: Number.isInteger(value.currentPage) && (value.currentPage ?? 0) > 0 ? value.currentPage! : 1,
            updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date().toISOString(),
          };
        }
      }
    } catch {
      // A damaged local snapshot is ignored; legacy data may still be recoverable.
    }
  }

  let notebooks = initialNotebooks;
  let drawings: LocalDrawingMap = {};
  try {
    const legacyNotebooks: unknown = JSON.parse(window.localStorage.getItem(LEGACY_NOTEBOOKS_KEY) ?? "null");
    if (isNotebookList(legacyNotebooks)) notebooks = legacyNotebooks;
  } catch { /* Keep the supplied starter notebooks. */ }
  try {
    const legacyDrawings: unknown = JSON.parse(window.localStorage.getItem(LEGACY_DRAWINGS_KEY) ?? "null");
    drawings = sanitizeDrawingMap(legacyDrawings);
  } catch { /* Keep an empty drawing map. */ }

  return {
    learnerId,
    notebooks,
    folders: [],
    drawings,
    annotations: {},
    progress: {},
    activeNotebookId: notebooks[0]?.id ?? "english",
    currentPage: 1,
    updatedAt: new Date().toISOString(),
  };
}

/** Saves all workspace data under the local learner scope, without cloud sync. */
export function saveLocalLearnerWorkspace(
  workspace: Omit<LocalLearnerWorkspace, "updatedAt" | "annotations" | "folders"> & { annotations?: LocalAnnotationMap; folders?: LocalFolder[] },
): void {
  const snapshot: LocalLearnerWorkspace = {
    ...workspace,
    annotations: workspace.annotations ?? {},
    folders: workspace.folders ?? [],
    updatedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(snapshot));
}
