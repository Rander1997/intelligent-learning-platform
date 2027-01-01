import type { NoteDocument, NotePage, PageBackground, ShapeElement } from "./types";
import { normalizeNotebookFontSize, normalizeNotebookLineHeight } from "../../notebook-typography";

const DATABASE_NAME = "rander.notes.editor.v1";
const STORE_NAME = "documents";
const FALLBACK_PREFIX = "rander.notes.document.v1:";
export const MAX_NOTEBOOK_PAGES = 250;
export const MAX_PAGE_ELEMENTS = 1000;
export const MAX_DOCUMENT_ELEMENTS = 5000;
export const MAX_NOTE_TEXT_LENGTH = 10000;
export const MAX_DOCUMENT_TEXT_LENGTH = 1_000_000;
export const MAX_DOCUMENT_POINTS = 200_000;

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPage(background: PageBackground = "dotted"): NotePage {
  return { id: createId(), background, elements: [] };
}

export function clonePage(page: NotePage, makeId: () => string = createId): NotePage {
  const elements = page.elements.map((element) => {
    const id = makeId();
    if (element.type === "text") return { ...element, id };
    if (element.type === "ink") return { ...element, id, points: element.points.map((point) => ({ ...point })) };
    return {
      ...element,
      id,
      controlPoints: element.controlPoints.map((point) => ({ ...point })),
      sourceStroke: { ...element.sourceStroke, id: makeId(), points: element.sourceStroke.points.map((point) => ({ ...point })) },
    };
  });
  return { id: makeId(), background: page.background, elements };
}

export function createEmptyDocument(subjectId: string, subjectName: string): NoteDocument {
  const page = createPage();
  return {
    schemaVersion: 1,
    subjectId,
    subjectName,
    updatedAt: Date.now(),
    activePageId: page.id,
    pages: [page],
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "subjectId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open notes database"));
    request.onblocked = () => reject(new Error("Notes database is blocked"));
  });
}

const BACKGROUNDS = new Set<PageBackground>(["plain", "dotted", "lined", "grid", "night"]);

function normalizeRotation(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

export function normalizeDocument(value: unknown, subjectId: string): NoteDocument | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.schemaVersion !== 1 || raw.subjectId !== subjectId || !Array.isArray(raw.pages)) return null;
  let elementBudget = MAX_DOCUMENT_ELEMENTS;
  let pointBudget = MAX_DOCUMENT_POINTS;
  let textBudget = MAX_DOCUMENT_TEXT_LENGTH;
  const pages: NotePage[] = raw.pages.slice(0, MAX_NOTEBOOK_PAGES).flatMap((entry): NotePage[] => {
    if (!entry || typeof entry !== "object") return [];
    const page = entry as Record<string, unknown>;
    if (typeof page.id !== "string" || !page.id || !Array.isArray(page.elements)) return [];
    const elements = page.elements.slice(0, MAX_PAGE_ELEMENTS).flatMap((candidate): NotePage["elements"] => {
      if (elementBudget <= 0 || !candidate || typeof candidate !== "object") return [];
      const item = candidate as Record<string, unknown>;
      if (typeof item.id !== "string" || !item.id) return [];
      elementBudget -= 1;
      if (item.type === "text") {
        const num = (key: string, fallback: number) => typeof item[key] === "number" && Number.isFinite(item[key]) ? item[key] as number : fallback;
        const align = item.align === "left" || item.align === "center" ? item.align : "right";
        const x = Math.max(0, Math.min(.88, num("x", .1)));
        const y = Math.max(0, Math.min(.965, num("y", .1)));
        const safeText = typeof item.text === "string" ? item.text.slice(0, Math.min(MAX_NOTE_TEXT_LENGTH, textBudget)) : "";
        textBudget -= safeText.length;
        return [{
          id: item.id, type: "text", x, y,
          width: Math.max(.12, Math.min(1 - x, num("width", .4))), height: Math.max(.035, Math.min(1 - y, num("height", .05))),
          text: safeText,
          fontSize: normalizeNotebookFontSize(item.fontSize),
          lineHeight: normalizeNotebookLineHeight(item.lineHeight),
          ...(typeof item.fontFamily === "string" && /^[A-Za-z0-9 ]{2,40}$/.test(item.fontFamily) ? { fontFamily: item.fontFamily } : {}),
          fontWeight: item.fontWeight === 600 || item.fontWeight === 700 ? item.fontWeight : item.bold === true ? 700 : 400,
          stylePreset: item.stylePreset === "title" || item.stylePreset === "heading" || item.stylePreset === "caption" || item.stylePreset === "custom" ? item.stylePreset : "body",
          color: typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : "#17243b",
          align,
          italic: item.italic === true,
          underline: item.underline === true,
          background: typeof item.background === "string" && /^#[0-9a-f]{6}$/i.test(item.background) ? item.background : null,
          rotationDeg: normalizeRotation(item.rotationDeg),
        }];
      }
      if (item.type === "ink" && Array.isArray(item.points) && pointBudget > 0) {
        const points = item.points.slice(0, Math.min(12000, pointBudget)).flatMap((point): Array<{ x: number; y: number; pressure?: number }> => {
          if (!point || typeof point !== "object") return [];
          const p = point as Record<string, unknown>;
          if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return [];
          pointBudget -= 1;
          return [{
            x: Math.max(0, Math.min(1000, p.x)),
            y: Math.max(0, Math.min(1000, p.y)),
            ...(typeof p.pressure === "number" && Number.isFinite(p.pressure) ? { pressure: Math.max(0, Math.min(1, p.pressure)) } : {}),
          }];
        });
        return points.length > 0 ? [{
          id: item.id,
          type: "ink",
          points,
          color: typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : "#17243b",
          width: Math.max(1, Math.min(8, typeof item.width === "number" ? item.width : 3)),
        }] : [];
      }
      if (item.type === "shape" && pointBudget > 0 && item.sourceStroke && typeof item.sourceStroke === "object") {
        const allowedShapes = new Set(["line", "arrow", "arc", "curve", "ellipse", "circle", "rectangle", "square", "triangle", "diamond", "pentagon", "hexagon"]);
        const source = item.sourceStroke as Record<string, unknown>;
        if (!allowedShapes.has(String(item.shape)) || source.type !== "ink" || !Array.isArray(source.points)) return [];
        const sourcePoints = source.points.slice(0, Math.min(12000, pointBudget)).flatMap((point): Array<{ x: number; y: number; pressure?: number }> => {
          if (!point || typeof point !== "object") return [];
          const p = point as Record<string, unknown>;
          if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return [];
          pointBudget -= 1;
          return [{ x: Math.max(0, Math.min(1000, p.x)), y: Math.max(0, Math.min(1000, p.y)), ...(typeof p.pressure === "number" && Number.isFinite(p.pressure) ? { pressure: Math.max(0, Math.min(1, p.pressure)) } : {}) }];
        });
        const controlPoints = Array.isArray(item.controlPoints) ? item.controlPoints.slice(0, 64).flatMap((point): Array<{ x: number; y: number }> => {
          if (!point || typeof point !== "object") return [];
          const p = point as Record<string, unknown>;
          if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return [];
          return [{ x: Math.max(-10, Math.min(110, p.x)), y: Math.max(-10, Math.min(110, p.y)) }];
        }) : [];
        if (sourcePoints.length < 2 || controlPoints.length < 2) return [];
        const num = (key: string, fallback: number) => typeof item[key] === "number" && Number.isFinite(item[key]) ? item[key] as number : fallback;
        const x = Math.max(0, Math.min(.98, num("x", .1)));
        const y = Math.max(0, Math.min(.98, num("y", .1)));
        const sourceStroke = {
          id: typeof source.id === "string" && source.id ? source.id : item.id,
          type: "ink" as const,
          points: sourcePoints,
          color: typeof source.color === "string" && /^#[0-9a-f]{6}$/i.test(source.color) ? source.color : "#17243b",
          width: Math.max(1, Math.min(8, typeof source.width === "number" && Number.isFinite(source.width) ? source.width : 3)),
        };
        const shape: ShapeElement = {
          id: item.id,
          type: "shape",
          shape: item.shape as ShapeElement["shape"],
          x,
          y,
          width: Math.max(.018, Math.min(1 - x, num("width", .2))),
          height: Math.max(.014, Math.min(1 - y, num("height", .2))),
          controlPoints,
          color: typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : "#17243b",
          strokeWidth: Math.max(1, Math.min(8, num("strokeWidth", 3))),
          confidence: Math.max(0, Math.min(1, num("confidence", 0))),
          sourceStroke,
          rotationDeg: normalizeRotation(item.rotationDeg),
        };
        return [shape];
      }
      return [];
    });
    return [{
      id: page.id,
      background: BACKGROUNDS.has(page.background as PageBackground) ? page.background as PageBackground : "dotted",
      elements,
    }];
  });
  if (!pages.length) return null;
  const activePageId = pages.some((page) => page.id === raw.activePageId) ? raw.activePageId as string : pages[0].id;
  return {
    schemaVersion: 1,
    subjectId,
    subjectName: typeof raw.subjectName === "string" ? raw.subjectName.slice(0, 80) : subjectId,
    updatedAt: typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    activePageId,
    pages,
  };
}

export async function loadDocument(subjectId: string): Promise<NoteDocument | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const value = await new Promise<unknown>((resolve, reject) => {
      const request = db!.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(subjectId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const normalized = normalizeDocument(value, subjectId);
    if (normalized) return normalized;
  } catch {
    // The localStorage fallback below keeps the notebook usable when IndexedDB is blocked.
  } finally {
    db?.close();
  }
  try {
    const raw = localStorage.getItem(FALLBACK_PREFIX + subjectId);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return normalizeDocument(value, subjectId);
  } catch {
    return null;
  }
}

const saveQueues = new Map<string, Promise<"indexeddb" | "localstorage" | "memory">>();

export function saveDocument(document: NoteDocument): Promise<"indexeddb" | "localstorage" | "memory"> {
  const subjectId = document.subjectId;
  const previous = saveQueues.get(subjectId) ?? Promise.resolve("memory" as const);
  const queued = previous.catch(() => "memory" as const).then(() => writeDocument(document)).catch(() => "memory" as const);
  saveQueues.set(subjectId, queued);
  void queued.then(() => {
    if (saveQueues.get(subjectId) === queued) saveQueues.delete(subjectId);
  });
  return queued;
}

async function writeDocument(document: NoteDocument): Promise<"indexeddb" | "localstorage" | "memory"> {
  const value = { ...document, updatedAt: Date.now() };
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db!.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(value);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("Save aborted"));
    });
    return "indexeddb";
  } catch {
    try {
      localStorage.setItem(FALLBACK_PREFIX + document.subjectId, JSON.stringify(value));
      return "localstorage";
    } catch {
      return "memory";
    }
  } finally {
    db?.close();
  }
}
