# MASTER DEVELOPMENT SPECIFICATION

## 1. Project objective

Build a complete, modular, browser-native, single-player, third-person 3D open-world action-adventure sandbox game.

The game should combine the mechanical inspiration of Assassin's Creed and Fortnite while maintaining an entirely original identity, source code, environment, characters, assets and intellectual property.

The game must allow players to freely explore a three-dimensional environment, traverse buildings using advanced parkour mechanics, engage enemies, collect resources, construct structures, destroy objects, use weapons and complete objectives.

The game must ultimately be deployable to GitHub Pages as a fully static browser application.

Prioritise functional gameplay, architectural quality, extensibility and system integration before graphical fidelity.

Do not attempt to build the entire game in a single development pass.

Develop it incrementally through independently testable milestones.

## 2. Non-negotiable development requirements

- Use production-quality TypeScript.
- Use Babylon.js as the primary 3D engine.
- Use Havok Physics for physics and collision detection.
- Use Vite for development and production builds.
- Support WebGL 2 as the standard rendering backend.
- Introduce WebGPU as an optional enhancement.
- Use a modular, system-oriented architecture.
- Implement real, functional gameplay mechanics.
- Do not use mock gameplay logic, simulated buttons, unfinished feature stubs or hardcoded demonstrations presented as completed features.
- Primitive geometry is permitted during early development, provided the underlying mechanics are fully functional.
- Do not require a backend server, database server, API key or authentication system.
- Do not introduce multiplayer networking.
- Do not require paid runtime services.
- Do not copy copyrighted game assets, maps, animations, characters, interfaces or source code.
- Ensure all runtime assets are compatible with static hosting.
- Preserve previously implemented functionality during subsequent development phases.
- Do not unnecessarily rebuild working systems.
- Do not sacrifice maintainability to produce quick visual results.
- Verify dependency versions and APIs against their official documentation before implementation.
- Never claim that a feature is implemented or tested unless it has genuinely been implemented or tested.

## 3. Game vision

Create a seamless third-person action sandbox with four interconnected gameplay pillars.

### Traversal

Players can freely move through urban and natural environments using running, climbing, jumping, vaulting, swinging, sliding and advanced parkour.

### Combat

Players can use melee and ranged weapons, dodge attacks, engage enemies directly or eliminate them through stealth.

### Construction

Players can collect materials and construct walls, ramps, floors, platforms, bridges, roofs and defensive structures in real time.

### Exploration

Players can discover locations, collect resources, complete missions, uncover secrets and navigate environments through multiple possible routes.

All four gameplay pillars must interact.

For example, a player should be able to construct a ramp, climb onto a rooftop, jump onto a neighbouring building, grab a ledge, climb onto a balcony, perform a stealth takedown and escape by jumping into a soft landing area.

These actions must occur seamlessly within the same gameplay session.

## 4. Required technology stack

Core technologies:

- TypeScript
- Babylon.js
- Babylon.js glTF loaders
- Havok Physics
- Vite
- HTML5
- CSS3
- Web Audio API
- IndexedDB
- Vitest
- Playwright

Asset production technologies:

- Sculta for procedural geometry and modular objects.
- Meta MapAnything for optional offline environmental reconstruction.
- UniRig for automatic character rigging.
- Blender for animation, mesh preparation and asset refinement.
- Poly Haven for appropriately licensed environmental assets.
- glTF and GLB for runtime model distribution.

Deployment technologies:

- Git
- GitHub
- GitHub Actions
- GitHub Pages

Keep offline AI model inference and 3D content-generation dependencies separate from the runtime application.

The browser must only load the processed assets required to play the game.

## 5. Project architecture

Create an organised repository based on the following structure. Adapt individual files where technically necessary, but preserve separation of responsibilities.

```text
game/
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── public/
│   ├── assets/
│   │   ├── characters/
│   │   ├── animations/
│   │   ├── buildings/
│   │   ├── weapons/
│   │   ├── construction/
│   │   ├── environment/
│   │   ├── textures/
│   │   ├── audio/
│   │   └── effects/
│   └── levels/
├── src/
│   ├── core/
│   ├── engine/
│   ├── physics/
│   ├── input/
│   ├── camera/
│   ├── player/
│   ├── parkour/
│   ├── traversal/
│   ├── animation/
│   ├── combat/
│   ├── weapons/
│   ├── building/
│   ├── destruction/
│   ├── inventory/
│   ├── resources/
│   ├── interaction/
│   ├── ai/
│   ├── navigation/
│   ├── stealth/
│   ├── world/
│   ├── terrain/
│   ├── entities/
│   ├── missions/
│   ├── progression/
│   ├── audio/
│   ├── effects/
│   ├── rendering/
│   ├── assets/
│   ├── persistence/
│   ├── performance/
│   ├── ui/
│   ├── debug/
│   ├── config/
│   ├── types/
│   ├── utils/
│   └── main.ts
├── tools/
│   ├── sculta/
│   ├── blender/
│   ├── unirig/
│   ├── mapanything/
│   ├── asset-pipeline/
│   └── validation/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── GAME_DESIGN.md
│   ├── ROADMAP.md
│   ├── CONTROLS.md
│   ├── ASSET_PIPELINE.md
│   ├── ASSET_LICENSES.md
│   ├── PERFORMANCE.md
│   └── DEVELOPMENT_STATUS.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

Do not create unnecessary empty systems simply to reproduce the directory structure. Introduce modules when their corresponding functionality is implemented.

## 6. Core engine design

Create a central game application responsible for initialisation, game state, system lifecycle management and shutdown.

The architecture must support:

- Fixed-timestep physics simulation.
- Frame-rate-independent movement.
- Interpolated rendering where necessary.
- Centralised input management.
- Modular system registration.
- Typed event communication.
- Entity lifecycle management.
- Component-based game entities.
- Asset loading and caching.
- Configurable gameplay settings.
- Scene and level management.
- Collision layers and masks.
- Object pooling.
- Versioned save data.
- Proper disposal of unused resources.
- Error handling and recovery.

Avoid excessive global state and tightly coupled systems.

Gameplay logic must not depend directly on the visual appearance of a mesh.

The player must be able to climb a primitive grey building during early development and later climb a detailed building without rewriting the climbing system.

## 7. Phase 1 — Foundation and playable test environment

Build the initial browser application and game-engine foundation.

Implement:

- Babylon.js initialisation.
- Havok Physics initialisation.
- Game update loop.
- Responsive fullscreen rendering canvas.
- Basic lighting.
- Ground plane.
- Collision-enabled walls.
- Basic menu.
- Start game functionality.
- Pause and resume.
- Restart functionality.
- Pointer-lock mouse input.
- Keyboard input.
- Debug overlay.
- Error handling.
- GitHub Pages-compatible production build.

Create a greybox gameplay laboratory containing:

- Flat terrain.
- Small buildings.
- Multi-storey buildings.
- Rooftops.
- Staircases.
- Ramps.
- Platforms.
- Gaps between structures.
- Climbable walls.
- Horizontal bars.
- Narrow ledges.
- Vaulting obstacles.
- Soft landing areas.
- Combat testing area.
- Construction testing area.

Use primitive geometry with simple colour coding.

The purpose of this environment is to test mechanics, not demonstrate finished graphics.

Acceptance criteria:

- The game launches successfully in a browser.
- The physics engine loads correctly.
- The scene renders without runtime errors.
- Collidable geometry behaves correctly.
- The game can be paused and restarted.
- The production build works under a GitHub Pages repository subpath.

## 8. Phase 2 — Third-person player controller

Create a robust player controller using a capsule collider.

Implement:

- Walking.
- Running.
- Sprinting.
- Strafing.
- Backward movement.
- Jumping.
- Crouching.
- Crouch walking.
- Falling.
- Ground detection.
- Gravity.
- Acceleration and deceleration.
- Air control.
- Slope handling.
- Stair traversal.
- Movement smoothing.
- Character rotation.
- Stamina management.
- Health management.
- Respawning.

Implement a third-person camera featuring:

- Mouse-controlled orbit.
- Adjustable sensitivity.
- Smooth camera following.
- Camera collision avoidance.
- Zoom controls.
- Shoulder switching.
- Aiming mode.
- Adjustable field of view.
- Context-sensitive camera positioning.

The camera must not pass through buildings or walls.

Use a simple visual humanoid or capsule representation until character models are introduced.

Keep character visuals separate from the physical player controller.

## 9. Phase 3 — Advanced parkour and traversal

This is a primary gameplay system and must receive significant architectural attention.

Implement a context-sensitive parkour controller capable of detecting surrounding geometry.

Use raycasts, shape casts, collision queries, surface normals and authored traversal metadata where appropriate.

Create a traversal detection system that identifies:

- Climbable surfaces.
- Ledges.
- Corners.
- Vaultable obstacles.
- Mantleable platforms.
- Rooftop edges.
- Horizontal bars.
- Swing points.
- Wall boundaries.
- Landing zones.
- Gaps.
- Narrow beams.

Implement the following mechanics incrementally.

### Ground traversal

- Low vault.
- High vault.
- Obstacle step-over.
- Sprint vault.
- Tactical slide.
- Tactical roll.
- Running jump.
- Precision jump.
- Controlled drop.

### Vertical traversal

- Wall climbing.
- Ledge grabbing.
- Ledge hanging.
- Pull-ups.
- Mantling.
- Shimmying.
- Corner transitions.
- Climbing upwards and downwards.
- Jumping between adjacent climbing surfaces.
- Dropping from a ledge.
- Wall-to-ledge transitions.

### Advanced traversal

- Horizontal bar swinging.
- Ledge-to-ledge swinging.
- Controlled swing release.
- Momentum-based rooftop jumping.
- Narrow-beam balancing.
- Wall running on eligible surfaces.
- Wall jumping.
- Diving from elevated locations.
- Soft landings.
- Landing rolls.
- Leaps of faith.

Soft landing objects may include hay piles, vegetation, designated water areas and other authored landing surfaces.

Implement impact damage based on landing velocity, landing surface and player action.

A successful landing roll should reduce appropriate fall damage, but must not make the player immune to every fall.

Implement a hierarchical movement state machine covering states such as:

```text
Grounded
├── Idle
├── Walk
├── Run
├── Sprint
├── Crouch
├── Slide
└── Roll

Airborne
├── Jump
├── Fall
├── Dive
└── WallJump

Traversal
├── Vault
├── Mantle
├── Climb
├── LedgeHang
├── Shimmy
├── Swing
├── WallRun
└── Balance

Recovery
├── Land
├── HardLand
└── Stagger
```

Prevent conflicting movement states.

Every traversal action must have explicit entry conditions, interruption rules, collision validation, exit conditions and a safe recovery path.

Never teleport the player through solid geometry to complete a parkour action.

Parkour must work on compatible player-built structures, not only pre-authored map buildings.

Acceptance criteria:

The player can traverse an interconnected rooftop obstacle course without touching the ground and transition naturally between jumping, climbing, hanging, swinging and landing.

## 10. Phase 4 — Combat and weapon framework

Create a data-driven weapon system.

Initial weapon categories:

- Sword.
- Dagger.
- Unarmed combat.
- Bow.
- Pistol.
- Rifle.

Introduce other weapon types after the framework is stable.

Implement:

- Weapon pickup.
- Weapon equipping.
- Weapon switching.
- Weapon attachment points.
- Melee attacks.
- Light and heavy attacks.
- Attack combinations.
- Blocking.
- Parrying.
- Dodging.
- Aiming.
- Projectile and hitscan weapon support.
- Reloading.
- Ammunition.
- Weapon cooldowns.
- Damage calculation.
- Hit detection.
- Hit reactions.
- Health depletion.
- Enemy defeat.
- Environmental damage.

Weapon configurations must define attributes including damage, range, attack speed, ammunition capacity and applicable collision behaviour.

Do not create a separate hardcoded combat system for every weapon.

Use reusable attack definitions and damage events.

Ensure combat can interact with movement, parkour, inventory and destructible structures.

## 11. Phase 5 — Real-time construction system

Create a modular building system inspired by rapid construction gameplay.

Initial construction pieces:

- Walls.
- Floors.
- Ramps.
- Stairs.
- Roofs.
- Platforms.
- Pillars.
- Foundations.
- Doors.
- Windowed walls.

Implement:

- Build mode.
- Construction piece selection.
- Transparent placement previews.
- Grid snapping.
- Surface snapping.
- Socket snapping.
- Rotation.
- Placement validation.
- Resource cost validation.
- Collision validation.
- Instant construction.
- Construction cancellation.
- Structure ownership.
- Piece editing.
- Piece removal.
- Repairing.
- Structural health.
- Destruction.
- Material-dependent durability.

Prevent players from placing objects inside themselves or other invalid geometry.

Introduce wood, stone and metal as initial construction materials.

Use data-driven construction definitions rather than unique logic for every object.

Each piece must define:

- Dimensions.
- Placement rules.
- Material requirements.
- Collision geometry.
- Connection sockets.
- Structural health.
- Climbable surfaces.
- Traversal properties.
- Render asset references.

Begin with grid-based construction, then introduce more flexible placement after the core system is reliable.

When structures are destroyed, immediately update collision geometry, traversal detection and applicable navigation data.

Implement a lightweight structural support system in a later iteration to allow unsupported structures to collapse.

Acceptance criteria:

A player can construct a multi-storey structure, climb it, traverse its rooftop, fight from it and destroy sections of it.

## 12. Phase 6 — Inventory and resources

Implement:

- Item database.
- Inventory slots.
- Stackable items.
- Weapon hotbar.
- Item pickup.
- Item dropping.
- Resource collection.
- Resource consumption.
- Ammunition storage.
- Consumable items.
- Item rarity support.
- Health restoration.
- Loot containers.
- Loot distribution.
- Equipment management.

Allow players to harvest suitable environmental objects.

Initial resources:

- Wood.
- Stone.
- Metal.
- Ammunition.
- Health supplies.

Inventory and resource quantities must remain synchronised across gameplay and user interface systems.

Prevent item duplication and negative resource quantities.

## 13. Phase 7 — NPC artificial intelligence

Create a local gameplay AI system without external language-model services.

Use hierarchical state machines or behaviour trees.

Initial NPC types:

- Civilian.
- Patrol guard.
- Melee enemy.
- Ranged enemy.
- Elite enemy.

Implement:

- Idle behaviour.
- Patrolling.
- Waypoint navigation.
- Field of vision.
- Line-of-sight detection.
- Hearing.
- Suspicion.
- Investigation.
- Target acquisition.
- Pursuit.
- Combat.
- Defensive movement.
- Searching.
- Retreating.
- Returning to patrol.

Use navigation meshes, navigation graphs or appropriate combinations.

Support dynamic obstacles introduced by construction and destruction.

Do not rebuild the entire world navigation mesh every frame.

For advanced NPCs, introduce authored traversal links allowing them to climb stairs, vault obstacles and navigate between appropriate elevated areas.

NPC updates should be distributed efficiently over time.

## 14. Phase 8 — Open-world environment

Do not immediately create a massive map.

Start with one compact, vertically designed urban district.

Include:

- Streets.
- Alleys.
- Multi-storey buildings.
- Rooftops.
- Balconies.
- Towers.
- Bridges.
- Courtyards.
- Markets.
- Interior spaces.
- Natural areas.
- Resource locations.
- Enemy-controlled zones.

Initial target map size: approximately 256 × 256 metres.

Expand the environment only when gameplay systems are reliable.

Create a reusable world architecture supporting:

- World chunks.
- Chunk loading and unloading.
- Modular buildings.
- Terrain.
- Points of interest.
- Object spawning.
- Environmental collision.
- Building interiors.
- Traversal metadata.
- Resource nodes.
- NPC spawn regions.
- Mission trigger regions.

Introduce deterministic procedural generation using configurable seeds where appropriate.

Use procedural generation for layout variation rather than replacing intentional level design.

Design environments around gameplay.

Every district should offer multiple traversal routes, combat opportunities, hiding areas and construction opportunities.

## 15. Phase 9 — Stealth and assassination

Implement:

- Visibility detection.
- Enemy suspicion.
- Alert levels.
- Crouched stealth movement.
- Environmental concealment.
- Hiding locations.
- Distraction mechanics.
- Stealth takedowns.
- Rear takedowns.
- Ledge takedowns.
- Aerial takedowns.
- Enemy searches.
- Escape and concealment.

Detection must consider distance, line of sight, movement, noise and authored environmental visibility properties.

Stealth actions must validate position, range and enemy state.

Keep combat and stealth systems interoperable.

Players should be able to transition from stealth to combat and then escape using parkour or construction.

## 16. Phase 10 — Missions and progression

Create a data-driven mission system supporting:

- Main objectives.
- Side objectives.
- Exploration missions.
- Resource gathering.
- Enemy elimination.
- Stealth objectives.
- Construction challenges.
- Parkour challenges.
- Timed challenges.
- Item retrieval.
- Area discovery.
- Extraction objectives.

Implement:

- Objective tracking.
- Mission completion conditions.
- Mission failure conditions.
- Experience points.
- Player levels.
- Unlockable abilities.
- Weapon upgrades.
- Construction upgrades.
- Checkpoints.
- Local game saves.

Save persistent data using IndexedDB with versioned schemas.

The player must be able to close the browser and subsequently resume supported game progress.

Handle corrupted or unavailable save data gracefully.

## 17. Phase 11 — Character rigging and animation

Introduce an original, fully rigged humanoid character.

Use UniRig where appropriate to generate the initial skeleton and skinning weights.

Use Blender to inspect, correct and prepare the skeleton for animation.

Establish a consistent humanoid skeleton specification before creating additional characters.

Implement an animation controller supporting:

- Animation state machines.
- Animation blending.
- Transition blending.
- Upper-body and lower-body animation separation.
- Animation playback speed adjustment.
- Animation events.
- Weapon attachment sockets.
- Foot placement.
- Hand placement.
- Inverse kinematics.
- Animation retargeting.

Required animations include:

- Idle.
- Walk.
- Run.
- Sprint.
- Strafe.
- Crouch.
- Jump.
- Fall.
- Land.
- Hard land.
- Roll.
- Slide.
- Vault.
- Mantle.
- Climb.
- Ledge hang.
- Shimmy.
- Swing.
- Dive.
- Melee attacks.
- Blocking.
- Parrying.
- Aiming.
- Shooting.
- Reloading.
- Weapon switching.
- Stealth takedowns.
- Damage reactions.
- Defeat.

Do not wait until this phase to define animation interfaces.

Introduce the animation abstraction during early player development so real animations can be integrated without rewriting gameplay systems.

Keep authoritative movement controlled by the gameplay and physics systems.

Use collision-aware animation-assisted movement for actions requiring precise positioning.

## 18. Phase 12 — Additional advanced gameplay

After the main gameplay pillars are stable, introduce optional features incrementally:

- Grappling hook.
- Rope swinging.
- Zip lines.
- Gliding.
- Swimming.
- Diving underwater.
- Carrying objects.
- Pushable objects.
- Throwable gameplay items.
- Environmental puzzles.
- Interactive doors.
- Breakable windows.
- Destructible props.
- Moving platforms.
- Ladders.
- Elevators.
- Weather-dependent gameplay.
- Additional enemy abilities.
- Advanced structural collapse.
- Expanded crafting.

Do not introduce these features at the expense of completing the core game.

## 19. Phase 13 — 3D asset production pipeline

Create a reproducible offline asset pipeline.

### Sculta

Use Sculta for procedurally generating:

- Modular building components.
- Walls.
- Windows.
- Doors.
- Roofs.
- Construction pieces.
- Architectural details.
- Weapon models.
- Furniture.
- Containers.
- Environmental props.

Store procedural source files in the tools directory.

Export compatible assets to GLB or an appropriate intermediate format.

Treat Sculta as an external development tool unless integrating its code is specifically required and its licensing obligations have been reviewed.

### Meta MapAnything

Use MapAnything optionally to reconstruct environments and architectural geometry from appropriately licensed reference photographs.

Use the Apache-licensed checkpoint where appropriate for the intended distribution.

Process reconstructed geometry before runtime integration.

Required processing may include:

- Reconstruction cleanup.
- Surface reconstruction.
- Mesh simplification.
- Retopology.
- UV preparation.
- Texture baking.
- Scale correction.
- Collision mesh creation.
- Traversal metadata generation.

Do not assume raw reconstructed environments are immediately game-ready.

### UniRig

Use UniRig for initial skeletal rigging and skinning of eligible character models.

Validate:

- Bone hierarchy.
- Bone orientation.
- Skinning weights.
- Joint deformation.
- Animation compatibility.
- Export compatibility.

Verify the licences of the software, checkpoints and input assets.

### Blender

Use Blender for operations requiring detailed asset preparation:

- Character animation.
- Mesh refinement.
- Retopology.
- UV mapping.
- Material baking.
- Rig correction.
- Animation retargeting.
- Collision proxy creation.
- Level-of-detail generation.
- GLB export.

Use scripted headless Blender operations where beneficial.

### Poly Haven

Use appropriately selected CC0 assets for:

- HDRI lighting.
- Ground textures.
- Wood.
- Stone.
- Metal.
- Brick.
- Concrete.
- Vegetation.
- Environmental props.

Download and optimise required assets during development rather than relying on live third-party asset requests during gameplay.

Maintain an asset licence and provenance register.

### Runtime asset contract

Each gameplay-relevant asset must have an identifier and appropriate metadata.

Where applicable, record:

- Model location.
- Physical dimensions.
- Scale.
- Collision mesh.
- Material references.
- Traversal surfaces.
- Attachment points.
- Animation references.
- Level-of-detail variants.
- Licence.
- Source provenance.

Standardise world units to metres and document coordinate-system conventions.

## 20. Phase 14 — Graphics and environmental immersion

Only after the core gameplay systems are reliable, enhance graphical fidelity.

Introduce:

- Physically based rendering.
- High-quality materials.
- Normal maps.
- Roughness maps.
- Ambient occlusion.
- Environment lighting.
- Dynamic shadows.
- Improved terrain materials.
- Vegetation.
- Water rendering.
- Sky rendering.
- Atmospheric fog.
- Day and night cycles.
- Weather.
- Particle systems.
- Dust.
- Smoke.
- Impact effects.
- Improved character models.
- Detailed architecture.
- Environmental decals.
- Optional post-processing effects.

Create an original, stylised semi-realistic visual identity.

Prioritise readable silhouettes, visual clarity and environmental consistency rather than attempting photorealism at the expense of browser performance.

Replace greybox assets progressively without changing the underlying gameplay contracts.

## 21. Phase 15 — Audio and user interface

Create a complete game interface.

Include:

- Main menu.
- New game.
- Continue game.
- Pause menu.
- Settings.
- Controls.
- Health bar.
- Stamina bar.
- Crosshair.
- Weapon hotbar.
- Ammunition indicators.
- Resource counters.
- Inventory.- Construction selector.
- Interaction prompts.
- Mission tracker.
- Minimap.
- Notifications.
- Loading screens.
- Graphics settings.
- Audio settings.

Use HTML and CSS for most interface elements to maintain accessibility and responsive layouts.

Implement spatial audio for:

- Footsteps.
- Jumping.
- Landing.
- Climbing.
- Weapon attacks.
- Environmental destruction.
- Construction.
- Enemy movement.
- Environmental ambience.
- Weather.
- Water.
- Interface interactions.

Footstep sounds should adapt to surface materials.

Support independent master, music, environment and effects volume controls.

## 22. Default control scheme

Implement configurable action bindings.

| Input | Action |
|---|---|
| W, A, S, D | Move |
| Mouse | Camera movement |
| Space | Jump or context-sensitive parkour |
| Shift | Sprint |
| Ctrl | Crouch or slide while sprinting |
| Alt | Tactical dodge or roll |
| E | Interact or pick up |
| F | Context-sensitive takedown |
| Q | Toggle construction mode |
| Left mouse | Attack, fire or place construction |
| Right mouse | Aim, block or cancel construction |
| R | Reload or rotate construction piece |
| 1–5 | Weapon or construction selection |
| Tab | Inventory |
| V | Switch camera shoulder |
| M | Map |
| Escape | Pause |

Use context-sensitive input actions rather than distributing raw keyboard codes across individual gameplay systems.

Allow future controller and mobile input support without rewriting gameplay logic.

The initial release should prioritise desktop keyboard and mouse controls.

## 23. Phase 16 — Performance engineering

Do not postpone fundamental performance architecture until the end.

Implement basic resource management, profiling and efficient system boundaries from the beginning.

Perform intensive optimisation after gameplay and asset integration stabilise.

Optimisation requirements:

- Frustum culling.
- Spatial partitioning.
- World chunk streaming.
- Level-of-detail management.
- Instanced meshes.
- Thin instances where appropriate.
- Static geometry batching.
- Object pooling.
- Compressed textures.
- Mesh compression.
- Asset lazy loading.
- Simplified collision meshes.
- Physics sleeping.
- Efficient raycast scheduling.
- Staggered AI updates.
- Audio voice management.
- Adaptive rendering resolution.
- Configurable shadow quality.
- Optional post-processing.
- GPU and CPU profiling.
- Memory monitoring.
- Resource disposal.

Provide graphics presets:

- Low.
- Medium.
- High.
- Ultra.
- Custom.

Initial engineering targets, subject to profiling:

- 60 FPS target on capable desktop hardware.
- 30 FPS fallback target on lower-powered supported devices.
- 60 Hz fixed physics simulation.
- Initial playable download target below 25 MB.
- Progressive loading of additional content.
- Minimal loading interruptions during traversal.

Do not claim these targets have been achieved without benchmarking.

## 24. Debugging and development tools

Create an optional development overlay displaying:

- FPS.
- Frame time.
- Physics update time.
- Draw calls.
- Active meshes.
- Active entities.
- Loaded world chunks.
- Player position.
- Player velocity.
- Current movement state.
- Current animation state.
- Grounded status.
- Detected traversal targets.
- Available traversal actions.
- NPC states.
- Construction placement validity.

Add optional visual debugging for:

- Physics colliders.
- Raycasts.
- Shape casts.
- Navigation.
- Ledges.
- Climbable surfaces.
- Construction sockets.
- Enemy detection areas.
- World chunk boundaries.

Provide a developer-only gameplay testing mode with controlled teleportation, resource grants and subsystem testing.

Exclude or disable development tools in normal production gameplay.

## 25. Automated testing

Implement unit, integration and browser tests.

Test:

- Movement calculations.
- State transitions.
- Collision filtering.
- Inventory operations.
- Resource consumption.
- Damage calculations.
- Weapon configurations.
- Construction validation.
- Save serialization.
- Save migrations.
- Mission completion.
- Asset loading.
- Game initialisation.
- Pause and resume.
- Production build compatibility.

Create repeatable manual gameplay test scenarios for complex 3D interactions.

Critical scenarios:

1. Jumping and landing consistently across different frame rates.
2. Climbing a building and transitioning onto its rooftop.
3. Grabbing a ledge after a failed jump.
4. Swinging from an eligible traversal point.
5. Diving into a valid soft landing area.
6. Performing a tactical roll.
7. Constructing a ramp and climbing it.
8. Destroying a structure while updating its collision.
9. Switching weapons during permitted movement states.
10. Escaping enemies using parkour.
11. Saving and restoring gameplay progress.
12. Loading the game through a GitHub Pages repository URL.

A successful build alone does not constitute completed gameplay testing.

## 26. GitHub Pages deployment

The game must operate as a static web application.

Requirements:

- No backend server.
- No runtime Node.js server.
- No server-side database.
- No secret credentials.
- No required external AI services.
- Repository-subpath-compatible asset loading.
- Correct WebAssembly asset handling.
- Static production output in the dist directory.

Configure the Vite base path correctly for the deployment repository.

Use the configured base URL when resolving runtime assets.

Configure GitHub Actions to:

1. Install locked dependencies.
2. Run TypeScript validation.
3. Run linting.
4. Run automated tests.
5. Create the production build.
6. Upload the static build artifact.
7. Deploy successful builds to GitHub Pages.

Document all required GitHub Pages repository settings.

Provide scripts equivalent to:

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

Use npm ci for reproducible CI installations.

Avoid storing unnecessary AI checkpoints, uncompressed source assets or enormous model files in the deployment artifact.

## 27. Development execution protocol

Follow this protocol for every milestone.

1. Inspect the existing repository.
2. Identify existing functionality and architectural constraints.
3. Determine the required implementation changes.
4. Update the development roadmap.
5. Implement the current milestone.
6. Integrate it with existing systems.
7. Run type checking and linting.
8. Run automated tests.
9. Verify the production build.
10. Perform available browser-based validation.
11. Document manual testing requirements.
12. Update development documentation.
13. Record completed and incomplete functionality.
14. Commit the milestone if repository access permits.

Do not silently remove working functionality.

Do not replace implemented systems with mock implementations.

Do not mark incomplete work as complete.

Do not proceed to a major new development phase while critical acceptance criteria from the current phase remain unresolved.

If a tool, dependency or asset is unavailable, document the blocker and use a functional alternative where appropriate.

## 28. Initial milestone instructions

Begin by implementing only Phase 1 and the foundational architecture required for Phase 2.

The initial milestone must produce a playable greybox prototype containing:

- A functioning browser-based 3D scene.
- An initial third-person camera.
- A basic controllable player.
- Collision-enabled buildings.
- Ground collision.
- Basic movement.
- Jumping.
- Gravity.
- A gameplay testing environment.
- A debug overlay.
- Pause and restart functionality.
- Automated build and deployment configuration.

Do not introduce advanced graphics, complex character models, extensive open-world environments or unnecessary dependencies during this milestone.

Create the project architecture, development documentation and milestone acceptance criteria.

Implement actual working code, not merely a development plan.

Run every verification step that the available environment supports.

At completion, provide:

- Implemented functionality.
- Files created and modified.
- Architectural decisions.
- Test results.
- Build results.
- Browser verification results.
- Known limitations.
- Remaining issues.
- Instructions to run the game.
- The exact next development milestone.

The long-term objective is a fully integrated, original, browser-native action-adventure sandbox game.

The immediate objective is a stable, extensible and genuinely playable foundation.
