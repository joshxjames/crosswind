# Rendering: surfaces, soft shadows, height and volumetric fog, water, translucency and rim light, HDR bloom and ACES everywhere

- Surfaces (src/textures.ts Perlin `perlin`/`pfbm`, Worley `worley`, Sobel `tangentNormal`, `wear`; src/weathering.ts new `Weathering` plugin; src/materials.ts `weathering`, `ground`): every procedural sheet has a Sobel normal map, a roughness map that wears (rough in hollows, polished on crowns, Perlin mottle) and two-scale cavity occlusion. Turf, canvas and leaves no longer have flat roughness; earth has dried-mud cracks. A world-space macro noise breaks up tiling on every preset (the repeating earth blotches seen from the roofs are gone). Contact occlusion is baked at load from the city's boxes (544² RGBA16F height field, 0.5 m texels, about 300 ms): wall feet, corners, alleys and interior wall/floor joins darken, and it fades 50–68 m out; weaker when SSAO is on. Untextured models, awnings and banners get a derivative bump from Medium up. Quality `weathering`: Low 1, Medium and up 2. Texture generation 2.0 → 3.2 s (in workers). Player-built and moving boxes are not in the field.
- Soft shadows (src/atmosphere.ts, src/softShadows.ts, src/blobShadows.ts new; src/patrolVisuals.ts): Medium's single map uses PCF instead of Poisson; per-cascade depth and normal bias; light size widens from noon (0.035) to dusk and night (0.1). Distant crowd stand-ins now cast and are culled at their real bounds; the caster list refreshes every 0.33 s instead of every 20 frames. Low has a soft blob under the player and the nearest 48 figures. Contact hardening stays on Ultra only: on High it made each lit material's shader take about 2.5× longer to compile on ANGLE/D3D11 (an 18 s stall on entering the city) for no visible gain at that map size.
- Fog (src/fog.ts, src/volumetricFog.ts new; src/sky.ts): analytic height fog on every preset, two exponential layers (high haze and a low mist that pools in the streets, thick at dawn and in rain) with a Henyey-Greenstein sun glow, matched by the sky dome. High and Ultra add a ray-marched pass (10 / 16 jittered steps at 0.4 / 0.5 resolution) that samples the cascaded shadow map, so light falls in shafts between buildings, plus single-scattering halos round the 8 nearest lanterns. It runs after SSAO and before bloom and tone mapping. Quality `fogSteps`.
- Water (src/water.ts, src/waterTextures.ts, src/waterVisuals.ts new; src/quality.ts `reflection`, `mirror`, `mirrorRate`, `caustics`): the tank has a ripple-normal surface (two scrolling layers, swimmer and rain rings), refraction tinted by traced depth, a meniscus, Schlick fresnel and Snell's window from below. Reflection: planar mirror on High (0.35 scale, every other frame) and Ultra (0.5, every frame), only near the tank and in view, render list within 32 m; the probe on Medium; sky colours on Low. Caustics (Voronoi, two warped layers projected along the sun, masked by its shadow) on the tank floor, walls, anything standing in water and the swimmer, off at night and on Low. Wells now hold dark still water.
- Translucency and rim (src/scatter.ts, src/scatterShading.ts new; src/characterModel.ts, src/natureVisuals.ts, src/dressingVisuals.ts): a PBR plugin inside the light loop. Backlit skin glows at the nose, lips and hair edges (thin parts only, by curvature and shadow-map thickness); grass, flowers, shrubs, leaves, ivy, banners and awnings let sun and moon light through; torches and far trees from High. A fresnel rim on figures, faint at noon and strong at dusk and night, warm at sunset and blue under the moon, 1.5× on the player. Quality `translucency` (Low 0, Medium 1, High and Ultra 2) and `rim` (off on Low). Stone and weapon metal have no rim yet.
- HDR, bloom and ACES (src/tone.ts, src/glow.ts new): on High and Ultra the scene was drawn into 8-bit targets (SSAO's copy, the shafts pass), so nothing passed 1 and neither bloom nor the ACES shoulder did anything; the chain is now half-float end to end, and a StandardMaterial plugin (`HdrEmissive`) lifts the shader's clamp on emission. Flames, lantern glass, the witch's brew, herbs, lit windows (peak 1.25 → 2.2), embers, sparks, the bomb's fireball and flash and spell motes are written above 1. Bloom: High and Ultra a soft-knee pipeline bloom (threshold 1.1, so sunlit walls do not bloom); Medium a quarter-resolution glow layer on light sources only (no halo on windows or blasts); none on Low. ACES (Hill's fit) now also on Low, inside the shaders. Quality `bloom`.
- Frame time, median ms, 1280×720, Chrome on Intel ANGLE/D3D11, last commit → this one after 15 s in the city at noon / night: Low 19.4 → 20.2 / 17.9 → 18.8, Medium 23.9 → 24.1 / 23.0 → 23.2, High 31.5 → 32.6 after a 30 s settle (more shader variants: it settles about 8 s after entering the city, the last commit about 2 s), Ultra 32.1 → 34.9 / 31.9 → 34.2.
- Saving (src/save.ts `commit`): each write raced a 4 s timer and a timeout turned saving off for the session. A page frozen for a few seconds (shaders compiling after switching to High) made healthy writes look timed out, so later settings changes were silently lost. Slow writes are now waited for; only a failed write turns saving off. New test in tests/unit/save.test.ts.
- New tests: tests/unit/weathering.test.ts, fog.test.ts, water.test.ts, scatter.test.ts, tone.test.ts.

Not checked in play by a person.
# From sandbox to game: tutorial, TAB controls, city challenges, a walled town, crowds and roof sentries, Shop Row and the witch

- Menu and tutorial (src/tutorial.ts, src/tutorialRun.ts, index.html, src/main.ts, src/save.ts `tutorial`): the practice-area buttons are gone from the menu (shown only with `?areas`, `?dev` or in a dev build; `?area=<mode>` and `?lesson=<step>` start there for tests). New game runs a 30-step tutorial through the yard, range, stealth yard and construction yard, then into the city; each step names the bound key and completes from the sim. Skip from the menu or pause menu, Enter skips a step, progress saves per step. The blink is never taught. New tests/unit/tutorial.test.ts.
- Controls bar (src/bindings.ts "controls"): the key list is hidden and shows while Tab is held (Backquote on the Roadmap layout, where Tab is the pack). A faint "Hold Tab for controls" shows for the first minute and during the tutorial.
- City challenges (src/challenges.ts, src/challengeWorld.ts, src/challengeVisuals.ts, src/missions.ts new triggers `use`, `down`, `escort`, `wait`, branch choices, `keep`): 33 challenges given by townsfolk in the street (G to take up), in every quarter: a 5-deed story chain, good deeds (rescues from the watch, fires, courier runs, escort, medicine, banners), bad deeds (thefts, pickpocketing, a frame-up, sabotage, the watch's pay chest, protection money, smuggling) and choices with both endings. Silver is a new saved item (`ids.silver`). Renown and infamy (src/standing.ts) change prices (0.8–1.5×), the watch's wariness and recognition from infamy 40, townsfolk whispers and payouts. The North Gate opens after the story chain plus 8 other deeds and leads to a "Region complete" screen (src/regionEnd.ts); the next region does not exist yet. The Missions board groups challenges by quarter. New tests/unit/challenges.test.ts.
- Walled town (src/town.ts new, src/district.ts, src/dressing.ts, src/rides.ts): blocks cut by 6 m streets, 4.6 m lanes and 2–4 m alleys, lined with terraced houses round courtyards: 116 → 396 houses, 474 → about 1,960 solids. Quarters: Market, Cathedral Close (a walkable cathedral with a 21 m bell tower), Watch Ward (curtain wall and gate), Merchants' Hill, Craftsmen's Quarter, Rag Row, Old Town. Houses of 2–4 storeys with walkable 32° tiled roofs and ridges, flat roofs for sentries, 33 planks, 19 stairs and 21 ladders between street and roofs, balconies and washing lines. Four gatehouses; the North Gate moved to (-27, 117). Kit fronts only on the 3×3 chunks near the player, dressing hidden past 80 m. No river or harbour. New tests/unit/town.test.ts.
- Crowds and roof sentries (src/crowd.ts, src/sightGrid.ts new; src/patrol.ts `populate`, `recruit`, `sendInside`, `bringOut`, `civic`; src/patrolVisuals.ts rewritten; src/navigation.ts): about 220 townsfolk on errands, at stalls, talking in pairs and carrying loads, thinning at night; 6 watch pairs, 8 posts and 13 roof sentries (two-thirds archers) who stay on their roofs, see 1.6× further, warn people off the roofs and shoot from them. Sim tiers by distance (full under 46 m, path-only under 105 m, coarse beyond), figures full for the nearest 14–32 and baked thin-instance stand-ins to 170 m. A line-of-sight grid makes the many eyes affordable. Save keeps up to 1024 agents' health (was 8). Sentries do not climb between roofs; nobody sits. New tests/unit/crowd.test.ts.
- Shop Row and the witch (src/interiors.ts, src/interiorVisuals.ts, src/shops.ts, src/shopScreen.ts, src/trade.ts, src/witch.ts, src/powers.ts new): the West Arcade is rebuilt with walk-in, two-storey buildings: the Wind and Lantern tavern, a provisioner and apothecary, the Ironhand smithy, the Grey Goose fletcher, three town houses and Mother Hesk's Crooked Cauldron down a crooked lane. Keepers serve at counters (E), townsfolk come in, prices follow standing, the camera pulls in indoors. The blink is locked until the witch's errand (four rooftop herbs) is done and her draught drunk; the gate is saved in the profile and open by default in tests. The gadget course's blink step is now optional.
- Graphics (src/materials.ts `Rooftop`, `Puddles`, `windowGlow`; src/atmosphere.ts `adaptation`, steady lamps; src/daylight.ts): house roofs were drawn near black on every preset (a degenerate texture patch); they are now weathered clay tiles laid in world space and varied per house. Rain darkens the ground and fills joints, then puddles that reflect the sky. Exposure adapts at dusk, night and in rain; windows glow from dusk; the noon haze is thinner and cooler. Medium still has no bloom or SSAO.

Not checked in play by a person.
# Three-step climb, room in the takedowns, a researched crouch

- Climb (src/traversal.ts `mantleFeet`, `leapFeet`, `pushPlant`, `mantling`, `leap`; src/clips.ts `mantleUp`; src/moves/climb.ts `stepUp`; src/characterMotion.ts `climbFeet` `overClear`, `gripHands`): the mantle and the step up a storey walk three steps up the wall (low, middle, high under the edge) before the foot goes onto the top, so that foot lifts only 16 cm past the corner and the knee stays below the arms. The hands press until really out of reach. Mantle 2.2 → 2.5 s, storey step 2.8 → 3.1 s. Leg into arm on the step onto the top: up to 14.4 cm → under 1 cm on every figure; on the push 1.9–5 cm (climbArms limits tightened). For a few frames of the mantle the stepping thigh sits out flat to the side, clear of the elbow; a knee-onto-the-ledge mantle would read better.
- Takedown room (src/takedown.ts `farthest`, `behind`; src/takedownPose.ts; src/moves/takedown.ts): every paired takedown keeps air between the bodies; only the working arms touch. Least distance between non-arm body parts while the hands are on (new `clearance` in tests/unit/pairDepth.ts, required over 6 cm): dagger 1.2 → 9.1 cm, snap 0.5 → 6.8, sleeper 0 → 6.2, pommel 3.1 → 8.1, aerial 4.4 → 8.9, sword 7.0. The snap is now a hand-held neck snap from a step behind (chin and crown), the sleeper a forearm bar from 0.5 m with the target pulled down at the knees; dagger and pommel stand further off and more upright. The chokes' limits are 2 cm body, 5 cm grip (were 9/9). The step back from a falling target uses the room behind the player, short of walls, so closing from 0.6 m still clears the legs. The aerial's left hand still misses the back by about 30 cm.
- Crouch (src/locomotion.ts `crouchStance`, `crouchSource`, `crouchWalk`, gait `carry`; src/clips.ts; src/animator.ts): rebuilt against published squat and crouch-gait data (Zawadka 2020 ×2, Berry 2015, Rozumalski & Schwartz 2009, Hora 2024, Saha 2008; table above the gaits). Idle: pelvis at 0.60 of standing, knee 102–106°, hip 87–100°, trunk 40–48° forward (was 14–22°), ankle 25–38° (was 40–46°), heels down, gaze level, balanced over mid-foot, hands forward; the old feet floated up to 8 cm. The sneak walk is built from foot placement like the other gaits: heel strike and toe-off, 1.40 m stride in 0.70 s, no sinking or sliding (the old ankle reached 75°). Fades in and out of the crouch keep the feet down (sank 8 cm). Sneak footsteps 0.65 → 0.7 m (src/sound.ts). New tests/unit/crouch.test.ts. The crouched head is 1.21–1.33 m against the 1.12 m crouch capsule (the old one was 1.34); the capsule is unchanged. No crouch turn-in-place clip.

Not checked in play by a person.
# Holstered weapons, walk/run/sprint on Shift, arrows that stay, bow strain, the city watch, takedown and climb contact

- Holstering (src/combat.ts `holsterTuning`, `engaging`, `armed`, `unsheathe`; src/sling.ts `stow`; src/bindings.ts): every weapon starts sheathed or slung; attacking draws it, the new rebindable "sheathe" (T) puts it away (prone's spare key moved to O), and it is put away by itself after 8 s idle or 0.2 s into a sprint. New tests/unit/holstering.test.ts; tests that need a drawn weapon call `unsheathe()`.
- Gait (src/gait.ts new, src/controller.ts, src/main.ts): walking is the default; a Shift tap under 0.25 s toggles run, holding Shift sprints and letting go drops back to run, 1 s standing still resets to walk. Key hint "SHIFT RUN / HOLD SPRINT". New tests/unit/gait.test.ts.
- Arrows stay (src/stuckArrows.ts new, src/combat.ts `stick`, src/combatVisuals.ts, src/figureJoints.ts new): the player's arrows stick where they land, in boxes or in agents (riding the bone they hit), newest 64 kept, thin-instanced; G pulls the nearest one back. Enemy arrows do not stick in the player yet. New tests/unit/stuckArrows.test.ts.
- Bow strain (src/archery.ts `holdStrain`, `strained`, `drawSway`, `drawGivesOut`): a full draw is free for 1.5 s, then drains 0.3 stamina a tick; under 40 the aim wavers and the arms tremble; at 0 stamina or 10 s the arrow looses by itself at 75% damage, and stamina waits 1.4 s before it comes back. New tests/unit/drawStrain.test.ts.
- City watch (src/watch.ts new, src/patrol.ts, src/patrolVisuals.ts, src/impacts.ts, src/main.ts, src/missions.ts): watchmen in murrey with kettle helms patrol the town. They bully townsfolk (harass, shove; the townsfolk cower or keep out of their way) and are not counted in defeat objectives. A drawn weapon near them builds wariness: a warning, then a confrontation, then an attack; hurting a townsperson in sight provokes them, and guards notice a drawn weapon 1.6× faster. The navigation grid `clear()` is faster. New tests/unit/watch.test.ts. The knock-down is a stun, not a fall clip; no bark sound yet; save files keep agent health for 8 agents only.
- Climb, leg through arm (src/traversal.ts `Plant.x`, src/characterMotion.ts `climbFeet` wide step, `tuckElbow`, `limbsApart`): the step onto the top planted the foot inside the hand, so the knee rose to the shoulder and the shin passed through the arm. The foot now plants outside the hand with the knee out, the elbow on that side tucks under, and a capsule pass turns elbow and knee apart (eased, 0.4 rad a tick at most). Deepest leg/arm overlap on the step and push: ranger 14.3 → 5.8 cm, rangerf 11.8 → 3.7, peasant 11.1 → 2.1, peasantf 12.4 → 2.2; the procedural figure is unchanged at 14 cm (its short arms sit where the wide foot lands). The step now reads as a wide rock-over. New tests/unit/climbArms.test.ts.
- Takedown contact (src/takedownPose.ts, src/takedown.ts, src/moves/takedown.ts): the player leaned onto the target, the target's head went back into the player's face, hand spots sat inside the shoulder and face, and the aerial landed inside a standing target. Spacing, step-backs, hand spots in the chest's frame and a kneel on the back fix them. Deepest skinned vertex of either figure in the other, body / grip: dagger 10 / 10 → 1.4 / 2.9 cm, sword 0 / 8 → 0 / 2.9, pommel 6 / 6 → 0 / 2.8, aerial 16 / 9 → 1.1 / 0.8. The rear chokes (snap, sleeper) improved only to about 8 / 8.5 cm: wrapping the throat on rigid meshes presses the forearm and chest in, so they have their own 9 cm limit. A player who closes from under about 1 m can still clip the falling legs. New tests/unit/takedownContact.test.ts with tests/unit/pairDepth.ts and takedownPair.ts.

Not checked in play by a person.
# Climbing feet on the drawn wall, quiet stealth training opening, takedown key on the prompt

- Climbing feet (src/drawnRelief.ts new, src/characterMotion.ts `climbFeet`, `zLimit`, `endOut`, `midOut`, `footSpots`, `kneeCap`; src/village.ts `front`; src/babylon.ts registers what is drawn on each solid): house fronts and dressing stand up to 12 cm proud of the solid boxes the sim climbs, and the feet were set against the boxes, so on house fronts the planted toes went into the drawn wall (7–8 cm into a shutter on the second wall step). The pose driver now reads a 2 cm relief grid of each climbed face, built from the drawn triangles the first time the face is gripped, and plants the sole on the drawn surface; a knee-cap sphere keeps the ranger's knee guard off bare walls. Wall steps on every figure: up to 7.9 cm → at most 0.5 cm (new tests/unit/climbFeet.test.ts). Left: 2.5 cm of rangerf's boot cuff over the top edge at mantle 0.44, 3–4 cm of calf or knee guard crossing a house's top beam, the hands on that beam unchanged, and a one-off build of about 30 ms the first time a house is gripped (triangles cached per house).
- Stealth training (src/patrol.ts `trainingStart`, `sightCone`, the training opening): the player starts standing and the foliage hides only a crouched player, and the man-at-arms 9 m off faced the start, saw the player on tick 0 and gave chase by 0.65 s. Now everyone but the first guard holds their post for 10 s, turned away from the start foliage if they would face it; the first guard keeps its 7 s pause. They still see in front of them. New tests/unit/stealthTraining.test.ts: nobody notices a crouched or standing still player in the opening, a crouched sneak gets an unwatched Assassinate on the first guard, walking up in front or sprinting nearby is still noticed.
- Takedown key (src/takedown.ts `promptText`, src/main.ts, index.html, src/bindings.ts): the takedown was already bound through the rebinding layer (J, F in Roadmap), but its prompt sat in the small status line at the top left. It is now the centre prompt, naming the bound key, e.g. "[J] Assassinate", over any other prompt, and the key-hint bar lists "J TAKEDOWN". Tests in takedown.test.ts and bindings.test.ts; the browser test waits for "[J] Assassinate" in the centre prompt.

Not checked in play by a person.

# Arm twist fixed in the shared IK

- src/skeleton.ts `reach`: the half-turn about each arm bone's length that the climb code applied after it (characterMotion `untwist`, now removed) is part of `reach` itself, so every arm solve keeps the elbow's crease forward: bow draw (src/bowForm.ts `reachArm`, whose own half-turn is removed), sword and dagger sheathing (src/holster.ts), the two-handed grip (src/twoHand.ts) and the wall fit (src/worldFit.ts). Joint positions are unchanged; only each arm bone's turn about its own length. Solved arms against the clips' own arm turns: mean 146° off → 34° (new test "solves an arm to the turn the clips give it").
- src/twoHand.ts: the off hand's roll round the hilt is still judged against the mirrored forearm, so it takes the rolls it took before. The left elbow's pole is further out, down and forward (0.55 out, 0.4 down, 0.2 forward off the mirrored right elbow; was 0.25, 0.25, 0) because the half-turned arm had crushed the shoulder skin and read shallower. Upper-arm allowance in the chest 8 → 9.5 cm, for the heavy peasant at the top of the cleave (9.3 cm).
- src/worldFit.ts: forearm sample radius 5.5 → 6.5 cm, its broad way now facing where the arm bends (the bow arm beside a wall went 1.6 cm in).

Not checked in play by a person.

# Look up, smooth climbing, limbs out of walls, two-handed sword, assassinations

- Camera (src/camera.ts `lookPitch`, `boomPitch`, `bodyPitch`, `cameraFloor`): the view pitches from 1.3 rad up (was 0.12) to 1.15 down. Past 0.3 up the boom stops lowering and only the view tilts, so the player stays at the bottom of the frame; the camera never goes below 0.3 m over open ground. The body follows the pitch only to 0.6 up.
- Climbing smoothness (src/characterMotion.ts `limb`, `untwist`, `bodyOut`/`endOut`/`midOut`; src/traversal.ts `Grip.age`, `catchTicks`, `reachFeet`; src/moves/smooth.ts): arm IK no longer turns the arm half round (170–197°/tick flips at catch and release), a two-bone IK eases the bend instead of snapping to the pole, the hands ease onto a catch over 10 ticks, the short reach walks its feet up the wall, climb clips play on a monotone cubic, and a pass keeps trunk, hands, elbows, knees and feet out of the gripped wall. Worst per-tick limb turn 170° → 43–81°; hands and limbs in the wall 16–27 cm → under 2 cm (3 cm resting on a strip when climbing down). The same arm twist remains in bowForm, holster, twoHand and worldFit, which call `reach` on arms too.
- Limbs out of the world (src/worldFit.ts): after the animator, nearby solids push hand, elbow, knee and foot spheres out with two-bone IK, a free hand braces flat on a wall it runs into, and the whole figure backs off a face (up to 0.45 m) when the head or trunk would pass it. Off in climbing, swimming, riding, blinking and takedowns. Worst depth across 30 scripted scenes 55 cm → about 1 cm, except 1–4 frames at the start of a sword sheathe beside a wall (5–11 cm). Weapons themselves still clip walls. NPCs are not fitted (feet can sink into stair risers). Cost 4 µs in the open, 30–100 µs against a wall.
- Two-handed sword (src/twoHand.ts, src/moves/sword.ts, src/moves/parry.ts): the off hand holds the grip 10.5 cm below the right on the chop finisher, cleave, plunge, block and parry, and the two new heavies. H standing or walking is an overhead strike (2.6× damage, hit at 0.45 s); H in the combo window is the cleave; H at 4 m/s or more is a planted 360° spin strike (four blows, each target hit once). New sword guard `blockSword`. The humanoid budget is now 1408 KiB for the new clips.
- Assassinations (src/takedown*.ts, src/moves/takedown.ts, stealth.ts, patrol.ts): J (rebindable) behind an unaware target within 2.15 m and the back 57° cone, not sprinting: the player eases in and both play a paired move. Dagger: mouth covered, blade to the neck; sword: run through the back; fists and bow: rear choke and twist. Ambush from cover and aerial from above are paired too; ledge pulls stay quick. Townsfolk are knocked out, never killed (sleeper hold, or a pommel blow with a blade), which still counts as harming them. Witnesses build awareness by the AI's own vision rules; bodies stay and alert whoever finds them. No direct XP (kills give none); takedowns count for mission objectives.

Not checked in play by a person.

# Wall-walk mantle, stand before the storey jump, fitted sheaths and baldric, steeper bow

- Mantle (src/traversal.ts, src/clips.ts `mantleUp`, 132 ticks, was 102): from the hang the feet walk up the wall face (step 1 low at 0.12, step 2 higher at 0.25, soles to the wall, pinned while loaded), the hips move 10–30 cm out from the wall on near-straight arms, the third step puts a foot on the top at 0.44, then the slow push, the other foot follows. The side hip swing is gone.
- Step up a storey (src/moves/climb.ts `stepUp`, 168 ticks, was 96): two wall steps, a foot onto the strip, the push, both feet on the strip from 0.62 (ball of the foot on a 12 cm strip, heel over the edge), a crouch, then both feet spring off and the hands catch the next hold. Holds under 2 m apart (`storeyGap`) use a quick reach instead. Reach and stamina are unchanged. A seam hold (a box flush under another) is treated as a strip, so the feet stand 12 cm out in the air there.
- Sheaths (src/surface.ts, src/holster.ts `fitSheaths`, src/baldric.ts): each figure's skinned surface is built at load, the sword scabbard is laid along the back at the flattest lean (27–33°) and pinned to the skin, and a 3.4 cm baldric runs from the scabbard over the right shoulder, across the chest to the left waist and back, skinned with the body's weights. The dagger hangs upright on the right hip (tilted 12°, tip back) from a belt hanger. While a blade is sheathed the arms swing a little wider to pass it. Median gaps 1–3.5 cm; the worst is 7 cm over the lumbar hollow of the female models, where a straight scabbard cannot follow. The forearms brush the dagger hilt on 1–2 frames of the run cycle.
- Worn bow (src/sling.ts `slungBow`): 27° from vertical (was 36.5°), the upper limb 4–5 cm beside the hood on the rangers.

Not checked in play by a person.

# Literature run curves, slow foot-mantle climb, hands on the ledge, weapons worn while running, pauldron weights

- Run (src/locomotion.ts): jog, run and sprint now follow published joint curves through the whole stride (Mann & Hagy 1980; Novacheck 1998; Heiderscheit 2011; Schache 2011; Dorn 2012; Miyashiro 2019; Clark 2020; table above `gaits`): stance share, touchdown thigh/knee/shank, stance knee yield, toe-off extension, thigh-lift and knee-fold peaks and timing. Thigh RMS against the reference fell from 14–16° to 3–7°, knee from 8–14° to 4–8°; foot slip fell about 30%. Stance dorsiflexion (34–37°) is still above the 20–30° band.
- Climb (src/traversal.ts, src/moves/climb.ts, src/clips.ts): the step up a storey takes 96 ticks (was 63) and pulling over the top is a 102-tick foot mantle (was 48): pull up, hips swing 0.13 m aside while the knee comes up and out, foot set flat on the ledge, a slow push in the middle, other leg steps up. The sim path carries the same sway. Climb-down is unchanged.
- Hands on the ledge (src/characterMotion.ts `ledgeHand`, src/skeleton.ts `handShape`): the hand is placed by its own knuckles against the hold's corner, fingers over the lip when hanging, rolling to a palm press as the shoulders rise. Nearest hand vertex to the corner is 0.2–0.3 cm hanging (was about 3 cm, fingertips 16 cm above). The peasant mesh has no vertices on its hand bones, so its fingers cannot curl.
- Weapons worn (src/sling.ts, src/holster.ts, src/moves/sling.ts): the bow is worn across the body, string across the chest and the head and left arm through it. Sword in a scabbard across the back (hilt behind the right shoulder; the hip did not clear the arm on every figure with a 1.15 m blade), dagger across the small of the back. Running sheathes them, stopping draws them; presses while sheathed are kept, a guard press draws faster, and a blade stays drawn within 15 m of a live foe (`foeNear` in combat.ts) so sprint attacks are not delayed. New sounds: `sword.draw` (shing), `dagger.draw`, `sword.sheathe`, `dagger.sheathe`.
- Pauldrons (tools/asset-pipeline/characters.ts): the ranger pauldrons were weighted 100% to the upper arm while the tunic beneath follows the chest, so the plate lifted off the shoulder. They now take blended weights of the nearest tunic and skin. Full-draw gap 4.3 → 0.9 cm (male), 1.6 → 0.6 cm (female); with the arm overhead the plate squashes a little.

Not checked in play by a person. The sword-on-back and dagger placements were choices against the hip; the 15 m "blade stays drawn" rule is new behaviour.

# Bow draw form, bow slung on the back, lower run knees, black blink, quieter steps

- Pack animations: none of the downloaded packs has a bow draw (KayKit has crossbow aims on chibi proportions). The only Quaternius locomotion clip, the legacy Jog_Fwd_Loop, is a static pose (all keys identical). KayKit's Running_A/B/C were used only as reference thigh angles (56–60°).
- Bow draw (src/bowForm.ts, src/moves/bow.ts): the archer turns side-on (about 60° at full draw), bow arm out along the arrow, string hand at the jaw with the elbow behind and level. The aim pitch now bends the upper body from the waist instead of each arm about the chest, and arm IK puts the string fingers on the nock, so the arrow sits on the string. Measured against each skinned mesh (tests/unit/bodyVolume.ts, bowForm.test.ts: 5 figures, 35 phases, 5 pitches): forearms, hands and arrow went 9–29 cm into the torso before, at most 2.5 cm now (4.5 cm skin fold at the peasant's armpit, the same as arms held straight out).
- Bow on the back (src/sling.ts, src/moves/sling.ts): with the bow equipped, running at 4.5 m/s or more for 0.2 s slings it diagonally across the back (0.3 s motion over the right shoulder) and the arms swing freely; below 3.5 m/s for 8 ticks, or aiming or pressing attack, brings it back (0.27 s). Presses during the unsling are kept (hold draws, a tap shoots via the queued window). NPC archers never run fast enough to sling.
- Run (src/locomotion.ts): a new swing point keeps the folded foot low as it passes under the body, and imported rigs with a short thigh are refitted to the reference angles. Peak thigh lift: jog 68→49°, run 73→58°, sprint 87→70° (rangerf run was 82°).
- Blink mist is black: the arrival streaks, core, burst, ring, wisps and flecks are dark and alpha blended (additive blending cannot show black).
- Footsteps about 25% quieter for the player (sprint 0.72, run 0.45, walk 0.34, sneak 0.22) and NPCs (0.42).

Not checked in play by a person. Aiming steeply down (66°) bends the archer far forward and the bow's lower limb reaches the shins. The bow-bash pose is better but not covered by the clip test. NPC archers have the new stance without the string-hand fitting. The bow passes close behind the hood for a frame or two while slinging.

# Bow and arrow sounds

- Drawing: a glove rub and first creak on draw, then creak grains every 5 ticks whose pitch and level rise with draw progress, a faint strain at full draw, a wavering creak while trembling, and a falling creak when a draw is let down without a shot.
- Release: a string snap, limb thump and beating string thrum with a fletching whoosh, heavier and lower for a full draw. The quiver rattle follows as the next arrow comes out, then a nock click.
- Arrows: a flyby whoosh with a falling pitch when an arrow passes within 3 m of the player, and impacts by material (src/sound.ts `arrowMaterial`, reusing the melee `materialOf`): flesh, cloth, leather, mail, plate (a ricochet glance when off-centre or steep), wood and shields (thock plus a shaft "boing"), straw, stone (the shaft snaps), earth, metal, water (a plop) and glass. An enemy arrow at the player gets a flyby from the archer's side and a close thunk, or a glance or wood knock when blocked.

Not heard by anyone: all melee and bow sounds were checked by offline renders (WAVs in tests/scratch/sfx and tests/scratch/sfx-bow, git-ignored) and unit tests, not in the browser. The draw creak is deliberately quiet and may need raising. Enemy arrows hit instantly, so their flyby is synthesised just before the hit; archers never miss.

# Melee impact sounds

- A melee blow that lands is heard at the point it struck, chosen by what struck it (fist, kick, sword or dagger, from the move's limb and the weapon) and what it struck (src/impacts.ts `materialOf`): Guard mail, Elite plate, Archer leather, man-at-arms gambeson, townsfolk cloth, the hero leather, training dummies and archery butts straw, barrels wood, the glass pane glass, built pieces wood, stone or metal. A man-at-arms takes a blow from within 60 degrees in front on his shield unless he is winding up or reeling. Enemies do not block in the game, so the shield only changes the sound, not the damage.
- Sounds (all generated, 30 recipes in impacts.ts): punches a glove slap over a thud (drier on leather, a crunch for hooks, uppercuts, haymakers and hammer fists); kicks a deeper boot thump, heavier for spinning, flying, axe and side kicks; fists and boots on mail or plate a dull, quieter knock; a kick on a shield or a barrel a wooden boom. Blades: a thwack and wet tear on cloth and flesh, a snap on leather, a rattle of rings on mail, a bright clang with a decaying inharmonic ring on plate, a thock and splinter crack on a shield, a soft thump and rustle on straw, and wood, stone and metal versions. Each layer of each sound moves its pitch by its own random amount every play (the per-layer `vary`), on top of the usual detune.
- The plain "hit" no longer plays under a melee blow (`quiet` on `damage`); kills still sound. The moves' old `impact: "punch"` and `"stab"`, which played at the player, are gone; the plunge keeps its slam.
- Guard: a parry with the sword is a brighter, longer clang with a scrape; a block is a duller, shorter steel-on-steel; the dagger has lighter versions of both; fists keep the forearm slap and block. Against a dummy's straw arm a blade sounds straw. A riposte starts with a rising schwing. A patrol sword that gets through adds a cut on the hero's jerkin to the hurt sound.
- Swings: the dagger's light moves whip, fists puff, kicks rush lower; the sword's swishes are unchanged.
- Tests: tests/unit/impacts.test.ts (the material table, the choice of sound for every blow on every material, guards, swings, and every recipe rendered offline by tools/render.ts: audible, bounded, dying away, a parry rings longer and brighter than a block, plate longer than mail, a kick deeper than a punch). To listen: `node --experimental-transform-types --import ./tools/asset-pipeline/resolve.mjs tools/sfx.ts` writes WAVs (each sound three times) to tests/scratch/sfx/, or open /tools/sounds.html on the dev server.

Not checked by ear: the levels against the rest of the mix in play, the shield sound in a real fight.

# Blink burst, foot-placed gaits, roof feet, smooth flying kick and air kick

- Blink: at the arrival point, streaks and mist rush inward for 0.12 s around a growing core, then a flash, an expanding ring and outward wisps; the figure grows back from a thin streak with a slight overshoot (src/blinkLook.ts, effects.ts). The vanish point gets a small inward burst only when the camera is over 3 m from it, because the camera jumps to the destination. The blink sound is an inward rush then a burst. Gameplay is unchanged.
- Gaits (src/locomotion.ts): walk, a new jog, run and sprint are built from foot placement for each model's own legs: pinned heel-to-toe stance, swing through heel recovery and knee drive, flight phase at jog and faster, counter-rotating pelvis and chest, arms against the opposite leg, lean rising with speed. Stance sliding fell from 0.4–1.2 m/s to under 0.1 m/s. The fallback humanoid.glb budget is now 1152 KiB for the denser keys.
- Roof feet: drawn-only boxes over walkable tops (gilt tower caps 15 cm proud, stall stripes, skywalk and yard strips) now sit at most 4 mm above them (`skin` in world.ts), and a capsule resting on a roof corner is drawn up onto the edge. tests/unit/roofs.test.ts checks about 330 roofs and their edges.
- Flying kick: the last stride plants and springs, one take-off impulse, a ballistic arc with no facing snap, and a landing on a running stride. A melee attack in the air at 4.5 m/s or faster (without C) is now a mid-air kick that keeps the jump's speed and arc; slower, or with C held, it is the hammer fist, drop stab or plunge, which now shed speed over several ticks.

Not checked in play: how the blink sounds, the gait transitions into slide, roll, vault and climb, kicking off roofs. The flying kick always springs off the left foot.

# Imported CC0 kits: integration

The three sections below landed together: Quaternius characters and outfits on our rig, house fronts from the Medieval Village MegaKit, and props from the Fantasy Props MegaKit, the village kit and KayKit. Raw downloads live in vendor/ (git-ignored); only converted models and downscaled textures are committed, and every one is listed with its source in docs/ASSET_LICENSES.md.

- Build fix: OneDrive turned node_modules into cloud-file reparse points (tag 0x9000e01a), and Rolldown could no longer resolve `@babylonjs/core` through them, although Node could. vite.config.ts now sets `resolve.preserveSymlinks: true`; nothing in the project is a real symlink.
- Checked together: typecheck, lint, 473 unit tests, asset check, hosted e2e twice and standalone e2e, all passing.
- Size: assets total about 9 MB; the single-file Crosswind.html is 23.7 MB (14.8 MB before the characters).

Not done: patrol figures are about 20k vertices each (not decimated); some old flat-coloured pieces with no kit counterpart (stall roofs, canopies) still stand out; wall lights placed by the dressing can overlap the new kit windows; climbing against the new fronts and rain were not checked in play.

# House fronts from the Medieval Village MegaKit (Quaternius, CC0)

- Houses are faced with real modules from Quaternius's Medieval Village MegaKit instead of the procedural texture and timber boxes: stone or plastered ground storeys with doors and arched or square windows, timber-braced or plain plaster above, glazed windows with open or closed shutters, and oak corner posts. Each house picks its look from a hash, so it is the same every load; plaster takes a limewash of the house's colour. Doors go only where the old door logic finds a clear street, and only in storeys tall enough (2.75 m) to walk through.
- Import: `npm run assets:village` (tools/asset-pipeline/village.ts) reads the download under vendor/ and writes assets/models/village/kit.glb (27 modules, 282 KB) and nine JPEG textures (543 KB: plaster, wood trim and uneven stone at 1024 px colour, 256-512 px normal and packed occlusion-roughness). `npm run assets` lists them in the manifest as building.village. The kit's normals come from its OpenGL ("Godot-Unity") maps; brick and rock trim fold into the stone set, so there are four materials (plaster, wood, stone, glass).
- Layout (src/facades.ts): whole 2 m bays along each face, stretched to fit, and modules scaled from 3.12 m to the storey spacing. Each module stands 15 mm proud of the box; depth beyond that is compressed into 0.12 m, and into 0.05 m in the grip band at every ledge and roof edge. Geometry is cut at the band edges first, so the limit holds across every triangle, and cut away where it would enter a neighbouring solid. What lies behind the box face is dropped, and the kit's many-paned glazing is drawn as one pane behind the frame's glazing bars. tests/unit/facades.test.ts checks every transformed vertex and triangle of the yard and city against the relief, grip band, roof, foot, clash and walkable-top limits. Collision, holds and navigation are unchanged.
- Drawing (src/village.ts): walls, glazing and posts merge into one mesh per material per chunk; window frames, shutters and doors are built per house only within 60 m of the camera. Only timber casts shadows. Window glass glows after dark. If the kit or a texture fails to load, the procedural fronts are drawn as before.
- Measured on the Intel iGPU at 1280 x 720, production builds of the same tree with the kit off and on (mean of the quietest 100-frame window): high city 16.6 / 16.7 ms (439 / 439 calls), high yard 14.6 / 14.0 ms, low city 8.8 / 8.6 ms, low yard 7.7 / 7.7 ms; medium and ultra within run-to-run noise. Load to the menu is about 0.2 s longer. Making a chunk's fronts takes a few milliseconds a house when it streams in.

Not delivered: jetties, balconies and pitched roofs (relief and walkable-roof limits rule them out); deep reveals (windows sit nearly flush, since the box face is behind them). Shutters and frames drop out beyond 60 m. Not checked: climbing animation against the new fronts in play, rain on the new materials, other GPUs.

# Imported props (Quaternius and KayKit, CC0)

- Props come from CC0 kits where one fits: Quaternius's Fantasy Props MegaKit first, then the Medieval Village MegaKit, and Kay Lousberg's KayKit only for what Quaternius lacks (the wheelbarrow). `npm run assets:kits` (tools/asset-pipeline/kits.ts; add `-- --textures` to rebuild the textures) imports them from vendor/ into assets/models/props/*.glb and assets/models/props/textures/; the outputs are committed and `npm run assets` lists and checks them without the downloads. Credits are in docs/ASSET_LICENSES.md.
- Gameplay props, each fitted exactly to its unchanged collision box: the pushable crate, the powder barrel, the training dummies (the old box arms are gone; the whole dummy rocks back on a wind-up and lurches as it strikes, beside the unchanged gold signal and health bar) and the supply chest's base and lid (the lid still goes once the chest is emptied).
- Town dressing redrawn: barrels (some heaped with apples), sacks, crate stacks (village crates), the handcart, fences, wall torches and lanterns, market stalls and stall carts (their canopies dyed madder, woad or ochre), and the smith's corner (workbench and anvil on a log). New kinds, laid out by a later pass with its own random stream and the same rules: banner brackets on tall walls with a waving swallow-tailed or pointed cloth in the three dyes, ivy, trestle tables with mugs, a bottle and a candlestick (and a bench drawn up), stools, chests, barrel racks, apple crates, buckets and wheelbarrows; produce, stools and buckets beside stalls; weapon stands, a whetstone and a chest in the yard. Hay, wells, braziers and banner poles stay procedural.
- All the Quaternius trim sheets (furniture, metal, cloth, props, village wood) are packed into one 1024 x 2560 atlas (colour, normal and occlusion-roughness-metal JPEGs, about 1 MB together) plus a small ivy PNG; texture coordinates are moved into each sheet's band at import. In the baked dressing each 64 m square adds one atlas mesh and one ivy mesh to its two palette meshes. Heavily repeated models are simplified at import (Babylon's quadric simplification, headless) to 400-1,200 triangles. Imported props have a 160 KB budget (64 KB for generated ones).
- Measured on the dev server, high preset, hour 10: city 17.1 ms / 448 draw calls before, 17.8 ms / 489 after; yard 14.8 ms / 493 before, 15.2 ms / 509 after.

Not checked: rain; low and ultra presets; the hosted e2e, because `vite build` could not resolve the @babylonjs packages on this machine at the time (node_modules had become OneDrive placeholders). Some wall pieces still sit over the new facade windows, which the dressing's window test cannot see.

# Imported characters (Quaternius, CC0)

- Every figure now wears an imported model: the hero the male ranger (hood up), the archer the female ranger, the watch, man-at-arms and elite the male ranger without its hood, its green cloth re-dyed woad, madder and ochre (src/clothTint.ts) under a kettle helm, nasal helm or crested sallet (src/armour.ts), the man-at-arms with his round shield; townsfolk the male and female peasants in five hair, beard and hair-colour variations. `?figure=procedural` brings back the procedural figures, which also stand in for any model that fails to load. The status panel reports `ASSETS ... / 4 figures`.
- Sources: Universal Base Characters (head, eyes, brows, hair) and Modular Character Outfits - Fantasy (outfits), both CC0 1.0 by Quaternius. The raw downloads stay under vendor/ (not committed). `npm run assets:characters` (tools/asset-pipeline/characters.ts) imports them into assets/models/characters/{ranger,rangerf,peasant,peasantf}.glb plus shared JPEG textures in textures/ (ranger and peasant sheets are shared by both sexes); those outputs are committed, and `npm run assets` lists and checks them (tools/asset-pipeline/imported.ts) without the downloads.
- Retargeting is done once, at import. The 65-bone source rig is folded onto the game's 17 bones plus 30 finger bones. The game rig for a model (src/characterRig.ts `modelRig`) takes its joints from the model, so the IK, the grips and the weapon hand use the model's own limbs and nothing is stretched; limb segments hang straight down at rest as the IK expects. Each bone's inverse bind matrix carries the turn from the source T-pose to the game's rest pose (arms down, palms in, thumbs forward, legs straight), so the game's pose quaternions play unchanged. Vertices transfer from other files' bind poses (heads, hair) with linear skinning. Patrol heights scale the model uniformly.
- Fingers curl relaxed, close round a held weapon and grip a handhold (`grip(left, right)`).
- Tests: tests/unit/characterModel.test.ts checks that every joint of the skinned mesh lands where `solve()` puts it for all clips and random poses at three heights, that Babylon's skinning matrices agree, and that the rest pose hangs the arms; climbing.test.ts hangs the ranger rig from a ledge; assets.test.ts covers the manifest entries and textures.
- Sizes: models 3.9 MB, textures 1.7 MB; Crosswind.html grew from 14.8 MB to 21.9 MB.

Not done: no decimation (the rangers are 20k vertices), no cloth simulation (the tunic follows the thighs), fingers are not posed per handhold, the female figures use the male clips. Not checked: night, rain, low preset.

# Medieval characters and weapons (procedural)

- Figures (src/figure.ts) are lofted shapes on the same 17-bone rig: shaped torso, limbs, hands, boots, a head with a simple face, skirts blended to the thighs, and optional hood, cloak, coif, hats, pauldrons and quiver. Outfits: hero (green hooded cloak lined madder, leather jerkin), Guard (mail, woad tabard, kettle helm), Melee (gambeson, madder tabard, nasal helm, round shield), Elite (plate, ochre surcoat, sallet), Archer (green hood, quiver), and three townsfolk outfits replacing the teal civilian. Role colours in patrol.ts (hit boxes, bars, minimap) are unchanged.
- Character shading (src/characterShading.ts, plugin in src/character.ts): per-vertex surface ids give skin, linen weave, wool, leather grain, mail rings, scratched plate, hair, straw and wood, patterned in rest-pose space so they stick to the body; metal is lifted so it reads at night and on low.
- Weapons (tools/asset-pipeline/weapons.ts): arming sword, rondel dagger, yew longbow, round shield, arrows with bodkin heads and fletching, and a smoother bomb, with grips, reach and tip positions unchanged. Guards and Elites now carry swords (visual only). Arrows in flight are drawn as arrows rather than glowing lines, so incoming arrows are harder to spot.

Not checked in play: cloth clips through raised arms and kicked legs (no cloth simulation); straw and hair shading barely seen; rain.

# Medieval polish: sky, wood, colours and performance

- Sky streaks: the cloud noise hash in src/sky.ts used large multipliers that the GPU rounded differently at each lattice corner, giving hard seams that crossed as pale wedges. It now uses a small-multiplier hash; the clouds are seamless at every hour on high and ultra.
- Wood: oak and plank albedos are brighter, untextured brown models are lifted to a minimum brightness, and shade gets more sky light (environment intensity 0.85, diffuse level 1.35), so timber reads brown in shade without washing out sunlit stone.
- Colours: the old sci-fi palette is gone from every practice area. Teal bridges, balconies and ferry decks are planks, awnings and pennants woad blue, the orange parkour pieces red lead, the mint landing pads verdigris canvas, weapon pads a woad rug, and the blue-grey cast on stone and timber is removed. No box moved.

Not changed: characters, including the bright teal civilians, and HUD or minimap colours. Night and rain were not checked with the new colours.

# Performance polish

Measured on the Intel iGPU at 1280 × 720 against a build of the same tree without these changes: production builds, mean frame time over the quietest of four 100-frame windows, hour 10, standing at the start of each area (scripts in tests/scratch, not committed).

| preset | city before | city after | yard before | yard after | draw calls (city) |
| --- | --- | --- | --- | --- | --- |
| low | 8.2 ms | 8.2 ms | 8.3 ms | 7.3 ms | 324 → 259 |
| medium | 12.1 ms | 11.0 ms | 11.0 ms | 9.8 ms | 655 → 400 |
| high | 18.0 ms | 15.0 ms | 16.2 ms | 13.6 ms | 1054 → 451 |
| ultra | 23.7 ms | 19.7 ms | 22.9 ms | 17.3 ms | 1981 → 524 |

Load to the menu went from about 4.0 s to 2.5 s.

- Shadow casters are culled per pass (src/shadowCulling.ts). A caster is drawn into a shadow map only if its shadow, swept along the light to the ground, can reach the camera's view. In a cascade it must also fall inside that cascade and cover at least a texel. Before, every caster within reach was drawn into every cascade, whichever way the camera looked.
- Merged geometry shares one material per surface (`materials.blend`). The colour's albedo tint goes into the vertex colours, which the shader multiplies in the same way, so boxes and architecture of every colour on one surface draw together. Limewashed house fronts keep their own material. Solid boxes and decoration in a chunk now merge into the same meshes; physics is still built from the solid ones only.
- Loaded models are instanced rather than cloned, so all copies of a prop part draw in one call.
- The light shafts' mask pass (ultra) draws nothing while the shafts are faded out.
- Procedural textures are made by up to eight workers while the page loads (src/surfaces.ts, src/surfaceWorker.ts, recipes in src/surfaceRecipes.ts). If workers cannot start, they are made on the main thread as before. The worker is inlined, so the single-file edition uses it too.
- Changing graphics preset marks materials dirty once rather than once per setting.
- Bow: a press of up to 6 ticks is a plain snap shot. A click that happened to span a frame used to add a tick or two of draw and a point of damage, so the hosted e2e's range hits ("45 HP", "37 HP") depended on frame timing.

Not checked: other GPUs, sprinting through the city (chunk streaming hitches were not measured), night and rain views. The figures move by a millisecond or so between runs on this machine.

# Medieval look

The town and its surroundings are redressed as a medieval landscape. Gameplay geometry, collision, holds and routes are unchanged; everything added is render-only and generated in code (no downloaded assets).

- Surfaces (src/textures.ts, src/materials.ts): procedural 512² PBR sets for cobbles, flagstones, packed earth, turf, ashlar, rubble, keep stone, oak, planks, painted wood, roof tiles, iron, canvas, leaves and leaded glass. House fronts are a stone ground storey with limewashed plaster above, tiled in whole 3 m storeys. A palette and shape mapping (`surfaceFor`, `finishOf`) picks the material and keeps gameplay colours saturated. Textures now repeat (they were clamped before). Relief mapping on high/ultra.
- Architecture (src/architecture.ts, src/architectureVisuals.ts): timber framing, windows with shutters, doors, quoins and plinths on houses; arrow slits and corbels on the towers; stone arches on both gates; buttresses, parapet and merlons on the town walls. Tested to stay within 0.12 m of faces, clear of every grip band and off walkable tops.
- Lighting (src/sky.ts, src/atmosphere.ts, src/daylight.ts): procedural sky with clouds, sun, moon and stars following the hour and weather; image-based lighting from a sky capture; exponential height fog with sun inscattering; view distance 700 m; cascaded shadows, SSAO, bloom, colour grading and ACES on high/ultra, light shafts on ultra.
- Nature (src/nature.ts, src/natureVisuals.ts): terrain out to 2.7 km with fields, hills, forest and snowy mountains, a river, a castle on a crag and a windmill; about 6,000 instanced swaying trees outside the walls; grass clumps with two detail levels, wildflowers, shrubs, moss and ivy inside; clearer pool water.
- Props (asset pipeline, src/dressing.ts, src/dressingVisuals.ts): crates, kegs, chests, harvest piles, platforms and the cell re-skinned; straw training dummies and archery butts; patrol kit; about 1,400 walk-through dressing pieces (stalls, carts, wells, hay, banners, torches, lanterns, braziers) kept off routes, spawns and objectives; waving cloth and flame particles. Real torch point lights are off for stability.
- Bow fix: a release made while the next arrow was still nocking used to be dropped silently; it now looses as soon as the bow is ready (within 0.75 s).

What this does not deliver: it is not photoreal; procedural textures and low-poly models stand in for scanned assets. Start-up is a few seconds longer (texture generation is about 3 s). On the Intel iGPU used for testing, high ran about 26–36 ms a frame and ultra up to about 59 ms, measured with other browsers loading the GPU; low is 7–13 ms. Not checked: other GPUs, phones, WebGPU, rain on the new materials. Known flaws seen in screenshots: faint diagonal streaks in the sky in one wide view, and some old teal beams and bridges that still look out of place.

# Right-click removal and side flying kick

- In build mode right mouse (the aim key, following a rebind) removes the highlighted piece through the same path as Delete: one removal per click, two clicks for a piece holding others up, the same refusal notices. It no longer leaves build mode; Z does. Outside build mode right mouse still aims, blocks and draws.
- The flying kick is a side flying kick for all three weapons: it turns side-on in the air (hips about 85–88°), chambers the knee to the chest, shoots the leg out heel first and lands the hit at full extension at the top of the jump (hit tick 14, 12 ticks before touchdown), then folds back and turns square to land. Timing, damage and stamina are otherwise unchanged.

What this does not deliver: neither change was watched in play. The e2e covers right-click removal and that a held right button does not repeat, but not the two-click confirm by right mouse. The kick was checked as joint positions in tests; on the way down the kicking foot swings out about 0.5 m to the side, which may need a look.

# Foot-plant climbing, kicks, flying kick, low flips and bow hold

- Climbing up is a step: one knee lifts and plants the foot on the held ledge, the leg drives the body up, the opposite hand catches the next ledge and the other follows (63 ticks). The stepping leg alternates. Climbing down crouches, reaches one leg down onto the lower ledge, sinks and the hands catch it (60 ticks). Holds under 2 m apart, such as build stacks, take a shorter move with no foot plant. A brief hands-free moment is unavoidable with 3 m storeys.
- Kicks are shared across weapons in src/moves/kicks.ts: leg kick, push kick, side kick, axe kick, front kick, roundhouse and a 360° spinning hook kick that hits both sides. Fists work them into the combo and heavy chain; the heavy straight after any weapon's finisher is a link kick. Standing kicks keep the support foot planted.
- Attacking at a sprint with fists, dagger or sword is a flying kick, replacing the superman punch, lunging stab and sword lunge. The sword's sprint attack is weaker than the old lunge (about 30 against 42).
- The automatic front flip now happens only off drops of 1.8–4.2 m, timed to end just before landing. Higher drops fall plainly. No code path refused a blink during the flip (928 of 928 simulated presses off city roofs blinked); the one real refusal was a sprint dive roll or roll carried off an edge, and a blink now cuts those short. A blink still needs 15 stamina, which about 3.4 s of sprinting uses up.
- Bow: holding left mouse draws and releasing looses, with power from the draw time. A tap is the snap shot, a held press never fires, and a bash on press still applies at close range. Right mouse still draws and a click then looses.

What this does not deliver: none of it was watched in play. The preview pane ignored synthetic movement keys, so the climb, kicks and flying kick were checked only as joint positions in tests. The flying kick's landing is keyed for flat ground.

# Parkour, climbing leap, melee movesets, archery and parry

- F in the air after a run or sprint jump flips forward. It shares the one flip per airtime with the automatic flip off high edges, does not change the path, and a flip still turning at touchdown lands into a roll.
- Ctrl is a new rebindable action, Dive prone. At a run or sprint it hops forward, lands on the chest, skids and lies flat. Prone crawls at 1.2 m/s, is 0.5 m tall, and patrols see it at 0.4 of their normal range (crouching is 0.62). Space, C or Ctrl gets up, into a crouch under a low ceiling. Below a run Ctrl crouches as before. C at a sprint still slides. Saved bindings that already use Ctrl move the new action to a free key.
- Climbing up between ledges is a leap: the climber loads against the wall, springs off with both feet, flies up with arms reaching, catches the next ledge with the leading hand then the other, overshoots a little and settles. It takes 0.85 s and the leading hand alternates.
- Fists, dagger and sword each have a move set on a shared system in src/combat.ts: a four-hit combo, alternating heavies, a running attack with a lunge and an air attack, with blows landing on their hit tick rather than at the click. Fists jab, cross, hook and alternate an uppercut with a roundhouse kick. The dagger stabs and slashes faster with less reach. The sword slashes diagonally (alternating with a rising forehand), backhands, sweeps and chops, cleaves on H, lunges at a sprint and plunges from the air on landing. Damage per second stays within 4% of before. Clips that own the legs step into each blow.
- The bow draws over 0.75 s when right mouse is held: up to 1.6 times the damage, faster and further. A click without aiming is still the quick shot, or a bash when someone is within 1.8 m. It has its own draw, hold, release, quick, running, air, nock and bash clips, and an arrow and bent string on the bow while drawn. Damage to built pieces is unchanged.
- Parry: the first 12 ticks of guard with a melee weapon deflect a melee hit with no damage, stagger the attacker for 0.8 s with a clang and sparks, and give 0.6 s in which the next light attack does double damage with a riposte clip. A guard that parries nothing locks parrying out for 0.4 s. Held guard is a block as before. Arrows are blocked, never parried. Each melee weapon has its own parry and riposte.
- New clips live in src/moves, one file per family, merged into the clip table.

What this does not deliver: the poses were fitted numerically and checked by hand, foot and blade positions in tests. In the preview pane only a sword windup and the following swing were looked at; the other moves, the leap, the dive and prone, the bow string and the parry have not been watched in play. The prone body still collides as an upright capsule, so it can poke into walls it lies beside.

TypeScript, lint and 396 automated tests passed, including new tests for the air flip, dive and prone, the leap, each melee move set, archery and parry. Chrome ran the local production suite and the standalone file.

# Guns out, crafted bombs in

- The pistol and rifle are gone, with their rounds, models, sounds, poses, reload key (T) and upgrade ranks. The weapons are fists, sword, dagger and bow, on keys 1 to 4. The bow still nocks its own arrows; the HUD says Nocking while it does. Quick hands now nocks 20% faster.
- Ranged guards are archers: they draw a bow for 0.8 s (gold bar over the head), loose an arrow drawn as a short shaft flying at you, then rest 1.6 s (was 1.4 s). Damage and range are as before, and an arrow that meets built cover damages it. They carry a bow.
- Grenades are now bombs: a black iron ball with a short fuse that sparks, glows and hisses. K lights and throws it in the same arc; it bounces off what it hits, rolls a little and goes off 3 s after leaving the hand with the old blast (90 at the centre, 4 m, three times against built pieces).
- Bombs are only crafted: charcoal from wood, fuses from wood and saltpetre, black powder from 3 saltpetre, 1 sulfur and 1 charcoal, then a bomb from powder, 2 metal and a fuse. New saltpetre and sulfur piles stand at the end of the yard harvest row and in the city; chests that held rounds or grenades now hold saltpetre, sulfur, arrows, or (the vault) black powder and fuses. The combat range starts with the bow, 12 arrows and three bombs; the construction yard with three bombs; the patrol district and the city with the bow and 15 arrows.
- Save version 7 migrates older saves: guns and their rounds dropped, a gun in hand becomes fists, grenades become bombs, every item id is renumbered, and the grenade key moves to the bomb.
- Particles lived and drifted about sixteen times longer than intended because the game renders outside Babylon's own loop; they now step by real frame time. Dust, smoke, sparks and blink mist are therefore shorter than before.

What this does not deliver: the archer's bow, its flying arrow and the bomb's bounce were only glimpsed in still screenshots, not watched in play. The fuse hiss was not listened to.

# Play-testing fixes, fourth round

- A caught ledge stays held with no keys down. Before, E had to stay held and hanging drained stamina, dropping the player after about 12 s. Letting go is now C, S at the lowest ledge, Space to jump away, or running out of stamina on moves. E is still held for wall runs, blank-wall grips and swings.
- Shimmying is hand over hand: each 0.5 m step takes 0.5 s, the leading hand lets go and re-grips first, the body slides, then the trailing hand follows. Only one hand is ever off the ledge. Holding A or D chains steps.
- Leaving a ledge 4.5 m or more above the ground below on foot plays a forward flip. It is only drawn: the path is the same with or without it, and a blink cuts it short. Ledge drops, gap jumps between tall roofs and rides do not flip.
- Sprint and F is a dive roll: a small hop, the body tucks and rolls through the air and onto the ground, keeping speed, then back to the sprint. F without sprinting is the old roll.
- Landing from about 2.5 to 8 m while moving rolls automatically, with half the fall damage, and runs on. Falls above that still do full damage and the tallest still kill. Enemies miss during dive and landing rolls as they do during a roll.
- Deleting built pieces worked but most refusals were silent: nothing under the crosshair, a piece highlighted but more than 11 m from the player, or a piece that was not yours. Each now gives a message. The piece Delete would take is tinted red (amber when out of reach), and Backspace also removes. Removing a piece that holds others up asks for a second press, then brings them down; only the removed piece is refunded.
- Built pieces are much harder to destroy. Stone has 2.4 times wood's health and metal 4 times. Bullets and arrows do 0.35 of their damage to pieces, melee 0.25, explosions 3 times. A wood wall takes 25 pistol shots, stone 60, metal 100; a grenade destroys a wood floor or window but no wall. Pieces darken as they weaken, chip dust where hit, crumble with dust, smoke and sound, and what they held up falls. Guards whose shots hit built cover damage it.
- A second game tab opening while the first was still loading threw an error on the menu. It now waits for the menu.

What this does not deliver: none of the new poses (shimmy, flip, dive roll, landing roll) or the destruction dust has been watched in play; they are checked by measured positions in tests. The removal highlight and Backspace removal were seen once in the preview pane.

The standalone-file suite once timed out with the game paused just after closing the pack. Opening the pack releases the mouse, and the browser reports the release later; closing the pack quickly could resume play before that report arrived, and the late report was taken for the player pressing Escape. A release the game asked for, when opening the pack or the developer panel, is now not a pause. Opening and closing the pack 40 times paused once on the old build and 0 times in 80 on the new one; the standalone suite then passed three runs in a row.

TypeScript, lint and 324 automated tests passed, including new tests for holding without keys, hand-over-hand shimmy, flips, dive and landing rolls, removal messages, destruction numbers, collapse and saved health. Chrome ran the local production suite and the standalone file.

# Play-testing fixes, third round

- Without mouse capture the camera now turns with mouse movement, as with a captured mouse, and the crosshair stays in the centre. This replaces the second round's cursor-positioned crosshair and edge turning. If the cursor is parked at the edge it last moved towards, the camera keeps turning slowly. The notice says to click the game to capture the mouse.
- Ground slide: tapping crouch (C, or Ctrl while nothing else uses Ctrl) while sprinting drops into a slide of about 6 m. It starts a little faster than the sprint, slows with friction, can be steered a little, fits under 1.3 m obstacles, goes further downhill, stops at walls and can be jumped out of. It costs 8 stamina, has a half-second cooldown, and has its own pose, dust and scrape sound. While Ctrl is held in play, closing the tab asks first, because browsers never let a page keep Ctrl+W.
- Jumping off a building and blinking, then being sent to the checkpoint, was a fatal fall: a landing above about 10 m kills. Nothing said so, and the respawn reset the blink counter, which the renderer took for a new blink and drew mist at the checkpoint. The renderer now only reacts to a rising count, and a fatal fall says "Fell too far".
- Climbing is now timed moves rather than lifts. After a jump the hands catch the first ledge and the body hangs against the wall. Each move up takes 0.9 s: one leg, alternating, steps up onto the wall, the body pushes up, and the hands re-grip the next ledge one after the other. Holding W chains moves; S climbs down the same way; the last ledge ends in a one-knee pull-up onto the roof. Hands now sit on the ledge actually held instead of floating at the top of the box.
- Every tall wall has ledges in reach. Storey ledges are spread evenly from the ground to the roof, so the first is at most 3 m up (a jump catches up to 4 m) and none is more than 3 m apart. A test checks 1,258 climbing spots on 131 walls in the yard and the city by actually climbing them. Before, 12 walls (the hall arcade and gate piers) had no ledges, and the overhanging hall roof and gate lintels blocked the top; those are now flush.

What this does not deliver: climbing and slide poses were authored by hand and checked by measured hand and foot positions in tests. In the preview pane only the mouse-look camera was checked by eye; the climb and slide have not been watched in play. The climb poses draw the body 0.25 m below the simulated position so the arms are straight, which may show on very low holds. Without mouse capture the cursor can still leave the window and stop the camera turning.

TypeScript, lint and 298 automated tests passed, including new tests for mouse deltas, the slide, the timed climb, and reach on every wall. Chrome ran the local production suite and the standalone file.

# Play-testing fixes, second round

- The glide still started when the jump key stayed held off a building: the take-off press counted as a mid-air press in the same tick. The glide is gone. In its place, pressing Space while already in the air blinks: the player vanishes in a mist and reappears up to five metres ahead, swept so it stops short of walls. It costs 15 stamina and works once per jump. The gadget course's last objective is now a blink.
- Shots, tracers and arrows left from the player's chest. They now leave from the held weapon's muzzle, worked out each frame from the muzzle point in the weapon model, and travel to whatever is under the crosshair.
- Without mouse capture, as in the preview pane, the crosshair now sits on the cursor, and shots, grenades and building aim through it. Resting the cursor near an edge of the screen turns the camera. With the mouse captured nothing changed.
- Walls could not meet at right angles: at a corner their ends overlap by the wall thickness and the builder refused it. Built pieces may now overlap where the shared footprint is no more than a quarter of a metre square, which allows corners, T-junctions and crossings while still refusing a second wall along the same line.

What this does not deliver: the blink has no animation of its own, only the mist and a brief disappearance. The muzzle position comes from the previous drawn frame. Cursor aiming turns the camera only at the screen edges, so looking around is slower than with a captured mouse.

TypeScript, lint and 279 automated tests passed, including new tests for the blink, cursor aim, firing from the muzzle and wall joints. Chrome ran the local production suite and the standalone file. In the preview pane, the crosshair was seen on the cursor, a shot hit the crate under it, and a blink moved the player five metres with mist left behind.

# Play-testing fixes: clicks, glide and climbing

- Clicking did nothing when the mouse was not captured, as in the preview pane: weapons would not fire and build pieces would not place. Babylon cancels pointerdown on the canvas, and browsers then never send the mousedown the game listened for. The game now reads mouse buttons from pointer events, including a second button pressed while another is held. The automated suite had missed it because the mouse was captured there. It now has a test that clicks with capture refused; that test fails on the old code.
- Gliding started whenever the jump key was still held from the take-off. It now needs a second press of Space in mid-air, held.
- Climbing went straight up any wall. It now goes ledge to ledge: every box top is a ledge, and tall buildings have a ledge band at each storey, at most three metres apart, drawn on the building. A ledge must be within 2.5 m of the feet to grab, so higher ones need a jump. W moves up one ledge at a time, S down one, and a blank wall with no ledge within 3.2 m stops the climb. Wall runs still work on blank walls. The debug ledge layer shows every hold.

What this does not deliver: climbing is still holding E, and moves between ledges are a straight lift with the existing climb animation rather than separate reach and jump animations. Only box tops and storey bands are holds: there are no window sills, pipes or other handholds. Ledges sit on storey lines spaced evenly up each building, which do not always line up with the window rows in the texture. Nobody has played the new climbing by hand.

TypeScript, lint and 276 automated tests passed, including new tests for holds, jumping to a first ledge, ledge-to-ledge climbing up and down, blank walls and the glide press. Chrome ran the local production suite and the standalone file. Real clicks placing a wall and firing the pistol were checked in the preview pane.

# Debug tools, developer mode and a bug hunt | Roadmap section 24

## Debug and developer tools

- F3 telemetry, in every build, now also shows physics ticks per frame, movement state, velocity, traversal actions in reach, entity counts, every patrol character's state and alert, and in build mode whether the placement is valid.
- Eight debug drawing layers: physics colliders, raycasts, shape casts, navigation, ledges and climbable surfaces, construction sockets, enemy detection areas and world chunk boundaries.
- A developer panel on F4 with teleport, resource grants, no damage, unlimited stamina, frozen enemies, forced rain, the hour, and subsystem tests. It loads only in development builds or with ?dev in the address. The hosted build keeps it in a separate file that normal play never fetches.

What the roadmap asks for and this does not deliver: shape casts are shown as the camera boom and the player's collision box, not every swept test the controller makes. The ledge layer shows boxes the climbing code would consider, not the exact face it would pick. There is no separate developer-only build; ?dev works in the production build, and changes made with it are saved like any other play.

## Bug hunt

Twelve agents each took one area of the game, read the code and ran their own experiments in an ignored scratch folder: movement, gadgets, water, combat, building, inventory, enemy AI, missions, saving, the interface, audio and tools, and the city and rendering. A verifier for each area then tried to reproduce or refute every finding. 52 findings came back. Verifiers rejected 4 and confirmed 48, which several areas had found twice, leaving 44 distinct bugs. All 44 are fixed:

- Movement: pausing, opening the pack or the developer panel, or losing focus while hanging dropped the player; held movement keys now also come back from key repeat after a pause. Landing on the rounded edge of the soft pad counted as a hard landing. Shimmying or wall running along a row of built walls let go at every seam. Lowering off an edge with S + E did nothing on thin roofs and floors.
- Gadgets: pumping the rope threw the player off at full speed. Taking the rope while carrying the power cell left the cell hanging in mid-air; a dropped cell now settles on whatever is below.
- Water: holding a wall under water stopped the air timer and drowning. The swim flag stuck after climbing out. Shift used stamina while swimming with the cell. The pedestal prompt showed where the lift key would only put the cell down. Drowning now costs whole points.
- Combat: shots, arrows and grenades went backwards when someone stood between the camera and the player. A roll or a hard landing cancelled a reload and left the bow empty. An empty rifle clicked and posted a notice every tick. Range bots struck through walls. A stealth takedown worked while carrying the cell.
- Building: editing refunded the full cost, beating the half refund for removal. An edit could leave pieces floating. Pieces on a crate stayed up after the crate broke or was pushed away. The lift and the vault gate passed through built pieces.
- Inventory: dropping supplies and picking them back up counted as gathering for missions. Healing at 99.6 health used a bandage. The Scavenger perk doubled single-item rewards. Items dropped on a moving platform floated in mid-air.
- Missions and saving: Retry after running out of time resumed a checkpoint with seconds left, so it failed again. Two open tabs overwrote each other's career; the older tab now stops saving and says so. A checkpoint saved below 1 health was dropped on reload.
- Interface: the walk key was unreachable after rebinding was added; walk is now its own action on X. While waiting for a key, clicking a tab or a layout bound the left mouse button. Binding mouse button 4 sent the browser back. The city map line did not show a rebound map key. Heal notices showed long decimals.
- Enemy AI: the Elite froze halfway over a vault or the stairs when the player stood in its way. Two agents could block each other for good. Navigation cached clearance around the gate, the crates and the platforms.
- World: the sky jumped in colour four times a day. A non-numeric ?hour broke the clock and gave enemies unlimited sight. Market stalls in West Arcade stuck through the hall walls. The stealth line said Dusk at dawn. With shadows off, every chunk mesh ever loaded stayed referenced.
- Tools: no-damage mode did not stop a fatal fall. Teleporting to the aim point, and to three named places, put the player inside geometry. Adaptive resolution undid every step instead of one. Footsteps played while standing on the ferry. Paused frames were charged to the first frame after resuming.

What was rejected: hanging ramp and stair pieces off any socket follows the documented socket rule; a storage write slower than four seconds turning saving off is a deliberate fail-safe with a notice; movement bound to a number or arrow key not working in build mode is documented; and a cell put down in mid-air was not a softlock, since it can be lifted again in mid-air. The dropped cell now settles anyway, because of the rope case.

This hunt read the code and ran experiments; it did not play the game by hand, and areas it did not think to probe may still hide bugs. The agents' scratch tests are kept in tests/scratch, which git ignores.

TypeScript, lint and 271 automated tests passed, including 21 new regression tests for the fixes above and tests of the debug shapes and teleport places. Chrome ran the local production suite and the standalone file, which now also cover developer mode. The pause-while-hanging fix was also confirmed in Chrome with the hunting agent's own script.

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

