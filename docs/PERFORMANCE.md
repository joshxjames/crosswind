The portable edition embeds the engine and WASM and is about 13 MB. The normal static build loads separate assets. Vite warns about large chunks. Profile startup and GPU costs on target hardware before visual polish. F3 toggles telemetry.

## Phase 14 observations

These are observations from development, not benchmarks. Headless Chrome on the development machine's integrated Intel graphics, at 900 by 600, held the 60 frames per second cap on the High preset in the yard, at the combat range during a grenade blast and at the city entrance. No lower-powered device, larger window or sustained city traversal has been measured. Software rendering is detected and defaults to the Low preset.

## Phase 15 notes

Audio is limited to 24 one-shot voices, and a sound out of earshot is never built. The minimap redraws every third frame. Neither cost has been profiled. Headless Chrome held the 60 frames per second cap in the yard with sound running, on the same machine as before.
