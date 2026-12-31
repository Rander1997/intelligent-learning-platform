import { validateLearningAttempt, type LearningAttempt } from "./learning-attempts";

const ATTEMPTS_KEY = "rander.learning-attempts.v1";
const ATTEMPTS_BACKUP_KEY = "rander.learning-attempts.backup.v1";
const ATTEMPTS_RECOVERY_KEY = "rander.learning-attempts.recovery.v1";

export type LearningAttemptLoadResult = { attempts: LearningAttempt[]; recoveryRequired: boolean };

function parseAttemptList(value: unknown): LearningAttempt[] | null {
  if (!Array.isArray(value) || !value.every(validateLearningAttempt)) return null;
  const ids = value.map((attempt) => attempt.attemptId);
  return new Set(ids).size === ids.length ? value : null;
}

function preserveRecovery(raw: string): void {
  try {
    if (window.localStorage.getItem(ATTEMPTS_RECOVERY_KEY) === null) {
      window.localStorage.setItem(ATTEMPTS_RECOVERY_KEY, raw);
    }
  } catch { /* Never overwrite the source snapshot during recovery. */ }
}

function notifyLearningAttemptsChanged(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try { window.dispatchEvent(new Event("rander:learning-attempts-changed")); }
  catch { /* LocalStorage remains the source of truth. */ }
}

function writeSnapshot(attempts: LearningAttempt[]): void {
  const serialized = JSON.stringify(attempts);
  const current = window.localStorage.getItem(ATTEMPTS_KEY);
  if (current !== null) {
    try { window.localStorage.setItem(ATTEMPTS_BACKUP_KEY, current); }
    catch { throw new Error("تعذر إنشاء نسخة أمان لسجل المحاولات؛ لم يتم تغيير السجل الحالي."); }
  }
  try { window.localStorage.setItem(ATTEMPTS_KEY, serialized); }
  catch { throw new Error("تعذر حفظ المحاولة بسبب مساحة التخزين؛ بقي السجل السابق دون تغيير."); }
}

/** Reads device-local history without silently discarding malformed data. */
export function loadLocalLearningAttempts(): LearningAttemptLoadResult {
  const raw = window.localStorage.getItem(ATTEMPTS_KEY);
  if (raw === null) return { attempts: [], recoveryRequired: false };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch {
    preserveRecovery(raw);
    return { attempts: [], recoveryRequired: true };
  }
  const attempts = parseAttemptList(parsed);
  if (!attempts) {
    preserveRecovery(raw);
    return { attempts: [], recoveryRequired: true };
  }
  return { attempts, recoveryRequired: false };
}

/**
 * Canonical serialization makes idempotency independent of object key order.
 * Values are already constrained by validateLearningAttempt; arrays retain order.
 */
function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) =>
      `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

export class LearningAttemptIdempotencyConflictError extends Error {
  readonly code = "LEARNING_ATTEMPT_IDEMPOTENCY_CONFLICT";
  constructor(attemptId: string) {
    super(`تعارض في إعادة إرسال المحاولة ${attemptId}: المعرّف مستخدم مسبقاً مع محتوى مختلف. لم تُستبدل الإجابة المحفوظة.`);
    this.name = "LearningAttemptIdempotencyConflictError";
  }
}

/** Appends once by attemptId; identical retries are safe, changed retries are conflicts. */
export function appendLocalLearningAttempt(
  attempt: LearningAttempt,
): { status: "saved" | "already-exists"; attempts: LearningAttempt[] } {
  if (!validateLearningAttempt(attempt)) {
    throw new Error("لم تُحفظ المحاولة: بيانات الإجابة أو التقييم أو الأدلة غير مكتملة.");
  }
  const loaded = loadLocalLearningAttempts();
  if (loaded.recoveryRequired) {
    throw new Error("سجل المحاولات يحتاج إلى استعادة أو تصدير قبل إضافة محاولات جديدة.");
  }
  const existing = loaded.attempts.find((item) => item.attemptId === attempt.attemptId);
  if (existing) {
    if (canonicalize(existing) !== canonicalize(attempt)) {
      throw new LearningAttemptIdempotencyConflictError(attempt.attemptId);
    }
    return { status: "already-exists", attempts: loaded.attempts };
  }
  const next = [...loaded.attempts, attempt].sort((a, b) =>
    Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  writeSnapshot(next);
  notifyLearningAttemptsChanged();
  return { status: "saved", attempts: next };
}

export function readLocalLearningAttemptsBackup(): LearningAttempt[] | null {
  const raw = window.localStorage.getItem(ATTEMPTS_BACKUP_KEY);
  if (!raw) return null;
  try { return parseAttemptList(JSON.parse(raw)); }
  catch { return null; }
}

/** Restore only after validating the backup and preserving the current snapshot. */
export function restoreLocalLearningAttemptsBackup(): void {
  const backup = readLocalLearningAttemptsBackup();
  if (!backup) throw new Error("لا توجد نسخة أمان صالحة لسجل المحاولات.");
  const current = window.localStorage.getItem(ATTEMPTS_KEY);
  if (current !== null) {
    try {
      if (!parseAttemptList(JSON.parse(current))) throw new Error("invalid");
      window.localStorage.setItem(ATTEMPTS_BACKUP_KEY, current);
    } catch {
      throw new Error("السجل الحالي غير صالح؛ لم تتم الاستعادة حتى لا تُستبدل بيانات غير مفهومة.");
    }
  }
  writeSnapshot(backup);
}

/** Restores the last validated snapshot without destroying a damaged current log. */
export function restoreLocalLearningAttemptsFromBackupSafely(): {
  restored: number;
  preservedCorruptSnapshot: boolean;
} {
  const backup = readLocalLearningAttemptsBackup();
  if (!backup) throw new Error("لا توجد نسخة أمان صالحة لسجل المحاولات.");

  const current = window.localStorage.getItem(ATTEMPTS_KEY);
  let preservedCorruptSnapshot = false;
  if (current !== null) {
    let parsed: unknown;
    try { parsed = JSON.parse(current); }
    catch { parsed = null; }
    if (parseAttemptList(parsed)) {
      try { window.localStorage.setItem(ATTEMPTS_BACKUP_KEY, current); }
      catch { throw new Error("تعذر حفظ النسخة الحالية قبل الاستعادة؛ لم تتغير البيانات."); }
    } else {
      preserveRecovery(current);
      if (window.localStorage.getItem(ATTEMPTS_RECOVERY_KEY) !== current) {
        throw new Error("تعذر حفظ السجل التالف في مساحة الاسترداد؛ أوقفنا الاستعادة لحماية البيانات الأصلية.");
      }
      preservedCorruptSnapshot = true;
    }
  }

  try { window.localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(backup)); }
  catch { throw new Error("تعذرت استعادة النسخة بسبب مساحة التخزين؛ بقي السجل الحالي كما هو."); }
  notifyLearningAttemptsChanged();
  return { restored: backup.length, preservedCorruptSnapshot };
}

/** Exports current, backup and recovery snapshots together for portable recovery. */
export function exportLocalLearningAttemptsArchive(): string {
  return JSON.stringify({
    format: "rander-learning-attempts-archive/1.0",
    exportedAt: new Date().toISOString(),
    currentSnapshot: window.localStorage.getItem(ATTEMPTS_KEY),
    backupSnapshot: window.localStorage.getItem(ATTEMPTS_BACKUP_KEY),
    recoverySnapshot: window.localStorage.getItem(ATTEMPTS_RECOVERY_KEY),
  }, null, 2);
}

export function readLocalLearningAttemptsRecovery(): string | null {
  try { return window.localStorage.getItem(ATTEMPTS_RECOVERY_KEY); }
  catch { return null; }
}

export function clearLocalLearningAttemptsRecovery(): void {
  window.localStorage.removeItem(ATTEMPTS_RECOVERY_KEY);
}

/**
 * Bind the device's validated learning history to the authenticated account.
 * Account ownership is checked separately before this function is called.
 */
export function bindLocalLearningAttemptsToAccount(accountId: string): {
  rebound: number;
  attempts: LearningAttempt[];
} {
  if (typeof accountId !== "string" || !accountId.trim() || accountId.length > 200) {
    throw new Error("معرّف حساب الطالب غير صالح.");
  }
  const loaded = loadLocalLearningAttempts();
  if (loaded.recoveryRequired) {
    throw new Error("سجل المحاولات يحتاج إلى استعادة أو تصدير قبل مزامنته مع الحساب.");
  }
  let rebound = 0;
  const attempts = loaded.attempts.map((attempt) => {
    if (attempt.learnerId === accountId) return attempt;
    const next = { ...attempt, learnerId: accountId };
    if (!validateLearningAttempt(next)) {
      throw new Error("تعذر ربط إحدى المحاولات بالحساب؛ لم نرفع سجلاً غير صالح.");
    }
    rebound += 1;
    return next;
  });
  if (rebound > 0) {
    writeSnapshot(attempts);
    notifyLearningAttemptsChanged();
  }
  return { rebound, attempts };
}
