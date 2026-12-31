import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/app/curriculum/lesson/page.tsx", import.meta.url), "utf8");

test("published lesson page accepts only safe curriculum-relative activity paths", () => {
  assert.match(page, /contentPath\.startsWith\("curricula\/books\/"\)/);
  assert.match(page, /contentPath\.endsWith\("\.json"\)/);
  assert.match(page, /contentPath\.includes\("\.\."\)/);
  assert.match(page, /contentPath\.includes\("\\\\"\)/);
});

test("published lesson page renders verified linked exercises and answers", () => {
  assert.match(page, /activityArtifacts/);
  assert.match(page, /تمارين مرتبطة من كتاب النشاط/);
  assert.match(page, /activity\.exercises\.map/);
  assert.match(page, /activity\.questions\.map/);
  assert.match(page, /relatedArtifact\?\.status !== "published"/);
});
