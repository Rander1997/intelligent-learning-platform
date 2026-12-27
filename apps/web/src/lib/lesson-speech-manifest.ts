import type { LearningBlock, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";

export type SpeechLineRole =
  | "lesson-content" | "instruction" | "correct-feedback" | "incorrect-feedback"
  | "hint" | "retry" | "completion";
export type SpeechLineInput = {
  contextKey: string;
  text: string;
  locale: string;
  voiceProfile: string;
  role: SpeechLineRole;
  sourceBlockId?: string;
};
export type SpeechAssetStatus = "pending" | "generated" | "reviewed" | "approved" | "stale" | "rejected";
export type SpeechAssetEntry = SpeechLineInput & {
  key: string;
  textHash: string;
  status: SpeechAssetStatus;
  audioAssetRef?: string;
  assetVersion: number;
};
export type SpeechAssetManifest = {
  schemaVersion: "rander-speech-manifest/1.0";
  lessonId: string;
  entries: SpeechAssetEntry[];
  staleEntries: SpeechAssetEntry[];
};
export type SpeechResolution =
  | { mode: "play-approved-asset"; key: string; audioAssetRef: string }
  | { mode: "text-fallback"; key: string; text: string; reason: "missing" | "not-approved" | "invalid-asset" };

const cleanText = (value: string) => value.normalize("NFKC").replace(/\s+/g, " ").trim();
/** FNV-1a is a stable content fingerprint, not a cryptographic integrity hash. */
function fingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function identityKey(input: SpeechLineInput, textHash: string): string {
  const identity = [input.contextKey, input.locale, input.voiceProfile, input.role, textHash].join("|");
  return "speech-" + fingerprint(identity) + fingerprint(identity + "|secondary");
}
function contextIdentity(input: SpeechLineInput): string {
  return [input.contextKey, input.locale, input.voiceProfile, input.role].join("|");
}
function makeEntry(input: SpeechLineInput, previous?: SpeechAssetEntry, previousContext?: SpeechAssetEntry): SpeechAssetEntry {
  const text = cleanText(input.text);
  const textHash = fingerprint(text);
  const key = identityKey(input, textHash);
  return previous && previous.textHash === textHash
    ? { ...input, text, key, textHash, status: previous.status, audioAssetRef: previous.audioAssetRef, assetVersion: previous.assetVersion }
    : { ...input, text, key, textHash, status: "pending", assetVersion: (previousContext?.assetVersion ?? previous?.assetVersion ?? 0) + 1 };
}
function push(lines: SpeechLineInput[], lesson: UniversalLesson, contextKey: string, text: unknown,
  role: SpeechLineRole, sourceBlockId?: string, locale = lesson.curriculum.language, voiceProfile = "default") {
  if (typeof text !== "string" || !cleanText(text)) return;
  lines.push({ contextKey, text: cleanText(text), locale, voiceProfile, role, ...(sourceBlockId ? { sourceBlockId } : {}) });
}
function collectBlockLines(block: LearningBlock, lesson: UniversalLesson, lines: SpeechLineInput[]) {
  const add = (field: string, value: unknown, index?: number) =>
    push(lines, lesson, ["lesson", lesson.id, "block", block.id, field, index ?? ""].join(":"), value,
      "lesson-content", block.id);
  switch (block.type) {
    case "explanation": add("title", block.title); add("body", block.body); break;
    case "vocabulary":
      add("term", block.term); add("meaning", block.meaning); add("pronunciation", block.pronunciation);
      block.examples?.forEach((value, index) => add("example", value, index)); break;
    case "formula":
      add("expression", block.expression);
      block.conditions?.forEach((value, index) => add("condition", value, index));
      block.variables?.forEach((value, index) => { add("variable-symbol", value.symbol, index); add("variable-meaning", value.meaning, index); add("variable-unit", value.unit, index); });
      break;
    case "worked-example":
      add("prompt", block.prompt);
      block.steps.forEach((value, index) => add("step", value, index));
      add("answer", block.answer); break;
    case "experiment":
      add("objective", block.objective);
      block.materials?.forEach((value, index) => add("material", value, index));
      block.procedure.forEach((value, index) => add("procedure", value, index));
      block.safety?.forEach((value, index) => add("safety", value, index));
      block.observations?.forEach((value, index) => add("observation", value, index)); break;
    case "timeline":
      block.events.forEach((value, index) => { add("event-title", value.title, index); add("event-date", value.date, index); add("event-description", value.description, index); }); break;
    case "map":
    case "diagram":
      add("title", block.title); add("description", block.description);
      block.labels?.forEach((value, index) => add("label", value, index)); break;
    case "table":
      block.columns.forEach((value, index) => add("column", value, index));
      block.rows.forEach((row, rowIndex) => row.forEach((value, columnIndex) => add("cell", value, rowIndex * 1000 + columnIndex))); break;
    case "exercise":
      add("prompt", block.prompt);
      block.choices?.forEach((value, index) => add("choice", value, index));
      break;
    case "media": add("caption", block.caption); break;
    case "source-analysis":
      add("source-text", block.sourceText); add("context", block.context);
      block.questions.forEach((value, index) => add("question", value, index)); break;
    case "custom":
      // Custom renderers must explicitly provide student-facing speech lines.
      break;
  }
}

/** Extracts learner-facing lesson text; answer keys are intentionally excluded. */
export function collectLessonSpeechLines(
  lesson: UniversalLesson,
  options: { locale?: string; voiceProfile?: string; interactionLines?: SpeechLineInput[] } = {},
): SpeechLineInput[] {
  if (!validateUniversalLesson(lesson)) throw new Error("لا يمكن استخراج النصوص الصوتية من درس غير صالح.");
  const locale = options.locale ?? lesson.curriculum.language;
  const voice = options.voiceProfile ?? "default";
  const lines: SpeechLineInput[] = [];
  push(lines, lesson, "lesson:" + lesson.id + ":title", lesson.title, "lesson-content", undefined, locale, voice);
  lesson.blocks.forEach((block) => {
    const collected: SpeechLineInput[] = [];
    collectBlockLines(block, lesson, collected);
    for (const line of collected) lines.push({ ...line, locale, voiceProfile: voice });
  });
  for (const line of options.interactionLines ?? []) {
    if (!line || typeof line.contextKey !== "string" || !line.contextKey.trim() ||
        typeof line.locale !== "string" || !line.locale.trim() ||
        typeof line.voiceProfile !== "string" || !line.voiceProfile.trim() ||
        !["lesson-content", "instruction", "correct-feedback", "incorrect-feedback", "hint", "retry", "completion"].includes(line.role)) continue;
    push(lines, lesson, line.contextKey, line.text, line.role, line.sourceBlockId, line.locale, line.voiceProfile);
  }
  const unique = new Map<string, SpeechLineInput>();
  for (const line of lines) {
    const key = [line.contextKey, line.locale, line.voiceProfile, line.role, cleanText(line.text)].join("|");
    if (!unique.has(key)) unique.set(key, line);
  }
  return [...unique.values()];
}

/** Reuses unchanged approved assets and marks changed/removed phrases stale. */
export function reconcileSpeechAssetManifest(
  lessonId: string,
  lines: SpeechLineInput[],
  previous?: SpeechAssetManifest,
): SpeechAssetManifest {
  const previousEntries = previous?.entries ?? [];
  const previousByKey = new Map(previousEntries.map((entry) => [entry.key, entry]));
  const previousByContext = new Map(previousEntries.map((entry) => [contextIdentity(entry), entry]));
  const nextEntries = lines.map((line) => {
    const textHash = fingerprint(cleanText(line.text));
    const candidate = makeEntry(line, previousByKey.get(identityKey(line, textHash)),
      previousByContext.get(contextIdentity(line)));
    return candidate;
  });
  const activeKeys = new Set(nextEntries.map((entry) => entry.key));
  const staleEntries = previousEntries.filter((entry) => !activeKeys.has(entry.key))
    .map((entry) => ({ ...entry, status: "stale" as const }));
  return { schemaVersion: "rander-speech-manifest/1.0", lessonId, entries: nextEntries, staleEntries };
}

/** Public runtime may play approved stored assets only; it never synthesizes audio. */
export function resolveReleasedSpeechAsset(
  manifest: SpeechAssetManifest,
  key: string,
): SpeechResolution {
  const entry = manifest.entries.find((candidate) => candidate.key === key);
  if (!entry) return { mode: "text-fallback", key, text: "", reason: "missing" };
  if (entry.status !== "approved") return { mode: "text-fallback", key, text: entry.text, reason: "not-approved" };
  if (!entry.audioAssetRef?.trim()) return { mode: "text-fallback", key, text: entry.text, reason: "invalid-asset" };
  return { mode: "play-approved-asset", key, audioAssetRef: entry.audioAssetRef };
}
