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

Phase 16 covers performance engineering.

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

