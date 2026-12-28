import type {
  AssessmentAttemptOutbox,
  AssessmentOutboxEntry,
} from "./assessment-attempt-outbox";

export type AssessmentOutboxServerReceipt =
  | {
      outcome: "applied" | "already-applied";
      attemptId: string;
      commandId: string;
      acknowledgedRevision: number;
      serverAt: string;
    }
  | {
      outcome: "conflict" | "rejected";
      attemptId: string;
      commandId: string;
      reason: string;
    };

export type AssessmentOutboxFlushResult = {
  status: "empty" | "flushed" | "blocked" | "busy" | "network-error" | "invalid-receipt" | "limit-reached";
  acknowledged: number;
  remaining: number;
  stoppedAtCommandId: string | null;
};

/**
 * Sequential transport adapter. The caller supplies the authenticated HTTP
 * transport; this module never invents an endpoint or trusts a client-side
 * acknowledgement without validating its identity, revision and server time.
 */
export async function flushAssessmentAttemptOutbox(input: {
  outbox: AssessmentAttemptOutbox;
  accountScope: string;
  attemptId: string;
  send: (entry: AssessmentOutboxEntry) => Promise<AssessmentOutboxServerReceipt>;
  maxCommands?: number;
}): Promise<AssessmentOutboxFlushResult> {
  if (!input || !input.outbox || typeof input.accountScope !== "string" || !input.accountScope.trim() || typeof input.attemptId !== "string" || !input.attemptId.trim() ||
      typeof input.send !== "function") {
    throw new Error("إعدادات مزامنة المحاولة غير صالحة.");
  }
  const max = input.maxCommands ?? 20;
  if (!Number.isSafeInteger(max) || max < 1 || max > 100) throw new Error("حجم دفعة المزامنة غير صالح.");
  let acknowledged = 0;
  const leaseOwner = "flush-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  for (let count = 0; count < max; count += 1) {
    const entry = await input.outbox.claimNext(input.accountScope, input.attemptId, leaseOwner,
      new Date().toISOString(), 60_000);
    if (!entry) {
      const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
      const hasPending = state.pendingCount > 0;
      return {
        status: hasPending ? "busy" : state.entries.length ? "blocked" : acknowledged ? "flushed" : "empty",
        acknowledged,
        remaining: state.entries.length,
        stoppedAtCommandId: state.entries.find((item) => item.status !== "pending")?.commandId ??
          (hasPending ? state.entries[0]?.commandId ?? null : null),
      };
    }
    let receipt: AssessmentOutboxServerReceipt;
    try {
      receipt = await input.send(entry);
    } catch (error) {
      const lostLease = await mutateWithLease(input.outbox, input.accountScope, input.attemptId, entry.commandId,
        leaseOwner, acknowledged, () => input.outbox.markRetry(input.accountScope, input.attemptId, entry.commandId,
          error instanceof Error ? error.message : "Network request failed.", leaseOwner));
      if (lostLease) return lostLease;
      const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
      return { status: "network-error", acknowledged, remaining: state.entries.length,
        stoppedAtCommandId: entry.commandId };
    }
    if (!receipt || receipt.attemptId !== entry.attemptId || receipt.commandId !== entry.commandId) {
      const lostLease = await mutateWithLease(input.outbox, input.accountScope, input.attemptId, entry.commandId,
        leaseOwner, acknowledged, () => input.outbox.markRetry(input.accountScope, input.attemptId, entry.commandId,
          "Server receipt identity could not be verified.", leaseOwner));
      if (lostLease) return lostLease;
      const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
      return { status: "invalid-receipt", acknowledged, remaining: state.entries.length,
        stoppedAtCommandId: entry.commandId };
    }
    if (receipt.outcome === "conflict" || receipt.outcome === "rejected") {
      if (typeof receipt.reason !== "string" || !receipt.reason.trim()) {
        const lostLease = await mutateWithLease(input.outbox, input.accountScope, input.attemptId, entry.commandId,
          leaseOwner, acknowledged, () => input.outbox.markRetry(input.accountScope, input.attemptId, entry.commandId,
            "Server conflict receipt did not include a valid reason.", leaseOwner));
        if (lostLease) return lostLease;
        const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
        return { status: "invalid-receipt", acknowledged, remaining: state.entries.length,
          stoppedAtCommandId: entry.commandId };
      }
      const lostLease = await mutateWithLease(input.outbox, input.accountScope, input.attemptId, entry.commandId,
        leaseOwner, acknowledged, () => input.outbox.markConflict(input.accountScope, input.attemptId, entry.commandId, receipt.reason, leaseOwner));
      if (lostLease) return lostLease;
      const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
      return { status: "blocked", acknowledged, remaining: state.entries.length,
        stoppedAtCommandId: entry.commandId };
    }
    if ((receipt.outcome !== "applied" && receipt.outcome !== "already-applied") ||
        !Number.isSafeInteger(receipt.acknowledgedRevision) ||
        receipt.acknowledgedRevision !== entry.expectedRevision + 1 ||
        !isCanonicalUtc(receipt.serverAt)) {
      const lostLease = await mutateWithLease(input.outbox, input.accountScope, input.attemptId, entry.commandId,
        leaseOwner, acknowledged, () => input.outbox.markRetry(input.accountScope, input.attemptId, entry.commandId,
          "Server receipt revision or timestamp is invalid.", leaseOwner));
      if (lostLease) return lostLease;
      const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
      return { status: "invalid-receipt", acknowledged, remaining: state.entries.length,
        stoppedAtCommandId: entry.commandId };
    }
    // A false result means another tab already removed this same acknowledged
    // command after validating its own server receipt.
    try {
      await input.outbox.acknowledge(input.accountScope, input.attemptId, entry.commandId, receipt.acknowledgedRevision, leaseOwner);
    } catch (error) {
      // A slow request may outlive its local lease. If another tab reclaimed
      // the head, keep it queued and let that owner finish the idempotent retry.
      const lostLease = await leaseLostResult(input.outbox, input.accountScope, input.attemptId,
        entry.commandId, leaseOwner, acknowledged);
      if (lostLease) return lostLease;
      throw error;
    }
    acknowledged += 1;
  }
  const state = await input.outbox.snapshot(input.accountScope, input.attemptId);
  return { status: state.entries.length ? "limit-reached" : "flushed", acknowledged,
    remaining: state.entries.length, stoppedAtCommandId: state.entries[0]?.commandId ?? null };
}
function isCanonicalUtc(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}


async function leaseLostResult(
  outbox: AssessmentAttemptOutbox,
  accountScope: string,
  attemptId: string,
  commandId: string,
  leaseOwner: string,
  acknowledged: number,
): Promise<AssessmentOutboxFlushResult | null> {
  const state = await outbox.snapshot(accountScope, attemptId);
  const current = state.entries.find((entry) => entry.commandId === commandId);
  if (current?.status === "pending" && current.leaseOwner && current.leaseOwner !== leaseOwner) {
    return {
      status: "busy",
      acknowledged,
      remaining: state.entries.length,
      stoppedAtCommandId: commandId,
    };
  }
  return null;
}


async function mutateWithLease(
  outbox: AssessmentAttemptOutbox,
  accountScope: string,
  attemptId: string,
  commandId: string,
  leaseOwner: string,
  acknowledged: number,
  mutation: () => Promise<unknown>,
): Promise<AssessmentOutboxFlushResult | null> {
  try {
    const changed = await mutation();
    if (changed === false) {
      const lostLease = await leaseLostResult(outbox, accountScope, attemptId, commandId, leaseOwner, acknowledged);
      if (lostLease) return lostLease;
    }
    return null;
  } catch (error) {
    const lostLease = await leaseLostResult(outbox, accountScope, attemptId, commandId, leaseOwner, acknowledged);
    if (lostLease) return lostLease;
    throw error;
  }
}