/**
 * CloudScaleMeshes — code-authored geometry (MeshBuilder) for Cloud Scale.
 *
 * Owns: vertex/index generation for the puffy cloud dome, the cloud-floor grid,
 * glow discs, rings, ribbons (lines / dashes), the measuring glass and the arrow.
 * Every mesh uses the layout position(3) + color(4) and is drawn with the
 * vertex-colour UberUnlit materials (CloudScaleCloudMat / CloudScaleGlowMat).
 * Must not: create SceneObjects or hold state. Callers own placement.
 */

export type RGBA = [number, number, number, number]

/** Simple accumulator so helpers can append quads/triangles and build once. */
export class MeshAccum {
  verts: number[] = []
  indices: number[] = []
  count = 0

  vertex(x: number, y: number, z: number, c: RGBA): number {
    this.verts.push(x, y, z, c[0], c[1], c[2], c[3])
    return this.count++
  }

  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d)
  }

  /** Ribbon quad from p0 to p1, offset ±side*w/2 (w can differ per end). */
  ribbon(p0: vec3, p1: vec3, side0: vec3, side1: vec3, w0: number, w1: number, c0: RGBA, c1: RGBA): void {
    const a = p0.add(side0.uniformScale(w0 / 2))
    const b = p0.sub(side0.uniformScale(w0 / 2))
    const c = p1.sub(side1.uniformScale(w1 / 2))
    const d = p1.add(side1.uniformScale(w1 / 2))
    const ia = this.vertex(a.x, a.y, a.z, c0)
    const ib = this.vertex(b.x, b.y, b.z, c0)
    const ic = this.vertex(c.x, c.y, c.z, c1)
    const id = this.vertex(d.x, d.y, d.z, c1)
    this.quad(ia, ib, ic, id)
  }

  build(): RenderMesh {
    const mb = new MeshBuilder([
      {name: "position", components: 3},
      {name: "color", components: 4}
    ])
    mb.topology = MeshTopology.Triangles
    mb.indexType = MeshIndexType.UInt16
    if (this.count > 0) {
      mb.appendVerticesInterleaved(this.verts)
      mb.appendIndices(this.indices)
    }
    mb.updateMesh()
    return mb.getMesh()
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/** Deterministic pseudo-random (mulberry32). */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Unit cumulus with a flat bottom, built from overlapping puffs (cauliflower look).
 * The base rim reaches radius 0.5 at y = 0 straight left and right (where the
 * edge marks go) and the crown peaks at (0, 1, 0) (the top mark).
 * Scale the visual by (diameter, height, diameter).
 */
export function buildCloudDome(seed: number): RenderMesh {
  const acc = new MeshAccum()
  const rnd = seededRandom(seed)
  const sun = new vec3(-0.35, 0.85, 0.4).normalize()
  const puffs: {c: vec3; rxz: number; ry: number}[] = []
  // Base ring: wide puffs whose outer edge touches the rim (radius 0.5).
  const nBase = 7
  const rot0 = rnd() * Math.PI * 2
  for (let i = 0; i < nBase; i++) {
    const a = rot0 + (i / nBase) * Math.PI * 2 + (rnd() - 0.5) * 0.35
    const r = 0.17 + rnd() * 0.05
    const d = 0.5 - r
    puffs.push({c: new vec3(d * Math.cos(a), 0.1 + rnd() * 0.06, d * Math.sin(a)), rxz: r, ry: 0.2 + rnd() * 0.06})
  }
  // Make sure the base reaches the rim straight left and right (x = ±0.5).
  for (const sx of [-1, 1]) puffs.push({c: new vec3(sx * 0.31, 0.08, 0), rxz: 0.19, ry: 0.22})
  // Core.
  puffs.push({c: new vec3(0, 0.2, 0), rxz: 0.33, ry: 0.3})
  // Middle tier.
  const nMid = 5
  const rot1 = rnd() * Math.PI * 2
  for (let i = 0; i < nMid; i++) {
    const a = rot1 + (i / nMid) * Math.PI * 2 + (rnd() - 0.5) * 0.5
    const d = 0.16 + rnd() * 0.06
    puffs.push({c: new vec3(d * Math.cos(a), 0.42 + rnd() * 0.08, d * Math.sin(a)), rxz: 0.16 + rnd() * 0.05, ry: 0.2 + rnd() * 0.05})
  }
  // Upper tier.
  const nUp = 3
  const rot2 = rnd() * Math.PI * 2
  for (let i = 0; i < nUp; i++) {
    const a = rot2 + (i / nUp) * Math.PI * 2
    const d = 0.08 + rnd() * 0.05
    puffs.push({c: new vec3(d * Math.cos(a), 0.64 + rnd() * 0.06, d * Math.sin(a)), rxz: 0.13 + rnd() * 0.03, ry: 0.17 + rnd() * 0.03})
  }
  // Crown: peaks exactly at y = 1 above the centre.
  puffs.push({c: new vec3(0, 0.84, 0), rxz: 0.12, ry: 0.16})

  const nLat = 10
  const nLon = 16
  const under: RGBA = [0.74, 0.78, 0.86, 1] // flat, slightly bluish-grey base like a real cumulus
  for (const p of puffs) {
    const rows: number[][] = []
    for (let j = 0; j <= nLat; j++) {
      const phi = -Math.PI / 2 + (j / nLat) * Math.PI
      const row: number[] = []
      for (let i = 0; i <= nLon; i++) {
        const th = (i / nLon) * Math.PI * 2
        const n = new vec3(Math.cos(phi) * Math.cos(th), Math.sin(phi), Math.cos(phi) * Math.sin(th))
        const x = p.c.x + n.x * p.rxz
        let y = p.c.y + n.y * p.ry
        const z = p.c.z + n.z * p.rxz
        let col: RGBA
        if (y <= 0) {
          y = 0
          col = under
        } else {
          // Brighter on top and towards the sun, greyer low down.
          const lit = clamp01(0.62 + 0.28 * Math.max(0, n.dot(sun)) + 0.22 * Math.min(1, y))
          col = [lit, lit, clamp01(lit + 0.04), 1]
        }
        row.push(acc.vertex(x, y, z, col))
      }
      rows.push(row)
    }
    for (let j = 0; j < nLat; j++) {
      for (let i = 0; i < nLon; i++) acc.quad(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1])
    }
  }
  return acc.build()
}

/**
 * Cloud-floor grid built once for a floor height of `hCm` (default 4000 cm).
 * Lies in the local XZ plane at y = 0, centred on the eye. Lines fade to 0
 * above `maxElevDeg` and below `minElevDeg` (angles seen from the eye h below).
 * Scale the root uniformly by h/hCm to move the floor; the fading stays correct.
 */
export function buildFloorGrid(hCm: number = 4000, minElevDeg: number = 6, maxElevDeg: number = 45): RenderMesh {
  const acc = new MeshAccum()
  const rMin = hCm / Math.tan((maxElevDeg * Math.PI) / 180)
  const rMax = hCm / Math.tan((minElevDeg * Math.PI) / 180)
  const spacing = hCm * 0.4
  const n = Math.ceil(rMax / spacing)
  const color = [0.55, 0.82, 1.0]
  const alphaAt = (x: number, z: number): number => {
    const r = Math.sqrt(x * x + z * z)
    if (r < rMin || r > rMax) return 0
    const e = (Math.atan2(hCm, r) * 180) / Math.PI
    const high = clamp01((maxElevDeg - e) / 10) // fades in below 45°, full by 35°
    const low = clamp01((e - minElevDeg) / 6) // fades in above 6°, full by 12°
    return 0.9 * Math.min(high, low)
  }
  const widthAt = (x: number, z: number): number => Math.max(15, 0.005 * Math.sqrt(x * x + z * z))
  const up = new vec3(0, 1, 0)
  for (let axis = 0; axis < 2; axis++) {
    for (let k = -n; k <= n; k++) {
      const c = k * spacing
      for (let s = -n; s < n; s++) {
        const t0 = s * spacing
        const t1 = (s + 1) * spacing
        const p0 = axis === 0 ? new vec3(c, 0, t0) : new vec3(t0, 0, c)
        const p1 = axis === 0 ? new vec3(c, 0, t1) : new vec3(t1, 0, c)
        const pm = p0.add(p1).uniformScale(0.5)
        const a0 = alphaAt(p0.x, p0.z)
        const a1 = alphaAt(p1.x, p1.z)
        const am = alphaAt(pm.x, pm.z)
        if (a0 <= 0 && a1 <= 0 && am <= 0) continue
        const dir = p1.sub(p0).normalize()
        const side = dir.cross(up).normalize()
        // Two halves so the fade follows the midpoint too.
        const cA: RGBA = [color[0], color[1], color[2], a0]
        const cM: RGBA = [color[0], color[1], color[2], am]
        const cB: RGBA = [color[0], color[1], color[2], a1]
        acc.ribbon(p0, pm, side, side, widthAt(p0.x, p0.z), widthAt(pm.x, pm.z), cA, cM)
        acc.ribbon(pm, p1, side, side, widthAt(pm.x, pm.z), widthAt(p1.x, p1.z), cM, cB)
      }
    }
  }
  return acc.build()
}

/** Soft glowing disc of radius 1 in the XY plane (faces +Z). */
export function buildGlowDisc(core: RGBA, glow: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const n = 32
  const c = acc.vertex(0, 0, 0, [1, 1, 0.9, 1])
  const inner: number[] = []
  const outer: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    inner.push(acc.vertex(0.38 * Math.cos(a), 0.38 * Math.sin(a), 0, core))
    outer.push(acc.vertex(Math.cos(a), Math.sin(a), 0, glow))
  }
  for (let i = 0; i < n; i++) {
    acc.tri(c, inner[i], inner[i + 1])
    acc.quad(inner[i], outer[i], outer[i + 1], inner[i + 1])
  }
  return acc.build()
}

/** Thin ring (radius 1) in the XY plane with soft edges. */
export function buildRing(color: RGBA, thickness: number = 0.22): RenderMesh {
  const acc = new MeshAccum()
  const n = 40
  const r0 = 1 - thickness
  const rm = 1 - thickness / 2
  const clear: RGBA = [color[0], color[1], color[2], 0]
  const a: number[] = []
  const b: number[] = []
  const c: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2
    a.push(acc.vertex(r0 * Math.cos(t), r0 * Math.sin(t), 0, clear))
    b.push(acc.vertex(rm * Math.cos(t), rm * Math.sin(t), 0, color))
    c.push(acc.vertex(Math.cos(t), Math.sin(t), 0, clear))
  }
  for (let i = 0; i < n; i++) {
    acc.quad(a[i], b[i], b[i + 1], a[i + 1])
    acc.quad(b[i], c[i], c[i + 1], b[i + 1])
  }
  return acc.build()
}

/** Flat arrow pointing +X in the XY plane, about 1 unit long. */
export function buildArrow(color: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const tip = acc.vertex(0.5, 0, 0, color)
  const l = acc.vertex(0.0, 0.42, 0, color)
  const r = acc.vertex(0.0, -0.42, 0, color)
  acc.tri(tip, l, r)
  const s0 = acc.vertex(0.02, 0.15, 0, color)
  const s1 = acc.vertex(-0.5, 0.15, 0, [color[0], color[1], color[2], color[3] * 0.4])
  const s2 = acc.vertex(-0.5, -0.15, 0, [color[0], color[1], color[2], color[3] * 0.4])
  const s3 = acc.vertex(0.02, -0.15, 0, color)
  acc.quad(s0, s1, s2, s3)
  return acc.build()
}

/** Open cylinder wall (radius r, height h, base at y = 0) plus a bottom disc. */
export function buildGlassShell(radius: number, height: number, wall: RGBA, rim: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const n = 40
  const lo: number[] = []
  const hi: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    // Brighter at the silhouette edges (fake fresnel), faint in the middle.
    const edge = Math.abs(Math.cos(a))
    const c: RGBA = [wall[0], wall[1], wall[2], wall[3] * (0.45 + 0.55 * edge)]
    lo.push(acc.vertex(radius * Math.cos(a), 0, radius * Math.sin(a), c))
    hi.push(acc.vertex(radius * Math.cos(a), height, radius * Math.sin(a), c))
  }
  for (let i = 0; i < n; i++) acc.quad(lo[i], hi[i], hi[i + 1], lo[i + 1])
  // Rim and base rings.
  const up = new vec3(0, 1, 0)
  for (const y of [0, height]) {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2
      const a1 = ((i + 1) / n) * Math.PI * 2
      const p0 = new vec3(radius * Math.cos(a0), y, radius * Math.sin(a0))
      const p1 = new vec3(radius * Math.cos(a1), y, radius * Math.sin(a1))
      acc.ribbon(p0, p1, up, up, 0.25, 0.25, rim, rim)
    }
  }
  const bc = acc.vertex(0, 0, 0, [wall[0], wall[1], wall[2], wall[3] * 0.6])
  const ring: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    ring.push(acc.vertex(radius * Math.cos(a), 0, radius * Math.sin(a), [wall[0], wall[1], wall[2], wall[3] * 0.6]))
  }
  for (let i = 0; i < n; i++) acc.tri(bc, ring[i], ring[i + 1])
  return acc.build()
}

/** Closed unit-height water column (radius r, y from 0 to 1) with a bright top surface. */
export function buildWaterColumn(radius: number, body: RGBA, top: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const n = 40
  const lo: number[] = []
  const hi: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    lo.push(acc.vertex(radius * Math.cos(a), 0, radius * Math.sin(a), body))
    hi.push(acc.vertex(radius * Math.cos(a), 1, radius * Math.sin(a), body))
  }
  for (let i = 0; i < n; i++) acc.quad(lo[i], hi[i], hi[i + 1], lo[i + 1])
  const tc = acc.vertex(0, 1, 0, top)
  const tr: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    tr.push(acc.vertex(radius * Math.cos(a), 1, radius * Math.sin(a), top))
  }
  for (let i = 0; i < n; i++) acc.tri(tc, tr[i + 1], tr[i])
  return acc.build()
}

/**
 * Millimetre scale ticks on the front (+Z) of a glass: one tick per `stepCm`,
 * longer ticks every `majorEvery` steps. Ticks face +Z, starting at x = x0.
 */
export function buildScaleTicks(heightCm: number, stepCm: number, majorEvery: number, x0: number, z: number, color: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const steps = Math.round(heightCm / stepCm)
  const right = new vec3(1, 0, 0)
  for (let i = 0; i <= steps; i++) {
    const y = i * stepCm
    const major = i % majorEvery === 0
    const len = major ? 1.6 : 0.8
    const thick = major ? 0.16 : 0.09
    const p0 = new vec3(x0, y - thick / 2, z)
    const p1 = new vec3(x0, y + thick / 2, z)
    // A horizontal bar: build as a ribbon from bottom to top edge, width = len along +X.
    acc.ribbon(p0.add(right.uniformScale(len / 2)), p1.add(right.uniformScale(len / 2)), right, right, len, len, color, color)
  }
  return acc.build()
}

/** Filled ellipse (fan) in the XY plane at z. */
function ellipseFan(acc: MeshAccum, cx: number, cy: number, rx: number, ry: number, z: number, c: RGBA, n: number = 24): void {
  const mid = acc.vertex(cx, cy, z, c)
  const ring: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    ring.push(acc.vertex(cx + rx * Math.cos(a), cy + ry * Math.sin(a), z, c))
  }
  for (let i = 0; i < n; i++) acc.tri(mid, ring[i], ring[i + 1])
}

/** Axis-aligned filled rectangle in the XY plane at z. */
function rect(acc: MeshAccum, x0: number, y0: number, x1: number, y1: number, z: number, c: RGBA): void {
  const a = acc.vertex(x0, y0, z, c)
  const b = acc.vertex(x1, y0, z, c)
  const d = acc.vertex(x1, y1, z, c)
  const e = acc.vertex(x0, y1, z, c)
  acc.quad(a, b, d, e)
}

/**
 * Flat elephant icon facing left, in the XY plane (faces +Z), about 1 unit wide
 * and 0.8 tall, centred on the origin. `ear` is drawn slightly in front.
 */
export function buildElephant(body: RGBA, ear: RGBA): RenderMesh {
  const acc = new MeshAccum()
  ellipseFan(acc, 0.08, 0.06, 0.36, 0.24, 0, body) // body
  ellipseFan(acc, -0.3, 0.14, 0.19, 0.18, 0, body) // head
  for (const x of [-0.16, -0.02, 0.15, 0.29]) rect(acc, x - 0.055, -0.36, x + 0.055, -0.05, 0, body) // legs
  // Trunk: a tapering ribbon curling down from the head.
  const pts = [
    new vec3(-0.44, 0.1, 0),
    new vec3(-0.52, 0.0, 0),
    new vec3(-0.55, -0.12, 0),
    new vec3(-0.55, -0.24, 0),
    new vec3(-0.5, -0.32, 0)
  ]
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pts[i + 1].sub(pts[i]).normalize()
    const side = new vec3(-d.y, d.x, 0)
    const w0 = 0.12 - i * 0.015
    acc.ribbon(pts[i], pts[i + 1], side, side, w0, w0 - 0.015, body, body)
  }
  // Tail.
  acc.ribbon(new vec3(0.43, 0.1, 0), new vec3(0.5, -0.08, 0), new vec3(1, 0.3, 0).normalize(), new vec3(1, 0.3, 0).normalize(), 0.04, 0.03, body, body)
  ellipseFan(acc, -0.2, 0.15, 0.12, 0.16, 0.002, ear) // ear, in front
  return acc.build()
}

/** Raindrop in the XY plane (faces +Z): round bottom of radius 1 at the origin, tip at y = 2.2. */
export function buildRainDrop(core: RGBA, edge: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const mid = acc.vertex(0, 0.15, 0, core)
  const ring: number[] = [acc.vertex(0, 2.2, 0, edge)]
  const n = 20
  // From 150° round the bottom to 390° (= 30°), so the tip joins the upper flanks.
  for (let i = 0; i <= n; i++) {
    const a = ((150 + (240 * i) / n) * Math.PI) / 180
    ring.push(acc.vertex(Math.cos(a), Math.sin(a), 0, edge))
  }
  ring.push(ring[0])
  for (let i = 0; i < ring.length - 1; i++) acc.tri(mid, ring[i], ring[i + 1])
  return acc.build()
}

/**
 * Photo-like cumulus made of soft textured puffs (impostor sprites), for the
 * preview stand-in sky. Each puff is a quad facing `eye` (given in the cloud
 * root's local space, cm), sorted back to front, coloured brighter on top and
 * on the sun side, bluish-grey at the flat base. The silhouette spans
 * x = ±D/2 at the base and reaches y = H at the crown, so the measuring box
 * still frames it. Layout: position(3) + color(4) + texture0(2); draw with the
 * textured CloudScaleSpriteMat (CloudPuff.png).
 */
export function buildCloudSprites(seed: number, D: number, H: number, eye: vec3): RenderMesh {
  const rnd = seededRandom(seed * 31 + 7)
  // u, v, w in units: x/z in diameters (|x| <= 0.5), y in heights (0..1); r in diameters.
  const puffs: {x: number; y: number; z: number; r: number}[] = []
  const minDim = Math.min(D, H * 1.6)
  const ru = (lo: number, hi: number): number => (lo + rnd() * (hi - lo)) * minDim / D
  // Flat base: many puffs whose lower edge sits on y = 0.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2
    const r = ru(0.11, 0.16)
    const d = Math.sqrt(rnd()) * (0.5 - r * 0.8)
    puffs.push({x: d * Math.cos(a), y: -1, z: d * Math.sin(a), r})
  }
  for (const sx of [-1, 1]) {
    const r = ru(0.12, 0.14)
    puffs.push({x: sx * (0.5 - r * 0.78), y: -1, z: 0, r})
  }
  // Body.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2
    const d = Math.sqrt(rnd()) * 0.3
    puffs.push({x: d * Math.cos(a), y: 0.28 + rnd() * 0.3, z: d * Math.sin(a), r: ru(0.14, 0.2)})
  }
  // Cauliflower tops.
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2
    const d = Math.sqrt(rnd()) * 0.2
    puffs.push({x: d * Math.cos(a), y: 0.58 + rnd() * 0.2, z: d * Math.sin(a), r: ru(0.1, 0.15)})
  }
  // Crown: its top edge reaches y = H.
  puffs.push({x: 0, y: -2, z: 0, r: ru(0.1, 0.12)})

  const VIS = 0.78 // visible radius of the puff texture as a fraction of the quad half-size
  type Sprite = {c: vec3; half: number; col: RGBA; rot: number; dist: number}
  const sprites: Sprite[] = []
  const sun = new vec3(-0.5, 0.75, 0.45).normalize()
  for (const p of puffs) {
    const rCm = p.r * D
    let yCm: number
    if (p.y === -1) yCm = rCm * 0.82
    else if (p.y === -2) yCm = H - rCm * VIS
    else yCm = p.y * H
    const c = new vec3(p.x * D, yCm, p.z * D)
    const h = clamp01(yCm / H)
    const dir = new vec3(p.x * 2, h * 2 - 0.6, p.z * 2)
    const side = dir.length > 0.001 ? dir.normalize().dot(sun) : 0
    const lum = clamp01(0.7 + 0.27 * h + 0.1 * side)
    const grey = 1 - h
    const col: RGBA = [clamp01(lum - 0.05 * grey), clamp01(lum - 0.02 * grey), clamp01(lum + 0.04 * grey), 1]
    sprites.push({c, half: rCm / VIS, col, rot: rnd() * Math.PI * 2, dist: c.distance(eye)})
  }
  sprites.sort((a, b) => b.dist - a.dist)

  const mb = new MeshBuilder([
    {name: "position", components: 3},
    {name: "color", components: 4},
    {name: "texture0", components: 2}
  ])
  mb.topology = MeshTopology.Triangles
  mb.indexType = MeshIndexType.UInt16
  const verts: number[] = []
  const idx: number[] = []
  let n = 0
  const worldUp = new vec3(0, 1, 0)
  for (const s of sprites) {
    const f = eye.sub(s.c).normalize()
    let right = worldUp.cross(f)
    right = right.length < 0.001 ? new vec3(1, 0, 0) : right.normalize()
    const up = f.cross(right).normalize()
    const cr = Math.cos(s.rot)
    const sr = Math.sin(s.rot)
    const R = right.uniformScale(cr).add(up.uniformScale(sr)).uniformScale(s.half)
    const U = up.uniformScale(cr).sub(right.uniformScale(sr)).uniformScale(s.half)
    const corners: [vec3, number, number][] = [
      [s.c.sub(R).sub(U), 0, 0],
      [s.c.add(R).sub(U), 1, 0],
      [s.c.add(R).add(U), 1, 1],
      [s.c.sub(R).add(U), 0, 1]
    ]
    for (const [p, u, v] of corners) verts.push(p.x, p.y, p.z, s.col[0], s.col[1], s.col[2], s.col[3], u, v)
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    n += 4
  }
  mb.appendVerticesInterleaved(verts)
  mb.appendIndices(idx)
  mb.updateMesh()
  return mb.getMesh()
}

/**
 * Preview-only daytime sky: an inward-facing dome of radius `radiusCm` around
 * the eye, deep blue at the zenith to pale haze at the horizon. Alpha is 0 below
 * `fadeLowDeg` and 1 above `fadeHighDeg`, so the street below stays visible.
 */
export function buildSkyDome(radiusCm: number, fadeLowDeg: number = 1, fadeHighDeg: number = 16): RenderMesh {
  const acc = new MeshAccum()
  const zen = [0.2, 0.47, 0.86]
  const mid = [0.42, 0.66, 0.93]
  const hor = [0.78, 0.87, 0.95]
  const colorAt = (e: number): RGBA => {
    const t = clamp01(e / 90)
    let c: number[]
    if (t < 0.22) {
      const k = t / 0.22
      c = [hor[0] + (mid[0] - hor[0]) * k, hor[1] + (mid[1] - hor[1]) * k, hor[2] + (mid[2] - hor[2]) * k]
    } else {
      const k = Math.pow((t - 0.22) / 0.78, 0.8)
      c = [mid[0] + (zen[0] - mid[0]) * k, mid[1] + (zen[1] - mid[1]) * k, mid[2] + (zen[2] - mid[2]) * k]
    }
    const a = clamp01((e - fadeLowDeg) / (fadeHighDeg - fadeLowDeg))
    return [c[0], c[1], c[2], a * a * (3 - 2 * a)]
  }
  const lats = [-2, 0, 1, 3, 5, 7, 9, 11, 13, 16, 20, 25, 32, 40, 50, 62, 75, 90]
  const nLon = 48
  const rows: number[][] = []
  for (const e of lats) {
    const er = (e * Math.PI) / 180
    const row: number[] = []
    for (let i = 0; i <= nLon; i++) {
      const th = (i / nLon) * Math.PI * 2
      row.push(acc.vertex(radiusCm * Math.cos(er) * Math.cos(th), radiusCm * Math.sin(er), radiusCm * Math.cos(er) * Math.sin(th), colorAt(e)))
    }
    rows.push(row)
  }
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < nLon; i++) acc.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])
  }
  return acc.build()
}

/** Where the cloud sits inside a cut-out photo texture (UV, v = 0 at the bottom). */
export interface PhotoFrame {
  u0: number
  u1: number
  v0: number
  v1: number
}

/**
 * Upright photo billboard for the preview stand-in sky: one quad turned about Y
 * to face `eye` (cloud-root local space, cm). The cloud inside the photo
 * (`frame`) spans x = ±D/2 at y = 0 up to y = H, so the measuring box and the
 * key points still frame it. Layout: position(3) + color(4) + texture0(2).
 */
export function buildCloudBillboard(D: number, H: number, eye: vec3, frame: PhotoFrame): RenderMesh {
  let f = new vec3(eye.x, 0, eye.z)
  f = f.length < 0.001 ? new vec3(0, 0, 1) : f.normalize()
  const right = new vec3(0, 1, 0).cross(f).normalize()
  const wq = D / (frame.u1 - frame.u0)
  const hq = H / (frame.v1 - frame.v0)
  const xl = -D / 2 - frame.u0 * wq
  const yb = -frame.v0 * hq
  const corner = (u: number, v: number): vec3 => right.uniformScale(xl + u * wq).add(new vec3(0, yb + v * hq, 0))
  const mb = new MeshBuilder([
    {name: "position", components: 3},
    {name: "color", components: 4},
    {name: "texture0", components: 2}
  ])
  mb.topology = MeshTopology.Triangles
  mb.indexType = MeshIndexType.UInt16
  const verts: number[] = []
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = corner(u, v)
    verts.push(p.x, p.y, p.z, 1, 1, 1, 1, u, v)
  }
  mb.appendVerticesInterleaved(verts)
  mb.appendIndices([0, 1, 2, 0, 2, 3])
  mb.updateMesh()
  return mb.getMesh()
}

/** Unit quad in the XY plane (x, y in -0.5..0.5), facing +Z, white, UV 0..1. */
export function buildUnitQuad(): RenderMesh {
  const mb = new MeshBuilder([
    {name: "position", components: 3},
    {name: "color", components: 4},
    {name: "texture0", components: 2}
  ])
  mb.topology = MeshTopology.Triangles
  mb.indexType = MeshIndexType.UInt16
  const verts: number[] = []
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) verts.push(u - 0.5, v - 0.5, 0, 1, 1, 1, 1, u, v)
  mb.appendVerticesInterleaved(verts)
  mb.appendIndices([0, 1, 2, 0, 2, 3])
  mb.updateMesh()
  return mb.getMesh()
}

/**
 * A ball of water seen from +Z (unit radius, front hemisphere only, so alpha blending
 * needs no sorting). Vertex colours fake the look of a big floating water drop:
 * clear blue-tinted core, bright fresnel rim, a sky-coloured top, a darker refracted
 * ground band low inside, a bright caustic crescent at the bottom and a sun glint
 * up-left. Face the object's +Z at the eye (quat.lookAt(toEye, up)).
 */
export function buildWaterBall(rings: number = 40, segs: number = 56): RenderMesh {
  const acc = new MeshAccum()
  const sun = new vec3(-0.42, 0.62, 0.66).normalize()
  const idx: number[][] = []
  const mix = (a: number[], b: number[], t: number): number[] => a.map((v, k) => v + (b[k] - v) * t)
  for (let i = 0; i <= rings; i++) {
    // polar angle from the view axis: 0 = facing the eye, 90° = silhouette
    const th = ((i / rings) * 92 * Math.PI) / 180
    const row: number[] = []
    for (let j = 0; j <= segs; j++) {
      const ph = (j / segs) * Math.PI * 2
      const n = new vec3(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th))
      const ndv = Math.max(0, n.z)
      const fres = Math.pow(1 - ndv, 2.2)
      const inner = 1 - fres
      let c = mix([0.42, 0.63, 0.84, 0.6], [0.86, 0.95, 1.0, 0.95], fres)
      // A water ball is a lens: it shows the world upside down, so the ground
      // (dark green-grey, with a sharp inverted horizon) fills the top inside and
      // the bright sky the bottom.
      const sstep = (e0: number, e1: number, x: number): number => {
        const t = clamp01((x - e0) / (e1 - e0))
        return t * t * (3 - 2 * t)
      }
      const groundW = sstep(0.08, 0.3, n.y) * inner
      c = mix(c, [0.2, 0.27, 0.23, 0.86], groundW * 0.85)
      c = mix(c, [0.36, 0.42, 0.36, 0.86], sstep(0.55, 0.95, n.y) * inner * 0.5)
      c = mix(c, [0.8, 0.9, 1.0, 0.74], sstep(0.0, 0.55, -n.y) * inner * 0.8)
      // caustic crescent: light focused through the ball, low and inside the rim
      const cr = Math.max(0, -n.y - 0.5) * Math.max(0, 1 - Math.abs(ndv - 0.42) * 3)
      c = mix(c, [1, 1, 1, 0.96], Math.min(1, cr * 2.4))
      // sun glint
      const spec = Math.pow(Math.max(0, n.dot(sun)), 60)
      c = mix(c, [1, 1, 1, 1], Math.min(1, spec * 1.4))
      row.push(acc.vertex(n.x, n.y, n.z, [c[0], c[1], c[2], clamp01(c[3])]))
    }
    idx.push(row)
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) acc.quad(idx[i][j], idx[i + 1][j], idx[i + 1][j + 1], idx[i][j + 1])
  }
  return acc.build()
}

/** Flat rounded-corner panel (w × h, corner radius r), centred, facing +Z. */
export function buildRoundedPanel(w: number, h: number, r: number, color: RGBA): RenderMesh {
  const acc = new MeshAccum()
  const centre = acc.vertex(0, 0, 0, color)
  const pts: number[] = []
  const corners = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, 90],
    [-w / 2 + r, -h / 2 + r, 180],
    [w / 2 - r, -h / 2 + r, 270]
  ]
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= 6; k++) {
      const a = ((a0 + (90 * k) / 6) * Math.PI) / 180
      pts.push(acc.vertex(cx + r * Math.cos(a), cy + r * Math.sin(a), 0, color))
    }
  }
  for (let i = 0; i < pts.length; i++) acc.tri(centre, pts[i], pts[(i + 1) % pts.length])
  return acc.build()
}
