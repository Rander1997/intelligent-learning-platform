import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/curriculum-question-engine.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const url = "data:text/javascript;base64," + Buffer.from(output).toString("base64");
const engine = await import(url);

const citation = {
  sourceId: "iraq-english-student-2026",
  sourceTitle: "كتاب الطالب",
  pageNumber: 14,
  extractionMethod: "native",
  bookRole: "student",
  edition: "2026",
};
const ocrCitation = { ...citation, extractionMethod: "ocr", ocrConfidence: 0.55 };


