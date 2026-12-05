/**
 * CloudScaleAirCardUI — the small, low Air card (UIKit), about 25 × 18 cm at 90 cm.
 *
 * Owns: a BackPlate + FlexLayout column with the air line (AirCardText), two
 * UIKit sliders (AirSlider 10–40 °C, DewPointSlider 0–30 °C) with value labels,
 * the Cloud Journal list (JournalText) and the stand-in labels ("Preview sky:
 * clouds at 1/25 scale", "Sample air (live weather on real glasses)").
 * Passive view: the controller pushes strings and slider positions; slider
 * movement leaves through onAirSlider / onDewSlider (°C, already mapped).
 * Must not: clamp, round or store air values (the controller/state does that).
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {BackPlate} from "UIKit.lspkg/Scripts/BackPlate"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Slider} from "UIKit.lspkg/Scripts/Components/Slider/Slider"
import {AIR_MAX_C, AIR_MIN_C, DEW_MAX_C, DEW_MIN_C} from "./Core/CloudMath"
import {dropVisualBorders, makeText} from "./CloudScaleUIText"

const CONTENT_Z = 0.6
const DIST = 90

@component
export class CloudScaleAirCardUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleAirCardUI – air card + Cloud Journal</span>')
  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Card width in cm")
  @widget(new SliderWidget(18, 36, 0.5))
  cardWidth: number = 25

  @input
  @hint("Card height in cm")
  @widget(new SliderWidget(12, 28, 0.5))
  cardHeight: number = 18

  @input
  @hint("Slider height in cm (targets at least 4 cm at 1 m → 3.6 cm at 90 cm)")
  @widget(new SliderWidget(1.5, 5, 0.1))
  sliderHeight: number = 3.6

  @input
  @hint("Text opacity when the card is not looked at")
  @widget(new SliderWidget(0.2, 1, 0.05))
  idleOpacity: number = 0.55

  @input("vec4", "{0.55, 0.82, 1.0, 1.0}")
  @hint("Accent colour for the air line")
  @widget(new ColorWidget())
  accentColor: vec4 = new vec4(0.55, 0.82, 1.0, 1.0)
  @ui.group_end

  private readonly airEvent = new Event<number>()
  private readonly dewEvent = new Event<number>()
  readonly onAirSlider: PublicApi<number> = this.airEvent.publicApi()
  readonly onDewSlider: PublicApi<number> = this.dewEvent.publicApi()

  private airText!: Text
  private airValue!: Text
  private dewValue!: Text
  private journalText!: Text
  private noteText!: Text
  private texts: {t: Text; base: vec4}[] = []
  private airSlider!: Slider
  private dewSlider!: Slider
  private suppress = false
  private opacity = 1

  onAwake(): void {
    this.sceneObject.createComponent("Component.Canvas")
    const plateSo = global.scene.createSceneObject("AirPlate")
    plateSo.setParent(this.sceneObject)
    const plate = plateSo.createComponent(BackPlate.getTypeName()) as BackPlate
    plate.size = new vec2(this.cardWidth, this.cardHeight)
    plate.style = "simple" // flat, even plate: gradients read as uneven haze on the additive display

    const content = global.scene.createSceneObject("Content")
    content.setParent(this.sceneObject)
    content.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const pad = 0.9
    const innerW = this.cardWidth - pad * 2
    const col = global.scene.createSceneObject("Column")
    col.setParent(content)
    const flex = col.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.onInitialized.add(() => {
      flex.width = this.cardWidth
      flex.height = this.cardHeight
      flex.direction = FlexDirection.Column
      flex.rowGap = 0.25
      flex.paddingTop = pad
      flex.paddingBottom = pad
      flex.paddingLeft = pad
      flex.paddingRight = pad
      flex.justifyContent = FlexJustify.Start
      flex.alignItems = FlexAlign.Center
    })

    this.airText = this.flexText(col, "AirCardText", "", innerW, 1.3, "Callout", this.accentColor, false)
    this.airValue = this.sliderRow(col, "AirRow", "AirSlider", "Air", innerW, (v) => this.airEvent.invoke(AIR_MIN_C + v * (AIR_MAX_C - AIR_MIN_C)))
    this.dewValue = this.sliderRow(col, "DewRow", "DewPointSlider", "Dew point", innerW, (v) =>
      this.dewEvent.invoke(DEW_MIN_C + v * (DEW_MAX_C - DEW_MIN_C))
    )
    this.journalText = this.flexText(col, "JournalText", "Cloud Journal", innerW, 4.2, "Caption", new vec4(1, 1, 1, 1), true)
    this.noteText = this.flexText(
      col,
      "StandInNoteText",
      "Cloud floor = 125 m × (air − dew point), Espy's rule. Good for cumulus.\nPreview sky: clouds at 1/25 scale\nSample air (live weather on real glasses)",
      innerW,
      2.4,
      "Caption",
      new vec4(1, 0.93, 0.6, 1),
      true
    )
    this.noteText.size = 24
  }

  // ---------------------------------------------------------------- public API

  setAirLine(text: string): void {
    if (this.airText) this.airText.text = text
  }

  setJournal(text: string): void {
    if (this.journalText) this.journalText.text = text
  }

  /**
   * Moves the sliders to the given °C values without echoing events back.
   * `moving` names the slider the user is dragging right now; it is left where the hand put it.
   */
  setSliderValues(airC: number, dewC: number, moving: "air" | "dew" | null = null): void {
    if (this.airValue) this.airValue.text = "Air  " + Math.round(airC) + " °C"
    if (this.dewValue) this.dewValue.text = "Dew point  " + Math.round(dewC) + " °C"
    const a = (airC - AIR_MIN_C) / (AIR_MAX_C - AIR_MIN_C)
    const d = (dewC - DEW_MIN_C) / (DEW_MAX_C - DEW_MIN_C)
    this.suppress = true
    if (moving !== "air") this.setSlider(this.airSlider, a)
    if (moving !== "dew") this.setSlider(this.dewSlider, d)
    this.suppress = false
  }

  /** 1 = fully bright (looked at), lower = dimmed. */
  setOpacity(o: number): void {
    if (Math.abs(o - this.opacity) < 0.01) return
    this.opacity = o
    for (const e of this.texts) e.t.textFill.color = new vec4(e.base.x, e.base.y, e.base.z, e.base.w * o)
  }

  get airLineText(): string {
    return this.airText ? this.airText.text : ""
  }

  get journalString(): string {
    return this.journalText ? this.journalText.text : ""
  }

  // ---------------------------------------------------------------- building

  private setSlider(s: Slider, v: number): void {
    if (!s) return
    const c = Math.max(0, Math.min(1, v))
    if (s.initialized) {
      if (Math.abs(s.currentValue - c) > 1e-4) s.currentValue = c
    } else {
      ;(s as any)._defaultValue = c
      ;(s as any)._currentValue = c
    }
  }

  private flexText(col: SceneObject, name: string, text: string, w: number, h: number, role: "Callout" | "Caption", color: vec4, wrap: boolean): Text {
    const t = makeText(col, name, text, {role, widthCm: w, heightCm: h, distanceCm: DIST, align: "left", valign: "top", wrap, color})
    const item = t.getSceneObject().createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    this.texts.push({t, base: color})
    return t
  }

  private sliderRow(col: SceneObject, rowName: string, sliderName: string, label: string, w: number, onValue: (v: number) => void): Text {
    const row = global.scene.createSceneObject(rowName)
    row.setParent(col)
    const item = row.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = this.sliderHeight
    const flex = row.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.onInitialized.add(() => {
      flex.width = w
      flex.height = this.sliderHeight
      flex.direction = FlexDirection.Row
      flex.columnGap = 0.6
      flex.justifyContent = FlexJustify.SpaceBetween
      flex.alignItems = FlexAlign.Center
    })
    const labelW = 7.2
    const valueText = makeText(row, rowName + "Label", label, {
      role: "Caption",
      widthCm: labelW,
      heightCm: 1.2,
      distanceCm: DIST,
      align: "left"
    })
    const li = valueText.getSceneObject().createComponent(FlexItem.getTypeName()) as FlexItem
    li.overrideWidth = labelW
    li.overrideHeight = 1.2
    this.texts.push({t: valueText, base: new vec4(1, 1, 1, 1)})

    const sliderW = w - labelW - 0.6
    const so = global.scene.createSceneObject(sliderName)
    so.setParent(row)
    const slider = so.createComponent(Slider.getTypeName()) as Slider
    ;(slider as any)._size = new vec3(sliderW, this.sliderHeight * 0.6, 1)
    const si = so.createComponent(FlexItem.getTypeName()) as FlexItem
    si.overrideWidth = sliderW
    si.overrideHeight = this.sliderHeight
    slider.onInitialized.add(() => {
      // Taller hit area than the visual track so the target meets the size guideline.
      slider.colliderFitElement = false
      slider.colliderSize = new vec3(sliderW + 1, this.sliderHeight, 2)
      dropVisualBorders(slider.visual)
      dropVisualBorders(slider.trackFillVisual, new vec4(0.3, 0.52, 0.86, 1))
      dropVisualBorders(slider.knobVisual, new vec4(0.92, 0.95, 1, 1))
    })
    slider.onValueChange.add((v: number) => {
      if (!this.suppress) onValue(v)
    })
    if (sliderName === "AirSlider") this.airSlider = slider
    else this.dewSlider = slider
    return valueText
  }
}
