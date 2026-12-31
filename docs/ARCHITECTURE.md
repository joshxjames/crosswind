# Architecture

src/main.ts owns startup, pause, pointer lock, keyboard state, shutdown and the frame accumulator. Each simulation step consumes 1/60 second. The 150 ms cap discards excess time after a stall. Rendering continues during pause.

src/world.ts defines metre-scale solid boxes, visual details and the avatar separately. Positive Y is up and positive Z is the initial forward direction. src/controller.ts resolves horizontal axes separately, then resolves vertical motion, support and overhead clearance. The vertical capsule uses a circular footprint and rounded cap distances against boxes. Only the ramp has a tilted top. src/camera.ts clips the entire camera boom against expanded oriented boxes. It smooths movement lag, aim, sprint framing and shoulder offsets.

src/babylon.ts builds static Havok aggregates, queries downward support and renders Babylon meshes. Horizontal collision and gravity are handled by the shared kinematic controller. The offline alias swaps this adapter for src/offline.ts with a WebGL 2 vertex buffer and geometric support checks. Neither adapter simulates dynamic bodies.
The ground query uses a reusable Havok PhysicsRaycastResult. Geometric capsule checks handle box edges and approximated inclined surfaces. src/traversal.ts owns grip acquisition, timed actions, interruption and impact preparation. Grip movement is checked in increments of at most 4 cm. Removed targets and blocked paths release the character to normal gravity. Swing velocity determines release motion. Grounded and airborne movement resume in src/controller.ts. Special surfaces use metadata, independent of visual colours.

## Combat

src/combat.ts owns weapon use, timing, target damage events and bot responses. There are four weapons, defined in src/catalog.ts: fists, sword, dagger and bow. There are no guns. One fixed simulation tick follows movement. Traversal pauses the bow's nocking and prevents attacks. Camera rays choose the aim point, then an independent player-origin ray checks obstruction. Arrows use swept segments with gravity, and the bow nocks the next arrow from the carried stack by itself after each shot; there is no reload action. All melee definitions share a forward arc with visibility checks. src/archery.ts holds the bow's draw, release and bash numbers and the parry window, lockout, riposte and stagger timings, and picks the bow, parry and riposte upper-body clips (authored in src/moves/bow.ts and src/moves/parry.ts) for the animation driver.

Bombs are the thrown weapon. Combat.throwBomb spends one and lobs it at the aim point. Each tick Combat.roll applies gravity and moves the bomb one axis at a time with a short ray per axis, so it bounces off walls with a tenth of its speed, scrubs speed on a hard landing and rolls to a stop on the ground. The fuse burns for fuseTicks (180, three seconds) whatever happens, and then the bomb goes through Combat.explode. A fuse cue repeats every 24 ticks while it burns.

src/combatVisuals.ts uses hand-relative transforms and a pool of tracer meshes. An archer's arrow is a trace flagged arrow, drawn as a short shaft flying from bow to mark over its life rather than a line. A lit bomb is a sphere with a collar, a fuse that shortens as it burns and a glowing tip; the renderer raises a few fuse sparks at one live bomb a frame. Target boxes share the movement and traversal solids list. Defeat removes the box and the renderer disposes its static Havok aggregate. Restart restores both. Built cover registers with both systems and shares the combat target list.

## Construction

src/building.ts stores the shape templates, costs, placement rules, traversal tags and material parameters. Local box dimensions and offsets provide the procedural mesh and collider descriptions. Rotation swaps axes for quarter turns, including ramp-local ray tests, camera clipping and capsule support. Each plan exposes a stack point and four possible side sockets through the common socket generator.

The builder validates placement before charging inventory. A structure owns one combat target covering all of its boxes. Removing a structure unregisters the boxes from the shared solids list and drops its target. The next controller step checks for stale grips. src/buildVisuals.ts uses a revision counter to reconcile meshes and static Havok aggregates after changes. Translucent previews have no physical bodies. No navigation mesh is active in this milestone.

## Inventory

Each Combat instance owns one Inventory. src/catalog.ts defines weapon and material data. src/inventory.ts defines supply types, rarity, loot, sources, recipes and drop transactions. Item ids index one flat list: ids 0 to 3 are the weapons, 4 to 6 the three material stacks, then arrows, bandage, medkit, bomb, saltpetre, sulfur, charcoal, black powder and fuse. Use the named ids export rather than numbers. Builder.stock and the bow's reserve accessor share these quantities. Inventory.give adds supplies without counting as a find and stops at the item's cap (capOf; bombCap is three bombs); `force` passes it. Inventory.lend gives practice bombs, tracked in `lent`, used up first and taken back by settle when the player leaves the range or the yard; checkpoints store only the player's own bombs (Inventory.owned). The UI holds selection only.

The bow's pad includes twelve arrows once. Dropping a weapon transfers its nocked arrow to a world item and leaves the spare arrows in their stack. No chest or pile holds a bomb and there is no bomb recipe: bombs come only from the shops of Shop Row (src/shops.ts), which refuse to sell past the cap, and from practice loans. The saltpetre and sulfur piles that ended the site list were removed; save.ts drops their four entries from older checkpoints. Later sites are appended to the site list, whose order checkpoints store. Saltpetre, sulfur, charcoal and fuse keep their item ids (`retired`) but nothing hands them out. The inventory removes consumed drops and tracks depleted sites separately from static definitions. A new round replaces the inventory. src/packScreen.ts presents pause-time actions and src/combatVisuals.ts renders the available drops and remaining loot.

## Local NPC simulation

src/patrol.ts contains the routine, alert and engaged states, individual profiles, perception and attack timing. Agents update movement every simulation tick. Perception and decisions are distributed across six tick phases. Alert agents remember the last visible or audible location. Close-range attacks use facing, roll and parry checks. The archer draws for 48 ticks, rechecks line of sight when the draw ends, looses an arrow resolved at once along the line (drawn as a flying arrow) and rests 96 ticks. An arrow blocked by built cover damages the cover. Combat targets share the weapon damage path. The civilian never attacks and is excluded from hostile totals.

src/navigation.ts uses a one-metre grid graph with cached static edge clearance and a separate obstacle list for live builds. Breadth-first searches run on demand. A construction revision invalidates planned routes. Non-building collider changes refresh cached clearance. Unreachable destinations wait before retrying. The two elite vault links and the east stair and roof route are explicitly mapped to the training yard. Update these when moving the hurdles or building.

src/patrolVisuals.ts binds the agents to procedural Babylon meshes, health bars and warning markers. The simulation runs locally without a service connection.

## District

src/district.ts builds an eight by eight grid of 32 m chunks. Shared block, gate, hall, tree, stall and tower functions create box descriptors. Paving is decorative over a continuous ground plane. The outer lots use a seeded generator (default 812). The main survey route is hand placed. Coordinates are metres with Y up and positive Z north.

src/babylon.ts streams up to 25 chunks around the player. It merges detail meshes by colour and disposes departing meshes and static Havok bodies. Logical collision boxes stay resident for navigation, construction and movement. The yard and interactive props stay loaded. Navigation caches static candidates in eight metre cells and limits searches to 4096 expanded nodes. The city patrol routes use the ground network plus the original elite route. Only the player uses the new rooftop crossing.

src/cityMap.ts draws a schematic from static footprints, landmarks and supply locations. It does not track depleted containers or dynamic construction. Survey triggers use horizontal distance and height. The reward is applied by the simulation once per run.

## The open world

src/realm.ts holds the lie of the land as plain numbers: the two towns (Crosswind about the origin, 256 m across; Leeward about 128, 864, 192 m across), the road's bends, the edge of the world, the horse yards, and `play.town`, the town being played in. It imports nothing.

src/terrain.ts is the ground outside the towns: src/nature.ts `heightAt` sampled on a 4 m lattice, two triangles a cell, the same triangles src/countryVisuals.ts draws, so feet and picture agree. The controller, horses, camera, arrows and agents all ask it (`terrainAt`, −Infinity inside a town, where boxes are the ground). `barred` keeps bodies off slopes steeper than 49°, trunks and the edge of the world.

Only the nearer town is in play (src/place.ts). Collision, sight and navigation scan one list, `solids`, so `Places.go` swaps its contents, the patrol, the horses and the player's building between the towns out on the moor, and keeps what it took out. The other town's crowd is laid out ahead of time in 2.5 ms slices while the player rides towards it. What belongs to neither town, the road's travellers, the yards' horses and whatever the player rides, stays throughout.

src/travellers.ts moves the road's people along lines worked out once and tested to be clear, instead of finding them a way over a kilometre of moor: far off every fourth tick, close by with manners. src/horses.ts `Cart` trails a two wheeled cart from a hitch; its bed must fit wherever the horse goes. src/wardens.ts is Leeward's guard and the leave it asks (`Entry`); src/leewardChallenges.ts its challenges, whose actors are only put among the people of their own town.

Drawing: chunks within 58 m of the player stand in detail, whichever town they are of. Everything else of both towns is src/farTowns.ts: each chunk as plain blocks in one mesh a town, roofed, lit and faded towards the air's colour with distance, its triangles switched off while the chunk stands in detail. The land is tiles about the player with coarser rings to the horizon, and trees come in three tiers of detail.

What is ready and what is moving are two things. The world within reach of the player stands ready whichever way they look, so a turn of the head finds it there; src/sight.ts, asked with the frame's own camera, says what of it can be seen, and only that is posed, set out or drawn. The same answer orders the building: `stream` and the dressing take what is in view first and the rest after it, a few milliseconds a frame, and drop what is well behind. Nothing in the simulation asks it. Work needed before play but not before the menu goes in src/chores.ts, which the menu's frames work through and the loading screen finishes.

## Stealth

src/stealth.ts uses the same authored shrub footprints for visual cover and visibility checks. Patrol perception combines sight lines, crouch, range, speed, cover and sounds. Distractions use a ray and a brief trace to mark the sound location. Nearby agents investigate through the existing search state machine.

The HUD and input handler share opportunity checks. Each takedown validates the player and target states, geometry, distance and line of sight, then uses Combat.damage and emits local sound. The ledge check follows a live wall grip and the aerial check requires descent. Defeated targets leave the active encounter immediately.

## Missions and progression

Gameplay systems append typed events to Combat.events: defeats, takedowns, collections, builds and distractions. src/main.ts drains them once per simulation tick and passes them, with a small set of observed facts, to the mission tracker. No gameplay system knows about missions.

src/missions.ts holds the mission table and the Tracker. An objective names what it listens for, a count, a stage and whether it is a side objective or a checkpoint. Required objectives of the lowest unfinished stage are live. Side objectives are live throughout. Completion is evaluated before failure within a tick. The clock counts simulation ticks.

src/progression.ts maps experience to levels, abilities, upgrade points and a Perks record of multipliers. Combat.apply hands the record to combat, inventory, stealth, patrol hearing and the builder. Neutral perks reproduce the earlier behaviour exactly.

src/checkpoint.ts captures and restores a run as plain data: tracker progress, player, inventory, drops, fixed targets, patrol health and structures. A restore rebuilds the area through the normal reset, then lays the run over it. Builder.add registers restored structures without validation or cost.

src/save.ts validates everything read from storage field by field. A bad career is reported as corrupt. A bad checkpoint is dropped and the career kept. Purchased ranks beyond the earned level are refunded. Vault serialises writes, keeps a copy of a corrupt record under save.corrupt, never overwrites a newer version and falls back to memory when storage fails. The IndexedDB database version covers the object store layout. VERSION in src/save.ts covers the save contents, and each increase needs a step in migrations.

src/missionHud.ts renders the objective list and the career screen. Add a mission by appending to the table. Reach objectives are checked by a unit test that stands the player on each waypoint.

## Character rig and animation

src/skeleton.ts is the humanoid specification: seventeen named joints, their parents and rest offsets for a 1.81 m figure, plus the pose mathematics. Character space has its origin at the feet with Y up, Z forward and X to the right. Every joint is identity at rest, limbs point down their local negative Y, a negative X angle swings a limb forward and a positive X angle bends a knee. makeRig scales the offsets for other heights and shoulder widths. The module has no rendering code.

src/clips.ts holds the authored keyframes as joint angles in degrees with an optional hip offset. Locomotion cycles are generated from stride parameters. Clips carry a duration, a loop flag, the ground speed they were authored for and named events at normalised times. retarget renames the joints of clips made for another skeleton.

src/animator.ts turns a Motion request into a pose. The base layer picks a whole-body clip from the movement state and scales its playback to ground speed. The upper layer plays combat actions through a joint mask that leaves the hips and legs to the base layer. A clip change freezes the current pose and fades from it, so no transition jumps. An upper clip can follow an external phase, which keeps attacks locked to the combat timers. Events crossed during an update are listed on the animator.

src/characterMotion.ts reads gameplay and never writes it. PlayerDriver and AgentDriver translate player, combat and patrol state into Motion. Grounding samples the collision boxes under each foot, sinks the hips for the lower foot and solves each leg with two-bone inverse kinematics. gripHands places both hands on the gripped ledge, bar or swing point. A bar swing treats the feet as a pendulum bob that can hang further from the bar than the body is long, so swingMount lifts and tilts the drawn figure to hang from the bar while gameplay keeps its own position.

src/character.ts builds the Babylon figure for a rig: a transform node per joint, a linked Skeleton, and one skinned mesh of blocks whose vertices near a joint share weight with the parent. socket returns an attachment node on any joint. src/babylon.ts and src/patrolVisuals.ts own one animator per figure. Weapons follow the right palm computed from the solved pose. Archers carry a bow built from boxes on their hand socket, and play aim while drawing. Patrol figures use the same clips on different proportions.

Movement, collision and combat timing remain with the gameplay systems. To add an animation, add a clip and map a state or action to it. A rig imported from a modelling tool can replace the procedural mesh if it follows the joint names, or its clips can pass through retarget.

## Gadgets, collapse and crafting

src/rides.ts holds the authored fixtures as data: ladders, zip lines, grapple anchors and the rope swing, with their collision boxes and decoration. candidate reports the fixture usable from a position and heading. rideTick runs a ride from inside the traversal tick, using the same swept, collision-checked movement as climbing, so a blocked ride releases the player and never passes through geometry. A ride sets the traversal action, which is how combat, building and the pack already know the player is busy. A grapple follows an authored point in clear air and then a standing point. fixture in src/traversal.ts gives a climbable wall priority over a distant anchor.

Gliding lives in src/controller.ts. While jump is held, the fall is faster than the glide rate and the floor is more than two metres below, vertical speed is held at the glide rate, horizontal motion heads along the camera and stamina drains.

Builder.settle marks the pieces that rest on the world, then repeatedly adds pieces resting on or socketed to a standing piece, using the placement rules. The rest are removed. It runs after a piece is destroyed or deleted, not after an edit in place or a checkpoint restore. Builder.supports counts what would fall by taking a piece out of the solids list, running a dry settle and putting it back at the same index; it is cached per piece and revision because the renderer asks every frame. A remove that would bring others down is armed by the first press and carried out by a second while the warning shows.

Combat.damage takes an optional source (shot, melee or blast). Against a structure it scales the amount by structureDamage, which is what makes built pieces sturdy; with no source the amount is applied as it is, as unit tests and scripted damage expect. Explosions measure structures from their nearest face. Each hit on a structure leaves a chip on Builder.chips that src/buildVisuals.ts drains for dust; it also swaps the material of a worn piece for a darker one in four steps and raises dust and smoke for pieces that leave with no health. Checkpoints store structure health as a fraction of its maximum, so retuning health needs no save version.

Inventory.craft checks every ingredient before spending any. Recipes are data in src/inventory.ts: bandages, medkits and arrows. Bombs are bought, not crafted.

## Props, bombs, weather and enemy abilities

src/props.ts defines the vault, glass, barrels, the pushable crate, the pressure plate and the gate. stepProps runs before movement each tick. A push needs the player grounded against a crate face and moving into it, moves the crate along one axis, and is refused if the crate would overlap any other collision box. The gate eases open while the plate is held and stays open while the player stands in the gateway. Crate and gate positions are not stored in checkpoints and return to their start on reset.

Glass and barrels are combat targets of kind prop, listed after the bots and crates. Their order is fixed because the renderer and checkpoints address fixed targets by index. Combat.explode damages every target within a radius with linear falloff and records a blast, which hurts the player on its first tick. A barrel's destroy callback calls explode, so barrels chain. Bombs explode where they lie when their fuse runs out, not on contact.

src/weather.ts keeps the weather clear unless the developer tools hold the rain at an amount (its fading in and out stalled slower machines). The main loop copies its conditions onto Combat.conditions in the patrol and city areas only. Patrol sight range and every heard radius are multiplied by them. The renderer reads the rain amount for fog, sky and a pool of recycled streaks around the camera.

Alarm calls and charges live in Patrol.decide and Patrol.walk, driven by three per-agent timers.

The save format was at version 2 here. Version 1 checkpoints gain an empty grenade count and an unopened vault chest through the first migration step.

## Water, rope and carrying

src/world.ts holds a list of water volumes. src/pool.ts installs the tank, its steps and platforms and the carried cell. In src/controller.ts a player inside a volume with the surface above chest height swims instead of walking or falling. Swimming has no gravity. Vertical speed eases towards a buoyancy target, or towards a sink or rise rate while those keys are held, which also absorbs the speed of a fall. Feet may step onto submerged steps, and once the body is shallower than the swim depth ordinary movement resumes. Breath is a field on the player.

The rope is a ride in src/rides.ts. The feet are a pendulum bob at a fixed distance from the anchor, integrated with the game's gravity and moved by the swept, collision-checked advance. The swing plane is the heading at the moment of the grab. swingMount tilts the drawn figure along the rope, and the renderer draws the rope from the anchor to the hands.

stepCarry in src/pool.ts owns the cell. The cell is drawn but has no collision. Carrying sets a traversal flag that the controller reads for speed, combat reads to block attacks and the animation driver reads for the upper-body clip. The cell and its position are not stored in checkpoints.

## Assets

Weapon and prop models are built offline by the pipeline in tools/asset-pipeline and committed under assets with a manifest. src/assets.ts loads them through Babylon's glTF loader before play starts and hands out instances by id. The renderer supplies the material for each palette colour. Gameplay collision is unchanged: props are collision boxes dressed with a model. src/figure.ts holds the figure's geometry as pure data so that the in-game mesh and the exported humanoid file come from one definition. docs/ASSET_PIPELINE.md describes the stages, the contract and the conventions.

## Graphics

src/daylight.ts is pure arithmetic. DayCycle advances the hour in simulation ticks, and sky maps an hour and a rain amount to the sun direction, the direction of whichever body lights the scene, sky colours, light colour and strength, ambient level and an enemy sight multiplier. The main loop carries the hour on Combat.conditions, so the renderer needs no clock of its own and gameplay and picture cannot disagree.

src/textures.ts generates every texture as bytes from fixed seeds: tiling height noise, a normal map, a packed occlusion and roughness map, a window grid with a matching glow image, a particle dot and a scorch mark. There are no image files.

src/materials.ts keeps one physically based material per palette colour and finish. Boxes are built with texture coordinates in metres so detail repeats evenly on any size. Large upright blocks take the window finish, whose glow rises after dark. Loaded models and figures have no texture coordinates and take the smooth finish. Markers, bars and tracers use unlit materials. There is no environment map: surfaces are lit by the sun or moon and a hemispheric fill only.

src/atmosphere.ts owns the two lights, the shadow generator, the vertex-coloured sky dome, sun and moon discs, instanced stars and the fog. Only meshes near the player are drawn into the shadow map. src/effects.ts pools one particle system per kind of burst and a ring of scorch decals. The game calls scene.render from its own frame loop, so Babylon's animation ratio does not follow real time; Effects.update sets each system's step from the frame's seconds so particles live for their stated lifetimes. The renderer raises bursts from animation events, new blasts, new shot traces and entering water, which is the first consumer of the animation events.

The quality presets change shadow map size, grass, render resolution, tone mapping and the post-processing pipeline. Version 3 of the save format added the graphics setting.

## Audio and interface

src/sound.ts decides what should be heard and never touches the audio device, so it runs in unit tests. surfaceUnder names the material underfoot from the box stood on, the lawns and the water. Cues compares the player from one tick to the next and reports footsteps by distance walked, jumps, landings, grabs, climbing, rolls, dives, splashes and swim strokes, and gives patrol agents footsteps the same way. It reads gameplay and changes nothing. Combat, the patrol, stealth and the builder report their own moments through Combat.cue, which the main loop drains every tick alongside the mission events. The same file holds the recipes, which describe each sound as layers of filtered noise and plain waves with a pitch slide and a fade, the voice limiter, and the generated music phrases. There are no audio files.

src/audio.ts is the Web Audio engine. It is created on the first click or key press. One-shot sounds are built from their recipe and placed with a panner node. The listener follows the camera, with z negated because Web Audio looks down negative z. Four gain nodes give the master, music, environment and effects volumes. World sounds pass a gain that closes behind menus and a low-pass filter that closes under water. Interface sounds skip both. Wind, rain, lapping water at the tank and night insects are loops on the environment bus. Music is scheduled a second ahead from the phrase generator. At most 24 one-shot voices play at once.

src/hud.ts holds the notice stack, the resource counters and the list of controls. src/minimap.ts projects world points onto a map that turns with the camera and draws nearby boxes and markers on a canvas every third frame. Combat.notify queues each notice for the HUD. The menu, loading screen and HUD are HTML and CSS in index.html. Version 4 of the save format added the four volumes.

## Performance

src/profile.ts is pure. Meter keeps a ring of recent samples. Profiler charges the time between marks to the simulation, drawing or interface work of a frame and records the gap between frames. Governor decides the render scale for adaptive resolution: about a second of slow frames lowers it one step, a longer run of fast frames restores it, a step that does not shorten frames is undone and followed by a wait, and each time sharpening makes frames slow again the next attempt waits twice as long.

src/quality.ts is pure. It holds the four presets and resolves the saved graphics level, the Custom options and whether the renderer is software into the settings the renderer applies. It also holds the tiers Auto moves between.

src/fit.ts is pure. Fitter picks Auto's tier from three-second averages of frame time. When work on the main thread fills most of a slow frame, fewer pixels would not help, so it drops a tier at once; otherwise it waits until Governor has nothing more to give. A drop that does not shorten mostly idle frames (a 30 Hz display) is undone. The tier is kept in localStorage under crosswind.fit with the renderer's name, outside the save.

In src/babylon.ts, batch has src/boxBatch.ts write a list of static boxes into meshes, one for those that share a material within one 32 metre cell, freezes their transforms and, when asked, adds every box as a child shape of one static physics body. The yard, the decoration and each city chunk go through it. Moving and breakable boxes keep their own meshes. View.stats reports draw calls, mesh counts, loaded chunks, render scale and GPU time where the browser exposes it.

The ?bench address parameter exposes the profiler to tests/bench.cjs. Version 5 of the save format added the Custom graphics options.

## Input bindings

src/bindings.ts is pure. It lists every action with a label, a context of play or build, a default key and the token gameplay knows it by. Keymap turns a physical key or mouse button into tokens: in build mode the number and arrow keys are fixed and a build action on the key wins over a play action. It also reports shared keys, writes the hint bar, and rewrites key names inside messages that were written for the default keys.

In src/main.ts every key and mouse event goes through one function that handles the fixed keys and looks the rest up in the keymap. No gameplay system reads a physical key. The tokens are still spelled like the original keys, for example KeyG for collect, so the simulation and its tests did not change. A controller or touch layer would produce the same tokens. Neither exists.

src/controlsScreen.ts is the rebinding screen. It captures the next key or mouse button in the capture phase so the game never sees it. Version 6 of the save format added the bindings. A stored binding is checked against the list of actions, and an action added later takes its default.

Version 7 removed the guns. Its migration drops the pistol and rifle from the gear list, their ranks from the profile (which hands the points back) and their rounds from the carried supplies, puts a player holding a gun back on fists, turns carried and dropped grenades into bombs, renumbers every other dropped item to its new id with itemsSix, adds empty stacks for the bomb materials and full uses for the four mineral piles, and moves a key bound to the grenade onto the bomb.

## Debug and developer tools

src/debugShapes.ts is pure. It turns gameplay state into line segments for eight layers: box edges with the same rotation the renderer and collision use, recorded raycasts, the camera boom and the player's collision box, navigation links and agent paths, the top edges of boxes the climbing code would consider, construction sockets, sight cones that follow Patrol.canSee, and the chunk grid. The renderer draws each layer as one line mesh in its own colour, over the scene, rebuilt every sixth frame while any layer is on. Combat.cast records rays only while that layer is on.

src/devtools.ts is the developer panel. main.ts loads it with a dynamic import only in a development build or with ?dev, so the hosted build keeps it in a separate file that normal play never fetches. The single-file edition contains it but does not run it. Patrol.frozen and Weather.force are the two hooks it adds to gameplay.

## Climbing holds

src/holds.ts is pure. holds gives the heights a hand can hold on a box: its top, and on every storeyed box, one taller than jumpReach (4 m, what a running jump catches) and at least half a metre thick that is not a ramp, feature or built piece, storey ledges spaced evenly from the foot of the wall to the top. The box height is divided into the fewest equal storeys of at most three metres, so the first ledge is in reach of a jump, no gap exceeds climbGap and the top is always the last hold, whatever the height. strips builds the thin bands that show those ledges; the renderer batches them with the decoration, and the yard's dark bands sit under them. Stacked walls climb as one: the hall roof and the gate lintels are flush with the walls under them, so their edges are the next hold up. tests/unit/reach.test.ts checks every wall in the city and the yard that rises from a floor and is too tall to jump onto: the hold spacing, and then a real climb from the foot of the wall to standing on top.

In traversal.ts a grip remembers the hold it is on. Grabbing needs a hold within reach on the wall in front, counting every box flush with that wall. A caught hold pulls the body in to hang a fixed standoff from the face, hangDrop below the hold, and holds it still for settleTicks. W and S then start a Move, a timed transition to the next hold up or down, switching to whichever box carries it; the last hold leads to a mantle Move. A Move stores where it started and ends, its length in ticks (63 up, 60 down, 48 over the top; stepTicks shortens a move between holds under 2 m apart, down to half), the side that leads, which alternates on the traversal state, the wall direction and the holds the hands leave and take. Each tick the body advances along a fixed curve with the same swept collision as other climbing, so the camera follows smoothly and a blocked move lets go. Going up is a step, timed by leap and shaped by upPath, a monotone cubic through set heights: the arms pull the body up 0.66 m as one knee lifts and that foot is set on the ledge the hands hold by 26 per cent; the leg drives the body up to 1.68 m above the hang while the hands press and let go; the foot pushes off and the body flies the rest of the way to 8 cm past the next hang at 74 per cent, settling by 88. Going down, timed by descent and shaped by downPath, the body crouches with both knees up, the hands let go as one leg reaches down, the body drops until that foot lands on the lower ledge at 46 per cent, sinks on the bent knee, then the foot slips off and the hands catch the lower ledge from 74 per cent. While a foot is up the body stands 10 cm out from the hang so the knee clears the wall; a move with no room for that keeps in line with the wall from then on; the mantle rises to the top in its first half and crosses onto it by 85 per cent. A move runs to its end once started; W held, or a fresh press of W or S during it, starts the next on the following tick. PlayerDriver plays leapLeft or leapRight, climbDownLeft or climbDownRight (src/moves/climb.ts), mantle or mantleRight for the stepping leg, and Motion.step scrubs the base clip by the progress of the move. gripHands puts each hand on the hold it is on: on the ledge strip, or just over the edge of a top. During a move each hand leaves the old hold and takes the new one in turn, the clip moving the arm in between. Stepping up both hands let go as the body rises past them and reach overhead with the clip through the flight; the hand opposite the stepping leg catches at 66 per cent and the other at 74. Going down the hand on the stepping side catches first. gripHands also stands the stepping foot on its ledge (stepFoot): the ankle 7 cm above the ledge and 10 cm back from the face, eased on from the move's lift, let go when the leg can no longer reach, the knee bent out to the side. The ledge clips draw the body a quarter metre lower than gameplay holds it, so the arms are nearly straight.

main.ts reads mouse buttons from pointer events, comparing the full set of pressed buttons on every pointer event, because Babylon cancels pointerdown on the canvas and the browser then sends no mousedown.

# Talking

src/talk is pure and knows nothing of the game: `Scene` (src/talk/scene.ts) is all it is told. src/talk/people.ts works a person out from a town and an index, so nothing about them is stored but what they remember (src/talk/book.ts). src/talk/weave.ts fills a template in: every slot is settled by one seed for the subject, so the same goose comes back in the next answer, or in the next chapter of a story days later. src/talk/engine.ts picks subjects, prepares each reply with its answer before offering it, and commits only what is used. New subjects go in src/talk/topics; tests/unit/talk.test.ts tries every template and fails on an unfilled slot, a doubled article or an unclosed quotation mark.

src/parley.ts is the game's side. It finds somebody to talk to, gathers the scene, and holds them with `Agent.talking`, which src/patrol.ts, src/travellers.ts and src/horses.ts respect; `Patrol.partner` keeps the Wardens from marching a player off in the middle of it. src/talkScreen.ts draws the panel.
