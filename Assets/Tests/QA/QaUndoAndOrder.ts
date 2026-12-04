import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Marks go base → left → right → top, the prompt names the next one, Undo steps back. */
@component
export class QaUndoAndOrder extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 1)
    has("prompt after base", c.getState().nextPromptText.toLowerCase(), "left edge")
    await markAll(c, "A", 0)
    const kp = c.getState().cloudKeyPointsWorld["A"]
    c.markAtWorldPoint(kp.left)
    await sleep(250)
    expect(c.getState().next).toBe("right")
    c.undoLastMark()
    await sleep(250)
    const s = c.getState()
    expect(s.marksDone).toBe(1)
    expect(s.next).toBe("left")
    c.undoLastMark()
    await sleep(250)
    expect(c.getState().resultCardVisible).toBe(false)
  }
}
