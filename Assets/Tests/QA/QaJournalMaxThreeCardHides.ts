import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Save hides the card and clears marks; the journal keeps the latest 3 clouds. */
@component
export class QaJournalMaxThreeCardHides extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    for (const id of ["A", "B", "C", "A"]) {
      await markAll(c, id, 4)
      c.saveToJournal()
      await sleep(300)
      const s = c.getState()
      expect(s.marksDone).toBe(0)
      expect(s.resultCardVisible).toBe(false)
    }
    const s = c.getState()
    expect(s.journal.length).toBe(3)
    const rows = s.journalText.split("\n").length - 1
    print("[CloudScaleLeaf] journal rows " + rows + " | " + s.journalText.replace(/\n/g, " / "))
    expect(rows).toBe(3)
  }
}
