import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {CloudScaleBaseMarkScenario} from "./CloudScaleBaseMarkScenario"
import {CloudScaleFourMarksScenario} from "./CloudScaleFourMarksScenario"
import {CloudScaleJournalDewScenario} from "./CloudScaleJournalDewScenario"
import {CloudScaleRainScenario} from "./CloudScaleRainScenario"
import {CloudScaleSqueezeScenario} from "./CloudScaleSqueezeScenario"
import {CloudScaleStartScenario} from "./CloudScaleStartScenario"
import {QaRainNeedsFourMarks} from "./QA/QaRainNeedsFourMarks"
import {QaSaveNeedsAMark} from "./QA/QaSaveNeedsAMark"
import {QaHorizonRefusal} from "./QA/QaHorizonRefusal"
import {QaUndoAndOrder} from "./QA/QaUndoAndOrder"
import {QaDewNeverAboveAir} from "./QA/QaDewNeverAboveAir"
import {QaJournalMaxThreeCardHides} from "./QA/QaJournalMaxThreeCardHides"
import {QaStormAndRange} from "./QA/QaStormAndRange"
import {QaSliderRecomputesOpenResult} from "./QA/QaSliderRecomputesOpenResult"
import {QaGlassHidesOnMarkAndFades} from "./QA/QaGlassHidesOnMarkAndFades"
import {QaCloudsBAndC} from "./QA/QaCloudsBAndC"
import {QaRealButtonsAndSlider} from "./QA/QaRealButtonsAndSlider"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-start-grid-air", typename: CloudScaleStartScenario.getTypeName()},
    {id: "c2-base-mark-card", typename: CloudScaleBaseMarkScenario.getTypeName()},
    {id: "c3-four-marks-towering", typename: CloudScaleFourMarksScenario.getTypeName()},
    {id: "c4-rain-glass", typename: CloudScaleRainScenario.getTypeName()},
    {id: "c5-journal-dew-25", typename: CloudScaleJournalDewScenario.getTypeName()},
    {id: "c6-squeeze-it", typename: CloudScaleSqueezeScenario.getTypeName()},
    {id: "qa01-rain-needs-four-marks", typename: QaRainNeedsFourMarks.getTypeName()},
    {id: "qa02-save-needs-a-mark", typename: QaSaveNeedsAMark.getTypeName()},
    {id: "qa03-horizon-refusal", typename: QaHorizonRefusal.getTypeName()},
    {id: "qa04-undo-and-order", typename: QaUndoAndOrder.getTypeName()},
    {id: "qa05-dew-never-above-air", typename: QaDewNeverAboveAir.getTypeName()},
    {id: "qa06-journal-max-three-card-hides", typename: QaJournalMaxThreeCardHides.getTypeName()},
    {id: "qa07-storm-and-range", typename: QaStormAndRange.getTypeName()},
    {id: "qa08-slider-recomputes-open-result", typename: QaSliderRecomputesOpenResult.getTypeName()},
    {id: "qa09-glass-hides-on-mark-and-fades", typename: QaGlassHidesOnMarkAndFades.getTypeName()},
    {id: "qa10-clouds-b-and-c", typename: QaCloudsBAndC.getTypeName()},
    {id: "qa11-real-buttons-and-slider", typename: QaRealButtonsAndSlider.getTypeName()}
  ]
}
