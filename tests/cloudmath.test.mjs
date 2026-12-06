// Node unit tests for Assets/Scripts/Core/CloudMath.ts
// Run: npm test  (= node --test tests/cloudmath.test.mjs; Node >= 23.6 strips TypeScript types natively)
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

test("sample air gives a 1,250 m cloud floor (Espy's rule)", () => {
  assert.equal(CM.SAMPLE_AIR_C, 31);
  assert.equal(CM.SAMPLE_DEW_POINT_C, 21);
  assert.equal(CM.cloudBaseM(31, 21), 1250);
  assert.equal(CM.airLine(31, 21), "Air 31 °C · dew point 21 °C → cloud floor 1,250 m");
});

test("dew point 25 °C gives a 750 m floor", () => {
  assert.equal(CM.cloudBaseM(31, 25), 750);
  assert.match(CM.airLine(31, 25), /cloud floor 750 m$/);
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

test("cloud A: base elevation ~14.6°, distance 4.8 km, slant ~4.96 km", () => {
  const m = CM.measure({ base: marksA.base }, 1250, "fair");
  assert.ok(m.ok);
  within(m.elevationDeg, 14.6, 2, "elevation");
  within(m.horizontalM, 4800, 2, "horizontal");
  within(m.slantM, 4960, 2, "slant");
  assert.equal(m.next, "left");
  assert.equal(CM.formatHeight(m.baseM), "1,250 m");
  assert.equal(CM.formatLength(m.horizontalM), "4.8 km");
});

test("cloud A full marks: width 1.6 km, thickness 925 m, ~1.24 km³, ~620 t, ~100 elephants, ~0.46 mm", () => {
  const m = CM.measure(marksA, 1250, "fair");
  assert.ok(m.ok);
  assert.equal(m.marksDone, 4);
  assert.equal(m.next, undefined);
  within(m.widthM, 1600, 2, "width");
  within(m.thicknessM, 925, 2, "thickness");
  within(m.volumeM3 / 1e9, 1.24, 2, "volume km3");
  within(m.waterKg / 1000, 620, 2, "tonnes");
  within(m.elephants, 103, 2, "elephants");
  within(m.rainMm, 0.4625, 2, "rain");
  assert.equal(CM.formatLength(m.widthM), "1.6 km");
  assert.equal(CM.aboutTonnesLine(m.waterKg), "≈ 620 tonnes of water");
  assert.equal(CM.aboutElephantsLine(m.elephants), "≈ 100 elephants");
  within(m.waterLowKg, m.waterKg / 2, 0.001, "low");
  within(m.waterHighKg, m.waterKg * 2, 0.001, "high");
});

test("switching cloud A to Towering doubles the weight", () => {
  const fair = CM.measure(marksA, 1250, "fair");
  const tower = CM.measure(marksA, 1250, "towering");
  within(tower.waterKg, fair.waterKg * 2, 0.001, "towering = 2 × fair");
  within(tower.elephants, 207, 2, "elephants");
});

test("rain from cloud A is ~0.46 mm, shown ×100 as ~4.6 cm in the glass", () => {
  assert.ok(Math.abs(CM.rainMm("fair", 925) - 0.4625) < 1e-9);
  assert.equal(CM.formatRain(0.4625), "0.5 mm");
  assert.ok(Math.abs(CM.glassLevelCm(0.4625) - 4.625) < 1e-9);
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
  const m = CM.measure(marks, 1250, "fair");
  within(m.waterKg / 1000, 620, 2);
});

test("clouds B and C measure back to their real sizes", () => {
  for (const id of ["B", "C"]) {
    const c = CM.PREVIEW_CLOUDS.find((x) => x.id === id);
    const L = CM.previewCloudLayout(c);
    const m = CM.measure({ base: L.baseCenter, left: L.leftEdge, right: L.rightEdge, top: L.top }, 1250, c.type);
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
  assert.equal(layoutA.baseCenter.y, 5000); // 1,250 m / 25 = 50 m = 5,000 cm
  within(Math.hypot(layoutA.baseCenter.x, layoutA.baseCenter.z), 4800 * 4, 0.1, "A distance cm"); // 192 m
});

test("formatting", () => {
  assert.equal(CM.formatTonnes(301600), "302 tonnes");
  assert.equal(CM.formatTonnes(9500), "9.5 tonnes");
  assert.equal(CM.tonnesNumber(1240000), "1,240");
  assert.equal(CM.formatLength(1600), "1.6 km");
  assert.equal(CM.formatLength(4800), "4.8 km");
  assert.equal(CM.roundAbout(103), 100);
  assert.equal(CM.roundAbout(619.9), 620);
  assert.equal(CM.aboutTonnesLine(1240000), "≈ 1,200 tonnes of water");
  assert.equal(CM.formatLength(800), "800 m");
  assert.equal(CM.nextMark({}), "base");
  assert.equal(CM.NEXT_PROMPT.left, "Next: pinch the left edge");
});

test("squeeze it: cloud A's ~620 tonnes of water is one ball ~10.6 m across", () => {
  const m = CM.measure(marksA, 1250, "fair");
  const d = CM.waterBallDiameterM(m.waterKg);
  within(d, 10.6, 1, "ball diameter");
  // the ball really holds the water: (π/6) d³ × 1000 kg/m³ = mass
  within((Math.PI / 6) * d ** 3 * CM.WATER_DENSITY_KG_M3, m.waterKg, 0.001, "ball mass");
  assert.equal(CM.squeezeLine(m.waterKg), "All the water in this cloud: 620 tonnes = 620,000 litres");
  assert.equal(CM.squeezePoolLine(m.waterKg), "about a quarter of an Olympic pool");
  assert.equal(CM.squeezeCompareLine(m.waterKg), "= one ball 10.6 m across, as tall as a 3-storey building");
  within(CM.waterBallDiameterM(5200 * 1000), 21.5, 1, "5,200 t ball");
  assert.equal(CM.waterBallDiameterM(0), 0);
  assert.equal(CM.waterBallDiameterM(-5), 0);
  assert.equal(CM.formatBallM(140.2), "140 m");
});

test("count-up text keeps decimals and separators", () => {
  assert.equal(CM.countUpText("Cloud floor · 1,250 m", 1), "Cloud floor · 1,250 m");
  assert.equal(CM.countUpText("Cloud floor · 1,250 m", 0.5), "Cloud floor · 625 m");
  assert.equal(CM.countUpText("4.8 km away", 0.5), "2.4 km away");
  assert.equal(CM.countUpText("4.8 km away", 0), "0.0 km away");
  assert.equal(CM.countUpText("≈ 5,200 tonnes of water\n≈ 870 elephants", 0.5), "≈ 2,600 tonnes of water\n≈ 435 elephants");
  assert.equal(CM.countUpText("no numbers", 0.3), "no numbers");
});

test("litres: 1 kg of water is 1 litre, rounded like the tonnes", () => {
  const m = CM.measure(marksA, 1250, "fair");
  assert.equal(CM.aboutLitresLine(m.waterKg), "≈ 620,000 litres");
  assert.equal(CM.formatLitres(5200 * 1000), "5.2 million litres");
  assert.equal(CM.formatLitres(130 * 1000), "130,000 litres");
  assert.equal(CM.formatLitres(12000 * 1000), "12 million litres");
  assert.equal(CM.olympicPoolPhrase(1240 * 1000), "half an Olympic pool");
  assert.equal(CM.olympicPoolPhrase(2480 * 1000), "about one Olympic pool");
  assert.equal(CM.olympicPoolPhrase(5200 * 1000), "2 Olympic pools");
  assert.equal(CM.squeezePoolLine(2480 * 1000), "about one Olympic pool");
  assert.equal(CM.countUpText("≈ 620,000 litres", 0.5), "≈ 310,000 litres");
});
