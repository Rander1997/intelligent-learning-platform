import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const input = await loadTypeScriptModule(new URL("../src/lib/drawing-input.ts", import.meta.url));

test("collects coalesced pointer samples in canvas-local coordinates", () => {
  const points = input.collectPointerPoints({
    clientX: 20, clientY: 30,
    getCoalescedEvents: () => [{ clientX: 12, clientY: 24 }, { clientX: 20, clientY: 30 }],
  }, { left: 10, top: 20 });
  assert.deepEqual(points, [{ x: 2, y: 4 }, { x: 10, y: 10 }]);
});

test("falls back to the parent event when coalesced samples are empty or throw", () => {
  assert.deepEqual(input.collectPointerPoints({
    clientX: 15, clientY: 25, getCoalescedEvents: () => [],
  }, { left: 10, top: 20 }), [{ x: 5, y: 5 }]);
  assert.deepEqual(input.collectPointerPoints({
    clientX: 15, clientY: 25, getCoalescedEvents: () => { throw new Error("unavailable"); },
  }, { left: 10, top: 20 }), [{ x: 5, y: 5 }]);
});

test("drops non-finite pointer coordinates", () => {
  const points = input.collectPointerPoints({
    clientX: 1, clientY: 2,
    getCoalescedEvents: () => [
      { clientX: 1, clientY: 2 },
      { clientX: Number.NaN, clientY: 4 },
      { clientX: 3, clientY: Number.POSITIVE_INFINITY },
      { clientX: 5, clientY: 6 },
    ],
  }, { left: 0, top: 0 });
  assert.deepEqual(points, [{ x: 1, y: 2 }, { x: 5, y: 6 }]);
});

test("live segment renderer continues from the last drawn point", () => {
  const calls = [];
  const context = {
    beginPath: () => calls.push(["begin"]),
    moveTo: (x, y) => calls.push(["move", x, y]),
    lineTo: (x, y) => calls.push(["line", x, y]),
    stroke: () => calls.push(["stroke"]),
    arc: (...args) => calls.push(["arc", ...args]),
    fill: () => calls.push(["fill"]),
  };
  const last = input.drawLiveStrokeSamples(context, { x: 1, y: 2 }, [{ x: 3, y: 4 }, { x: 5, y: 6 }]);
  assert.deepEqual(last, { x: 5, y: 6 });
  assert.deepEqual(calls, [["begin"], ["move", 1, 2], ["line", 3, 4], ["line", 5, 6], ["stroke"]]);
});

test("live segment renderer draws a visible tap", () => {
  const calls = [];
  const context = {
    beginPath: () => calls.push("begin"),
    moveTo: () => calls.push("move"),
    lineTo: () => calls.push("line"),
    stroke: () => calls.push("stroke"),
    arc: () => calls.push("arc"),
    fill: () => calls.push("fill"),
  };
  input.drawLiveStrokeSamples(context, null, [{ x: 7, y: 9 }]);
  assert.deepEqual(calls, ["begin", "move", "arc", "fill"]);
});
