// Lists what public/notebook-editor.html has saved (IndexedDB "nb2030") in "My notebooks".
import { getLocalWorkspaceRecovery, loadLocalLearnerWorkspace, saveLocalLearnerWorkspace } from "./local-learner-store";
import { NOTEBOOK_SUBJECTS } from "./notes/subjects";

type Pages = Record<string, unknown[]>;
const SUBJECT = "subject-";

/** The editor's storage id for a library notebook. */
export function editorId(noteId: string): string {
  return noteId.startsWith(SUBJECT) ? noteId.slice(SUBJECT.length) : `nb-${noteId}`;
}

function openEditorDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nb2030", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("p");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readEditorNotebooks(): Promise<Array<[string, Pages]>> {
  const db = await openEditorDb();
  try {
    return await new Promise((resolve, reject) => {
      const found: Array<[string, Pages]> = [];
      const request = db.transaction("p").objectStore("p").openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve(found);
        found.push([String(cursor.key), cursor.value as Pages]);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Empties a deleted notebook. An empty record also stops old notes being copied in again. */
export async function clearEditorNotebook(noteId: string): Promise<void> {
  const db = await openEditorDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("p", "readwrite");
      tx.objectStore("p").put({}, editorId(noteId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function syncEditorNotebooks(): Promise<void> {
  const saved = await readEditorNotebooks();
  // A damaged workspace is waiting for the learner to export it; do not write over it.
  if (getLocalWorkspaceRecovery()) return;
  const workspace = loadLocalLearnerWorkspace([]);
  const notebooks = [...workspace.notebooks];
  const progress = { ...workspace.progress };
  let changed = false;

  for (const [key, pages] of saved) {
    const used = Object.keys(pages ?? {}).filter((page) => pages[page]?.length).map(Number);
    if (!used.length) continue;
    const subject = NOTEBOOK_SUBJECTS.find((item) => item.id === key);
    const id = key.startsWith("nb-") ? key.slice(3) : subject ? SUBJECT + key : null;
    if (!id) continue; // PDFs are already listed from their own store.

    const edited = localStorage.getItem(`nbT${key}`) ?? undefined;
    const now = edited ?? new Date().toISOString();
    const pageCount = Math.max(...used) + 1;
    let index = notebooks.findIndex((item) => item.id === id);
    if (index < 0) {
      // A missing "nb-" notebook was deleted by the learner, so it stays deleted.
      if (!subject) continue;
      index = notebooks.push({ id, title: `دفتر ${subject.name}`, subject: subject.name, meta: "دفتر شخصي", date: "Today", template: "ruled", pageCount, createdAt: now, lastActivityAt: now }) - 1;
      changed = true;
    }
    const note = notebooks[index];
    const newer = edited !== undefined && !(Date.parse(note.lastActivityAt ?? "") >= Date.parse(edited));
    if (newer || pageCount > (note.pageCount ?? 1)) {
      notebooks[index] = { ...note, pageCount: Math.max(pageCount, note.pageCount ?? 1), lastActivityAt: newer ? edited : note.lastActivityAt };
      changed = true;
    }
    if (!progress[id] || newer) {
      progress[id] = { lastPage: progress[id]?.lastPage ?? 1, visitedPages: progress[id]?.visitedPages ?? [1], lastOpenedAt: now };
      changed = true;
    }
  }

  if (changed) {
    saveLocalLearnerWorkspace({ ...workspace, notebooks, progress, activeNotebookId: workspace.activeNotebookId || notebooks[0]?.id || "" });
  }
}
