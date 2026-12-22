import { afterAll, beforeAll, expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { move, spawn, type Player } from "../../src/controller";
import { Animator } from "../../src/animator";
import { BowForm } from "../../src/bowForm";
import { bowString } from "../../src/archery";
import { Grounding, PlayerDriver, gripHands } from "../../src/characterMotion";
import { fitSheaths, sheathHands } from "../../src/holster";
import { installCity } from "../../src/district";
import { installProps } from "../../src/props";
import { solids } from "../../src/world";
import {
  WorldFit,
  boxDistance,
  fitOptions,
  fitting,
  nearSolids,
} from "../../src/worldFit";
import {
  copyPose,
  restPose,
  solve,
  type Pose,
  type Vec,
} from "../../src/skeleton";
import { bodies, skin, type Body } from "./bodyVolume";
import { wornFigures } from "./wornSurface";

// The world fit (src/worldFit.ts): limbs drawn out of the solids near the
// player, run through the real sim and the renderer's pose passes in
// order, every skinned model measured by its own mesh.

const before = solids.length;
beforeAll(() => {
  installProps();
  installCity();
});
afterAll(() => {
  solids.splice(before);
});

type Step = { ticks: number; keys?: string[]; yaw?: number; jump?: boolean };
type Scene = { start: Partial<Player>; slot?: number; steps: Step[] };
const E = Math.PI / 2,
  S = Math.PI;
// Up against the west face (x = 6) of the yard's block at x 6..12.
const face = 6 - 0.32;
const taps = (key: string, n: number, gap = 20) =>
  Array.from({ length: n }, () => [
    { ticks: 3, keys: [key] },
    { ticks: gap },
  ]).flat();
const scenes: { [name: string]: Scene } = {
  "runs into a wall": {
    start: { x: 2.5, z: 8.5, facing: E },
    slot: 0,
    steps: [
      { ticks: 90, keys: ["KeyW"], yaw: E },
      { ticks: 30, yaw: E },
    ],
  },
  "sprints into a wall": {
    start: { x: 1, z: 8.5, facing: E },
    slot: 0,
    steps: [
      { ticks: 80, keys: ["KeyW", "ShiftLeft"], yaw: E },
      { ticks: 30, yaw: E },
    ],
  },
  "runs along a wall": {
    start: { x: face, z: 2.8 },
    slot: 0,
    steps: [{ ticks: 80, keys: ["KeyW"] }, { ticks: 20 }],
  },
  "turns on the spot at a wall": {
    start: { x: face, z: 7 },
    slot: 0,
    steps: ["KeyD", "KeyS", "KeyA", "KeyW"].flatMap((k) => [
      { ticks: 4, keys: [k] },
      { ticks: 24 },
    ]),
  },
  "lands beside a wall": {
    start: { x: face, z: 6, y: 2.5, grounded: false },
    slot: 0,
    steps: [{ ticks: 70 }],
  },
  "rolls into a wall": {
    start: { x: 3, z: 8.5, facing: E },
    slot: 0,
    steps: [
      { ticks: 20, keys: ["KeyW"], yaw: E },
      { ticks: 2, keys: ["KeyW", "KeyF"], yaw: E },
      { ticks: 45, keys: ["KeyW"], yaw: E },
    ],
  },
  "punches a wall": {
    start: { x: face, z: 7, facing: E },
    slot: 0,
    steps: [{ ticks: 10 }, ...taps("Fire", 4, 18)].map((s) => ({
      yaw: E,
      ...s,
    })),
  },
  "swings a sword at a wall": {
    start: { x: face, z: 7, facing: E },
    slot: 1,
    steps: [{ ticks: 20 }, ...taps("Fire", 4, 22)].map((s) => ({
      yaw: E,
      ...s,
    })),
  },
  "swings a sword beside a wall": {
    start: { x: face, z: 7 },
    slot: 1,
    steps: [{ ticks: 20 }, ...taps("Fire", 4, 22)],
  },
  "draws a bow at a wall": {
    start: { x: face, z: 7, facing: E },
    slot: 3,
    steps: [
      { ticks: 40, yaw: E },
      { ticks: 60, keys: ["Aim", "Fire"], yaw: E },
    ],
  },
  "draws a bow with a wall on the bow side": {
    start: { x: face, z: 7, facing: S },
    slot: 3,
    steps: [
      { ticks: 40, yaw: S },
      { ticks: 60, keys: ["Aim", "Fire"], yaw: S },
    ],
  },
};

type Model = Body & { fits: ReturnType<typeof fitSheaths>; pick: number[] };
let models: Model[] | undefined;
// Every third vertex of each figure, with its sheaths.
function figures() {
  if (models) return models;
  const worn = wornFigures();
  models = bodies().map((b, i) => ({
    ...b,
    fits: fitSheaths(worn[i].surface, worn[i].rig),
    pick: b.rest.map((_, k) => k).filter((k) => k % 3 === 0),
  }));
  return models;
}
const near: Parameters<typeof nearSolids>[3] = [];
const way: Vec = [0, 0, 0];
const toWorld = (p: Player, v: Vec): Vec => {
  const c = Math.cos(p.facing),
    n = Math.sin(p.facing);
  return [p.x + v[0] * c + v[2] * n, p.y + v[1], p.z - v[0] * n + v[2] * c];
};
// How deep the figure goes into the solids round it: any vertex, through
// any face but a top under it (the floor is the foot placement's).
function depth(b: Model, pose: Pose, p: Player) {
  const s = solve(b.rig, pose);
  nearSolids(p.x, p.y, p.z, near, 1.6);
  let deepest = 0;
  for (const i of b.pick) {
    const [x, y, z] = toWorld(p, skin(b, s, i));
    for (const { b: box } of near) {
      if (box.feature === "bot") continue;
      const d = boxDistance(box, x, y, z, way);
      if (d < -deepest && way[1] <= 0.6) deepest = -d;
    }
  }
  return deepest;
}
// The scene played through the sim and the renderer's passes, in the
// renderer's order, for each figure; `look` sees every frame's pose drawn
// as it would be, and the same frame without the fit.
function play(
  scene: Scene,
  look: (b: Model, pose: Pose, raw: Pose, p: Player, tick: number) => void,
  fit = true,
) {
  const c = new Combat();
  for (const g of c.bag) if (g) g.owned = true;
  if (scene.slot !== undefined) c.equip(scene.slot);
  // The weapon in hand from the start.
  c.unsheathe();
  const p = Object.assign(spawn(), scene.start);
  const driver = new PlayerDriver();
  const pipes = figures().map((b) => ({
    b,
    animator: new Animator(b.rig),
    bow: new BowForm(),
    ground: new Grounding(),
    fit: new WorldFit(),
  }));
  const raw = restPose();
  let tick = 0;
  for (const st of scene.steps)
    for (let i = 0; i < st.ticks; i++, tick++) {
      // "Run" held: moving is the run these scenes were made with.
      const keys = new Set([...(st.keys ?? []), "Run"]),
        yaw = st.yaw ?? p.facing;
      move(p, keys, yaw, !!st.jump && i === 0);
      c.step(p, keys, yaw, 0, { x: p.x, y: p.y + 1.6, z: p.z });
      const m = driver.motion(1 / 60, p, c, 0);
      for (const q of pipes) {
        const pose = q.animator.update(1 / 60, m);
        q.bow.apply(q.b.rig, pose, 1 / 60, m.upper, 0, bowString(c));
        const gripping = gripHands(q.b.rig, pose, p);
        if (!gripping)
          q.ground.apply(
            q.b.rig,
            pose,
            1 / 60,
            p,
            p.state,
            p.grounded && !p.tr.action,
          );
        copyPose(pose, raw);
        if (fit)
          q.fit.apply(
            q.b.rig,
            pose,
            1 / 60,
            p,
            fitting(p) && !gripping,
            fitOptions(c, m.upper, p, q.b.fits),
          );
        const blade = c.sling.weapon === "bow" ? undefined : c.sling.weapon;
        const free = !gripping && !p.tr.action && !p.tr.grip;
        for (const target of fit ? [pose, raw] : [pose])
          if (blade)
            sheathHands(
              q.b.rig,
              target,
              blade,
              free ? c.sling.pos : 0,
              q.b.fits,
            );
        if (fit) q.fit.elbows(q.b.rig, pose);
        look(q.b, pose, raw, p, tick);
        if (fit) q.fit.restore(pose);
      }
    }
}

for (const [name, scene] of Object.entries(scenes))
  it(`keeps the limbs out of the wall when the player ${name}`, () => {
    const worst: { [model: string]: number } = {};
    let raw = 0;
    play(scene, (b, pose, unfitted, p, tick) => {
      if (tick % 2) return;
      worst[b.name] = Math.max(worst[b.name] ?? 0, depth(b, pose, p));
      raw = Math.max(raw, depth(b, unfitted, p));
    });
    // Without the fit something goes in; with it nothing does.
    expect(raw).toBeGreaterThan(0.015);
    for (const d of Object.values(worst)) expect(d).toBeLessThan(0.015);
  }, 120000);

it("leaves every pose alone in open space", () => {
  // Running, sprinting, a jump, a stop and sword blows, nothing in reach
  // but the ground under the feet.
  const open: Scene = {
    // Up the market street from the spawn, clear of the stalls.
    start: { x: 64, z: -60 },
    slot: 1,
    steps: [
      { ticks: 40, keys: ["KeyW"] },
      { ticks: 40, keys: ["KeyW", "ShiftLeft"] },
      { ticks: 50, keys: ["KeyW"], jump: true },
      { ticks: 40 },
      ...taps("Fire", 3, 20),
    ],
  };
  let moved = 0;
  play(open, (b, pose, raw) => {
    const f = solve(b.rig, pose),
      r = solve(b.rig, raw);
    f.at.forEach((v, j) => {
      moved = Math.max(
        moved,
        Math.hypot(v[0] - r.at[j][0], v[1] - r.at[j][1], v[2] - r.at[j][2]),
      );
      // The same turn, either sign.
      const q = f.turn[j],
        o = r.turn[j];
      const d = Math.abs(q[0] * o[0] + q[1] * o[1] + q[2] * o[2] + q[3] * o[3]);
      moved = Math.max(moved, 1 - d);
    });
  });
  expect(moved).toBeLessThan(1e-9);
});

it("eases in and out of a wall without a jump", () => {
  // Run at a wall, stand there, run along it, then off it.
  const scene: Scene = {
    start: { x: 3, z: 8.5, facing: E },
    slot: 0,
    steps: [
      { ticks: 60, keys: ["KeyW"], yaw: E },
      { ticks: 30, yaw: E },
      { ticks: 50, keys: ["KeyA"], yaw: E },
      { ticks: 60, keys: ["KeyS"], yaw: E },
    ],
  };
  const ends = [7, 10, 13, 16];
  const last = new Map<string, { fit: Vec[]; raw: Vec[] }>();
  let jump = 0;
  play(scene, (b, pose, raw, p) => {
    const f = solve(b.rig, pose),
      r = solve(b.rig, raw);
    const now = {
      fit: ends.map((j) => toWorld(p, f.at[j])),
      raw: ends.map((j) => toWorld(p, r.at[j])),
    };
    const was = last.get(b.name);
    if (was)
      ends.forEach((_, k) => {
        // How much faster the hand or foot moves than it was drawn to: a
        // fit that follows the wall moves it slower, a pop faster.
        const step = (a: Vec[], c: Vec[]) =>
          Math.hypot(a[k][0] - c[k][0], a[k][1] - c[k][1], a[k][2] - c[k][2]);
        jump = Math.max(jump, step(now.fit, was.fit) - step(now.raw, was.raw));
      });
    last.set(b.name, now);
  });
  expect(jump).toBeLessThan(0.07);
});

it("takes its own changes back out of the pose once drawn", () => {
  const rig = figures()[0].rig;
  const animator = new Animator(rig),
    fit = new WorldFit();
  for (let i = 0; i < 30; i++) {
    const pose = animator.update(1 / 60, { state: "Run", speed: 6 });
    const copy = restPose();
    copyPose(pose, copy);
    // Face first into the wall at a run.
    fit.apply(rig, pose, 1 / 60, { x: face, y: 0, z: 7, facing: E }, true);
    if (i > 5) expect(fit.touched).toBe(true);
    fit.restore(pose);
    expect(pose.root).toEqual(copy.root);
    pose.q.forEach((q, k) => expect(q).toEqual(copy.q[k]));
  }
});

it("costs a small part of a frame", () => {
  const rig = figures()[0].rig;
  const animator = new Animator(rig);
  const poses = Array.from({ length: 30 }, () => {
    const p = restPose();
    copyPose(animator.update(1 / 60, { state: "Run", speed: 6 }), p);
    return p;
  });
  const work = restPose();
  const time = (stance: {
    x: number;
    y: number;
    z: number;
    facing: number;
  }) => {
    const fit = new WorldFit();
    const run = (n: number) => {
      for (let i = 0; i < n; i++) {
        copyPose(poses[i % 30], work);
        fit.apply(rig, work, 1 / 60, stance, true);
        fit.restore(work);
      }
    };
    run(600);
    const t = performance.now();
    run(3000);
    return (performance.now() - t) / 3000;
  };
  // Milliseconds a frame: in the open, and pressed into a wall at a run.
  expect(time({ x: 64, y: 0, z: -60, facing: 0 })).toBeLessThan(0.05);
  expect(time({ x: face, y: 0, z: 7, facing: E })).toBeLessThan(0.3);
});

it("leaves the drawing hand to the sheath and ties the bow hands together", () => {
  const c = new Combat();
  for (const g of c.bag) if (g) g.owned = true;
  c.equip(3);
  c.unsheathe();
  expect(fitOptions(c, "aim").linked).toBe(true);
  expect(fitOptions(c, "aim").free).toEqual([false, false]);
  c.equip(1);
  c.unsheathe();
  c.sling.sheathed("sword", false);
  c.sling.pos = 0.5;
  const o = fitOptions(c, "swordSheathe");
  expect(o.skip).toEqual([false, true]);
  expect(o.sheath?.blade).toBe("sword");
  // Nor in a takedown, whose hands go on the one taken down.
  expect(fitOptions(c, undefined).held).toBe(false);
  // Climbing, swimming and riding place the limbs themselves.
  const p = spawn();
  expect(fitting(p)).toBe(true);
  p.state = "Climb";
  expect(fitting(p)).toBe(false);
});
