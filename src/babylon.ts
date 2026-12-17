import {
  Mesh,
  Engine,
  Scene,
  FreeCamera,
  HemisphericLight,
  Vector3,
  Color3,
  Color4,
  StandardMaterial,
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

export async function create(canvas: HTMLCanvasElement): Promise<View> {
  const response = await fetch(wasm);
  if (!response.ok)
    throw Error("Havok WASM failed to load: " + response.status);
  const hk = await HavokPhysics({ wasmBinary: await response.arrayBuffer() });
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
  new HemisphericLight("sky", new Vector3(0.5, 1, 0.3), scene);
  const plugin = new HavokPlugin(false, hk);
  if (!scene.enablePhysics(new Vector3(0, -20, 0), plugin))
    throw Error("Havok failed to start");
  scene.getPhysicsEngine()!.setTimeStep(dt);
  const palette = new Map<string, StandardMaterial>();
  function mesh(b: Box) {
    const m = MeshBuilder.CreateBox(
      "block",
      { width: b.w, height: b.h, depth: b.d },
      scene,
    );
    m.position.set(b.x, b.y, b.z);
    m.rotation.x = b.angle;
    if (b.cross) m.rotation.y = Math.PI / 2;
    m.material = paint(b.colour);
    return m;
  }
  // One shared material per palette colour, for boxes and loaded models.
  function paint(colour: string) {
    if (!palette.has(colour)) {
      const mat = new StandardMaterial(colour, scene);
      mat.diffuseColor = Color3.FromHexString(colour);
      mat.specularColor = Color3.Black();
      palette.set(colour, mat);
    }
    return palette.get(colour)!;
  }
  const library = await loadAssets(scene, paint);
  // Dress a collision box with a model whose origin is the base centre.
  function dress(m: Mesh, b: Box, id: string) {
    m.isVisible = false;
    const model = library.spawn(id);
    model.parent = m;
    model.position.y = -b.h / 2;
  }
  const buildings = buildVisuals(scene, mesh);
  const renderAgents = patrolVisuals(mesh, scene);
  const renderCombat = combatVisuals(mesh, scene, library);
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
      for (const group of groups.values())
        meshes.push(Mesh.MergeMeshes(group, true, true)!);
      loaded.set(c.id, () => {
        for (const b of bodies) b.dispose();
        for (const m of meshes) m.dispose();
      });
    }
  }
  // Rain: a recycled pool of streaks around the camera, and closer fog.
  const clear = new Color3(0.81, 0.89, 0.94),
    storm = new Color3(0.52, 0.6, 0.67);
  const streaks = Array.from({ length: 140 }, (_, i) => {
    const m = MeshBuilder.CreateBox(
      "rain",
      { width: 0.012, height: 0.55, depth: 0.012 },
      scene,
    );
    m.material = (palette.get("#cedae0") ??
      mesh(box(0, -50, 0, 0.1, 0.1, 0.1, "#cedae0")).material)!;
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
    const sky = Color3.Lerp(clear, storm, amount);
    scene.clearColor.set(sky.r, sky.g, sky.b, 1);
    scene.fogColor.copyFrom(sky);
    scene.fogEnd = 59 - 21 * amount;
    scene.fogStart = 33 - 19 * amount;
    fall = (fall + seconds * 1.6) % 1;
    const shown = Math.round(streaks.length * amount);
    streaks.forEach((s, i) => {
      s.m.setEnabled(i < shown);
      if (i >= shown) return;
      const t = (s.phase + fall) % 1;
      s.m.position.set(eye.x + s.x, eye.y + 6 - t * 11, eye.z + s.z);
    });
  }
  // Water is a translucent block. The carried cell and the ropes are drawn
  // each frame from gameplay state.
  for (const w of waters) {
    const depth = w.surface - w.floor;
    const m = mesh(
      box(w.x, w.floor + depth / 2, w.z, w.w, depth, w.d, "#2f8fb0"),
    );
    m.visibility = 0.45;
    m.isPickable = false;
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
  let support = 0;
  const mount = { x: 0, y: 0, z: 0, tilt: 0, weight: 0 };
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
      rain(combat.conditions.rain, v, seconds);
      // Under the surface the view closes in and turns blue.
      if (
        waters.some(
          (w) =>
            v.y < w.surface &&
            Math.abs(v.x - w.x) < w.w / 2 &&
            Math.abs(v.z - w.z) < w.d / 2,
        )
      ) {
        scene.fogColor.set(0.16, 0.45, 0.58);
        scene.clearColor.set(0.16, 0.45, 0.58, 1);
        scene.fogStart = 1;
        scene.fogEnd = 16;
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
