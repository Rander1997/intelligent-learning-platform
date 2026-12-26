import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const catalog = await loadTypeScriptModule(new URL("../src/lib/notes/subjects.ts", import.meta.url));

test("provides a separate, consistently identified notebook for each subject", () => {
  const ids = catalog.NOTEBOOK_SUBJECTS.map((subject) => subject.id);
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(catalog.NOTEBOOK_SUBJECTS.every((subject) => subject.icon && /^#[0-9a-f]{6}$/i.test(subject.color)));
  assert.deepEqual(catalog.NOTEBOOK_SUBJECTS.map(({ id, color }) => [id, color]), [
    ["mathematics", "#19C7B5"],
    ["physics", "#FF6B4A"],
    ["chemistry", "#C65BFF"],
    ["biology", "#55C94F"],
    ["english", "#4D7CFF"],
    ["arabic", "#F0B429"],
  ]);
});

test("restores saved notebook labels while retaining trusted subject identity", () => {
  const saved = [{ id: "physics", name: "الفيزياء المتقدمة", description: "دفتر مخصص", color: "#123456", icon: "unexpected" }];
  const result = catalog.normalizeNotebookSubjects(saved);
  const physics = result.find((subject) => subject.id === "physics");
  assert.equal(physics.name, "الفيزياء المتقدمة");
  assert.equal(physics.description, "دفتر مخصص");
  assert.equal(physics.color, "#123456");
  assert.equal(physics.icon, "physics");
  assert.equal(result.length, catalog.NOTEBOOK_SUBJECTS.length);
});

test("rejects unsafe metadata and falls back to the canonical subject values", () => {
  const result = catalog.normalizeNotebookSubjects([{ id: "physics", name: " ", description: "x".repeat(500), color: "url(javascript:alert(1))" }]);
  const physics = result.find((subject) => subject.id === "physics");
  assert.equal(physics.name, "الفيزياء");
  assert.equal(physics.color, "#FF6B4A");
  assert.equal(physics.description.length, 120);
});
