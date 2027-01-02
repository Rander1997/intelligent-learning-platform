// Decides what to do with one handwritten page when syncing public/notebook-editor.html notebooks.

export type InkBase = { revision: number; hash: string };
export type InkPlan =
  | { action: "none" | "push" | "pull" }
  | { action: "merge"; items: unknown[] };

export function stableInk(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableInk).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).filter((key) => record[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stableInk(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Short fingerprint (FNV-1a plus length) used to notice local edits since the last sync. */
export function inkHash(items: unknown[]): string {
  const text = stableInk(items);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `${(hash >>> 0).toString(16)}:${text.length}`;
}

export function planInkPage(
  local: unknown[],
  remote: { items: unknown[]; revision: number } | undefined,
  base: InkBase | undefined,
): InkPlan {
  if (!remote) return { action: local.length || base ? "push" : "none" };
  if (stableInk(local) === stableInk(remote.items)) return { action: "none" };
  const localChanged = base ? inkHash(local) !== base.hash : local.length > 0;
  const remoteChanged = base ? remote.revision !== base.revision : true;
  if (!localChanged) return { action: "pull" };
  if (!remoteChanged) return { action: "push" };
  // Both devices wrote on this page: keep everything from both, never drop ink.
  const seen = new Set(local.map(stableInk));
  return { action: "merge", items: [...local, ...remote.items.filter((item) => !seen.has(stableInk(item)))] };
}

export const INK_PREFIX = "ink:";
export const inkRecordId = (key: string, page: number) => `${INK_PREFIX}${key}:${page}`;

export function parseInkRecordId(id: string): { key: string; page: number } | null {
  const match = /^ink:(.+):(0|[1-9]\d{0,4})$/.exec(id);
  return match ? { key: match[1], page: Number(match[2]) } : null;
}
