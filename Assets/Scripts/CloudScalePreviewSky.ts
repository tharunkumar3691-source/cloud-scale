/**
 * CloudScalePreviewSky — STAND-IN for the real sky (preview only).
 *
 * Owns: placing clouds A, B, C from CloudMath.previewCloudLayout at 1/25 of
 * real distance and size along their true directions, measured from the eye
 * (the root is moved to the camera's world position, yaw 0, at start), their
 * puffy flat-bottomed visuals (soft textured puffs when spriteMaterial is set),
 * a daytime sky backdrop in the editor preview only (skyMaterial), and one box
 * collider + SIK Interactable each.
 * Emits onCloudPinched(hit point) and hover updates for the reticle.
 * Expects @inputs: camera, cloudA/B/C (authored children), cloudMaterial,
 * floorGrid (authored child moved together with the sky).
 * Must not: do any measurement maths or own session state.
 */
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractorEvent} from "InteractionKit.lspkg/Core/Interactor/InteractorEvent"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {CloudLayoutCm, CloudSpec, PREVIEW_CLOUDS, PREVIEW_SCALE, Vec3Like, previewCloudLayout} from "./Core/CloudMath"
import {PhotoFrame, buildCloudBillboard, buildCloudDome, buildCloudSprites, buildSkyDome, buildUnitQuad} from "./CloudScaleMeshes"

/** Where each cut-out cloud photo sits inside its texture (measured when the PNGs were made). */
const PHOTO_FRAMES: {[id: string]: PhotoFrame} = {
  A: {u0: 0.0284, u1: 0.9703, v0: 0.0393, v1: 0.9589},
  B: {u0: 0.0284, u1: 0.97, v0: 0.0263, v1: 0.9723}
}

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

  @input
  @allowUndefined
  @hint("Textured puff material (CloudScaleSpriteMat). When set, clouds are drawn as soft photo-like puffs instead of domes.")
  spriteMaterial: Material

  @input
  @allowUndefined
  @hint("Cut-out photo of a fair-weather cumulus (used for clouds A and C with spriteMaterial).")
  cloudPhotoA: Texture

  @input
  @allowUndefined
  @hint("Cut-out photo of a towering cumulus (used for cloud B with spriteMaterial).")
  cloudPhotoB: Texture

  @input
  @allowUndefined
  @hint("Alpha-blended vertex-colour material for the daytime sky backdrop (editor preview only; never on glasses).")
  skyMaterial: Material

  @input
  @allowUndefined
  @hint("Optional real sky photo for demo recording with a still-image (Multimedia) preview: drawn full-frame behind everything, locked to the view. Leave empty for the moving Interactive preview. Editor preview only.")
  skyPhoto: Texture

  @input
  @allowUndefined
  @hint("Optional real sky photo fixed in the world (editor preview only): a flat backdrop far ahead whose photographed cloud is fitted to cloud A's key points, so marks land on the real-looking cloud. When set, the cut-out cloud visuals are hidden (hit volumes stay).")
  worldSkyPhoto: Texture

  @input
  @hint("Photographed cloud in worldSkyPhoto, in texture pixels: left x, right x, base row, top row.")
  worldPhotoCloudPx: vec4 = new vec4(257, 725, 800, 526)

  @input
  @hint("Distance (cm) of the world sky photo plane from the eye (clamped to the camera far plane).")
  worldSkyDistance: number = 45000

  @input
  @hint("Width/height of the area the sky photo must fill. The Specs display window in the preview is about 0.876; 0 = the whole camera view.")
  photoFitAspect: number = 0.876

  @input
  @hint("Moves the sky photo down by this fraction of its height (shows more sky, less ground).")
  photoOffsetY: number = 0.14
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

  @input
  @hint("Draw a blue daytime sky behind the clouds in the Lens Studio preview. Never drawn on glasses, where the real sky is.")
  showSkyBackdrop: boolean = true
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
    this.buildSkyBackdrop()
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

  /** Preview-only sky dome behind everything (the real sky replaces it on glasses). */
  private buildSkyBackdrop(): void {
    if (!global.deviceInfoSystem.isEditor()) return
    if (this.usesWorldPhoto) {
      this.buildWorldPhotoBackdrop()
      return
    }
    if (this.skyPhoto && this.spriteMaterial) {
      this.buildPhotoBackdrop()
      return
    }
    if (!this.showSkyBackdrop || !this.skyMaterial) return
    const sky = global.scene.createSceneObject("SkyBackdrop (preview only)")
    sky.setParent(this.sceneObject)
    const rmv = sky.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildSkyDome(45000, 0.5, 7)
    rmv.mainMaterial = this.skyMaterial.clone()
    rmv.setRenderOrder(-100)
  }

  /** Preview-only: the sky photo as a full-frame quad on the camera, far behind the clouds. */
  private buildPhotoBackdrop(): void {
    const cam = this.camera.getComponent("Component.Camera") as Camera
    const bg = global.scene.createSceneObject("SkyPhotoBackdrop (preview only)")
    bg.setParent(this.camera)
    const rmv = bg.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildUnitQuad()
    const mat = this.spriteMaterial.clone()
    mat.mainPass.baseTex = this.skyPhoto
    rmv.mainMaterial = mat
    rmv.setRenderOrder(-100)
    const dist = cam ? Math.min(50000, cam.far * 0.9) : 50000
    const photoAspect = this.skyPhoto.getWidth() / Math.max(1, this.skyPhoto.getHeight())
    const fit = (): void => {
      const fov = cam ? cam.fov : 0.64
      const aspect = this.photoFitAspect > 0 ? this.photoFitAspect : cam ? cam.aspect : photoAspect
      const h = 2 * dist * Math.tan(fov / 2)
      const w = h * aspect
      // Cover the area: keep the photo's aspect, crop whatever overflows.
      const sx = Math.max(w, h * photoAspect)
      const sy = sx / photoAspect
      const t = bg.getTransform()
      t.setLocalPosition(new vec3(0, -this.photoOffsetY * sy, -dist))
      t.setLocalRotation(quat.quatIdentity())
      t.setLocalScale(new vec3(sx, sy, 1))
    }
    fit()
    this.createEvent("UpdateEvent").bind(fit)
  }

  /** True when the editor preview draws the world-fixed sky photo instead of cut-out cloud visuals. */
  private get usesWorldPhoto(): boolean {
    return !!this.worldSkyPhoto && !!this.spriteMaterial && global.deviceInfoSystem.isEditor()
  }

  /**
   * Preview-only: the sky photo as a world-fixed plane at z = -D (sky-root space, yaw 0),
   * scaled so its photographed cloud covers cloud A's key points as seen from the eye.
   */
  private buildWorldPhotoBackdrop(): void {
    const specA = PREVIEW_CLOUDS.filter((c) => c.id === "A")[0]
    if (!specA) return
    const a = previewCloudLayout(specA, PREVIEW_SCALE)
    const cam = this.camera.getComponent("Component.Camera") as Camera
    const D = cam ? Math.min(this.worldSkyDistance, cam.far * 0.9) : this.worldSkyDistance
    // Key points projected onto the plane z = -D (eye at the origin).
    const proj = (p: Vec3Like): {x: number; y: number} => ({x: (p.x * D) / -p.z, y: (p.y * D) / -p.z})
    const L = proj(a.leftEdge)
    const R = proj(a.rightEdge)
    const B = proj(a.baseCenter)
    const T = proj(a.top)
    const px = this.worldPhotoCloudPx
    const kx = (R.x - L.x) / Math.max(1, px.y - px.x)
    const ky = (T.y - B.y) / Math.max(1, px.z - px.w)
    const tw = this.worldSkyPhoto.getWidth()
    const th = this.worldSkyPhoto.getHeight()
    const X = (u: number): number => L.x + (u - px.x) * kx
    const Y = (v: number): number => B.y - (v - px.z) * ky
    const bg = global.scene.createSceneObject("WorldSkyPhoto (preview only)")
    bg.setParent(this.sceneObject)
    const rmv = bg.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = buildUnitQuad()
    const mat = this.spriteMaterial.clone()
    mat.mainPass.baseTex = this.worldSkyPhoto
    rmv.mainMaterial = mat
    rmv.setRenderOrder(-100)
    const t = bg.getTransform()
    t.setLocalPosition(new vec3(X(tw / 2), Y(th / 2), -D))
    t.setLocalRotation(quat.quatIdentity())
    t.setLocalScale(new vec3(tw * kx, th * ky, 1))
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
    if (this.usesWorldPhoto) {
      // The sky photo already shows the cloud: keep only the hit volume and key points.
    } else if (this.spriteMaterial) {
      // Eye in this cloud root's local space: the sky root sits at the eye, yaw 0.
      const yaw = (-l.yawDeg * Math.PI) / 180
      const ex = -l.baseCenter.x
      const ez = -l.baseCenter.z
      const eye = new vec3(ex * Math.cos(yaw) + ez * Math.sin(yaw), -l.baseCenter.y, -ex * Math.sin(yaw) + ez * Math.cos(yaw))
      visual.getTransform().setLocalScale(vec3.one())
      const srm = visual.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      const photo = spec.id === "B" ? this.cloudPhotoB : this.cloudPhotoA
      const frame = PHOTO_FRAMES[spec.id === "B" ? "B" : "A"]
      if (photo) {
        srm.mesh = buildCloudBillboard(l.diameterCm, l.heightCm, eye, frame)
        const m = this.spriteMaterial.clone()
        m.mainPass.baseTex = photo
        srm.mainMaterial = m
      } else {
        srm.mesh = buildCloudSprites(seed, l.diameterCm, l.heightCm, eye)
        srm.mainMaterial = this.spriteMaterial
      }
    } else {
      const rmv = visual.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = buildCloudDome(seed)
      rmv.mainMaterial = this.cloudMaterial
    }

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

