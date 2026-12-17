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
import { avatar, solids, decor, type Box } from "./world";
import { buildVisuals } from "./buildVisuals";
import { patrolVisuals } from "./patrolVisuals";
import { combatVisuals } from "./combatVisuals";
import { bots, crates } from "./combat";
import { dt, type View } from "./controller";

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
    if (!palette.has(b.colour)) {
      const mat = new StandardMaterial(b.colour, scene);
      mat.diffuseColor = Color3.FromHexString(b.colour);
      mat.specularColor = Color3.Black();
      palette.set(b.colour, mat);
    }
    m.material = palette.get(b.colour)!;
    return m;
  }
  const buildings = buildVisuals(scene, mesh);
  const renderAgents = patrolVisuals(mesh, scene);
  const renderCombat = combatVisuals(mesh, scene);
  for (const b of solids)
    if (![...bots, ...crates].includes(b))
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
  const hit = new PhysicsRaycastResult();
  const parts = avatar(0, 0, 0).map((b) => ({ b, m: mesh(b) }));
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
    draw(p, v, y, t, fov, combat) {
      stream(p);
      camera.fov = (fov * Math.PI) / 180;
      if (
        engine.getRenderWidth() !== canvas.clientWidth ||
        engine.getRenderHeight() !== canvas.clientHeight
      )
        engine.resize();
      camera.position.set(v.x, v.y, v.z);
      camera.rotation.set(t, y, 0);
      const grip = p.tr.grip;
      const striking = combat.swing > 0 && combat.weapon.mode === "melee";
      const ranged = combat.weapon.mode !== "melee";
      const strikePhase = Math.sin(
        (Math.PI * combat.swing) / (combat.heavy ? 24 : 12),
      );
      const tilt =
        p.state === "Roll"
          ? 2 * Math.PI * (1 - p.tr.frames / 25)
          : p.state === "Dive"
            ? 1.25
            : p.state === "Slide"
              ? -0.7
              : 0;
      const sy = Math.sin(tilt),
        cy = Math.cos(tilt);
      for (const { b, m } of parts) {
        const c = Math.cos(p.facing),
          s = Math.sin(p.facing);
        m.isVisible = Math.hypot(v.x - p.x, v.z - p.z) >= 0.62;
        m.rotation.y = p.facing;
        m.rotation.z = 0;
        m.rotation.x = tilt;
        m.scaling.y = p.height / 1.81;
        const arm = Math.abs(b.x) > 0.32;
        const reaching = arm && grip && grip.kind !== "path";
        const swing = reaching && grip.kind === "swing";
        const lateral = reaching && grip.kind === "pendulum";
        const reachY = lateral
          ? grip.pivot.y - p.y - 1.2
          : swing
            ? grip.b.y - p.y - 1.2
            : 0.55;
        const reachZ = swing ? (grip.b.z - p.z) * c : 0.4;
        const localY = b.y * m.scaling.y - p.height / 2;
        const localZ = reaching ? reachZ / 2 : b.z * cy + localY * sy;
        if (reaching) {
          m.rotation.x = Math.atan2(reachZ, reachY);
          const across = lateral
            ? (grip.pivot.x - p.x) * c - (grip.pivot.z - p.z) * s
            : 0;
          m.rotation.z = -Math.atan2(across, Math.hypot(reachY, reachZ));
          m.scaling.y = Math.hypot(reachZ, reachY, across) / b.h;
        }
        const combatArm =
          arm &&
          !grip &&
          !p.tr.action &&
          !p.tr.dive &&
          (ranged || combat.guard || striking);
        const extension = combatArm
          ? combat.guard
            ? 0.2
            : ranged
              ? 0.24
              : 0.33 * strikePhase
          : 0;
        if (combatArm)
          m.rotation.x = -(combat.guard
            ? 2.3
            : ranged
              ? 1.38
              : 1.6 * strikePhase);
        m.position.set(
          p.x +
            extension * s +
            b.x * c +
            localZ * s +
            (lateral ? (grip.pivot.x - p.x) / 2 : 0),
          p.y +
            (combatArm ? 0.19 : 0) +
            (reaching
              ? 1.2 + reachY / 2
              : p.height / 2 + localY * cy - b.z * sy),
          p.z +
            extension * c +
            localZ * c -
            b.x * s +
            (lateral ? (grip.pivot.z - p.z) / 2 : 0),
        );
      }
      renderAgents(combat.patrol);
      renderCombat(p, combat, t);
      buildings.draw(combat.build);
      scene.render();
    },
    dispose() {
      engine.dispose();
    },
  };
}
