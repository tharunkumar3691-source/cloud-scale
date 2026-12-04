/**
 * CloudScaleOutOfViewArrow — a small arrow at the edge of the view that points
 * back to the result card when the user has looked away, with a soft tick.
 *
 * Owns: the arrow mesh, its per-frame placement near the edge of the view and
 * the "tick once when it appears" rule. Expects @inputs: camera, glowMaterial,
 * audio (CloudScaleAudio). The controller sets the target via setTarget().
 * Must not: move or show/hide the card itself.
 */
import {CloudScaleAudio} from "./CloudScaleAudio"
import {buildArrow} from "./CloudScaleMeshes"

@component
export class CloudScaleOutOfViewArrow extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleOutOfViewArrow – points back to the result card</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("The world camera (eye)")
  camera!: SceneObject

  @input
  @hint("Vertex-colour unlit material with alpha blending")
  glowMaterial!: Material

  @input
  @hint("Audio controller that plays the soft tick")
  audio!: CloudScaleAudio
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Angle (degrees) from the view centre beyond which the card counts as out of view")
  @widget(new SliderWidget(10, 40, 1))
  outOfViewDeg: number = 22

  @input
  @hint("How far from the view centre the arrow sits, in degrees")
  @widget(new SliderWidget(5, 25, 0.5))
  edgeDeg: number = 13

  @input
  @hint("Arrow length in cm (it sits 60 cm away)")
  @widget(new SliderWidget(1, 8, 0.1))
  arrowSize: number = 3.2
  @ui.group_end

  private arrow!: SceneObject
  private target: SceneObject | null = null
  private showing = false

  onAwake(): void {
    if (!this.camera || !this.glowMaterial) {
      print("CloudScaleOutOfViewArrow: missing @input wiring (camera, glowMaterial)")
      return
    }
    this.arrow = global.scene.createSceneObject("Arrow")
    this.arrow.setParent(this.sceneObject)
    const rmv = this.arrow.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildArrow([1, 0.95, 0.7, 0.95])
    rmv.mainMaterial = this.glowMaterial.clone()
    this.arrow.enabled = false
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  /** The object to point at (null = nothing to point at). */
  setTarget(obj: SceneObject | null): void {
    this.target = obj
  }

  get isShowing(): boolean {
    return this.showing
  }

  private tick(): void {
    const t = this.target
    let show = false
    let dirToTarget = vec3.zero()
    const camT = this.camera.getTransform()
    const eye = camT.getWorldPosition()
    const rot = camT.getWorldRotation()
    const view = rot.multiplyVec3(new vec3(0, 0, -1))
    if (t && t.isEnabledInHierarchy) {
      dirToTarget = t.getTransform().getWorldPosition().sub(eye).normalize()
      const ang = (Math.acos(Math.max(-1, Math.min(1, view.dot(dirToTarget)))) * 180) / Math.PI
      show = ang > this.outOfViewDeg
    }
    if (show !== this.showing) {
      this.showing = show
      this.arrow.enabled = show
      if (show && this.audio) this.audio.playTick()
    }
    if (!show) return
    const right = rot.multiplyVec3(new vec3(1, 0, 0))
    const up = rot.multiplyVec3(new vec3(0, 1, 0))
    // Direction of the target projected onto the view plane.
    let px = dirToTarget.dot(right)
    let py = dirToTarget.dot(up)
    const len = Math.sqrt(px * px + py * py)
    if (len < 1e-4) {
      px = 0
      py = -1
    } else {
      px /= len
      py /= len
    }
    const dist = 60
    const off = dist * Math.tan((this.edgeDeg * Math.PI) / 180)
    const pos = eye.add(view.uniformScale(dist)).add(right.uniformScale(px * off)).add(up.uniformScale(py * off))
    const at = this.arrow.getTransform()
    at.setWorldPosition(pos)
    const roll = Math.atan2(py, px)
    at.setWorldRotation(rot.multiply(quat.angleAxis(roll, new vec3(0, 0, 1))))
    at.setWorldScale(new vec3(this.arrowSize, this.arrowSize, this.arrowSize))
  }
}
