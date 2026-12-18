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
  ImageProcessingConfiguration,
  Matrix,
  PBRMaterial,
  Quaternion,
  MeshBuilder,
  PhysicsAggregate,
  PhysicsShapeType,
  PhysicsRaycastResult,
  HavokPlugin,
} from "@babylonjs/core";
import { installCity, visibleChunks } from "./district";
import HavokPhysics from "@babylonjs/havok";
import wasm from "../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import { box, solids, decor, waters, type Box } from "./world";
import { createCharacter } from "./character";
import { Animator } from "./animator";
import {
  Grounding,
  PlayerDriver,
  gripHands,
  supportHand,
  swingMount,
} from "./characterMotion";
import { euler, index, makeRig, multiply, rotate, solve } from "./skeleton";
import { buildVisuals } from "./buildVisuals";
import { patrolVisuals } from "./patrolVisuals";
import { combatVisuals } from "./combatVisuals";
import { bots, crates } from "./combat";
import { dt, type View } from "./controller";
import { hangHeight, movers, ropes } from "./rides";
import { cell } from "./pool";
import { breakables, pushables, shifting } from "./props";
import { loadAssets } from "./assets";
import { createMaterials, tile } from "./materials";
import { createAtmosphere } from "./atmosphere";
import { createEffects } from "./effects";
import { sky } from "./daylight";
import { floorAt } from "./characterMotion";
import { lawns } from "./district";

export async function create(
  canvas: HTMLCanvasElement,
  report: (fraction: number, step: string) => void = () => {},
): Promise<View> {
  report(0.2, "Loading physics");
  const response = await fetch(wasm);
  if (!response.ok)
    throw Error("Havok WASM failed to load: " + response.status);
  const hk = await HavokPhysics({ wasmBinary: await response.arrayBuffer() });
  report(0.45, "Building the world");
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.81, 0.89, 0.94, 1);
  const camera = new FreeCamera("orbit", Vector3.Zero(), scene);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 33;
  scene.fogEnd = 59;
  scene.fogColor = new Color3(0.81, 0.89, 0.94);
  camera.maxZ = 90;
  camera.minZ = 0.08;
  camera.fov = 1.12;
  const materials = createMaterials(scene),
    atmosphere = createAtmosphere(scene),
    effects = createEffects(scene);
  const plugin = new HavokPlugin(false, hk);
  if (!scene.enablePhysics(new Vector3(0, -20, 0), plugin))
    throw Error("Havok failed to start");
  scene.getPhysicsEngine()!.setTimeStep(dt);
  const scrap = new Vector4(0, 0, 0.02, 0.02);
  function mesh(b: Box) {
    // Texture coordinates follow real size, so detail repeats every few
    // metres on any box. Large upright blocks get a windowed face.
    const building =
      b.h >= 6 && Math.min(b.w, b.d) >= 4 && !b.angle && !b.feature && !b.built;
    const u = building ? tile.facadeWidth : tile.detail,
      v = building ? tile.facadeHeight : tile.detail;
    const front = new Vector4(0, 0, b.w / u, b.h / v),
      side = new Vector4(0, 0, b.d / u, b.h / v),
      top = building ? scrap : new Vector4(0, 0, b.w / u, b.d / v);
    const m = MeshBuilder.CreateBox(
      "block",
      {
        width: b.w,
        height: b.h,
        depth: b.d,
        faceUV: [front, front, side, side, top, top],
        wrap: true,
      },
      scene,
    );
    m.position.set(b.x, b.y, b.z);
    m.rotation.x = b.angle;
    if (b.cross) m.rotation.y = Math.PI / 2;
    m.material = materials.paint(b.colour, building ? "facade" : "detail");
    m.receiveShadows = true;
    // The ground and the boundary walls are too large to cast usefully.
    if (Math.max(b.w, b.d) < 100) atmosphere.cast(m);
    return m;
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
  report(0.7, "Loading models");
  const library = await loadAssets(scene, paint);
  report(0.9, "Preparing the scene");
  // Dress a collision box with a model whose origin is the base centre.
  function dress(m: Mesh, b: Box, id: string) {
    m.isVisible = false;
    const model = library.spawn(id);
    model.parent = m;
    model.position.y = -b.h / 2;
  }
  const buildings = buildVisuals(scene, mesh);
  const renderAgents = patrolVisuals(mesh, scene, flare, atmosphere.cast);
  const renderCombat = combatVisuals(mesh, scene, library, flare);
  // Moving platforms are drawn each frame and carry no static physics body.
  // The controller supports the player on them geometrically.
  const riding = [...movers.map((m) => m.box), ...shifting];
  const platforms = riding.map((b) => ({ b, m: mesh(b) }));
  for (const { b, m } of platforms)
    if (pushables.includes(b)) dress(m, b, "prop.crate");
  for (const b of solids)
    if (![...bots, ...crates, ...breakables, ...riding].includes(b))
      new PhysicsAggregate(mesh(b), PhysicsShapeType.BOX, { mass: 0 }, scene);
  decor.forEach(mesh);
  installCity();
  const loaded = new Map<string, () => void>();
  let previousCell = "";
  function stream(p: Parameters<typeof visibleChunks>[0]) {
    const cell = Math.floor(p.x / 32) + "," + Math.floor(p.z / 32);
    if (cell === previousCell) return;
    previousCell = cell;
    const chunks = visibleChunks(p);
    for (const [id, dispose] of loaded)
      if (!chunks.some((c) => c.id === id)) {
        dispose();
        loaded.delete(id);
      }
    for (const c of chunks) {
      if (loaded.has(c.id)) continue;
      const groups = new Map<string, Mesh[]>();
      const bodies: PhysicsAggregate[] = [];
      const meshes: Mesh[] = [];
      for (const b of [...c.solid, ...c.detail]) {
        const m = mesh(b);
        if (c.solid.includes(b)) {
          bodies.push(
            new PhysicsAggregate(m, PhysicsShapeType.BOX, { mass: 0 }, scene),
          );
          meshes.push(m);
        } else {
          if (!groups.has(b.colour)) groups.set(b.colour, []);
          groups.get(b.colour)!.push(m);
        }
      }
      for (const group of groups.values()) {
        const merged = Mesh.MergeMeshes(group, true, true)!;
        merged.receiveShadows = true;
        atmosphere.cast(merged);
        meshes.push(merged);
      }
      loaded.set(c.id, () => {
        for (const b of bodies) b.dispose();
        for (const m of meshes) m.dispose();
      });
    }
  }
  // Rain: a recycled pool of streaks around the camera.
  const streaks = Array.from({ length: 140 }, (_, i) => {
    const m = MeshBuilder.CreateBox(
      "rain",
      { width: 0.012, height: 0.55, depth: 0.012 },
      scene,
    );
    m.material = materials.glow("#cedae0");
    m.isPickable = false;
    m.setEnabled(false);
    // Fixed scatter: each streak keeps its own column and phase.
    const a = i * 2.399963,
      r = 1.5 + ((i * 7) % 23) * 0.55;
    return {
      m,
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      phase: (i * 0.618) % 1,
    };
  });
  let fall = 0;
  function rain(
    amount: number,
    eye: { x: number; y: number; z: number },
    seconds: number,
  ) {
    fall = (fall + seconds * 1.6) % 1;
    const shown = Math.round(streaks.length * amount);
    streaks.forEach((s, i) => {
      s.m.setEnabled(i < shown);
      if (i >= shown) return;
      const t = (s.phase + fall) % 1;
      s.m.position.set(eye.x + s.x, eye.y + 6 - t * 11, eye.z + s.z);
    });
  }
  // Water: a dim volume under a glossy, rippling surface. The carried cell
  // and the ropes are drawn each frame from gameplay state.
  const ripples = materials.bump.clone();
  const surfaces = waters.map((w) => {
    const depth = w.surface - w.floor;
    const volume = mesh(
      box(w.x, w.floor + depth / 2, w.z, w.w, depth - 0.02, w.d, "#2f8fb0"),
    );
    volume.visibility = 0.28;
    volume.isPickable = volume.receiveShadows = false;
    const sheet = MeshBuilder.CreateGround(
      "water",
      { width: w.w, height: w.d },
      scene,
    );
    sheet.position.set(w.x, w.surface, w.z);
    const m = new PBRMaterial("water", scene);
    m.albedoColor = new Color3(0.03, 0.2, 0.3);
    m.metallic = 0;
    m.roughness = 0.12;
    m.alpha = 0.62;
    m.backFaceCulling = false;
    m.environmentIntensity = 0.6;
    const waves = ripples.clone();
    waves.uScale = w.w / 3;
    waves.vScale = w.d / 3;
    waves.level = 0.7;
    m.bumpTexture = waves;
    sheet.material = m;
    sheet.isPickable = false;
    sheet.receiveShadows = true;
    return waves;
  });
  // Grass: one blade drawn many times in the parks and south of the yard.
  const blade = MeshBuilder.CreateBox(
    "grass",
    { width: 0.07, height: 0.42, depth: 0.02 },
    scene,
  );
  blade.material = materials.paint("#4f9a55", "smooth");
  blade.isPickable = false;
  blade.receiveShadows = true;
  {
    const places: number[] = [];
    let seed = 91;
    const next = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (const lawn of lawns)
      for (let i = 0; i < lawn.n; i++) {
        const a = next() * Math.PI * 2,
          r = Math.sqrt(next()) * lawn.r;
        const x = lawn.x + Math.cos(a) * r,
          z = lawn.z + Math.sin(a) * r,
          size = 0.6 + next() * 0.9;
        // Only on open ground.
        if (floorAt(x, z, 100, 0) !== 0) continue;
        const m = Matrix.Compose(
          new Vector3(size, size, size),
          Quaternion.RotationYawPitchRoll(next() * 3, (next() - 0.5) * 0.5, 0),
          new Vector3(x, 0.2 * size, z),
        );
        places.push(...m.asArray());
      }
    blade.thinInstanceSetBuffer("matrix", new Float32Array(places), 16, true);
  }
  const cellMesh = mesh(cell.box);
  dress(cellMesh, cell.box, "prop.cell");
  const lines = ropes.map(() => mesh(box(0, 0, 0, 0.05, 1, 0.05, "#cfa66b")));
  const hit = new PhysicsRaycastResult();
  const rig = makeRig();
  const hero = createCharacter(scene, rig, {
    body: "#182e42",
    limbs: "#475f74",
    head: "#ff672d",
    trim: "#ff672d",
  });
  const animator = new Animator(rig),
    driver = new PlayerDriver(),
    grounding = new Grounding();
  atmosphere.cast(hero.mesh);
  let support = 0;
  const mount = { x: 0, y: 0, z: 0, tilt: 0, weight: 0 };
  // Graphics quality: shadows, grass, resolution and post-processing.
  let pipeline: DefaultRenderingPipeline | undefined;
  const imaging = scene.imageProcessingConfiguration;
  function quality(level: "low" | "medium" | "high") {
    atmosphere.setShadows(
      level === "high" ? 2048 : level === "medium" ? 1024 : 0,
    );
    blade.setEnabled(level !== "low");
    engine.setHardwareScalingLevel(level === "low" ? 1.25 : 1);
    imaging.toneMappingEnabled = level !== "low";
    imaging.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    imaging.exposure = level === "low" ? 1 : 1.1;
    pipeline?.dispose();
    pipeline = undefined;
    if (level === "high") {
      pipeline = new DefaultRenderingPipeline("post", true, scene, [camera]);
      pipeline.fxaaEnabled = true;
      pipeline.bloomEnabled = true;
      pipeline.bloomThreshold = 0.82;
      pipeline.bloomWeight = 0.28;
      pipeline.bloomScale = 0.5;
      pipeline.imageProcessing.vignetteEnabled = true;
      pipeline.imageProcessing.vignetteWeight = 1.1;
    }
  }
  quality("medium");
  // Development builds expose the scene for inspection in the console.
  if (import.meta.env.DEV) Object.assign(window, { scene });
  // Software renderers cannot afford shadows.
  const software = /swiftshader|llvmpipe|software|basic render/i.test(
    engine.getGlInfo().renderer ?? "",
  );
  const seenBlasts = new WeakSet<object>(),
    seenTraces = new WeakSet<object>();
  let wasSwimming = false,
    drift = 0;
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
    assets: library.summary,
    quality,
    software,
    draw(p, v, y, t, fov, combat, seconds = 0) {
      stream(p);
      camera.fov = (fov * Math.PI) / 180;
      if (
        engine.getRenderWidth() !== canvas.clientWidth ||
        engine.getRenderHeight() !== canvas.clientHeight
      )
        engine.resize();
      camera.position.set(v.x, v.y, v.z);
      camera.rotation.set(t, y, 0);
      for (const { b, m } of platforms) m.position.set(b.x, b.y, b.z);
      const wet = combat.conditions.rain;
      rain(wet, v, seconds);
      // Sky, light, fog and materials all follow the hour and the weather.
      const underwater = waters.some(
        (w) =>
          v.y < w.surface &&
          Math.abs(v.x - w.x) < w.w / 2 &&
          Math.abs(v.z - w.z) < w.d / 2,
      );
      const now = sky(combat.conditions.hour, wet);
      atmosphere.update(now, p, underwater, wet);
      materials.update(now.night, wet);
      drift += seconds;
      for (const waves of surfaces) {
        waves.uOffset = drift * 0.03;
        waves.vOffset = drift * 0.021;
      }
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
      // Animation follows gameplay: sample the pose, then fit it to the world.
      const motion = driver.motion(seconds, p, combat, t);
      const pose = animator.update(seconds, motion);
      // Particles: dust from hard footfalls and landings, sparks where shots
      // land, fire and smoke from blasts, spray on hitting water.
      for (const event of animator.events) {
        if (event.startsWith("foot")) {
          if (p.state === "Sprint") effects.burst("dust", p, 3);
        } else if (event === "land") effects.burst("dust", p, 8);
        else if (event === "hardLand" || event === "roll")
          effects.burst("dust", p, 16);
      }
      for (const blast of combat.blasts) {
        if (seenBlasts.has(blast)) continue;
        seenBlasts.add(blast);
        effects.burst("flash", blast, 22);
        effects.burst("smoke", blast, 34);
        effects.burst("sparks", blast, 30);
        const floor = floorAt(blast.x, blast.z, blast.y, 0.3);
        if (blast.y - floor < 2.5)
          effects.scorch(
            { x: blast.x, y: floor, z: blast.z },
            blast.radius * 0.6,
          );
      }
      for (const trace of combat.traces) {
        if (seenTraces.has(trace)) continue;
        seenTraces.add(trace);
        // Shots only: ropes and distractions also draw traces.
        if (trace.life >= 3 && trace.life <= 7)
          effects.burst("sparks", trace.to, 7);
      }
      if (p.tr.swim && !wasSwimming) {
        const pool = waters.find(
          (w) => Math.abs(p.x - w.x) < w.w / 2 && Math.abs(p.z - w.z) < w.d / 2,
        );
        if (pool)
          effects.burst("splash", { x: p.x, y: pool.surface, z: p.z }, 40);
      }
      wasSwimming = p.tr.swim;
      effects.update(seconds);
      const gripping = gripHands(rig, pose, p);
      if (!gripping)
        grounding.apply(
          rig,
          pose,
          seconds,
          p,
          p.state,
          p.grounded && !p.tr.action,
        );
      const aimed = !gripping && !!motion.upper?.match(/^(aim|shoot)/);
      support += ((aimed ? 1 : 0) - support) * Math.min(1, seconds * 10);
      supportHand(rig, pose, combat.slot, t, support);
      // Hang the figure from a swing bar, easing in and out of the mount.
      const swing = swingMount(p, rig);
      if (swing) Object.assign(mount, swing);
      mount.weight = Math.min(
        1,
        Math.max(0, mount.weight + (swing ? 1 : -1) * seconds * 8),
      );
      const m = mount.weight * mount.weight * (3 - 2 * mount.weight);
      const origin = {
        x: p.x + mount.x * m,
        y: p.y + mount.y * m,
        z: p.z + mount.z * m,
      };
      hero.root.position.set(origin.x, origin.y, origin.z);
      hero.root.rotation.set(mount.tilt * m, p.facing, 0);
      hero.root.setEnabled(Math.hypot(v.x - p.x, v.z - p.z) >= 0.62);
      hero.apply(pose);
      // The weapon rides in the right palm.
      const solved = solve(rig, pose),
        facing = euler(0, (p.facing * 180) / Math.PI),
        turn = multiply(facing, solved.turn[index.RightHand]),
        palm = rotate(facing, solved.at[index.RightHand]),
        grip = rotate(turn, [0, -0.07, 0.02]);
      const hand = {
        at: {
          x: origin.x + palm[0] + grip[0],
          y: origin.y + palm[1] + grip[1],
          z: origin.z + palm[2] + grip[2],
        },
        turn,
      };
      renderAgents(combat.patrol, seconds);
      renderCombat(p, combat, t, hand);
      buildings.draw(combat.build);
      scene.render();
    },
    dispose() {
      engine.dispose();
    },
  };
}
