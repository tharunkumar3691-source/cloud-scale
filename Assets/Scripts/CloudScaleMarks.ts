/**
 * CloudScaleMarks — what the user drew on the sky.
 *
 * Owns: the glowing light-yellow mark visuals (a line along the base for the
 * base mark, dots at the left / right edges and the top), dashed guide lines
 * from just below the eye to each mark, and the aiming reticle (a ring about
 * 2 cm across at 1 m, bright over a cloud, dim otherwise).
 * Expects @inputs: camera, glowMaterial. Passive view: the controller pushes
 * marks via setMarks(); the reticle is driven by showReticle()/hideReticle().
 * Must not: decide mark order or compute measurements.
 */
import {Vec3Like} from "./Core/CloudMath"
import {RGBA, MeshAccum, buildGlowDisc, buildRing} from "./CloudScaleMeshes"

export interface MarkView {
  kind: "base" | "left" | "right" | "top"
  point: Vec3Like
  eye: Vec3Like
}

/** Draw mark dots after the preview clouds so a cloud never covers them. */
const DOT_RENDER_ORDER = 50

function v(p: Vec3Like): vec3 {
  return new vec3(p.x, p.y, p.z)
}

@component
export class CloudScaleMarks extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleMarks – mark dots, base line, guide lines, reticle</span>')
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
  @input("vec4", "{1.0, 0.93, 0.55, 1.0}")
  @hint("Mark colour (light yellow reads on a white cloud)")
  @widget(new ColorWidget())
  markColor: vec4 = new vec4(1.0, 0.93, 0.55, 1.0)

  @input
  @hint("Mark dot diameter in cm when seen at 1 m (scaled with distance so it keeps the same apparent size)")
  @widget(new SliderWidget(0.5, 4, 0.1))
  dotSizeAt1m: number = 1.6

  @input
  @hint("Reticle ring diameter in cm when seen at 1 m")
  @widget(new SliderWidget(1, 5, 0.1))
  reticleSizeAt1m: number = 2

  @input
  @hint("Half-width of the base line, in degrees seen from the eye")
  @widget(new SliderWidget(1, 10, 0.5))
  baseLineHalfDeg: number = 4

  @input
  @hint("Number of dashes on each guide line")
  @widget(new SliderWidget(8, 60, 1))
  dashCount: number = 28
  @ui.group_end

  private dots: {[k: string]: SceneObject} = {}
  private dotPoints: {[k: string]: vec3 | null} = {}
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
    const c = this.markColor
    const core: RGBA = [c.x, c.y, c.z, 1]
    const glow: RGBA = [c.x, c.y, c.z, 0]
    const discMesh = buildGlowDisc(core, glow)
    const mat = this.glowMaterial.clone()
    // Dots sit on the cloud's centre line (the top dot is inside the cloud mesh), so they draw
    // without a depth test, after the clouds. Only the dots: the guide lines cross the result
    // card and must stay depth-tested.
    const dotMat = this.glowMaterial.clone()
    dotMat.mainPass.depthTest = false
    dotMat.mainPass.depthWrite = false
    for (const k of ["left", "right", "top"]) {
      const so = global.scene.createSceneObject("MarkDot_" + k)
      so.setParent(this.sceneObject)
      const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = discMesh
      rmv.mainMaterial = dotMat
      rmv.setRenderOrder(DOT_RENDER_ORDER)
      so.enabled = false
      this.dots[k] = so
      this.dotPoints[k] = null
    }
    const lines = global.scene.createSceneObject("MarkLines")
    lines.setParent(this.sceneObject)
    this.lineRmv = lines.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    this.lineRmv.mainMaterial = mat
    this.lineRmv.mesh = new MeshAccum().build()

    this.reticle = global.scene.createSceneObject("AimReticle")
    this.reticle.setParent(this.sceneObject)
    const rr = this.reticle.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rr.mesh = buildRing([1, 1, 1, 1], 0.28)
    this.reticleMat = this.glowMaterial.clone()
    rr.mainMaterial = this.reticleMat
    this.reticle.enabled = false

    this.createEvent("UpdateEvent").bind(() => this.faceCamera())
  }

  /** Redraws every mark from scratch. */
  setMarks(marks: MarkView[]): void {
    for (const k of Object.keys(this.dots)) {
      this.dots[k].enabled = false
      this.dotPoints[k] = null
    }
    const acc = new MeshAccum()
    const c = this.markColor
    const solid: RGBA = [c.x, c.y, c.z, 1]
    const soft: RGBA = [c.x, c.y, c.z, 0.35]
    const up = vec3.up()
    for (const m of marks) {
      const p = v(m.point)
      const eye = v(m.eye)
      const toP = p.sub(eye)
      const dist = toP.length
      const dir = toP.normalize()
      let side = dir.cross(up)
      if (side.length < 1e-4) side = vec3.right()
      side = side.normalize()
      const faceUp = side.cross(dir).normalize()
      if (m.kind === "base") {
        const half = dist * Math.tan((this.baseLineHalfDeg * Math.PI) / 180)
        const a = p.sub(side.uniformScale(half))
        const b = p.add(side.uniformScale(half))
        const t = dist * 0.0035
        acc.ribbon(a, b, faceUp, faceUp, t * 4, t * 4, soft, soft)
        acc.ribbon(a, b, faceUp, faceUp, t, t, solid, solid)
      } else {
        this.dotPoints[m.kind] = p
        this.dots[m.kind].enabled = true
      }
      this.appendGuide(acc, eye, p, side, solid)
    }
    this.lineRmv.mesh = acc.build()
    this.faceCamera()
  }

  /** Shows the reticle at a world point; bright when it is over a cloud. */
  showReticle(point: vec3, bright: boolean): void {
    this.reticlePoint = point
    this.reticleBright = bright
    this.reticle.enabled = true
    this.reticleMat.mainPass.baseColor = bright ? new vec4(1, 1, 0.85, 1) : new vec4(1, 1, 1, 0.35)
  }

  hideReticle(): void {
    this.reticlePoint = null
    if (this.reticle) this.reticle.enabled = false
  }

  get reticleIsBright(): boolean {
    return this.reticle && this.reticle.enabled && this.reticleBright
  }

  /** Dashed guide line from a point just below and in front of the eye to the mark. */
  private appendGuide(acc: MeshAccum, eye: vec3, p: vec3, side: vec3, color: RGBA): void {
    const toP = p.sub(eye).normalize()
    const flat = new vec3(toP.x, 0, toP.z)
    const fwd = flat.length > 1e-4 ? flat.normalize() : new vec3(0, 0, -1)
    const start = eye.add(fwd.uniformScale(35)).add(new vec3(0, -22, 0))
    const seg = p.sub(start)
    const n = Math.max(4, Math.round(this.dashCount))
    for (let i = 0; i < n; i++) {
      const t0 = i / n
      const t1 = (i + 0.55) / n
      const a = start.add(seg.uniformScale(t0))
      const b = start.add(seg.uniformScale(t1))
      const wa = Math.max(0.25, a.sub(eye).length * 0.0022)
      const wb = Math.max(0.25, b.sub(eye).length * 0.0022)
      const alpha = 0.35 + 0.45 * t0
      const col: RGBA = [color[0], color[1], color[2], alpha]
      acc.ribbon(a, b, side, side, wa, wb, col, col)
    }
  }

  private faceCamera(): void {
    if (!this.camera) return
    const eye = this.camera.getTransform().getWorldPosition()
    for (const k of Object.keys(this.dots)) {
      const p = this.dotPoints[k]
      if (!p) continue
      const t = this.dots[k].getTransform()
      const d = eye.distance(p)
      const r = (this.dotSizeAt1m / 2) * (d / 100)
      t.setWorldPosition(p)
      t.setWorldRotation(quat.lookAt(eye.sub(p).normalize(), vec3.up()))
      t.setWorldScale(new vec3(r, r, r))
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
