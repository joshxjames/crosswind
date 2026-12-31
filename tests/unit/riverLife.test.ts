import { afterEach, expect, it, vi } from "vitest";
import { river, riverDistance } from "../../src/nature";
import { riverWater } from "../../src/river";
import {
  canoeTuning,
  fishTuning,
  hullGap,
  inFrom,
  keel,
  pushOff,
  RiverLife,
  riverObstacles,
  stretch,
  swimmable,
  type Body,
} from "../../src/riverLife";

const dt = 1 / 60;
vi.setConfig({ testTimeout: 60_000 });
const standing = riverObstacles.length;
afterEach(() => riverObstacles.splice(standing));

it("keeps every fish in the water, under the surface and over the bed", () => {
  const life = new RiverLife(3);
  for (let i = 0; i < 60 * 60; i++) {
    life.step(dt);
    if (i % 30) continue;
    for (const s of life.schools)
      for (const f of s.fish) {
        const w = riverWater(f.x, f.z);
        expect(swimmable(f.x, f.z)).toBeDefined();
        expect(f.y).toBeLessThanOrEqual(w!.surface - fishTuning.under + 1e-6);
        expect(f.y).toBeGreaterThanOrEqual(w!.floor + fishTuning.above - 1e-6);
      }
  }
});

it("has fish facing upstream as they hold against the current", () => {
  const life = new RiverLife(5);
  for (let i = 0; i < 60 * 20; i++) life.step(dt);
  let up = 0,
    all = 0;
  for (const s of life.schools)
    for (const f of s.fish) {
      all++;
      // Upstream is east: a heading with +x in it.
      if (Math.sin(f.yaw) > 0) up++;
    }
  expect(up / all).toBeGreaterThan(0.7);
});

it("keeps a school together loosely", () => {
  const life = new RiverLife(9);
  for (let i = 0; i < 60 * 30; i++) life.step(dt);
  for (const s of life.schools) {
    const cx = s.fish.reduce((a, f) => a + f.x, 0) / s.fish.length,
      cz = s.fish.reduce((a, f) => a + f.z, 0) / s.fish.length;
    for (const f of s.fish)
      expect(Math.hypot(f.x - cx, f.z - cz)).toBeLessThan(6);
  }
});

it("has fish dart away from a swimmer who comes close", () => {
  const life = new RiverLife(11);
  for (let i = 0; i < 60 * 5; i++) life.step(dt);
  const s = life.schools[3],
    f = s.fish[0];
  const w = riverWater(f.x, f.z)!;
  // A swimmer at the fish, just under the surface.
  const swimmer: Body = {
    x: f.x + 1,
    y: w.surface - 1.45,
    z: f.z,
    vx: 0,
    vz: 0,
  };
  const before = Math.hypot(f.x - swimmer.x, f.z - swimmer.z);
  for (let i = 0; i < 40; i++) life.step(dt, swimmer);
  expect(f.fright).toBeGreaterThan(0);
  expect(Math.hypot(f.x - swimmer.x, f.z - swimmer.z)).toBeGreaterThan(
    before + 0.5,
  );
  // The rest of the school takes fright with it.
  const scared = s.fish.filter((o) => o.fright > 0).length;
  expect(scared).toBeGreaterThan(s.fish.length / 2);
});

it("only steps schools near the player every tick", () => {
  const life = new RiverLife(2);
  const far: Body = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  life.step(dt, far);
  expect(life.schools.every((s) => s.owed === 1)).toBe(true);
});

it("keeps canoes in the channel, apart, and turning round at the ends", () => {
  const life = new RiverLife(1, 0);
  const turned = new Set<number>();
  let least = Infinity;
  const dirs = life.canoes.map((c) => c.dir);
  for (let i = 0; i < 60 * 60 * 8; i++) {
    life.step(dt);
    if (i % 20) continue;
    for (const c of life.canoes) {
      expect(inFrom(c.x, c.z)).toBeGreaterThan(c.beam / 2 + 0.3);
      // Clear of the piers, landing stages and moored boats.
      const k = keel(c);
      for (const o of riverObstacles) {
        const ux = k.sx - k.bx,
          uz = k.sz - k.bz,
          t = Math.max(
            0,
            Math.min(
              1,
              ((o.x - k.bx) * ux + (o.z - k.bz) * uz) / (ux * ux + uz * uz),
            ),
          );
        expect(
          Math.hypot(o.x - k.bx - ux * t, o.z - k.bz - uz * t),
        ).toBeGreaterThan(o.r + c.beam / 2 - 0.05);
      }
      const w = riverWater(c.x, c.z);
      expect(w).toBeDefined();
      expect(w!.surface - w!.floor).toBeGreaterThan(canoeTuning.draft);
      expect(c.x).toBeGreaterThan(stretch.west - 60);
      expect(c.x).toBeLessThan(stretch.east + 60);
      if (c.dir !== dirs[c.id]) turned.add(c.id);
    }
    for (let a = 0; a < life.canoes.length; a++)
      for (let b = a + 1; b < life.canoes.length; b++)
        least = Math.min(least, hullGap(life.canoes[a], life.canoes[b]));
  }
  expect(least).toBeGreaterThan(0.8);
  expect(turned.size).toBe(life.canoes.length);
});

it("goes down the river quicker than up it", () => {
  const life = new RiverLife(4, 0);
  for (let i = 0; i < 60 * 10; i++) life.step(dt);
  const down = life.canoes.filter((c) => c.dir < 0 && Math.abs(c.vx) > 0),
    up = life.canoes.filter((c) => c.dir > 0);
  const pace = (cs: typeof down) =>
    cs.reduce((a, c) => a + Math.hypot(c.vx, c.vz), 0) / cs.length;
  expect(pace(down)).toBeGreaterThan(pace(up) * 1.5);
});

it("steers canoes round an obstacle in the river", () => {
  const life = new RiverLife(6, 0);
  const c = life.canoes[0];
  // A pier on its lane a little way ahead.
  const ahead = {
    x: c.x + Math.sin(c.yaw) * 20,
    z: c.z + Math.cos(c.yaw) * 20,
  };
  riverObstacles.push({ ...ahead, r: 1.2 });
  let least = Infinity;
  for (let i = 0; i < 60 * 30; i++) {
    life.step(dt);
    least = Math.min(least, Math.hypot(c.x - ahead.x, c.z - ahead.z));
  }
  expect(least).toBeGreaterThan(1.2 + c.beam / 2);
});

it("pushes a swimmer off a hull, and lets a diver pass under", () => {
  const life = new RiverLife(8);
  const c = life.canoes[0];
  const w = riverWater(c.x, c.z)!;
  const swimmer: Body = {
    x: c.x + Math.cos(c.yaw) * 0.1,
    y: w.surface - 1.45,
    z: c.z - Math.sin(c.yaw) * 0.1,
    vx: -Math.cos(c.yaw) * 2,
    vz: Math.sin(c.yaw) * 2,
  };
  expect(pushOff(c, swimmer)).toBe(true);
  const fx = Math.sin(c.yaw),
    fz = Math.cos(c.yaw),
    dx = swimmer.x - c.x,
    dz = swimmer.z - c.z,
    along = dx * fx + dz * fz,
    side = dx * fz - dz * fx;
  // On the outline, not inside it.
  expect(
    (along / (c.length / 2 + 0.35)) ** 2 + (side / (c.beam / 2 + 0.35)) ** 2,
  ).toBeGreaterThan(0.98);
  // No longer swimming into it.
  expect(pushOff(c, swimmer)).toBe(false);
  // Deep under the keel nothing stops them.
  const diver: Body = { x: c.x, y: w.surface - 2.3, z: c.z, vx: 0, vz: 0 };
  if (w.surface - w.floor > 2.3) expect(pushOff(c, diver)).toBe(false);
  // Through the whole step too, a swimmer held against a hull stays off it.
  const held: Body = { x: c.x, y: w.surface - 1.45, z: c.z, vx: 0, vz: 0 };
  for (let i = 0; i < 30; i++) {
    life.step(dt, held);
    const k = life.canoes[0];
    const ax =
        (held.x - k.x) * Math.sin(k.yaw) + (held.z - k.z) * Math.cos(k.yaw),
      sd = (held.x - k.x) * Math.cos(k.yaw) - (held.z - k.z) * Math.sin(k.yaw);
    expect(
      (ax / (k.length / 2 + 0.35)) ** 2 + (sd / (k.beam / 2 + 0.35)) ** 2,
    ).toBeGreaterThan(0.95);
  }
  expect(riverDistance(held.x, held.z)).toBeLessThan(river.half);
});

it("paddles with the blade in the water through the pull and out of it after", async () => {
  const { paddlePose, hullShape, strokePull } =
    await import("../../src/riverLifeVisuals");
  const { makeRig, restPose } = await import("../../src/skeleton");
  const rig = makeRig(1.68, 0.92),
    pose = restPose(),
    // The water in the paddler's own space: the feet are on the hull's floor.
    water = -hullShape.floor;
  for (const side of [1, -1])
    for (let i = 0; i < 20; i++) {
      const phase = i / 20,
        g = paddlePose(rig, pose, phase, side);
      const d = g.low.map((v, k) => v - g.grip[k]),
        n = Math.hypot(...d),
        tip = g.grip.map((v, k) => v + (d[k] / n) * 1.45);
      const middle = phase > 0.1 && phase < strokePull - 0.1,
        clear = phase > strokePull + 0.12 && phase < 0.9;
      if (middle) expect(tip[1]).toBeLessThan(water - 0.1);
      if (clear) expect(tip[1]).toBeGreaterThan(water);
      // Out over the side pulled on.
      if (middle) expect(tip[0] * side).toBeGreaterThan(0.5);
    }
});
