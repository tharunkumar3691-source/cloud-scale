import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"

/** Clouds B and C measure back to their real sizes (within 2%). */
@component
export class QaCloudsBAndC extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "B", 4)
    let m = c.getState().measurement
    near("B distance", m.horizontalM, 6000)
    near("B width", m.widthM, 2000)
    near("B thickness", m.thicknessM, 2500)
    c.saveToJournal()
    await markAll(c, "C", 4)
    m = c.getState().measurement
    near("C distance", m.horizontalM, 2500)
    near("C width", m.widthM, 600)
    near("C thickness", m.thicknessM, 400)
    c.undoLastMark(); c.undoLastMark(); c.undoLastMark(); c.undoLastMark()
  }
}
