import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 3: four marks give about 1.2 km wide, 0.8 km thick, 300 t, 60 elephants; Towering doubles the weight. */
@component
export class CloudScaleFourMarksScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const m = c.getState().measurement
    expect(m.marksDone).toBe(4)
    near("width (m)", m.widthM, 1200)
    near("thickness (m)", m.thicknessM, 800)
    near("water (kg)", m.waterKg, 300000)
    near("elephants", m.elephants, 60)
    const fairKg = m.waterKg as number
    c.setCloudType("towering")
    await sleep(200)
    const t = c.getState()
    expect(t.cloudType).toBe("towering")
    near("towering / fair weight ratio", (t.measurement.waterKg as number) / fairKg, 2)
    c.setCloudType("fair")
  }
}
