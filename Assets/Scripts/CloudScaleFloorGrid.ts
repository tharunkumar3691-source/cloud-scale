/**
 * CloudScaleFloorGrid — the faint light-blue "cloud floor" grid around the user.
 *
 * Owns: one grid mesh built for a 40 m (4000 cm) preview floor (annulus from
 * 45° up out to 6° above the horizon, alpha fading to 0 at both ends), its
 * height (root scaled uniformly by h / 4000 cm so the angular fade stays
 * correct), and its brightness (pulse once at start, faint, brighter while a
 * slider moves). Parent: the PreviewSky root (anchored at the eye).
 * Expects @inputs: glowMaterial. Must not: compute the cloud base (the
 * controller passes the preview height in cm).
 */
import {buildFloorGrid} from "./CloudScaleMeshes"

const BUILD_HEIGHT_CM = 4000

@component
export class CloudScaleFloorGrid extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleFloorGrid – the cloud floor</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Vertex-colour unlit material with alpha blending (cloned per use)")
  glowMaterial!: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Brightness when resting (0–1). Keep faint so it never covers the clouds.")
  @widget(new SliderWidget(0.05, 1, 0.01))
  restingBrightness: number = 0.25

  @input
  @hint("Brightness while a slider is moving.")
  @widget(new SliderWidget(0.1, 1, 0.01))
  activeBrightness: number = 0.95

  @input
  @hint("Duration of the start-up pulse in seconds.")
  @widget(new SliderWidget(0.5, 5, 0.1))
  pulseSeconds: number = 2.2

  @input
  @hint("Lowest elevation (degrees) where the grid is still visible.")
  @widget(new SliderWidget(2, 20, 1))
  minElevationDeg: number = 6
  @ui.group_end

  private mat!: Material
  private heightCm = BUILD_HEIGHT_CM
  private brightness = 0
  private target = 0
  private pulseT = 0
  private holdUntil = 0
  private visual!: SceneObject

  onAwake(): void {
    if (!this.glowMaterial) {
      print("CloudScaleFloorGrid: glowMaterial not wired")
      return
    }
    this.visual = global.scene.createSceneObject("GridMesh")
    this.visual.setParent(this.sceneObject)
    const rmv = this.visual.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildFloorGrid(BUILD_HEIGHT_CM, this.minElevationDeg, 45)
    this.mat = this.glowMaterial.clone()
    rmv.mainMaterial = this.mat
    this.applyBrightness(0)
    this.pulseT = 0
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /** Sets the floor height above the eye in preview cm (0 hides the grid). */
  setHeightCm(h: number): void {
    this.heightCm = h
    const t = this.sceneObject.getTransform()
    const s = Math.max(0.0001, h / BUILD_HEIGHT_CM)
    t.setLocalPosition(new vec3(0, h, 0))
    t.setLocalRotation(quat.quatIdentity())
    t.setLocalScale(new vec3(s, s, s))
    if (this.visual) this.visual.enabled = h > 1
  }

  get floorHeightCm(): number {
    return this.heightCm
  }

  /** Brighten for a moment (call while a slider moves). */
  brighten(): void {
    this.holdUntil = getTime() + 0.6
  }

  /** Restart the one-off start-up pulse. */
  pulse(): void {
    this.pulseT = 0
  }

  private tick(): void {
    const dt = getDeltaTime()
    let goal = this.restingBrightness
    if (this.pulseT >= 0) {
      this.pulseT += dt
      const p = this.pulseT / this.pulseSeconds
      if (p >= 1) {
        this.pulseT = -1
      } else {
        goal = this.restingBrightness + (1 - this.restingBrightness) * Math.sin(Math.PI * p)
        this.brightness = goal
        this.applyBrightness(goal)
        return
      }
    }
    if (getTime() < this.holdUntil) goal = this.activeBrightness
    this.target = goal
    const k = Math.min(1, dt * 6)
    this.brightness += (this.target - this.brightness) * k
    this.applyBrightness(this.brightness)
  }

  private applyBrightness(b: number): void {
    if (this.mat) this.mat.mainPass.baseColor = new vec4(1, 1, 1, b)
  }
}
