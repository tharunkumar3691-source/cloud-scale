---
status: approved
---

# Design brief: Cloud Scale

<!-- Written by the agent on 2026-12-04 at the learner's request ("do and build this project"), from the Cloud Scale idea the learner picked. Values the learner did not choose are marked (default). Revised on 2026-12-05 to match the learner's concept video: its numbers, the teal panel, the cyan box and sky labels, and a beaker that rain drops fall into (see "Revision: concept video" at the end). -->

## The one spatial moment
I stand outside and look up at a real cloud. I pinch its flat bottom, then its left edge, its right edge and its top. Labels appear in the sky around the cloud ("Cloud floor · 1,250 m", "4.8 km away", "1.6 km wide") and a cyan box frames it. A teal panel next to the cloud says "This cloud holds ≈ 620 tonnes of water, ≈ 100 elephants", with a row of elephants. Then I pinch **Rain it out**: rain drops fall from the cloud into a beaker floating in front of me, and it fills to only 0.5 mm. A whole cloud makes almost no rain.

## Why it belongs on glasses
- Uses: shares your view, draws in the world, leaves your body free.
- Why it's better than a phone: the glasses sit at your eyes, so your head is the measuring instrument. You point at the real cloud in the real sky with your hand ray, and the Lens reads the angle from your eyes. A phone held up at the sky shakes, hides the cloud, and its camera angle isn't your eye's angle. The "cloud floor" (a glowing grid across the whole sky at today's cloud height) can only be shown wrapped around you.

## Product or overlay
- Type: overlay. It responds to real clouds in the real sky.
- What the real version would sense: where you point (head position plus SIK hand ray direction) and today's air temperature and dew point (from a weather service such as Open-Meteo).
- Stand-in for the preview:
  - **Sky:** three cloud models placed in the preview sky. They sit along the true directions of real clouds, at 1/25 of real distance and 1/25 of real size, so every angle you measure is the same as for the real cloud (default). A small label "Preview sky: clouds at 1/25 scale" sits on the Air card.
  - **Weather:** hard-coded sample air for the demo: 31 °C air, 21 °C dew point (the concept video's cloud floor of 1,250 m). On real glasses this would be fetched live.
  - **Recognition:** none is needed. You mark the cloud yourself by pinching it, the same as on real glasses.

| Cloud (default) | Direction | Real base height | Real horizontal distance | Real width | Real thickness | Type |
|---|---|---|---|---|---|---|
| A: fair-weather cumulus | straight ahead | 1,250 m | 4.8 km | 1.6 km | 925 m | Fair-weather cumulus |
| B: towering cumulus | 30° to the right | 1,250 m | 6.0 km | 2.0 km | 2.5 km | Towering cumulus |
| C: small cumulus | 35° to the left | 1,250 m | 2.5 km | 0.6 km | 0.4 km | Fair-weather cumulus |

All three have their base at the same 1,250 m, because the cloud floor comes from the same air (that is the science lesson). Cloud A has the concept video's numbers.

## The science (CloudMath, plain TypeScript, no Lens Studio dependency)
Put all of this in `Assets/Scripts/Core/CloudMath.ts`, so the same file runs in the Lens and in Node unit tests.

1. **Cloud floor height** (Espy's rule for cumulus): `base_m = 125 × (T − Td)`, with T and Td in °C. The sample air gives 125 × 10 = 1,250 m.
2. **Distance:** from the elevation angle `e` of the base mark (angle above the horizon, seen from the eye):
   - horizontal distance `d = base_m / tan(e)`
   - slant distance `D = base_m / sin(e)`
   - Refuse marks below 3° elevation and say "Too close to the horizon to measure".
3. **Width:** from the angle θ between the left-edge and right-edge directions: `W = 2 × D × tan(θ / 2)`.
4. **Top and thickness:** `top_m = d × tan(e_top)`; `thickness = top_m − base_m` (minimum 100 m).
5. **Volume:** an ellipsoid as deep as it is wide: `V = (π / 6) × W × W × thickness`.
6. **Water in it:** `mass = LWC × V`. LWC (liquid water content) depends on the cloud type the user picks:
   - fair-weather cumulus 0.5 g/m³ (USGS / NCAR estimate)
   - towering cumulus 1.0 g/m³ (default)
   - storm cloud 2.0 g/m³ (default)
   - Show a range of half to double, because real clouds vary.
7. **Elephants:** `mass / 6,000 kg` (one big adult African elephant, about 6 t). The panel rounds the tonnes and the elephants to 2 significant figures ("≈ 620 tonnes", "≈ 100 elephants"), because the weight is an estimate.
8. **Rain it out:** if all the water fell on the ground under the cloud, `rain_mm = LWC (g/m³) × thickness (m) / 1000`. Cloud A gives 0.5 × 925 / 1000 ≈ 0.46 mm, shown as 0.5 mm.
9. **Why it floats:** cloud droplets are about 0.01 mm across and fall about 1 cm per second (Stokes' law), slower than the air rising under the cloud. This line is kept in CloudMath, but since the concept-video revision the panel no longer shows it.

Expected numbers for cloud A (tests use these, within 2%):
- base 1,250 m
- elevation of base about 14.6°
- horizontal distance 4.8 km, slant distance about 4.96 km
- width about 1.6 km, thickness 925 m
- volume about 1.24 km³
- about 620 tonnes of water (range 310 t to 1,240 t), about 103 elephants, shown as "≈ 100 elephants" with 7 elephant icons
- rain about 0.46 mm, shown as "0.5 mm"

## Where things live
- Where the user is looking during the main task: up at the cloud, 10° to 30° above the horizon.
- **Cloud floor:** a faint glowing grid (thin light-blue lines) at the floor height, filling the sky around the user. It fades out near the horizon and above 45° up, so it never covers the clouds.
- **Aiming reticle:** a small ring (about 2 cm at 1 m) at the end of the SIK hand ray. It turns bright when it is over a cloud.
- **Sky marks** (as in the concept video; drawn on top of the clouds, so no cloud hides them):
  - a white "cloud floor" line along the base, labelled "Cloud floor · 1,250 m" just below it
  - glowing cyan dots at the bottom corners (after the left and right edges) and the top corners (after the top)
  - a cyan box (sides and top) around the cloud once all four marks are in, with a faint centre cross
  - a width line under the cloud with end ticks, labelled "1.6 km wide"
  - "4.8 km away" at the left end of the floor line, then on a height bracket left of the box
  - The labels keep the same apparent size at any distance.
- **Result panel:** a translucent teal UI Kit panel, about 24 × 21.5 cm, 110 cm from the eyes, just right of the measured cloud (its left edge 1.5° right of the cloud's right edge), its centre 2° below the cloud base. It turns to face the user. It shows:
  - the big lines: "This cloud holds / ≈ 620 tonnes of water / ≈ 100 elephants" once all four marks are in; before that, the cloud floor, the distance and the width as they come in
  - a row of elephant icons (one per about 15 elephants, up to 7)
  - a small line with the cloud type and the weight range
  - the next step, then two compact rows of buttons
- **Air card:** small panel, 25 × 15 cm, 90 cm away, 25° below eye level, a little to the left. It shows "Air 31 °C · dew point 21 °C → cloud floor 1,250 m", the note "Cloud floor = 125 m × (air − dew point), Espy's rule. Good for cumulus." and two sliders (air temperature 10 to 40 °C, dew point 0 to 30 °C, dew point can't be above air).
- **Beaker:** a clear lab beaker, 12 cm tall and 8.4 cm wide with a millimetre scale, floating about 60 cm away straight below the measured cloud, 9° below eye level. While it fills (2.6 s), rain drops fall from the cloud into it. The water level is shown magnified: "×100 so you can see it", clearly labelled. So it holds up to 1.2 mm of rain; a storm cloud's rain overflows it, and the label says "overflows the beaker".
- **Cloud Journal:** a small list on the Air card (up to 3 clouds this session). Each row shows type, height and weight.

## Hands and input
- **Mark a point:** aim the SIK hand ray at the cloud and pinch.
  - In the preview, mouse aim plus click does this.
  - Marks go in a fixed order: base, left edge, right edge, top. The result panel shows which mark is next ("Next: pinch the left edge").
  - Every mark computes its angles from the camera (eye) position and the hit point.
- **Undo:** button on the result panel. Undoes the last mark.
- **Cloud type:** three toggle buttons on the result panel: Fair, Towering, Storm. The weight updates instantly.
- **Rain it out:** button on the result panel. Fills the beaker.
- **Save:** button on the result panel. Adds the cloud to the Cloud Journal and clears the marks for the next cloud.
- **Air sliders:** two sliders on the Air card. Moving them moves the cloud floor grid and recomputes the open result.
- Targets are big (at least 4 cm at 1 m) and highlight when aimed at.
- Voice: none.

## When things show
- **Cloud floor:** shows at start, pulses once, then stays faint. It brightens while you move a slider.
- **Result panel:** shows after the first mark. It grows as marks come in, moves beside the cloud as the edges are marked, and hides after Save.
- **Sky marks:** grow with the marks; they follow a slider move (the labels recompute).
- **Beaker:** shows only after Rain it out, with drops falling while it fills. It fades out after 8 seconds or on the next mark.
- **Air card:** always there, but small and low. It only brightens when looked at.
- **Out of view:** if the result panel is out of view (the user looked away), a small arrow at the edge of the view points back to it, with a soft tick sound.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. When the Lens starts, the cloud floor grid shows across the sky, and the Air card reads "31 °C, dew point 21 °C → cloud floor 1,250 m".
2. Pinching (clicking) the base of cloud A shows the result panel with "Cloud floor · 1,250 m" and about 4.8 km away (within 2%), and the same two labels in the sky.
3. After also pinching cloud A's left edge, right edge and top, the measurement gives its width (about 1.6 km), thickness (about 925 m), weight (about 620 tonnes) and elephants (about 103), all within 2%. The panel reads "This cloud holds / ≈ 620 tonnes of water / ≈ 100 elephants" with 7 elephant icons, and the sky label reads "1.6 km wide". Switching the type to Towering doubles the weight.
4. Pinching Rain it out shows the beaker filled to about 0.46 mm (shown ×100, labelled "0.5 mm"), with the number on it, while rain drops fall from the cloud into it.
5. Pinching Save adds cloud A to the Cloud Journal. Dragging the dew point slider to 25 °C moves the cloud floor grid to 750 m and the Air card reads 750 m.

Also: Node unit tests for CloudMath (the expected numbers above, the 3° refusal, dew point never above air temperature).

## Out of scope
- Recognizing clouds automatically from the camera.
- Live weather download (sample air only in this version).
- Saving the journal between sessions.
- Night, rain and fog.

## Risks and open questions
- Espy's rule is for cumulus clouds that form from rising warm air. It is less accurate for layered clouds. The Air card says so ("Good for cumulus").
- Cloud depth is assumed equal to its width, so the weight is an estimate. The panel shows a range (half to double).
- Additive display: a white cloud behind bright light-blue lines can wash out. Feel unproven in real daylight.
- Real-glasses accuracy of head plus hand-ray angles is feel unproven. In the preview the logic is proven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build the stand-ins exactly as described above, and keep them obvious in the scene:
  - the preview sky with clouds at 1/25 scale along true directions
  - the hard-coded 31 °C / 21 °C sample air
- Use a bright daytime outdoor preview environment, if one is available, so the white clouds read against a blue sky.
- Make sure the camera's far clip plane reaches the scaled clouds (cloud B at 1/25 scale is about 240 m away; set at least 500 m).
- Use real-world scale in centimeters for everything near the user. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Put all maths in `Assets/Scripts/Core/CloudMath.ts`, with no Lens Studio imports, so Node tests can run it. Scene scripts call it.
- Get the basic flow working first (cloud floor, then marks, then the card), then add detail (glass, journal, sliders, arrow).
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources

## Revision: concept video (2026-12-05)
The learner made a concept video of the finished Lens and asked for the Lens to match it. These changed:
- **Numbers:** sample air 31 °C (was 29 °C), so the cloud floor is 1,250 m (was 1,000 m). Cloud A: 4.8 km away, 1.6 km wide, 925 m thick (was 3.5 km, 1.2 km, 0.8 km). One elephant is 6 t (was 5 t). Cloud A now holds about 620 t, about 100 elephants (was about 300 t, 60 elephants), and rains about 0.5 mm (was 0.4 mm).
- **Sky marks:** the yellow dots and dashed guide lines from the eye became the video's overlay: the white cloud floor line, cyan corner dots and box, a width line, and sky labels.
- **Result card → teal result panel:** placed just right of the cloud instead of 10° below it. It shows the video's three big lines and elephant icons. The "Why it floats" and "How it works" lines left the panel; the Espy note moved to the Air card.
- **Measuring glass → beaker:** a 12 cm lab beaker 60 cm away below the cloud (was a 20 cm glass, 80 cm away and 30° down), with rain drops falling from the cloud into it.
- **Kept, though the video differs:** the video shows real footage and a real hand holding a real beaker. A Lens can't show those in the preview, so the preview sky and a floating beaker stand in. The Air card and its sliders also stay.
