---
status: approved
---

# Design brief: Cloud Scale

<!-- Written by the agent on 2026-12-04 at the learner's request ("do and build this project"), from the Cloud Scale idea the learner picked. Values the learner did not choose are marked (default). -->

## The one spatial moment
I stand outside and look up at a real cloud. I pinch its flat bottom, then its left edge, its right edge and its top. A card next to the cloud tells me how high it is, how far away it is, how big it is and how much it weighs: "about 300 tonnes of water, as heavy as 60 elephants". Then I pinch **Rain it out** and a measuring glass in front of me fills to only 0.4 mm. A whole cloud makes almost no rain.

## Why it belongs on glasses
- Uses: shares your view, draws in the world, leaves your body free.
- Why it's better than a phone: the glasses sit at your eyes, so your head is the measuring instrument. You point at the real cloud in the real sky with your hand ray, and the Lens reads the angle from your eyes. A phone held up at the sky shakes, hides the cloud, and its camera angle isn't your eye's angle. The "cloud floor" (a glowing grid across the whole sky at today's cloud height) can only be shown wrapped around you.

## Product or overlay
- Type: overlay. It responds to real clouds in the real sky.
- What the real version would sense: where you point (head position plus SIK hand ray direction) and today's air temperature and dew point (from a weather service such as Open-Meteo).
- Stand-in for the preview:
  - **Sky:** three cloud models placed in the preview sky. They sit along the true directions of real clouds, at 1/25 of real distance and 1/25 of real size, so every angle you measure is the same as for the real cloud (default). A small label "Preview sky: clouds at 1/25 scale" sits on the Air card.
  - **Weather:** hard-coded sample air for the demo: 29 °C air, 21 °C dew point (default). On real glasses this would be fetched live.
  - **Recognition:** none is needed. You mark the cloud yourself by pinching it, the same as on real glasses.

| Cloud (default) | Direction | Real base height | Real horizontal distance | Real width | Real thickness | Type |
|---|---|---|---|---|---|---|
| A: fair-weather cumulus | straight ahead | 1,000 m | 3.5 km | 1.2 km | 0.8 km | Fair-weather cumulus |
| B: towering cumulus | 30° to the right | 1,000 m | 6.0 km | 2.0 km | 2.5 km | Towering cumulus |
| C: small cumulus | 35° to the left | 1,000 m | 2.5 km | 0.6 km | 0.4 km | Fair-weather cumulus |

All three have their base at the same 1,000 m, because the cloud floor comes from the same air (that is the science lesson).

## The science (CloudMath, plain TypeScript, no Lens Studio dependency)
Put all of this in `Assets/Scripts/Core/CloudMath.ts`, so the same file runs in the Lens and in Node unit tests.

1. **Cloud floor height** (Espy's rule for cumulus): `base_m = 125 × (T − Td)`, with T and Td in °C. The sample air gives 125 × 8 = 1,000 m.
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
7. **Elephants:** `mass / 5,000 kg` (one adult elephant, default). Round to a whole number.
8. **Rain it out:** if all the water fell on the ground under the cloud, `rain_mm = LWC (g/m³) × thickness (m) / 1000`. Cloud A gives 0.5 × 800 / 1000 = 0.4 mm.
9. **Why it floats** (fact line on the result card): cloud droplets are about 0.01 mm across and fall about 1 cm per second (Stokes' law), slower than the air rising under the cloud.

Expected numbers for cloud A (tests use these, within 2%):
- base 1,000 m
- elevation of base about 15.9°
- horizontal distance 3.5 km, slant distance about 3.64 km
- width about 1.2 km, thickness 0.8 km
- volume about 0.60 km³
- about 300 tonnes of water, about 60 elephants
- rain 0.4 mm

## Where things live
- Where the user is looking during the main task: up at the cloud, 10° to 30° above the horizon.
- **Cloud floor:** a faint glowing grid (thin light-blue lines) at the floor height, filling the sky around the user. It fades out near the horizon and above 45° up, so it never covers the clouds.
- **Aiming reticle:** a small ring (about 2 cm at 1 m) at the end of the SIK hand ray. It turns bright when it is over a cloud.
- **Mark dots:** a glowing dot (light yellow, readable on a white cloud) appears on the cloud at each marked point:
  - a line along the base for the base mark
  - dots at the left and right edges
  - a dot at the top
  - dashed guide lines from the eye to each mark
- **Result card:** UI Kit panel, about 30 × 22 cm, 110 cm from the eyes, placed in the direction of the measured cloud but 10° below it, so it sits next to the cloud and doesn't cover it. It turns to face the user.
- **Air card:** small panel, 25 × 15 cm, 90 cm away, 25° below eye level, a little to the left. It shows "Air 29 °C · dew point 21 °C → cloud floor 1,000 m" and two sliders (air temperature 10 to 40 °C, dew point 0 to 30 °C, dew point can't be above air).
- **Measuring glass:** a clear glass, 20 cm tall with a millimetre scale, about 80 cm in front of the user, 30° below eye level (where your hands rest). The water level is shown magnified: "×100 so you can see it", clearly labelled.
- **Cloud Journal:** a small list on the Air card (up to 3 clouds this session). Each row shows type, height and weight.

## Hands and input
- **Mark a point:** aim the SIK hand ray at the cloud and pinch.
  - In the preview, mouse aim plus click does this.
  - Marks go in a fixed order: base, left edge, right edge, top. The result card shows which mark is next ("Next: pinch the left edge").
  - Every mark computes its angles from the camera (eye) position and the hit point.
- **Undo last mark:** big button on the result card.
- **Cloud type:** three big toggle buttons on the result card: Fair-weather, Towering, Storm. The weight updates instantly.
- **Rain it out:** big button on the result card. Fills the measuring glass.
- **Save to journal:** big button on the result card. Adds the cloud to the Cloud Journal and clears the marks for the next cloud.
- **Air sliders:** two sliders on the Air card. Moving them moves the cloud floor grid and recomputes the open result.
- Targets are big (at least 4 cm at 1 m) and highlight when aimed at.
- Voice: none.

## When things show
- **Cloud floor:** shows at start, pulses once, then stays faint. It brightens while you move a slider.
- **Result card:** shows after the first mark. It grows as marks come in, and hides after Save to journal.
- **Measuring glass:** shows only after Rain it out. It fades out after 8 seconds or on the next mark.
- **Air card:** always there, but small and low. It only brightens when looked at.
- **Out of view:** if the result card is out of view (the user looked away), a small arrow at the edge of the view points back to it, with a soft tick sound.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. When the Lens starts, the cloud floor grid shows across the sky, and the Air card reads "29 °C, dew point 21 °C → cloud floor 1,000 m".
2. Pinching (clicking) the base of cloud A shows a result card with height 1,000 m and distance about 3.5 km (within 2%).
3. After also pinching cloud A's left edge, right edge and top, the card shows its width (about 1.2 km), thickness (about 0.8 km), weight (about 300 tonnes) and elephants (about 60), all within 2%. Switching the type to Towering doubles the weight.
4. Pinching Rain it out shows the measuring glass filled to 0.4 mm (shown ×100), with the number on it.
5. Pinching Save to journal adds cloud A to the Cloud Journal. Dragging the dew point slider to 25 °C moves the cloud floor grid to 500 m and the Air card reads 500 m.

Also: Node unit tests for CloudMath (the expected numbers above, the 3° refusal, dew point never above air temperature).

## Out of scope
- Recognizing clouds automatically from the camera.
- Live weather download (sample air only in this version).
- Saving the journal between sessions.
- Night, rain and fog.

## Risks and open questions
- Espy's rule is for cumulus clouds that form from rising warm air. It is less accurate for layered clouds. The Lens says so in the "How it works" line.
- Cloud depth is assumed equal to its width, so the weight is an estimate. The card shows a range (half to double).
- Additive display: a white cloud behind bright light-blue lines can wash out. Feel unproven in real daylight.
- Real-glasses accuracy of head plus hand-ray angles is feel unproven. In the preview the logic is proven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build the stand-ins exactly as described above, and keep them obvious in the scene:
  - the preview sky with clouds at 1/25 scale along true directions
  - the hard-coded 29 °C / 21 °C sample air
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
