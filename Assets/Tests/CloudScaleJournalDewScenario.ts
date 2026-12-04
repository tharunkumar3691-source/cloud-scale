import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 5: Save to journal adds cloud A; dew point 25 °C moves the grid to 500 m and the Air card reads 500 m. */
@component
export class CloudScaleJournalDewScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const before = c.getState().journal.length
    c.saveToJournal()
    await sleep(300)
    const s = c.getState()
    expect(s.journal.length).toBe(Math.min(before + 1, 3))
    const entry = s.journal[s.journal.length - 1]
    print("[CloudScaleLeaf] journal entry: " + entry.text + " | journal card: " + s.journalText.replace(/\n/g, " / "))
    expect(entry.type).toBe("fair")
    expect(entry.heightM).toBe(1000)
    near("journal water (kg)", entry.waterKg === null ? undefined : entry.waterKg, 300000)
    expect(s.marksDone).toBe(0)
    expect(s.journalText.length > 0).toBe(true)

    c.setDewPoint(25)
    await sleep(600)
    const d = c.getState()
    expect(d.dewC).toBe(25)
    expect(d.baseM).toBe(500)
    near("grid height above eye at dew 25 (cm)", d.floorGridHeightCm, 2000)
    has("Air card", d.airCardText, "dew point 25 °C")
    has("Air card", d.airCardText, "500 m")
    c.setDewPoint(21)
  }
}
