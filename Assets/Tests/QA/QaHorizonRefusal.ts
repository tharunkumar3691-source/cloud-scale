import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** A base mark below 3° elevation is refused with "Too close to the horizon to measure". */
@component
export class QaHorizonRefusal extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    const e = c.getState().eye
    // 1° above the horizon, 10 m ahead.
    c.markAtWorldPoint({x: e.x, y: e.y + Math.tan(Math.PI / 180) * 1000, z: e.z - 1000})
    await sleep(300)
    const s = c.getState()
    expect(s.marksDone).toBe(0)
    has("notice", s.notice ?? "", "Too close to the horizon to measure")
    expect(s.resultCardVisible).toBe(true)
    // 5° is accepted.
    c.markAtWorldPoint({x: e.x, y: e.y + Math.tan(5 * Math.PI / 180) * 1000, z: e.z - 1000})
    await sleep(300)
    expect(c.getState().marksDone).toBe(1)
  }
}
