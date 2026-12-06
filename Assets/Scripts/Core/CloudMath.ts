/**
 * CloudMath — all of Cloud Scale's science in plain TypeScript.
 *
 * No Lens Studio imports: this same file runs inside the Lens and in Node
 * unit tests (tests/cloudmath.test.mjs). Only erasable TypeScript syntax is
 * used (no enums / namespaces) so Node's type stripping can run it directly.
 *
 * Units: metres, kilograms, degrees, unless a name says otherwise.
 * Vectors are plain {x, y, z} objects in any consistent unit (the Lens passes
 * centimetres); only their directions matter for the angle maths.
 */

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Espy's rule: metres of cloud base per °C of dew-point spread. */
export const ESPY_M_PER_DEG_C = 125;
/** Marks below this elevation are refused. */
export const MIN_ELEVATION_DEG = 3;
export const TOO_LOW_MESSAGE = "Too close to the horizon to measure";
/** Thickness never goes below this. */
export const MIN_THICKNESS_M = 100;
/** One adult elephant (a big adult African elephant is about 6 t). */
export const ELEPHANT_KG = 6000;
/** The preview sky shows clouds at 1/25 of real distance and size. */
export const PREVIEW_SCALE = 1 / 25;
/** Sample air for the demo (stand-in for a live weather service). */
export const SAMPLE_AIR_C = 31;
export const SAMPLE_DEW_POINT_C = 21;
/** Slider ranges from the brief. */
export const AIR_MIN_C = 10;
export const AIR_MAX_C = 40;
export const DEW_MIN_C = 0;
export const DEW_MAX_C = 30;
/** The measuring glass magnifies the water level so it can be seen. */
export const GLASS_MAGNIFICATION = 100;

export type CloudType = "fair" | "towering" | "storm";

/** Liquid water content in g/m³ per cloud type. */
export const LWC_G_PER_M3: { [k in CloudType]: number } = {
  fair: 0.5, // USGS / NCAR estimate
  towering: 1.0, // default
  storm: 2.0, // default
};

export const CLOUD_TYPE_LABEL: { [k in CloudType]: string } = {
  fair: "Fair-weather cumulus",
  towering: "Towering cumulus",
  storm: "Storm cloud",
};

export const WHY_IT_FLOATS =
  "Its droplets are about 0.01 mm across and fall only about 1 cm per second, slower than the air rising under the cloud.";

export const HOW_IT_WORKS =
  "Cloud floor = 125 m × (air − dew point), Espy's rule. Good for cumulus, less accurate for layered clouds.";

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const DEG = Math.PI / 180;

export function degToRad(d: number): number {
  return d * DEG;
}

export function radToDeg(r: number): number {
  return r / DEG;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function length(v: Vec3Like): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function sub(a: Vec3Like, b: Vec3Like): Vec3Like {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

// ---------------------------------------------------------------------------
// 1. Air → cloud floor
// ---------------------------------------------------------------------------

/** Air temperature clamped to the slider range. */
export function clampAir(airC: number): number {
  return clamp(airC, AIR_MIN_C, AIR_MAX_C);
}

/** Dew point clamped to its slider range and never above the air temperature. */
export function clampDewPoint(airC: number, dewC: number): number {
  return Math.min(clamp(dewC, DEW_MIN_C, DEW_MAX_C), airC);
}

/** Espy's rule: base_m = 125 × (T − Td). Dew point is clamped to ≤ T first. */
export function cloudBaseM(airC: number, dewC: number): number {
  const td = Math.min(dewC, airC);
  return ESPY_M_PER_DEG_C * (airC - td);
}

// ---------------------------------------------------------------------------
// 2. Angles from the eye
// ---------------------------------------------------------------------------

/** Elevation (degrees above the horizon, +Y up) of a direction vector. */
export function elevationDeg(dir: Vec3Like): number {
  const len = length(dir);
  if (len === 0) return 0;
  return radToDeg(Math.asin(clamp(dir.y / len, -1, 1)));
}

/** Elevation of `point` as seen from `eye`. */
export function elevationFromEye(eye: Vec3Like, point: Vec3Like): number {
  return elevationDeg(sub(point, eye));
}

/** Angle in degrees between two direction vectors. */
export function angleBetweenDeg(a: Vec3Like, b: Vec3Like): number {
  const la = length(a);
  const lb = length(b);
  if (la === 0 || lb === 0) return 0;
  const c = (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb);
  return radToDeg(Math.acos(clamp(c, -1, 1)));
}

// ---------------------------------------------------------------------------
// 2–4. Distance, width, top
// ---------------------------------------------------------------------------

export interface DistanceResult {
  ok: boolean;
  reason?: string;
  elevationDeg: number;
  /** Horizontal distance d = base / tan(e). */
  horizontalM: number;
  /** Slant distance D = base / sin(e). */
  slantM: number;
}

export function distanceFromBase(baseM: number, elevDeg: number): DistanceResult {
  if (!(elevDeg >= MIN_ELEVATION_DEG)) {
    return { ok: false, reason: TOO_LOW_MESSAGE, elevationDeg: elevDeg, horizontalM: NaN, slantM: NaN };
  }
  const e = degToRad(elevDeg);
  return {
    ok: true,
    elevationDeg: elevDeg,
    horizontalM: baseM / Math.tan(e),
    slantM: baseM / Math.sin(e),
  };
}

/** W = 2 × D × tan(θ / 2). */
export function widthM(slantM: number, thetaDeg: number): number {
  return 2 * slantM * Math.tan(degToRad(thetaDeg) / 2);
}

/** top_m = d × tan(e_top). */
export function topM(horizontalM: number, topElevDeg: number): number {
  return horizontalM * Math.tan(degToRad(topElevDeg));
}

/** thickness = top − base, never below 100 m. */
export function thicknessM(top: number, baseM: number): number {
  return Math.max(MIN_THICKNESS_M, top - baseM);
}

// ---------------------------------------------------------------------------
// 5–8. Volume, water, elephants, rain
// ---------------------------------------------------------------------------

/** Ellipsoid as deep as it is wide: V = (π / 6) × W × W × thickness (m³). */
export function volumeM3(width: number, thickness: number): number {
  return (Math.PI / 6) * width * width * thickness;
}

/** Water mass in kg: LWC (g/m³) × V / 1000. */
export function waterKg(volume: number, type: CloudType): number {
  return (LWC_G_PER_M3[type] * volume) / 1000;
}

/** Real clouds vary: show half to double. */
export function waterRangeKg(volume: number, type: CloudType): { low: number; high: number } {
  const m = waterKg(volume, type);
  return { low: m / 2, high: m * 2 };
}

export function elephants(massKg: number): number {
  return Math.round(massKg / ELEPHANT_KG);
}

/** rain_mm = LWC (g/m³) × thickness (m) / 1000. */
export function rainMm(type: CloudType, thickness: number): number {
  return (LWC_G_PER_M3[type] * thickness) / 1000;
}

/** Height of the shown water column in the glass, in cm, magnified ×100. */
export function glassLevelCm(rain: number, glassHeightCm: number = 20): number {
  // rain mm × 100 = shown mm; / 10 = cm
  return clamp((rain * GLASS_MAGNIFICATION) / 10, 0, glassHeightCm);
}

// ---------------------------------------------------------------------------
// 9. "Squeeze it": all the cloud's water pulled into one ball

export const WATER_DENSITY_KG_M3 = 1000;
/** Height of one storey of a building, for the size comparison. */
export const STOREY_M = 3.2;

/** Diameter (m) of one sphere of liquid water holding massKg: d = cbrt(6 m / (π ρ)). */
export function waterBallDiameterM(massKg: number): number {
  if (!isFinite(massKg) || massKg <= 0) return 0;
  return Math.cbrt((6 * massKg) / (Math.PI * WATER_DENSITY_KG_M3));
}

/** 10.6 → "10.6 m"; 21.5 → "21.5 m"; 140 → "140 m". */
export function formatBallM(d: number): string {
  return d < 100 ? d.toFixed(1) + " m" : groupThousands(d) + " m";
}

/** "All the water in this cloud: 620 tonnes = 620,000 litres" (first line of the Squeeze it label). */
export function squeezeLine(massKg: number): string {
  return "All the water in this cloud: " + groupThousands(roundAbout(massKg / 1000)) + " tonnes = " + formatLitres(massKg);
}

/** "= one ball 10.6 m across, as tall as a 3-storey building" (last line; at least 1 storey). */
export function squeezeCompareLine(massKg: number): string {
  const d = waterBallDiameterM(massKg);
  const storeys = Math.max(1, Math.round(d / STOREY_M));
  return "= one ball " + formatBallM(d) + " across, as tall as a " + storeys + "-storey building";
}

/** Water in an Olympic swimming pool (50 m × 25 m × 2 m), in litres. */
export const OLYMPIC_POOL_L = 2500000;

/** "a quarter of an Olympic pool"; "half an Olympic pool"; "2 Olympic pools". */
export function olympicPoolPhrase(massKg: number): string {
  const r = massKg / OLYMPIC_POOL_L; // 1 kg of water = 1 litre
  if (!isFinite(r) || r <= 0) return "";
  if (r >= 0.9) {
    const n = Math.round(r);
    return n === 1 ? "about one Olympic pool" : n + " Olympic pools";
  }
  const parts: [number, string][] = [
    [0.1, "a tenth of an Olympic pool"],
    [0.2, "a fifth of an Olympic pool"],
    [0.25, "a quarter of an Olympic pool"],
    [1 / 3, "a third of an Olympic pool"],
    [0.5, "half an Olympic pool"],
    [2 / 3, "two thirds of an Olympic pool"],
    [0.75, "three quarters of an Olympic pool"]
  ];
  if (r < 0.07) return "a small part of an Olympic pool";
  let best = parts[0];
  for (const p of parts) if (Math.abs(Math.log(r / p[0])) < Math.abs(Math.log(r / best[0]))) best = p;
  return best[1];
}

/** "about a quarter of an Olympic pool" (middle line of the Squeeze it label). */
export function squeezePoolLine(massKg: number): string {
  const p = olympicPoolPhrase(massKg);
  return p.indexOf("about") === 0 ? p : "about " + p;
}

// ---------------------------------------------------------------------------
// The whole measurement, from up to four marks
// ---------------------------------------------------------------------------

export type MarkKind = "base" | "left" | "right" | "top";
export const MARK_ORDER: MarkKind[] = ["base", "left", "right", "top"];

export const NEXT_PROMPT: { [k in MarkKind]: string } = {
  base: "Next: pinch the flat bottom of a cloud",
  left: "Next: pinch the left edge",
  right: "Next: pinch the right edge",
  top: "Next: pinch the top",
};

export interface Marks {
  /** Directions from the eye (hit point − eye). Missing marks are undefined. */
  base?: Vec3Like;
  left?: Vec3Like;
  right?: Vec3Like;
  top?: Vec3Like;
}

export interface Measurement {
  ok: boolean;
  reason?: string;
  marksDone: number;
  next?: MarkKind;
  baseM: number;
  elevationDeg?: number;
  horizontalM?: number;
  slantM?: number;
  widthM?: number;
  topM?: number;
  thicknessM?: number;
  volumeM3?: number;
  type: CloudType;
  waterKg?: number;
  waterLowKg?: number;
  waterHighKg?: number;
  elephants?: number;
  rainMm?: number;
}

export function nextMark(marks: Marks): MarkKind | undefined {
  for (const k of MARK_ORDER) {
    if (!marks[k]) return k;
  }
  return undefined;
}

export function countMarks(marks: Marks): number {
  return MARK_ORDER.filter((k) => !!marks[k]).length;
}

/**
 * Compute everything the result card shows from whatever marks exist.
 * `baseM` comes from the air (Espy's rule); marks only supply angles.
 */
export function measure(marks: Marks, baseM: number, type: CloudType): Measurement {
  const out: Measurement = {
    ok: true,
    marksDone: countMarks(marks),
    next: nextMark(marks),
    baseM,
    type,
  };
  if (!marks.base) return out;

  const e = elevationDeg(marks.base);
  const dist = distanceFromBase(baseM, e);
  out.elevationDeg = e;
  if (!dist.ok) {
    out.ok = false;
    out.reason = dist.reason;
    return out;
  }
  out.horizontalM = dist.horizontalM;
  out.slantM = dist.slantM;

  if (marks.left && marks.right) {
    out.widthM = widthM(dist.slantM, angleBetweenDeg(marks.left, marks.right));
  }
  if (marks.top) {
    out.topM = topM(dist.horizontalM, elevationDeg(marks.top));
    out.thicknessM = thicknessM(out.topM, baseM);
  }
  if (out.widthM !== undefined && out.thicknessM !== undefined) {
    out.volumeM3 = volumeM3(out.widthM, out.thicknessM);
    out.waterKg = waterKg(out.volumeM3, type);
    const r = waterRangeKg(out.volumeM3, type);
    out.waterLowKg = r.low;
    out.waterHighKg = r.high;
    out.elephants = elephants(out.waterKg);
    out.rainMm = rainMm(type, out.thicknessM);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Formatting (shared by the card, the journal and the tests)
// ---------------------------------------------------------------------------

function groupThousands(n: number): string {
  const s = Math.round(n).toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Every number in `text` scaled by f (0..1), keeping its decimals and thousands
 * separators: countUpText("Cloud floor · 1,250 m", 0.5) → "Cloud floor · 625 m".
 * Used to count labels up as they appear; f ≥ 1 returns the text unchanged.
 */
export function countUpText(text: string, f: number): string {
  if (!(f < 1)) return text;
  const k = Math.max(0, f);
  return text.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g, (m) => {
    const dec = (m.split(".")[1] || "").length;
    const v = parseFloat(m.replace(/,/g, "")) * k;
    const s = v.toFixed(dec);
    if (m.indexOf(",") < 0) return s;
    const [i, d] = s.split(".");
    return groupThousands(parseFloat(i)) + (d ? "." + d : "");
  });
}

/** 925 → "925 m"; 1600 → "1.6 km"; 4800 → "4.8 km". */
export function formatLength(m: number): string {
  if (!isFinite(m)) return "–";
  if (Math.abs(m) >= 1000) return (m / 1000).toFixed(1) + " km";
  return groupThousands(m) + " m";
}

/** Rounds to two significant figures for "about" numbers: 103 → 100, 619.9 → 620, 1,239 → 1,200. */
export function roundAbout(n: number): number {
  if (!isFinite(n) || n === 0) return n;
  const mag = Math.pow(10, Math.floor(Math.log10(Math.abs(n))) - 1);
  return Math.round(n / mag) * mag;
}

/**
 * Litres of liquid water for massKg (1 kg = 1 litre), rounded like the tonnes so the
 * two always agree: 620 t → "620,000 litres"; 5,200 t → "5.2 million litres".
 */
export function formatLitres(massKg: number): string {
  const l = roundAbout(massKg / 1000) * 1000;
  if (l >= 1000000) {
    const m = l / 1000000;
    return (m >= 10 ? m.toFixed(0) : m.toFixed(1)) + " million litres";
  }
  return groupThousands(l) + " litres";
}

/** "≈ 620,000 litres" */
export function aboutLitresLine(kg: number): string {
  return "≈ " + formatLitres(kg);
}

/** "≈ 620 tonnes of water" */
export function aboutTonnesLine(kg: number): string {
  return "≈ " + groupThousands(roundAbout(kg / 1000)) + " tonnes of water";
}

/** "≈ 100 elephants" */
export function aboutElephantsLine(count: number): string {
  const n = Math.max(1, roundAbout(count));
  return "≈ " + groupThousands(n) + (n === 1 ? " elephant" : " elephants");
}

/** Height always in metres: "1,250 m". */
export function formatHeight(m: number): string {
  return groupThousands(m) + " m";
}

/** 301,600 kg → "302"; 9,500 kg → "9.5" (the number of tonnes, no unit). */
export function tonnesNumber(kg: number): string {
  const t = kg / 1000;
  if (t >= 100) return groupThousands(t);
  if (t >= 10) return t.toFixed(0);
  return t.toFixed(1);
}

/** 301,600 kg → "302 tonnes"; always the word, never "t". */
export function formatTonnes(kg: number): string {
  const n = tonnesNumber(kg);
  return n + (n === "1.0" ? " tonne" : " tonnes");
}

export function formatRain(mm: number): string {
  return mm < 10 ? mm.toFixed(1) + " mm" : mm.toFixed(0) + " mm";
}

export function formatTemp(c: number): string {
  return Math.round(c) + " °C";
}

/** "Air 31 °C · dew point 21 °C → cloud floor 1,250 m" */
export function airLine(airC: number, dewC: number): string {
  return (
    "Air " + formatTemp(airC) + " · dew point " + formatTemp(dewC) + " → cloud floor " + formatHeight(cloudBaseM(airC, dewC))
  );
}

// ---------------------------------------------------------------------------
// Preview sky stand-in: real clouds placed at 1/25 scale along true directions
// ---------------------------------------------------------------------------

export interface CloudSpec {
  id: string;
  label: string;
  /** Degrees, positive = to the right of straight ahead. */
  azimuthDeg: number;
  baseM: number;
  horizontalM: number;
  widthM: number;
  thicknessM: number;
  type: CloudType;
}

export const PREVIEW_CLOUDS: CloudSpec[] = [
  { id: "A", label: "Cloud A", azimuthDeg: 0, baseM: 1250, horizontalM: 4800, widthM: 1600, thicknessM: 925, type: "fair" },
  { id: "B", label: "Cloud B", azimuthDeg: 30, baseM: 1250, horizontalM: 6000, widthM: 2000, thicknessM: 2500, type: "towering" },
  { id: "C", label: "Cloud C", azimuthDeg: -35, baseM: 1250, horizontalM: 2500, widthM: 600, thicknessM: 400, type: "fair" },
];

export interface CloudLayoutCm {
  /** Centre of the flat bottom. */
  baseCenter: Vec3Like;
  /** Ends of the flat bottom, perpendicular to the view direction. */
  leftEdge: Vec3Like;
  rightEdge: Vec3Like;
  /** Highest point, above the base centre. */
  top: Vec3Like;
  /** Size of a flat-bottomed dome: diameter (x/z) and height (y), cm. */
  diameterCm: number;
  heightCm: number;
  /** Yaw (degrees about +Y) that turns −Z toward the cloud. */
  yawDeg: number;
}

/**
 * Eye-relative positions (cm, Lens axes: +X right, +Y up, −Z ahead) of the
 * key points of a preview cloud at the given scale. Add the eye position at
 * runtime so angles from the eye match the real cloud exactly.
 */
export function previewCloudLayout(c: CloudSpec, scale: number = PREVIEW_SCALE): CloudLayoutCm {
  const a = degToRad(c.azimuthDeg);
  const fwd = { x: Math.sin(a), z: -Math.cos(a) }; // horizontal direction to the cloud
  const right = { x: Math.cos(a), z: Math.sin(a) }; // perpendicular, to the viewer's right
  const s = scale * 100; // metres → preview cm
  const r = c.horizontalM * s;
  const y = c.baseM * s;
  const half = (c.widthM / 2) * s;
  const center = { x: fwd.x * r, y, z: fwd.z * r };
  return {
    baseCenter: center,
    leftEdge: { x: center.x - right.x * half, y, z: center.z - right.z * half },
    rightEdge: { x: center.x + right.x * half, y, z: center.z + right.z * half },
    top: { x: center.x, y: y + c.thicknessM * s, z: center.z },
    diameterCm: c.widthM * s,
    heightCm: c.thicknessM * s,
    yawDeg: -c.azimuthDeg,
  };
}
