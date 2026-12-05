import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {controller, has, markAll, near, reset} from "../CloudScaleLeafHelpers"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"

/** Real SIK presses: Towering, Rain it out, Undo and Save buttons, and a drag on the dew point slider. */
@component
export class QaRealButtonsAndSlider extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const c = controller()
    await reset(c)
    await markAll(c, "A", 4)
    const ui = new DefaultLeafInteractor()
    const btn = (n: string) => {
      const it = findInteractableByName(n, undefined, true)
      if (!it) throw new Error("Interactable " + n + " not found")
      return it
    }
    const fairKg = c.getState().measurement.waterKg as number
    await ui.trigger(btn("ToweringButton"))
    await sleep(400)
    expect(c.getState().cloudType).toBe("towering")
    near("towering via button", (c.getState().measurement.waterKg as number) / fairKg, 2)
    await ui.trigger(btn("FairButton"))
    await sleep(400)
    expect(c.getState().cloudType).toBe("fair")
    await ui.trigger(btn("RainButton"))
    await sleep(500)
    expect(c.getState().glassVisible).toBe(true)
    has("glass via button", c.getState().glassText, "0.5 mm")
    await ui.trigger(btn("UndoButton"))
    await sleep(400)
    expect(c.getState().marksDone).toBe(3)
    const kp = c.getState().cloudKeyPointsWorld["A"]
    c.markAtWorldPoint(kp.top)
    await sleep(250)
    const before = c.getState().journal.length
    await ui.trigger(btn("SaveButton"))
    await sleep(400)
    expect(c.getState().journal.length).toBe(Math.min(before + 1, 3))
    expect(c.getState().resultCardVisible).toBe(false)
    // Slider: drag the dew point knob to the right; the dew point, grid and Air card follow.
    const d0 = c.getState().dewC
    const slider = btn("DewPointSlider")
    const right = slider.getSceneObject().getTransform().right
    await ui.drag(slider, right.uniformScale(0.25), 800)
    await sleep(500)
    const s = c.getState()
    print("[CloudScaleLeaf] slider drag dew " + d0 + " -> " + s.dewC + ", base " + s.baseM + ", grid " + s.floorGridHeightCm)
    expect(s.dewC > d0).toBe(true)
    near("grid follows base (cm)", s.floorGridHeightCm, s.baseM * 4)
    has("Air card follows", s.airCardText, "dew point " + s.dewC + " °C")
    c.setDewPoint(21)
  }
}
