import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** The glass hides on the next mark and fades after 8 seconds. */
@component
export class QaGlassHidesOnMarkAndFades extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    c.rainItOut()
    await sleep(300)
    expect(c.getState().glassVisible).toBe(true)
    c.undoLastMark()
    await sleep(300)
    expect(c.getState().glassVisible).toBe(false)
    const kp = c.getState().cloudKeyPointsWorld["A"]
    c.markAtWorldPoint(kp.top)
    c.rainItOut()
    await sleep(300)
    expect(c.getState().glassVisible).toBe(true)
    await sleep(9000)
    expect(c.getState().glassVisible).toBe(false)
  }
}
