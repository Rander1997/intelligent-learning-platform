import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const ledgerModule = await loadTypeScriptModule(new URL("../src/lib/learner-evidence-ledger.ts", import.meta.url));
const empty = {schemaVersion:"rander-evidence-ledger/1.0",learnerId:"student-1",events:[]};
const event = (overrides={}) => ({id:"event-1",skillId:"fractions",lessonId:"lesson-1",sourceBlockIds:["block-1"],occurredAt:"2026-12-20T10:00:00.000Z",outcome:"correct",assistance:"none",mode:"retrieval",...overrides});
test("appends a valid event without mutating the prior snapshot",()=>{
 const r=ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(r.accepted,true); assert.equal(r.duplicate,false); assert.equal(empty.events.length,0); assert.equal(r.ledger.events.length,1);
});
test("treats an exact replay as idempotent",()=>{
 const first=ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2026-12-27T10:00:00.000Z"});
 const replay=ledgerModule.appendLearnerEvidenceEvent(first.ledger,event(),{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(replay.accepted,true); assert.equal(replay.duplicate,true); assert.equal(replay.ledger.events.length,1);
});
test("allows an exact replay even when the ledger is at capacity",()=>{
 const first=ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2026-12-27T10:00:00.000Z",maxEvents:1});
 const replay=ledgerModule.appendLearnerEvidenceEvent(first.ledger,event(),{now:"2026-12-27T10:00:00.000Z",maxEvents:1});
 assert.equal(replay.accepted,true); assert.equal(replay.duplicate,true);
});
test("rejects a reused event ID with altered content",()=>{
 const first=ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2026-12-27T10:00:00.000Z"});
 const conflict=ledgerModule.appendLearnerEvidenceEvent(first.ledger,event({outcome:"incorrect"}),{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(conflict.accepted,false); assert.equal(conflict.issue.code,"event-identity-conflict");
});
test("rejects future events and malformed evidence references",()=>{
 assert.equal(ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2020-01-01T00:00:00.000Z"}).issue.code,"future-event");
 assert.equal(ledgerModule.appendLearnerEvidenceEvent(empty,event({sourceBlockIds:[]}),{now:"2026-12-27T10:00:00.000Z"}).issue.code,"invalid-event");
});
test("rejects malformed stored events before idempotency comparison",()=>{
 const corrupt={...empty,events:[{id:"event-1",skillId:"fractions",sourceBlockIds:null}]};
 const r=ledgerModule.appendLearnerEvidenceEvent(corrupt,event(),{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(r.accepted,false); assert.equal(r.issue.code,"invalid-ledger");
});
test("orders events chronologically and applies an explicit ledger limit",()=>{
 const later=ledgerModule.appendLearnerEvidenceEvent(empty,event({id:"later",occurredAt:"2026-12-21T10:00:00.000Z"}),{now:"2026-12-27T10:00:00.000Z"});
 const earlier=ledgerModule.appendLearnerEvidenceEvent(later.ledger,event({id:"earlier",occurredAt:"2026-12-19T10:00:00.000Z"}),{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(earlier.ledger.events[0].id,"earlier");
 assert.equal(ledgerModule.appendLearnerEvidenceEvent(empty,event(),{now:"2026-12-27T10:00:00.000Z",maxEvents:1}).accepted,true);
 assert.equal(ledgerModule.appendLearnerEvidenceEvent(later.ledger,event({id:"third"}),{now:"2026-12-27T10:00:00.000Z",maxEvents:1}).issue.code,"ledger-limit");
});

test("rejects stored events with invalid timestamps or enum values even when IDs and sources exist",()=>{
 const invalidTimestamp={...empty,events:[event({occurredAt:"not-a-date"})]};
 const invalidOutcome={...empty,events:[event({outcome:"unknown"})]};
 for (const corrupt of [invalidTimestamp,invalidOutcome]) {
  const r=ledgerModule.appendLearnerEvidenceEvent(corrupt,event({id:"new-event"}),{now:"2026-12-27T10:00:00.000Z"});
  assert.equal(r.accepted,false);
  assert.equal(r.issue.code,"invalid-ledger");
 }
});

test("assessment item identity is part of an event replay and cannot be changed",()=>{
 const original=event({assessmentItemId:"question-1"});
 const first=ledgerModule.appendLearnerEvidenceEvent(empty,original,{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(first.accepted,true);
 const replay=ledgerModule.appendLearnerEvidenceEvent(first.ledger,{...original,assessmentItemId:"question-2"},{now:"2026-12-27T10:00:00.000Z"});
 assert.equal(replay.accepted,false);
 assert.equal(replay.issue.code,"event-identity-conflict");
});
