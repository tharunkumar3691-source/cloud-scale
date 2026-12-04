import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Save to journal with no marks is refused and the journal is unchanged. */
@component
export class QaSaveNeedsAMark extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    const before = c.getState().journal.length
    c.saveToJournal()
    await sleep(300)
    const s = c.getState()
    expect(s.journal.length).toBe(before)
    has("notice", s.notice ?? "", "Mark a cloud first")
    expect(s.resultCardVisible).toBe(true)
    c.undoLastMark()
  }
}
