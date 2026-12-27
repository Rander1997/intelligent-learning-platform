import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/presentation-engine.ts", import.meta.url));
const pages = [{ sourceId: "student-book", pageNumber: 12, text: "Green plants make food through photosynthesis." }];
const scope = { subjectId: "science", curriculumId: "iq", gradeId: "g7", textbookEditionId: "2026", lessonId: "photosynthesis" };

function scene() {
  return {
    schemaVersion: "presentation-scene/1.0",
    id: "scene-1",
    order: 0,
    type: "diagram",
    status: "approved",
    scope: { ...scope },
    title: "Photosynthesis",
    body: "Green plants make food through photosynthesis.",
    bodyEvidenceIds: ["ev-1"],
    objectiveIds: ["obj-1"],
    evidence: [{ id: "ev-1", sourceId: "student-book", pageNumber: 12, quote: "Green plants make food through photosynthesis." }],
    elements: [
      { id: "plant", role: "shape", accessibleText: "Plant shape", evidenceIds: ["ev-1"] },
      { id: "label", role: "label", text: "Green plant", accessibleText: "Label: Green plant", evidenceIds: ["ev-1"] },
    ],
    transitions: [],
    fallback: { mode: "static", description: "A static labelled plant diagram." },
    accessibility: { reducedMotionSupported: true, pauseSupported: true, captionsAvailable: true },
  };
}

test("accepts a structurally complete source-grounded static scene", () => {
  assert.equal(engine.validatePresentationScene(scene(), scope, pages), true);
  assert.deepEqual(engine.getPresentationApprovalBlockers(scene(), scope, pages), []);
});

test("rejects scenes from another lesson, edition, grade, or subject", () => {
  for (const key of ["subjectId", "curriculumId", "gradeId", "textbookEditionId", "lessonId"]) {
    const value = scene();
    value.scope[key] = "other";
    assert.ok(engine.inspectPresentationScene(value, scope, pages).some((issue) => issue.code === "scope-mismatch"));
  }
});

test("requires source evidence for explanation text and every meaningful visual element", () => {
  const value = scene();
  value.bodyEvidenceIds = [];
  value.elements[1].evidenceIds = [];
  const issues = engine.inspectPresentationScene(value, scope);
  assert.ok(issues.some((issue) => issue.code === "missing-evidence"));
});

test("rejects fabricated quotations even when an evidence record is present", () => {
  const value = scene();
  value.evidence[0].quote = "A fabricated sentence not found in the approved page.";
  assert.ok(engine.inspectPresentationScene(value, scope, pages).some((issue) => issue.code === "evidence-not-verbatim"));
});

test("rejects unknown evidence IDs and broken element references", () => {
  const value = scene();
  value.elements[0].evidenceIds = ["missing"];
  value.transitions.push({ id: "move-1", fromElementId: "missing", toElementId: "plant", kind: "move", durationMs: 300, evidenceIds: ["ev-1"] });
  const issues = engine.inspectPresentationScene(value, scope);
  assert.ok(issues.some((issue) => issue.code === "unknown-evidence"));
  assert.ok(issues.some((issue) => issue.code === "invalid-element-reference"));
});

test("requires accessible descriptions and motion controls for animated scenes", () => {
  const value = scene();
  value.transitions.push({ id: "reveal-1", fromElementId: "plant", toElementId: "label", kind: "reveal", durationMs: 300, evidenceIds: ["ev-1"] });
  value.accessibility.pauseSupported = false;
  assert.ok(engine.inspectPresentationScene(value, scope).some((issue) => issue.code === "motion-accessibility"));
  value.elements[0].accessibleText = "";
  assert.ok(engine.inspectPresentationScene(value, scope).some((issue) => issue.code === "invalid-scene"));
});

test("requires evidence for narration and a usable static fallback", () => {
  const value = scene();
  value.narration = { text: "Unsupported narration", language: "en", evidenceIds: [] };
  value.fallback.description = "";
  const issues = engine.inspectPresentationScene(value, scope);
  assert.ok(issues.some((issue) => issue.code === "narration-without-evidence"));
  assert.ok(issues.some((issue) => issue.code === "invalid-scene" || issue.code === "missing-static-fallback"));
});

test("approval blockers keep draft scenes out of official delivery", () => {
  const value = scene();
  value.status = "draft";
  assert.ok(engine.getPresentationApprovalBlockers(value, scope, pages).some((issue) => issue.code === "unapproved-scene"));
});

test("normalizes Arabic diacritics, tatweel, and whitespace in evidence text", () => {
  assert.equal(engine.normalizePresentationEvidence("الـعِلْم  مفيد"), engine.normalizePresentationEvidence("العلم مفيد"));
});
