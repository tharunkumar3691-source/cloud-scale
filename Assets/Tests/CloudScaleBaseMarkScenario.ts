import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 2: pinching cloud A's base shows the panel and the sky labels: cloud floor 1,250 m, 4.8 km away. */
@component
export class CloudScaleBaseMarkScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 1)
    const s = c.getState()
    expect(s.marksDone).toBe(1)
    expect(s.resultCardVisible).toBe(true)
    expect(s.measurement.baseM).toBe(1250)
    near("horizontal distance (m)", s.measurement.horizontalM, 4800)
    has("Result panel", s.resultCardText, "Cloud floor · 1,250 m")
    has("Result panel", s.resultCardText, "4.8 km away")
    has("Sky floor label", s.skyLabels.floor, "Cloud floor · 1,250 m")
    has("Sky distance label", s.skyLabels.away, "4.8 km away")
  }
}
