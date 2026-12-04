/**
 * CloudScaleGlassUI — the measuring glass ("Rain it out").
 *
 * Owns: a clear 20 cm glass with a millimetre scale (magnified ×100: 1 mm of
 * rain = 10 cm in the glass), the animated water column, the rain number on
 * the glass (GlassText) and the "×100 so you can see it" label, plus its fade.
 * Passive view: the controller decides when to show / hide and where.
 * Expects @inputs: glowMaterial. Must not: compute rain or own timers for state.
 */
import {GLASS_MAGNIFICATION} from "./Core/CloudMath"
import {buildGlassShell, buildScaleTicks, buildWaterColumn} from "./CloudScaleMeshes"
import {makeText} from "./CloudScaleUIText"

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
  @hint("Glass height in cm")
  @widget(new SliderWidget(10, 30, 0.5))
  glassHeight: number = 20

  @input
  @hint("Glass radius in cm")
  @widget(new SliderWidget(2, 8, 0.1))
  glassRadius: number = 3.6

  @input
  @hint("Seconds the water takes to fill")
  @widget(new SliderWidget(0.2, 3, 0.1))
  fillSeconds: number = 1.2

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
      t.size = 24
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
    title.getSceneObject().getTransform().setLocalPosition(new vec3(0, h + 3.6, 0))
    this.texts.push(title)
    const mag = makeText(this.sceneObject, "MagnifyLabelText", "×100 so you can see it", {
      role: "Caption",
      widthCm: 20,
      heightCm: 1.2,
      distanceCm: DIST,
      align: "center",
      color: new vec4(1, 0.93, 0.6, 1)
    })
    mag.getSceneObject().getTransform().setLocalPosition(new vec3(0, h + 1.8, 0))
    this.texts.push(mag)
    this.glassText = makeText(this.sceneObject, "GlassText", "", {
      role: "Headline2",
      widthCm: 12,
      heightCm: 2,
      distanceCm: DIST,
      align: "right"
    })
    this.glassText.getSceneObject().getTransform().setLocalPosition(new vec3(-r - 6.8, 0, 0))
    this.texts.push(this.glassText)

    this.sceneObject.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  // ---------------------------------------------------------------- public API

  /** Shows the glass at a world pose and fills it to `levelCm` (already magnified). */
  show(worldPos: vec3, worldRot: quat, levelCm: number, label: string): void {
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
    this.setLabel(label)
  }

  /** Updates the level (e.g. the cloud type changed) without restarting the fill. */
  update(levelCm: number, label: string): void {
    this.targetLevel = Math.max(0, Math.min(this.glassHeight, levelCm))
    this.fill = Math.min(this.fill, 0.999)
    this.setLabel(label)
  }

  /** Fades the glass out (or hides at once). */
  hide(immediate: boolean = false): void {
    if (!this.shown) return
    this.shown = false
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

  private setLabel(label: string): void {
    if (this.glassText) this.glassText.text = label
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
    if (this.fadingOut) {
      this.fade = Math.max(0, this.fade - dt / this.fadeSeconds)
      this.applyFade()
      if (this.fade <= 0) {
        this.fadingOut = false
        this.sceneObject.enabled = false
      }
    }
  }

  private applyFade(): void {
    for (const m of this.mats) m.mainPass.baseColor = new vec4(1, 1, 1, this.fade)
    for (const t of this.texts) {
      const c = t.textFill.color
      t.textFill.color = new vec4(c.x, c.y, c.z, this.fade)
    }
  }
}
