export type CloudNotebook = {
  id: string;
  createdAt?: string;
  lastActivityAt?: string;
  date?: string;
  [key: string]: unknown;
};
export type CloudFolder = {
  id: string;
  createdAt?: string;
  [key: string]: unknown;
};
export type CloudNotebookProgress = {
  lastOpenedAt?: string;
  [key: string]: unknown;
};
export type LearnerWorkspaceCloudPayload = {
  notebooks: CloudNotebook[];
  folders: CloudFolder[];
  progress: Record<string, CloudNotebookProgress>;
  activeNotebookId: string;
  currentPage: number;
  updatedAt: string;
};

export type WorkspaceMergeResult = {
  payload: LearnerWorkspaceCloudPayload;
  conflicts: number;
};

function timestamp(value: unknown): number {
  if (typeof value !== "string") return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stable(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Merge independent workspace objects by identity and their own activity
 * timestamps. It deliberately does not replace a whole notebook collection
 * with whichever device happened to send the last request.
 */
export function mergeLearnerWorkspacePayload(
  local: LearnerWorkspaceCloudPayload,
  remote: LearnerWorkspaceCloudPayload,
): WorkspaceMergeResult {
  let conflicts = 0;
  const notebooks = new Map<string, CloudNotebook>();
  for (const item of remote.notebooks ?? []) notebooks.set(item.id, item);
  for (const item of local.notebooks ?? []) {
    const existing = notebooks.get(item.id);
    if (!existing) {
      notebooks.set(item.id, item);
      continue;
    }
    const localTime = Math.max(timestamp(item.lastActivityAt), timestamp(item.createdAt), timestamp(item.date));
    const remoteTime = Math.max(timestamp(existing.lastActivityAt), timestamp(existing.createdAt), timestamp(existing.date));
    if (localTime === remoteTime && stable(item) !== stable(existing)) conflicts += 1;
    notebooks.set(item.id, localTime >= remoteTime ? item : existing);
  }

  const folders = new Map<string, CloudFolder>();
  for (const item of remote.folders ?? []) folders.set(item.id, item);
  for (const item of local.folders ?? []) {
    const existing = folders.get(item.id);
    if (!existing || timestamp(item.createdAt) >= timestamp(existing.createdAt)) folders.set(item.id, item);
    if (existing && timestamp(item.createdAt) === timestamp(existing.createdAt) && stable(item) !== stable(existing)) conflicts += 1;
  }

  const progress: Record<string, CloudNotebookProgress> = { ...(remote.progress ?? {}) };
  for (const [notebookId, item] of Object.entries(local.progress ?? {})) {
    const existing = progress[notebookId];
    if (!existing || timestamp(item.lastOpenedAt) >= timestamp(existing.lastOpenedAt)) progress[notebookId] = item;
  }

  const localTime = timestamp(local.updatedAt);
  const remoteTime = timestamp(remote.updatedAt);
  const active = localTime >= remoteTime ? local : remote;
  const mergedNotebooks = [...notebooks.values()].sort((a, b) => {
    const aTime = Math.max(timestamp(a.lastActivityAt), timestamp(a.createdAt), timestamp(a.date));
    const bTime = Math.max(timestamp(b.lastActivityAt), timestamp(b.createdAt), timestamp(b.date));
    return bTime - aTime || a.id.localeCompare(b.id);
  });
  const validActiveNotebook = mergedNotebooks.some((item) => item.id === active.activeNotebookId)
    ? active.activeNotebookId
    : mergedNotebooks[0]?.id ?? "";

  return {
    payload: {
      notebooks: mergedNotebooks,
      folders: [...folders.values()].sort((a, b) => a.id.localeCompare(b.id)),
      progress,
      activeNotebookId: validActiveNotebook,
      currentPage: Number.isSafeInteger(active.currentPage) && active.currentPage > 0 ? active.currentPage : 1,
      updatedAt: new Date(Math.max(localTime, remoteTime, Date.now())).toISOString(),
    },
    conflicts,
  };
}
