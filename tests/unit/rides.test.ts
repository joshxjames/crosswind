import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  anchors,
  candidate,
  installRides,
  ladders,
  movers,
  resetMovers,
  stepMovers,
  zips,
} from "../../src/rides";
import { move, spawn, type Player } from "../../src/controller";
import { fixture } from "../../src/traversal";
import { solids } from "../../src/world";
import { Combat } from "../../src/combat";
import { ids, recipes, Inventory } from "../../src/inventory";
import { mission, Tracker } from "../../src/missions";
import { baseClip } from "../../src/animator";
import { clips } from "../../src/clips";
import { gripHands } from "../../src/characterMotion";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

const before = solids.length;
beforeAll(() => installRides());
afterAll(() => {
  solids.splice(before);
});
beforeEach(() => resetMovers());
const east = Math.PI / 2,
  north = 0,
  south = Math.PI;
const at = (x: number, y: number, z: number): Player => ({
  ...spawn(),
  x,
  y,
  z,
});
function step(p: Player, keys: string[], yaw: number, jump = false) {
  stepMovers(p);
  move(p, new Set(keys), yaw, jump);
}
// Hold keys until the condition is met. Returns the ticks used, or -1.
function until(
  p: Player,
  keys: string[],
  yaw: number,
  done: () => boolean,
  limit = 900,
) {
  for (let i = 0; i < limit; i++) {
    if (done()) return i;
    step(p, keys, yaw);
  }
  return done() ? limit : -1;
}
const use = (p: Player, yaw: number, also: string[] = []) => {
  step(p, also, yaw);
  step(p, ["KeyE", ...also], yaw);
};

it("offers each fixture only where it can be used", () => {
  const foot = at(24.2, 0, 2);
  expect(candidate(foot, east)?.kind).toBe("ladder");
  expect(candidate(foot, -east)).toBeUndefined();
  expect(candidate(at(22, 0, 2), east)).toBeUndefined();
  expect(candidate(at(25.6, 8, 2), -east)?.kind).toBe("ladder");
  expect(candidate(at(27, 8, 3), north)?.kind).toBe("zip");
  expect(candidate(at(27, 0, 5), north)?.kind).not.toBe("zip");
  const below = at(27, 0, 24);
  expect(candidate(below, south)?.kind).toBe("grapple");
  expect(candidate(below, north)).toBeUndefined();
  expect(candidate(at(27, 0, -8), north)).toBeUndefined();
  expect(candidate(at(29, 5.2, 14), south)).toBeUndefined();
  // The parkour course and practice areas are out of range of every fixture.
  for (const [x, z] of [
    [0, -2],
    [0, 11.5],
    [20, -18],
    [21.6, 3],
    [-19, -17],
  ])
    for (const yaw of [0, east, south, -east])
      expect(fixture(at(x, 0, z), yaw), x + "," + z).toBeUndefined();
});
it("climbs the ladder to the roof without spending stamina", () => {
  const p = at(24.2, 0, 2);
  use(p, east);
  expect(p.state).toBe("Ladder");
  expect(p.tr.action).toBe("Ladder");
  // A rung at a time at a climber's pace (src/ladder.ts), then the step
  // off through the rails.
  const ticks = until(p, ["KeyW"], east, () => p.grounded && p.y > 7.9);
  expect(ticks).toBeGreaterThan(360);
  expect(ticks).toBeLessThan(520);
  expect(p.y).toBeCloseTo(8);
  expect(p.x).toBeGreaterThan(25.3);
  expect(p.stamina).toBe(100);
  expect(p.tr.ride).toBeNull();
  expect(p.tr.action).toBe("");
});
it("climbs down from the roof, and lets go or jumps off on request", () => {
  const p = at(25.7, 8, 2);
  use(p, -east);
  expect(p.state).toBe("Ladder");
  until(p, [], east, () => !p.tr.ride!.path.length, 80);
  expect(p.x).toBeCloseTo(ladders[0].x);
  expect(until(p, ["KeyS"], east, () => !p.tr.ride)).toBeGreaterThan(100);
  for (let i = 0; i < 5; i++) step(p, [], east);
  expect(p.y).toBeCloseTo(0);
  expect(p.grounded).toBe(true);

  const jumper = at(24.2, 0, 2);
  use(jumper, east);
  until(jumper, ["KeyW"], east, () => jumper.y > 3, 200);
  step(jumper, [], east, true);
  expect(jumper.tr.ride).toBeNull();
  expect(jumper.vx).toBeLessThan(-3);
  expect(jumper.vy).toBeGreaterThan(3);

  const dropper = at(24.2, 0, 2);
  use(dropper, east);
  until(dropper, ["KeyW"], east, () => dropper.y > 2, 200);
  use(dropper, east);
  expect(dropper.tr.ride).toBeNull();
  until(dropper, [], east, () => dropper.grounded, 120);
  expect(dropper.y).toBeCloseTo(0);
});
it("rides the zip line down and lands unhurt", () => {
  const p = at(27, 8, 3);
  use(p, north);
  expect(p.state).toBe("Zipline");
  let fastest = 0,
    lowest = Infinity;
  const ticks = until(p, [], north, () => {
    fastest = Math.max(fastest, p.tr.ride?.speed ?? 0);
    if (p.tr.ride) lowest = Math.min(lowest, p.y);
    return !p.tr.ride;
  });
  expect(ticks).toBeGreaterThan(80);
  expect(fastest).toBeGreaterThan(10);
  expect(p.z).toBeGreaterThan(22);
  expect(lowest).toBeGreaterThan(0.5);
  expect(p.vz).toBeGreaterThan(2);
  until(p, [], north, () => p.grounded, 120);
  expect([p.y, p.health]).toEqual([0, 100]);
  expect(p.z).toBeLessThan(zips[0].to.z + 3);
  // Letting go early keeps the momentum.
  const early = at(27, 8, 3);
  use(early, north);
  until(early, [], north, () => early.z > 12);
  use(early, north);
  expect(early.tr.ride).toBeNull();
  expect(early.vz).toBeGreaterThan(8);
});
it("grapples up to the perch and stands on it", () => {
  const p = at(27, 0, 24);
  use(p, south);
  // The hook is swung round and thrown first, then the pull.
  expect(p.state).toBe("GrappleWind");
  const ticks = until(p, [], south, () => !p.tr.ride && p.grounded, 300);
  expect(ticks).toBeGreaterThan(60);
  expect(ticks).toBeLessThan(160);
  expect(p.y).toBeCloseTo(5.2);
  expect(
    Math.hypot(p.x - anchors[0].land.x, p.z - anchors[0].land.z),
  ).toBeLessThan(0.05);
  // From the far side too.
  const other = at(25, 0, 6);
  expect(candidate(other, 0.37)?.kind).toBe("grapple");
  use(other, 0.37);
  until(other, [], north, () => !other.tr.ride && other.grounded, 300);
  expect(other.y).toBeCloseTo(5.2);
});
it("blinks forward once per jump on a second press in mid-air", () => {
  // Holding the key after jumping off a height is only a fall.
  const held = at(27, 8, 3.9);
  for (let i = 0; i < 40; i++) step(held, ["KeyW", "Space"], north);
  expect(held.tr.warps).toBe(0);
  expect(held.vy).toBeLessThan(-5);
  // A jump, then a press while still in the air: five metres on, at once.
  // (A standing jump crouches a moment first: src/jumpArc.ts.)
  const hop = at(0, 0, -20);
  step(hop, [], north, true);
  for (let i = 0; i < 20 && hop.grounded; i++) step(hop, [], north);
  for (let i = 0; i < 5; i++) step(hop, [], north);
  const before = { z: hop.z, stamina: hop.stamina };
  step(hop, [], north, true);
  expect(hop.z - before.z).toBeGreaterThan(4.9);
  expect(hop.state).toBe("Blink");
  expect(hop.tr.warps).toBe(1);
  expect(hop.stamina).toBeLessThan(before.stamina - 10);
  // Only once per jump.
  const z = hop.z;
  step(hop, [], north, true);
  expect(hop.z - z).toBeLessThan(0.2);
  expect(hop.tr.warps).toBe(1);
  until(hop, [], north, () => hop.grounded);
  // Landing gives it back.
  step(hop, [], north, true);
  for (let i = 0; i < 20 && hop.grounded; i++) step(hop, [], north);
  for (let i = 0; i < 5; i++) step(hop, [], north);
  step(hop, [], north, true);
  expect(hop.tr.warps).toBe(2);
  // It stops short of a wall instead of passing through.
  const wall = at(0, 0, 1);
  step(wall, [], north, true);
  for (let i = 0; i < 5; i++) step(wall, [], north);
  step(wall, [], north, true);
  expect(wall.z).toBeLessThan(4.5 - 0.3);
  // Without the stamina, nothing happens.
  const tired = { ...at(0, 0, -20), stamina: 5 };
  step(tired, [], north, true);
  for (let i = 0; i < 5; i++) step(tired, [], north);
  step(tired, [], north, true);
  expect(tired.tr.warps).toBe(0);
});
it("carries riders on the lift and the ferry", () => {
  const [lift, ferry] = movers;
  const p = at(27, 0.24, -1.6);
  step(p, [], north);
  expect(p.grounded).toBe(true);
  until(p, [], north, () => lift.box.y >= 7.8799, 600);
  expect(p.y).toBeCloseTo(8);
  expect(p.grounded).toBe(true);
  // Walk off onto the tower roof at the top.
  until(p, ["KeyW"], north, () => p.z > 0.5, 120);
  expect(p.y).toBeCloseTo(8);
  // The ferry moves its rider sideways.
  resetMovers();
  const q = at(29.5, 5.2, 16.8);
  step(q, [], north);
  until(q, [], north, () => ferry.box.z >= 24.699, 600);
  expect(q.z).toBeCloseTo(24.7, 1);
  expect(q.y).toBeCloseTo(5.2);
  expect(q.grounded).toBe(true);
  // Both return to where they started.
  const cycle = 2 * (ferry.travel + ferry.dwell) * 60;
  resetMovers();
  for (let i = 0; i < cycle; i++) stepMovers();
  expect(ferry.box.z).toBeCloseTo(16.8);
});
it("holds a platform rather than move it into the player", () => {
  const [lift] = movers;
  for (let i = 0; i < 60 * 7; i++) stepMovers();
  expect(lift.box.y).toBeGreaterThan(7.8);
  const p = at(27, 0, -1.6);
  for (let i = 0; i < 60 * 12; i++) step(p, [], north);
  expect(lift.box.y - lift.box.h / 2).toBeGreaterThan(p.y + p.height - 0.1);
  expect(p.y).toBe(0);
  // Once the player steps clear it comes down.
  p.x = 20;
  for (let i = 0; i < 60 * 2.5; i++) step(p, [], north);
  expect(lift.box.y).toBeLessThan(1);
});
it("brings down pieces that lose their support", () => {
  const c = new Combat(),
    b = c.build,
    p = { ...spawn(), x: 20, z: -18 };
  const d = { slot: 5, turn: 0, mat: 0, x: 20, z: -14, y: 0 };
  const base = b.place(d, p)!;
  const upper = b.place({ ...d, y: 3 }, p)!;
  const roof = b.place({ ...d, slot: 4, y: 6 }, p)!;
  const wing = b.place({ ...d, slot: 1, ...b.sockets(upper)[1] }, p)!;
  const apart = b.place(
    { ...d, slot: 0, x: 24, z: -18 },
    { ...p, x: 24, z: -21 },
  )!;
  expect(b.pieces.length).toBe(5);
  expect(b.settle()).toBe(0);
  // Editing a piece in place does not disturb what stands on it.
  b.mat = 1;
  b.slot = 5;
  const edited = b.manage(base, "KeyJ", p)!;
  expect(b.pieces.length).toBe(5);
  c.damage({ target: edited.target, amount: 9999 });
  expect(c.feedback).toBe("Structure destroyed  /  3 collapsed");
  expect(b.pieces).toEqual([apart]);
  for (const s of [upper, roof, wing]) {
    expect(s.target.hp).toBe(0);
    expect(s.bodies.some((body) => solids.includes(body))).toBe(false);
  }
  expect(c.targets.includes(roof.target)).toBe(false);
  // Removing by hand settles too. A lone piece on the ground stays.
  const again = b.place(d, p)!;
  b.place({ ...d, slot: 4, y: 3 }, p);
  // The first press warns that the roof would come down; the second removes.
  b.manage(again, "Delete", p);
  expect(b.note).toBe("Holds up 1 piece - remove again to collapse");
  b.manage(again, "Delete", p);
  expect(b.pieces).toEqual([apart]);
  expect(b.note).toBe("Removed Platform  +7 Wood  /  1 collapsed");
  b.clear();
});
it("crafts supplies from materials without overspending", () => {
  const bag = new Inventory();
  const [bandage, medkit] = recipes;
  expect(bag.craft(0)).toBe("Crafted 1 Bandage");
  const { wood, metal } = ids;
  expect(bag.count(wood)).toBe(180 - bandage.cost[0].qty);
  expect(bag.count(ids.bandage)).toBe(3);
  expect(bag.craft(1)).toBe("Crafted 1 Medkit");
  const kit = () => [ids.bandage, metal, ids.medkit].map((id) => bag.count(id));
  expect(kit()).toEqual([1, 84, 1]);
  // One ingredient short: nothing is spent.
  expect(bag.canCraft(1)).toBe(false);
  expect(bag.craft(1)).toBe("Not enough materials");
  expect(kit()).toEqual([1, 84, 1]);
  expect(medkit.cost.length).toBe(2);
  const arrows = recipes.findIndex((r) => r.makes === ids.arrows);
  bag.stock[0] = 3;
  expect(bag.craft(arrows)).toBe("Not enough materials");
  bag.stock[0] = 4;
  expect(bag.craft(arrows)).toBe("Crafted 4 Arrows");
  expect([bag.count(wood), bag.count(ids.arrows)]).toEqual([0, 4]);
  expect(bag.craft(99)).toBe("Not enough materials");
  for (const r of recipes)
    for (const cost of r.cost) expect(cost.id).not.toBe(r.makes);
});
it("animates the new states and holds the zip line", () => {
  for (const state of ["Ladder", "Zipline", "Grapple", "Blink"]) {
    const name = baseClip({ state, speed: 0 });
    expect(clips[name], state).toBeDefined();
    expect(name).not.toBe("idle");
  }
  const rig = makeRig(),
    pose = restPose(),
    p = at(27, 8.37, 6);
  expect(gripHands(rig, pose, p)).toBe(false);
  p.tr.ride = {
    kind: "zip",
    index: 0,
    along: 2,
    speed: 6,
    path: [],
    angle: 0,
    omega: 0,
    heading: 0,
    reach: 0,
  };
  expect(gripHands(rig, pose, p)).toBe(true);
  expect(solve(rig, pose).at[index.LeftHand][1]).toBeCloseTo(1.93, 2);
});
it("can complete the gadget course from start to finish", () => {
  const p = at(0, 0, -2),
    t = new Tracker(mission("wire-and-wing")!);
  let leg = 0;
  const go = (
    keys: string[],
    yaw: number | (() => number),
    done: () => boolean,
    limit = 1200,
  ) => {
    leg++;
    for (let i = 0; i < limit && !done(); i++) {
      step(p, keys, typeof yaw === "number" ? yaw : yaw());
      t.update({
        x: p.x,
        y: p.y,
        z: p.z,
        state: p.state,
        grounded: p.grounded,
        built: false,
        detected: false,
        civilianHurt: false,
      });
    }
    expect(done(), "leg " + leg + " at " + [p.x, p.y, p.z, p.state]).toBe(true);
  };
  const face = (x: number, z: number) => Math.atan2(x - p.x, z - p.z);
  // Run to the ladder foot.
  // Round the south side of the stairs.
  for (const [x, z] of [
    [3, -7],
    [12, -7],
    [24.1, 2],
  ])
    go(
      ["KeyW", "ShiftLeft"],
      () => face(x, z),
      () => Math.hypot(p.x - x, p.z - z) < 0.4,
      400,
    );
  go([], east, () => Math.hypot(p.vx, p.vz) < 0.1);
  go(["KeyE"], east, () => p.state === "Ladder", 3);
  go(["KeyW"], east, () => p.grounded && p.y > 7.9);
  expect(t.done(0)).toBe(true);
  // Cross the roof to the zip line.
  go(
    ["KeyW"],
    () => face(27, 3.2),
    () => Math.hypot(p.x - 27, p.z - 3.2) < 0.5,
  );
  go([], north, () => Math.hypot(p.vx, p.vz) < 0.1);
  go(["KeyE"], north, () => p.state === "Zipline", 3);
  go([], north, () => !p.tr.ride && p.grounded);
  expect(t.done(1)).toBe(true);
  // Turn back towards the ring and grapple.
  const ring = face(anchors[0].x, anchors[0].z);
  go([], ring, () => Math.hypot(p.vx, p.vz) < 0.1);
  go(["KeyE"], ring, () => p.state === "GrappleWind", 3);
  go([], ring, () => !p.tr.ride && p.grounded);
  expect(t.done(2)).toBe(true);
  expect(p.y).toBeCloseTo(5.2);
  // Wait for the ferry to dock, board, ride and step off.
  const ferry = movers[1].box;
  go(
    ["KeyW"],
    () => face(29.5, 15),
    () => p.z > 14.8,
  );
  go([], north, () => ferry.z < 16.81 && Math.hypot(p.vx, p.vz) < 0.1);
  go(
    ["KeyW"],
    () => face(29.5, 16.8),
    () => p.z > 16.6,
  );
  go([], north, () => ferry.z > 24.69);
  go(
    ["KeyW"],
    () => face(29.5, 27.5),
    () => t.done(3),
  );
  expect(p.y).toBeCloseTo(5.2);
  // Step off the west edge, then press jump in the air to blink.
  go(["KeyW"], -east, () => !p.grounded);
  step(p, ["KeyW"], -east, true);
  go(["KeyW"], -east, () => t.status === "complete");
  expect(t.reward).toBe(200);
});
