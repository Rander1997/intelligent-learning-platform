export function normalizeToolOrder<T extends string>(stored: unknown, defaults: readonly T[]): T[] {
  const allowed = new Set<T>(defaults);
  const seen = new Set<T>();
  const ordered: T[] = [];

  if (Array.isArray(stored)) {
    for (const value of stored) {
      if (typeof value !== "string" || !allowed.has(value as T) || seen.has(value as T)) continue;
      seen.add(value as T);
      ordered.push(value as T);
    }
  }

  for (const value of defaults) {
    if (!seen.has(value)) ordered.push(value);
  }

  return ordered;
}
