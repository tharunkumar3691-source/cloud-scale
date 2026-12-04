import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 1: at start the grid shows and the Air card reads 29 °C / dew point 21 °C → 1,000 m. */
@component
export class CloudScaleStartScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1000)
    const c = controller()
    await reset(c)
    const s = c.getState()
    const grid = findSceneObjectByName("CloudFloorGrid")
    expect(!!grid && grid.isEnabledInHierarchy).toBe(true)
    // 1,000 m at 1/25 scale = 40 m = 4,000 cm above the eye.
    near("grid height above eye (cm)", s.floorGridHeightCm, 4000)
    expect(s.baseM).toBe(1000)
    has("Air card", s.airCardText, "29 °C")
    has("Air card", s.airCardText, "dew point 21 °C")
    has("Air card", s.airCardText, "1,000 m")
  }
}
