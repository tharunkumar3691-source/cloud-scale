/**
 * CloudScaleController — the one place that ties Cloud Scale together.
 *
 * Owns: the session state (CloudScaleState), every user action (mark, undo,
 * cloud type, rain it out, save to journal, air / dew-point sliders), when
 * things show (result card, glass, arrow, reticle), and where the cards and
 * glass sit relative to the eye. All maths comes from Core/CloudMath via
 * CloudScaleState; the view scripts are passive.
 *
 * Test hooks (used by LEAF): markAtWorldPoint, undoLastMark, setCloudType,
 * rainItOut, saveToJournal, setAir, setDewPoint, getState. They run the same
 * code as a real pinch, button press or slider move.
 */
import {InteractionManager} from "InteractionKit.lspkg/Core/InteractionManager/InteractionManager"
import {InteractorInputType} from "InteractionKit.lspkg/Core/Interactor/Interactor"
import {CloudType, Measurement, PREVIEW_SCALE, Vec3Like} from "./Core/CloudMath"
import {CloudScaleAirCardUI} from "./CloudScaleAirCardUI"
import {CloudScaleAudio} from "./CloudScaleAudio"
import {CloudScaleFloorGrid} from "./CloudScaleFloorGrid"
import {CloudScaleGlassUI} from "./CloudScaleGlassUI"
import {CloudScaleMarks, MarkView} from "./CloudScaleMarks"
import {CloudScaleOutOfViewArrow} from "./CloudScaleOutOfViewArrow"
import {CloudKeyPoints, CloudScalePreviewSky} from "./CloudScalePreviewSky"
import {CloudScaleResultCardUI} from "./CloudScaleResultCardUI"
import {CloudScaleState, JournalEntry} from "./CloudScaleState"

const DEG = Math.PI / 180

export interface CloudScaleSnapshot {
  airC: number
  dewC: number
  baseM: number
  airCardText: string
  marksDone: number
  next: string | null
  notice: string | null
  measurement: Measurement
  cloudType: CloudType
  resultCardVisible: boolean
  resultCardText: string
  resultTitleText: string
  nextPromptText: string
  glassVisible: boolean
  glassText: string
  glassLevelCm: number
  journal: JournalEntry[]
  journalText: string
  floorGridHeightCm: number
  eye: Vec3Like
  cloudKeyPointsWorld: {[id: string]: CloudKeyPoints}
  arrowShowing: boolean
  reticleBright: boolean
}

@component
export class CloudScaleController extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleController – state, actions, placement, test hooks</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("The world camera (eye)")
  camera!: SceneObject

  @input
  @hint("Stand-in preview sky (clouds A, B, C at 1/25 scale)")
  previewSky!: CloudScalePreviewSky

  @input
  @hint("Root of the cloud floor; anchored at the eye at start")
  floorAnchor!: SceneObject

  @input
  @hint("Cloud floor grid")
  floorGrid!: CloudScaleFloorGrid

  @input
  @hint("Mark dots, base line, guide lines and aiming reticle")
  marks!: CloudScaleMarks

  @input
  @hint("Result card (UI Kit)")
  resultCard!: CloudScaleResultCardUI

  @input
  @hint("Air card with sliders and the Cloud Journal (UI Kit)")
  airCard!: CloudScaleAirCardUI

  @input
  @hint("Measuring glass")
  glass!: CloudScaleGlassUI

  @input
  @hint("Out-of-view arrow pointing back to the result card")
  arrow!: CloudScaleOutOfViewArrow

  @input
  @hint("Sound cues")
  audio!: CloudScaleAudio
  @ui.group_end

  @ui.separator
  @ui.group_start("STAND-IN sample air (live weather on real glasses)")
  @input
  @hint("STAND-IN: hard-coded sample air temperature for the demo (°C). Real glasses would fetch it live.")
  sampleAirC: number = 29

  @input
  @hint("STAND-IN: hard-coded sample dew point for the demo (°C). Real glasses would fetch it live.")
  sampleDewPointC: number = 21
  @ui.group_end

  @ui.separator
  @ui.group_start("Placement")
  @input
  @hint("Result card distance from the eye (cm)")
  cardDistance: number = 110

  @input
  @hint("Result card sits this many degrees below the measured cloud")
  cardBelowDeg: number = 10

  @input
  @hint("Air card distance (cm)")
  airDistance: number = 90

  @input
  @hint("Air card: degrees below eye level")
  airBelowDeg: number = 24

  @input
  @hint("Air card: degrees to the left")
  airLeftDeg: number = 22

  @input
  @hint("Glass distance (cm)")
  glassDistance: number = 80

  @input
  @hint("Glass: degrees below eye level")
  glassBelowDeg: number = 30

  @input
  @hint("Seconds before the glass fades out")
  glassSeconds: number = 8

  @input
  @hint("SIK ray reach in cm, so the far preview clouds can be pinched (SIK default is 500 cm)")
  rayReachCm: number = 60000
  @ui.group_end

  readonly state = new CloudScaleState()
  private glassShownAt = -1
  private airCardLookedAt = false

  onAwake(): void {
    const missing = this.missingInputs()
    if (missing.length > 0) {
      print("CloudScaleController: missing @input wiring: " + missing.join(", "))
      return
    }
    this.state.setAir(this.sampleAirC)
    this.state.setDew(this.sampleDewPointC)
    this.previewSky.onCloudPinched.add((e) => this.markAtWorldPoint(e.point))
    this.previewSky.onCloudHover.add((h) => {
      if (h) this.marks.showReticle(h.point, true)
      else this.marks.hideReticle()
    })
    this.resultCard.onUndo.add(() => this.undoLastMark())
    this.resultCard.onRainItOut.add(() => this.rainItOut())
    this.resultCard.onSave.add(() => this.saveToJournal())
    this.resultCard.onTypeChosen.add((t) => this.setCloudType(t))
    this.airCard.onAirSlider.add((c) => this.applyAir(c, "air"))
    this.airCard.onDewSlider.add((c) => this.applyDew(c, "dew"))

    this.resultCard.setVisible(false)
    this.createEvent("OnStartEvent").bind(() => this.onStart())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  private onStart(): void {
    this.extendRayReach()
    const eye = this.eyePos()
    this.floorAnchor.getTransform().setWorldPosition(eye)
    this.floorAnchor.getTransform().setWorldRotation(quat.quatIdentity())
    this.placeAirCard(eye)
    this.refreshAir(null)
    this.floorGrid.pulse()
    this.refreshResult()
    this.refreshJournal()
  }

  // ------------------------------------------------------------------ actions

  /** Same path as a real pinch on a cloud: the hit point P in world space (cm). */
  markAtWorldPoint(p: vec3 | Vec3Like): void {
    const eye = this.eyePos()
    const hadMarks = this.state.marks.length > 0
    const res = this.state.addMark({x: p.x, y: p.y, z: p.z}, {x: eye.x, y: eye.y, z: eye.z})
    if (res.accepted) {
      this.audio.playPing()
      if (res.kind === "base" || !hadMarks) this.placeResultCard(new vec3(p.x, p.y, p.z).sub(eye), eye)
    } else if (!hadMarks) {
      // Refused (too close to the horizon): show the reason where the user was looking.
      this.placeResultCard(new vec3(p.x, p.y, p.z).sub(eye), eye)
    }
    this.hideGlass()
    this.refreshMarks()
    this.refreshResult()
  }

  undoLastMark(): void {
    this.state.undoLastMark()
    this.hideGlass()
    this.refreshMarks()
    this.refreshResult()
  }

  setCloudType(t: CloudType): void {
    this.state.setType(t)
    if (this.glass.isVisible && this.state.rainShownMm !== null) {
      this.glass.update(this.state.glassLevelCm(), this.state.glassText())
    }
    this.refreshResult()
  }

  rainItOut(): void {
    const mm = this.state.rainItOut()
    if (mm !== null) {
      this.showGlass()
      this.audio.playRain()
    }
    this.refreshResult()
  }

  saveToJournal(): void {
    const entry = this.state.saveToJournal()
    if (entry) {
      this.hideGlass()
      this.refreshMarks()
      this.refreshJournal()
    }
    this.refreshResult()
  }

  /** Same path as moving the air slider. */
  setAir(airC: number): void {
    this.applyAir(airC, null)
  }

  /** Same path as moving the dew-point slider. */
  setDewPoint(dewC: number): void {
    this.applyDew(dewC, null)
  }

  getState(): CloudScaleSnapshot {
    const eye = this.eyePos()
    const gridY = this.floorGrid.getSceneObject().getTransform().getWorldPosition().y
    return {
      airC: this.state.airC,
      dewC: this.state.dewC,
      baseM: this.state.baseM,
      airCardText: this.airCard.airLineText,
      marksDone: this.state.marks.length,
      next: this.state.nextKind() ?? null,
      notice: this.state.notice,
      measurement: this.state.measurement(),
      cloudType: this.state.type,
      resultCardVisible: this.resultCard.isVisible,
      resultCardText: this.resultCard.resultText,
      resultTitleText: this.state.resultTitleText(),
      nextPromptText: this.resultCard.promptString,
      glassVisible: this.glass.isVisible,
      glassText: this.glass.labelText,
      glassLevelCm: this.glass.targetLevelCm,
      journal: this.state.journal.slice(),
      journalText: this.airCard.journalString,
      floorGridHeightCm: gridY - eye.y,
      eye: {x: eye.x, y: eye.y, z: eye.z},
      cloudKeyPointsWorld: this.previewSky.keyPointsWorld(),
      arrowShowing: this.arrow.isShowing,
      reticleBright: this.marks.reticleIsBright
    }
  }

  // ------------------------------------------------------------------ air

  private applyAir(airC: number, moving: "air" | "dew" | null): void {
    const dewBefore = this.state.dewC
    this.state.setAir(airC)
    this.floorGrid.brighten()
    // Keep the dragged slider where the hand is; move the other one only if it was clamped.
    this.refreshAir(this.state.dewC !== dewBefore ? null : moving)
    this.refreshResult()
  }

  private applyDew(dewC: number, moving: "air" | "dew" | null): void {
    this.state.setDew(dewC)
    this.floorGrid.brighten()
    const clamped = Math.round(dewC) > this.state.dewC
    this.refreshAir(clamped ? null : moving)
    this.refreshResult()
  }

  private refreshAir(moving: "air" | "dew" | null): void {
    this.airCard.setAirLine(this.state.airCardText())
    this.airCard.setSliderValues(this.state.airC, this.state.dewC, moving)
    this.floorGrid.setHeightCm(this.state.baseM * PREVIEW_SCALE * 100)
  }

  // ------------------------------------------------------------------ views

  private refreshMarks(): void {
    const views: MarkView[] = this.state.marks.map((r) => ({kind: r.kind, point: r.point, eye: r.eye}))
    this.marks.setMarks(views)
  }

  private refreshResult(): void {
    const s = this.state
    this.resultCard.setContent(s.resultTitleText(), s.resultCardText(), s.nextPromptText(), s.factText())
    this.resultCard.setSelectedType(s.type)
    const show = s.marks.length > 0 || s.notice !== null
    this.resultCard.setVisible(show)
    this.arrow.setTarget(show ? this.resultCard.getSceneObject() : null)
  }

  private refreshJournal(): void {
    this.airCard.setJournal(this.state.journalText())
  }

  private showGlass(): void {
    const eye = this.eyePos()
    const fwd = this.flatForward()
    const below = this.glassBelowDeg * DEG
    const centre = eye.add(fwd.uniformScale(Math.cos(below) * this.glassDistance)).add(new vec3(0, -Math.sin(below) * this.glassDistance, 0))
    // The glass origin is its base; centre the 20 cm glass on the target point.
    const base = centre.add(new vec3(0, -10, 0))
    const toEye = new vec3(eye.x - base.x, 0, eye.z - base.z).normalize()
    this.glass.show(base, quat.lookAt(toEye, vec3.up()), this.state.glassLevelCm(), this.state.glassText())
    this.glassShownAt = getTime()
  }

  private hideGlass(): void {
    if (this.glass.isVisible) this.glass.hide()
    this.state.clearRain()
    this.glassShownAt = -1
  }

  // ------------------------------------------------------------------ placement

  /** 110 cm from the eye, in the direction of the cloud but 10° below it, facing the user. */
  private placeResultCard(dirToCloud: vec3, eye: vec3): void {
    const d = dirToCloud.normalize()
    let flat = new vec3(d.x, 0, d.z)
    flat = flat.length > 1e-4 ? flat.normalize() : this.flatForward()
    const e = Math.asin(Math.max(-1, Math.min(1, d.y))) - this.cardBelowDeg * DEG
    const dir = flat.uniformScale(Math.cos(e)).add(new vec3(0, Math.sin(e), 0))
    const pos = eye.add(dir.uniformScale(this.cardDistance))
    const t = this.resultCard.getSceneObject().getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), vec3.up()))
  }

  /** 90 cm away, 25° below eye level, a little to the left, facing the user. */
  private placeAirCard(eye: vec3): void {
    const fwd = this.flatForward()
    const yaw = quat.angleAxis(this.airLeftDeg * DEG, vec3.up()) // +angle about +Y turns −Z toward −X (left)
    const flat = yaw.multiplyVec3(fwd)
    const e = -this.airBelowDeg * DEG
    const dir = flat.uniformScale(Math.cos(e)).add(new vec3(0, Math.sin(e), 0))
    const pos = eye.add(dir.uniformScale(this.airDistance))
    const t = this.airCard.getSceneObject().getTransform()
    t.setWorldPosition(pos)
    t.setWorldRotation(quat.lookAt(eye.sub(pos).normalize(), vec3.up()))
  }

  private onUpdate(): void {
    const camT = this.camera.getTransform()
    const eye = camT.getWorldPosition()
    // Result card keeps turning to face the user.
    if (this.resultCard.isVisible) {
      const t = this.resultCard.getSceneObject().getTransform()
      const p = t.getWorldPosition()
      const want = quat.lookAt(eye.sub(p).normalize(), vec3.up())
      t.setWorldRotation(quat.slerp(t.getWorldRotation(), want, Math.min(1, getDeltaTime() * 6)))
    }
    // Air card brightens only when looked at.
    const view = camT.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const toAir = this.airCard.getSceneObject().getTransform().getWorldPosition().sub(eye).normalize()
    const lookedAt = view.dot(toAir) > Math.cos(16 * DEG)
    if (lookedAt !== this.airCardLookedAt) {
      this.airCardLookedAt = lookedAt
      this.airCard.setOpacity(lookedAt ? 1 : this.airCard.idleOpacity)
    }
    // The glass fades out after a few seconds.
    if (this.glassShownAt >= 0 && getTime() - this.glassShownAt > this.glassSeconds) {
      this.hideGlass()
      this.refreshResult()
    }
  }

  // ------------------------------------------------------------------ helpers

  private eyePos(): vec3 {
    return this.camera.getTransform().getWorldPosition()
  }

  /** Head forward, flattened to the horizon. */
  private flatForward(): vec3 {
    const f = this.camera.getTransform().getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const flat = new vec3(f.x, 0, f.z)
    return flat.length > 1e-4 ? flat.normalize() : new vec3(0, 0, -1)
  }

  /** SIK's default ray reach (500 cm) cannot reach the preview clouds 100–280 m away. */
  private extendRayReach(): void {
    try {
      const all = InteractionManager.getInstance().getInteractorsByType(InteractorInputType.All)
      for (const it of all) it.maxRaycastDistance = this.rayReachCm
    } catch (e) {
      print("CloudScaleController: could not extend SIK ray reach: " + e)
    }
  }

  private missingInputs(): string[] {
    const names: string[] = []
    if (!this.camera) names.push("camera")
    if (!this.previewSky) names.push("previewSky")
    if (!this.floorAnchor) names.push("floorAnchor")
    if (!this.floorGrid) names.push("floorGrid")
    if (!this.marks) names.push("marks")
    if (!this.resultCard) names.push("resultCard")
    if (!this.airCard) names.push("airCard")
    if (!this.glass) names.push("glass")
    if (!this.arrow) names.push("arrow")
    if (!this.audio) names.push("audio")
    return names
  }
}
