# Phase 12 | Additional advanced gameplay, first increment

Phase 12 lists twenty optional features to add incrementally. This increment adds seven.

- Ladders: mount with E at the foot or from the roof, climb without stamina cost, jump off or let go.
- Zip lines: ride from the tower roof, accelerate down the cable and release early with momentum.
- Grappling hook: authored anchors pull the player to a perch along a collision-checked path.
- Gliding: hold Space while falling from height for a slow, steerable descent that drains stamina.
- Moving platforms and an elevator: a lift and a ferry carry the player and stop rather than move into them.
- Structural collapse: built pieces that lose their support come down with the piece that held them.
- Crafting: five recipes in the field pack turn materials into healing supplies and ammunition.

A gadget course east of the yard uses the first five, and a new side mission, Wire and wing, runs through it. New clips cover the grapple and the glide, and the ladder and zip line reuse the climb and hang clips with hand placement on the cable.

Not built from the Phase 12 list: rope swinging, swimming, diving underwater, carrying objects, pushable objects, throwable items, environmental puzzles, breakable windows, destructible props beyond the existing crates, weather-dependent gameplay, additional enemy abilities and expanded crafting beyond the five recipes. Interactive doors already existed for built doors. Fixtures exist only in the yard, not in the wider city. Patrol characters do not use ladders, zip lines or platforms, and navigation treats a platform as an obstacle where it started.

TypeScript, lint and 173 automated tests passed. A scripted simulation completes the whole gadget course and its mission. Chrome ran the local production suite and the standalone file, which now also craft a bandage and list the new mission. The course and the crafting screen were inspected in screenshots. The ladder climb and the zip line ride were also played in Chrome with real key presses, with their prompts and animations checked in screenshots. The grapple, lift, ferry and glider were exercised only in simulation, so their feel, camera behaviour and animation in motion are unreviewed. GitHub Pages has not been deployed.

Phase 12 remains open for further increments. Phase 13 covers the asset production pipeline.
