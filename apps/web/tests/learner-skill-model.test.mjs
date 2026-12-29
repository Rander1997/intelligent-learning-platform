import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/learner-skill-model.ts", import.meta.url));
const now = Date.parse("2026-12-27T12:00:00.000Z");
const attempt = (id, daysAgo, overrides = {}) => ({
  id, skillId: "fractions", lessonId: "math-unit-1", sourceBlockIds: ["lesson-block-1"],
  occurredAt: new Date(now - daysAgo * 86400000).toISOString(),
  outcome: "correct", assistance: "none", mode: "retrieval", ...overrides,
});
const evidence = attempts => ({ schemaVersion: "rander-skill-evidence/1.0", learnerId: "learner-1", skillId: "fractions", attempts });

test("no evidence does not fabricate mastery", () => {
  const r = engine.assessLearnerSkill(evidence([]), { now });
  assert.equal(r.level, "not-started"); assert.equal(r.masteryEstimate, 0); assert.equal(r.nextReviewAt, null);
});
test("invalid injected clock fails closed without falling back to wall-clock time", () => {
  const r = engine.assessLearnerSkill(evidence([attempt("a1", 1)]), { now: "not-a-date" });
  assert.equal(r.level, "not-started");
  assert.equal(r.attemptCount, 0);
  assert.ok(r.issues.some(issue => issue.code === "invalid-input"));
});
test("assisted responses are discounted and cannot prove mastery alone", () => {
  const r = engine.assessLearnerSkill(evidence(Array.from({length:8}, (_,i) => attempt("a"+i, 10-i, {assistance:"solution",mode:"practice"}))), {now});
  assert.notEqual(r.level, "mastered"); assert.equal(r.independentAttemptCount, 0); assert.equal(r.assistedAttemptCount, 8);
});
test("mastery requires independent spaced retrieval and transfer evidence", () => {
  const r = engine.assessLearnerSkill(evidence([attempt("a1",40),attempt("a2",30),attempt("a3",21),attempt("a4",14),attempt("a5",1,{mode:"transfer",sourceBlockIds:["lesson-block-2"]})]), {now});
  assert.equal(r.level, "mastered"); assert.equal(r.delayedRetrievalCount, 4); assert.equal(r.transferAttemptCount, 1); assert.equal(r.diverseTransferCount, 1);
});
test("same-source transfer does not independently prove transfer mastery", () => {
  const r = engine.assessLearnerSkill(evidence([
    attempt("a1",40),attempt("a2",30),attempt("a3",21),attempt("a4",14),
    attempt("a5",1,{mode:"transfer",sourceBlockIds:["lesson-block-1"]}),
  ]), {now});
  assert.notEqual(r.level,"mastered");
  assert.equal(r.transferAttemptCount,1);
  assert.equal(r.diverseTransferCount,0);
  assert.ok(r.warnings.some(x=>x.includes("كتل المصدر نفسها")));
});
test("clustered retrieval attempts do not count as spaced retrieval", () => {
  const attempts=[attempt("a1",10),attempt("a2",9),attempt("a3",8,{mode:"practice"}),attempt("a4",7,{mode:"practice"}),attempt("a5",1,{mode:"transfer"})];
  const r=engine.assessLearnerSkill(evidence(attempts),{now});
  assert.notEqual(r.level,"mastered");
  assert.equal(r.delayedRetrievalCount,0);
});
test("recent independent failure prioritizes reteaching", () => {
  const r = engine.assessLearnerSkill(evidence([attempt("a1",30),attempt("a2",20),attempt("a3",10),attempt("a4",1,{outcome:"incorrect",mode:"practice"})]), {now});
  assert.equal(r.level, "needs-review"); assert.equal(engine.recommendLearnerNextAction(r,["lesson-block-1"],{now}).action,"reteach");
});
test("duplicate, future, mismatched and source-less attempts are excluded", () => {
  const r = engine.assessLearnerSkill(evidence([attempt("same",2),attempt("same",1),attempt("future",-1),attempt("wrong",2,{skillId:"algebra"}),attempt("empty",2,{sourceBlockIds:[]})]),{now});
  assert.equal(r.attemptCount,1); assert.ok(r.issues.some(x=>x.code==="duplicate-attempt"));
  assert.ok(r.issues.some(x=>x.code==="future-attempt")); assert.ok(r.issues.some(x=>x.code==="attempt-skill-mismatch"));
  assert.ok(r.issues.some(x=>x.code==="invalid-attempt"));
});
test("misconception labels are aggregated, not generated", () => {
  const r=engine.assessLearnerSkill(evidence([attempt("a1",5,{outcome:"incorrect",misconceptionCodes:["sign-error","sign-error"]}),attempt("a2",2,{outcome:"partially-correct",misconceptionCodes:["sign-error"]})]),{now,approvedMisconceptionCodes:["sign-error"]});
  assert.deepEqual(r.misconceptionSignals,[{code:"sign-error",occurrences:2,evidenceAttemptIds:["a1","a2"],evidenceItemIds:["attempt:a1","attempt:a2"],sourceBlockIds:["lesson-block-1"],lastSeenAt:new Date(now-2*86400000).toISOString(),status:"repeated-pattern"}]);
});
test("unapproved misconception codes are ignored and reported", () => {
  const r=engine.assessLearnerSkill(evidence([attempt("a1",2,{outcome:"incorrect",misconceptionCodes:["unreviewed-label"]})]),{now,approvedMisconceptionCodes:[]});
  assert.deepEqual(r.misconceptionSignals,[]);
  assert.ok(r.issues.some(issue=>issue.code==="unapproved-misconception-code"));
});
test("a single confidence mismatch does not trigger a learner warning", () => {
  const high=engine.assessLearnerSkill(evidence([attempt("a1",2,{outcome:"incorrect",selfConfidence:.95})]),{now});
  assert.ok(!high.warnings.some(x=>x.includes("اختلاف الثقة")));
});
test("repeated independent confidence mismatches invite reflection without changing correctness", () => {
  const high=engine.assessLearnerSkill(evidence([attempt("a1",4,{outcome:"incorrect",selfConfidence:.95}),attempt("a2",2,{outcome:"incorrect",selfConfidence:.9})]),{now});
  const low=engine.assessLearnerSkill(evidence([attempt("a1",4,{outcome:"incorrect",selfConfidence:.1}),attempt("a2",2,{outcome:"incorrect",selfConfidence:.1})]),{now});
  assert.ok(high.warnings.some(x=>x.includes("تكرر اختلاف الثقة")));
  assert.equal(high.masteryEstimate,low.masteryEstimate);
});
test("assisted confidence mismatches do not trigger calibration warnings", () => {
  const r=engine.assessLearnerSkill(evidence([attempt("a1",4,{outcome:"incorrect",assistance:"hint",selfConfidence:.95}),attempt("a2",2,{outcome:"incorrect",assistance:"solution",selfConfidence:.9})]),{now});
  assert.ok(!r.warnings.some(x=>x.includes("تكرر اختلاف الثقة")));
});
test("recommendation order is deterministic", () => {
  const r=engine.assessLearnerSkill(evidence([attempt("a1",1)]),{now});
  const a=engine.recommendLearnerNextAction(r,["lesson-block-1"],{now});
  const b={...a,skillId:"biology-cell",priority:a.priority+1};
  assert.equal(engine.rankLearnerRecommendations([a,b])[0].skillId,"biology-cell");
});


test("repeated approved misconception signals trigger targeted source review", () => {
  const attempts = [
    attempt("m1", 3, { outcome: "incorrect", misconceptionCodes: ["sign-error"] }),
    attempt("m2", 2, { outcome: "incorrect", misconceptionCodes: ["sign-error"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  const recommendation = engine.recommendLearnerNextAction(assessment, ["lesson-block-1"], { now });
  assert.equal(recommendation.action, "targeted-misconception-review");
  assert.equal(recommendation.misconceptionCode, "sign-error");
  assert.deepEqual(recommendation.sourceBlockIds, ["lesson-block-1"]);
});

test("unapproved or single misconception signals do not override normal next steps", () => {
  const one = attempt("m1", 3, { outcome: "incorrect", misconceptionCodes: ["unverified-code"] });
  const assessment = engine.assessLearnerSkill(evidence([one]), { now, approvedMisconceptionCodes: [] });
  const recommendation = engine.recommendLearnerNextAction(assessment, ["lesson-block-1"], { now });
  assert.notEqual(recommendation.action, "targeted-misconception-review");
  assert.equal(recommendation.misconceptionCode, undefined);
});


test("misconception signals count once per incorrect attempt, not duplicate tags", () => {
  const attempts = [
    attempt("m1", 3, { outcome: "incorrect", misconceptionCodes: ["sign-error", "sign-error", "sign-error"] }),
    attempt("m2", 2, { outcome: "partially-correct", misconceptionCodes: ["sign-error"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  assert.deepEqual(assessment.misconceptionSignals, [{ code: "sign-error", occurrences: 2, evidenceAttemptIds: ["m1", "m2"], evidenceItemIds: ["attempt:m1", "attempt:m2"], sourceBlockIds: ["lesson-block-1"], lastSeenAt: new Date(now-2*86400000).toISOString(), status: "repeated-pattern" }]);
});

test("correct attempts cannot inflate a misconception signal", () => {
  const attempts = [
    attempt("m1", 3, { outcome: "incorrect", misconceptionCodes: ["sign-error"] }),
    attempt("m2", 2, { outcome: "correct", misconceptionCodes: ["sign-error"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  assert.deepEqual(assessment.misconceptionSignals, [{ code: "sign-error", occurrences: 1, evidenceAttemptIds: ["m1"], evidenceItemIds: ["attempt:m1"], sourceBlockIds: ["lesson-block-1"], lastSeenAt: new Date(now-3*86400000).toISOString(), status: "single-observation" }]);
});

test("misconception remediation points to the exact source blocks that produced the signal", () => {
  const attempts = [
    attempt("m1", 5, { outcome: "incorrect", misconceptionCodes: ["sign-error"], sourceBlockIds: ["page-12"] }),
    attempt("m2", 2, { outcome: "partially-correct", misconceptionCodes: ["sign-error"], sourceBlockIds: ["page-14"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  const recommendation = engine.recommendLearnerNextAction(assessment, ["whole-lesson"], { now });
  assert.deepEqual(assessment.misconceptionSignals[0].sourceBlockIds, ["page-12", "page-14"]);
  assert.equal(assessment.misconceptionSignals[0].lastSeenAt, new Date(now-2*86400000).toISOString());
  assert.deepEqual(recommendation.sourceBlockIds, ["page-12", "page-14"]);
});

test("repeating the same assessment item cannot confirm a repeated misconception", () => {
  const attempts = [
    attempt("m1", 5, { outcome: "incorrect", assessmentItemId: "question-7", misconceptionCodes: ["sign-error"], sourceBlockIds: ["page-12"] }),
    attempt("m2", 2, { outcome: "incorrect", assessmentItemId: "question-7", misconceptionCodes: ["sign-error"], sourceBlockIds: ["page-12"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  assert.deepEqual(assessment.misconceptionSignals, [{
    code: "sign-error", occurrences: 1, evidenceAttemptIds: ["m1"], evidenceItemIds: ["question-7"],
    sourceBlockIds: ["page-12"], lastSeenAt: new Date(now-5*86400000).toISOString(), status: "single-observation",
  }]);
  assert.notEqual(engine.recommendLearnerNextAction(assessment, ["page-12"], { now }).action, "targeted-misconception-review");
});

test("assisted errors cannot independently confirm a misconception", () => {
  const attempts = [
    attempt("m1", 5, { outcome: "incorrect", assistance: "none", misconceptionCodes: ["sign-error"] }),
    attempt("m2", 2, { outcome: "incorrect", assistance: "hint", misconceptionCodes: ["sign-error"] }),
    attempt("m3", 1, { outcome: "partially-correct", assistance: "solution", misconceptionCodes: ["sign-error"] }),
  ];
  const assessment = engine.assessLearnerSkill(evidence(attempts), { now, approvedMisconceptionCodes: ["sign-error"] });
  assert.deepEqual(assessment.misconceptionSignals, [{
    code: "sign-error", occurrences: 1, evidenceAttemptIds: ["m1"], evidenceItemIds: ["attempt:m1"], sourceBlockIds: ["lesson-block-1"],
    lastSeenAt: new Date(now-5*86400000).toISOString(), status: "single-observation",
  }]);
  const recommendation = engine.recommendLearnerNextAction(assessment, ["lesson-block-1"], { now });
  assert.notEqual(recommendation.action, "targeted-misconception-review");
});
