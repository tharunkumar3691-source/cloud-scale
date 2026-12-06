/**
 * CloudScaleUIText — the one type scale for Cloud Scale's world-space text.
 *
 * Owns: TYPE_SCALE / applyTextRole (size + weight together) and makeText(),
 * which creates a light, depth-tested Text with an explicit layout rect.
 * Used only by the *UI.ts modules. Must not: hold state.
 */

export type TextRole = "Title1" | "Title2" | "HeadlineXL" | "Headline1" | "Headline2" | "Subheadline" | "Button" | "Callout" | "Body" | "Caption"

/** 1.0 = SnapOS system font metrics. */
export const FONT_SIZE_SCALE = 1.0

const TYPE_SCALE: Record<TextRole, {size: number; weight: number}> = {
  Title1: {size: 105, weight: 700},
  Title2: {size: 93, weight: 700},
  HeadlineXL: {size: 62, weight: 700},
  Headline1: {size: 54, weight: 700},
  Headline2: {size: 48, weight: 700},
  Subheadline: {size: 41, weight: 700},
  Button: {size: 39, weight: 500},
  Callout: {size: 39, weight: 700},
  Body: {size: 39, weight: 500},
  Caption: {size: 38, weight: 500}
}

export function roleSize(role: TextRole, distanceCm: number = 110): number {
  return TYPE_SCALE[role].size * FONT_SIZE_SCALE * (distanceCm / 110)
}

export function applyTextRole(t: Text, role: TextRole, distanceCm: number = 110): void {
  t.size = roleSize(role, distanceCm)
  ;(t as Text & {weight?: number}).weight = TYPE_SCALE[role].weight
}

export interface TextOpts {
  role: TextRole
  widthCm: number
  heightCm: number
  distanceCm?: number
  align?: "left" | "center" | "right"
  valign?: "top" | "center" | "bottom"
  color?: vec4
  wrap?: boolean
}

/** Deep navy used for outlines and soft backings behind free-floating text. */
const SHADE = new vec4(0.02, 0.07, 0.13, 1)

export interface LegibleOpts {
  /** Outline thickness (0..1 of the glyph). */
  outline?: number
  /** Opacity of the soft rounded backing behind the text (0 = none). */
  backing?: number
  /** How far the backing reaches past the text, in cm (sideways, up/down). */
  padX?: number
  padY?: number
}

/**
 * Keeps text readable over bright sky, cloud and rooftops: a dark outline plus a soft,
 * rounded, see-through dark backing that hugs the words. On the glasses' additive
 * display the dark parts simply vanish, so this only helps.
 */
export function makeLegible(t: Text, o: LegibleOpts = {}): void {
  const backing = o.backing ?? 0.45
  t.outlineSettings.enabled = true
  t.outlineSettings.size = o.outline ?? 0.22
  t.outlineSettings.fill.color = new vec4(SHADE.x, SHADE.y, SHADE.z, 0.92)
  t.backgroundSettings.enabled = backing > 0
  if (backing > 0) {
    const px = o.padX ?? 0.9
    const py = o.padY ?? 0.35
    t.backgroundSettings.margins = Rect.create(px, px, py, py)
    t.backgroundSettings.cornerRadius = 0.6
    t.backgroundSettings.fill.color = new vec4(SHADE.x, SHADE.y, SHADE.z, backing)
  }
  ;(t as any).__legibleBacking = backing
}

/** Fades a text and its outline and backing (from makeLegible) together. */
export function setTextAlpha(t: Text, a: number): void {
  const c = t.textFill.color
  t.textFill.color = new vec4(c.x, c.y, c.z, a)
  if (t.outlineSettings.enabled) {
    const oc = t.outlineSettings.fill.color
    t.outlineSettings.fill.color = new vec4(oc.x, oc.y, oc.z, 0.92 * a)
  }
  const backing = (t as any).__legibleBacking as number | undefined
  if (backing && t.backgroundSettings.enabled) {
    const bc = t.backgroundSettings.fill.color
    t.backgroundSettings.fill.color = new vec4(bc.x, bc.y, bc.z, backing * a)
  }
}

/** Creates a named child SceneObject with a light, depth-tested Text sized to an explicit rect. */
export function makeText(parent: SceneObject, name: string, text: string, o: TextOpts): Text {
  const so = global.scene.createSceneObject(name)
  so.setParent(parent)
  const t = so.createComponent("Component.Text") as Text
  t.text = text
  t.depthTest = true
  applyTextRole(t, o.role, o.distanceCm ?? 110)
  t.horizontalAlignment =
    o.align === "left" ? HorizontalAlignment.Left : o.align === "right" ? HorizontalAlignment.Right : HorizontalAlignment.Center
  t.verticalAlignment =
    o.valign === "top" ? VerticalAlignment.Top : o.valign === "bottom" ? VerticalAlignment.Bottom : VerticalAlignment.Center
  t.horizontalOverflow = o.wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Overflow
  t.verticalOverflow = VerticalOverflow.Overflow
  t.layoutRect = Rect.create(-o.widthCm / 2, o.widthCm / 2, -o.heightCm / 2, o.heightCm / 2)
  t.textFill.color = o.color ?? new vec4(1, 1, 1, 1)
  return t
}

/**
 * Turns off the border on every visual state of a UIKit visual (RoundedRectangleVisual),
 * so UIKit binds its lean "solid"/"fill" material instead of the bordered "full" one.
 * Workaround: in the Lens Studio 5.25 preview the bordered material drops every pixel
 * at world x < 0, and so does the gradient ("fill") material, so bordered or gradient
 * buttons and sliders lost their faces left of the start position. Pass flatColor to
 * also replace gradient fills with one flat colour. No-op for visuals without states.
 */
export function dropVisualBorders(visual: any, flatColor?: vec4): void {
  if (!visual || !visual.visualStates) return
  const states: Map<string, any> = visual.visualStates
  states.forEach((state: any) => {
    state.hasBorder = false
    if (flatColor) {
      state.baseType = "Color"
      state.baseColor = flatColor
      state.baseGradient = undefined
    }
  })
  if (flatColor) visual.baseType = "Color"
  if (typeof visual.applyRoundedRectangleState === "function") visual.applyRoundedRectangleState(true)
}
