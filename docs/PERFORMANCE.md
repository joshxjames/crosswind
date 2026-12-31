# Performance

## Auto fitted to the machine

Measured on 28 December 2026 on a Ryzen 7 6800HS laptop on battery, in Windows' Silent power mode, with other programs using about half the processor. Installed Chrome in a visible window, 1920 by 1080, frame cap on, running through the city for six seconds. One run each unless noted; repeats of the old build ranged from 20 to 24 frames a second.

| Build and level | Frames a second | Frame ms | 99th percentile ms |
|---|---|---|---|
| Before, Medium (what Auto was) | 20 | 51.2 | 499.8 |
| After, Medium | 26 | 38.9 | 66.7 |
| After, Auto, once settled on Minimal (two runs) | 32 to 36 | 28.1 to 31.1 | 48.5 to 49.9 |

- The processor was the limit. Before the change, half resolution gave 22 frames a second, and the laptop's RTX 3060 in place of its integrated graphics gave 17, so lowering the resolution could not help.
- The half-second hitches came from the sky probe. Its linear mode flipped the scene's tone mapping switch round each capture, and each flip marked every material dirty. The probe no longer uses that mode.
- Not measured: the same laptop on mains power, and a stretch longer than half a minute.

## Living forests

Measured on 31 December 2026 the same way as below: GitHub's runners, drawing in software at 320 by 180, one visit each, both builds on one machine. "Before" has talk to anyone and the old woods.

| Level and place | A frame standing, s | A frame turning, s | A frame riding, s | Thousand triangles, standing | Geometry, MB |
|---|---|---|---|---|---|
| Low, Forest | 1.1 to 2.0 | 1.3 to 2.1 | 1.0 to 1.6 | 292 to 361 | 67 to 73 |
| Low, Hills | 0.8 to 1.3 | 1.1 to 1.4 | 0.8 to 1.1 | 240 to 239 | 64 to 70 |
| Low, Crosswind | 2.3 to 2.5 | 2.1 to 2.1 | 1.9 to 2.0 | 1658 to 1660 | 124 to 130 |
| Low, Leeward | 2.7 to 2.8 | 2.8 to 2.9 | 2.5 to 2.6 | 1317 to 1319 | 100 to 109 |
| Medium, Forest | 2.8 to 3.7 | 3.2 to 4.1 | 2.3 to 2.8 | 769 to 572 | 78 to 87 |
| Medium, Hills | 2.4 to 2.8 | 2.8 to 3.3 | 1.8 to 2.3 | 799 to 770 | 76 to 84 |
| Medium, Crosswind | 6.6 to 6.9 | 5.8 to 6.2 | 5.5 to 5.7 | 1679 to 1681 | 134 to 142 |
| Medium, Leeward | 2.5 to 2.9 | 2.9 to 3.2 | 2.3 to 2.6 | 1344 to 1346 | 115 to 126 |

- A forest costs more than the thin woods it takes the place of, a third more on Medium and four fifths more on Low, and still less than standing in Crosswind on either. The same build differs by a tenth or two between runs. Measured again with hunting in both builds, a forest took 0.97 to 1.64 s standing on Low and 3.4 to 5.0 s on Medium, and 2.9 to 3.7 s riding on Medium; the cities stayed within a tenth.
- The time to the menu and into the city stayed within the spread between runs. Growing the trees, painting the floor and mapping the roof of leaves takes about 1 s more of work behind the menu.
- Walking through a wood at Medium, setting out the trees, beams, leaves, squirrels and birds takes 2.4 ms a frame on the processor against 1.2 before, measured without a renderer.
- Not measured: a real graphics card. Leaves over leaves cost a card more than software drawing at this size shows.

## Trees with leaves, rocks and wild animals

Measured on 31 December 2026 the same way as below: GitHub's runners, drawing in software at 320 by 180, one visit each, both builds on one machine. "Before" draws what is in view and has the old trees.

| Level and place | A frame standing, s | A frame turning, s | A frame riding, s | Thousand triangles, standing | Geometry, MB |
|---|---|---|---|---|---|
| Low, Crosswind | 4.8 to 5.1 | 4.5 to 3.9 | 3.9 to 3.8 | 1762 to 1658 | 120 to 123 |
| Low, Hills | 0.69 to 0.70 | 1.02 to 0.94 | 0.70 to 0.75 | 287 to 240 | 61 to 64 |
| Low, Leeward | 1.7 to 1.9 | 1.8 to 1.8 | 1.6 to 1.6 | 1442 to 1373 | 103 to 106 |
| Medium, Crosswind | 3.8 to 3.7 | 3.3 to 3.2 | 3.2 to 3.0 | 1817 to 1679 | 131 to 135 |
| Medium, Hills | 1.40 to 1.46 | 1.66 to 1.76 | 1.08 to 1.15 | 843 to 794 | 72 to 76 |
| Medium, Leeward | 4.0 to 3.8 | 4.5 to 4.3 | 3.6 to 3.5 | 1452 to 1321 | 107 to 109 |

- The time to the menu and into the city stayed within the spread between runs. Growing the trees, painting their leaves and cutting the rocks takes about 1.3 s of work behind the menu.
- Working out what the animals do takes about 0.06 ms a frame, and a pose 0.01 ms each.
- Not measured: a real graphics card. Cut-out leaves cost a card more in overlapping pixels than software drawing at this size shows.

## Loading and drawing what is in view

Measured on 31 December 2026 on GitHub's runners, which have no graphics card and draw in software at 320 by 180, so the times only compare one build with the other: a player with a graphics card waits far less for each. "Before" is the version with the open world, grass, mountains and birds. One visit each, both builds on one machine (`tests/compare.cjs`).

| Level and place | Menu, s | City after Play, s | A frame standing, s | A frame riding, s | Thousand triangles, standing | Geometry, MB | Script memory, MB |
|---|---|---|---|---|---|---|---|
| Low, Crosswind | 7.8 to 5.2 | 61.7 to 45.2 | 6.6 to 3.0 | 6.3 to 2.3 | 6314 to 1762 | 197 to 120 | 642 to 393 |
| Low, Hills | 12.9 to 5.7 | 68.1 to 44.8 | 0.8 to 0.6 | 0.8 to 0.6 | 653 to 304 | 164 to 61 | 693 to 414 |
| Low, Leeward | 10.6 to 8.4 | 55.5 to 43.9 | 5.1 to 2.0 | 4.8 to 1.7 | 4494 to 1442 | 237 to 103 | 816 to 414 |
| Medium, Crosswind | 14.9 to 7.0 | 91.8 to 70.9 | 15.0 to 6.5 | 13.3 to 5.3 | 6517 to 1817 | 208 to 131 | 670 to 426 |
| Medium, Hills | 5.4 to 4.6 | 63.5 to 47.3 | 1.6 to 1.3 | 1.3 to 1.1 | 1334 to 844 | 175 to 72 | 665 to 379 |
| Medium, Leeward | 7.9 to 5.9 | 82.1 to 66.8 | 11.0 to 4.3 | 10.2 to 3.8 | 4667 to 1461 | 248 to 109 | 811 to 454 |

- The menu's time swings by several seconds with whether the check looks just before or just after a slow frame.
- Riding here is many times a gallop, so that a few frames cover some streets.
- On the first turn round one shader, that of the banners' cloth, is still built in play.
- Not measured: a real graphics card, a low-powered device, and how much of the browser's own memory is saved.

## Phase 16 benchmark

Run it with `npm run build`, then `npm run bench`. In PowerShell set `$env:CHANNEL='chrome'` first to use installed Chrome. The script serves the production build, plays five fixed scenarios on each preset and prints frame timings read from the game's own profiler. `PRESETS=low,medium` limits the presets and `CAPPED=1` keeps the display's frame cap.

The figures below come from one machine and one run each: headless Chrome on integrated Intel graphics (ANGLE, Direct3D 11), in a 1280 by 720 window, with Chrome's frame cap turned off so that the numbers show headroom. They are not what a player sees, since a display caps the frame rate. Run-to-run variation was not measured, and the same scenario on unchanged code differed by up to about 1 ms between runs. "Before" is the Phase 15 code with only the profiler added. Ultra did not exist before.

| Preset | Scenario | Frame ms before | Frame ms after | 99th percentile | Worst | Draw calls before | Draw calls after | Simulation ms |
|---|---|---|---|---|---|---|---|---|
| Low | Yard, running | 5.5 | 5.0 | 8.4 | 9.6 | 285 | 143 | 0.08 |
| Low | Combat range, firing | 5.9 | 4.8 | 6.9 | 8.4 | 362 | 173 | 0.09 |
| Low | Patrol district, under attack | 7.4 | 5.2 | 8.9 | 21.2 | 478 | 178 | 0.11 |
| Low | City, sprinting through chunks | 5.5 | 4.6 | 8.1 | 12.7 | 92 | 78 | 0.13 |
| Low | City at night | 5.5 | 4.8 | 10.6 | 18.8 | 93 | 79 | 0.12 |
| Medium | Yard, running | 8.9 | 6.0 | 9.3 | 11.8 | 811 | 377 | 0.09 |
| Medium | Combat range, firing | 8.9 | 6.8 | 11.3 | 16.3 | 851 | 421 | 0.14 |
| Medium | Patrol district, under attack | 10.2 | 6.5 | 8.5 | 9.6 | 999 | 425 | 0.19 |
| Medium | City, sprinting through chunks | 6.9 | 6.3 | 10.1 | 10.5 | 296 | 243 | 0.16 |
| Medium | City at night | 7.6 | 6.6 | 12.5 | 18.9 | 296 | 246 | 0.16 |
| High | Yard, running | 10.6 | 7.6 | 14.1 | 19.4 | 817 | 383 | 0.15 |
| High | Combat range, firing | 11.7 | 7.9 | 12.2 | 13.8 | 858 | 427 | 0.14 |
| High | Patrol district, under attack | 13.4 | 8.5 | 13.5 | 14.5 | 1005 | 431 | 0.23 |
| High | City, sprinting through chunks | 9.1 | 8.0 | 13.4 | 14.4 | 302 | 249 | 0.24 |
| High | City at night | 9.1 | 8.6 | 13.2 | 16.7 | 302 | 249 | 0.29 |
| Ultra | Yard, running | n/a | 10.4 | 14.4 | 20.0 | n/a | 383 | 0.32 |
| Ultra | Combat range, firing | n/a | 11.2 | 15.0 | 18.1 | n/a | 428 | 0.32 |
| Ultra | Patrol district, under attack | n/a | 12.6 | 30.3 | 52.2 | n/a | 431 | 0.56 |
| Ultra | City, sprinting through chunks | n/a | 12.6 | 26.5 | 34.0 | n/a | 249 | 0.60 |
| Ultra | City at night | n/a | 11.3 | 17.0 | 29.4 | n/a | 246 | 0.44 |

What the numbers say:

- The simulation is not a cost. Movement, combat, the patrol, missions and sound cues together take 0.1 to 0.6 ms a frame.
- Drawing was the cost, and it tracked the number of draw calls. Merging static geometry roughly halved the draw calls and cut average frame time by 5 to 45 per cent, most where there were most boxes.
- On this machine every preset averages under the 16.7 ms that 60 frames a second allows. Single worst frames went over it on every preset, and on Ultra one frame in a hundred did in the patrol and city scenarios.

What has not been measured: any other machine, a discrete GPU, a low-powered device, a phone, a window larger than 1280 by 720, Firefox or Safari, a long session, rain, and GPU time itself. The browser did not expose GPU timers here, so the telemetry shows GPU time as n/a. The 30 frames a second fallback target for lower-powered devices is untested because no such device was available. The targets in the roadmap are met on this one machine and are not claimed anywhere else.

## Download and loading

- The hosted build is 10.5 MB on disk: 6.5 MB of script in the main file plus smaller ones, a 2.1 MB physics module, and 0.46 MB of models. Compressed with gzip the script is 1.9 MB and the physics module 0.66 MB. This is under the 25 MB target.
- The single-file edition is 14.0 MB.
- From a cold browser to the main menu took 0.9 to 1.0 seconds over loopback on the development machine, in five runs. A real network was not tested.
- Everything loads at the start. There is no progressive loading of later content, because the whole game is one small download.

## What Phase 16 changed

- Static geometry batching. Every static box that shares a material within one 32 metre cell is merged into one mesh. This covers the yard, the decoration and each city chunk.
- Shared physics bodies. The boxes of the yard, and of each chunk, are children of one static body instead of one body each.
- Instanced rain. The 140 rain streaks are one mesh drawn with thin instances instead of 140 meshes.
- A bug on the Low preset that resized the render surface on every frame is fixed.
- Adaptive resolution. On Auto, and on Custom when chosen, the resolution drops in steps when frames run long and returns when there is headroom. A step that does not make frames faster is undone, so a 30 Hz display or a throttled tab keeps full resolution.
- Ultra and Custom graphics levels.
- A profiler, renderer counters and memory reading on the F3 panel, and the benchmark script.

## Roadmap checklist

| Item | Status |
|---|---|
| Frustum culling | The engine culls each mesh. Batches are culled per 32 metre cell and material. |
| Spatial partitioning | Render batches and city chunks are partitioned into 32 metre cells. Collision and ray tests still scan every box, which measured at well under a millisecond, so no index was added. |
| World chunk streaming | In place since the city was added. The 5 by 5 block of chunks around the player is loaded. |
| Level-of-detail management | Loaded models switch to a coarse version at distance. Generated geometry has no levels of detail. |
| Instanced meshes, thin instances | Grass, stars and now rain use thin instances. |
| Static geometry batching | Done in this phase. Batches are per material, so the city's many colour tints still split them. |
| Object pooling | Particles, scorch marks and rain are pooled. Sounds are built per use. |
| Compressed textures | Not applicable. Every texture is generated in code and there are no image files. |
| Mesh compression | Not done. The models total 0.46 MB, less than a decoder would add. |
| Asset lazy loading | Not done. All models load at the start. |
| Simplified collision meshes | Collision has always used plain boxes. |
| Physics sleeping | Not applicable. Every physics body is static. |
| Efficient raycast scheduling | One ground ray a tick. Enemy sight checks are staggered. Not changed in this phase. |
| Staggered AI updates | In place since the patrol was added: each agent decides every sixth tick, offset from the others. |
| Audio voice management | In place since Phase 15: 24 voices, and nothing out of earshot is built. |
| Adaptive rendering resolution | Done in this phase. Only its logic is tested. It has not been seen to help on a slow GPU. |
| Configurable shadow quality | Off, 1024, 2048 or 4096 pixels through the presets and Custom. |
| Optional post-processing | High, Ultra and Custom. |
| GPU and CPU profiling | CPU sections, draw calls and mesh counts are shown. GPU time is read when the browser allows it, which it did not here. |
| Memory monitoring | The F3 panel shows the script heap in Chrome. Nothing watches it or reacts. |
| Resource disposal | Chunks free their meshes and physics when they unload. A leak test over a long session was not run. |
| Presets | Low, Medium, High, Ultra and Custom, plus Auto. |

## Earlier notes

## Phase 14 observations

These are observations from development, not benchmarks. Headless Chrome on the development machine's integrated Intel graphics, at 900 by 600, held the 60 frames per second cap on the High preset in the yard, at the combat range during a grenade blast and at the city entrance. No lower-powered device, larger window or sustained city traversal has been measured. Software rendering is detected and defaults to the Low preset.

## Phase 15 notes

Audio is limited to 24 one-shot voices, and a sound out of earshot is never built. The minimap redraws every third frame. Neither cost has been profiled. Headless Chrome held the 60 frames per second cap in the yard with sound running, on the same machine as before.
