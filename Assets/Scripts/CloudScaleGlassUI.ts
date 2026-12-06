/**
 * CloudScaleGlassUI — the measuring beaker ("Rain it out").
 *
 * Owns: a clear lab-style beaker with a millimetre scale (magnified ×100: 1 mm of
 * rain = 10 cm in the beaker), the animated water column, the rain drops that
 * fall from the cloud into it while it fills (RainDrops), the rain number
 * (GlassText) and the "×100 so you can see it" label, plus its fade.
 * Passive view: the controller decides when to show / hide, where, and where the
 * drops start (a point on the line from the eye to the cloud base, so they seem
 * to fall out of the cloud).
 * Expects @inputs: glowMaterial. Must not: compute rain or own timers for state.
 */
import {GLASS_MAGNIFICATION} from "./Core/CloudMath"
import {buildGlassShell, buildRainDrop, buildScaleTicks, buildWaterColumn} from "./CloudScaleMeshes"

const DROP_COUNT = 26
/** Seconds a drop takes to fall from the cloud to the beaker. */
const DROP_FALL_SECONDS = 0.85
import {makeLegible, makeText, setTextAlpha} from "./CloudScaleUIText"

const DIST = 80

@component
export class CloudScaleGlassUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleGlassUI – measuring glass</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Vertex-colour unlit material with alpha blending (cloned per use)")
  glowMaterial!: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Beaker height in cm")
  @widget(new SliderWidget(8, 30, 0.5))
  glassHeight: number = 12

  @input
  @hint("Beaker radius in cm")
  @widget(new SliderWidget(2, 8, 0.1))
  glassRadius: number = 4.2

  @input
  @hint("Seconds the water takes to fill (the drops fall for this long)")
  @widget(new SliderWidget(0.2, 5, 0.1))
  fillSeconds: number = 2.6

  @input
  @hint("Rain drop radius in cm")
  @widget(new SliderWidget(0.1, 1.5, 0.05))
  dropRadius: number = 0.38

  @input
  @hint("Seconds the fade-out takes")
  @widget(new SliderWidget(0.1, 2, 0.05))
  fadeSeconds: number = 0.6

  @input("vec4", "{0.45, 0.75, 1.0, 0.8}")
  @hint("Water colour")
  @widget(new ColorWidget())
  waterColor: vec4 = new vec4(0.45, 0.75, 1.0, 0.8)
  @ui.group_end

  private mats: Material[] = []
  private water!: SceneObject
  private glassText!: Text
  private texts: Text[] = []
  private targetLevel = 0
  private level = 0
  private fill = 0
  private fade = 1
  private fadingOut = false
  private shown = false
  private drops: SceneObject[] = []
  private dropSeeds: number[] = []
  private rainFrom: vec3 | null = null
  private rainSide: vec3 = vec3.right()
  private rainSpread = 0
  private rainTime = -1

  onAwake(): void {
    if (!this.glowMaterial) {
      print("CloudScaleGlassUI: glowMaterial not wired")
      return
    }
    const h = this.glassHeight
    const r = this.glassRadius
    this.mesh("GlassShell", buildGlassShell(r, h, [0.75, 0.92, 1, 0.22], [0.85, 0.95, 1, 0.75]))
    this.mesh("MillimetreScale", buildScaleTicks(h, 1, 5, -r * 0.35, r + 0.05, [1, 1, 1, 0.9]))
    this.water = this.mesh("Water", buildWaterColumn(r * 0.93, [this.waterColor.x, this.waterColor.y, this.waterColor.z, this.waterColor.w], [0.8, 0.93, 1, 0.95]))
    this.water.getTransform().setLocalScale(new vec3(1, 0.001, 1))

    // Rain drops: placed in world space each frame while the beaker fills.
    const dropMesh = buildRainDrop([0.75, 0.92, 1, 0.95], [0.45, 0.78, 1, 0.75])
    const dropMat = this.glowMaterial.clone()
    this.mats.push(dropMat)
    const dropsRoot = global.scene.createSceneObject("RainDrops")
    dropsRoot.setParent(this.sceneObject)
    for (let i = 0; i < DROP_COUNT; i++) {
      const so = global.scene.createSceneObject("Drop_" + i)
      so.setParent(dropsRoot)
      const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = dropMesh
      rmv.mainMaterial = dropMat
      so.enabled = false
      this.drops.push(so)
      // Fixed pseudo-random lane and phase per drop.
      this.dropSeeds.push(((i * 7919) % 101) / 101)
    }

    // Scale labels: one major tick every 5 cm = 0.5 mm of real rain.
    const step = 5
    for (let y = 0; y <= h + 0.01; y += step) {
      const mm = (y * 10) / GLASS_MAGNIFICATION
      const t = makeText(this.sceneObject, "ScaleLabel_" + y, (mm === 0 ? "0" : mm.toFixed(1)) + " mm", {
        role: "Caption",
        widthCm: 6,
        heightCm: 1.2,
        distanceCm: DIST,
        align: "left"
      })
      t.size = 30
      makeLegible(t, {outline: 0.24, backing: 0.4, padX: 0.5, padY: 0.2})
      t.getSceneObject().getTransform().setLocalPosition(new vec3(r + 0.8 + 3, y, 0))
      this.texts.push(t)
    }
    const title = makeText(this.sceneObject, "GlassTitleText", "If all its water fell as rain", {
      role: "Callout",
      widthCm: 26,
      heightCm: 1.4,
      distanceCm: DIST,
      align: "center"
    })
    makeLegible(title, {outline: 0.22, backing: 0.42, padX: 0.9, padY: 0.3})
    title.getSceneObject().getTransform().setLocalPosition(new vec3(0, h + 4.0, 0))
    this.texts.push(title)
    const mag = makeText(this.sceneObject, "MagnifyLabelText", "×100 so you can see it", {
      role: "Caption",
      widthCm: 20,
      heightCm: 1.2,
      distanceCm: DIST,
      align: "center",
      color: new vec4(1, 0.95, 0.72, 1)
    })
    mag.size = 34
    makeLegible(mag, {outline: 0.24, backing: 0.42, padX: 0.8, padY: 0.28})
    mag.getSceneObject().getTransform().setLocalPosition(new vec3(0, h + 1.9, 0))
    this.texts.push(mag)
    this.glassText = makeText(this.sceneObject, "GlassText", "", {
      role: "Headline2",
      widthCm: 12,
      heightCm: 2,
      distanceCm: DIST,
      align: "right"
    })
    makeLegible(this.glassText, {outline: 0.22, backing: 0.42, padX: 0.8, padY: 0.3})
    this.glassText.getSceneObject().getTransform().setLocalPosition(new vec3(-r - 6.8, 0, 0))
    this.texts.push(this.glassText)

    this.sceneObject.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  // ---------------------------------------------------------------- public API

  /**
   * Shows the beaker at a world pose and fills it to `levelCm` (already magnified).
   * With `rainFrom`, drops fall from that world point (spread sideways by
   * `rainSpreadCm`) into the beaker while it fills.
   */
  show(worldPos: vec3, worldRot: quat, levelCm: number, label: string, rainFrom: vec3 | null = null, rainSpreadCm: number = 0): void {
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(worldPos)
    t.setWorldRotation(worldRot)
    this.sceneObject.enabled = true
    this.shown = true
    this.fadingOut = false
    this.fade = 1
    this.applyFade()
    this.fill = 0
    this.level = 0
    this.targetLevel = Math.max(0, Math.min(this.glassHeight, levelCm))
    this.setLabel(label, levelCm)
    this.rainFrom = rainFrom
    this.rainSpread = rainSpreadCm
    this.rainSide = worldRot.multiplyVec3(vec3.right())
    this.rainTime = rainFrom ? 0 : -1
  }

  /** True while drops are falling. */
  get isRaining(): boolean {
    return this.rainTime >= 0
  }

  /** Updates the level (e.g. the cloud type changed) without restarting the fill. */
  update(levelCm: number, label: string): void {
    this.targetLevel = Math.max(0, Math.min(this.glassHeight, levelCm))
    this.fill = Math.min(this.fill, 0.999)
    this.setLabel(label, levelCm)
  }

  /** Fades the glass out (or hides at once). */
  hide(immediate: boolean = false): void {
    if (!this.shown) return
    this.shown = false
    this.stopRain()
    if (immediate) {
      this.sceneObject.enabled = false
      return
    }
    this.fadingOut = true
  }

  get isVisible(): boolean {
    return this.shown
  }

  get labelText(): string {
    return this.glassText ? this.glassText.text : ""
  }

  get targetLevelCm(): number {
    return this.targetLevel
  }

  // ---------------------------------------------------------------- internals

  /**
   * The rain number. Past the top of the beaker (a storm cloud at ×100) the water
   * stops at the rim, so the label says it overflows instead of pointing at a
   * level the scale does not reach.
   */
  private setLabel(label: string, levelCm: number): void {
    if (!this.glassText) return
    const overflows = label.length > 0 && levelCm > this.glassHeight + 0.01
    this.glassText.text = overflows ? label + "\noverflows the beaker" : label
  }

  private mesh(name: string, m: RenderMesh): SceneObject {
    const so = global.scene.createSceneObject(name)
    so.setParent(this.sceneObject)
    const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = m
    const mat = this.glowMaterial.clone()
    rmv.mainMaterial = mat
    this.mats.push(mat)
    return so
  }

  private tick(): void {
    const dt = getDeltaTime()
    if (this.fill < 1) {
      this.fill = Math.min(1, this.fill + dt / this.fillSeconds)
      const e = 1 - Math.pow(1 - this.fill, 3)
      this.level = this.level + (this.targetLevel - this.level) * e
    } else {
      this.level = this.targetLevel
    }
    this.water.getTransform().setLocalScale(new vec3(1, Math.max(0.001, this.level), 1))
    // The number rides on the water line.
    this.glassText.getSceneObject().getTransform().setLocalPosition(new vec3(-this.glassRadius - 6.8, this.level + 0.2, 0))
    if (this.rainTime >= 0) this.tickRain(dt)
    if (this.fadingOut) {
      this.fade = Math.max(0, this.fade - dt / this.fadeSeconds)
      this.applyFade()
      if (this.fade <= 0) {
        this.fadingOut = false
        this.sceneObject.enabled = false
      }
    }
  }

  private stopRain(): void {
    this.rainTime = -1
    for (const d of this.drops) d.enabled = false
  }

  /** Drops fall on a loop from the cloud point to the beaker mouth until the fill is done. */
  private tickRain(dt: number): void {
    if (!this.rainFrom) return this.stopRain()
    this.rainTime += dt
    const total = this.fillSeconds + DROP_FALL_SECONDS
    if (this.rainTime > total) return this.stopRain()
    const t = this.sceneObject.getTransform()
    const rot = t.getWorldRotation() // faces the eye, like the beaker
    const mouth = t.getWorldPosition().add(new vec3(0, this.glassHeight + 0.5, 0))
    const n = this.drops.length
    for (let i = 0; i < n; i++) {
      const so = this.drops[i]
      // Drop i launches every DROP_FALL_SECONDS, staggered by i / n of a fall.
      const offset = (i / n) * DROP_FALL_SECONDS
      const local = this.rainTime - offset
      const cycle = Math.floor(local / DROP_FALL_SECONDS)
      const launchedAt = offset + cycle * DROP_FALL_SECONDS
      if (local < 0 || launchedAt > this.fillSeconds) {
        so.enabled = false
        continue
      }
      const f = (local - cycle * DROP_FALL_SECONDS) / DROP_FALL_SECONDS
      const fall = f * f // speeds up as it falls
      const seed = this.dropSeeds[i]
      const lane = ((seed + cycle * 0.618) % 1) - 0.5 // a new lane each time it launches
      const from = this.rainFrom.add(this.rainSide.uniformScale(lane * this.rainSpread))
      const to = mouth.add(this.rainSide.uniformScale(lane * this.glassRadius * 1.1))
      const r = this.dropRadius * (0.75 + 0.5 * seed) * Math.min(1, f / 0.12)
      so.enabled = true
      const dtf = so.getTransform()
      dtf.setWorldPosition(from.add(to.sub(from).uniformScale(fall)))
      dtf.setWorldRotation(rot)
      dtf.setWorldScale(new vec3(r, r, r))
    }
  }

  private applyFade(): void {
    for (const m of this.mats) m.mainPass.baseColor = new vec4(1, 1, 1, this.fade)
    for (const t of this.texts) setTextAlpha(t, this.fade)
  }
}
