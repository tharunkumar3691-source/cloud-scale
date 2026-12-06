import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Storm is 4× fair-weather; the panel's detail line shows the half-to-double range. */
@component
export class QaStormAndRange extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const fair = c.getState().measurement
    has("panel range", c.getState().resultDetailText, "range 310 to 1,240 tonnes")
    c.setCloudType("storm")
    await sleep(200)
    const st = c.getState().measurement
    near("storm / fair", (st.waterKg as number) / (fair.waterKg as number), 4)
    near("storm low / mass", (st.waterLowKg as number) / (st.waterKg as number), 0.5)
    near("storm high / mass", (st.waterHighKg as number) / (st.waterKg as number), 2)
    c.setCloudType("fair")
  }
}
