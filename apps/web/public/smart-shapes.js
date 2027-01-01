/*eslint-disable*/
"use strict";
var SmartShapes = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/lib/editor-shapes.ts
  var editor_shapes_exports = {};
  __export(editor_shapes_exports, {
    ARABIC_FONTS: () => ARABIC_FONTS,
    ENGLISH_FONTS: () => ENGLISH_FONTS,
    autoCorrect: () => autoCorrect,
    completeWord: () => completeWord,
    dragShape: () => dragShape,
    drawHandles: () => drawHandles,
    hitShape: () => hitShape,
    learnWords: () => learnWords,
    loadNoteFont: () => loadNoteFont,
    normalizeForSearch: () => normalizeForSearch,
    snapArrowHead: () => snapArrowHead,
    snapStroke: () => snapStroke,
    suggestWords: () => suggestWords
  });

  // src/lib/shape-recognition.ts
  var distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  var clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function simplify(points, tolerance) {
    if (points.length <= 2) return points;
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [first, last] = stack.pop();
      const a = points[first];
      const b = points[last];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy || 1;
      let maxDistance = tolerance;
      let maxIndex = -1;
      for (let i = first + 1; i < last; i += 1) {
        const point = points[i];
        const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1);
        const projected = { x: a.x + t * dx, y: a.y + t * dy };
        const error = distance(point, projected);
        if (error > maxDistance) {
          maxDistance = error;
          maxIndex = i;
        }
      }
      if (maxIndex >= 0) {
        keep[maxIndex] = 1;
        stack.push([first, maxIndex], [maxIndex, last]);
      }
    }
    return points.filter((_, index) => keep[index] === 1);
  }
  function turnAngle(a, b, c) {
    const first = Math.atan2(a.y - b.y, a.x - b.x);
    const second = Math.atan2(c.y - b.y, c.x - b.x);
    let delta = Math.abs(second - first);
    if (delta > Math.PI) delta = Math.PI * 2 - delta;
    return Math.PI - delta;
  }
  function anglesForOpenStroke(points) {
    if (points.length < 3) return [];
    return points.slice(1, -1).map((point, index) => turnAngle(points[index], point, points[index + 2]));
  }
  function polygonCornerAngles(points) {
    if (points.length < 3) return [];
    return points.map((point, index) => turnAngle(
      points[(index - 1 + points.length) % points.length],
      point,
      points[(index + 1) % points.length]
    )).filter((angle) => angle > Math.PI / 5);
  }
  function detectArrow(points, diagonal) {
    const start = points[0];
    const end = points[points.length - 1];
    const axisX = end.x - start.x;
    const axisY = end.y - start.y;
    const axisLength = Math.hypot(axisX, axisY) || 1;
    for (let i = 1; i < points.length - 3; i += 1) {
      for (let j = i + 2; j < points.length - 1; j += 1) {
        const tip = points[i];
        if (distance(tip, points[j]) > diagonal * 0.13) continue;
        const projection = ((tip.x - start.x) * axisX + (tip.y - start.y) * axisY) / (axisLength * axisLength);
        if (projection < 0.58) continue;
        const firstWing = points[i + 1];
        const secondWing = points[j + 1];
        const firstLength = distance(tip, firstWing);
        const secondLength = distance(tip, secondWing);
        if (firstLength < diagonal * 0.045 || secondLength < diagonal * 0.045) continue;
        const crossA = axisX * (firstWing.y - tip.y) - axisY * (firstWing.x - tip.x);
        const crossB = axisX * (secondWing.y - tip.y) - axisY * (secondWing.x - tip.x);
        if (crossA * crossB >= 0) continue;
        const ratio = Math.min(firstLength, secondLength) / Math.max(firstLength, secondLength);
        if (ratio < 0.28) continue;
        return { tip, start, firstWing, secondWing, confidence: clamp(0.78 + ratio * 0.18, 0.78, 0.96) };
      }
    }
    return null;
  }
  function detectArrowHeadFirst(points, diagonal) {
    if (points.length < 5) return null;
    const tip = points[0];
    const repeatedTip = points[2];
    const firstWing = points[1];
    const secondWing = points[3];
    const start = points[points.length - 1];
    if (distance(tip, repeatedTip) > diagonal * 0.13) return null;
    const firstLength = distance(tip, firstWing);
    const secondLength = distance(tip, secondWing);
    const shaftLength = distance(tip, start);
    if (firstLength < diagonal * 0.045 || secondLength < diagonal * 0.045 || shaftLength < diagonal * 0.2) return null;
    const axisX = tip.x - start.x;
    const axisY = tip.y - start.y;
    const crossA = axisX * (firstWing.y - tip.y) - axisY * (firstWing.x - tip.x);
    const crossB = axisX * (secondWing.y - tip.y) - axisY * (secondWing.x - tip.x);
    if (crossA * crossB >= 0) return null;
    const ratio = Math.min(firstLength, secondLength) / Math.max(firstLength, secondLength);
    if (ratio < 0.28) return null;
    return { tip, start, firstWing, secondWing, confidence: clamp(0.78 + ratio * 0.18, 0.78, 0.96) };
  }
  function arrowGeometry(start, tip, first, second, confidence) {
    const all = [start, tip, first, second];
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y);
    const width = Math.max(24, Math.max(...xs) - Math.min(...xs));
    const height = Math.max(14, Math.max(...ys) - Math.min(...ys));
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const controlPoints = all.map((p) => ({ x: (p.x - centerX) / width * 100 + 50, y: (p.y - centerY) / height * 100 + 50 }));
    return { shape: "arrow", controlPoints, centerX, centerY, width, height, rotation: 0, confidence };
  }
  function headedArrow(start, tip, headLength, confidence) {
    const back = Math.atan2(start.y - tip.y, start.x - tip.x);
    const wing = (side) => ({ x: tip.x + Math.cos(back + side) * headLength, y: tip.y + Math.sin(back + side) * headLength });
    return arrowGeometry(start, tip, wing(Math.PI / 5.5), wing(-Math.PI / 5.5), confidence);
  }
  function detectLooseArrow(points) {
    const start = points[0];
    let tipIndex = 0;
    points.forEach((p, i) => {
      if (distance(start, p) > distance(start, points[tipIndex])) tipIndex = i;
    });
    const length = distance(start, points[tipIndex]);
    if (length < 40) return null;
    const shaftEnd = points.findIndex((p) => distance(p, points[tipIndex]) <= length * 0.04);
    const tip = points[shaftEnd];
    const head = points.slice(shaftEnd + 1);
    if (shaftEnd < 2 || !head.length) return null;
    let travelled = 0;
    for (let i = 1; i <= shaftEnd; i += 1) travelled += distance(points[i - 1], points[i]);
    if (distance(start, tip) / Math.max(1, travelled) < 0.93) return null;
    const axis = Math.atan2(start.y - tip.y, start.x - tip.x);
    let headLength = 0;
    for (const p of head) {
      const size = distance(tip, p);
      if (size > length * 0.45) return null;
      if (size < length * 0.06) continue;
      const angle = Math.atan2(p.y - tip.y, p.x - tip.x) - axis;
      if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > Math.PI * 0.39) return null;
      headLength = Math.max(headLength, size);
    }
    if (headLength < length * 0.08) return null;
    const offAxis = head.some((p) => Math.abs((p.x - tip.x) * Math.sin(axis) - (p.y - tip.y) * Math.cos(axis)) > length * 0.05);
    return offAxis ? headedArrow(start, tip, headLength, 0.84) : null;
  }
  function recognizeArrowHead(shaftStart, shaftEnd, head) {
    const length = distance(shaftStart, shaftEnd);
    if (length < 40 || head.length < 3) return null;
    for (const [start, tip] of [[shaftStart, shaftEnd], [shaftEnd, shaftStart]]) {
      const first = head[0];
      const last = head[head.length - 1];
      let apex = first;
      let far = 0;
      const chord = Math.max(1, distance(first, last));
      for (const p of head) {
        const off = Math.abs((last.x - first.x) * (p.y - first.y) - (last.y - first.y) * (p.x - first.x)) / chord;
        if (off > far) {
          far = off;
          apex = p;
        }
      }
      const a = distance(apex, first);
      const b = distance(apex, last);
      if (distance(apex, tip) > Math.max(14, length * 0.16) || far < 5) continue;
      if (Math.min(a, b) < 8 || Math.max(a, b) > length * 0.45 || Math.min(a, b) / Math.max(a, b) < 0.35) continue;
      const ux = (start.x - tip.x) / length;
      const uy = (start.y - tip.y) / length;
      const side = (p) => (p.x - apex.x) * uy - (p.y - apex.y) * ux;
      const behind = (p) => ((p.x - apex.x) * ux + (p.y - apex.y) * uy) / Math.max(1, distance(p, apex));
      if (side(first) * side(last) >= 0 || behind(first) < 0.3 || behind(last) < 0.3) continue;
      let travelled = 0;
      for (let i = 1; i < head.length; i += 1) travelled += distance(head[i - 1], head[i]);
      if (travelled > (a + b) * 1.25) continue;
      return headedArrow(start, tip, (a + b) / 2, 0.9);
    }
    return null;
  }
  function totalTurning(points) {
    return points.reduce((sum, point, i) => sum + turnAngle(points[(i - 1 + points.length) % points.length], point, points[(i + 1) % points.length]), 0);
  }
  function isRounder(raw, polygon, cx, cy, rx, ry) {
    let round = 0;
    let straight = 0;
    for (const p of raw) {
      const radius = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) || 1;
      round += Math.abs(1 - 1 / radius) * Math.hypot(p.x - cx, p.y - cy);
      straight += Math.min(...polygon.map((a, i) => {
        const b = polygon[(i + 1) % polygon.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return distance(p, { x: a.x + dx * t, y: a.y + dy * t });
      }));
    }
    return round < straight * 0.85;
  }
  function straightenLine(first, last) {
    const angle = Math.atan2(last.y - first.y, last.x - first.x);
    const target = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    if (Math.abs(angle - target) > Math.PI / 60) return [first, last];
    const half = distance(first, last) / 2;
    const mx = (first.x + last.x) / 2;
    const my = (first.y + last.y) / 2;
    const dx = Math.cos(target) * half;
    const dy = Math.sin(target) * half;
    return [{ x: mx - dx, y: my - dy }, { x: mx + dx, y: my + dy }];
  }
  function recognizeGeometry(input, options = {}) {
    const finiteInput = input.filter(
      (point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Math.abs(point.x) <= 1e6 && Math.abs(point.y) <= 1e6
    );
    if (finiteInput.length < 5) return null;
    const sampled = finiteInput.length > 700 ? finiteInput.filter((_, index) => index % Math.ceil(finiteInput.length / 700) === 0 || index === finiteInput.length - 1) : finiteInput;
    const rawMinX = Math.min(...sampled.map((point) => point.x));
    const rawMaxX = Math.max(...sampled.map((point) => point.x));
    const rawMinY = Math.min(...sampled.map((point) => point.y));
    const rawMaxY = Math.max(...sampled.map((point) => point.y));
    const diagonal = Math.hypot(rawMaxX - rawMinX, rawMaxY - rawMinY);
    if (diagonal < 18) return null;
    const points = simplify(sampled, Math.max(2.2, diagonal * 0.035));
    const first = points[0];
    const last = points[points.length - 1];
    const rawPathLength = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
    const closed = distance(first, last) <= Math.max(10, diagonal * 0.12) && rawPathLength >= diagonal * 1.9;
    const minX = rawMinX;
    const maxX = rawMaxX;
    const minY = rawMinY;
    const maxY = rawMaxY;
    const width = maxX - minX;
    const height = maxY - minY;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));
    if (!closed) {
      const arrow = detectArrowHeadFirst(points, diagonal) ?? detectArrow(points, diagonal) ?? detectArrow([...points].reverse(), diagonal);
      if (arrow) {
        const head = (distance(arrow.tip, arrow.firstWing) + distance(arrow.tip, arrow.secondWing)) / 2;
        const [from, to] = options.straighten === false ? [arrow.start, arrow.tip] : straightenLine(arrow.start, arrow.tip);
        return headedArrow(from, to, Math.min(head, distance(from, to) * 0.45), arrow.confidence);
      }
      const loose = detectLooseArrow(sampled) ?? detectLooseArrow([...sampled].reverse());
      if (loose) return loose;
      const directDistance = distance(first, last);
      const pathLength = points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
      const straightness = directDistance / Math.max(1, pathLength);
      if (straightness >= 0.91) {
        const [from, to] = options.straighten === false ? [first, last] : straightenLine(first, last);
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        return {
          shape: "line",
          controlPoints: [
            { x: (from.x - ((from.x + to.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width) * 100, y: (from.y - ((from.y + to.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height) * 100 },
            { x: (to.x - ((from.x + to.x) / 2 - Math.max(24, width) / 2)) / Math.max(24, width) * 100, y: (to.y - ((from.y + to.y) / 2 - Math.max(14, height) / 2)) / Math.max(14, height) * 100 }
          ],
          centerX: (from.x + to.x) / 2,
          centerY: (from.y + to.y) / 2,
          width: Math.max(24, width),
          height: Math.max(14, height),
          rotation: Math.atan2(dy, dx) * 180 / Math.PI,
          confidence: clamp(straightness, 0.91, 0.99)
        };
      }
      const pathRatio = pathLength / Math.max(1, directDistance);
      const chordX = last.x - first.x;
      const chordY = last.y - first.y;
      const chordLength = Math.max(1, Math.hypot(chordX, chordY));
      const signedOffsets = points.slice(1, -1).map(
        (point) => (chordX * (point.y - first.y) - chordY * (point.x - first.x)) / chordLength
      );
      const maxPositive = Math.max(0, ...signedOffsets);
      const maxNegative = Math.max(0, ...signedOffsets.map((value) => -value));
      const maxDeviation = Math.max(maxPositive, maxNegative);
      const meaningfulBends = anglesForOpenStroke(points).filter((angle) => angle > 0.18).length;
      if (pathRatio >= 1.035 && pathRatio <= 1.75 && maxDeviation >= diagonal * 0.055 && meaningfulBends <= 3) {
        const normalized = (point) => ({
          x: (point.x - minX) / Math.max(1, width) * 100,
          y: (point.y - minY) / Math.max(1, height) * 100
        });
        const isSShape = maxPositive >= diagonal * 0.045 && maxNegative >= diagonal * 0.045;
        if (isSShape) {
          const firstTangent = points[1] ?? last;
          const lastTangent = points[points.length - 2] ?? first;
          const handleLength = Math.min(directDistance * 0.42, pathLength * 0.24);
          const startLength = Math.max(1, distance(first, firstTangent));
          const endLength = Math.max(1, distance(last, lastTangent));
          const control1 = { x: first.x + (firstTangent.x - first.x) / startLength * handleLength, y: first.y + (firstTangent.y - first.y) / startLength * handleLength };
          const control2 = { x: last.x + (lastTangent.x - last.x) / endLength * handleLength, y: last.y + (lastTangent.y - last.y) / endLength * handleLength };
          return {
            shape: "curve",
            centerX,
            centerY,
            width: Math.max(18, width),
            height: Math.max(18, height),
            rotation: 0,
            controlPoints: [first, control1, control2, last].map(normalized),
            confidence: 0.79
          };
        }
        const apexIndex = signedOffsets.reduce((best, value, index) => Math.abs(value) > Math.abs(signedOffsets[best] ?? 0) ? index : best, 0) + 1;
        const apex = points[apexIndex];
        const quadraticControl = {
          x: 2 * apex.x - (first.x + last.x) / 2,
          y: 2 * apex.y - (first.y + last.y) / 2
        };
        return {
          shape: "arc",
          centerX,
          centerY,
          width: Math.max(18, width),
          height: Math.max(18, height),
          rotation: 0,
          controlPoints: [first, quadraticControl, last].map(normalized),
          confidence: 0.82
        };
      }
      return null;
    }
    const openPoints = points.slice(0, -1);
    const angles = polygonCornerAngles(openPoints);
    const corners = angles.length;
    const sideLengths = openPoints.map((point, index) => distance(point, openPoints[(index + 1) % openPoints.length]));
    const meanSide = sideLengths.reduce((sum, value) => sum + value, 0) / Math.max(1, sideLengths.length);
    const sideSpread = Math.sqrt(sideLengths.reduce((sum, value) => sum + (value - meanSide) ** 2, 0) / Math.max(1, sideLengths.length)) / Math.max(1, meanSide);
    const normalizedPolygon = openPoints.map((point) => ({
      x: (point.x - minX) / Math.max(1, width) * 100,
      y: (point.y - minY) / Math.max(1, height) * 100
    }));
    const radialFitError = (() => {
      const rx = Math.max(1, width / 2);
      const ry = Math.max(1, height / 2);
      const errors = openPoints.map((point) => Math.abs(Math.hypot((point.x - centerX) / rx, (point.y - centerY) / ry) - 1));
      return Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / Math.max(1, errors.length));
    })();
    let shape = null;
    let confidence = 0.76;
    if (corners >= 4 && totalTurning(openPoints) > Math.PI * 2.8) return null;
    if ((corners === 5 || corners === 6) && isRounder(sampled, openPoints, centerX, centerY, Math.max(1, width / 2), Math.max(1, height / 2))) {
      shape = ratio < 1.16 ? "circle" : "ellipse";
      confidence = 0.86;
    } else if (corners === 3) {
      const validTriangle = angles.every((angle) => angle > 0.12 && angle < Math.PI - 0.12);
      if (validTriangle) {
        shape = "triangle";
        confidence = 0.88;
      }
    } else if (corners === 4) {
      const rightAngled = angles.every((angle) => Math.abs(angle - Math.PI / 2) < 0.28);
      const oppositeSidesMatch = Math.abs(sideLengths[0] - sideLengths[2]) / Math.max(1, Math.max(sideLengths[0], sideLengths[2])) < 0.35 && Math.abs(sideLengths[1] - sideLengths[3]) / Math.max(1, Math.max(sideLengths[1], sideLengths[3])) < 0.35;
      if (rightAngled && oppositeSidesMatch) {
        shape = ratio < 1.13 ? "square" : "rectangle";
        confidence = 0.89;
      } else if (!rightAngled && sideSpread < 0.2) {
        shape = "diamond";
        confidence = 0.84;
      }
    } else if (corners >= 5 && ratio > 1.16 && ratio <= 3.2 && radialFitError < 0.12 && sideSpread > 0.12) {
      shape = "ellipse";
      confidence = clamp(0.9 - radialFitError * 0.3, 0.82, 0.9);
    } else if (corners === 5 && radialFitError < 0.22 && sideSpread < 0.38) {
      shape = "pentagon";
      confidence = 0.84;
    } else if (corners === 6 && radialFitError < 0.22 && sideSpread < 0.38) {
      shape = "hexagon";
      confidence = 0.84;
    } else if (corners >= 7 && ratio <= 3.2 && radialFitError < 0.2) {
      shape = ratio < 1.16 ? "circle" : "ellipse";
      confidence = clamp(0.91 - radialFitError * 0.35, 0.82, 0.91);
    }
    if (!shape) return null;
    return { shape, controlPoints: normalizedPolygon, centerX, centerY, width: Math.max(18, width), height: Math.max(18, height), rotation: 0, confidence };
  }

  // src/lib/shape-edit.ts
  var add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  var sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  var mul = (a, k) => [a[0] * k, a[1] * k];
  var dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  var len = (a) => Math.hypot(a[0], a[1]);
  var mid = (a, b) => mul(add(a, b), 0.5);
  var turn = (p, c, r) => {
    const [x, y] = sub(p, c);
    return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)];
  };
  var steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  var bezier = (c, t) => c.length === 1 ? c[0] : bezier(c.slice(1).map((p, i) => add(mul(c[i], 1 - t), mul(p, t))), t);
  var kind = (s) => s.poly ? s.shape : ["line", "arrow", "rect", "ellipse", "tri", "axes", "ruler", "image"].includes(s.t) ? s.t : void 0;
  var isBox = (s) => !s.poly && s.q.length === 2 && ["rect", "ellipse", "tri", "image"].includes(s.t);
  function oval(q) {
    const c = mul(q.slice(0, 72).reduce(add, [0, 0]), 1 / 72);
    const u = sub(q[0], c);
    const rx = len(u) || 1;
    const a = [u[0] / rx, u[1] / rx];
    return { c, a, b: [-a[1], a[0]], rx, ry: len(sub(q[18], c)) };
  }
  function bezierControls(q, curve) {
    const a = q[0], d = q[q.length - 1];
    if (!curve) return [a, sub(mul(q[20], 2), mid(a, d)), d];
    const m = mul(sub(sub(mul(q[16], 27), mul(a, 8)), d), 1 / 6);
    const n = mul(sub(sub(mul(q[32], 27), a), mul(d, 8)), 1 / 6);
    return [a, mul(sub(mul(m, 2), n), 1 / 3), mul(sub(mul(n, 2), m), 1 / 3), d];
  }
  function handles(s) {
    const k = kind(s), q = s.q;
    if (!k) return [];
    if (isBox(s)) {
      const [[a, b], [c, d]] = q;
      return [[a, b], [c, b], [c, d], [a, d]];
    }
    if (k === "arrow" && s.poly) return [q[0], q[1]];
    if (k === "line" || k === "arrow" || k === "axes" || k === "ruler") return [q[0], q[q.length - 1]];
    if (k === "circle" || k === "ellipse") {
      const o = oval(q);
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(o.c, add(mul(o.a, i * o.rx), mul(o.b, j * o.ry))));
    }
    if (k === "arc" || k === "curve") return bezierControls(q, k === "curve");
    return q.slice(0, -1);
  }
  var bounds = (q) => {
    const x = q.map((p) => p[0]), y = q.map((p) => p[1]);
    return { l: Math.min(...x), r: Math.max(...x), u: Math.min(...y), d: Math.max(...y) };
  };
  var rotator = (s, unit) => {
    if (!s.poly) return null;
    const b = bounds(s.q);
    return [(b.l + b.r) / 2, b.d + 34 * unit];
  };
  function drawHandles(x, s, unit) {
    const points = handles(s);
    if (!points.length) return false;
    const r = rotator(s, unit);
    x.save();
    x.setLineDash([]);
    x.globalAlpha = 1;
    x.lineWidth = 2 * unit;
    x.strokeStyle = "#1c6fd0";
    x.fillStyle = "#fff";
    for (const p of r ? [...points, r] : points) {
      x.beginPath();
      x.arc(p[0], p[1], (p === r ? 9 : 6) * unit, 0, 7);
      x.fill();
      x.stroke();
    }
    if (r) {
      x.beginPath();
      x.arc(r[0], r[1], 4 * unit, 0.5, 5.5);
      x.stroke();
    }
    x.restore();
    return true;
  }
  function hitShape(s, m, unit) {
    const points = handles(s);
    if (!points.length) return null;
    const r = rotator(s, unit);
    if (r && len(sub(r, m)) < 20 * unit) return "rotate";
    const distances = points.map((p) => len(sub(p, m)));
    const best = Math.min(...distances);
    if (best < 18 * unit) return distances.indexOf(best);
    const b = bounds(s.q), pad = 12 * unit;
    return m[0] > b.l - pad && m[0] < b.r + pad && m[1] > b.u - pad && m[1] < b.d + pad ? "move" : null;
  }
  function dragShape(s, from, handle, m, start) {
    const k = kind(s), old = { ...s, q: from };
    if (handle === "move") {
      s.q = from.map((p) => [...add(p, sub(m, start)), ...p.slice(2)]);
      return;
    }
    if (handle === "rotate") {
      const b = bounds(from), c = [(b.l + b.r) / 2, (b.u + b.d) / 2];
      let r = Math.atan2(m[1] - c[1], m[0] - c[0]) - Math.PI / 2;
      const snapped = Math.round(r / (Math.PI / 12)) * (Math.PI / 12);
      if (Math.abs(r - snapped) < 0.05) r = snapped;
      s.q = from.map((p) => turn(p, c, r));
      return;
    }
    const points = handles(old);
    const to = [m[0], m[1]];
    if (isBox(s)) {
      const q = from.map((p) => [...p]);
      q[handle === 1 || handle === 2 ? 1 : 0][0] = to[0];
      q[handle > 1 ? 1 : 0][1] = to[1];
      s.q = q;
    } else if (k === "line" || k === "arrow" || k === "axes" || k === "ruler") {
      const other = points[1 - handle];
      const v = sub(to, other), angle = Math.atan2(v[1], v[0]);
      const level = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const end = Math.abs(angle - level) < Math.PI / 60 ? add(other, mul([Math.cos(level), Math.sin(level)], len(v))) : to;
      const a = handle === 0 ? end : other, b = handle === 0 ? other : end;
      if (k === "arrow" && s.poly) {
        const head = Math.min(len(sub(from[2], from[1])), len(sub(b, a)) * 0.45);
        const back = Math.atan2(a[1] - b[1], a[0] - b[0]);
        const wing = (side) => add(b, mul([Math.cos(back + side), Math.sin(back + side)], head));
        s.q = [a, b, wing(Math.PI / 5.5), b, wing(-Math.PI / 5.5)];
      } else s.q = [a, b];
    } else if (k === "circle" || k === "ellipse" || k === "rectangle" || k === "square") {
      const fixed = points[(handle + 2) % 4];
      const round = k === "circle" || k === "ellipse";
      const axis = round ? oval(from).a : mul(sub(from[1], from[0]), 1 / (len(sub(from[1], from[0])) || 1));
      const normal = [-axis[1], axis[0]];
      const d = sub(to, fixed), w = mul(axis, dot(d, axis)), h = mul(normal, dot(d, normal));
      if (round) {
        const c = mid(fixed, to), rx = Math.max(6, len(w) / 2), ry = Math.max(6, len(h) / 2);
        s.q = steps(72, (t) => add(c, add(mul(axis, rx * Math.cos(t * Math.PI * 2)), mul(normal, ry * Math.sin(t * Math.PI * 2)))));
        s.shape = "ellipse";
      } else {
        const q = [];
        q[handle] = to;
        q[(handle + 2) % 4] = fixed;
        q[(handle + 1) % 4] = add(fixed, handle % 2 ? w : h);
        q[(handle + 3) % 4] = add(fixed, handle % 2 ? h : w);
        s.q = [...q, q[0]];
        s.shape = "rectangle";
      }
    } else if (k === "arc" || k === "curve") {
      points[handle] = to;
      s.q = steps(k === "arc" ? 40 : 48, (t) => bezier(points, t));
    } else {
      points[handle] = to;
      s.q = [...points, points[0]];
    }
  }

  // src/lib/text-assist.ts
  var FIXES = {
    "\u0627\u0644\u0649": "\u0625\u0644\u0649",
    "\u0627\u0630\u0627": "\u0625\u0630\u0627",
    "\u0644\u0627\u0643\u0646": "\u0644\u0643\u0646",
    "\u0647\u0627\u0630\u0627": "\u0647\u0630\u0627",
    "\u0647\u0627\u0630\u0647": "\u0647\u0630\u0647",
    "\u0630\u0627\u0644\u0643": "\u0630\u0644\u0643",
    "\u0627\u0646\u0634\u0627\u0621\u0627\u0644\u0644\u0647": "\u0625\u0646 \u0634\u0627\u0621 \u0627\u0644\u0644\u0647",
    "\u0627\u0646\u0634\u0627\u0644\u0644\u0647": "\u0625\u0646 \u0634\u0627\u0621 \u0627\u0644\u0644\u0647",
    "\u0627\u0644\u0644\u0630\u064A": "\u0627\u0644\u0630\u064A",
    "\u0627\u0644\u0644\u062A\u064A": "\u0627\u0644\u062A\u064A",
    "\u0644\u0630\u0627\u0644\u0643": "\u0644\u0630\u0644\u0643",
    teh: "the",
    recieve: "receive",
    becuase: "because"
  };
  var LETTERS = /[\p{L}\p{M}]+/gu;
  var learned = new Map(
    ["\u0627\u0644\u0645\u0639\u0627\u062F\u0644\u0629", "\u0627\u0644\u0645\u0633\u0623\u0644\u0629", "\u0627\u0644\u062A\u0639\u0631\u064A\u0641", "\u0627\u0644\u0642\u0627\u0646\u0648\u0646", "\u0627\u0644\u0646\u062A\u064A\u062C\u0629", "\u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0629", "\u0627\u0644\u0645\u062B\u0627\u0644", "\u0627\u0644\u0633\u0624\u0627\u0644", "\u0627\u0644\u062C\u0648\u0627\u0628", "\u0627\u0644\u0641\u0635\u0644", "\u0627\u0644\u062F\u0631\u0633", "\u0627\u0644\u0645\u0637\u0644\u0648\u0628", "\u0627\u0644\u0645\u0639\u0637\u064A\u0627\u062A", "\u0627\u0644\u0628\u0631\u0647\u0627\u0646", "\u0627\u0644\u0627\u0633\u062A\u0646\u062A\u0627\u062C", "\u0627\u0644\u0631\u064A\u0627\u0636\u064A\u0627\u062A", "\u0627\u0644\u0641\u064A\u0632\u064A\u0627\u0621", "\u0627\u0644\u0643\u064A\u0645\u064A\u0627\u0621", "\u0627\u0644\u0623\u062D\u064A\u0627\u0621"].map((word) => [word, 0])
  );
  function learnWords(text) {
    for (const word of text.match(LETTERS) ?? []) {
      if (word.length > 3 && learned.size < 5e3) learned.set(word, (learned.get(word) ?? 0) + 1);
    }
  }
  function autoCorrect(previous, next) {
    if (next.length !== previous.length + 1 || !next.startsWith(previous) || !next.endsWith(" ")) return next;
    const match = next.match(/(^|\s)(\S+) $/);
    const fix = match ? FIXES[match[2]] : void 0;
    return match && fix && Object.hasOwn(FIXES, match[2]) ? `${next.slice(0, -match[2].length - 1)}${fix} ` : next;
  }
  function suggestWords(text, limit = 3) {
    const prefix = text.match(/[\p{L}\p{M}]{2,}$/u)?.[0];
    if (!prefix) return [];
    return [...learned].filter(([word]) => word !== prefix && word.startsWith(prefix)).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([word]) => word);
  }
  function completeWord(text, word) {
    return `${text.replace(/[\p{L}\p{M}]+$/u, "")}${word} `;
  }

  // src/lib/note-search.ts
  function normalizeForSearch(text) {
    return text.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "\u0627").replace(/ى/g, "\u064A").replace(/ة/g, "\u0647").replace(/\s+/g, " ").trim();
  }

  // src/lib/note-fonts.ts
  var ARABIC_FONTS = ["Amiri", "Amiri Quran", "Alexandria", "Alkalami", "Almarai", "Aref Ruqaa", "Baloo Bhaijaan 2", "Beiruti", "Cairo", "Changa", "El Messiri", "Gulzar", "Harmattan", "IBM Plex Sans Arabic", "Jomhuria", "Kufam", "Lalezar", "Lateef", "Lemonada", "Mada", "Markazi Text", "Marhey", "Mirza", "Noto Kufi Arabic", "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Noto Sans Arabic", "Rakkas", "Readex Pro", "Reem Kufi", "Rubik", "Scheherazade New", "Tajawal", "Vazirmatn"];
  var ENGLISH_FONTS = ["Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins", "Nunito", "Raleway", "Oswald", "Merriweather", "Playfair Display", "Lora", "PT Serif", "Source Sans 3", "Work Sans", "Quicksand", "Ubuntu", "Fira Sans", "Crimson Text", "EB Garamond", "Libre Baskerville", "Bebas Neue", "Anton", "Caveat", "Dancing Script", "Pacifico", "Patrick Hand", "Indie Flower", "Shadows Into Light", "Kalam", "Comic Neue", "Roboto Mono", "Fira Code", "Special Elite"];
  function isNoteFont(name) {
    return typeof name === "string" && (ARABIC_FONTS.includes(name) || ENGLISH_FONTS.includes(name));
  }
  function loadNoteFont(name) {
    if (!isNoteFont(name)) return;
    const id = `note-font-${name.replace(/ /g, "-")}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}&display=swap`;
    link.onerror = () => link.remove();
    document.head.appendChild(link);
  }

  // src/lib/editor-shapes.ts
  var toPoints = (q) => q.map(([x, y]) => ({ x, y }));
  var absolute = (g) => (g.controlPoints ?? []).map((p) => [g.centerX + (p.x / 100 - 0.5) * g.width, g.centerY + (p.y / 100 - 0.5) * g.height]);
  var arrowPath = ([start, tip, a, b]) => [start, tip, a, tip, b];
  function outline(g) {
    const p = absolute(g);
    const { centerX: x, centerY: y, width: w, height: h, shape } = g;
    const steps2 = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
    if (shape === "line") return p;
    if (shape === "arrow") return arrowPath(p);
    if (shape === "circle" || shape === "ellipse") {
      const rx = shape === "circle" ? (w + h) / 4 : w / 2;
      const ry = shape === "circle" ? rx : h / 2;
      return steps2(72, (t) => [x + rx * Math.cos(t * Math.PI * 2), y + ry * Math.sin(t * Math.PI * 2)]);
    }
    if (shape === "arc") return steps2(40, (t) => [0, 1].map((i) => (1 - t) ** 2 * p[0][i] + 2 * (1 - t) * t * p[1][i] + t * t * p[2][i]));
    if (shape === "curve") return steps2(48, (t) => [0, 1].map((i) => (1 - t) ** 3 * p[0][i] + 3 * (1 - t) ** 2 * t * p[1][i] + 3 * (1 - t) * t * t * p[2][i] + t ** 3 * p[3][i]));
    if (shape === "rectangle" || shape === "square") {
      const tilt = Math.abs(Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0])) % (Math.PI / 2);
      if (Math.min(tilt, Math.PI / 2 - tilt) < Math.PI / 18) {
        const rw = shape === "square" ? (w + h) / 2 : w;
        const rh = shape === "square" ? rw : h;
        return [[x - rw / 2, y - rh / 2], [x + rw / 2, y - rh / 2], [x + rw / 2, y + rh / 2], [x - rw / 2, y + rh / 2], [x - rw / 2, y - rh / 2]];
      }
    }
    return [...p, p[0]];
  }
  function snapStroke(q, anchors = []) {
    const g = recognizeGeometry(toPoints(q));
    if (!g || g.confidence < 0.79) return null;
    let points = outline(g);
    if (g.shape === "line") {
      points = points.map(([x, y]) => {
        const near = anchors.map((a) => ({ a, d: Math.hypot(a.x - x, a.y - y) })).sort((m, n) => m.d - n.d)[0];
        return near && near.d <= 18 ? [near.a.x, near.a.y] : [x, y];
      });
    }
    return { shape: g.shape, q: points };
  }
  function snapArrowHead(shaft, head) {
    if (recognizeGeometry(toPoints(shaft))?.shape !== "line" && shaft.length !== 2) return null;
    const ends = toPoints([shaft[0], shaft[shaft.length - 1]]);
    const g = recognizeArrowHead(ends[0], ends[1], toPoints(head));
    return g ? { shape: "arrow", q: arrowPath(absolute(g)) } : null;
  }
  return __toCommonJS(editor_shapes_exports);
})();
