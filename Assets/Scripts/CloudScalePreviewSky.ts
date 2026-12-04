/**
 * CloudScalePreviewSky — STAND-IN for the real sky (preview only).
 *
 * Owns: placing clouds A, B, C from CloudMath.previewCloudLayout at 1/25 of
 * real distance and size along their true directions, measured from the eye
 * (the root is moved to the camera's world position, yaw 0, at start), their
 * puffy flat-bottomed visuals, and one box collider + SIK Interactable each.
 * Emits onCloudPinched(hit point) and hover updates for the reticle.
 * Expects @inputs: camera, cloudA/B/C (authored children), cloudMaterial,
 * floorGrid (authored child moved together with the sky).
 * Must not: do any measurement maths or own session state.
 */
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractorEvent} from "InteractionKit.lspkg/Core/Interactor/InteractorEvent"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {CloudLayoutCm, CloudSpec, PREVIEW_CLOUDS, PREVIEW_SCALE, Vec3Like, previewCloudLayout} from "./Core/CloudMath"
import {buildCloudDome} from "./CloudScaleMeshes"

export interface CloudKeyPoints {
  base: Vec3Like
  left: Vec3Like
  right: Vec3Like
  top: Vec3Like
}

export interface CloudHover {
  point: vec3
  cloudId: string
}

@component
export class CloudScalePreviewSky extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScalePreviewSky – stand-in sky (clouds at 1/25 scale)</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("The world camera (eye). The sky is anchored to its world position at start.")
  camera!: SceneObject

  @input
  @hint("Authored root for cloud A (fair-weather cumulus, straight ahead)")
  cloudA!: SceneObject

  @input
  @hint("Authored root for cloud B (towering cumulus, 30° right)")
  cloudB!: SceneObject

  @input
  @hint("Authored root for cloud C (small cumulus, 35° left)")
  cloudC!: SceneObject

  @input
  @hint("Vertex-colour unlit material used for the cloud domes")
  cloudMaterial!: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Collider padding around each dome (fraction). Only the ray direction is used for maths, so padding never biases results.")
  @widget(new SliderWidget(0, 0.1, 0.01))
  colliderPadding: number = 0.04

  @input
  @hint("Show the colliders as wireframes (debug).")
  debugColliders: boolean = false
  @ui.group_end

  private readonly pinchEvent = new Event<{point: vec3; cloudId: string}>()
  readonly onCloudPinched: PublicApi<{point: vec3; cloudId: string}> = this.pinchEvent.publicApi()
  private readonly hoverEvent = new Event<CloudHover | null>()
  readonly onCloudHover: PublicApi<CloudHover | null> = this.hoverEvent.publicApi()

  private anchorEye: vec3 = vec3.zero()
  private layouts: {[id: string]: CloudLayoutCm} = {}
  private interactables: Interactable[] = []
  private anchored = false

  onAwake(): void {
    if (!this.camera || !this.cloudA || !this.cloudB || !this.cloudC || !this.cloudMaterial) {
      print("CloudScalePreviewSky: missing @input wiring (camera, cloudA/B/C, cloudMaterial)")
      return
    }
    const roots: {[id: string]: SceneObject} = {A: this.cloudA, B: this.cloudB, C: this.cloudC}
    let seed = 11
    for (const spec of PREVIEW_CLOUDS) {
      const root = roots[spec.id]
      if (!root) continue
      this.layouts[spec.id] = previewCloudLayout(spec, PREVIEW_SCALE)
      this.buildCloud(root, spec, this.layouts[spec.id], seed++)
    }
    this.createEvent("OnStartEvent").bind(() => {
      this.anchor()
      for (const it of this.interactables) this.bindInteractable(it)
    })
    // Re-anchor once on the first frame in case device tracking moved the camera after start.
    let frames = 0
    const upd = this.createEvent("UpdateEvent")
    upd.bind(() => {
      frames++
      if (frames === 2) {
        this.anchor()
        upd.enabled = false
      }
    })
  }

  /** Moves the sky root to the eye (camera world position), yaw 0. */
  anchor(): void {
    const eye = this.camera.getTransform().getWorldPosition()
    this.anchorEye = eye
    const t = this.sceneObject.getTransform()
    t.setWorldPosition(eye)
    t.setWorldRotation(quat.quatIdentity())
    t.setWorldScale(vec3.one())
    this.anchored = true
  }

  get eyeAnchor(): vec3 {
    return this.anchorEye
  }

  /** World-space key points (cm) of each cloud: flat-bottom centre, rim left/right, top. */
  keyPointsWorld(): {[id: string]: CloudKeyPoints} {
    const out: {[id: string]: CloudKeyPoints} = {}
    const e = this.anchorEye
    const add = (v: Vec3Like): Vec3Like => ({x: e.x + v.x, y: e.y + v.y, z: e.z + v.z})
    for (const id of Object.keys(this.layouts)) {
      const l = this.layouts[id]
      out[id] = {base: add(l.baseCenter), left: add(l.leftEdge), right: add(l.rightEdge), top: add(l.top)}
    }
    return out
  }

  isCloudInteractable(it: Interactable | null): boolean {
    return it !== null && this.interactables.indexOf(it) >= 0
  }

  private buildCloud(root: SceneObject, spec: CloudSpec, l: CloudLayoutCm, seed: number): void {
    const rt = root.getTransform()
    rt.setLocalPosition(new vec3(l.baseCenter.x, l.baseCenter.y, l.baseCenter.z))
    rt.setLocalRotation(quat.angleAxis((l.yawDeg * Math.PI) / 180, vec3.up()))
    rt.setLocalScale(vec3.one())

    // Visual leaf: the only node with non-uniform scale.
    const visual = global.scene.createSceneObject("Visual")
    visual.setParent(root)
    visual.getTransform().setLocalScale(new vec3(l.diameterCm, l.heightCm, l.diameterCm))
    const rmv = visual.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildCloudDome(seed)
    rmv.mainMaterial = this.cloudMaterial

    // Collider wrapper: unit scale, centred on the dome's box.
    const hit = global.scene.createSceneObject("Hit")
    hit.setParent(root)
    hit.getTransform().setLocalPosition(new vec3(0, l.heightCm / 2, 0))
    const pad = 1 + this.colliderPadding
    const collider = hit.createComponent("Physics.ColliderComponent") as ColliderComponent
    const box = Shape.createBoxShape()
    box.size = new vec3(l.diameterCm * pad, l.heightCm * pad, l.diameterCm * pad)
    collider.shape = box
    collider.fitVisual = false
    collider.debugDrawEnabled = this.debugColliders
    const it = hit.createComponent(Interactable.getTypeName()) as Interactable
    ;(it as any).cloudId = spec.id
    this.interactables.push(it)
  }

  private bindInteractable(it: Interactable): void {
    const id: string = (it as any).cloudId
    it.onTriggerStart.add((e: InteractorEvent) => {
      const p = e.interactor && e.interactor.targetHitInfo ? e.interactor.targetHitInfo.hit.position : null
      if (p) this.pinchEvent.invoke({point: p, cloudId: id})
    })
    it.onHoverUpdate.add((e: InteractorEvent) => {
      const p = e.interactor && e.interactor.targetHitInfo ? e.interactor.targetHitInfo.hit.position : null
      if (p) this.hoverEvent.invoke({point: p, cloudId: id})
    })
    it.onHoverExit.add(() => this.hoverEvent.invoke(null))
  }
}
