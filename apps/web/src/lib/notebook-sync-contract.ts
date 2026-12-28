/**
 * Provider-neutral contract for the future Rander cloud-sync layer.
 * The current application remains local-only; defining this boundary does not
 * connect a remote service or transmit notebook data.
 */
export const NOTEBOOK_SYNC_PROTOCOL_VERSION = 1;

export type NotebookSyncEntityType = "notebook" | "notebook-page" | "attachment";
export type NotebookSyncOperation = "upsert" | "delete";

export type NotebookSyncChange<TPayload = unknown> = {
  entityId: string;
  entityType: NotebookSyncEntityType;
  operation: NotebookSyncOperation;
  revision: number;
  baseRevision: number;
  originDeviceId: string;
  updatedAt: number;
  payload?: TPayload;
};

export type NotebookSyncAcknowledgement = {
  entityId: string;
  revision: number;
};

export type NotebookSyncPullResult<TPayload = unknown> = {
  changes: NotebookSyncChange<TPayload>[];
  cursor: string | null;
};

export interface NotebookSyncTransport<TPayload = unknown> {
  push(changes: readonly NotebookSyncChange<TPayload>[]): Promise<readonly NotebookSyncAcknowledgement[]>;
  pull(cursor: string | null): Promise<NotebookSyncPullResult<TPayload>>;
}

export interface NotebookSyncLocalRepository<TPayload = unknown> {
  listPendingChanges(limit?: number): Promise<NotebookSyncChange<TPayload>[]>;
  acknowledgeChanges(acknowledgements: readonly NotebookSyncAcknowledgement[]): Promise<number>;
  applyRemoteChanges(changes: readonly NotebookSyncChange<TPayload>[]): Promise<void>;
}
