# Architecture

src/main.ts owns startup, pause, pointer lock, keyboard state, shutdown and the frame accumulator. Each simulation step consumes 1/60 second. The 150 ms cap discards excess time after a stall. Rendering continues during pause.

src/world.ts defines metre-scale solid boxes, visual details and the avatar separately. Positive Y is up and positive Z is the initial forward direction. src/controller.ts resolves horizontal axes separately, then resolves vertical motion, support and overhead clearance. The vertical capsule uses a circular footprint and rounded cap distances against boxes. Only the ramp has a tilted top. src/camera.ts clips the entire camera boom against expanded oriented boxes. It smooths movement lag, aim, sprint framing and shoulder offsets.

src/babylon.ts builds static Havok aggregates, queries downward support and renders Babylon meshes. Horizontal collision and gravity are handled by the shared kinematic controller. The offline alias swaps this adapter for src/offline.ts with a WebGL 2 vertex buffer and geometric support checks. Neither adapter simulates dynamic bodies. 
The ground query uses a reusable Havok PhysicsRaycastResult. Geometric capsule checks handle box edges and approximated inclined surfaces. src/traversal.ts owns grip acquisition, timed actions, interruption and impact preparation. Grip movement is checked in increments of at most 4 cm. Removed targets and blocked paths release the character to normal gravity. Swing velocity determines release motion. Grounded and airborne movement resume in src/controller.ts. Special surfaces use metadata, independent of visual colours.

## Combat

src/combat.ts owns weapon definitions, six inventory slots, finite reserves, timing, target damage events and bot responses. One fixed simulation tick follows movement. Traversal cancels reloads and prevents attacks. Camera rays choose the aim point, then an independent player-origin ray checks obstruction. Arrows use swept segments with gravity. All melee definitions share a forward arc with visibility checks.

src/combatVisuals.ts uses hand-relative transforms and a pool of tracer meshes. Target boxes share the movement and traversal solids list. Defeat removes the box and the renderer disposes its static Havok aggregate. Restart restores both. Built cover registers with both systems and shares the combat target list.

## Construction

src/building.ts stores the shape templates, costs, placement rules, traversal tags and material parameters. Local box dimensions and offsets provide the procedural mesh and collider descriptions. Rotation swaps axes for quarter turns, including ramp-local ray tests, camera clipping and capsule support. Each plan exposes a stack point and four possible side sockets through the common socket generator.

The builder validates placement before charging inventory. A structure owns one combat target covering all of its boxes. Removing a structure unregisters the boxes from the shared solids list and drops its target. The next controller step checks for stale grips. src/buildVisuals.ts uses a revision counter to reconcile meshes and static Havok aggregates after changes. Translucent previews have no physical bodies. No navigation mesh is active in this milestone.

## Inventory

Each Combat instance owns one Inventory. src/catalog.ts defines weapon and material data. src/inventory.ts defines supply types, rarity, loot, sources and drop transactions. IDs 0 through 5 are fixed equipment slots. IDs 6 through 8 are the three material stacks. IDs 9 through 11 are ammunition reserves and 12 through 13 are healing supplies. Builder.stock and weapon reserve accessors share these quantities. The UI holds selection only.

Initial pickup weapons include their starter ammunition once. Dropping a weapon transfers its loaded count to a world item and leaves reserve ammunition in its original stack. The inventory removes consumed drops and tracks depleted sites separately from static definitions. A new round replaces the inventory. src/packScreen.ts presents pause-time actions and src/combatVisuals.ts renders the available drops and remaining loot.

## Local NPC simulation

src/patrol.ts contains the routine, alert and engaged states, individual profiles, perception and attack timing. Agents update movement every simulation tick. Perception and decisions are distributed across six tick phases. Alert agents remember the last visible or audible location. Close-range attacks use facing, roll and parry checks. The ranged agent rechecks line of sight when its wind-up expires. Combat targets share the weapon damage path. The civilian never attacks and is excluded from hostile totals.

src/navigation.ts uses a one-metre grid graph with cached static edge clearance and a separate obstacle list for live builds. Breadth-first searches run on demand. A construction revision invalidates planned routes. Non-building collider changes refresh cached clearance. Unreachable destinations wait before retrying. The two elite vault links and the east stair and roof route are explicitly mapped to the training yard. Update these when moving the hurdles or building.

src/patrolVisuals.ts binds the agents to procedural Babylon meshes, health bars and warning markers. The simulation runs locally without a service connection.

## District

src/district.ts builds an eight by eight grid of 32 m chunks. Shared block, gate, hall, tree, stall and tower functions create box descriptors. Paving is decorative over a continuous ground plane. The outer lots use a seeded generator (default 812). The main survey route is hand placed. Coordinates are metres with Y up and positive Z north.

src/babylon.ts streams up to 25 chunks around the player. It merges detail meshes by colour and disposes departing meshes and static Havok bodies. Logical collision boxes stay resident for navigation, construction and movement. The yard and interactive props stay loaded. Navigation caches static candidates in eight metre cells and limits searches to 4096 expanded nodes. The city patrol routes use the ground network plus the original elite route. Only the player uses the new rooftop crossing.

src/cityMap.ts draws a schematic from static footprints, landmarks and supply locations. It does not track depleted containers or dynamic construction. Survey triggers use horizontal distance and height. The reward is applied by the simulation once per run.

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
