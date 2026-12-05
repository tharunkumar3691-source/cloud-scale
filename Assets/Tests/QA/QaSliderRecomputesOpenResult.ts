import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Moving the dew point with a measured cloud open recomputes the panel and the sky labels. */
@component
export class QaSliderRecomputesOpenResult extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const fairKg = c.getState().measurement.waterKg as number
    c.setDewPoint(25)
    await sleep(400)
    const s = c.getState()
    expect(s.measurement.baseM).toBe(750)
    has("sky floor label", s.skyLabels.floor, "Cloud floor · 750 m")
    near("distance at 750 m base (m)", s.measurement.horizontalM, 2880)
    // Every length scales with the base, so the weight scales with its cube: (750 / 1,250)³ = 0.216.
    near("weight follows the base", (s.measurement.waterKg as number) / fairKg, 0.216)
    has("panel", s.resultCardText, "≈ 130 tonnes of water")
    c.setDewPoint(21)
  }
}
