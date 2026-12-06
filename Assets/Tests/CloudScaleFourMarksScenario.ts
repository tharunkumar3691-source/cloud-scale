import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/**
 * Criterion 3: four marks give 1.6 km wide, 925 m thick, about 620 t of water and
 * about 100 elephants (6 t each), shown as "This cloud holds / ≈ 620 tonnes of water /
 * ≈ 100 elephants" with elephant icons; Towering doubles the weight.
 */
@component
export class CloudScaleFourMarksScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const s = c.getState()
    const m = s.measurement
    expect(m.marksDone).toBe(4)
    near("width (m)", m.widthM, 1600)
    near("thickness (m)", m.thicknessM, 925)
    near("water (kg)", m.waterKg, 620000)
    near("elephants", m.elephants, 103)
    has("Result panel", s.resultCardText, "This cloud holds")
    has("Result panel", s.resultCardText, "≈ 620 tonnes of water")
    has("Result panel", s.resultCardText, "≈ 620,000 litres")
    has("Result panel", s.resultCardText, "≈ 100 elephants")
    print("[CloudScaleLeaf] elephant icons: " + s.elephantIcons)
    expect(s.elephantIcons).toBe(7)
    has("Sky width label", s.skyLabels.wide, "1.6 km wide")
    const fairKg = m.waterKg as number
    c.setCloudType("towering")
    await sleep(200)
    const t = c.getState()
    expect(t.cloudType).toBe("towering")
    near("towering / fair weight ratio", (t.measurement.waterKg as number) / fairKg, 2)
    c.setCloudType("fair")
  }
}
