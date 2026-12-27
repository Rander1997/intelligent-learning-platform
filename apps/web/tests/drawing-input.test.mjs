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

test("eraser preview composites committed ink then cuts the full active path", () => {
  const calls = [];
  const context = {
    clearRect: (...args) => calls.push(["clear", ...args]),
    drawImage: (...args) => calls.push(["image", ...args]),
    save: () => calls.push(["save"]),
    restore: () => calls.push(["restore"]),
    beginPath: () => calls.push(["begin"]),
    moveTo: (...args) => calls.push(["move", ...args]),
    lineTo: (...args) => calls.push(["line", ...args]),
    stroke: () => calls.push(["stroke"]),
    arc: (...args) => calls.push(["arc", ...args]),
    setLineDash: (...args) => calls.push(["dash", ...args]),
    globalCompositeOperation: "source-over",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
  };
  const base = { width: 400, height: 300 };
  input.drawEraserPreview(context, base, [{ x: 2, y: 3 }, { x: 8, y: 9 }], 22, 200, 150);
  assert.deepEqual(calls.slice(0, 2), [["clear", 0, 0, 200, 150], ["image", base, 0, 0, 200, 150]]);
  assert.equal(context.globalCompositeOperation, "source-over");
  assert.ok(calls.some((call) => call[0] === "line" && call[1] === 8 && call[2] === 9));
  assert.ok(calls.some((call) => call[0] === "dash" && call[1][0] === 3));
});


test("touch policy can reject finger contacts without blocking pen or mouse", () => {
  assert.equal(input.shouldAcceptDrawingPointer("touch", true), false);
  assert.equal(input.shouldAcceptDrawingPointer("pen", true), true);
  assert.equal(input.shouldAcceptDrawingPointer("mouse", true), true);
  assert.equal(input.shouldAcceptDrawingPointer("touch", false), true);
});


test("only the initiating pointer can continue, cancel, or finish a drawing gesture", () => {
  assert.equal(input.isActiveDrawingPointer(7, 7), true);
  assert.equal(input.isActiveDrawingPointer(7, 8), false);
  assert.equal(input.isActiveDrawingPointer(null, 7), false);
});


test("collects normalized pen pressure and clamps invalid/out-of-range values", () => {
  const points = input.collectPointerPoints({
    clientX: 10, clientY: 20, pressure: 0.4,
    getCoalescedEvents: () => [
      { clientX: 10, clientY: 20, pressure: 0.4 },
      { clientX: 12, clientY: 24, pressure: 1.4 },
      { clientX: 14, clientY: 28, pressure: 0 },
    ],
  }, { left: 0, top: 0 });
  assert.deepEqual(points, [
    { x: 10, y: 20, pressure: 0.4 },
    { x: 12, y: 24, pressure: 1 },
    { x: 14, y: 28 },
  ]);
});

test("pressure width is bounded and neutral pressure preserves base width", () => {
  assert.equal(input.getPressureAdjustedWidth(4, 0.5), 4);
  assert.equal(input.getPressureAdjustedWidth(4, 0), 2.2);
  assert.ok(Math.abs(input.getPressureAdjustedWidth(4, 1) - 5.8) < 1e-9);
  assert.equal(input.getPressureAdjustedWidth(4), 4);
  assert.ok(Math.abs(input.getPressureAdjustedWidth(4, 3) - 5.8) < 1e-9);
});

test("pressure live renderer applies widths per segment and keeps the endpoint", () => {
  const calls = [];
  const context = {
    lineWidth: 1,
    beginPath: () => calls.push(["begin"]),
    moveTo: (...args) => calls.push(["move", ...args]),
    lineTo: (...args) => calls.push(["line", ...args]),
    stroke: () => calls.push(["stroke"]),
    arc: (...args) => calls.push(["arc", ...args]),
    fill: () => calls.push(["fill"]),
  };
  const last = input.drawPressureStrokeSamples(context, null, [
    { x: 0, y: 0, pressure: 0 },
    { x: 10, y: 0, pressure: 1 },
  ], 4);
  assert.deepEqual(last, { x: 10, y: 0, pressure: 1 });
  assert.equal(context.lineWidth, 4);
  assert.equal(calls.filter((call) => call[0] === "stroke").length, 1);
});
