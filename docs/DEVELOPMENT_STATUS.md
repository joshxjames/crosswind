# Phase 12 | Additional advanced gameplay

Phase 12 lists twenty optional features to add incrementally. The first increment added seven.

- Ladders: mount with E at the foot or from the roof, climb without stamina cost, jump off or let go.
- Zip lines: ride from the tower roof, accelerate down the cable and release early with momentum.
- Grappling hook: authored anchors pull the player to a perch along a collision-checked path.
- Gliding: hold Space while falling from height for a slow, steerable descent that drains stamina.
- Moving platforms and an elevator: a lift and a ferry carry the player and stop rather than move into them.
- Structural collapse: built pieces that lose their support come down with the piece that held them.
- Crafting: five recipes in the field pack turn materials into healing supplies and ammunition.

A gadget course east of the yard uses the first five, and a new side mission, Wire and wing, runs through it. New clips cover the grapple and the glide, and the ladder and zip line reuse the climb and hang clips with hand placement on the cable.

A second increment adds seven more.

- Throwable items: grenades thrown with K that burst on impact.
- Destructible props: explosive barrels that chain.
- Breakable windows: a glass pane that shatters and opens a way in.
- Pushable objects: a crate pushed by walking into it.
- Environmental puzzle: a pressure plate that opens a vault gate, with the window as a second solution, and a side mission, Break in.
- Weather-dependent gameplay: rain that shortens enemy sight and hearing.
- Additional enemy abilities: an alarm call for guards and elites and a charge for melee fighters.

Crafting gained a grenade recipe. The save format moved to version 2 with a working migration from version 1.

Not built from the Phase 12 list: rope swinging, swimming, diving underwater and carrying objects. Interactive doors already existed for built doors. Fixtures and props exist only in the yard, not in the wider city. Patrol characters do not use ladders, zip lines or platforms, and navigation does not route around the crate, the gate or the platforms as they move. Crate, gate and platform positions are not kept in checkpoints. Explosions ignore cover.

TypeScript, lint and 187 automated tests passed. Scripted simulations complete the gadget course and the vault puzzle with their missions. Chrome ran the local production suite and the standalone file, which craft a bandage, throw a grenade and list the new missions. In Chrome with real key presses: the ladder and zip line were ridden, the crate was pushed onto the plate, and rain was watched arriving in the city. The vault, barrels and glass were inspected in screenshots. The grapple, lift, ferry and glider, the grenade blast, a barrel chain, the window route and both enemy abilities were exercised only in simulation, so how they look and feel in play is unreviewed. GitHub Pages has not been deployed.

Phase 12 remains open for further increments. Phase 13 covers the asset production pipeline.
