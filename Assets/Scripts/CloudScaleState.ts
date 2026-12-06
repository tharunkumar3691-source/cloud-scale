/**
 * CloudScaleState — the single owner of Cloud Scale's session state.
 *
 * Owns: air temperature, dew point, the four marks (in order), the cloud type,
 * the rain result and the Cloud Journal. Builds every string the cards show.
 * Pure TypeScript: no Lens Studio APIs, no scene access. All maths comes from
 * Core/CloudMath — this file only stores, sequences and formats.
 * Must not: touch SceneObjects, play sounds, or compute geometry.
 */
import {
  CLOUD_TYPE_LABEL,
  CloudType,
  HOW_IT_WORKS,
  LWC_G_PER_M3,
  MARK_ORDER,
  MarkKind,
  Marks,
  Measurement,
  NEXT_PROMPT,
  SAMPLE_AIR_C,
  SAMPLE_DEW_POINT_C,
  TOO_LOW_MESSAGE,
  Vec3Like,
  WHY_IT_FLOATS,
  aboutElephantsLine,
  aboutLitresLine,
  aboutTonnesLine,
  airLine,
  clampAir,
  clampDewPoint,
  cloudBaseM,
  formatHeight,
  formatLength,
  formatRain,
  formatTonnes,
  glassLevelCm,
  measure,
  nextMark,
  squeezeCompareLine,
  squeezeLine,
  squeezePoolLine,
  tonnesNumber,
  waterBallDiameterM
} from "./Core/CloudMath"

export interface MarkRecord {
  kind: MarkKind
  /** World-space hit point (cm). */
  point: Vec3Like
  /** World-space eye position when the mark was made (cm). */
  eye: Vec3Like
}

export interface JournalEntry {
  type: CloudType
  heightM: number
  waterKg: number | null
  text: string
}

export interface AddMarkResult {
  accepted: boolean
  kind?: MarkKind
  reason?: string
}

export const JOURNAL_MAX = 3
export const ALL_MARKS_DONE_PROMPT = "All four marks done. Try Rain it out or Squeeze it."
export const NEED_ALL_MARKS_FOR_RAIN = "Mark all four points first, then Rain it out."
export const NEED_ALL_MARKS_FOR_SQUEEZE = "Mark all four points first, then Squeeze it."

/** "Squeeze it": the cloud's water as one ball (numbers from CloudMath). */
export interface SqueezeResult {
  diameterM: number
  /** The label under the ball, one string per line. */
  lines: string[]
}
export const NEED_A_MARK_TO_SAVE = "Mark a cloud first, then Save to journal."

export class CloudScaleState {
  airC: number = SAMPLE_AIR_C
  dewC: number = SAMPLE_DEW_POINT_C
  type: CloudType = "fair"
  marks: MarkRecord[] = []
  journal: JournalEntry[] = []
  /** Message that overrides the "Next:" prompt (refusals, hints). Cleared on the next accepted action. */
  notice: string | null = null
  /** Rain shown in the glass (mm), or null when the glass is not showing. */
  rainShownMm: number | null = null

  get baseM(): number {
    return cloudBaseM(this.airC, this.dewC)
  }

  /** Clamp and set the air temperature; the dew point is re-clamped so it never exceeds the air. */
  setAir(airC: number): void {
    this.airC = Math.round(clampAir(airC))
    this.dewC = clampDewPoint(this.airC, this.dewC)
  }

  /** Clamp and set the dew point (never above the air temperature). */
  setDew(dewC: number): void {
    this.dewC = clampDewPoint(this.airC, Math.round(dewC))
  }

  setType(type: CloudType): void {
    this.type = type
    if (this.rainShownMm !== null) {
      const m = this.measurement()
      this.rainShownMm = m.rainMm !== undefined ? m.rainMm : null
    }
  }

  marksAsDirections(): Marks {
    const out: Marks = {}
    for (const r of this.marks) {
      out[r.kind] = {x: r.point.x - r.eye.x, y: r.point.y - r.eye.y, z: r.point.z - r.eye.z}
    }
    return out
  }

  measurement(): Measurement {
    return measure(this.marksAsDirections(), this.baseM, this.type)
  }

  nextKind(): MarkKind | undefined {
    return nextMark(this.marksAsDirections())
  }

  /** Adds the next mark in order. A base mark below 3° is refused with TOO_LOW_MESSAGE. */
  addMark(point: Vec3Like, eye: Vec3Like): AddMarkResult {
    const kind = this.nextKind()
    if (kind === undefined) {
      this.notice = ALL_MARKS_DONE_PROMPT
      return {accepted: false, reason: ALL_MARKS_DONE_PROMPT}
    }
    const record: MarkRecord = {kind, point: {x: point.x, y: point.y, z: point.z}, eye: {x: eye.x, y: eye.y, z: eye.z}}
    this.marks.push(record)
    const m = this.measurement()
    if (!m.ok) {
      this.marks.pop()
      this.notice = m.reason ?? TOO_LOW_MESSAGE
      return {accepted: false, kind, reason: this.notice}
    }
    this.notice = null
    this.rainShownMm = null
    return {accepted: true, kind}
  }

  undoLastMark(): MarkKind | undefined {
    const r = this.marks.pop()
    this.notice = null
    this.rainShownMm = null
    return r ? r.kind : undefined
  }

  /** Computes the rain for the glass; returns null (and sets a notice) if the measurement is incomplete. */
  rainItOut(): number | null {
    const m = this.measurement()
    if (m.rainMm === undefined) {
      this.notice = NEED_ALL_MARKS_FOR_RAIN
      this.rainShownMm = null
      return null
    }
    this.notice = null
    this.rainShownMm = m.rainMm
    return m.rainMm
  }

  /** All the cloud's water as one ball; null (and a notice) until the weight is known. */
  squeeze(): SqueezeResult | null {
    const m = this.measurement()
    if (m.waterKg === undefined) {
      this.notice = NEED_ALL_MARKS_FOR_SQUEEZE
      return null
    }
    this.notice = null
    const w = m.waterKg
    return {diameterM: waterBallDiameterM(w), lines: [squeezeLine(w), squeezePoolLine(w), squeezeCompareLine(w)]}
  }

  clearRain(): void {
    this.rainShownMm = null
  }

  /** Adds the current cloud to the journal (keeps the latest 3) and clears the marks. */
  saveToJournal(): JournalEntry | null {
    if (this.marks.length === 0) {
      this.notice = NEED_A_MARK_TO_SAVE
      return null
    }
    const m = this.measurement()
    const waterKg = m.waterKg !== undefined ? m.waterKg : null
    const heightM = m.baseM
    const text =
      CLOUD_TYPE_LABEL[this.type] +
      " · base " +
      formatHeight(heightM) +
      " · " +
      (waterKg !== null ? formatTonnes(waterKg) + " of water" : "weight not measured")
    const entry: JournalEntry = {type: this.type, heightM, waterKg, text}
    this.journal.push(entry)
    while (this.journal.length > JOURNAL_MAX) this.journal.shift()
    this.marks = []
    this.notice = null
    this.rainShownMm = null
    return entry
  }

  // -------------------------------------------------------------------------
  // Strings shown on the cards (kept here so tests and the view agree)
  // -------------------------------------------------------------------------

  airCardText(): string {
    return airLine(this.airC, this.dewC)
  }

  resultTitleText(): string {
    return "Cloud measurement  (" + this.marks.length + " of 4 marks)"
  }

  /**
   * The big lines on the panel. Before the weight is known it grows line by line
   * (cloud floor, distance, width, thickness); with all four marks it becomes
   * "This cloud holds / ≈ 620 tonnes of water / ≈ 620,000 litres / ≈ 100 elephants".
   */
  resultCardText(): string {
    const m = this.measurement()
    if (m.waterKg !== undefined && m.elephants !== undefined) {
      return ["This cloud holds", aboutTonnesLine(m.waterKg), aboutLitresLine(m.waterKg), aboutElephantsLine(m.elephants)].join("\n")
    }
    const lines: string[] = []
    lines.push(this.floorLabel())
    if (m.horizontalM !== undefined) lines.push(formatLength(m.horizontalM) + " away")
    if (m.widthM !== undefined) lines.push(formatLength(m.widthM) + " wide")
    return lines.join("\n")
  }

  /** The small line under the big ones: cloud type, and the weight range once known. */
  resultDetailText(): string {
    const m = this.measurement()
    if (m.waterLowKg !== undefined && m.waterHighKg !== undefined) {
      return CLOUD_TYPE_LABEL[this.type] + " · range " + tonnesNumber(m.waterLowKg) + " to " + formatTonnes(m.waterHighKg)
    }
    return CLOUD_TYPE_LABEL[this.type] + " · " + LWC_G_PER_M3[this.type] + " g of water per m³"
  }

  /** How many elephant icons the panel shows (0 until the weight is known, at most 7). */
  elephantIconCount(): number {
    const m = this.measurement()
    if (m.elephants === undefined) return 0
    return Math.max(1, Math.min(7, Math.round(m.elephants / 15)))
  }

  // Labels drawn in the sky around the marked cloud.

  /** "Cloud floor · 1,250 m" */
  floorLabel(): string {
    return "Cloud floor · " + formatHeight(this.baseM)
  }

  /** "4.8 km away", or "" before the base is marked. */
  awayLabel(): string {
    const m = this.measurement()
    return m.horizontalM !== undefined ? formatLength(m.horizontalM) + " away" : ""
  }

  /** "1.6 km wide", or "" before both edges are marked. */
  wideLabel(): string {
    const m = this.measurement()
    return m.widthM !== undefined ? formatLength(m.widthM) + " wide" : ""
  }

  nextPromptText(): string {
    if (this.notice) return this.notice
    const k = this.nextKind()
    if (k === undefined) return ALL_MARKS_DONE_PROMPT
    return NEXT_PROMPT[k]
  }

  factText(): string {
    return "Why it floats: " + WHY_IT_FLOATS + "\nHow it works: " + HOW_IT_WORKS
  }

  journalText(): string {
    if (this.journal.length === 0) return "Cloud Journal\n(no clouds saved yet)"
    const rows = this.journal.map((e, i) => i + 1 + ". " + e.text)
    return "Cloud Journal\n" + rows.join("\n")
  }

  glassText(): string {
    if (this.rainShownMm === null) return ""
    return formatRain(this.rainShownMm) + " of rain"
  }

  glassLevelCm(): number {
    return this.rainShownMm === null ? 0 : glassLevelCm(this.rainShownMm)
  }

  /** Kinds of marks currently stored, in order. */
  markKinds(): MarkKind[] {
    return MARK_ORDER.filter((k) => this.marks.some((r) => r.kind === k))
  }
}
