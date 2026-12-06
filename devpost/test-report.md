# Cloud Scale — QA test report

- **Date:** 2026-12-04, with a redesign on 2026-12-05 and new features on 2026-12-06
- **Build:** CloudScale.esproj in Lens Studio 5.25, Specs target, Preview 1 (SPECS 27, Interactive)
- **Current verdict (2026-12-06, Lens code as of commit bc532c2):** compile clean, no runtime errors, **LEAF 17/17 pass**, **Node 16/16 pass**. See the next section. The sections after it are the earlier history, with the numbers of their day.
- **Verdict (before the redesign):** every automated test passes (16/16 LEAF, 13/13 Node). Manual inspection found 1 visual defect in the main demo shot and 2 minor layout issues. All 3 were fixed and verified on 2026-12-05 (see Fix status).
- **Redesign to match the concept video (2026-12-05), verified in Lens Studio:** compile clean, no runtime errors or warnings, **LEAF 16/16 pass**, Node 13/13. Preview 1 captures match the video's layout (see the next section). Project saved.

## Update (2026-12-06): Squeeze it, litres, clearer text
What changed:
- **Squeeze it:** a third row on the teal panel, "Squeeze it into one ball". All of cloud A's water (about 620 tonnes) becomes one true-scale ball of water, 10.6 m across, 75 m away beside the cloud. About 60 droplets stream from the cloud base along curved paths, stretch as they fall and merge into the ball, which settles with a small wobble. The label under the ball reads "All the water in this cloud: 620 tonnes = 620,000 litres / about a quarter of an Olympic pool / = one ball 10.6 m across, as tall as a 3-storey building". Undo hides the ball.
- **Litres:** the panel now reads "This cloud holds / ≈ 620 tonnes of water / ≈ 620,000 litres / ≈ 100 elephants". The word is always "tonnes", never "t", in the panel and labels.
- **Clearer text:** sky labels, panel text and button labels have a dark outline and a soft dark backing, so they stay readable on a bright sky. The panel is a deeper teal with larger text (36).
- **Animated labels:** mark lines draw on, dots pop, and label numbers count up.
- **Preview sky:** in the editor preview, cloud A is shown as an AI-generated sky photo, fixed in the world and lined up with cloud A's stand-in, so every angle stays true. It never shows on glasses.
- **Demo director (recording only):** plays the demo by itself for a screen recording, placing marks through the same `markAtWorldPoint` code a pinch uses. It is off (`autoPlay` false) in the saved scene, and editor-only.

| Check | Result |
|---|---|
| Node unit tests (`npm test`) | **16/16 pass.** New: Squeeze it (cloud A's ~620 tonnes is one ball ~10.6 m across), litres (1 kg of water is 1 litre, rounded like the tonnes), and count-up text keeps decimals and separators. |
| TypeScript compile in Lens Studio | Clean. No runtime errors after a preview refresh. |
| LEAF, all 17 scenarios in preview (run one at a time) | **17/17 pass** (c1–c6, qa01–qa11). |
| c6-squeeze-it (new) | After four marks on cloud A: droplets are streaming while the ball grows; then the ball is shown, its label has "620 tonnes", "620,000 litres", "Olympic pool" and "10.6 m", the ball is 1,060 cm across, and the beaker is hidden. Undo hides the ball. **PASS** |
| Visual check in Preview 1 (from the demo recording) | **PASS.** Labels and panel text are readable over the bright sky; the droplets fall and merge naturally; the ball and its three-line label are clear. |
| Saved scene | DemoDirector `autoPlay` false, camera rotation (0, 0, 0), ResultCard `cardHeight` 23.4. Project saved. |

## Concept-video redesign (2026-12-05): status
What changed is listed in `devpost/design-brief.md` under "Revision: concept video". In short: sample air 31 °C → cloud floor 1,250 m; cloud A 4.8 km away, 1.6 km wide, 925 m thick; one elephant is 6 t. There is a teal result panel with elephant icons, a cyan box with sky labels, and a 12 cm beaker with falling rain drops.

Lens Studio was closed while the code was written, so the scene's script values were first written into `Assets/Scene.scene` by hand. Later the same day, CloudScale was opened in the running Lens Studio. It loaded these values. The panel's `glowMaterial` was set again in the editor, and the project was saved from Lens Studio:
- result panel: `glowMaterial` wired; size 24 × 21.5 cm; button text 30; teal colours
- beaker: 12 cm tall, 4.2 cm radius, 2.6 s fill, drop radius 0.38
- marks: dot size 1.4; cyan and white colours; line width 0.12°
- controller: air 31; panel 2° below the cloud base with a 1.5° gap; beaker 60 cm away and 9° down

| Check | Result |
|---|---|
| Node unit tests, new numbers (`node --test tests/cloudmath.test.mjs`) | **13/13 pass** |
| Replay of the LEAF marks through the real `CloudScaleState` + `CloudMath` in Node (no Lens Studio) | All expected values match. Start: 1,250 m, grid 5,000 cm. Base mark: 4,800 m; "Cloud floor · 1,250 m" / "4.8 km away". Four marks: 1,600 m, 925 m, 619,941 kg, 103 elephants; panel "This cloud holds / ≈ 620 tonnes of water / ≈ 100 elephants", 7 icons, "1.6 km wide", range "310 t to 1,240 t". Rain: 0.4625 mm, "0.5 mm of rain". Dew 25: 750 m, grid 3,000 cm, 2,880 m, weight ×0.216, "≈ 130 tonnes of water". Clouds B and C unchanged. |
| Storm in the 12 cm beaker | Found in the replay: 1.85 mm needs 18.5 cm at ×100. Fixed: the water stops at the rim and the label adds "overflows the beaker". |
| TypeScript compile in Lens Studio (`RecompileTypeScriptTool`) | **clean on the first try.** Runtime log after a Preview 1 refresh: no errors or warnings. |
| Scene values in the editor | CloudScale was opened in the running Lens Studio. It loaded the hand-edited values. One exception: the result panel's new `glowMaterial` input was empty, because the input did not exist when the scene loaded. It was set in the editor (CloudScaleGlowMat), so the elephant icons show. |
| LEAF 16 scenarios in preview (camera reset to yaw 0) | **16/16 pass** (c1–c5, qa01–qa11). Logged values: grid 5,000 cm; 4,800 m; "Cloud floor · 1,250 m" / "4.8 km away" on the panel and in the sky; 1,600 m, 925 m, 619,941 kg (0.01% off), 103 elephants, 7 icons; "This cloud holds / ≈ 620 tonnes of water / ≈ 100 elephants"; "1.6 km wide"; Towering ×2.00; 0.4625 mm, "0.5 mm of rain", ×100 label, 19 drops falling; journal 1,250 m / 620 t; dew 25 → grid 3,000 cm; range "310 t to 1,240 t"; dew 25 → 2,880 m, ×0.216, "≈ 130 tonnes of water"; B and C 0.00% off; real Towering / Fair / Rain / Undo / Save buttons and the dew slider drag. |
| Visual check in Preview 1 against the concept video (camera pitched up about 12°, as a user looks at the cloud) | **PASS.** Base mark: white floor line with "Cloud floor · 1,250 m" under it, "4.8 km away" at its left end, and the teal panel beside the cloud. Four marks: cyan box with glowing corner dots, faint centre cross, "1.6 km wide" dimension line, "4.8 km away" height bracket left of the box, and the panel with "This cloud holds ≈ 620 tonnes of water ≈ 100 elephants" and 7 elephants. Rain: drops fall from the cloud base into the beaker, which reads "0.5 mm of rain" on the water line (fill stretched to 30 s for this one capture, then restored to 2.6 s). Storm, pressed with a real SIK pinch at the button: the panel reads "≈ 2,500 tonnes of water ≈ 410 elephants", the beaker fills to the rim, and the label reads "1.9 mm of rain / overflows the beaker". |
| Save | `model.project.save()` at 09:43. The first try failed because `Scene.scene` was briefly locked; the retry succeeded. `Assets/Scene.scene` on disk has every value above. `glassSeconds` is 8 and `fillSeconds` is 2.6 (both were raised only for the captures). |

Notes from the visual check (not failures):
- The beaker sits 9° below eye level, and the cloud base is about 15° above. So on real glasses (a smaller view than the preview panel) the user looks down to the beaker and back up to the cloud. The drops connect the two. Feel unproven.
- In the base-mark state, the panel keeps an empty band where the elephant icons will appear after four marks.
- In the rain shot, a few drops pass over the "If all its water fell as rain" title for the 2.6 s fill.

## Automated results (before the redesign: sample air 29 °C → 1,000 m)

### Node unit tests (`node --test tests/cloudmath.test.mjs`): 13/13 pass
These cover:
- Espy's rule: 1,000 m, and 500 m at dew point 25 °C
- the dew point is never above the air temperature
- cloud A angles and distances
- cloud A size, weight, elephants and rain
- Towering doubles the weight
- the 3° refusal
- the 100 m thickness minimum
- independence from where the eye is
- clouds B and C
- the 1/25 layout
- number formatting

### LEAF scenarios in preview: 16/16 pass
Every run logged PASSED, with 0 failures and 0 runtime errors or warnings.

| ID | What it checks | Measured | Result |
|---|---|---|---|
| c1-start-grid-air | Done criterion 1: the grid shows, the Air card reads 29 / 21 → 1,000 m | grid 40 m up = 1,000 m at 1/25; exact Air card text | PASS |
| c2-base-mark-card | Done criterion 2: base mark → 1,000 m, 3.5 km | 3,500 m (0.00% off) | PASS |
| c3-four-marks-towering | Done criterion 3: width, thickness, weight, elephants; Towering ×2 | 1,200 m, 800 m, 301.6 t (+0.53%), 60, ×2.00 | PASS |
| c4-rain-glass | Done criterion 4: glass at 0.4 mm, ×100 label | 0.40 mm, "0.4 mm of rain", "×100 so you can see it" | PASS |
| c5-journal-dew-25 | Done criterion 5: journal adds cloud A; dew point 25 → 500 m | journal +1; grid 20 m up; Air card "500 m" | PASS |
| qa01 | Rain it out before 4 marks is refused | notice "Mark all four points first…", no glass | PASS |
| qa02 | Save with no marks is refused | journal unchanged, notice shown | PASS |
| qa03 | Base mark below 3° is refused | "Too close to the horizon to measure"; 5° is accepted | PASS |
| qa04 | Mark order and Undo | prompt "Next: pinch the left edge"; Undo steps back; card hides at 0 marks | PASS |
| qa05 | Slider clamps | dew point never above air; air 10–40, dew point 0–30 | PASS |
| qa06 | Journal keeps 3; card hides after Save | 3 rows after 4 saves; card hidden | PASS |
| qa07 | Storm and the weight range | Storm ×4.00; range "151 t to 603 t" (half to double) | PASS |
| qa08 | A slider move recomputes an open result | base 500 m, distance 1.75 km | PASS |
| qa09 | Glass hides on the next mark and fades after 8 s | both | PASS |
| qa10 | Clouds B and C | B: 6.0 / 2.0 / 2.5 km; C: 2.5 / 0.6 / 0.4 km (0.00% off) | PASS |
| qa11 | Real SIK button presses and slider drag | Towering, Fair, Rain, Undo and Save buttons all work; dew slider dragged 21 → 27 °C, grid and Air card follow | PASS |

## Manual and visual checks in Preview 1

| Check | Result |
|---|---|
| Button faces render everywhere (earlier world-x < 0 bug) | PASS: card at x≈0 and x≈−60, and the Air card |
| A real simulated-hand pinch on Rain it out fills the glass | PASS ("0.4 mm of rain") |
| Glass visuals: scale, magnify label, number | PASS |
| Marks: base line and left/right dots | PASS |
| Out-of-view arrow appears and points back to the card | PASS |
| Air card dims outside the 16° look cone and brightens when looked at | PASS (text only) |
| Camera far clip ≥ 500 m | PASS (600 m) |
| Targets ≥ 4 cm at 1 m | PASS (buttons 8.9 × 4.4 cm at 110 cm; sliders 3.6 cm tall at 90 cm) |

## Defects

1. **MEDIUM — overlapping text on the result card after 4 marks.** The 7th body line ("Fair-weather cumulus · 0.5 g of water per m³") draws over the prompt "All four marks done. Try Rain it out." This shows in the main demo moment. Fix: give the body box one more line (or shrink the body text), and make the card a little taller.
2. **LOW — the glass overlaps the Air card.** The glass (30° below, straight ahead) sits partly in front of the right side of the Air card (24° below, 8° left). Fix: move the Air card further left (about 15°), or the glass a little right.
3. **LOW — the top mark dot is hidden.** It sits at the cloud's top centre, inside the cloud mesh, so the front puffs cover it. Fix: draw mark dots on top (no depth test) or nudge them toward the eye.

### Fix status (2026-12-05): all 3 fixed and verified in Lens Studio
The fixes:
1. Result card: body box 6.8 → 8.0 cm (room for 7 lines). Card 26 → 27 cm tall (script default and scene value).
2. Air card: `airLeftDeg` 8 → 22 (script default and scene value). Its right edge is now about 14° left; the glass labels reach about 13° left.
3. Mark dots: own material clone with `depthTest` and `depthWrite` off, and render order 50, so no cloud covers them. Guide lines keep the depth test, so they never draw over the result card.

Verification in Lens Studio 5.25, Preview 1:
- **Compile:** `RecompileTypeScriptTool` clean. The scene loaded with the new values (ResultCard `cardHeight` 27, controller `airLeftDeg` 22).
- **LEAF: 16/16 pass in preview** (c1–c5, qa01–qa11), the same as before the fixes. **Node:** 13/13.
- **Defect 1, fixed.** Card after 4 marks on cloud A (state from c3): "Fair-weather cumulus · 0.5 g of water per m³" sits on its own line, with a clear gap above "All four marks done. Try Rain it out." No overlap.
- **Defect 2, fixed.** Glass after Rain it out (c4) with the Air card in view, head facing forward when the lens started: the glass's left label "0.4 mm of rain" begins well right of the Air card's right edge, with a clear gap. The glass no longer covers the card.
- **Defect 3, fixed.** MarkDot_top (cloud A top centre, 0 / 7,200 / −14,000 cm) shows as a glowing yellow dot drawn over the top puff. The left and right dots and the base line still show.
- **Guide lines:** they still do not draw over the result card. The centre vertical line stops at the card's top edge and reappears below it.
- **How the glass was captured:** the glass fades after 8 s, and tool round trips took about 28 s. So `glassSeconds` was set to 600 in the editor for this one capture, then set back to 8 before saving. The saved scene has `glassSeconds` 8.
- Project saved with `model.project.save()`.

## Deviations from the brief (not failures)
- The result card is 30 × 26 cm (brief: about 30 × 22).
- The Air card is 25 × 18 cm (brief: 25 × 15).
- The Air card is 24° below eye level (brief: 25°).
- Button labels are light grey on blue-grey, so contrast is moderate.

## Not testable with the tools here
- **A real mouse click on the cloud underside.** The injected screen tap doesn't drive SIK's mouse ray. The pinch → mark path is proven with the simulated hand. Distance depends only on the pinch ray's angle, so a click on the middle of cloud A's underside should read 3.5 km. A click near the front or back edge reads about 2.9–4.1 km. **Demo tip:** click the middle of the flat bottom, where the yellow base line appears.
- The out-of-view tick sound (code path exists; audio wasn't heard).

## Feel unproven (real glasses only)
- hand-ray accuracy on real distant clouds
- readability against bright daylight sky on the additive display
- comfort over time
- reach for the card buttons with real arms (no IK reach scenario was run, to save RAM)
- live weather in place of the sample air
