import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 2: pinching cloud A's base shows the card with 1,000 m and about 3.5 km. */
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
    expect(s.measurement.baseM).toBe(1000)
    near("horizontal distance (m)", s.measurement.horizontalM, 3500)
    has("Result card", s.resultCardText, "1,000 m")
    has("Result card", s.resultCardText, "3.5 km")
  }
}
