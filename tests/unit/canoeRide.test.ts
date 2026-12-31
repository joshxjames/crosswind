import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { footing, move, spawn, type Player } from "../../src/controller";
import { heightAt } from "../../src/nature";
import { riverWater } from "../../src/river";
import {
  deckTuning,
  deckY,
  frame,
  fromHull,
  halfBeam,
  pushOff,
  RiverLife,
  toHull,
  zones,
  type Body,
  type Canoe,
} from "../../src/riverLife";
import { box, solids, type Box } from "../../src/world";

// Standing in and riding the canoes on the river (src/riverLife.ts), with
// the controller's own step, in the order the game loop runs them: the
// player moves, then the river, which carries a rider.
const dt = 1 / 60;
vi.setConfig({ testTimeout: 60_000 });
// The terrain as the game's ground probe finds it.
const terrain = (p: Player) => {
  const h = heightAt(p.x, p.z);
  return h <= p.y + (p.grounded ? 0.28 : 0.001) ? h : undefined;
};
let life: RiverLife;
// A river with no fish, its canoes a few seconds under way (they are put
// in their lanes on the first steps).
function fresh(seed: number) {
  const l = new RiverLife(seed, 0);
  for (let i = 0; i < 180; i++) l.step(dt);
  return l;
}
const standing = solids.length;
beforeAll(() => {
  footing.keep = (q) => life.keep(q);
});
afterAll(() => {
  footing.keep = undefined;
});
afterEach(() => solids.splice(standing));
function tick(p: Player, keys: string[], yaw: number, jump = false) {
  const held = new Set(keys);
  if (!life.boarding) move(p, held, yaw, jump, life.ground(terrain));
  life.step(dt, p, held);
}
// The longest free stretch of a hull.
const longest = (c: Canoe) =>
  zones(c).reduce((a, z) => (z.to - z.from > a.to - a.from ? z : a));
// A player dropped from `height` over the middle of a canoe's free deck,
// where the deck will be when they come down.
function over(c: Canoe, height: number, zone = longest(c)) {
  const u = (zone.from + zone.to) / 2,
    f = frame(c, life.time),
    fall = Math.sqrt((2 * height) / 20),
    at = fromHull(f, u, 0);
  at.x += c.vx * fall;
  at.z += c.vz * fall;
  return {
    ...spawn(),
    x: at.x,
    y: deckY(f, u, 0) + height,
    z: at.z,
    grounded: false,
  } as Player;
}
const onHull = (p: Player, c: Canoe) => toHull(frame(c, life.time), p.x, p.z);
// Lands the player on canoe `id` and lets them settle.
function aboard(id = 0, height = 0.05) {
  const c = life.canoes[id],
    p = over(c, height);
  for (let i = 0; i < 90; i++) tick(p, [], c.yaw);
  return { c, p };
}

it("lands on a canoe and rides it for half a minute as it travels and turns round", () => {
  life = fresh(1);
  // Near the west end of the stretch, where it turns round to come back.
  const c = life.canoes[0];
  for (let i = 0; i < 60 * 12; i++) life.step(dt);
  const p = over(c, 0.8),
    start = { x: c.x, z: c.z, yaw: c.yaw };
  let landed = -1,
    turned = 0,
    lastYaw = c.yaw,
    off = 0;
  let spot: { u: number; v: number } | undefined;
  for (let i = 0; i < 60 * 32; i++) {
    tick(p, [], 0);
    turned += Math.abs(
      Math.atan2(Math.sin(c.yaw - lastYaw), Math.cos(c.yaw - lastYaw)),
    );
    lastYaw = c.yaw;
    if (landed < 0 && p.grounded) landed = i;
    if (landed < 0 || i < landed + 30) continue;
    // Standing still, on its deck, at the same place on the hull.
    expect(p.grounded).toBe(true);
    expect(p.tr.swim).toBe(false);
    const at = onHull(p, c);
    spot ??= at;
    off = Math.max(off, Math.hypot(at.u - spot.u, at.v - spot.v));
    const f = frame(c, life.time);
    expect(Math.abs(p.y - deckY(f, at.u, at.v))).toBeLessThan(1e-6);
    expect(life.rider?.id).toBe(c.id);
  }
  expect(landed).toBeGreaterThanOrEqual(0);
  expect(landed).toBeLessThan(40);
  // Carried well along the river, and round.
  expect(Math.hypot(c.x - start.x, c.z - start.z)).toBeGreaterThan(20);
  expect(turned).toBeGreaterThan(2);
  expect(off).toBeLessThan(0.02);
  // Health untouched by the short drop.
  expect(p.health).toBe(100);
});

it("turns the rider with the hull, keeping their own facing on it", () => {
  life = fresh(1);
  for (let i = 0; i < 60 * 12; i++) life.step(dt);
  const { c, p } = aboard(0);
  const facing = () =>
    Math.atan2(Math.sin(p.facing - c.yaw), Math.cos(p.facing - c.yaw));
  const before = facing();
  for (let i = 0; i < 60 * 15; i++) tick(p, [], 0);
  // The sway's small yaw aside, the same way on the hull.
  expect(Math.abs(facing() - before)).toBeLessThan(0.08);
});

it("sits a canoe lower with a rider and leans it to their side", () => {
  life = fresh(2);
  const c = life.canoes[1],
    empty = { ...c, load: 0, heave: 0 };
  const { p } = aboard(1);
  for (let i = 0; i < 60 * 2; i++) tick(p, [], c.yaw);
  expect(c.load).toBeGreaterThan(0.9);
  const f = frame(c, life.time),
    g = frame(empty as Canoe, life.time);
  expect(f.lift).toBeLessThan(g.lift - deckTuning.dip * 0.8);
  // Stepping to the right rolls the right side down.
  for (let i = 0; i < 30; i++) tick(p, ["KeyD"], c.yaw);
  for (let i = 0; i < 60; i++) tick(p, [], c.yaw);
  expect(c.loadV).toBeGreaterThan(0.05);
  const r = frame(c, life.time),
    side = halfBeam(c, onHull(p, c).u);
  expect(deckY(r, 0, side)).toBeLessThan(deckY(r, 0, -side));
});

it("walks on the free deck, stopped by the paddlers and kept in by the gunwales", () => {
  life = fresh(3);
  // A two-seat canoe: its free deck lies between the paddlers.
  const id = life.canoes.findIndex((c) => c.crew === 2);
  const { c, p } = aboard(id);
  const zone = zones(c).find((z) => !z.openFrom && !z.openTo)!;
  expect(zone).toBeDefined();
  // Walking forward along it, towards the bow paddler.
  for (let i = 0; i < 90; i++) {
    tick(p, ["KeyW"], c.yaw);
    expect(p.grounded).toBe(true);
    expect(onHull(p, c).u).toBeLessThanOrEqual(zone.to + 0.01);
  }
  expect(onHull(p, c).u).toBeGreaterThan(zone.to - 0.05);
  // And back, towards the stern paddler, crouched.
  for (let i = 0; i < 90; i++) {
    tick(p, ["KeyS", "KeyC"], c.yaw);
    expect(p.grounded).toBe(true);
    expect(onHull(p, c).u).toBeGreaterThanOrEqual(zone.from - 0.01);
  }
  expect(p.state === "Crouch" || p.state === "Sneak").toBe(true);
  // Walking at the side: the gunwale keeps them in.
  for (let i = 0; i < 60; i++) {
    tick(p, ["KeyD"], c.yaw);
    expect(p.grounded).toBe(true);
    const at = onHull(p, c);
    expect(Math.abs(at.v)).toBeLessThanOrEqual(halfBeam(c, at.u) + 1e-6);
  }
  expect(life.aboard(p)).toBe(true);
});

it("lands on a paddler's seat and is eased off it onto the free deck", () => {
  life = fresh(3);
  const id = life.canoes.findIndex((c) => c.crew === 2),
    c = life.canoes[id];
  const f = frame(c, life.time),
    seat = -c.length * 0.3,
    at = fromHull(f, seat, 0);
  const p = {
    ...spawn(),
    x: at.x,
    y: deckY(f, seat, 0) + 0.5,
    z: at.z,
    grounded: false,
  } as Player;
  for (let i = 0; i < 60; i++) tick(p, [], c.yaw);
  const u = onHull(p, c).u;
  expect(zones(c).some((z) => u >= z.from - 0.01 && u <= z.to + 0.01)).toBe(
    true,
  );
  expect(p.grounded).toBe(true);
});

it("runs off the side into the water and swims", () => {
  life = fresh(4);
  const { c, p } = aboard(0);
  // Walked to the gunwale first, so the run starts against it.
  for (let i = 0; i < 40; i++) tick(p, ["KeyD"], c.yaw);
  expect(life.rider).toBeDefined();
  for (let i = 0; i < 20; i++) tick(p, ["KeyD", "Run"], c.yaw);
  for (let i = 0; i < 120; i++) tick(p, [], c.yaw);
  expect(p.tr.swim).toBe(true);
  expect(life.rider).toBeUndefined();
  // Out of the hull's outline: pushed off it in the water.
  const at = onHull(p, c);
  expect(
    (at.u / (c.length / 2 + 0.35)) ** 2 + (at.v / (c.beam / 2 + 0.35)) ** 2,
  ).toBeGreaterThan(0.95);
});

it("walks off an open end of the hull", () => {
  life = fresh(5);
  // A one-seat canoe: its bow is free, open at the tip.
  const id = life.canoes.findIndex((c) => c.crew === 1),
    c = life.canoes[id];
  const bow = zones(c).at(-1)!,
    p = over(c, 0.05, bow);
  for (let i = 0; i < 60; i++) tick(p, [], c.yaw);
  expect(p.grounded).toBe(true);
  for (let i = 0; i < 60 * 3; i++) tick(p, ["KeyW"], c.yaw);
  expect(life.rider).toBeUndefined();
  expect(p.tr.swim).toBe(true);
});

it("jumps off onto a landing stage", () => {
  life = fresh(6);
  const { c, p } = aboard(0);
  // A stage alongside, on the right, its top a jetty's height.
  const f = frame(c, life.time),
    mid = fromHull(f, onHull(p, c).u, 3.1),
    stage: Box = box(mid.x, -0.56 - 0.15, mid.z, 3, 0.3, 3, "#6b4f35");
  solids.push(stage);
  let left = false,
    landed = -1;
  for (let i = 0; i < 90; i++) {
    tick(p, landed < 0 ? ["KeyD", "Run"] : [], c.yaw, i === 0);
    if (!p.grounded) left = true;
    if (left && p.grounded && landed < 0) landed = i;
  }
  expect(landed).toBeGreaterThan(0);
  expect(p.grounded).toBe(true);
  expect(p.y).toBeCloseTo(-0.56, 3);
  expect(life.rider).toBeUndefined();
  expect(p.health).toBe(100);
});

it("takes a drop onto a canoe as hard as one onto wood, no harder", () => {
  // From a bridge's height over the deck.
  const drop = 5.2;
  life = fresh(7);
  const c = life.canoes[2],
    p = over(c, drop);
  for (let i = 0; i < 120; i++) tick(p, [], c.yaw);
  expect(life.rider?.id).toBe(c.id);
  // The same drop onto a plank floor on land.
  const floor = box(0, -0.15, -2, 6, 0.3, 6, "#6b4f35");
  solids.push(floor);
  const q = { ...spawn(), y: drop, grounded: false } as Player;
  for (let i = 0; i < 120; i++)
    move(q, new Set(), 0, false, life.ground(terrain));
  expect(q.grounded).toBe(true);
  expect(p.health).toBe(q.health);
  expect(p.health).toBeGreaterThan(0);
});

it("climbs aboard from the water with the climb key", () => {
  life = fresh(8);
  const c = life.canoes[1],
    f = frame(c, life.time),
    zone = longest(c),
    u = (zone.from + zone.to) / 2,
    at = fromHull(f, u, -(c.beam / 2 + 0.4)),
    w = riverWater(at.x, at.z)!;
  const p = {
    ...spawn(),
    x: at.x,
    y: w.surface - 1.45,
    z: at.z,
    grounded: false,
  } as Player;
  for (let i = 0; i < 10; i++) tick(p, [], c.yaw);
  expect(p.tr.swim).toBe(true);
  expect(life.boardable(p)).toBeDefined();
  tick(p, ["KeyE"], c.yaw);
  expect(life.boarding).toBeDefined();
  expect(p.state).toBe("Mantle");
  // The climb rises out of the water and over the gunwale.
  let highest = -Infinity;
  for (let i = 0; i < deckTuning.board + 5; i++) {
    tick(p, ["KeyE"], c.yaw);
    highest = Math.max(highest, p.y - deckY(frame(c, life.time), 0, 0));
  }
  expect(life.boarding).toBeUndefined();
  expect(highest).toBeGreaterThan(0.05);
  for (let i = 0; i < 60; i++) tick(p, [], c.yaw);
  expect(p.grounded).toBe(true);
  expect(p.tr.swim).toBe(false);
  expect(life.rider?.id).toBe(c.id);
  const on = onHull(p, c);
  expect(Math.abs(on.v)).toBeLessThan(0.1);
  expect(on.u).toBeGreaterThanOrEqual(zone.from - 0.01);
  expect(on.u).toBeLessThanOrEqual(zone.to + 0.01);
  // Far from a hull the key does nothing.
  const lone = {
    ...spawn(),
    x: c.x,
    y: w.surface - 1.45,
    z: c.z + 30,
  } as Player;
  life.step(dt, lone, new Set());
  lone.tr.swim = true;
  expect(life.boardable(lone)).toBeUndefined();
});

it("still pushes a swimmer off a hull", () => {
  life = fresh(8);
  const c = life.canoes[0],
    w = riverWater(c.x, c.z)!;
  const held: Body = { x: c.x, y: w.surface - 1.45, z: c.z, vx: 0, vz: 0 };
  expect(pushOff(c, { ...held })).toBe(true);
  for (let i = 0; i < 30; i++) {
    life.step(dt, held);
    const at = toHull(frame(c, life.time), held.x, held.z);
    expect(
      (at.u / (c.length / 2 + 0.35)) ** 2 + (at.v / (c.beam / 2 + 0.35)) ** 2,
    ).toBeGreaterThan(0.9);
  }
  // And a player treading water beside one, not climbing, too.
  const p = {
    ...spawn(),
    x: c.x,
    y: w.surface - 1.45,
    z: c.z,
    grounded: false,
  } as Player;
  for (let i = 0; i < 30; i++) tick(p, [], 0);
  const at = onHull(p, c);
  expect(
    (at.u / (c.length / 2 + 0.35)) ** 2 + (at.v / (c.beam / 2 + 0.35)) ** 2,
  ).toBeGreaterThan(0.9);
});

it("rides the same way every time", () => {
  const ride = () => {
    life = fresh(9);
    const { c, p } = aboard(3);
    for (let i = 0; i < 60 * 5; i++)
      tick(p, i % 120 < 30 ? ["KeyW"] : [], c.yaw);
    return [p.x, p.y, p.z, p.facing, c.x, c.z, c.heave];
  };
  expect(ride()).toEqual(ride());
});
