# Cloud Scale

A Lens for SPECS that turns your head and hand into a cloud-measuring instrument.

Look up at a cloud and pinch its flat bottom. Labels appear in the sky: "Cloud floor · 1,250 m" and "4.8 km away". Pinch its left edge, right edge and top. A cyan box frames the cloud, a label says "1.6 km wide", and a teal panel beside the cloud says "This cloud holds ≈ 620 tonnes of water, ≈ 620,000 litres, ≈ 100 elephants". Then pinch **Rain it out**. Rain drops fall from the cloud into a beaker floating in front of you, and it fills to just 0.5 mm. A whole cloud makes almost no rain.

Or pinch **Squeeze it into one ball**. Droplets stream out of the cloud and gather into a single ball of water at true size: 10.6 m across, as tall as a 3-storey building, hanging over the rooftops. Its label reads "All the water in this cloud: 620 tonnes = 620,000 litres, about a quarter of an Olympic pool".

A glowing "cloud floor" grid wraps the sky at today's cloud height. It comes from the air temperature and dew point (Espy's rule: cloud floor = 125 m × (air − dew point)). Drag the sliders and the floor moves.

Built for the Devpost **Learn AR with SPECS** hackathon. It was planned with the Devpost Learn skill pack (the `plan-lens` skill wrote `devpost/design-brief.md`) and built by Claude, an AI coding agent, through CLAD and the Lens Studio MCP in Lens Studio 5.25, with the Spectacles Interaction Kit and UI Kit.

## Why on glasses
The glasses sit at your eyes, so your head is the measuring instrument. You point at the real cloud with your hand ray, and the Lens reads the angle from your eyes. A phone held up at the sky shakes, hides the cloud, and its camera angle isn't your eye's angle. The cloud floor can only be shown wrapped around you.

## Preview stand-ins
The Lens runs in the Lens Studio preview, no glasses needed:
- **Sky:** three cloud models sit along true directions at 1/25 of real distance and size, so every measured angle matches the real cloud. Cloud A is straight ahead, B is 30° right, C is 35° left.
- **Sky photo:** in the editor preview, cloud A is shown as an AI-generated sky photo (`Assets/Generated Textures/SkyRealCumulusWide.png`), fixed in the world and lined up with cloud A's stand-in, so marks land on the photographed cloud and every angle stays true. The stand-in's hit volumes stay; its cut-out visuals are hidden. The photo never shows on glasses, where you look at the real sky.
- **Weather:** sample air of 31 °C with a 21 °C dew point, which puts the cloud floor at 1,250 m. On real glasses this would be fetched live.
- **Demo recording:** `CloudScaleDemoDirector` (the "DemoDirector (recording only)" object) can play the demo by itself for a screen recording. It places the marks through the same `markAtWorldPoint` code a pinch uses. It is off by default (`autoPlay` false), runs only in the editor, and never runs on glasses. The demo video was recorded with it on.

## Try it in the preview
1. Open `CloudScale.esproj` in Lens Studio 5.25 or later. The Preview should be SPECS 27, Interactive.
2. Face forward when the Lens starts. The Air card is placed from your head direction at start.
3. Click the middle of cloud A's flat bottom (a click acts as a pinch). Then click its left edge, right edge and top. The middle of the base gives the video's "4.8 km away"; a click near its front or back edge reads about 2.9 to 4.1 km.
4. Press **Rain it out**, **Squeeze it into one ball** or **Save** on the teal panel, or change the cloud type (Fair, Towering, Storm). Drag the dew point slider on the Air card. **Undo** steps back one mark.

## Replay the video demo
The demo video is one take of the Lens Studio preview, played by the demo director. To replay that exact sequence:
1. In the Preview panel, switch the preview from Interactive to **Multimedia** (still image) and pick any image, for example a plain black one. In Interactive mode the preview steers the camera, so the director's camera shots don't apply.
2. In the Scene Hierarchy, select **DemoDirector (recording only)** and tick **autoPlay** on its `CloudScaleDemoDirector` script.
3. Refresh the preview. In about 38 seconds it plays the shots from the video: the cloud, the base mark, the left edge, right edge and top (the teal panel appears), Rain it out, then Squeeze it.
4. Untick **autoPlay** and switch the preview back to Interactive when you're done. The demo director never runs on glasses.

## Project layout
| Path | What it is |
|---|---|
| `devpost/design-brief.md` | Planning document from the skill pack: the spatial moment, the science, the layout, the done criteria |
| `devpost/test-report.md` | QA report: LEAF and Node results, visual checks, defects and their fixes |
| `Assets/Scripts/Core/CloudMath.ts` | All the maths, with no Lens Studio imports, so Node can test it |
| `Assets/Scripts/` | Scene scripts: controller, teal result panel, Air card, beaker and rain drops, Squeeze it water ball and droplets, sky marks and labels, floor grid, preview sky, out-of-view arrow, audio, demo director (recording only) |
| `Assets/Tests/` | LEAF scenarios: c1–c5 (one per done criterion), c6 (Squeeze it) and qa01–qa11 |
| `tests/cloudmath.test.mjs` | Node unit tests for CloudMath |

## Tests
- **LEAF, in the Lens Studio preview:** 17 scenarios. They cover all 5 done criteria and Squeeze it, plus undo, storms, range limits, sliders, journal limits, clouds B and C, and real SIK button presses. 17 of 17 pass. Details are in `devpost/test-report.md`.
- **Node:** run `npm test` (or `node --test tests/cloudmath.test.mjs`). 16 of 16 pass, including litres and the Squeeze it ball size.

## Limits
- Espy's rule fits cumulus clouds. It is less accurate for layered clouds, and the Lens says so.
- Cloud depth is taken as equal to its width, so the weight is an estimate. The panel shows a range from half to double.
- The preview sky is an AI-generated photo, and the weather is sample air. In the demo video, the demo director places the four marks.
- Comfort, real hand-ray accuracy on distant clouds, and readability in bright daylight can only be judged on real glasses.
