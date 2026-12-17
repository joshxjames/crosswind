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

Phase 15 covers audio and user interface.
