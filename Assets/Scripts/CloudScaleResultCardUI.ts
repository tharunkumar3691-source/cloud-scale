/**
 * CloudScaleResultCardUI — the teal result panel (UIKit), about 24 × 21.5 cm at 110 cm,
 * shown just right of the measured cloud.
 *
 * Owns: a teal BackPlate + FlexLayout column with the big lines (ResultCardText:
 * "This cloud holds / ≈ 620 tonnes of water / ≈ 100 elephants" once the cloud is
 * fully marked), a row of elephant icons (ElephantRow), a small detail line
 * (ResultDetailText: type and weight range), the next-step prompt (NextPromptText)
 * and three compact rows of UIKit Buttons: UndoButton, RainButton, SaveButton,
 * the cloud-type toggles FairButton, ToweringButton, StormButton, and one wide
 * SqueezeButton ("Squeeze it": all the cloud's water as one ball).
 * Passive view: the controller pushes text via setContent() and the selected
 * type via setSelectedType(); user intent leaves through the Event emitters.
 * Expects @inputs: glowMaterial (vertex-colour unlit, for the elephant icons).
 * Must not: hold session state or compute anything.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {BackPlate} from "UIKit.lspkg/Scripts/BackPlate"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CloudType, countUpText} from "./Core/CloudMath"
import {buildElephant} from "./CloudScaleMeshes"
import {makeText} from "./CloudScaleUIText"

const MAX_ELEPHANTS = 7

/** Seconds the numbers in the big lines take to count up to their value. */
const COUNT_UP = 1.1
/** Seconds between one elephant popping in and the next. */
const ELEPHANT_STEP = 0.14
/** Seconds one elephant takes to pop in. */
const ELEPHANT_POP = 0.35

function easeOut(x: number): number {
  const c = Math.min(1, Math.max(0, x))
  return 1 - (1 - c) * (1 - c) * (1 - c)
}

const CONTENT_Z = 0.6

@component
export class CloudScaleResultCardUI extends BaseScriptComponent {
  @ui.label('<span style="color: #60A5FA;">CloudScaleResultCardUI – teal result panel</span>')
  @ui.separator
  @ui.group_start("References")
  @input
  @hint("Vertex-colour unlit material with alpha blending, for the elephant icons")
  glowMaterial!: Material
  @ui.group_end

  @ui.separator
  @ui.group_start("Settings")
  @input
  @hint("Panel width in cm")
  @widget(new SliderWidget(18, 40, 0.5))
  cardWidth: number = 24

  @input
  @hint("Panel height in cm")
  @widget(new SliderWidget(15, 32, 0.5))
  cardHeight: number = 26.8

  @input
  @hint("Button height in cm (targets should be at least 4 cm at 1 m → 4.4 cm at 110 cm)")
  @widget(new SliderWidget(3, 6, 0.1))
  buttonHeight: number = 4.4

  @input
  @hint("Label size on the buttons")
  @widget(new SliderWidget(24, 48, 1))
  buttonTextSize: number = 36

  @input("vec4", "{0.18, 0.42, 0.47, 0.88}")
  @hint("Panel colour (deep translucent teal, so white text stands out over bright sky)")
  @widget(new ColorWidget())
  panelColor: vec4 = new vec4(0.18, 0.42, 0.47, 0.88)

  @input("vec4", "{0.55, 0.95, 1.0, 1.0}")
  @hint("Elephant icon colour")
  @widget(new ColorWidget())
  elephantColor: vec4 = new vec4(0.55, 0.95, 1.0, 1.0)

  @input("vec4", "{0.8, 0.96, 1.0, 1.0}")
  @hint("Colour of the next-step prompt")
  @widget(new ColorWidget())
  promptColor: vec4 = new vec4(0.8, 0.96, 1.0, 1.0)
  @ui.group_end

  private readonly undoEvent = new Event<void>()
  private readonly rainEvent = new Event<void>()
  private readonly saveEvent = new Event<void>()
  private readonly typeEvent = new Event<CloudType>()
  private readonly squeezeEvent = new Event<void>()
  readonly onUndo: PublicApi<void> = this.undoEvent.publicApi()
  readonly onRainItOut: PublicApi<void> = this.rainEvent.publicApi()
  readonly onSave: PublicApi<void> = this.saveEvent.publicApi()
  readonly onTypeChosen: PublicApi<CloudType> = this.typeEvent.publicApi()
  readonly onSqueeze: PublicApi<void> = this.squeezeEvent.publicApi()

  private bodyText!: Text
  private detailText!: Text
  private promptText!: Text
  private elephants: SceneObject[] = []
  private typeButtons: {[k in CloudType]?: Button} = {}
  private selectedType: CloudType = "fair"
  private syncing = false
  /** The body text being counted up to, and when the count started. */
  private bodyFinal = ""
  private bodyAt = -1
  /** Elephant icon size, and when each icon starts to pop in (−1 = hidden). */
  private elephantSize = 1
  private elephantAt: number[] = []
  private animating = false

  onAwake(): void {
    this.armReady()
    this.createEvent("UpdateEvent").bind(() => this.animate())
    this.sceneObject.createComponent("Component.Canvas")
    const plateSo = global.scene.createSceneObject("CardPlate")
    plateSo.setParent(this.sceneObject)
    const plate = plateSo.createComponent(BackPlate.getTypeName()) as BackPlate
    plate.size = new vec2(this.cardWidth, this.cardHeight)
    plate.style = "simple" // flat, even plate: gradients read as uneven haze on the additive display
    plate.onInitialized.add(() => {
      const rr = (plate as any).roundedRectangle
      if (rr) rr.backgroundColor = this.panelColor
    })

    const content = global.scene.createSceneObject("Content")
    content.setParent(this.sceneObject)
    content.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const pad = 0.9
    const innerW = this.cardWidth - pad * 2
    const col = this.makeFlex(content, FlexDirection.Column, this.cardWidth, this.cardHeight, 0.3, pad)

    // Height budget (cm): 6.2 + 2.2 + 1.4 + 1.4 + 3 × buttonHeight + 6 gaps × 0.3 must fit cardHeight − 2 × pad.
    // The big lines: "This cloud holds / ≈ 620 tonnes of water / ≈ 620,000 litres / ≈ 100 elephants".
    this.bodyText = this.flexText(col, "ResultCardText", "", "Headline2", innerW, 6.2, "left", true)
    // A dark edge keeps the white lines crisp on the translucent teal, over any background.
    this.bodyText.outlineSettings.enabled = true
    this.bodyText.outlineSettings.size = 0.2
    this.bodyText.outlineSettings.fill.color = new vec4(0.02, 0.11, 0.15, 0.9)
    this.buildElephantRow(col, innerW, 2.2)
    this.detailText = this.flexText(col, "ResultDetailText", "", "Caption", innerW, 1.4, "left")
    this.detailText.size = 36
    this.detailText.textFill.color = new vec4(1, 1, 1, 1)
    this.detailText.outlineSettings.enabled = true
    this.detailText.outlineSettings.size = 0.2
    this.detailText.outlineSettings.fill.color = new vec4(0.02, 0.11, 0.15, 0.9)
    this.promptText = this.flexText(col, "NextPromptText", "", "Callout", innerW, 1.4, "left")
    this.promptText.size = 36
    this.promptText.textFill.color = this.promptColor
    this.promptText.outlineSettings.enabled = true
    this.promptText.outlineSettings.size = 0.18
    this.promptText.outlineSettings.fill.color = new vec4(0.02, 0.11, 0.15, 0.9)

    const bw = (innerW - 2 * 0.6) / 3
    const row1 = this.flexRow(col, "ActionRow", innerW, this.buttonHeight)
    this.addButton(row1, "UndoButton", "Undo", bw, false, () => this.undoEvent.invoke())
    this.addButton(row1, "RainButton", "Rain it out", bw, false, () => this.rainEvent.invoke())
    this.addButton(row1, "SaveButton", "Save", bw, false, () => this.saveEvent.invoke())
    const row2 = this.flexRow(col, "TypeRow", innerW, this.buttonHeight)
    this.typeButtons.fair = this.addButton(row2, "FairButton", "Fair", bw, true, () => this.chooseType("fair"))
    this.typeButtons.towering = this.addButton(row2, "ToweringButton", "Towering", bw, true, () => this.chooseType("towering"))
    this.typeButtons.storm = this.addButton(row2, "StormButton", "Storm", bw, true, () => this.chooseType("storm"))
    const row3 = this.flexRow(col, "SqueezeRow", innerW, this.buttonHeight)
    this.addButton(row3, "SqueezeButton", "Squeeze it into one ball", innerW, false, () => this.squeezeEvent.invoke())
    for (const k of Object.keys(this.typeButtons) as CloudType[]) {
      const b = this.typeButtons[k]!
      b.onInitialized.add(() => this.syncTypeButtons())
    }
  }

  // ---------------------------------------------------------------- public API

  setContent(body: string, detail: string, prompt: string, elephantCount: number): void {
    const now = getTime()
    if (body !== this.bodyFinal) {
      // New numbers count up from zero; text without numbers just appears.
      this.bodyFinal = body
      this.bodyAt = now
      this.animating = true
    }
    if (this.detailText) this.detailText.text = detail
    if (this.promptText) this.promptText.text = prompt
    const n = Math.min(elephantCount, this.elephants.length)
    let k = 0
    for (let i = 0; i < this.elephants.length; i++) {
      if (i >= n) {
        this.elephantAt[i] = -1
        this.elephants[i].enabled = false
      } else if (!(this.elephantAt[i] >= 0)) {
        // Newly shown icons pop in one after another, after the earlier ones.
        this.elephantAt[i] = now + 0.25 + ELEPHANT_STEP * k++
        this.animating = true
      }
    }
    this.elephantsShown = n
    this.animate()
  }

  /** Counts the numbers in the big lines up, and pops the elephant icons in, one by one. */
  private animate(): void {
    if (!this.animating) return
    const now = getTime()
    let busy = false
    if (this.bodyText) {
      const f = this.bodyAt < 0 ? 1 : (now - this.bodyAt) / COUNT_UP
      this.bodyText.text = countUpText(this.bodyFinal, easeOut(f))
      if (f < 1) busy = true
    }
    for (let i = 0; i < this.elephants.length; i++) {
      const at = this.elephantAt[i]
      if (at === undefined || at < 0) continue
      const so = this.elephants[i]
      const f = (now - at) / ELEPHANT_POP
      so.enabled = f >= 0
      if (f < 1) busy = true
      const c = Math.min(1, Math.max(0, f))
      // Grows past full size and settles back: a small "pop".
      const k = c <= 0 ? 0.01 : easeOut(c) * (1 + 0.35 * Math.sin(Math.PI * c))
      const sz = this.elephantSize * Math.max(0.01, k)
      so.getTransform().setLocalScale(new vec3(sz, sz, sz))
    }
    this.animating = busy
  }

  /** Number of elephant icons showing. */
  get elephantIconsShown(): number {
    return this.elephantsShown
  }

  private elephantsShown = 0

  setSelectedType(type: CloudType): void {
    this.selectedType = type
    this.syncTypeButtons()
  }

  /**
   * Shows or hides the card. Hiding is deferred until the UIKit elements have
   * initialized (a SceneObject disabled before OnStart never initializes its Buttons).
   */
  setVisible(visible: boolean): void {
    this.wantVisible = visible
    if (this.ready) this.sceneObject.enabled = visible
  }

  get isVisible(): boolean {
    return this.wantVisible
  }

  private wantVisible = true
  private ready = false

  private armReady(): void {
    this.createEvent("OnStartEvent").bind(() => {
      const d = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
      d.bind(() => {
        this.ready = true
        this.sceneObject.enabled = this.wantVisible
      })
      d.reset(0.15)
    })
  }

  /** The full result lines (the final value, even while the numbers are still counting up). */
  get resultText(): string {
    return this.bodyFinal
  }

  get detailString(): string {
    return this.detailText ? this.detailText.text : ""
  }

  get promptString(): string {
    return this.promptText ? this.promptText.text : ""
  }

  // ---------------------------------------------------------------- building

  private chooseType(type: CloudType): void {
    if (this.syncing) return
    this.typeEvent.invoke(type)
    // The pressed toggle flips itself; re-sync on the next frame so exactly one stays on.
    const d = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    d.bind(() => this.syncTypeButtons())
    d.reset(0)
  }

  private syncTypeButtons(): void {
    this.syncing = true
    for (const k of Object.keys(this.typeButtons) as CloudType[]) {
      const b = this.typeButtons[k]
      if (b && b.initialized) {
        const want = k === this.selectedType
        if (b.isOn !== want) b.isOn = want
      }
    }
    this.syncing = false
  }

  /** A FlexItem row holding up to 7 elephant icons, left to right. */
  private buildElephantRow(col: SceneObject, w: number, h: number): void {
    const row = global.scene.createSceneObject("ElephantRow")
    row.setParent(col)
    const item = row.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    if (!this.glowMaterial) {
      print("CloudScaleResultCardUI: glowMaterial not wired, so no elephant icons")
      return
    }
    const c = this.elephantColor
    const mesh = buildElephant([c.x, c.y, c.z, 1], [Math.min(1, c.x + 0.25), 1, 1, 1])
    const mat = this.glowMaterial.clone()
    const size = h * 1.05
    this.elephantSize = size
    const step = w / MAX_ELEPHANTS
    for (let i = 0; i < MAX_ELEPHANTS; i++) {
      const so = global.scene.createSceneObject("Elephant_" + i)
      so.setParent(row)
      const t = so.getTransform()
      t.setLocalPosition(new vec3(-w / 2 + step * (i + 0.5), 0, 0.05))
      t.setLocalScale(new vec3(size, size, size))
      const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = mesh
      rmv.mainMaterial = mat
      so.enabled = false
      this.elephants.push(so)
    }
  }

  private makeFlex(host: SceneObject, dir: FlexDirection, w: number, h: number, gap: number, pad: number): SceneObject {
    const so = global.scene.createSceneObject(dir === FlexDirection.Column ? "Column" : "Row")
    so.setParent(host)
    const flex = so.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.onInitialized.add(() => {
      flex.width = w
      flex.height = h
      flex.direction = dir
      if (dir === FlexDirection.Column) flex.rowGap = gap
      else flex.columnGap = gap
      flex.paddingTop = pad
      flex.paddingBottom = pad
      flex.paddingLeft = pad
      flex.paddingRight = pad
      flex.justifyContent = dir === FlexDirection.Column ? FlexJustify.Start : FlexJustify.SpaceBetween
      flex.alignItems = FlexAlign.Center
    })
    return so
  }

  private flexRow(col: SceneObject, name: string, w: number, h: number): SceneObject {
    const so = global.scene.createSceneObject(name)
    so.setParent(col)
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    const flex = so.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.onInitialized.add(() => {
      flex.width = w
      flex.height = h
      flex.direction = FlexDirection.Row
      flex.columnGap = 0.6
      flex.justifyContent = FlexJustify.SpaceBetween
      flex.alignItems = FlexAlign.Center
    })
    return so
  }

  private flexText(
    col: SceneObject,
    name: string,
    text: string,
    role: "Headline2" | "Subheadline" | "Body" | "Callout" | "Caption",
    w: number,
    h: number,
    align: "left" | "center",
    wrap: boolean = false
  ): Text {
    const t = makeText(col, name, text, {role, widthCm: w, heightCm: h, align, valign: "top", wrap})
    const item = t.getSceneObject().createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    return t
  }

  private addButton(row: SceneObject, name: string, label: string, w: number, toggle: boolean, onPress: () => void): Button {
    const so = global.scene.createSceneObject(name)
    so.setParent(row)
    const btn = so.createComponent(Button.getTypeName()) as Button
    btn.setTheme("System 3.0", toggle ? "Secondary" : "Primary")
    btn.size = new vec3(w, this.buttonHeight, 1)
    const content = addContentToElement(so, {text: label, textAlignment: TextAlignment.Center, textSize: this.buttonTextSize})
    // Bright white labels (the theme's light grey vanished on the light teal faces).
    content.useTextColorOverride = true
    content.textColorOverride = new vec4(1, 1, 1, 1)
    if (toggle) btn.setIsToggleable(true)
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = this.buttonHeight
    btn.onInitialized.add(() => {
      flattenButtonFaces(btn)
      boldButtonLabel(content)
    })
    btn.onTriggerUp.add(() => onPress())
    return btn
  }
}

// Flat teal fills per state, a step lighter than the panel (not dark: dark reads as see-through on the additive display).
const FACE_IDLE = new vec4(0.27, 0.54, 0.59, 1)
const FACE_HOVER = new vec4(0.36, 0.64, 0.69, 1)
const FACE_PRESSED = new vec4(0.46, 0.75, 0.8, 1)
const FACE_ON = new vec4(0.13, 0.66, 0.79, 1)
const FACE_ON_HOVER = new vec4(0.24, 0.76, 0.88, 1)
/**
 * Gives a Button flat, borderless faces. In the Lens Studio 5.25 preview the bordered
 * squircle material ("full" variant, also the Prism material) drops every pixel at
 * world x < 0, so buttons lost their faces whenever the card sat left of the start
 * position. Without a border UIKit binds the lean "solid" variant (the one BackPlate
 * uses), which renders everywhere. Flat fills also read better on the additive display.
 */
/** Bold, outlined button label so it reads on every face colour and background. */
function boldButtonLabel(content: ElementContent): void {
  const t = content.textComponent
  if (!t) return
  ;(t as Text & {weight?: number}).weight = 700
  t.outlineSettings.enabled = true
  t.outlineSettings.size = 0.2
  t.outlineSettings.fill.color = new vec4(0.02, 0.13, 0.17, 0.92)
}

function flattenButtonFaces(btn: Button): void {
  const visual = btn.visual as any
  if (!visual || !visual.visualStates) return
  const states: Map<string, any> = visual.visualStates
  states.forEach((state: any, name: string) => {
    const n = String(name).toLowerCase()
    let face = FACE_IDLE
    if (n.indexOf("toggled") >= 0) face = n.indexOf("hover") >= 0 ? FACE_ON_HOVER : n.indexOf("trigger") >= 0 ? FACE_PRESSED : FACE_ON
    else if (n.indexOf("hover") >= 0) face = FACE_HOVER
    else if (n.indexOf("trigger") >= 0) face = FACE_PRESSED
    state.baseType = "Color"
    state.baseColor = face
    state.baseGradient = undefined
    state.hasBorder = false
  })
  visual.baseType = "Color"
  if (typeof visual.applyRoundedRectangleState === "function") visual.applyRoundedRectangleState(true)
}
