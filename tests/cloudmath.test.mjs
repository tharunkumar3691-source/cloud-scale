// Node unit tests for Assets/Scripts/Core/CloudMath.ts
// Run: node --test tests/   (Node >= 23.6 strips TypeScript types natively)
import { test } from "node:test";
import assert from "node:assert/strict";
import * as CM from "../Assets/Scripts/Core/CloudMath.ts";

const within = (actual, expected, pct = 2, label = "") => {
  const tol = Math.abs(expected) * (pct / 100);
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label} expected ${expected} ±${pct}%, got ${actual}`
  );
};

// Cloud A as seen from the eye (eye at origin), using the preview layout.
const A = CM.PREVIEW_CLOUDS.find((c) => c.id === "A");
const layoutA = CM.previewCloudLayout(A);
const marksA = {
  base: layoutA.baseCenter,
  left: layoutA.leftEdge,
  right: layoutA.rightEdge,
  top: layoutA.top,
};

test("sample air gives a 1,000 m cloud floor (Espy's rule)", () => {
  assert.equal(CM.cloudBaseM(29, 21), 1000);
  assert.equal(CM.airLine(29, 21), "Air 29 °C · dew point 21 °C → cloud floor 1,000 m");
});

test("dew point 25 °C gives a 500 m floor", () => {
  assert.equal(CM.cloudBaseM(29, 25), 500);
  assert.match(CM.airLine(29, 25), /cloud floor 500 m$/);
});

test("dew point is never above air temperature", () => {
  assert.equal(CM.clampDewPoint(20, 25), 20);
  assert.equal(CM.clampDewPoint(29, 21), 21);
  assert.equal(CM.clampDewPoint(40, 35), 30); // slider max
  assert.equal(CM.clampDewPoint(10, -5), 0); // slider min
  assert.equal(CM.cloudBaseM(20, 25), 0); // dew > air treated as dew = air
  for (let t = CM.AIR_MIN_C; t <= CM.AIR_MAX_C; t++) {
    for (let d = CM.DEW_MIN_C - 2; d <= CM.DEW_MAX_C + 2; d++) {
      assert.ok(CM.clampDewPoint(t, d) <= t);
      assert.ok(CM.cloudBaseM(t, d) >= 0);
    }
  }
});

test("cloud A: base elevation ~15.9°, distance 3.5 km, slant ~3.64 km", () => {
  const m = CM.measure({ base: marksA.base }, 1000, "fair");
  assert.ok(m.ok);
  within(m.elevationDeg, 15.9, 2, "elevation");
  within(m.horizontalM, 3500, 2, "horizontal");
  within(m.slantM, 3640, 2, "slant");
  assert.equal(m.next, "left");
  assert.equal(CM.formatHeight(m.baseM), "1,000 m");
  assert.equal(CM.formatLength(m.horizontalM), "3.5 km");
});

test("cloud A full marks: width 1.2 km, thickness 0.8 km, ~0.60 km³, ~300 t, ~60 elephants, 0.4 mm", () => {
  const m = CM.measure(marksA, 1000, "fair");
  assert.ok(m.ok);
  assert.equal(m.marksDone, 4);
  assert.equal(m.next, undefined);
  within(m.widthM, 1200, 2, "width");
  within(m.thicknessM, 800, 2, "thickness");
  within(m.volumeM3 / 1e9, 0.6, 2, "volume km3");
  within(m.waterKg / 1000, 300, 2, "tonnes");
  within(m.elephants, 60, 2, "elephants");
  within(m.rainMm, 0.4, 2, "rain");
  within(m.waterLowKg, m.waterKg / 2, 0.001, "low");
  within(m.waterHighKg, m.waterKg * 2, 0.001, "high");
});

test("switching cloud A to Towering doubles the weight", () => {
  const fair = CM.measure(marksA, 1000, "fair");
  const tower = CM.measure(marksA, 1000, "towering");
  within(tower.waterKg, fair.waterKg * 2, 0.001, "towering = 2 × fair");
  within(tower.elephants, 120, 2, "elephants");
});

test("rain from cloud A is 0.4 mm, shown ×100 as 4 cm in the glass", () => {
  assert.ok(Math.abs(CM.rainMm("fair", 800) - 0.4) < 1e-9);
  assert.equal(CM.formatRain(0.4), "0.4 mm");
  assert.ok(Math.abs(CM.glassLevelCm(0.4) - 4) < 1e-9);
  assert.equal(CM.glassLevelCm(5), 20); // clamps to glass height
});

test("marks below 3° elevation are refused", () => {
  const r = CM.distanceFromBase(1000, 2.9);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "Too close to the horizon to measure");
  assert.ok(CM.distanceFromBase(1000, 3).ok);
  const m = CM.measure({ base: { x: 0, y: 1, z: -100 } }, 1000, "fair"); // ~0.57°
  assert.equal(m.ok, false);
  assert.equal(m.reason, CM.TOO_LOW_MESSAGE);
  // Below the horizon too
  assert.equal(CM.measure({ base: { x: 0, y: -10, z: -100 } }, 1000, "fair").ok, false);
});

test("thickness has a 100 m minimum", () => {
  assert.equal(CM.thicknessM(1020, 1000), 100);
  assert.equal(CM.thicknessM(1800, 1000), 800);
});

test("measurement is independent of the eye's absolute position", () => {
  const eye = { x: 1234, y: 160, z: -567 };
  const add = (v) => ({ x: v.x + eye.x, y: v.y + eye.y, z: v.z + eye.z });
  const marks = {
    base: CM.sub(add(marksA.base), eye),
    left: CM.sub(add(marksA.left), eye),
    right: CM.sub(add(marksA.right), eye),
    top: CM.sub(add(marksA.top), eye),
  };
  const m = CM.measure(marks, 1000, "fair");
  within(m.waterKg / 1000, 300, 2);
});

test("clouds B and C measure back to their real sizes", () => {
  for (const id of ["B", "C"]) {
    const c = CM.PREVIEW_CLOUDS.find((x) => x.id === id);
    const L = CM.previewCloudLayout(c);
    const m = CM.measure({ base: L.baseCenter, left: L.leftEdge, right: L.rightEdge, top: L.top }, 1000, c.type);
    within(m.horizontalM, c.horizontalM, 2, `${id} distance`);
    within(m.widthM, c.widthM, 2, `${id} width`);
    within(m.thicknessM, c.thicknessM, 2, `${id} thickness`);
  }
});

test("preview layout puts clouds at 1/25 scale along true directions", () => {
  const B = CM.previewCloudLayout(CM.PREVIEW_CLOUDS.find((c) => c.id === "B"));
  const azB = (Math.atan2(B.baseCenter.x, -B.baseCenter.z) * 180) / Math.PI;
  within(azB, 30, 0.1, "B azimuth");
  within(Math.hypot(B.baseCenter.x, B.baseCenter.z), 6000 * 4, 0.1, "B distance cm"); // 240 m
  const C = CM.previewCloudLayout(CM.PREVIEW_CLOUDS.find((c) => c.id === "C"));
  const azC = (Math.atan2(C.baseCenter.x, -C.baseCenter.z) * 180) / Math.PI;
  within(azC, -35, 0.1, "C azimuth");
  assert.equal(layoutA.baseCenter.y, 4000); // 1,000 m / 25 = 40 m = 4,000 cm
});

test("formatting", () => {
  assert.equal(CM.formatTonnes(301600), "302 t");
  assert.equal(CM.formatLength(1200), "1.20 km");
  assert.equal(CM.formatLength(800), "800 m");
  assert.equal(CM.nextMark({}), "base");
  assert.equal(CM.NEXT_PROMPT.left, "Next: pinch the left edge");
});
