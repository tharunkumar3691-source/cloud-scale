import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/** Criterion 4: Rain it out shows the beaker at 0.5 mm, ×100, with the number, while drops fall into it. */
@component
export class CloudScaleRainScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    c.rainItOut()
    await sleep(600)
    const s = c.getState()
    expect(s.glassVisible).toBe(true)
    near("rain (mm)", s.measurement.rainMm, 0.4625)
    has("Glass", s.glassText, "0.5 mm")
    const mag = findSceneObjectByName("MagnifyLabelText")
    expect(!!mag && mag.isEnabledInHierarchy).toBe(true)
    const magText = (mag.getComponent("Component.Text") as Text).text
    has("Glass label", magText, "×100")
    expect(s.glassLevelCm > 0).toBe(true)
    // Drops fall from the cloud into the beaker while it fills.
    const drops = findSceneObjectByName("RainDrops")
    let falling = 0
    if (drops) {
      for (let i = 0; i < drops.getChildrenCount(); i++) {
        if (drops.getChild(i).enabled) falling++
      }
    }
    print("[CloudScaleLeaf] rain drops falling: " + falling)
    expect(falling > 0).toBe(true)
  }
}
