import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** The dew point can never be above the air temperature; sliders clamp to 10–40 °C and 0–30 °C. */
@component
export class QaDewNeverAboveAir extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    c.setDewPoint(35)
    await sleep(200)
    let s = c.getState()
    expect(s.dewC <= s.airC).toBe(true)
    c.setAir(15)
    await sleep(200)
    s = c.getState()
    print("[CloudScaleLeaf] air " + s.airC + " dew " + s.dewC)
    expect(s.dewC <= 15).toBe(true)
    c.setAir(99)
    c.setDewPoint(-20)
    await sleep(200)
    s = c.getState()
    expect(s.airC).toBe(40)
    expect(s.dewC).toBe(0)
    c.setAir(31)
    c.setDewPoint(21)
  }
}
