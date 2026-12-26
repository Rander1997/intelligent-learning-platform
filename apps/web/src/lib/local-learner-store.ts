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

function isDrawingMap(value: unknown): value is LocalDrawingMap {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isAnnotationMap(value: unknown): value is LocalAnnotationMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every((items) => Array.isArray(items) && items.every((item) =>
    item && typeof item.id === "string" &&
    (item.type === "text" || item.type === "shape" || (item.type === "image" && typeof item.dataUrl === "string" && typeof item.alt === "string")) &&
    Number.isFinite(item.x) && Number.isFinite(item.y)
  ));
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
            isDrawingMap(value.drawings) && typeof value.activeNotebookId === "string") {
          return {
            learnerId,
            notebooks: value.notebooks,
            folders: Array.isArray(value.folders) ? value.folders.filter((folder): folder is LocalFolder => Boolean(folder && typeof folder.id === "string" && typeof folder.title === "string" && typeof folder.color === "string" && typeof folder.createdAt === "string" && (folder.parentId === undefined || folder.parentId === null || typeof folder.parentId === "string"))) : [],
            drawings: value.drawings,
            annotations: isAnnotationMap(value.annotations) ? value.annotations : {},
            progress: value.progress && typeof value.progress === "object" ? value.progress : {},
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
    if (isDrawingMap(legacyDrawings)) drawings = legacyDrawings;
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
