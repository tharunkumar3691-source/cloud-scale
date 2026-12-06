import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "./CloudScaleLeafHelpers"

/**
 * Squeeze it: after four marks on cloud A (620 tonnes = 620,000 litres of water), the water becomes one
 * true-scale ball 10.6 m across, with droplets streaming in while it grows and a
 * three-line label under it. Undoing a mark hides it again.
 */
@component
export class CloudScaleSqueezeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    c.squeezeIt()
    await sleep(800)
    // Droplets stream from the cloud into the ball while it grows.
    const drops = findSceneObjectByName("SqueezeDrops")
    let streaming = 0
    if (drops) {
      for (let i = 0; i < drops.getChildrenCount(); i++) {
        if (drops.getChild(i).enabled) streaming++
      }
    }
    print("[CloudScaleLeaf] squeeze drops streaming: " + streaming)
    expect(streaming > 0).toBe(true)

    await sleep(3000)
    const s = c.getState()
    expect(s.squeezeVisible).toBe(true)
    has("Squeeze label", s.squeezeText, "620 tonnes")
    has("Squeeze label", s.squeezeText, "620,000 litres")
    has("Squeeze label", s.squeezeText, "Olympic pool")
    has("Squeeze label", s.squeezeText, "10.6 m")
    near("ball diameter (cm)", s.squeezeDiameterCm, 1060)
    expect(s.glassVisible).toBe(false)

    // Undoing a mark puts the lens back into measuring, and the ball goes away.
    c.undoLastMark()
    await sleep(300)
    expect(c.getState().squeezeVisible).toBe(false)
  }
}
