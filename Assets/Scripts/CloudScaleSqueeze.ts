/**
 * CloudScaleSqueeze — "Squeeze it": all the water in the measured cloud pulled into
 * one floating ball of water, drawn at TRUE scale (a 620 t cloud → a ball 10.6 m
 * across) hanging in the sky below the cloud, over the rooftops.
 *
 * Owns: the water ball (WaterBall, built by buildWaterBall), the droplet stream
 * that flies from the cloud base into the ball while it grows (SqueezeDrops), the
 * two-line label under it (SqueezeLabel on a dark rounded backing), the grow /
 * wobble animation, and where all of it sits relative to the eye.
 * Passive view: the controller calls show() / hide() with the numbers already
 * computed by CloudMath. Must not: compute any cloud maths.
 * Expects @inputs: camera, glowMaterial (vertex-colour unlit, alpha blended).
 */
import {buildRainDrop, buildRoundedPanel, buildWaterBall} from "./CloudScaleMeshes"
import {makeText} from "./CloudScaleUIText"

const DEG = Math.PI / 180
const DROPS = 36

@component
export class CloudScaleSqueeze extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleSqueeze – the cloud\'s water as one true-scale ball</span>')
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
  @input
  @hint("Distance from the eye to the ball centre, in metres (the ball itself is drawn at its true size)")
  ballDistanceM: number = 75

  @input
  @hint("Degrees the ball sits left (−) or right (+) of the cloud base, so it clears the sky labels under the cloud")
  sideOffsetDeg: number = -4

  @input
  @hint("Degrees between the bottom of the ball and the cloud base (the ball hangs below the cloud)")
  gapBelowCloudDeg: number = 5

  @input
  @hint("The ball's bottom never sinks below this elevation (degrees), so it floats over the rooftops")
  minBottomElevationDeg: number = 1

  @input
  @hint("Seconds the droplets stream while the ball grows")
  @widget(new SliderWidget(1, 6, 0.1))
  growSeconds: number = 2.8

  @input
  @hint("Label distance from the eye (cm)")
  labelDistance: number = 120
  @ui.group_end

  private root!: SceneObject
  private ball!: SceneObject
  private drops: SceneObject[] = []
  private dropSeeds: number[] = []
  private label!: Text
  private labelRoot!: SceneObject
  private labelMat!: Material
  private mats: Material[] = []

  private visible = false
  private startedAt = -1
  private fromDir: vec3 = new vec3(0, 0.25, -1)
  private spreadDeg = 6
  private centre: vec3 = vec3.zero()
  private diameterCm = 0
  private shownDiameterCm = 0
  private text = ""

  onAwake(): void {
    if (!this.camera || !this.glowMaterial) {
      print("CloudScaleSqueeze: missing @input wiring (camera, glowMaterial)")
      return
    }
    this.root = global.scene.createSceneObject("SqueezeRoot")
    this.root.setParent(this.sceneObject)

    this.ball = global.scene.createSceneObject("WaterBall")
    this.ball.setParent(this.root)
    const rmv = this.ball.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildWaterBall()
    rmv.mainMaterial = this.cloneMat()

    const dropMesh = buildRainDrop([0.8, 0.94, 1, 0.95], [0.5, 0.8, 1, 0.8])
    const dropMat = this.cloneMat()
    const dropsRoot = global.scene.createSceneObject("SqueezeDrops")
    dropsRoot.setParent(this.root)
    for (let i = 0; i < DROPS; i++) {
      const so = global.scene.createSceneObject("SqueezeDrop_" + i)
      so.setParent(dropsRoot)
      const r = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      r.mesh = dropMesh
      r.mainMaterial = dropMat
      so.enabled = false
      this.drops.push(so)
      this.dropSeeds.push(((i * 7919) % 97) / 97)
    }

    this.labelRoot = global.scene.createSceneObject("SqueezeLabelRoot")
    this.labelRoot.setParent(this.root)
    const back = global.scene.createSceneObject("SqueezeLabelBacking")
    back.setParent(this.labelRoot)
    back.getTransform().setLocalPosition(new vec3(0, 0, -0.05))
    const br = back.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    br.mesh = buildRoundedPanel(50, 8, 1.6, [0.05, 0.12, 0.2, 0.62])
    this.labelMat = this.cloneMat()
    br.mainMaterial = this.labelMat
    this.label = makeText(this.labelRoot, "SqueezeLabel", "", {
      role: "Headline2",
      widthCm: 48,
      heightCm: 7.2,
      distanceCm: this.labelDistance,
      align: "center",
      wrap: true
    })

    this.root.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /**
   * Shows the ball for massKg of water already turned into a diameter (m) by CloudMath.
   * baseDir: eye → cloud base mark; halfWidthDeg: half the cloud's angular width.
   */
  show(diameterM: number, line1: string, line2: string, baseDir: vec3, halfWidthDeg: number): void {
    if (!this.root) return
    const eye = this.eyePos()
    const d = baseDir.normalize()
    this.fromDir = d
    this.spreadDeg = Math.min(12, Math.max(2, halfWidthDeg * 0.7))
    this.diameterCm = Math.max(1, diameterM * 100)
    this.text = line1 + "\n" + line2
    this.label.text = this.text

    // Hang the ball below the cloud base, along the same compass direction.
    const dist = this.ballDistanceM * 100
    const radiusDeg = Math.atan(this.diameterCm / 2 / dist) / DEG
    const baseEl = Math.asin(Math.max(-1, Math.min(1, d.y))) / DEG
    let bottomEl = baseEl - this.gapBelowCloudDeg - 2 * radiusDeg
    bottomEl = Math.max(bottomEl, this.minBottomElevationDeg)
    const el = (bottomEl + radiusDeg) * DEG
    const az = Math.atan2(d.x, -d.z) + this.sideOffsetDeg * DEG
    const dir = new vec3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
    this.centre = eye.add(dir.uniformScale(dist))

    // Label just under the ball, at reading distance.
    const lEl = (bottomEl - 3.2) * DEG
    const lDir = new vec3(Math.sin(az) * Math.cos(lEl), Math.sin(lEl), -Math.cos(az) * Math.cos(lEl))
    const lp = eye.add(lDir.uniformScale(this.labelDistance))
    const lt = this.labelRoot.getTransform()
    lt.setWorldPosition(lp)
    lt.setWorldRotation(quat.lookAt(eye.sub(lp).normalize(), vec3.up()))

    if (!this.visible) {
      this.shownDiameterCm = 0
      this.startedAt = getTime()
    } else {
      // Already squeezed (e.g. cloud type changed): re-stream into the new size.
      this.startedAt = getTime() - this.growSeconds * 0.35
    }
    this.visible = true
    this.root.enabled = true
    this.tick()
  }

  hide(): void {
    this.visible = false
    this.startedAt = -1
    if (this.root) this.root.enabled = false
  }

  get isVisible(): boolean {
    return this.visible
  }

  get labelText(): string {
    return this.visible ? this.text : ""
  }

  /** Ball diameter in cm once fully grown (0 when hidden). */
  get ballDiameterCm(): number {
    return this.visible ? this.diameterCm : 0
  }

  /** World position of the ball centre (cm). */
  get ballCentre(): vec3 {
    return this.centre
  }

  /** True once the droplets have finished and the ball is full size. */
  get isFull(): boolean {
    return this.visible && getTime() - this.startedAt >= this.growSeconds
  }

  private tick(): void {
    if (!this.visible || !this.root) return
    const eye = this.eyePos()
    const t = getTime() - this.startedAt
    const p = Math.min(1, Math.max(0, t / this.growSeconds))
    // Volume grows with the water poured in; the diameter follows its cube root.
    const filled = p * p * (3 - 2 * p)
    const want = this.diameterCm * Math.cbrt(Math.max(0.0001, filled))
    this.shownDiameterCm += (want - this.shownDiameterCm) * Math.min(1, getDeltaTime() * 10)
    if (p >= 1) this.shownDiameterCm = this.diameterCm
    const wob = p >= 1 ? 0.012 * Math.sin(getTime() * 2.1) : 0.03 * Math.sin(getTime() * 9)
    const r = this.shownDiameterCm / 2
    const bt = this.ball.getTransform()
    bt.setWorldPosition(this.centre)
    bt.setWorldRotation(quat.lookAt(eye.sub(this.centre).normalize(), vec3.up()))
    bt.setWorldScale(new vec3(r * (1 + wob), r * (1 - wob), r))

    // Droplets stream from the cloud base (and its width) into the ball while it grows.
    const streaming = t < this.growSeconds
    const toBall = this.centre.sub(eye)
    const reach = toBall.length * 1.8
    for (let i = 0; i < this.drops.length; i++) {
      const so = this.drops[i]
      if (!streaming) {
        so.enabled = false
        continue
      }
      const seed = this.dropSeeds[i]
      const flight = 0.9
      const local = (t + seed * flight) % flight
      const launched = t - local
      if (launched < 0 || launched > this.growSeconds - flight * 0.3) {
        so.enabled = false
        continue
      }
      const u = local / flight
      const sideDeg = (seed * 2 - 1) * this.spreadDeg
      const startDir = quat.angleAxis(sideDeg * DEG, vec3.up()).multiplyVec3(this.fromDir)
      const start = eye.add(startDir.uniformScale(reach))
      const end = this.centre
      // Ease in: drops accelerate as they fall.
      const pos = start.add(end.sub(start).uniformScale(u * u))
      const moveDir = end.sub(start).normalize()
      const toEye = eye.sub(pos).normalize()
      const tr = so.getTransform()
      tr.setWorldPosition(pos)
      tr.setWorldRotation(quat.lookAt(toEye, moveDir.uniformScale(-1)))
      const s = eye.distance(pos) * 0.0042
      tr.setWorldScale(new vec3(s, s, s))
      so.enabled = true
    }

    // Label fades in once the ball is full.
    const a = Math.min(1, Math.max(0, (t - this.growSeconds * 0.85) / 0.6))
    this.label.textFill.color = new vec4(1, 1, 1, a)
    this.labelMat.mainPass.baseColor = new vec4(1, 1, 1, a)
    const lt = this.labelRoot.getTransform()
    const lp = lt.getWorldPosition()
    lt.setWorldRotation(quat.lookAt(eye.sub(lp).normalize(), vec3.up()))
  }

  private cloneMat(): Material {
    const m = this.glowMaterial.clone()
    this.mats.push(m)
    return m
  }

  private eyePos(): vec3 {
    return this.camera.getTransform().getWorldPosition()
  }
}
