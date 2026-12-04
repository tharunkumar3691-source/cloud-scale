/**
 * CloudScaleAudio — the three short cues.
 *
 * Owns: one AudioComponent per cue (LowLatency so interactive cues are not
 * delayed) and their volumes. Expects @inputs: tick, ping, rain audio tracks.
 * Must not: decide when cues play (the controller / arrow call these methods).
 */
@component
export class CloudScaleAudio extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleAudio – sound cues</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Soft tick played when the out-of-view arrow appears")
  tickTrack!: AudioTrackAsset

  @input
  @hint("Short ping played when a mark is placed")
  pingTrack!: AudioTrackAsset

  @input
  @hint("Water trickle played when the measuring glass fills")
  rainTrack!: AudioTrackAsset
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Volume of the soft tick")
  @widget(new SliderWidget(0, 1, 0.05))
  tickVolume: number = 0.35

  @input
  @hint("Volume of the mark ping")
  @widget(new SliderWidget(0, 1, 0.05))
  pingVolume: number = 0.5

  @input
  @hint("Volume of the water trickle")
  @widget(new SliderWidget(0, 1, 0.05))
  rainVolume: number = 0.6
  @ui.group_end

  private tick?: AudioComponent
  private ping?: AudioComponent
  private rain?: AudioComponent

  onAwake(): void {
    this.tick = this.make("Tick", this.tickTrack, this.tickVolume)
    this.ping = this.make("Ping", this.pingTrack, this.pingVolume)
    this.rain = this.make("Rain", this.rainTrack, this.rainVolume)
  }

  playTick(): void {
    this.play(this.tick)
  }

  playPing(): void {
    this.play(this.ping)
  }

  playRain(): void {
    this.play(this.rain)
  }

  private make(name: string, track: AudioTrackAsset, volume: number): AudioComponent | undefined {
    if (!track) {
      print("CloudScaleAudio: " + name + " track not wired")
      return undefined
    }
    const so = global.scene.createSceneObject(name)
    so.setParent(this.sceneObject)
    const a = so.createComponent("Component.AudioComponent") as AudioComponent
    a.audioTrack = track
    a.volume = volume
    a.playbackMode = Audio.PlaybackMode.LowLatency
    return a
  }

  private play(a?: AudioComponent): void {
    if (!a) return
    if (a.isPlaying()) a.stop(false)
    a.play(1)
  }
}
