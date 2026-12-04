import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Rain it out before all four marks is refused with a notice and no glass. */
@component
export class QaRainNeedsFourMarks extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 1)
    c.rainItOut()
    await sleep(300)
    const s = c.getState()
    expect(s.glassVisible).toBe(false)
    has("notice", s.notice ?? "", "Mark all four points first")
    has("prompt on card", s.nextPromptText, "Mark all four points first")
  }
}
