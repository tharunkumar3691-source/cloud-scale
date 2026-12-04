import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Moving the dew point with a measured cloud open recomputes the card. */
@component
export class QaSliderRecomputesOpenResult extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    c.setDewPoint(25)
    await sleep(400)
    const s = c.getState()
    expect(s.measurement.baseM).toBe(500)
    has("card", s.resultCardText, "Cloud floor (height):  500 m")
    near("distance at 500 m base (m)", s.measurement.horizontalM, 1750)
    c.setDewPoint(21)
  }
}
