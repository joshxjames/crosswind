# Configurable controls | Roadmap section 22

Every action can be rebound.

- The Controls tab lists 41 actions in five groups. Click a key and press a new key or mouse button. Escape cancels. Bindings are saved with the other settings.
- Keys and mouse buttons reach gameplay only through a keymap. Play and build mode are separate contexts, so one key can do one thing in each.
- Two actions may share a key, and the screen marks keys that are shared.
- The hint bar is written from the bindings. Prompts, notices, the mission tracker, mission briefings and the field pack have their key names swapped for the player's.
- Two layouts are offered: the default, and the layout from the specification.

What the roadmap asks for and this does not deliver, or delivers only in part:

- The default layout is still the project's own, not the roadmap's table. The roadmap layout is one click away. It was not made the default because Ctrl with W closes the browser tab, Alt and Tab have browser meanings, and every guide and test is written for the current keys.
- In the roadmap layout Escape pauses and P still does too. Dive and restart had to move to X and O.
- There is no controller or touch input. The keymap is where they would attach.
- Key names in messages are swapped by pattern, from text written for the default keys. A message phrased in a way the patterns do not cover would keep the old key name. The written guides are not swapped.
- Key names follow the physical key position, so on a non-QWERTY keyboard the letter shown can differ from the keycap.
- Mouse look, the wheel, Escape, F3, and the number and arrow keys in build mode cannot be rebound.

TypeScript, lint and 244 automated tests passed. The new tests cover the default map, build mode precedence, rebinding, shared keys, the roadmap layout, reserved keys, the save migration to version 6 and the rewriting of key names. Chrome ran the local production suite and the standalone file, which now rebind jump to X and collect to the middle mouse button, play with them, check the prompt and hint bar, reload, switch to the roadmap layout and play with Tab, Ctrl and Q, and restore the defaults. The suite failed intermittently, about twice in forty runs, on either build. The cause was a race in the test, not a game fault: it checked that the minimap and the mission tracker were hidden in the same instant as pausing or leaving a mission, but those parts of the HUD change when the next frame is drawn. The four checks now wait for the change. Ten runs after the fix passed, which is consistent with the fix but too few to prove a fault that rare is gone. The suite now saves a screenshot and the page state to test-results whenever it fails. A screenshot of the Controls tab was inspected. Play with rebound keys was only exercised by the automated suite, and the roadmap layout was not played by hand.

# Phase 16 | Performance engineering

Performance was measured first, and the work followed the measurements.

- A profiler times the simulation, drawing and interface work of every frame. F3 now also shows frame time, draw calls, active meshes, loaded chunks, render scale and memory.
- A benchmark, `npm run bench`, plays five fixed scenarios on each preset against the production build and prints the timings.
- The baseline showed the simulation costs 0.1 to 0.3 ms a frame and that drawing dominated, in step with the number of draw calls.
- Static geometry is now merged per material within 32 metre cells, and the boxes of the yard and of each city chunk share one physics body. Draw calls roughly halved.
- Rain is one instanced mesh instead of 140.
- The Low preset no longer resizes the render surface every frame.
- Graphics gained Ultra and Custom. Custom sets shadows, grass, post-processing, resolution and adaptive resolution separately.
- Adaptive resolution lowers the resolution when frames run long, on Auto and on Custom when chosen. It undoes a step that did not help.

On the development machine's integrated graphics, at 1280 by 720 with the frame cap off, average frame time fell from 8.9 to 6.0 ms in the yard on Medium and from 13.4 to 8.5 ms in the patrol fight on High. Every preset averaged under 16.7 ms. docs/PERFORMANCE.md has the full table, the method and its limits.

What the roadmap lists and this phase does not deliver, or delivers only in part:

- Benchmarks come from one machine, one browser and one run per scenario. No discrete GPU, low-powered device or phone was measured, so the 30 frames a second fallback target is untested.
- GPU time could not be read, because the browser did not expose GPU timers. Only CPU-side time and frame intervals were measured.
- Adaptive resolution was tested as logic and seen to back off correctly under a 30 frames a second cap. It has not been seen to rescue a slow GPU.
- No spatial index for collision or ray tests. They still scan every box. That measured at well under a millisecond, so it was left alone.
- No lazy or progressive loading, no mesh compression and no compressed textures. The download is 10.5 MB and there are no texture files.
- Batches are split by material, and the city uses many colour tints, so further merging is possible.
- Memory is displayed but not monitored over time. No long-session leak test was run.
- The development overlay and debug drawing of roadmap section 24 are not built beyond the F3 panel.

TypeScript, lint and 235 automated tests passed. The new tests cover the sample meter, the profiler, the resolution governor including the case where lowering resolution does not help, the graphics presets and the save migration to version 5. Chrome ran the local production suite and the standalone file, which still pass the exact-position parkour checks on the shared physics bodies, and now cover the Custom options, their persistence and the telemetry lines. Screenshots were inspected of the yard and the city after batching and of rain as instances. Ultra was benchmarked but not looked at. GitHub Pages has not been deployed.

All sixteen phases of the roadmap now have an implementation. The items each phase left out are listed in its section below.

# Phase 15 | Audio and user interface

The game has sound and a complete menu and HUD.

Interface, all in HTML and CSS:

- A loading screen with a progress bar and the current step.
- A main menu with Play, Settings and Controls tabs. New game starts the first mission and asks before erasing a saved career. Continue returns to the checkpoint or to the saved career. The same panel is the pause menu.
- Settings for look sensitivity, field of view, graphics quality and four volumes, all saved.
- A controls reference.
- Health and stamina bars with numbers, a crosshair, the weapon bar, ammunition, and counters for building materials, bandages, medkits and grenades.
- A minimap that turns with the camera, with buildings, your structures, enemies, range bots, supplies and the mission waypoint.
- A prompt for whatever is in reach, separate from notices.
- Notices that stack for a few seconds instead of replacing one another.
- The mission tracker, field pack, construction selector and city map from earlier phases.
- The telemetry panel is hidden until F3.

Audio, all generated in code through Web Audio, with no audio files:

- Footsteps for the player and for patrol characters, timed by distance walked, in six surface kinds: concrete, metal, wood, grass, soft mat and shallow water.
- Jumping, landing, hard landing, rolling, grabbing, climbing, mantling, diving, gliding, zip line and grapple.
- Weapon swings, bow, pistol, rifle, empty magazine, reload, impacts, parry, block and being hurt.
- Explosions, breaking crates and structures, shattering glass.
- Building, editing, repairing, removing and doors.
- Enemy shots, strikes and the alarm call.
- Wind, rain that follows the weather, lapping water at the tank, a splash and swim strokes, and insects at night.
- Interface clicks, and short chimes for objectives, checkpoints, mission results and levels.
- Quiet generated music with a low drone while enemies are engaged.
- One-shot sounds are placed in 3D and follow the camera. The world is muffled under water and silent behind menus.
- Independent master, music, environment and effects volumes.

What the roadmap lists and this phase does not deliver, or delivers only in part:

- Nobody has listened to the result. The sounds were designed by numbers and checked by measurement only, so their character and balance are unjudged.
- Footsteps are timed by distance, not by the animation's foot contacts, so they can drift from the visible stride.
- Every sound is a short synthesised approximation. There are no recordings.
- Pushed crates, the lift, the ferry, the rope swing and the glider in flight are silent. Rain has no sound of its own on roofs or water.
- There is no reverberation or occlusion. A sound behind a wall is as clear as one in the open.
- The controls cannot be rebound. Roadmap section 22 asks for configurable bindings and a different default layout. The Controls tab only lists the current keys.
- The minimap shows every living enemy within 38 metres, seen or not.
- The interface has not been tried with a screen reader or on a touch device.

TypeScript, lint and 229 automated tests passed. The new tests cover surface detection, footstep timing and loudness, jump and landing cues, swimming cues, patrol footsteps, the sounds reported by combat and building, recipe validity, the voice limit, the music generator, the minimap projection, the notice stack, the resource counters and the save migration to version 4. Chrome ran the local production suite and the standalone file. The suite now covers the loading screen, the menu tabs, New game, Continue, the confirmation before erasing, the minimap and counters, footsteps being played by the running audio engine, and volumes that survive a reload. Every sound recipe was rendered offline in Chrome and measured: all 50 produce a signal and none exceeds the expected level. A rendered stereo test confirmed that a source to the right of the view plays in the right channel and that level falls with distance. Screenshots were inspected of the three menu tabs and of play in the patrol district and the supply depot. The pause, mission result and loading screens were only exercised by the automated suite, not looked at. GitHub Pages has not been deployed.

# Phase 14 | Graphics and environmental immersion

The game is no longer flat-shaded boxes under one fixed light.

- Materials are physically based, with generated normal maps and a generated occlusion and roughness map tiled in metres.
- A sun casts shadows. Light, sky colour and fog follow a ten-minute day and night, with a sun, a moon and stars.
- Large buildings have windowed faces whose windows light up after dark.
- Night and dusk shorten enemy sight in the patrol district and the city, alongside rain.
- The water tank has a glossy, rippling surface. Rain greys the sky and leaves surfaces glossier.
- Grass grows in the two parks and south of the yard.
- Particles: dust from sprinting, landing and rolling, sparks where shots land, fire and smoke from explosions, spray on entering water. Explosions leave scorch marks that fade.
- The character has a belt, a pack, shoulder guards and knee pads.
- A Graphics setting offers Auto, Low, Medium and High. High adds anti-aliasing, bloom and a vignette.

Every texture is generated in code. Nothing was downloaded.

What the roadmap lists and this phase does not deliver, or delivers only in part: there is no environment lighting, so nothing reflects its surroundings. Ambient occlusion is a baked noise term in the surface map, not computed from the scene. Water has no reflection or refraction. Grass is static blades. Smoke and dust are simple sprite bursts. Decals are scorch marks only. Architecture gained window textures, not new geometry. The character is still a block figure. There is no weather beyond the rain from Phase 12.

TypeScript, lint and 216 automated tests passed, covering the day cycle, the sky model, the texture generators, the sight multiplier and the save migration. Chrome ran the local production suite and the standalone file, including the whole parkour route and missions under the new renderer and a change of graphics preset that survives a reload. Screenshots were inspected of the yard by day on High and Low, the city at night with lit windows and stars, a grenade blast with its smoke, the water surface, the grass, shadows under the player and the character's kit. The salvage route was replayed in Chrome under the new renderer. Dusk and dawn colours, the moon, sparks from gunfire, the scorch decal, spray on entering water, dust from sprinting and rain together with the new lighting were not inspected. Frame rate was only observed on the development machine. GitHub Pages has not been deployed.

