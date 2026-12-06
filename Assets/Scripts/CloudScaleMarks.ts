/**
 * CloudScaleMarks — what the user drew on the sky, in the style of the concept video.
 *
 * Owns: the overlay around the marked cloud, built from the marks' directions
 * on a sphere at the base mark's distance:
 * - a white "cloud floor" line along the base with the label "Cloud floor · 1,250 m",
 * - glowing cyan corner dots (bottom corners after the left / right edges, top corners after the top),
 * - a cyan box (sides and top) once all four marks are in, with a faint centre cross,
 * - a width dimension line under the cloud with "1.6 km wide",
 * - "4.8 km away" under the floor label, then above a vertical bracket left of the box,
 * plus the aiming reticle (a ring about 2 cm across at 1 m, bright over a cloud).
 * Animation (display only): new lines draw themselves (the box goes up the left side,
 * across the top and down the right), new corner dots pop, and new labels fade in
 * while their numbers count up. labelText() always returns the final string.
 * Everything draws on top of the clouds (no depth test, render order 50).
 * Expects @inputs: camera, glowMaterial. Passive view: the controller pushes
 * marks and label strings via setMarks(); the reticle via showReticle()/hideReticle().
 * Must not: decide mark order or compute measurements.
 */
import {Vec3Like, countUpText} from "./Core/CloudMath"
import {RGBA, MeshAccum, buildGlowDisc, buildRing} from "./CloudScaleMeshes"
import {makeText} from "./CloudScaleUIText"

export interface MarkView {
  kind: "base" | "left" | "right" | "top"
  point: Vec3Like
  eye: Vec3Like
}

export interface MarkLabels {
  /** "Cloud floor · 1,250 m" */
  floor: string
  /** "4.8 km away" ("" before the base mark) */
  away: string
  /** "1.6 km wide" ("" before both edges) */
  wide: string
}

/** Draw the overlay after the preview clouds so a cloud never covers it. */
const OVERLAY_RENDER_ORDER = 50
/** Label text is sized for this distance, then scaled to its real distance. */
const TEXT_DESIGN_DISTANCE = 110
const DEG = Math.PI / 180

/** Sky label layout rect (cm at TEXT_DESIGN_DISTANCE). */
const LABEL_W = 44
const LABEL_H = 2.6
/** Seconds: label fade-in, number count-up, line draw, dot pop. */
const LABEL_FADE = 0.45
const COUNT_UP = 0.9
const LINE_GROW = 0.5
const DOT_POP = 0.45

interface Segment {
  key: string
  p: vec3
  q: vec3
  col: RGBA
  width: number
  glow?: RGBA
}

const easeOut = (x: number): number => {
  const k = Math.max(0, Math.min(1, x))
  return 1 - Math.pow(1 - k, 3)
}

const CORNERS = ["bl", "br", "tl", "tr"]
const LABELS = ["floor", "away", "wide"]

function v(p: Vec3Like): vec3 {
  return new vec3(p.x, p.y, p.z)
}

@component
export class CloudScaleMarks extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleMarks – cyan box, corner dots, sky labels, reticle</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("The world camera (eye)")
  camera!: SceneObject

  @input
  @hint("Vertex-colour unlit material with alpha blending (cloned per use)")
  glowMaterial!: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input("vec4", "{0.25, 0.95, 1.0, 1.0}")
  @hint("Box and corner-dot colour (cyan, as in the concept video)")
  @widget(new ColorWidget())
  boxColor: vec4 = new vec4(0.25, 0.95, 1.0, 1.0)

  @input("vec4", "{1.0, 1.0, 1.0, 1.0}")
  @hint("Cloud floor line, dimension lines and label colour")
  @widget(new ColorWidget())
  lineColor: vec4 = new vec4(1.0, 1.0, 1.0, 1.0)

  @input
  @hint("Corner dot diameter in cm when seen at 1 m (scaled with distance so it keeps the same apparent size)")
  @widget(new SliderWidget(0.5, 4, 0.1))
  dotSizeAt1m: number = 1.4

  @input
  @hint("Reticle ring diameter in cm when seen at 1 m")
  @widget(new SliderWidget(1, 5, 0.1))
  reticleSizeAt1m: number = 2

  @input
  @hint("Half-width of the cloud floor line before the edges are marked, in degrees seen from the eye")
  @widget(new SliderWidget(1, 10, 0.5))
  baseLineHalfDeg: number = 4

  @input
  @hint("Line width in degrees seen from the eye")
  @widget(new SliderWidget(0.03, 0.4, 0.01))
  lineWidthDeg: number = 0.12
  @ui.group_end

  private dots: {[k: string]: SceneObject} = {}
  private dotPoints: {[k: string]: vec3 | null} = {}
  private labels: {[k: string]: Text} = {}
  private labelPoints: {[k: string]: vec3 | null} = {}
  private labelFinal: {[k: string]: string} = {}
  private labelAt: {[k: string]: number} = {}
  private labelShown: {[k: string]: string} = {}
  private dotAt: {[k: string]: number} = {}
  private segs: Segment[] = []
  private segAt: {[k: string]: number} = {}
  private segEye: vec3 = vec3.zero()
  private linesGrowing = false
  private lineRmv!: RenderMeshVisual
  private reticle!: SceneObject
  private reticleMat!: Material
  private reticlePoint: vec3 | null = null
  private reticleBright = false

  onAwake(): void {
    if (!this.camera || !this.glowMaterial) {
      print("CloudScaleMarks: missing @input wiring (camera, glowMaterial)")
      return
    }
    // Line meshes are authored in world coordinates, so this root stays at the world origin.
    const rootT = this.sceneObject.getTransform()
    rootT.setWorldPosition(vec3.zero())
    rootT.setWorldRotation(quat.quatIdentity())
    rootT.setWorldScale(vec3.one())

    // The overlay sits on the cloud (the top corners are inside the cloud mesh), so it
    // draws without a depth test, after the clouds.
    const overlayMat = this.glowMaterial.clone()
    overlayMat.mainPass.depthTest = false
    overlayMat.mainPass.depthWrite = false

    const c = this.boxColor
    const discMesh = buildGlowDisc([c.x, c.y, c.z, 1], [c.x, c.y, c.z, 0])
    for (const k of CORNERS) {
      const so = global.scene.createSceneObject("MarkDot_" + k)
      so.setParent(this.sceneObject)
      const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = discMesh
      rmv.mainMaterial = overlayMat
      rmv.setRenderOrder(OVERLAY_RENDER_ORDER + 1)
      so.enabled = false
      this.dots[k] = so
      this.dotPoints[k] = null
    }

    const lines = global.scene.createSceneObject("MarkLines")
    lines.setParent(this.sceneObject)
    this.lineRmv = lines.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    this.lineRmv.mainMaterial = overlayMat
    this.lineRmv.setRenderOrder(OVERLAY_RENDER_ORDER)
    this.lineRmv.mesh = new MeshAccum().build()

    const names: {[k: string]: string} = {floor: "SkyFloorLabel", away: "SkyAwayLabel", wide: "SkyWideLabel"}
    for (const k of LABELS) {
      const t = makeText(this.sceneObject, names[k], "", {
        role: "HeadlineXL",
        widthCm: LABEL_W,
        heightCm: LABEL_H,
        align: "center",
        color: this.lineColor
      })
      t.depthTest = false
      // A dark outline keeps the labels readable over bright cloud and sky.
      t.outlineSettings.enabled = true
      t.outlineSettings.size = 0.3
      t.outlineSettings.fill.color = new vec4(0.02, 0.08, 0.16, 0.85)
      t.setRenderOrder(OVERLAY_RENDER_ORDER + 2)
      t.getSceneObject().enabled = false
      this.labels[k] = t
      this.labelPoints[k] = null
    }

    this.reticle = global.scene.createSceneObject("AimReticle")
    this.reticle.setParent(this.sceneObject)
    const rr = this.reticle.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rr.mesh = buildRing([1, 1, 1, 1], 0.28)
    this.reticleMat = this.glowMaterial.clone()
    rr.mainMaterial = this.reticleMat
    this.reticle.enabled = false

    this.createEvent("UpdateEvent").bind(() => {
      this.animate()
      this.faceCamera()
    })
  }

  /** Redraws the whole overlay from the marks (in any order) and the label strings. */
  setMarks(marks: MarkView[], labels: MarkLabels): void {
    const now = getTime()
    const prevDots: {[k: string]: boolean} = {}
    for (const k of CORNERS) prevDots[k] = this.dotPoints[k] !== null && this.dotPoints[k] !== undefined
    const prevLabels = this.labelShown
    this.labelShown = {}
    const prevSegKeys: {[k: string]: boolean} = {}
    for (const sg of this.segs) prevSegKeys[sg.key] = true
    this.segs = []
    for (const k of CORNERS) {
      this.dots[k].enabled = false
      this.dotPoints[k] = null
    }
    for (const k of LABELS) {
      this.labels[k].getSceneObject().enabled = false
      this.labelPoints[k] = null
    }
    const byKind: {[k: string]: MarkView} = {}
    for (const m of marks) byKind[m.kind] = m
    const base = byKind["base"]
    if (!base) {
      this.lineRmv.mesh = new MeshAccum().build()
      this.linesGrowing = false
      return
    }

    // Directions from the eye, as azimuth (radians, + = right of −Z) and elevation.
    const eye = v(base.eye)
    const dist = v(base.point).sub(eye).length
    const angles = (m: MarkView): {az: number; el: number} => {
      const d = v(m.point).sub(v(m.eye)).normalize()
      return {az: Math.atan2(d.x, -d.z), el: Math.asin(Math.max(-1, Math.min(1, d.y)))}
    }
    const b = angles(base)
    const at = (az: number, el: number, d: number = dist): vec3 =>
      eye.add(new vec3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).uniformScale(d))

    const hasEdges = !!byKind["left"] && !!byKind["right"]
    let azL = b.az - this.baseLineHalfDeg * DEG
    let azR = b.az + this.baseLineHalfDeg * DEG
    if (byKind["left"]) azL = angles(byKind["left"]).az
    if (byKind["right"]) azR = angles(byKind["right"]).az
    const elB = b.el
    const elT = byKind["top"] ? angles(byKind["top"]).el : null

    this.segEye = eye
    const w = dist * Math.tan(this.lineWidthDeg * DEG)
    const lc = this.lineColor
    const bc = this.boxColor
    const white: RGBA = [lc.x, lc.y, lc.z, 0.95]
    const whiteSoft: RGBA = [lc.x, lc.y, lc.z, 0.7]
    const cyan: RGBA = [bc.x, bc.y, bc.z, 0.95]
    const cyanGlow: RGBA = [bc.x, bc.y, bc.z, 0.18]
    // New segments (keys not drawn before) grow from p to q after their delay.
    const line = (key: string, delay: number, p: vec3, q: vec3, col: RGBA, width: number, glow?: RGBA): void => {
      this.segs.push({key, p, q, col, width, glow})
      if (!prevSegKeys[key]) this.segAt[key] = now + delay
    }
    const label = (k: string, delay: number, text: string, p: vec3, rightAligned: boolean = false): void => {
      if (!text) return
      if (prevLabels[k] !== text) this.labelAt[k] = now + delay
      this.placeLabel(k, text, p, rightAligned)
    }
    const dot = (k: string, delay: number, p: vec3): void => {
      if (!prevDots[k]) this.dotAt[k] = now + delay
      this.placeDot(k, p)
    }

    // Cloud floor line along the base, with its label just below the middle.
    const bl = at(azL, elB)
    const br = at(azR, elB)
    line("floor", 0, bl, br, white, w * 1.4, [lc.x, lc.y, lc.z, 0.15])
    label("floor", 0.15, labels.floor, at((azL + azR) / 2, elB - 1.5 * DEG))

    if (hasEdges) {
      dot("bl", 0, bl)
      dot("br", 0, br)
      // Width dimension line under the cloud, with end ticks and its label.
      const elW = elB - 3.0 * DEG
      const tick = 0.55 * DEG
      line("wDim", 0.15, at(azL, elW), at(azR, elW), whiteSoft, w)
      line("wTickL", 0.1, at(azL, elW - tick), at(azL, elW + tick), whiteSoft, w)
      line("wTickR", 0.4, at(azR, elW - tick), at(azR, elW + tick), whiteSoft, w)
      label("wide", 0.4, labels.wide, at((azL + azR) / 2, elW - 1.5 * DEG))
    }

    if (hasEdges && elT !== null) {
      // The cyan box: two sides and the top, with corner dots and a faint centre cross.
      const tl = at(azL, elT)
      const tr = at(azR, elT)
      line("boxL", 0, bl, tl, cyan, w, cyanGlow)
      line("boxTop", 0.4, tl, tr, cyan, w, cyanGlow)
      line("boxR", 0.8, tr, br, cyan, w, cyanGlow)
      line("boxBase", 0, bl, br, cyan, w * 0.6)
      dot("tl", 0.4, tl)
      dot("tr", 0.8, tr)
      const azC = (azL + azR) / 2
      const elC = (elB + elT) / 2
      const cross = 0.6 * DEG
      const faint: RGBA = [lc.x, lc.y, lc.z, 0.45]
      line("crossH", 1.2, at(azC - cross, elC), at(azC + cross, elC), faint, w * 0.7)
      line("crossV", 1.2, at(azC, elC - cross), at(azC, elC + cross), faint, w * 0.7)
      // Distance bracket left of the box, its label just above it.
      const azD = azL - 2.2 * DEG
      const tickW = 0.5 * DEG
      line("brk", 0.9, at(azD, elB), at(azD, elT), whiteSoft, w)
      line("brkB", 0.9, at(azD - tickW, elB), at(azD + tickW, elB), whiteSoft, w)
      line("brkT", 1.3, at(azD - tickW, elT), at(azD + tickW, elT), whiteSoft, w)
      label("away", 1.0, labels.away, at(azD + 0.6 * DEG, elT + 1.5 * DEG))
    } else if (labels.away) {
      // Before the top is marked: the distance sits under the floor label (under the width label once the edges are in).
      label("away", 0.3, labels.away, at((azL + azR) / 2, elB - (hasEdges ? 6.0 : 3.1) * DEG))
    }

    this.rebuildLines(now)
    this.animate()
    this.faceCamera()
  }

  /** Shows the reticle at a world point; bright when it is over a cloud. */
  showReticle(point: vec3, bright: boolean): void {
    this.reticlePoint = point
    this.reticleBright = bright
    this.reticle.enabled = true
    this.reticleMat.mainPass.baseColor = bright ? new vec4(0.85, 1, 1, 1) : new vec4(1, 1, 1, 0.35)
  }

  hideReticle(): void {
    this.reticlePoint = null
    if (this.reticle) this.reticle.enabled = false
  }

  get reticleIsBright(): boolean {
    return this.reticle && this.reticle.enabled && this.reticleBright
  }

  /** Text of a sky label ("floor", "away" or "wide"), or "" when hidden. */
  labelText(kind: "floor" | "away" | "wide"): string {
    const t = this.labels[kind]
    return t && t.getSceneObject().enabled ? this.labelFinal[kind] || "" : ""
  }

  private placeDot(k: string, p: vec3): void {
    this.dotPoints[k] = p
    this.dots[k].enabled = true
  }

  /** Right-aligned labels end at the point; centred labels are centred on it. */
  private placeLabel(k: string, text: string, p: vec3, rightAligned: boolean = false): void {
    if (!text) return
    const t = this.labels[k]
    this.labelFinal[k] = text
    this.labelShown[k] = text
    t.getSceneObject().enabled = true
    this.labelPoints[k] = p
    ;(t as any).cloudScaleRightAligned = rightAligned
  }

  /** Builds the line mesh; segments still in their grow window are drawn part-way. */
  private rebuildLines(now: number): void {
    const acc = new MeshAccum()
    const eye = this.segEye
    let growing = false
    for (const sg of this.segs) {
      const at = this.segAt[sg.key]
      const f = at === undefined ? 1 : easeOut((now - at) / LINE_GROW)
      if (f < 1) growing = true
      if (f <= 0.001) continue
      const q = sg.p.add(sg.q.sub(sg.p).uniformScale(f))
      const view = sg.p.add(q).uniformScale(0.5).sub(eye).normalize()
      let side = q.sub(sg.p).cross(view)
      side = side.length > 1e-6 ? side.normalize() : vec3.up()
      if (sg.glow) acc.ribbon(sg.p, q, side, side, sg.width * 4, sg.width * 4, sg.glow, sg.glow)
      acc.ribbon(sg.p, q, side, side, sg.width, sg.width, sg.col, sg.col)
    }
    this.lineRmv.mesh = acc.build()
    this.linesGrowing = growing
  }

  /** Per-frame display animation: growing lines, label fade + count-up. */
  private animate(): void {
    const now = getTime()
    if (this.linesGrowing) this.rebuildLines(now)
    for (const k of LABELS) {
      const t = this.labels[k]
      if (!t || !t.getSceneObject().enabled) continue
      const at = this.labelAt[k] ?? -1e9
      const a = easeOut((now - at) / LABEL_FADE)
      const shown = countUpText(this.labelFinal[k] || "", easeOut((now - at) / COUNT_UP))
      if (t.text !== shown) t.text = shown
      const c = this.lineColor
      t.textFill.color = new vec4(c.x, c.y, c.z, a)
      t.outlineSettings.fill.color = new vec4(0.02, 0.08, 0.16, 0.85 * a)
    }
  }

  /** 1 when settled; starts large and settles back when a dot first appears. */
  private dotPop(k: string, now: number): number {
    const at = this.dotAt[k]
    if (at === undefined) return 1
    const f = (now - at) / DOT_POP
    if (f < 0) return 0
    if (f >= 1) return 1
    return 1 + 1.4 * Math.pow(1 - f, 2)
  }

  private faceCamera(): void {
    if (!this.camera) return
    const eye = this.camera.getTransform().getWorldPosition()
    for (const k of CORNERS) {
      const p = this.dotPoints[k]
      if (!p) continue
      const t = this.dots[k].getTransform()
      const d = eye.distance(p)
      const r = (this.dotSizeAt1m / 2) * (d / 100) * this.dotPop(k, getTime())
      t.setWorldPosition(p)
      t.setWorldRotation(quat.lookAt(eye.sub(p).normalize(), vec3.up()))
      t.setWorldScale(new vec3(r, r, r))
    }
    for (const k of LABELS) {
      const p = this.labelPoints[k]
      if (!p) continue
      const so = this.labels[k].getSceneObject()
      const t = so.getTransform()
      const grow = 0.88 + 0.12 * easeOut((getTime() - (this.labelAt[k] ?? -1e9)) / LABEL_FADE)
      const s = (eye.distance(p) / TEXT_DESIGN_DISTANCE) * grow
      const rot = quat.lookAt(eye.sub(p).normalize(), vec3.up())
      // Right-aligned text has its layout rect centred on the object: shift it left by half its width.
      const shift = (this.labels[k] as any).cloudScaleRightAligned ? rot.multiplyVec3(new vec3((-LABEL_W / 2) * s, 0, 0)) : vec3.zero()
      t.setWorldPosition(p.add(shift))
      t.setWorldRotation(rot)
      t.setWorldScale(new vec3(s, s, s))
    }
    if (this.reticlePoint && this.reticle.enabled) {
      const p = this.reticlePoint
      const t = this.reticle.getTransform()
      const d = eye.distance(p)
      const r = (this.reticleSizeAt1m / 2) * (d / 100)
      t.setWorldPosition(p)
      t.setWorldRotation(quat.lookAt(eye.sub(p).normalize(), vec3.up()))
      t.setWorldScale(new vec3(r, r, r))
    }
  }
}
