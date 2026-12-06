/**
 * CloudScaleDemoDirector — DEMO RECORDING ONLY (off by default, editor preview only).
 *
 * When autoPlay is on, plays the demo story by itself after the lens starts, so one
 * preview recording captures it at a natural pace: the cloud, four marks one by one
 * (the result panel appears), the rain in the beaker, then "Squeeze it" (all the
 * cloud's water as one true-scale ball). Marks go through markAtWorldPoint, the same
 * path a real pinch takes. Camera moves are instant jumps (cut points for the edit).
 * Never runs on glasses and changes nothing when autoPlay is off.
 */
import {CloudScaleController} from "./CloudScaleController"

const DEG = Math.PI / 180

@component
export class CloudScaleDemoDirector extends BaseScriptComponent {
  @input
  @hint("The Cloud Scale controller")
  controller!: CloudScaleController

  @input
  @hint("The world camera object (its rotation frames each shot in a still-image preview)")
  camera!: SceneObject

  @input
  @hint("Play the demo walkthrough automatically in the editor preview (for recording only)")
  autoPlay: boolean = false

  @input
  @hint("Seconds to wait after start before the first shot")
  startDelay: number = 1.5

  onAwake(): void {
    if (!this.autoPlay || !global.deviceInfoSystem.isEditor()) return
    if (!this.controller || !this.camera) {
      print("CloudScaleDemoDirector: missing controller or camera")
      return
    }
    this.createEvent("OnStartEvent").bind(() => {
      this.play().catch((e) => print("CloudScaleDemoDirector: " + e))
    })
  }

  private async play(): Promise<void> {
    const c = this.controller
    // Shot 1: the cloud over the rooftops (the cloud floor grid pulses once), then four marks.
    this.aim(14, -2.5)
    await this.sleep(this.startDelay)
    await this.sleep(2.5)
    const a = c.getState().cloudKeyPointsWorld["A"]
    c.markAtWorldPoint(a.base)
    await this.sleep(2.6)
    c.markAtWorldPoint(a.left)
    await this.sleep(1.6)
    c.markAtWorldPoint(a.right)
    await this.sleep(1.8)
    c.markAtWorldPoint(a.top)
    await this.sleep(5.5)
    // Shot 2: look a little lower and rain it out into the beaker.
    this.aim(8, -2.5)
    await this.sleep(1.0)
    c.rainItOut()
    await this.sleep(7.0)
    // Shot 3: squeeze all the cloud's water into one true-scale ball over the rooftops.
    c.squeezeIt()
    await this.sleep(10.0)
  }

  /** Camera pitch (up +) and yaw (rotation about +Y, + = left) in degrees. */
  private aim(pitchDeg: number, yawDeg: number): void {
    const q = quat.angleAxis(yawDeg * DEG, vec3.up()).multiply(quat.angleAxis(pitchDeg * DEG, vec3.right()))
    this.camera.getTransform().setLocalRotation(q)
  }

  private sleep(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const e = this.createEvent("DelayedCallbackEvent")
      e.bind(() => resolve())
      e.reset(seconds)
    })
  }
}
