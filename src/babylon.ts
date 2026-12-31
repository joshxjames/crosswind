import { createHood } from "./hoodVisual";
import { figureCloth } from "./clothVisuals";
import { createHorses, rideAlong, sitting } from "./horseVisuals";
import { createCarts } from "./cartVisuals";
import { bodyPitch } from "./camera";
import {
  Mesh,
  Engine,
  Scene,
  FreeCamera,
  Vector3,
  Vector4,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  type Effect,
  SSAO2RenderingPipeline,
  ColorCurves,
  EngineInstrumentation,
  SceneInstrumentation,
  ImageProcessingConfiguration,
  Quaternion,
  MeshBuilder,
  PhysicsBody,
  PhysicsMotionType,
  PhysicsShapeBox,
  PhysicsShapeContainer,
  TransformNode,
  PhysicsRaycastResult,
  HavokPlugin,
  VertexBuffer,
} from "@babylonjs/core";
import {
  chunkDistance,
  chunkSize,
  city,
  detail,
  installCity,
  leafy,
  visibleChunks,
  type Chunk,
} from "./district";
import HavokPhysics from "@babylonjs/havok";
import wasm from "../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import { box, solids, decor, waters, type Box } from "./world";
import { submerged, waterAt } from "./waterBody";
import { underwaterVeil } from "./underwaterVeil";
import {
  characterConditions,
  characterDetail,
  createCharacter,
} from "./character";
import { figureGeometry, outfits } from "./figure";
import { createModelCharacter, loadCharacterModel } from "./characterModel";
import { modelRig } from "./characterRig";
import { Animator } from "./animator";
import { bowString } from "./archery";
import { BowForm } from "./bowForm";
import { TwoHands } from "./twoHand";
import { pairHands } from "./takedownPose";
import {
  Grounding,
  PlayerDriver,
  gripHands,
  handCurl,
  lightHands,
  matchLength,
  pluckHand,
  swingMount,
} from "./characterMotion";
import {
  euler,
  index,
  makeRig,
  multiply,
  rotate,
  solve,
  type Quat,
  type Vec,
} from "./skeleton";
import { backMount } from "./sling";
import { fitSheaths, sheathHands } from "./holster";
import { baldric } from "./baldric";
import { figureSurface, modelSurface } from "./surface";
// A placement in character space, carried into the world with the figure.
// The slow match lighting a bomb, in the world: from the left hand's grip
// towards the end of the fuse (`fuse`, character space), as long as the
// match.
function slowMatch(
  solved: { at: Vec[]; turn: Quat[] },
  fuse: Vec,
  facing: Quat,
  origin: { x: number; y: number; z: number },
  figure: { wide: number; tall: number },
) {
  const at = solved.at[index.LeftHand],
    g = rotate(solved.turn[index.LeftHand], [0, -0.07, 0.02]),
    still: Quat = [0, 0, 0, 1];
  const from = worldMount(
      { at: [at[0] + g[0], at[1] + g[1], at[2] + g[2]], turn: still },
      facing,
      origin,
      figure,
    ).at,
    end = worldMount({ at: fuse, turn: still }, facing, origin, figure).at;
  const x = end.x - from.x,
    y = end.y - from.y,
    z = end.z - from.z,
    k = Math.min(1, matchLength / (Math.hypot(x, y, z) || 1));
  return {
    from,
    to: { x: from.x + x * k, y: from.y + y * k, z: from.z + z * k },
  };
}
function worldMount(
  m: { at: Vec; turn: Quat },
  facing: Quat,
  origin: { x: number; y: number; z: number },
  figure: { wide: number; tall: number },
) {
  const at = rotate(facing, m.at);
  return {
    at: {
      x: origin.x + at[0] * figure.wide,
      y: origin.y + at[1] * figure.tall,
      z: origin.z + at[2] * figure.wide,
    },
    turn: multiply(facing, m.turn),
  };
}
import { buildVisuals } from "./buildVisuals";
import { patrolVisuals } from "./patrolVisuals";
import { combatVisuals, strapMesh } from "./combatVisuals";
import { bombArc } from "./bombArc";
import { bombTuning, fuseTip, gripBall, inHand } from "./bombThrow";
import { bots, burning, crates, fuseTicks, type LitBomb } from "./combat";
import { dt, type View } from "./controller";
import { hangHeight, ropes } from "./rides";
import { createGrappleVisuals } from "./grappleVisuals";
import { cell } from "./pool";
import { barrels, breakables, gate, pushables, shifting } from "./props";
import { loadAssets } from "./assets";
import { createMaterials, faceUVs, finishOf, shade } from "./materials";
import { createAtmosphere } from "./atmosphere";
import { createBlobShadows } from "./blobShadows";
import { createContactSplats } from "./contactSplats";
import { prepareSurfaces } from "./surfaces";
import { createEffects } from "./effects";
import { createSpellVisuals } from "./spellVisuals";
import { blinkCore, blinkFigure, blinkTarget, blinkTimes } from "./blinkLook";
import { dressingVisuals } from "./dressingVisuals";
import { kitMaterial } from "./kitMaterials";
import { interiorVisuals } from "./interiorVisuals";
import { riversideVisuals } from "./riversideVisuals";
import { sky } from "./daylight";
import { floorAt } from "./characterMotion";
import { FootLock, lockable } from "./footLock";
import { bodyReaction, restoreBody } from "./ragdollVisuals";
import { playerRide } from "./horses";
import { WorldFit, fitOptions, fitting } from "./worldFit";
import { LadderLimbs, ladderPhase } from "./ladderLimbs";
import { ParkourPose } from "./parkourPose";
import { JumpPose, playerCue } from "./jumpPose";
import { treeNear } from "./nature";
import { terrainAt } from "./terrain";
import { createNature, shared as countryside } from "./natureVisuals";
import { createCountry } from "./countryVisuals";
import { createRocks } from "./rockVisuals";
import { createAnimals } from "./animalVisuals";
import { wildLand } from "./wild";
import { createMeadow } from "./meadowVisuals";
import { createUndergrowth } from "./undergrowthVisuals";
import { createWoodland } from "./woodlandVisuals";
import { birdCountry, disturbing } from "./birdCountry";
import { createBirds } from "./birdVisuals";
import { createSquirrels } from "./squirrelVisuals";
import { WoodBirds } from "./woodBirds";
import { createFarTowns } from "./farTowns";
import { laps, step as mark } from "./ledger";
import { census } from "./census";
import { boxBatches } from "./boxBatch";
import { chores, finish } from "./chores";
import { Foresight } from "./foresight";
import { sight } from "./sight";
import { treeSway } from "./wind";
import { leewardCity, leewardSolids } from "./leeward";
import { leeward, outOf } from "./realm";
import { dressingFor } from "./dressing";
import { riverLife } from "./riverLife";
import { createRiverLifeVisuals } from "./riverLifeVisuals";
import { anglers } from "./anglers";
import { createAnglerVisuals } from "./anglerVisuals";
import { createWater } from "./waterVisuals";
import { presets, type Quality } from "./quality";
import { hdrTarget, installSoftBloom, setGlowLayer } from "./glow";
import { bloomLook } from "./tone";
import { scatterConditions, scatterQuality } from "./scatter";
import { storeyed, strips } from "./holds";
import { architecture, ribbon, style } from "./architecture";
import { loadVillage } from "./village";
import { boxTriangles, setDrawnRelief } from "./drawnRelief";
import { architectureVisuals } from "./architectureVisuals";
import {
  colours as debugColours,
  type Layer,
  type Shapes,
} from "./debugShapes";

// How far from the player a shader warm-up looks (view.warm): the streets
// about them, not the far side of the world.
const warmReach = 120;
export async function create(
  canvas: HTMLCanvasElement,
  report: (fraction: number, step: string) => void = () => {},
): Promise<View> {
  // Workers make the procedural textures while the physics loads.
  const textured = prepareSurfaces();
  report(0.2, "Loading physics");
  const response = await fetch(wasm);
  if (!response.ok)
    throw Error("Havok WASM failed to load: " + response.status);
  const hk = await HavokPhysics({ wasmBinary: await response.arrayBuffer() });
  mark("physics");
  report(0.4, "Making materials");
  await textured;
  mark("textures");
  report(0.45, "Building the world");
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.81, 0.89, 0.94, 1);
  const camera = new FreeCamera("orbit", Vector3.Zero(), scene);
  // Exponential height fog; the atmosphere sets its colour and density each
  // frame, and a material plugin adds sun-side inscattering (src/sky.ts).
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0065;
  scene.fogColor = new Color3(0.81, 0.89, 0.94);
  // Far enough for the neighbouring city and the hills beyond it. The
  // mountains lie further still, and are drawn as if at this distance.
  camera.maxZ = 1600;
  camera.minZ = 0.08;
  camera.fov = 1.12;
  const materials = createMaterials(scene),
    atmosphere = createAtmosphere(scene),
    // Soft discs under figures where there is no shadow map (Low).
    blobs = createBlobShadows(scene),
    // Contact occlusion under built pieces and loose props.
    splats = createContactSplats(scene),
    effects = createEffects(scene),
    // Black magic's smoke, motes and marks (src/spellVisuals.ts).
    spellVisuals = createSpellVisuals(scene);
  const plugin = new HavokPlugin(false, hk);
  if (!scene.enablePhysics(new Vector3(0, -20, 0), plugin))
    throw Error("Havok failed to start");
  scene.getPhysicsEngine()!.setTimeStep(dt);
  mark("engine and materials");
  function mesh(b: Box, cast = true) {
    // Each box is finished by its shape and colour (src/materials.ts):
    // real-size texture coordinates, house fronts in whole storeys, and a
    // vertex shade for per-block variation and grime at the foot of walls.
    const finish = finishOf(b),
      uv = faceUVs(b, finish).map(([a, c, d, e]) => new Vector4(a, c, d, e));
    const m = MeshBuilder.CreateBox(
      "block",
      {
        width: b.w,
        height: b.h,
        depth: b.d,
        faceUV: uv,
        wrap: true,
      },
      scene,
    );
    const at = m.getVerticesData(VertexBuffer.PositionKind)!,
      colours = new Float32Array((at.length / 3) * 4);
    for (let i = 0; i < at.length / 3; i++)
      colours.set([...shade(b, b.y + at[i * 3 + 1]), 1], i * 4);
    m.setVerticesData(VertexBuffer.ColorKind, colours);
    m.position.set(b.x, b.y, b.z);
    m.rotation.x = b.angle;
    if (b.cross) m.rotation.y = Math.PI / 2;
    m.material = materials.paint(b.colour, finish);
    m.receiveShadows = true;
    // The ground and the boundary walls are too large to cast usefully.
    if (cast && Math.max(b.w, b.d) < 100) atmosphere.cast(m);
    return m;
  }
  // Static geometry is drawn in batches: every box that shares a material
  // within one 32 metre cell becomes a single mesh, solid or decoration
  // alike, and all of the solid boxes share one physics body. Returns the
  // function that removes the batch.
  const batch = (solid: Box[], drawn: Box[] = []) =>
    finish(batches(solid, drawn));
  // The same in steps, for a chunk put up while the game runs.
  function* batches(solid: Box[], drawn: Box[]): Generator<void, () => void> {
    const made = yield* boxBatches(
      scene,
      [...solid, ...drawn].filter((b) => !leafy.has(b)),
      (colour, finish) => materials.blend(colour, finish),
    );
    // The ground and boundary walls stay apart and cast no shadow.
    for (const m of made) if (!m.wide) atmosphere.cast(m.mesh);
    let release = () => {};
    if (solid.length) {
      const node = new TransformNode("static", scene),
        shape = new PhysicsShapeContainer(scene),
        parts: PhysicsShapeBox[] = [];
      for (const b of solid) {
        const part = new PhysicsShapeBox(
          Vector3.Zero(),
          Quaternion.Identity(),
          new Vector3(b.w, b.h, b.d),
          scene,
        );
        shape.addChild(
          part,
          new Vector3(b.x, b.y, b.z),
          Quaternion.RotationYawPitchRoll(
            b.cross ? Math.PI / 2 : 0,
            b.angle,
            0,
          ),
        );
        parts.push(part);
        if (parts.length % 24 === 0) yield;
      }
      const body = new PhysicsBody(
        node,
        PhysicsMotionType.STATIC,
        false,
        scene,
      );
      body.shape = shape;
      release = () => {
        body.dispose();
        shape.dispose();
        for (const part of parts) part.dispose();
        node.dispose();
      };
    }
    return () => {
      release();
      for (const m of made) m.mesh.dispose();
    };
  }
  // Markers, bars and tracers ignore lighting so they read at night.
  function flare(b: Box) {
    const m = mesh(b);
    m.material = materials.glow(b.colour);
    m.receiveShadows = false;
    return m;
  }
  // Loaded models carry no texture coordinates and take the smooth finish.
  const paint = (colour: string) => materials.paint(colour, "smooth");
  // House fronts from the village kit (src/village.ts), loading alongside
  // the models. Without it the procedural fronts stay.
  const villageReady = loadVillage(scene, atmosphere.cast).catch((e: Error) => {
    console.warn("Using procedural house fronts: " + e.message);
    return undefined;
  });
  report(0.7, "Loading models");
  // Everyone wears the imported characters (src/characterModel.ts).
  // ?figure=procedural brings back the generated figures, which are also the
  // fallback for any model that cannot load.
  const procedural =
    new URLSearchParams(location.search).get("figure") === "procedural";
  const figureModel = (name: string) =>
    procedural
      ? Promise.resolve(undefined)
      : loadCharacterModel(scene, name).catch((e: Error) => {
          console.warn("Using a procedural figure: " + e.message);
          return undefined;
        });
  const [library, ranger, rangerf, peasant, peasantf] = await Promise.all([
    loadAssets(scene, paint),
    figureModel("ranger"),
    figureModel("rangerf"),
    figureModel("peasant"),
    figureModel("peasantf"),
  ]);
  mark("models");
  report(0.9, "Preparing the scene");
  // Dress a collision box with a model whose origin is the base centre.
  function dress(m: Mesh, b: Box, id: string) {
    m.isVisible = false;
    const model = library.spawn(id);
    model.parent = m;
    model.position.y = -b.h / 2;
  }
  const buildings = buildVisuals(scene, mesh, {
    effects,
    paint: (colour) => materials.paint(colour, "detail"),
  });
  const renderAgents = patrolVisuals(
    mesh,
    scene,
    flare,
    atmosphere.cast,
    library,
    { ranger, rangerf, peasant, peasantf },
    paint,
  );
  const renderCombat = combatVisuals(mesh, scene, library, flare, paint),
    renderArc = bombArc(scene);
  // Crates that are pushed and the vault gate are drawn each frame and carry
  // no static physics body. The controller supports the player on them
  // geometrically.
  const riding = [...shifting];
  const platforms = riding.map((b) => ({ b, m: mesh(b) }));
  for (const { b, m } of platforms)
    if (pushables.includes(b)) dress(m, b, "prop.crate");
    else if (b === gate) dress(m, b, "prop.portcullis");
  const moving = new Set([...bots, ...crates, ...breakables, ...riding]);
  // With the decoration, and the storey ledges climbers hold on to.
  batch(
    solids.filter((b) => !moving.has(b)),
    [...decor, ...solids.filter(storeyed).flatMap((b) => strips(b))],
  );
  // Timber framing, stonework and battlements: drawn only, never solid.
  const ornament = architectureVisuals(
    scene,
    (colour) => materials.blend(colour, "detail"),
    atmosphere.cast,
  );
  mark("yard");
  const village = await villageReady;
  mark("house fronts");
  // Houses take kit fronts when the kit loaded; everything else, and every
  // house without it, the procedural dressing.
  const fronted = (b: Box) => !!village && style(b) === "house";
  const still = solids.filter((b) => !moving.has(b));
  ornament(
    architecture(
      still.filter((b) => !fronted(b)),
      solids,
    ),
  );
  village?.draw(still.filter(fronted), solids);
  // Climbers' feet keep to the drawn fronts and dressing, which stand
  // proud of the solids they climb.
  setDrawnRelief((b) =>
    fronted(b)
      ? village!.front(b)
      : [architecture([b], solids).flatMap(boxTriangles)],
  );
  mark("yard dressing");
  installCity();
  mark("city plan");
  // Contact occlusion from the town's standing boxes (src/weathering.ts).
  materials.ground([
    ...solids.filter((b) => !moving.has(b)),
    ...decor,
    ...[...city.values()].flatMap((c) => [...c.solid, ...c.detail]),
  ]);
  mark("contact shade");
  // Shop Row's furniture, lamps, signs, the witch's cauldron and the
  // moment her draught is drunk (src/interiorVisuals.ts).
  interiorVisuals(scene, {
    library,
    paint,
    glow: (colour) => materials.glow(colour),
    cast: atmosphere.cast,
    light: (at, o) => atmosphere.addTorchLight(at, o),
    effects,
  });
  // The riverside quarter's mill wheel and moored boats
  // (src/riversideVisuals.ts).
  riversideVisuals(scene, { paint, cast: atmosphere.cast });
  mark("interiors");
  // Barrels, stalls, carts, wells, lanterns, torches and banners about the
  // town (src/dressing.ts). Working out where they all go takes a while: it is
  // done while the menu is up, and by the time play begins.
  type Dressed = ReturnType<typeof dressingVisuals>;
  let town: Dressed | undefined;
  function* dressStreets() {
    const pieces = yield* dressingFor("crosswind");
    yield;
    town = dressingVisuals(
      scene,
      library,
      paint,
      atmosphere.cast,
      pieces,
      (at) => atmosphere.addTorchLight(at, { range: 7, intensity: 5 }),
    );
    water.soak(town.materials);
    yield;
    water.wells(pieces);
  }
  chores.add("streets", dressStreets());
  mark("street dressing");
  // Leeward's is worked out on the way there, a couple of milliseconds a
  // frame, and all at once for whoever starts beside it.
  let further: Dressed | undefined;
  const laying = dressingFor("leeward");
  function dressLeeward(p: { x: number; z: number }) {
    const off = outOf(leeward, p.x, p.z);
    if (further || off > 400) return;
    const until = performance.now() + (off < 90 ? Infinity : 2);
    do {
      const step = laying.next();
      if (!step.done) continue;
      further = dressingVisuals(
        scene,
        library,
        paint,
        atmosphere.cast,
        step.value,
      );
      return;
    } while (performance.now() < until);
  }
  const dressed = new Map<string, Box[]>();
  const loaded = new Map<string, () => void>(),
    fronting = new Map<string, () => void>();
  // Every town's chunks, and all of them again as plain blocks for as long
  // as they are too far off to stand in detail (src/farTowns.ts).
  const chunksAll = [...city.values(), ...leewardCity.values()],
    farTowns = createFarTowns(scene, [
      { chunks: city.values() },
      { chunks: leewardCity.values(), roof: "#5f6c76", slope: "#56636e" },
    ]);
  mark("far towns");
  // Leeward's ground lies there whether or not anything on it is drawn.
  batch([leewardSolids[0]]);
  // What a chunk's houses are fitted against: its own town's boxes, which
  // are not the ones in play while the player is in another.
  const home = solids.filter((b) => !moving.has(b)),
    standing = (c: Chunk) => (leewardCity.has(c.id) ? leewardSolids : home);
  // Who and what is about that birds fly from.
  const startles = (
    p: Parameters<View["draw"]>[0],
    combat: Parameters<View["draw"]>[5],
  ) =>
    disturbing(p, [
      ...(combat.patrol?.agents ?? []).map((a) => ({ at: a.pos, loud: 0.4 })),
      ...(combat.horses?.list ?? []).map((h) => ({
        at: h.pos,
        loud: Math.min(1.7, 0.2 + Math.abs(h.speed) * 0.15),
      })),
      ...combat.arrows.map((a) => ({ at: a.origin, loud: 0.5 })),
      ...combat.blasts.map((b) => ({ at: b, loud: 6 })),
    ]);
  let previousCell = "",
    wanted: Chunk[] = [];
  // Puts a chunk up, in steps of a millisecond or so.
  function* raise(c: Chunk): Generator<void, () => void> {
    if (!dressed.has(c.id)) {
      dressed.set(
        c.id,
        architecture(
          c.solid.filter((b) => !fronted(b) && !leafy.has(b)),
          standing(c),
        ),
      );
      yield;
    }
    const blocks = yield* batches(c.solid, [
      ...c.detail.filter((b) => !ribbon(b)),
      ...c.solid.filter(storeyed).flatMap((b) => strips(b)),
    ]);
    yield;
    const dress = ornament(dressed.get(c.id)!);
    return () => {
      blocks();
      dress();
    };
  }
  // Keeps the chunks about the player in detail: those close by built at
  // once, the rest in up to `ms` of a frame, nearest first, with the plain
  // blocks standing in till then, and after them the fronts of the houses
  // closest by. True once all of them stand.
  type Raising = { c: Chunk; work: Generator<void, () => void> };
  let raising: Raising | undefined,
    facing: Raising | undefined,
    // Whether all of it stood on the last frame, houses' trim included.
    settled = false;
  function stream(p: { x: number; y: number; z: number }, ms = 2.5) {
    const cell = Math.floor(p.x / 8) + "," + Math.floor(p.z / 8);
    if (cell !== previousCell) {
      previousCell = cell;
      country.begin(p.x, p.z);
      rocks.begin(p.x, p.z);
      meadow.begin(p.x, p.z);
      undergrowth.begin(p.x, p.z);
      wanted = visibleChunks(p, chunksAll, loaded);
      let gone = false;
      for (const [id, dispose] of loaded)
        if (!wanted.some((c) => c.id === id)) {
          dispose();
          loaded.delete(id);
          gone = true;
        }
      if (gone) farTowns.hide(new Set(loaded.keys()));
      // Kit house fronts on the chunks round the player only: further out
      // the houses keep their painted boxes, which read the same at range.
      for (const [id, dispose] of fronting) {
        const c = wanted.find((o) => o.id === id);
        if (!c || chunkDistance(c, p) > 40) {
          dispose();
          fronting.delete(id);
        }
      }
    }
    // Those in view come first, then the rest, so that they stand ready for
    // a turn of the head.
    const first = (list: Chunk[]) => {
      let best: Chunk | undefined,
        least = Infinity;
      for (const c of list) {
        const half = chunkSize / 2,
          rank =
            chunkDistance(c, p) +
            (sight.sees(c.x * chunkSize + half, 6, c.z * chunkSize + half, 26)
              ? 0
              : detail.reach);
        if (rank < least) {
          least = rank;
          best = c;
        }
      }
      return best;
    };
    const until = performance.now() + ms,
      stood = (r: Raising, take: () => void) => {
        // Unless it has been left behind meanwhile.
        if (!wanted.includes(r.c)) return take();
        loaded.set(r.c.id, take);
        farTowns.hide(new Set(loaded.keys()));
      };
    // Where the player is about to be is never waited for: one set down
    // somewhere stands among whole houses at once.
    for (;;) {
      const next = first(
        wanted.filter((c) => !loaded.has(c.id) && chunkDistance(c, p) < 24),
      );
      if (!next) break;
      const r = raising?.c === next ? raising : { c: next, work: raise(next) };
      if (r === raising) raising = undefined;
      stood(r, finish(r.work));
    }
    // Nor are the fronts of houses the player stands beside.
    if (village) {
      if (facing && chunkDistance(facing.c, p) < 10) {
        const { c, work } = facing;
        facing = undefined;
        fronting.set(c.id, finish(work));
      }
      for (const c of wanted)
        if (!fronting.has(c.id) && chunkDistance(c, p) < 10)
          fronting.set(
            c.id,
            village.draw(c.solid.filter(fronted), standing(c)),
          );
    }
    do {
      // The blocks of a chunk, two dozen at a time.
      if (!raising) {
        const next = first(wanted.filter((c) => !loaded.has(c.id)));
        if (next) raising = { c: next, work: raise(next) };
      }
      if (raising) {
        const step = raising.work.next();
        if (step.done) {
          const r = raising;
          raising = undefined;
          stood(r, step.value);
        }
        continue;
      }
      // Then the fronts of a chunk's houses, a house at a time.
      if (!village) return true;
      if (!facing) {
        const next = first(
          wanted.filter(
            (c) => !fronting.has(c.id) && chunkDistance(c, p) <= 32,
          ),
        );
        if (!next) return true;
        facing = {
          c: next,
          work: village.raise(next.solid.filter(fronted), standing(next)),
        };
      }
      const step = facing.work.next();
      if (!step.done) continue;
      const { id } = facing.c;
      facing = undefined;
      // Unless it has been left behind meanwhile.
      if (loaded.has(id)) fronting.set(id, step.value);
      else step.value();
    } while (performance.now() < until);
    return false;
  }
  // Rain: a recycled pool of streaks around the camera.
  // One streak drawn many times, so the rain costs one draw call.
  const streak = MeshBuilder.CreateBox(
    "rain",
    { width: 0.012, height: 0.55, depth: 0.012 },
    scene,
  );
  streak.material = materials.glow("#cedae0");
  streak.isPickable = false;
  streak.alwaysSelectAsActiveMesh = true;
  streak.setEnabled(false);
  const streaks = Array.from({ length: 140 }, (_, i) => {
    // Fixed scatter: each streak keeps its own column and phase.
    const a = i * 2.399963,
      r = 1.5 + ((i * 7) % 23) * 0.55;
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      phase: (i * 0.618) % 1,
    };
  });
  const drops = new Float32Array(streaks.length * 16);
  for (let i = 0; i < drops.length; i += 16)
    drops[i] = drops[i + 5] = drops[i + 10] = drops[i + 15] = 1;
  streak.thinInstanceSetBuffer("matrix", drops, 16, false);
  let fall = 0;
  function rain(
    amount: number,
    eye: { x: number; y: number; z: number },
    seconds: number,
  ) {
    fall = (fall + seconds * 1.6) % 1;
    const shown = Math.round(streaks.length * amount);
    streak.setEnabled(shown > 0);
    if (!shown) return;
    for (let i = 0; i < shown; i++) {
      const s = streaks[i],
        t = (s.phase + fall) % 1;
      drops[i * 16 + 12] = eye.x + s.x;
      drops[i * 16 + 13] = eye.y + 6 - t * 11;
      drops[i * 16 + 14] = eye.z + s.z;
    }
    streak.thinInstanceCount = shown;
    streak.thinInstanceBufferUpdated("matrix");
  }
  // Water: the tank's rippling, reflecting surface, the wells', and
  // caustics under them (src/waterVisuals.ts). The carried cell and the
  // ropes are drawn each frame from gameplay state.
  const water = createWater(scene, waters);
  // The street props' own, which some of the first things drawn share.
  water.soak([kitMaterial(scene, "atlas"), kitMaterial(scene, "vine")]);
  mark("water");
  // The castle and the windmill, and grass, flowers and moss in town
  // (src/natureVisuals.ts).
  const nature = createNature(scene, { shrubs: (l) => country.shrubs(l) });
  mark("grass");
  // The land out there, its road and its trees, the towns' own among them
  // (src/countryVisuals.ts, src/treeVisuals.ts).
  const country = createCountry(scene, { cast: (m) => atmosphere.cast(m) });
  // Boulders, crags and loose stones (src/rocks.ts).
  const rocks = createRocks(scene, { cast: (m) => atmosphere.cast(m) });
  // The grass and the crops standing on it (src/meadowVisuals.ts).
  const meadow = createMeadow(scene);
  // Ferns, ivy, dead leaves and toadstools on the floor of the woods
  // (src/undergrowth.ts).
  const undergrowth = createUndergrowth(scene);
  // Beams of light between the crowns, falling leaves, gnats and fireflies
  // (src/woodland.ts).
  const woodland = createWoodland(scene, country.sizeOf, undergrowth);
  // Rooks, starlings and pigeons about the fields, the parks and the trees
  // (src/birds.ts).
  // Squirrels, and the birds that keep to the woods (src/squirrels.ts,
  // src/woodBirds.ts).
  const squirrels = createSquirrels(scene, country.boughs, (m) =>
      atmosphere.cast(m),
    ),
    woodBirds = new WoodBirds({
      perches: country.perches,
      stem: (t) => squirrels.woods.stem(t),
      lean: treeSway,
      sees: (x, y, z) => sight.sees(x, y, z, 0.6),
    });
  let treeLife = 1,
    // Nothing in the trees minds the player, for the picture tour.
    tame = false,
    // One to be pictured close by, and the side it is seen from.
    filmed: { kind: string; on?: string; off: number } | undefined,
    side: number | undefined;
  const birds = createBirds(
    scene,
    () => birdCountry(country.perches),
    woodBirds,
  );
  // Puts the camera by the lowest of a kind, for the picture tour.
  function film(o: { kind: string; on?: string; off: number }) {
    const seen = [
        ...squirrels.list.map((q) => ({
          kind: "squirrel",
          on: q.place.on as string,
          x: q.pose.at[0],
          y: q.pose.at[1] + 0.12,
          z: q.pose.at[2],
        })),
        ...woodBirds.list.map((l) => ({
          kind: l.kind as string,
          on: l.from ? "air" : (l.seat.on as string),
          x: l.bird.pos.x,
          y: l.bird.pos.y + 0.08,
          z: l.bird.pos.z,
        })),
      ].filter((a) => a.kind === o.kind),
      f = seen.find((a) => a.on === o.on) ?? seen[0];
    if (!f) return;
    if (side === undefined) {
      let least = Infinity;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        let n = 0;
        for (let d = 0.6; d < o.off + 0.6; d += 0.3)
          if (treeNear(f.x - Math.sin(a) * d, f.z - Math.cos(a) * d, 0.6)) n++;
        if (n < least) {
          least = n;
          side = a;
        }
      }
    }
    const x = f.x - Math.sin(side!) * o.off,
      z = f.z - Math.cos(side!) * o.off;
    camera.position.set(x, Math.max(f.y + 0.25, terrainAt(x, z) + 0.45), z);
    camera.setTarget(new Vector3(f.x, f.y, f.z));
    camera.fov = 0.62;
  }
  // Deer, boar, foxes and rabbits (src/animals.ts).
  const animals = createAnimals(scene, wildLand, (m) => atmosphere.cast(m));
  chores.add("animals", animals.begin());
  mark("country");
  // Fish in the river and townsfolk paddling canoes (src/riverLifeVisuals.ts).
  const riverView = createRiverLifeVisuals(scene, {
    cast: (m) => atmosphere.cast(m),
    paint,
    models: { peasant, peasantf },
  });
  // Townsfolk fishing from the quays, the stages and the Gate Bridge
  // (src/anglerVisuals.ts).
  const anglerView = createAnglerVisuals(scene, {
    cast: (m) => atmosphere.cast(m),
    paint,
    models: { peasant, peasantf },
  });
  mark("river life");
  const cellMesh = mesh(cell.box);
  dress(cellMesh, cell.box, "prop.cell");
  // The relic's heart glows, so it reads at the bottom of the tank.
  const heart = flare(box(0, 0, 0, 0.306, 0.362, 0.306, "#ffcf70"));
  heart.parent = cellMesh;
  const lines = ropes.map(() => mesh(box(0, 0, 0, 0.05, 1, 0.05, "#cfa66b")));
  // The grapple's hook and rope, and the glints on the anchors
  // (src/grappleVisuals.ts).
  const grappling = createGrappleVisuals(scene, paint, (kind, at, n) =>
    effects.burst(kind, at, n),
  );
  const hit = new PhysicsRaycastResult();
  const rig = ranger ? modelRig(ranger.model) : makeRig();
  const hero = ranger
    ? createModelCharacter(scene, rig, ranger, { wear: ["hair"] })
    : { ...createCharacter(scene, rig, outfits.hero), grip() {} };
  // The hood, about the shoulders until it is pulled up (src/hood.ts).
  const hood =
    ranger && "wear" in hero ? createHood(scene, hero, ranger) : undefined;
  // Overlapping action: the skirt, the hood laid back and the hair trail
  // the body (src/clothVisuals.ts). Imported models only.
  const heroCloth = figureCloth(hero, rig, ranger, !!hood);
  const animator = new Animator(rig),
    driver = new PlayerDriver(),
    grounding = new Grounding(),
    footLock = new FootLock(),
    ladderLimbs = new LadderLimbs(),
    worldFit = new WorldFit(),
    parkourPose = new ParkourPose(),
    // The crouch before a jump, the float at its top, the knees taking the
    // landing (src/jumpPose.ts).
    jumpPose = new JumpPose();
  // The bomb whose fuse was last seen catch, for the spit of sparks.
  let caught: LitBomb | undefined;
  // The archer's form over the bow clips: pitched to the aim, the string
  // hand on the nock.
  const bowForm = new BowForm();
  const twoHands = new TwoHands();
  atmosphere.cast(hero.mesh);
  if (hood) atmosphere.cast(hood.mesh);
  const renderHorses = createHorses(scene, (m) => atmosphere.cast(m)),
    renderCarts = createCarts(scene, paint, (m) => atmosphere.cast(m));
  water.wade(hero.mesh);
  // The sheaths fitted to the hero's own body, and the sword's baldric laid
  // on it (src/holster.ts, src/baldric.ts).
  const worn = ranger
    ? modelSurface(ranger.model, rig, ["hood"])
    : figureSurface(rig, figureGeometry(rig, outfits.hero));
  const fits = fitSheaths(worn, rig);
  // The generated hero wears it under the cloak.
  const strapOn = ranger
    ? worn
    : figureSurface(
        rig,
        figureGeometry(rig, { ...outfits.hero, cloak: undefined }),
      );
  const strap = strapMesh(
    scene,
    hero.mesh,
    baldric(strapOn, fits.plane, fits.sword.band),
    paint,
  );
  atmosphere.cast(strap);
  const mount = { x: 0, y: 0, z: 0, tilt: 0, weight: 0 };
  // Graphics quality: shadows, grass, resolution, sky lighting and the
  // post-processing chain (ambient occlusion, shafts, bloom, grading).
  let pipeline: DefaultRenderingPipeline | undefined,
    occlusion: SSAO2RenderingPipeline | undefined;
  const imaging = scene.imageProcessingConfiguration;
  // Warm highlights, slightly cool shadows, a touch more colour overall.
  const curves = new ColorCurves();
  curves.globalSaturation = 12;
  curves.highlightsHue = 38;
  curves.highlightsDensity = 22;
  curves.highlightsSaturation = 10;
  curves.shadowsHue = 215;
  curves.shadowsDensity = 28;
  curves.shadowsSaturation = 8;
  curves.shadowsExposure = 4;
  // Each setting below would otherwise mark every material dirty on its
  // own: hold that back and mark them once at the end.
  const foresight = new Foresight(scene);
  function quality(q: Quality) {
    foresight.reset();
    scene.blockMaterialDirtyMechanism = true;
    try {
      configure(q);
    } finally {
      scene.blockMaterialDirtyMechanism = false;
    }
  }
  // Where the player last stood, for the blob under a leap.
  let stood = 0;
  function configure(q: Quality) {
    nature.quality(q);
    country.quality(q);
    rocks.quality(q);
    meadow.quality(q);
    undergrowth.quality(q);
    woodland.quality(q);
    birds.quality(q);
    squirrels.quality(q);
    treeLife = q.birds > 0 ? Math.min(1.2, q.woodland / 32 + 0.1) : 0;
    animals.quality(q);
    riverView.quality(q);
    anglerView.quality(q);
    blobs.enable(!q.shadows);
    water.quality(q);
    // Low settings (no shadows, no grass) burst half the particles.
    effects.detail(!q.shadows && !q.grass ? 0.5 : 1);
    materials.relief(q.relief);
    materials.weathering(q.weathering, q.post && q.ssao);
    splats.quality(q.weathering, q.post && q.ssao);
    // Low runs without image lighting; its figures skip the fine relief too.
    characterDetail(q.environment > 0);
    // Light through skin, leaves and cloth, and the rim on figures.
    scatterQuality(q);
    engine.setHardwareScalingLevel(q.scale);
    imaging.toneMappingEnabled = q.tone;
    imaging.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    imaging.exposure = q.tone ? 1.05 : 1;
    imaging.contrast = q.tone ? 1.12 : 1;
    imaging.colorCurvesEnabled = q.grade;
    imaging.colorCurves = curves;
    pipeline?.dispose();
    pipeline = undefined;
    occlusion?.dispose();
    occlusion = undefined;
    // Sky, shadows, light probe and shafts first: the shafts must sit ahead
    // of the pipeline's tone mapping.
    atmosphere.configure(q, camera, q.post, imaging.exposure);
    if (q.post && q.ssao && SSAO2RenderingPipeline.IsSupported) {
      // The scene is drawn into the occlusion pass's first target, so it
      // must be half float too, or every light over 1 is clipped there and
      // nothing reaches the bloom or the filmic shoulder.
      occlusion = new SSAO2RenderingPipeline(
        "ssao",
        scene,
        { ssaoRatio: 0.5, blurRatio: 1 },
        [camera],
        false,
        hdrTarget(engine),
      );
      occlusion.radius = 1.4;
      occlusion.totalStrength = 1.1;
      occlusion.base = 0.08;
      occlusion.samples = q.samples > 1 ? 24 : 16;
      occlusion.maxZ = 120;
      occlusion.minZAspect = 0.4;
      occlusion.expensiveBlur = true;
      occlusion.bilateralSoften = 0.04;
    }
    // --- Volumetric fog (src/volumetricFog.ts): after ambient occlusion,
    // before bloom and tone mapping. High and Ultra only. ---
    atmosphere.fog(q, camera);
    // --- end volumetric fog ---
    // --- Bloom and tone mapping (src/glow.ts, src/tone.ts): last in the
    // chain. The HDR pipeline blooms what is over the threshold, then tone
    // maps once with ACES filmic; without it the materials tone map their
    // own pixels and Medium's glow layer blooms the light sources. ---
    setGlowLayer(scene, camera, q.bloom === 1 && !q.post);
    if (q.post) {
      installSoftBloom();
      pipeline = new DefaultRenderingPipeline("post", true, scene, [camera]);
      pipeline.samples = q.samples;
      // Multisampling smooths edges on Ultra; FXAA does it otherwise.
      pipeline.fxaaEnabled = q.samples <= 1;
      // Bloom on light pushed over 1: lamps, flames, embers, the brew,
      // spell motes, blast flashes and the sun, not sunlit walls.
      pipeline.bloomEnabled = q.bloom === 2;
      pipeline.bloomThreshold = bloomLook.threshold;
      pipeline.bloomWeight = bloomLook.weight;
      pipeline.bloomKernel = bloomLook.kernel;
      pipeline.bloomScale = bloomLook.scale;
      pipeline.sharpenEnabled = true;
      pipeline.sharpen.edgeAmount = 0.18;
      pipeline.chromaticAberrationEnabled = false;
      pipeline.depthOfFieldEnabled = false;
      pipeline.imageProcessing.vignetteEnabled = true;
      pipeline.imageProcessing.vignetteWeight = 0.9;
      pipeline.imageProcessing.vignetteStretch = 0.2;
      pipeline.imageProcessing.vignetteColor = new Color4(0.06, 0.03, 0.02, 0);
    }
    // --- end bloom and tone mapping ---
    if (imaging.applyByPostProcess) settleImaging();
  }
  // Meshes drawn before under a preset that tone maps in the material keep
  // its vignette and colour grading switches once a post process does it
  // instead. There they do nothing, but they would make each of those
  // programs differ from a new mesh's alike in all else, and so compile
  // twice (src/warmup.ts).
  function settleImaging() {
    for (const m of scene.meshes)
      for (const sub of m.subMeshes ?? [])
        for (const w of sub._drawWrappers)
          if (
            w?.defines &&
            typeof w.defines === "object" &&
            "SAMPLER3DBGRMAP" in w.defines
          )
            Object.assign(w.defines, {
              VIGNETTEBLENDMODEMULTIPLY: false,
              SAMPLER3DGREENDEPTH: false,
              SAMPLER3DBGRMAP: false,
            });
  }
  quality(presets.medium);
  mark("player");
  // The shader programs made so far, by all that tells them apart.
  const programs = () =>
    Object.keys(
      (engine as unknown as { _compiledEffects: object })._compiledEffects,
    );
  // The meshes drawn with one of them.
  const drawnWith = (key: string) => [
    ...new Set(
      scene.meshes
        .filter((m) =>
          m.subMeshes?.some((sub) =>
            sub._drawWrappers.some((w) => w?.effect?.key === key),
          ),
        )
        .map((m) => m.name + " (" + m.material?.name + ")"),
    ),
  ];
  // Set by warm() while programs link: the next frame is not drawn.
  let withheld = false;
  const warmAt = new Vector3();
  // Development builds expose the scene for inspection in the console.
  if (import.meta.env.DEV) Object.assign(window, { scene });
  // Software renderers cannot afford shadows.
  const software = /swiftshader|llvmpipe|software|basic render/i.test(
    engine.getGlInfo().renderer ?? "",
  );
  let muzzle: { x: number; y: number; z: number } | undefined;
  let debugLines: Mesh[] = [],
    seenWarps = 0;
  // Seconds since the last blink.
  let blinkAge = Infinity;
  const counters = new SceneInstrumentation(scene),
    probe = new EngineInstrumentation(engine),
    renderer = String(engine.getGlInfo().renderer ?? "");
  const seenBlasts = new WeakSet<object>(),
    seenTraces = new WeakSet<object>();
  let wasSwimming = false,
    sparkTurn = 0,
    // How far the swimming figure pitches, eased from the simulation's.
    swimTilt = 0;
  // The tint and light shafts over the picture with the camera under water.
  const veil = underwaterVeil(canvas);
  return {
    name: "Babylon.js / Havok",
    sync: buildings.sync,
    ground(p) {
      plugin.raycast(
        new Vector3(p.x, p.y + 0.28, p.z),
        new Vector3(p.x, p.y - 1, p.z),
        hit,
      );
      if (
        hit.hasHit &&
        hit.hitNormalWorld.y > 0.6 &&
        hit.hitPointWorld.y <= p.y + (p.grounded ? 0.28 : 0.001)
      )
        return hit.hitPointWorld.y;
    },
    anim: () => animator.label,
    // Imported figures that loaded, of the four.
    assets:
      library.summary +
      " / " +
      [ranger, rangerf, peasant, peasantf].filter(Boolean).length +
      " figures",
    quality,
    // What the scene would draw checked as if drawn, in view or not: the
    // materials of every shown mesh with their instanced and shadow
    // variants, the water's mirror, the post processes and glow, each
    // started compiling if it is not (src/warmup.ts). Hidden meshes wait
    // for their turn, as they would have. The links run in parallel, off
    // the page, as long as nothing is drawn: a draw builds its programs
    // again on the GPU's own thread, and every query waits behind that. So
    // the scene is not drawn until all are linked, and the page keeps
    // answering meanwhile.
    warm(p) {
      // A few chunks at a time, so the page keeps answering.
      let ready = false;
      for (let i = 0; i < 6 && !ready; i++) ready = stream(p, 12);
      // What was left to do behind the menu, then the streets about the player.
      ready = chores.step(24) && ready;
      if (town) ready = town.ready(p) && ready;
      // The frames, shutters and doors of the houses close by.
      if (village) {
        let trim = false;
        for (let i = 0; i < 4 && !trim; i++)
          trim = village.update(countryside.night, p);
        ready = trim && ready;
      }
      if (further) ready = further.ready(p) && ready;
      ready = water.warm() && ready;
      riverView.warm(riverLife);
      animals.warm(p);
      anglerView.warm(anglers);
      warmAt.set(p.x, p.y, p.z);
      for (const m of scene.meshes)
        // Not the debug lines either: they are made anew each frame, so
        // one would always be found not ready.
        if (
          m.subMeshes?.length &&
          m.isEnabled() &&
          m.isVisible &&
          !debugLines.includes(m as Mesh)
        ) {
          // Not the far parts of the world: they wait for the walk there.
          const sphere = m.getBoundingInfo().boundingSphere;
          if (
            !m.infiniteDistance &&
            Vector3.Distance(sphere.centerWorld, warmAt) - sphere.radiusWorld >
              warmReach
          )
            continue;
          // Asked so that it starts building any program it lacks; its
          // answer is not waited on. Figures, hoods and horses that have just
          // come into the crowd say no until they are first drawn, and the
          // screen draws nothing until all say yes: it waited out the whole
          // limit (40 s) on entering the city and on every return to play.
          m.isReady(true);
        }
      // And whatever is out of reach or hidden, so that nothing waits for its
      // shader when it is first seen.
      ready = foresight.step(12) && ready;
      scene.activeCamera?.isReady(true);
      for (const layer of scene.effectLayers ?? [])
        if (!layer.isLayerReady()) ready = false;
      // Programs the draws made, and any that failed, count too.
      const effects = Object.values(
          (engine as unknown as { _compiledEffects: Record<string, Effect> })
            ._compiledEffects,
        ),
        done = effects.filter(
          (e) => e.isReady() || !!e.getCompilationError(),
        ).length;
      // Ready when every program is built: a check that starts one adds it
      // here unbuilt.
      ready &&= done === effects.length;
      withheld = !ready;
      return { ready, done, total: effects.length };
    },
    scale: (level) => engine.setHardwareScalingLevel(level),
    muzzle: () => muzzle,
    // One line mesh per debug layer, rebuilt on each call.
    debug(shapes: Shapes) {
      for (const m of debugLines) m.dispose();
      debugLines = [];
      for (const [layer, segments] of Object.entries(shapes)) {
        if (!segments?.length) continue;
        const colour = Color3.FromHexString(debugColours[layer as Layer]),
          tint = new Color4(colour.r, colour.g, colour.b, 1);
        const lines = MeshBuilder.CreateLineSystem(
          "debug " + layer,
          {
            lines: segments.map(([a, b]) => [
              new Vector3(a.x, a.y, a.z),
              new Vector3(b.x, b.y, b.z),
            ]),
            colors: segments.map(() => [tint, tint]),
          },
          scene,
        );
        lines.isPickable = false;
        // Drawn over the scene, so colliders inside walls still show.
        lines.renderingGroupId = 1;
        lines.applyFog = false;
        debugLines.push(lines);
      }
    },
    software,
    animals: animals.show,
    treeLife(calm, close) {
      tame = calm;
      filmed = close;
      side = undefined;
      return [
        ...squirrels.list.map((q) => ({
          kind: "squirrel",
          on: q.place.on as string,
          doing: q.doing as string,
          at: { x: q.pose.at[0], y: q.pose.at[1], z: q.pose.at[2] },
        })),
        ...woodBirds.list.map((l) => ({
          kind: l.kind as string,
          on: l.from ? "air" : l.seat.on,
          doing: l.bird.doing as string,
          at: { ...l.bird.pos },
        })),
      ]
        .map((o) => ({
          ...o.at,
          kind: o.kind,
          on: o.on,
          doing: o.doing,
          up: o.at.y - terrainAt(o.at.x, o.at.z),
        }))
        .sort((a, b) => a.up - b.up);
    },
    stats(gpu) {
      if (probe.captureGPUFrameTime !== gpu) probe.captureGPUFrameTime = gpu;
      // Only while someone measures: the timers cost a little themselves.
      if (gpu && !counters.captureActiveMeshesEvaluationTime) {
        counters.captureActiveMeshesEvaluationTime = true;
        counters.captureRenderTargetsRenderTime = true;
      }
      return {
        choosing: counters.activeMeshesEvaluationTimeCounter.lastSecAverage,
        targets: counters.renderTargetsRenderTimeCounter.lastSecAverage,
        calls: counters.drawCallsCounter.current,
        meshes: scene.meshes.length,
        active: scene.getActiveMeshes().length,
        chunks: loaded.size,
        settled,
        // Shader programs made so far: any made in play hold a frame up.
        programs: programs().length,
        // Where the flocks are, for the picture tour (tests/tour.cjs).
        flocks: birds.flocks.map((f) => ({
          kind: f.kind,
          on: f.settled ? f.site.kind : "air",
          x: f.birds[0].pos.x,
          y: f.birds[0].pos.y,
          z: f.birds[0].pos.z,
        })),
        // And the wild animals.
        animals: animals.list.map((a) => ({
          kind: a.kind,
          doing: a.doing,
          x: a.pos.x,
          y: a.pos.y,
          z: a.pos.z,
        })),
        // Nanoseconds, averaged over the last second. Zero when the
        // browser does not expose GPU timers.
        gpu: Math.max(0, probe.gpuFrameTimeCounter.lastSecAverage) / 1e6,
        scale: engine.getHardwareScalingLevel(),
        renderer,
      };
    },
    census: () => census(scene),
    programs,
    drawnWith,
    draw(p, v, y, t, fov, combat, seconds = 0) {
      laps.begin();
      // More of a frame where frames are long: fewer of them pass before the
      // player is there.
      settled = stream(p, Math.min(12, Math.max(2.5, seconds * 150)));
      laps.lap("stream");
      camera.fov = (fov * Math.PI) / 180;
      // Compare at the current render scale, or a scaled preset would
      // resize on every frame.
      const scaling = engine.getHardwareScalingLevel();
      if (
        engine.getRenderWidth() !== Math.floor(canvas.clientWidth / scaling) ||
        engine.getRenderHeight() !== Math.floor(canvas.clientHeight / scaling)
      )
        engine.resize();
      camera.position.set(v.x, v.y, v.z);
      // A full draw held too long wavers, and the view with it, so the
      // middle of the screen stays where the arrow would go.
      camera.rotation.set(t + combat.sway.pitch, y + combat.sway.yaw, 0);
      if (filmed) film(filmed);
      for (const { b, m } of platforms) m.position.set(b.x, b.y, b.z);
      const wet = combat.conditions.rain;
      rain(wet, v, seconds);
      // Sky, light, fog and materials all follow the hour and the weather.
      // The camera under a surface: a tank is clear, the river murky.
      const dunked = submerged(v),
        underwater = dunked ? (dunked.tank ? true : "murky") : false;
      veil.update(underwater, seconds);
      const now = sky(combat.conditions.hour, wet);
      atmosphere.update(now, p, underwater, wet);
      sight.update(camera, atmosphere.shade());
      // Smoke and dust are unlit sprites: dim them after dark.
      // A moonlit cloud is a dim blue grey, not black.
      const lit = 0.48 + 0.52 * now.daylight * (1 - 0.25 * wet);
      effects.light(
        lit * (1 - 0.14 * now.night),
        lit,
        lit * (1 + 0.06 * now.night),
      );
      countryside.night = now.night;
      countryside.rain = wet;
      countryside.woods.y = atmosphere.shadowed();
      // The grass parts round the player's legs, or the horse's.
      countryside.walker.set(p.x, p.y, p.z, combat.horses?.mine ? 1.15 : 0.55);
      // More of it while the menu is up than in play, where nothing should
      // be left.
      chores.step(seconds ? 2 : 8);
      town?.update(v, now.night, seconds);
      dressLeeward(p);
      further?.update(v, now.night, seconds);
      materials.update(now.night, wet);
      // A house's frames, shutters and doors a frame, or more where frames
      // are long.
      const until = performance.now() + Math.min(8, seconds * 60);
      let trim = !village;
      if (village)
        do trim = village.update(now.night, camera.position);
        while (!trim && performance.now() < until);
      settled &&= trim;
      characterConditions(now.night, wet);
      scatterConditions(now, wet, p);
      const about = startles(p, combat),
        dusk = (1 - Math.min(1, Math.abs(now.sun[1]) / 0.35)) * now.daylight;
      const wary = tame ? [] : about;
      squirrels.update(seconds, p, wary, { night: now.night, rain: wet });
      woodBirds.step(
        seconds,
        p,
        wary,
        { night: now.night, rain: wet },
        treeLife,
      );
      birds.update(seconds, p, about, { night: now.night, rain: wet, dusk });
      animals.update(seconds, p, about, { night: now.night, dusk });
      woodland.update(
        seconds,
        { night: now.night, rain: wet, daylight: now.daylight },
        p,
      );
      water.update(now, wet, seconds, p, p.tr.swim);
      riverView.update(riverLife, v, seconds, now.daylight);
      anglerView.update(anglers, v, seconds, now.daylight);
      cellMesh.position.set(cell.box.x, cell.box.y, cell.box.z);
      library.tick(v);
      ropes.forEach((r, i) => {
        // The rope runs from its anchor to the swinger's hands, or hangs.
        const ride = p.tr.ride;
        const held = ride?.kind === "rope" && ride.index === i;
        const k = held ? (ride.reach - hangHeight) / ride.reach : 0;
        const end = held
          ? {
              x: r.x + (p.x - r.x) * k,
              y: r.y + (p.y - r.y) * k,
              z: r.z + (p.z - r.z) * k,
            }
          : { x: r.x, y: r.y - r.length, z: r.z };
        const dx = end.x - r.x,
          dy = end.y - r.y,
          dz = end.z - r.z;
        const m = lines[i];
        m.position.set(r.x + dx / 2, r.y + dy / 2, r.z + dz / 2);
        m.scaling.y = Math.hypot(dx, dy, dz);
        m.rotation.set(
          Math.atan2(Math.hypot(dx, dz), -dy),
          Math.atan2(-dx, -dz),
          0,
        );
      });
      laps.lap("scenery");
      // Animation follows gameplay: sample the pose, then fit it to the world.
      // The body leans to the view only so far (see bodyPitch).
      const lean = Math.max(bodyPitch.up, Math.min(bodyPitch.down, t));
      const motion = driver.motion(seconds, p, combat, lean);
      // A flip is timed to the fall it is in, so it plays at its progress.
      if (motion.state === "Flip" && p.flipTicks)
        motion.step = 1 - p.flip / p.flipTicks;
      // On a ladder the clip follows the height up the rungs, not the clock.
      motion.step ??= ladderPhase(p);
      const pose = animator.update(seconds, motion);
      jumpPose.update(seconds, playerCue(p));
      jumpPose.apply(rig, pose);
      bowForm.apply(rig, pose, seconds, motion.upper, lean, bowString(combat));
      // The longsword's heavy blows and guard take the left hand to the hilt.
      twoHands.update(seconds, motion.upper, motion.scrub);
      twoHands.apply(rig, pose);
      // In a takedown the hands go to the target (src/takedownPose.ts).
      pairHands(rig, pose, p, combat.patrol);
      // Particles: dust from hard footfalls and landings, sparks where shots
      // land, fire and smoke from blasts, spray on hitting water.
      // A blink: mist and light rush in to a core where the player
      // reappears, then burst out of it as the figure grows back (see
      // blinkLook). Where they left is about where the camera now is, so a
      // wisp gathers there only when the camera is well clear of it. A
      // respawn resets the count to zero: that is not a blink.
      const blinked = p.tr.warps > seenWarps;
      if (p.tr.warps < seenWarps) blinkAge = Infinity;
      seenWarps = p.tr.warps;
      const wasAge = blinkAge;
      blinkAge += seconds;
      if (blinked) {
        blinkAge = 0;
        const core = blinkTarget(p, p);
        effects.burst("gather", core, 56);
        effects.burst("gatherMist", core, 16);
        effects.burst("pinch", core, 2);
        const from = p.tr.warpFrom;
        if (
          from &&
          Math.hypot(v.x - from.x, v.y - from.y - blinkCore, v.z - from.z) > 3
        )
          effects.burst("gather", { ...from, y: from.y + blinkCore }, 24);
      }
      if (wasAge < blinkTimes.gather && blinkAge >= blinkTimes.gather) {
        const core = { x: p.x, y: p.y + blinkCore, z: p.z };
        effects.burst("flare", core, 3);
        effects.burst("shock", core, 48);
        effects.burst("scatter", core, 16);
        effects.burst("motes", core, 34);
      }
      for (const event of animator.events) {
        if (event.startsWith("foot")) {
          if (p.state === "Sprint") effects.burst("dust", p, 3);
        } else if (event === "land") effects.burst("dust", p, 8);
        else if (event === "hardLand" || event === "roll")
          effects.burst("dust", p, 16);
        else if (event === "slide") effects.burst("dust", p, 22);
      }
      // A thin trail of dust behind a ground slide or a belly skid.
      if (
        (p.state === "Slide" || p.state === "ProneLand") &&
        p.grounded &&
        Math.random() < 0.3
      )
        effects.burst("dust", p, 2);
      for (const blast of combat.blasts) {
        if (seenBlasts.has(blast)) continue;
        seenBlasts.add(blast);
        // High in the air there is no ground for the ring and the scorch;
        // the lumps still fall to the floor below.
        const floor = floorAt(blast.x, blast.z, blast.y, 0.3),
          low = blast.y - floor < 2.5,
          rain = combat.conditions.rain;
        effects.blast(blast, blast.radius, floor, low, {
          x: 0.12 + 0.25 * rain,
          z: 0.06 + 0.1 * rain,
        });
      }
      // Sparks where a parry turned a blow aside.
      for (const spark of combat.sparks.splice(0))
        effects.burst("sparks", spark, 18);
      for (const trace of combat.traces) {
        if (seenTraces.has(trace)) continue;
        seenTraces.add(trace);
        // Shots only: ropes, distractions and arrows also draw traces.
        if (!trace.arrow && trace.life >= 3 && trace.life <= 7)
          effects.burst("sparks", trace.to, 7);
      }
      // A lit fuse spits sparks: one bomb a frame, in turn.
      if (combat.bombs.length) {
        const b = combat.bombs[sparkTurn++ % combat.bombs.length];
        effects.burst(
          "fuse",
          fuseTip(b.origin, b.turn ?? [0, 0, 0, 1], b.fuse, fuseTicks),
          4,
        );
      }
      if (p.tr.swim && !wasSwimming) {
        const pool = waterAt(p.x, p.z, p.y);
        if (pool)
          effects.burst("splash", { x: p.x, y: pool.surface, z: p.z }, 40);
      }
      wasSwimming = p.tr.swim;
      effects.update(seconds);
      spellVisuals.update(combat, p, seconds);
      // On a ladder the hands and feet go on its rungs (src/ladderLimbs.ts).
      const gripping =
        gripHands(rig, pose, p) || ladderLimbs.apply(rig, pose, p, seconds);
      if (!gripping)
        grounding.apply(
          rig,
          pose,
          seconds,
          p,
          p.state,
          p.grounded && !p.tr.action,
        );
      // Foot locking: a foot that comes to rest stays where it landed in
      // the world through starts, stops and turns (src/footLock.ts).
      footLock.apply(
        rig,
        pose,
        seconds,
        p,
        !gripping && p.grounded && !p.tr.action && lockable.has(p.state),
      );
      // Limbs bent back out of walls and props (src/worldFit.ts).
      worldFit.apply(
        rig,
        pose,
        seconds,
        p,
        fitting(p) && !gripping,
        fitOptions(combat, motion.upper, p, fits),
      );
      // Parkour (src/parkourPose.ts): the hands planted on a vaulted edge,
      // the lean out from a wall run, the hands clear of the ground in a
      // flip. It places the figure: an offset and a roll about its forward
      // axis. The camera follows the player, so it never rolls with it.
      const parkour = parkourPose.apply(rig, pose, p, seconds);
      // Hang the figure from a swing bar, easing in and out of the mount.
      const swing = swingMount(p, rig);
      if (swing) Object.assign(mount, swing);
      mount.weight = Math.min(
        1,
        Math.max(0, mount.weight + (swing ? 1 : -1) * seconds * 8),
      );
      const m = mount.weight * mount.weight * (3 - 2 * mount.weight);
      // Horses first, for the saddle the figure sits in.
      renderHorses(combat.horses, v, seconds);
      renderCarts(combat.horses, v);
      const horse = combat.horses?.mine,
        saddle = horse && sitting(horse, combat.horses!.lift),
        tilt = saddle ? saddle.tilt : mount.tilt * m;
      // In a blink the figure grows out of the core where it arrived.
      const figure = blinkFigure(blinkAge);
      const origin = {
        x: p.x + mount.x * m + parkour.x,
        y: p.y + mount.y * m + blinkCore * (1 - figure.tall) + parkour.y,
        z: p.z + mount.z * m + parkour.z,
      };
      if (saddle) {
        origin.x += Math.sin(p.facing) * saddle.ahead;
        origin.y += saddle.y;
        origin.z += Math.cos(p.facing) * saddle.ahead;
      }
      // Swimming under water the body pitches down into a dive or up to
      // the surface, about its middle rather than its feet.
      swimTilt += (p.swimPitch - swimTilt) * Math.min(1, seconds * 8);
      if (Math.abs(swimTilt) > 0.001) {
        // Turning about the feet would swing the hips; put them back.
        const hips = 0.95,
          back = Math.sin(swimTilt) * hips;
        origin.x -= Math.sin(p.facing) * back;
        origin.y += (1 - Math.cos(swimTilt)) * hips;
        origin.z -= Math.cos(p.facing) * back;
      }
      hero.root.position.set(origin.x, origin.y, origin.z);
      hero.root.rotation.set(tilt + swimTilt, p.facing, parkour.roll);
      hood?.update(combat.hood.pos);
      hero.root.scaling.set(figure.wide, figure.tall, figure.wide);
      // Hidden while it is a speck in a blink, and when the camera is
      // pressed up against the figure.
      hero.root.setEnabled(
        Math.hypot(v.x - p.x, v.z - p.z) >= 0.62 && figure.wide > 0.02,
      );
      // A blade going into its sheath or out of it: the hands on the hilt
      // and the scabbard.
      const blade =
        combat.sling.weapon === "bow" ? undefined : combat.sling.weapon;
      if (horse)
        rideAlong(rig, pose, horse, combat.horses!.lift, !combat.hood.moving);
      const free = !gripping && !p.tr.action && !p.tr.grip;
      const sheathing =
        blade &&
        sheathHands(rig, pose, blade, free ? combat.sling.pos : 0, fits);
      // Pulling a stuck arrow, the right hand on its shaft where it is
      // drawn; lighting a bomb, the match in the left on its fuse
      // (src/characterMotion.ts).
      const plucked = pluckHand(
        rig,
        pose,
        p,
        combat,
        combat.pluck && renderCombat.grip(combat, combat.pluck.s),
      );
      const lighting = lightHands(rig, pose, combat);
      worldFit.elbows(rig, pose);
      // Active ragdoll (src/ragdollVisuals.ts): the body folds round a blow
      // taken, unless held on a wall, a horse or in a takedown.
      bodyReaction(
        p,
        rig,
        seconds,
        { x: p.x, y: p.y, z: p.z, facing: p.facing },
        pose,
        {
          alive: true,
          held:
            !!p.tr.grip ||
            !!p.tr.ride ||
            !!combat.patrol?.takedowns.busy ||
            !!playerRide(combat.horses),
          fall: false,
        },
      );
      hero.apply(pose);
      // The clothes follow late, from where the root was just put.
      heroCloth?.update(
        seconds,
        pose,
        origin.x,
        origin.y,
        origin.z,
        p.facing,
        tilt,
      );
      // Fingers close round a held weapon and a handhold, and rest loosely
      // otherwise.
      const armed =
        combat.slot !== 0 &&
        !combat.build.active &&
        !p.tr.grip &&
        !p.tr.action &&
        !p.tr.dive &&
        !p.tr.swim &&
        !p.tr.carry;
      const holding = gripping || p.tr.grip ? handCurl(p) : 0;
      // A bow slung or a blade sheathed leaves the hand open.
      const fist = armed && !(combat.sling.weapon && combat.sling.onBack);
      // The left closes on the hilt with the right when both hold it.
      const both = fist ? twoHands.weight : 0;
      hero.grip(
        Math.max(holding, 0.15, both, lighting || saddle ? 0.85 : 0),
        fist ? 1 : Math.max(holding, 0.15, plucked, saddle ? 0.85 : 0),
      );
      // The weapon rides in the right palm.
      const solved = solve(rig, pose),
        facing = euler(
          (((saddle ? tilt : 0) + swimTilt) * 180) / Math.PI,
          (p.facing * 180) / Math.PI,
          (parkour.roll * 180) / Math.PI,
        ),
        turn = multiply(facing, solved.turn[index.RightHand]),
        palm = rotate(facing, solved.at[index.RightHand]),
        grip = rotate(turn, [0, -0.07, 0.02]);
      const hand = {
        at: {
          x: origin.x + (palm[0] + grip[0]) * figure.wide,
          y: origin.y + (palm[1] + grip[1]) * figure.tall,
          z: origin.z + (palm[2] + grip[2]) * figure.wide,
        },
        turn,
        scale: figure.wide,
        // How far behind the grip the nocked arrow sits on the string.
        nock: bowForm.back,
        // Where a bow slung for the run rides on the back.
        back: worldMount(backMount(rig, solved), facing, origin, figure),
        // The blade and its sheath, for the sword and the dagger.
        sheath: sheathing && {
          blade: worldMount(sheathing.blade, facing, origin, figure),
          seat: worldMount(sheathing.sheath, facing, origin, figure),
          band: fits.sword.band,
        },
        strap,
        // The slow match, from the left hand's grip to the fuse's end,
        // until a moment after the fuse catches.
        match:
          lighting && combat.lit!.light < bombTuning.catchTick + 8
            ? slowMatch(solved, lighting.fuse, facing, origin, figure)
            : undefined,
      };
      // The animator blends on from the pose without the fit.
      restoreBody(p, pose);
      worldFit.restore(pose);
      laps.lap("player");
      renderAgents(combat.patrol, seconds);
      laps.lap("people");
      if (p.grounded) stood = p.y;
      blobs.update(v, [
        { x: p.x, y: p.y, z: p.z, ground: stood, width: 0.95 },
        ...(combat.patrol?.agents ?? []).map((a) => ({
          ...a.pos,
          ground: a.climb ? a.climb.spot.foot.y : a.pos.y,
          width: 0.95,
        })),
        ...(combat.horses?.list ?? []).map((h) => ({
          ...h.pos,
          ground: h.pos.y,
          width: 2.1,
        })),
      ]);
      muzzle = renderCombat(p, combat, t, hand);
      grappling.update(
        p,
        hand.at,
        v,
        {
          x: Math.sin(y) * Math.cos(t),
          y: -Math.sin(t),
          z: Math.cos(y) * Math.cos(t),
        },
        seconds,
      );
      renderArc(combat.arc, combat.landing);
      // The fuse of a bomb lit in the hand spits sparks too, and as it
      // catches off the match it flares; till then the match smoulders.
      if (combat.lit) {
        const held = inHand(hand.at, hand.turn, hand.scale, gripBall),
          tip = fuseTip(held.at, held.turn, combat.lit.fuse, fuseTicks);
        if (burning(combat.lit)) {
          if (caught !== combat.lit) {
            caught = combat.lit;
            effects.burst("fuse", tip, 22);
            effects.burst("sparks", tip, 10);
          }
          effects.burst("fuse", tip, 3);
        } else if (hand.match && Math.random() < 0.4)
          effects.burst("fuse", hand.match.to, 1);
      }
      buildings.draw(combat.build);
      splats.update(
        [
          ...combat.build.pieces.flatMap((s) => s.bodies),
          ...[...crates, ...barrels, ...pushables].filter((b) =>
            solids.includes(b),
          ),
        ],
        solids,
      );
      laps.lap("things");
      // Not while programs link behind the loading screen (warm above).
      if (withheld) withheld = false;
      else scene.render();
      laps.lap("render");
      if (seconds) foresight.step(0.5);
      laps.lap("ahead");
    },
    dispose() {
      veil.dispose();
      engine.dispose();
    },
  };
}
