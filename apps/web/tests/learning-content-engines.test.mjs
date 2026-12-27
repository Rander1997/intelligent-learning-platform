import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const learning = await loadTypeScriptModule(new URL("../src/lib/learning-content.ts", import.meta.url));

test("shared explanation and practice capabilities do not misclassify every subject as language learning", () => {
  assert.deepEqual(
    learning.getSubjectEngineProfiles(["explanation", "practice"]).map((profile) => profile.id),
    ["general-learning"],
  );
});

test("selects the language engine from language-specific capabilities", () => {
  assert.deepEqual(
    learning.getSubjectEngineProfiles(["explanation", "vocabulary", "grammar"]).map((profile) => profile.id),
    ["language-learning"],
  );
});

test("selects the mathematical engine from formula and calculation capabilities", () => {
  assert.deepEqual(
    learning.getSubjectEngineProfiles(["explanation", "formulas", "calculations"]).map((profile) => profile.id),
    ["mathematical-reasoning"],
  );
});

test("selects the experimental-science engine from laboratory and classification capabilities", () => {
  assert.deepEqual(
    learning.getSubjectEngineProfiles(["explanation", "experiments", "lab-safety"]).map((profile) => profile.id),
    ["experimental-sciences"],
  );
});

test("selects the humanities engine from history, geography and source-analysis capabilities", () => {
  assert.deepEqual(
    learning.getSubjectEngineProfiles(["explanation", "timelines", "maps", "source-analysis"]).map((profile) => profile.id),
    ["humanities"],
  );
});

test("retains tied specialist engines for genuinely interdisciplinary lessons", () => {
  const profiles = learning.getSubjectEngineProfiles(["explanation", "writing", "research"]);
  assert.ok(profiles.some((profile) => profile.id === "language-learning"));
  assert.ok(profiles.some((profile) => profile.id === "humanities"));
  assert.equal(learning.getSubjectEngineProfile(["explanation", "writing", "research"]).id, profiles[0].id);
});
