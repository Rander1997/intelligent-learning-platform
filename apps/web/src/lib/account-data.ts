/**
 * Provider-neutral contracts for account-owned learner data and future sync.
 *
 * This file deliberately contains no Google OAuth, database client, secrets,
 * or network calls. It defines stable application concepts so those services
 * can be added later without tying learning features to a specific provider.
 */

export type LearnerId = string & { readonly __brand: "LearnerId" };
export type LearnerRecordId = string & { readonly __brand: "LearnerRecordId" };
export type Revision = number;

export type AccountStatus = "active" | "disabled" | "pending-deletion";

/** Internal platform account. Never use an email address as this identifier. */
export type LearnerAccount = {
  id: LearnerId;
  displayName?: string;
  preferredLanguage?: string;
  createdAt: string;
  updatedAt: string;
  status: AccountStatus;
};

/**
 * Future identity-provider link. Provider-specific values remain outside
 * learning records; the stable provider subject is unique per provider.
 */
export type ExternalIdentity = {
  provider: string;
  subject: string;
  learnerId: LearnerId;
  linkedAt: string;
};

/** Common ownership and concurrency metadata for private learner records. */
export type LearnerOwnedRecord<T> = {
  id: LearnerRecordId;
  ownerLearnerId: LearnerId;
  revision: Revision;
  createdAt: string;
  updatedAt: string;
  data: T;
};

export type LearningProgress = {
  curriculumId?: string;
  textbookEditionId?: string;
  lessonId: string;
  lastPage?: number;
  lastPosition?: number;
  completedAt?: string;
  updatedAt: string;
};

export type SyncOperation<T> = {
  operationId: string;
  recordId: LearnerRecordId;
  ownerLearnerId: LearnerId;
  baseRevision: Revision;
  createdAt: string;
  kind: "create" | "update" | "delete";
  data?: T;
};

export type SyncState =
  | { status: "local-only" }
  | { status: "pending"; pendingOperations: number }
  | { status: "synced"; lastSyncedAt: string }
  | { status: "offline"; pendingOperations: number }
  | { status: "conflict"; recordId: LearnerRecordId; serverRevision: Revision }
  | { status: "error"; message: string };

/**
 * A repository contract to be implemented by a cloud adapter later.
 * Every implementation must enforce ownership on the server; filtering
 * records in the browser is not an authorization boundary.
 */
export interface LearnerDataRepository {
  get<T>(learnerId: LearnerId, recordId: LearnerRecordId): Promise<LearnerOwnedRecord<T> | null>;
  list<T>(learnerId: LearnerId, collection: string): Promise<Array<LearnerOwnedRecord<T>>>;
  apply<T>(operation: SyncOperation<T>): Promise<
    | { status: "applied"; record: LearnerOwnedRecord<T> }
    | { status: "conflict"; currentRevision: Revision }
  >;
}
