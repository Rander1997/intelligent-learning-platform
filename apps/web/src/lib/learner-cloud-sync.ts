import type { User } from "@supabase/supabase-js";
import {
  acknowledgeLocalPdfDeletionTombstones,
  deleteLocalPdf,
  exportLocalPdfArchive,
  importLocalPdfArchive,
  listLocalPdfDeletionTombstones,
  listLocalPdfs,
} from "./local-pdf-store";
import {
  loadLocalLearnerWorkspace,
  saveLocalLearnerWorkspace,
  type LocalLearnerWorkspace,
} from "./local-learner-store";
import {
  applySyncedNotebookPageSnapshot,
  listPendingNotebookPageChanges,
  migrateLegacyNotebookPageMaps,
} from "./notebook-page-store";
import { getSupabaseBrowserClient } from "./supabase-client";
import { validateLearningAttempt, type LearningAttempt } from "./learning-attempts";
import {
  appendLocalLearningAttempt,
  bindLocalLearningAttemptsToAccount,
} from "./local-learning-attempt-store";
import { assertLocalWorkspaceAccountBinding } from "./learner-cloud-account-binding";
import {
  mergeLearnerWorkspacePayload,
  type LearnerWorkspaceCloudPayload,
} from "./learner-cloud-sync-core";
import { syncInkNotebooks } from "./ink-sync";
import { INK_PREFIX } from "./ink-sync-core";

type SyncDbRow = {
  user_id: string;
  record_type: string;
  record_id: string;
  payload: Record<string, unknown>;
  revision: number;
  base_revision: number;
  device_id: string;
  is_deleted: boolean;
  updated_at: string;
};

type LearnerFileRow = {
  user_id: string;
  file_id: string;
  storage_path: string;
  file_name: string;
  media_type: string;
  size_bytes: number;
  page_count: number;
  sha256: string;
  folder_id: string | null;
  linked_notebook_id: string | null;
  revision: number;
  source_updated_at: string;
  is_deleted: boolean;
  deleted_at: string | null;
  updated_at: string;
};

export type LearnerCloudSyncResult = {
  status: "synced" | "partial" | "conflict" | "failed";
  workspaceSynced: boolean;
  pagesSynced: number;
  learningAttemptsSynced: number;
  filesUploaded: number;
  filesDownloaded: number;
  conflicts: number;
  skippedLargePages: number;
  skippedFiles: number;
  pdfBackupEnabled: boolean;
  message: string;
};

const inFlight = new Map<string, Promise<LearnerCloudSyncResult>>();
const MAX_PAGE_PAYLOAD_BYTES = 820_000;
const FILE_BUCKET = "learner-files";

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? String(value);
}

function getDeviceId(): string {
  const key = "rander.device-id.v1";
  try {
    const current = window.localStorage.getItem(key);
    if (current) return current;
    const created = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return `temporary-device-${Date.now().toString(36)}`;
  }
}

function toWorkspacePayload(workspace: LocalLearnerWorkspace): LearnerWorkspaceCloudPayload {
  return {
    notebooks: workspace.notebooks,
    folders: workspace.folders,
    progress: workspace.progress,
    activeNotebookId: workspace.activeNotebookId,
    currentPage: workspace.currentPage,
    updatedAt: workspace.updatedAt,
  };
}

function samePayload(a: unknown, b: unknown): boolean {
  return stableJson(a) === stableJson(b);
}

function sameWorkspaceContent(a: unknown, b: unknown): boolean {
  if (!isObject(a) || !isObject(b)) return false;
  const { updatedAt: _aUpdatedAt, ...aContent } = a;
  const { updatedAt: _bUpdatedAt, ...bContent } = b;
  return samePayload(aContent, bContent);
}

function isValidCloudWorkspace(value: unknown): value is LearnerWorkspaceCloudPayload {
  if (!isObject(value) || !Array.isArray(value.notebooks) || !Array.isArray(value.folders) ||
      !isObject(value.progress) || typeof value.activeNotebookId !== "string" ||
      !Number.isSafeInteger(value.currentPage) || Number(value.currentPage) < 1 ||
      typeof value.updatedAt !== "string" || !Number.isFinite(Date.parse(value.updatedAt))) return false;
  const notebookIds = new Set<string>();
  for (const item of value.notebooks) {
    if (!isObject(item) || typeof item.id !== "string" || notebookIds.has(item.id) ||
        typeof item.title !== "string" || typeof item.subject !== "string" ||
        typeof item.meta !== "string" || typeof item.date !== "string") return false;
    notebookIds.add(item.id);
  }
  const folderIds = new Set<string>();
  for (const item of value.folders) {
    if (!isObject(item) || typeof item.id !== "string" || folderIds.has(item.id) ||
        typeof item.title !== "string" || typeof item.color !== "string" ||
        typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt))) return false;
    folderIds.add(item.id);
  }
  for (const [id, progress] of Object.entries(value.progress)) {
    if (!notebookIds.has(id) || !isObject(progress) ||
        !Number.isInteger(progress.lastPage) || Number(progress.lastPage) < 1 ||
        !Array.isArray(progress.visitedPages) ||
        !progress.visitedPages.every((page) => Number.isInteger(page) && Number(page) >= 1) ||
        typeof progress.lastOpenedAt !== "string" ||
        !Number.isFinite(Date.parse(progress.lastOpenedAt))) return false;
  }
  if (value.notebooks.length > 0 && !notebookIds.has(value.activeNotebookId)) return false;
  if (value.folders.some((folder) => folder.parentId !== undefined && folder.parentId !== null &&
      (typeof folder.parentId !== "string" || !folderIds.has(folder.parentId)))) return false;
  if (value.notebooks.some((notebook) => notebook.folderId !== undefined && notebook.folderId !== null &&
      (typeof notebook.folderId !== "string" || !folderIds.has(notebook.folderId)))) return false;
  return true;
}

async function fetchAllSyncRecords(userId: string): Promise<SyncDbRow[]> {
  const client = getSupabaseBrowserClient();
  const rows: SyncDbRow[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("learner_sync_records")
      .select("*")
      .eq("user_id", userId)
      .order("record_type", { ascending: true })
      .order("record_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as SyncDbRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function fetchAllLearnerFiles(userId: string): Promise<LearnerFileRow[]> {
  const client = getSupabaseBrowserClient();
  const rows: LearnerFileRow[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("learner_files")
      .select("*")
      .eq("user_id", userId)
      .order("file_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as LearnerFileRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function getProfilePreferences(userId: string): Promise<Record<string, unknown>> {
  const client = getSupabaseBrowserClient();
  const { data, error } = await client.from("learner_profiles")
    .select("preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return isObject(data?.preferences) ? data.preferences : {};
}

async function writeSyncRecord(input: {
  userId: string;
  recordType: "workspace" | "notebook-page" | "learning-progress" | "user-preferences";
  recordId: string;
  payload: Record<string, unknown>;
  existing?: SyncDbRow;
}): Promise<{ row: SyncDbRow | null; conflict: boolean }> {
  const client = getSupabaseBrowserClient();
  const deviceId = getDeviceId();
  if (new TextEncoder().encode(JSON.stringify(input.payload)).byteLength > 900_000) {
    return { row: null, conflict: false };
  }
  if (input.existing) {
    const { data, error } = await client.from("learner_sync_records")
      .update({
        payload: input.payload,
        base_revision: input.existing.revision,
        device_id: deviceId,
        is_deleted: Boolean(input.payload.isDeleted),
      })
      .eq("user_id", input.userId)
      .eq("record_type", input.recordType)
      .eq("record_id", input.recordId)
      .eq("revision", input.existing.revision)
      .select("*")
      .maybeSingle();
    if (error) {
      if (error.code === "40001" || error.code === "23505") return { row: null, conflict: true };
      throw error;
    }
    return { row: (data as SyncDbRow | null) ?? null, conflict: !data };
  }

  const { data, error } = await client.from("learner_sync_records")
    .insert({
      user_id: input.userId,
      record_type: input.recordType,
      record_id: input.recordId,
      payload: input.payload,
      base_revision: 0,
      device_id: deviceId,
      is_deleted: Boolean(input.payload.isDeleted),
    })
    .select("*")
    .maybeSingle();
  if (error) {
    if (error.code === "40001" || error.code === "23505") return { row: null, conflict: true };
    throw error;
  }
  return { row: (data as SyncDbRow | null) ?? null, conflict: !data };
}

async function syncWorkspace(userId: string, rows: SyncDbRow[]): Promise<{ synced: boolean; conflicts: number }> {
  const local = loadLocalLearnerWorkspace([]);
  const remote = rows.find((row) => row.record_type === "workspace" && row.record_id === "root" && !row.is_deleted);
  let merged = toWorkspacePayload(local);
  let conflicts = 0;

  if (remote) {
    if (!isValidCloudWorkspace(remote.payload)) {
      return { synced: false, conflicts: conflicts + 1 };
    }
    const result = mergeLearnerWorkspacePayload(merged, remote.payload);
    merged = result.payload;
    conflicts += result.conflicts;
  }

  const changedFromCloud = !remote || !sameWorkspaceContent(remote.payload, merged);
  let synced = false;
  if (changedFromCloud) {
    const write = await writeSyncRecord({
      userId,
      recordType: "workspace",
      recordId: "root",
      payload: merged as unknown as Record<string, unknown>,
      existing: remote,
    });
    if (write.conflict || !write.row) conflicts += 1;
    else synced = true;
  } else {
    synced = true;
  }

  const differsFromLocal = !sameWorkspaceContent(toWorkspacePayload(local), merged);
  if (differsFromLocal) {
    saveLocalLearnerWorkspace({
      ...local,
      notebooks: merged.notebooks,
      folders: merged.folders,
      progress: merged.progress,
      activeNotebookId: merged.activeNotebookId,
      currentPage: merged.currentPage,
    });
  }
  return { synced, conflicts };
}

function pageIdentity(entityId: string): { notebookId: string; pageNumber: number } | null {
  const marker = entityId.lastIndexOf(":page:");
  if (marker <= 0) return null;
  const pageNumberText = entityId.slice(marker + 6);
  if (!/^[1-9]\d*$/.test(pageNumberText)) return null;
  const pageNumber = Number(pageNumberText);
  return Number.isSafeInteger(pageNumber) && pageNumber <= 10_000
    ? { notebookId: entityId.slice(0, marker), pageNumber }
    : null;
}

async function syncLearningAttempts(userId: string, rows: SyncDbRow[]): Promise<{
  synced: number;
  conflicts: number;
}> {
  const { attempts: localAttempts } = bindLocalLearningAttemptsToAccount(userId);
  const remoteRows = rows.filter((row) => row.record_type === "learning-progress" && !row.is_deleted);
  const remoteById = new Map(remoteRows.map((row) => [row.record_id, row]));
  const localById = new Map(localAttempts.map((attempt) => [attempt.attemptId, attempt]));
  let synced = 0;
  let conflicts = 0;

  // Learning attempts are immutable evidence. A divergent reuse of an
  // attemptId is retained as a conflict and is never overwritten automatically.
  for (const attempt of localAttempts) {
    if (!validateLearningAttempt(attempt) || attempt.learnerId !== userId) {
      conflicts += 1;
      continue;
    }
    const remote = remoteById.get(attempt.attemptId);
    if (remote) {
      if (remote.is_deleted || !validateLearningAttempt(remote.payload) ||
          (remote.payload as unknown as LearningAttempt).attemptId !== attempt.attemptId ||
          !samePayload(remote.payload, attempt)) {
        conflicts += 1;
      }
      continue;
    }
    const write = await writeSyncRecord({
      userId,
      recordType: "learning-progress",
      recordId: attempt.attemptId,
      payload: attempt as unknown as Record<string, unknown>,
    });
    if (write.conflict || !write.row) conflicts += 1;
    else {
      remoteById.set(attempt.attemptId, write.row);
      synced += 1;
    }
  }

  for (const remote of remoteRows) {
    if (localById.has(remote.record_id)) continue;
    const attempt = remote.payload as unknown as LearningAttempt;
    if (!validateLearningAttempt(attempt) || attempt.learnerId !== userId ||
        attempt.attemptId !== remote.record_id) {
      conflicts += 1;
      continue;
    }
    try {
      const result = appendLocalLearningAttempt(attempt);
      if (result.status === "saved") synced += 1;
    } catch {
      conflicts += 1;
    }
  }

  return { synced, conflicts };
}

async function syncNotebookPages(userId: string, rows: SyncDbRow[]): Promise<{
  synced: number;
  conflicts: number;
  skippedLarge: number;
}> {
  const workspace = loadLocalLearnerWorkspace([]);
  await migrateLegacyNotebookPageMaps(
    { drawings: workspace.drawings, annotations: workspace.annotations },
    workspace.updatedAt,
  );
  const localChanges = await listPendingNotebookPageChanges(500);
  const localById = new Map(localChanges.map((change) => [change.entityId, change]));
  const remoteRows = rows.filter((row) => row.record_type === "notebook-page" && !row.record_id.startsWith(INK_PREFIX));
  const remoteById = new Map(remoteRows.map((row) => [row.record_id, row]));
  const appliedRemoteIds = new Set<string>();
  let synced = 0;
  let conflicts = 0;
  let skippedLarge = 0;

  for (const change of localChanges) {
    const remote = remoteById.get(change.entityId);
    const identity = pageIdentity(change.entityId);
    if (!identity) {
      conflicts += 1;
      continue;
    }

    if (remote) {
      if (isObject(remote.payload) &&
          remote.payload.isDeleted === Boolean(change.operation === "delete") &&
          (change.operation === "delete" ||
            (stableJson(remote.payload.drawings) === stableJson(change.payload?.drawings) &&
             stableJson(remote.payload.annotations) === stableJson(change.payload?.annotations)))) {
        await applySyncedNotebookPageSnapshot({
          entityId: change.entityId,
          ...identity,
          drawings: Array.isArray(remote.payload.drawings) ? remote.payload.drawings : [],
          annotations: Array.isArray(remote.payload.annotations) ? remote.payload.annotations : [],
          revision: remote.revision,
          updatedAt: remote.updated_at,
          originDeviceId: typeof remote.payload.originDeviceId === "string" ? remote.payload.originDeviceId : "cloud",
          isDeleted: remote.is_deleted || Boolean(remote.payload.isDeleted),
          expectedLocalRevision: change.revision,
        });
        appliedRemoteIds.add(change.entityId);
        continue;
      }
      if (change.baseRevision !== remote.revision) {
        conflicts += 1;
        continue;
      }
    } else if (change.baseRevision !== 0) {
      conflicts += 1;
      continue;
    }

    const payload = {
      notebookId: identity.notebookId,
      pageNumber: identity.pageNumber,
      drawings: change.operation === "delete" ? [] : change.payload?.drawings ?? [],
      annotations: change.operation === "delete" ? [] : change.payload?.annotations ?? [],
      originDeviceId: change.originDeviceId,
      updatedAt: new Date(change.updatedAt).toISOString(),
      isDeleted: change.operation === "delete",
    };
    const size = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
    if (size > MAX_PAGE_PAYLOAD_BYTES) {
      skippedLarge += 1;
      continue;
    }

    const write = await writeSyncRecord({
      userId,
      recordType: "notebook-page",
      recordId: change.entityId,
      payload,
      existing: remote,
    });
    if (write.conflict || !write.row) {
      conflicts += 1;
      continue;
    }
    await applySyncedNotebookPageSnapshot({
      entityId: change.entityId,
      ...identity,
      drawings: payload.drawings,
      annotations: payload.annotations,
      revision: write.row.revision,
      updatedAt: write.row.updated_at,
      originDeviceId: change.originDeviceId,
      isDeleted: payload.isDeleted,
      expectedLocalRevision: change.revision,
    });
    remoteById.set(change.entityId, write.row);
    appliedRemoteIds.add(change.entityId);
    synced += 1;
  }

  for (const remote of remoteRows) {
    if (appliedRemoteIds.has(remote.record_id) || localById.has(remote.record_id)) continue;
    const identity = pageIdentity(remote.record_id);
    if (!identity || !isObject(remote.payload)) {
      conflicts += 1;
      continue;
    }
    const payload = remote.payload;
    await applySyncedNotebookPageSnapshot({
      entityId: remote.record_id,
      ...identity,
      drawings: Array.isArray(payload.drawings) ? payload.drawings : [],
      annotations: Array.isArray(payload.annotations) ? payload.annotations : [],
      revision: remote.revision,
      updatedAt: remote.updated_at,
      originDeviceId: typeof payload.originDeviceId === "string" ? payload.originDeviceId : "cloud",
      isDeleted: remote.is_deleted || Boolean(payload.isDeleted),
    });
    synced += 1;
  }

  return { synced, conflicts, skippedLarge };
}

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function canonicalPdfArchive(documentId: string, sourceUpdatedAt: string): Promise<Blob> {
  const exported = await exportLocalPdfArchive(documentId);
  const parsed = JSON.parse(await exported.text()) as Record<string, unknown>;
  delete parsed.checksum;
  parsed.createdAt = sourceUpdatedAt;
  const canonicalPayload = JSON.stringify(parsed);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalPayload));
  const archive = {
    ...parsed,
    checksum: { algorithm: "SHA-256", value: hex(digest) },
  };
  return new Blob([JSON.stringify(archive)], { type: "application/vnd.rander.editable-pdf-backup+json" });
}

async function uploadPdfArchive(
  userId: string,
  document: Awaited<ReturnType<typeof listLocalPdfs>>[number],
  archive: Blob,
  sha256: string,
  existing?: LearnerFileRow,
): Promise<void> {
  const client = getSupabaseBrowserClient();
  if (archive.size <= 0 || archive.size > 100 * 1024 * 1024) {
    throw new Error("حجم النسخة الاحتياطية لهذا الكتاب يتجاوز الحد السحابي البالغ 100 MB.");
  }

  // Content-addressed immutable storage paths prevent overwriting the previous
  // remote archive before its metadata revision has passed compare-and-swap.
  const storagePath = `${userId}/${encodeURIComponent(document.id)}/${sha256}/archive.json`;
  const { error: uploadError } = await client.storage.from(FILE_BUCKET).upload(storagePath, archive, {
    contentType: "application/vnd.rander.editable-pdf-backup+json",
    upsert: true,
    cacheControl: "3600",
  });
  if (uploadError) throw uploadError;

  const values = {
    user_id: userId,
    file_id: document.id,
    storage_path: storagePath,
    file_name: document.name,
    media_type: "application/vnd.rander.editable-pdf-backup+json",
    size_bytes: archive.size,
    page_count: document.pageCount,
    sha256,
    folder_id: document.folderId ?? null,
    linked_notebook_id: document.linkedNotebookId ?? null,
    source_updated_at: document.updatedAt,
    is_deleted: false,
    deleted_at: null,
  };

  if (existing) {
    const { data, error } = await client.from("learner_files")
      .update(values)
      .eq("user_id", userId)
      .eq("file_id", document.id)
      .eq("revision", existing.revision)
      .select("file_id, storage_path")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      if (storagePath !== existing.storage_path) {
        await client.storage.from(FILE_BUCKET).remove([storagePath]);
      }
      throw new Error("تغيرت نسخة الكتاب السحابية أثناء المزامنة؛ احتفظنا بالنسخة المحلية والنسخة السابقة على الخادم.");
    }
    if (existing.storage_path && existing.storage_path !== storagePath) {
      // Metadata now points to the new immutable object. A failed cleanup only
      // leaves an orphaned old object; it cannot corrupt the current archive.
      await client.storage.from(FILE_BUCKET).remove([existing.storage_path]).catch(() => undefined);
    }
  } else {
    const { error } = await client.from("learner_files").insert(values);
    if (error) {
      await client.storage.from(FILE_BUCKET).remove([storagePath]).catch(() => undefined);
      throw error;
    }
  }
}

async function syncPdfArchives(userId: string): Promise<{
  uploaded: number;
  downloaded: number;
  conflicts: number;
  skipped: number;
}> {
  const client = getSupabaseBrowserClient();
  const [localDocuments, remoteRows] = await Promise.all([
    listLocalPdfs(),
    fetchAllLearnerFiles(userId),
  ]);
  const remoteById = new Map(remoteRows.map((item) => [item.file_id, item]));
  const localById = new Map(localDocuments.map((item) => [item.id, item]));
  let uploaded = 0;
  let downloaded = 0;
  let conflicts = 0;
  let skipped = 0;

  // A deliberate local delete is represented by a tombstone until the remote
  // metadata and private object are both removed successfully.
  const acknowledgedDeletes: string[] = [];
  for (const tombstone of listLocalPdfDeletionTombstones()) {
    const remote = remoteById.get(tombstone.id);
    if (!remote || remote.is_deleted) {
      if (remote?.is_deleted && remote.storage_path) {
        const { error } = await client.storage.from(FILE_BUCKET).remove([remote.storage_path]);
        if (error) throw error;
      }
      acknowledgedDeletes.push(tombstone.id);
      continue;
    }
    const { data, error } = await client.from("learner_files")
      .update({ is_deleted: true, deleted_at: tombstone.deletedAt })
      .eq("user_id", userId)
      .eq("file_id", tombstone.id)
      .eq("revision", remote.revision)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      conflicts += 1;
      continue;
    }
    const deletedRow = data as LearnerFileRow;
    const { error: storageError } = await client.storage.from(FILE_BUCKET).remove([deletedRow.storage_path]);
    if (storageError) throw storageError;
    remoteById.set(tombstone.id, deletedRow);
    acknowledgedDeletes.push(tombstone.id);
  }
  acknowledgeLocalPdfDeletionTombstones(acknowledgedDeletes);

  for (const document of localDocuments) {
    const tombstone = remoteById.get(document.id);
    if (tombstone?.is_deleted) {
      const localUpdatedAt = Date.parse(document.updatedAt);
      const deletedAt = Date.parse(tombstone.deleted_at || tombstone.updated_at);
      if (Number.isFinite(localUpdatedAt) && Number.isFinite(deletedAt) && localUpdatedAt > deletedAt) {
        conflicts += 1;
      } else {
        await deleteLocalPdf(document.id);
        acknowledgeLocalPdfDeletionTombstones([document.id]);
        localById.delete(document.id);
      }
    }
  }

  for (const document of localDocuments) {
    const archive = await canonicalPdfArchive(document.id, document.updatedAt);
    if (archive.size <= 0 || archive.size > 100 * 1024 * 1024) {
      skipped += 1;
      continue;
    }
    const digest = hex(await crypto.subtle.digest("SHA-256", await archive.arrayBuffer()));
    const remote = remoteById.get(document.id);
    if (remote?.is_deleted) continue;
    if (!remote) {
      await uploadPdfArchive(userId, document, archive, digest);
      uploaded += 1;
      continue;
    }
    if (remote.sha256 === digest) continue;

    const localUpdatedAt = Date.parse(document.updatedAt);
    const remoteUpdatedAt = Date.parse(remote.source_updated_at);
    if (Number.isFinite(localUpdatedAt) && Number.isFinite(remoteUpdatedAt) && localUpdatedAt > remoteUpdatedAt) {
      await uploadPdfArchive(userId, document, archive, digest, remote);
      uploaded += 1;
    } else {
      // Never overwrite a different copy merely because this device signed in.
      // The user can retain both copies and decide which one should become current.
      conflicts += 1;
    }
  }

  for (const remote of remoteRows) {
    const latestRemote = remoteById.get(remote.file_id) ?? remote;
    if (latestRemote.is_deleted || localById.has(latestRemote.file_id)) continue;
    const { data, error } = await client.storage.from(FILE_BUCKET).download(latestRemote.storage_path);
    if (error) throw error;
    if (data.size !== latestRemote.size_bytes) {
      conflicts += 1;
      continue;
    }
    const imported = await importLocalPdfArchive(await data.text());
    if (imported.id !== latestRemote.file_id) {
      conflicts += 1;
      continue;
    }
    downloaded += 1;
  }

  return { uploaded, downloaded, conflicts, skipped };
}

export async function syncLearnerAccount(
  user: User,
  options: { syncPdfs?: boolean } = {},
): Promise<LearnerCloudSyncResult> {
  const existing = inFlight.get(user.id);
  if (existing) return existing;
  const run = syncLearnerAccountInternal(user, options).finally(() => inFlight.delete(user.id));
  inFlight.set(user.id, run);
  return run;
}

async function syncLearnerAccountInternal(
  user: User,
  options: { syncPdfs?: boolean },
): Promise<LearnerCloudSyncResult> {
  const client = getSupabaseBrowserClient();
  try {
    if (typeof window === "undefined") throw new Error("مزامنة حساب الطالب متاحة داخل المتصفح فقط.");
    assertLocalWorkspaceAccountBinding(window.localStorage, user.id);
    const rows = await fetchAllSyncRecords(user.id);

    const workspace = await syncWorkspace(user.id, rows);
    const pageResult = await syncNotebookPages(user.id, rows);
    const attemptResult = await syncLearningAttempts(user.id, rows);
    let fileResult = { uploaded: 0, downloaded: 0, conflicts: 0, skipped: 0 };
    const preferences = await getProfilePreferences(user.id);
    const pdfBackupEnabled = options.syncPdfs ?? preferences.pdfBackupEnabled === true;
    if (pdfBackupEnabled) fileResult = await syncPdfArchives(user.id);
    // Handwriting notebooks of the editor, one record per page.
    const inkResult = await syncInkNotebooks(
      user.id,
      rows.filter((row) => row.record_type === "notebook-page"),
      (recordId, payload, existing) => writeSyncRecord({ userId: user.id, recordType: "notebook-page", recordId, payload, existing }),
      // Lower than for library pages: the database measures spaced JSON, which is larger.
      { includePdfs: pdfBackupEnabled, maxBytes: 750_000 },
    );

    const conflicts = workspace.conflicts + inkResult.conflicts + pageResult.conflicts + attemptResult.conflicts + fileResult.conflicts;
    const skipped = inkResult.skippedLarge + pageResult.skippedLarge + fileResult.skipped;
    const status: LearnerCloudSyncResult["status"] = conflicts
      ? "conflict"
      : skipped ? "partial" : "synced";
    return {
      status,
      workspaceSynced: workspace.synced,
      pagesSynced: pageResult.synced + inkResult.synced,
      learningAttemptsSynced: attemptResult.synced,
      filesUploaded: fileResult.uploaded,
      filesDownloaded: fileResult.downloaded,
      conflicts,
      skippedLargePages: pageResult.skippedLarge + inkResult.skippedLarge,
      skippedFiles: fileResult.skipped,
      pdfBackupEnabled,
      message: conflicts
        ? "اكتملت المزامنة الآمنة لبعض البيانات، لكن توجد نسخ متعارضة لم نستبدل إحداها تلقائياً."
        : skipped
          ? "تمت المزامنة جزئياً؛ توجد بيانات كبيرة أو نسخ متعارضة تحتاج مراجعة."
          : "تمت مزامنة مساحة الطالب ومحاولات التعلم مع حسابه السحابي.",
    };
  } catch (error) {
    return {
      status: "failed",
      workspaceSynced: false,
      pagesSynced: 0,
      learningAttemptsSynced: 0,
      filesUploaded: 0,
      filesDownloaded: 0,
      conflicts: 0,
      skippedLargePages: 0,
      skippedFiles: 0,
      pdfBackupEnabled: options.syncPdfs === true,
      message: error instanceof Error ? error.message : "تعذرت مزامنة بيانات الطالب مع السحابة.",
    };
  }
}
