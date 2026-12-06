/**
 * CloudScaleSqueeze — "Squeeze it": all the water in the measured cloud pulled into
 * one floating ball of water, drawn at TRUE scale (a 620-tonne cloud → a ball 10.6 m
 * across) hanging in the sky below the cloud, over the rooftops.
 *
 * Owns: the water ball (WaterBall, built by buildWaterBall), the droplet stream
 * that drips out of the cloud base and curves into the ball while it grows
 * (SqueezeDrops: varied sizes, paths and timing, stretched by speed), the
 * three-line label under it (SqueezeLabel on a dark rounded backing), the grow /
 * jiggle animation, and where all of it sits relative to the eye.
 * Passive view: the controller calls show() / hide() with the numbers already
 * computed by CloudMath. Must not: compute any cloud maths.
 * Expects @inputs: camera, glowMaterial (vertex-colour unlit, alpha blended).
 */
import {buildRainDrop, buildWaterBall} from "./CloudScaleMeshes"
import {makeLegible, makeText, setTextAlpha} from "./CloudScaleUIText"

const DEG = Math.PI / 180
const DROPS = 60

/** Fixed per-drop randomness, so the stream looks natural but plays the same every time. */
interface DropSpec {
  across: number // -1..1 across the cloud base
  lift: number // 0..1 how far up inside the cloud it starts
  size: number // relative size
  flight: number // seconds from forming to merging
  offset: number // first launch delay (s)
  gap: number // pause before it launches again (s)
  curve: number // -1..1 which way it curves in
  swirl: number // 0..1 phase of its swirl round the ball
  land: number // 0..1 where on the ball it lands
}

function rand01(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Point on a cubic Bézier curve. */
function bezier(a: vec3, b: vec3, c: vec3, d: vec3, t: number): vec3 {
  const m = 1 - t
  return a
    .uniformScale(m * m * m)
    .add(b.uniformScale(3 * m * m * t))
    .add(c.uniformScale(3 * m * t * t))
    .add(d.uniformScale(t * t * t))
}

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
  private dropSpecs: DropSpec[] = []
  private dropCycle: number[] = []
  /** Ball jiggle: a damped spring kicked by drops landing and by the final fill. */
  private jiggle = 0
  private jiggleVel = 0
  private settled = false
  private label!: Text
  private labelRoot!: SceneObject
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
      const mist = i % 5 === 4 // every fifth drop is a small, quick mist droplet
      this.dropSpecs.push({
        across: rand01(i, 1) * 2 - 1,
        lift: rand01(i, 2),
        size: mist ? 0.35 + 0.2 * rand01(i, 3) : 0.6 + 0.75 * rand01(i, 3),
        flight: mist ? 0.75 + 0.3 * rand01(i, 4) : 1.0 + 0.6 * rand01(i, 4),
        offset: 0.6 * rand01(i, 5),
        gap: 0.05 + 0.35 * rand01(i, 6),
        curve: rand01(i, 7) * 2 - 1,
        swirl: rand01(i, 8),
        land: rand01(i, 9)
      })
      this.dropCycle.push(-1)
    }

    this.labelRoot = global.scene.createSceneObject("SqueezeLabelRoot")
    this.labelRoot.setParent(this.root)
    this.label = makeText(this.labelRoot, "SqueezeLabel", "", {
      role: "Headline1",
      widthCm: 60,
      heightCm: 11.4,
      distanceCm: this.labelDistance,
      align: "center",
      wrap: true
    })
    // A soft dark backing that hugs the three lines (fades with the text).
    makeLegible(this.label, {outline: 0.2, backing: 0.62, padX: 1.6, padY: 0.9})

    this.root.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /**
   * Shows the ball for massKg of water already turned into a diameter (m) by CloudMath.
   * baseDir: eye → cloud base mark; halfWidthDeg: half the cloud's angular width.
   */
  show(diameterM: number, lines: string[], baseDir: vec3, halfWidthDeg: number): void {
    if (!this.root) return
    const eye = this.eyePos()
    const d = baseDir.normalize()
    this.fromDir = d
    this.spreadDeg = Math.min(12, Math.max(2, halfWidthDeg * 0.7))
    this.diameterCm = Math.max(1, diameterM * 100)
    this.text = lines.join("\n")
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
    const lEl = (bottomEl - 4.2) * DEG
    const lDir = new vec3(Math.sin(az) * Math.cos(lEl), Math.sin(lEl), -Math.cos(az) * Math.cos(lEl))
    const lp = eye.add(lDir.uniformScale(this.labelDistance))
    const lt = this.labelRoot.getTransform()
    lt.setWorldPosition(lp)
    lt.setWorldRotation(quat.lookAt(eye.sub(lp).normalize(), vec3.up()))

    this.settled = false
    for (let i = 0; i < this.dropCycle.length; i++) this.dropCycle[i] = -1
    if (!this.visible) {
      this.shownDiameterCm = 0
      this.jiggle = 0
      this.jiggleVel = 0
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
    const now = getTime()
    const dt = Math.min(0.05, Math.max(0.001, getDeltaTime()))
    if (p >= 1 && !this.settled) {
      // The last of the water arrives: the ball overshoots and settles like a real drop.
      this.settled = true
      this.jiggleVel += 0.6
    }
    // Damped spring (about 2.2 wobbles a second, dying away over ~2 s), kicked by landing drops below.
    const k = 190
    const c = 3
    this.jiggleVel += (-k * this.jiggle - c * this.jiggleVel) * dt
    this.jiggle += this.jiggleVel * dt
    // A water ball never sits perfectly still: two slow, out-of-step breaths.
    const breath = 0.006 * Math.sin(now * 1.7) + 0.004 * Math.sin(now * 2.9 + 1.3)
    const sx = 1 + this.jiggle + breath
    const sy = 1 - this.jiggle * 0.9 - breath * 0.8
    const r = this.shownDiameterCm / 2
    const bt = this.ball.getTransform()
    bt.setWorldPosition(this.centre.add(new vec3(0, -this.jiggle * r * 0.15, 0)))
    bt.setWorldRotation(quat.lookAt(eye.sub(this.centre).normalize(), vec3.up()))
    bt.setWorldScale(new vec3(r * sx, r * sy, r))

    // Droplets: each forms at the cloud base, drips down, then curves into the ball.
    const toBall = this.centre.sub(eye)
    const reach = toBall.length * 1.8
    const toBallDir = toBall.normalize()
    let side = toBallDir.cross(vec3.up())
    side = side.length > 1e-4 ? side.normalize() : vec3.right()
    const upish = side.cross(toBallDir).normalize()
    const landR = Math.max(1, this.shownDiameterCm * 0.42)
    let landed = 0
    for (let i = 0; i < this.drops.length; i++) {
      const so = this.drops[i]
      const d = this.dropSpecs[i]
      const period = d.flight + d.gap
      const tt = t - d.offset
      if (tt < 0) {
        so.enabled = false
        continue
      }
      const cycle = Math.floor(tt / period)
      const local = tt - cycle * period
      const launched = d.offset + cycle * period
      if (local > d.flight || launched > this.growSeconds - d.flight * 0.35) {
        if (local > d.flight && this.dropCycle[i] === cycle) {
          // It just merged: count the splash once.
          this.dropCycle[i] = -2 - cycle
          landed += d.size
        }
        so.enabled = false
        continue
      }
      this.dropCycle[i] = cycle
      const u = local / d.flight
      // Start: somewhere across the cloud base, a little way up into the cloud.
      const sideDeg = d.across * this.spreadDeg
      const startDir = quat.angleAxis(sideDeg * DEG, vec3.up()).multiplyVec3(this.fromDir)
      const start = eye.add(startDir.uniformScale(reach)).add(new vec3(0, d.lift * reach * 0.02, 0))
      // End: a point on the ball's face, not its exact centre.
      const ang = d.land * Math.PI * 2
      const end = this.centre
        .add(side.uniformScale(Math.cos(ang) * landR * 0.6))
        .add(upish.uniformScale(Math.sin(ang) * landR * 0.6))
      const span = end.sub(start)
      const len = span.length
      // Control points: first fall straight down (gravity), then swing in from the side.
      const c1 = start.add(new vec3(0, -len * (0.25 + 0.15 * d.lift), 0))
      const swing = side.uniformScale(d.curve * len * 0.22).add(upish.uniformScale(len * 0.08 * Math.sin(d.swirl * 6.28)))
      const c2 = end.sub(span.uniformScale(0.3)).add(swing)
      // Slow as it forms and lets go, then faster and faster as it is pulled in.
      const ee = Math.pow(u, 1.7)
      const rate = 1.7 * Math.pow(u, 0.7) // d(ee)/du: how fast it is moving now
      const pos = bezier(start, c1, c2, end, ee)
      const ahead = bezier(start, c1, c2, end, Math.min(1, ee + 0.01))
      let move = ahead.sub(pos)
      move = move.length > 1e-4 ? move.normalize() : new vec3(0, -1, 0)
      // A gentle flutter sideways, like a real falling drop.
      const flutter = side.uniformScale(Math.sin(now * 7 + d.swirl * 20) * len * 0.004 * (1 - u))
      const p2 = pos.add(flutter)
      const toEye = eye.sub(p2).normalize()
      const tr = so.getTransform()
      tr.setWorldPosition(p2)
      tr.setWorldRotation(quat.lookAt(toEye, move.uniformScale(-1)))
      // Forms from nothing, stretches with speed, shrinks as it merges into the ball.
      const grow = Math.min(1, u / 0.15)
      const merge = u > 0.78 ? Math.max(0, (1 - u) / 0.22) : 1
      const base = eye.distance(p2) * 0.0036 * d.size * grow * (0.15 + 0.85 * merge)
      const stretch = 1 + 1.1 * rate
      tr.setWorldScale(new vec3(base / Math.sqrt(stretch), base * stretch, base))
      so.enabled = base > 0.0001
    }
    if (landed > 0 && !this.settled) this.jiggleVel += 0.035 * landed

    // Label fades in once the ball is full.
    const a = Math.min(1, Math.max(0, (t - this.growSeconds * 0.85) / 0.6))
    setTextAlpha(this.label, a)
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
