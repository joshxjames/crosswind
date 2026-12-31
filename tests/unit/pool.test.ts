import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  carryPrompt,
  cell,
  installPool,
  pedestal,
  resetPool,
  stepCarry,
  tank,
} from "../../src/pool";
import { candidate, ropes } from "../../src/rides";
import { move, spawn, type Player } from "../../src/controller";
import { Combat } from "../../src/combat";
import { bowSlot } from "../../src/inventory";
import { solids, waters } from "../../src/world";
import { mission, Tracker } from "../../src/missions";
import { baseClip } from "../../src/animator";
import { clips, liveClips } from "../../src/clips";
import { PlayerDriver, gripHands, swingMount } from "../../src/characterMotion";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

const before = solids.length;
beforeAll(() => installPool());
afterAll(() => {
  solids.splice(before);
  waters.length = 0;
});
beforeEach(() => resetPool());
const north = 0,
  south = Math.PI,
  east = Math.PI / 2;
const at = (x: number, y: number, z: number): Player => ({
  ...spawn(),
  x,
  y,
  z,
});
const float = tank.surface - 1.45;
function hold(
  p: Player,
  keys: string[],
  yaw: number,
  done: () => boolean,
  limit = 900,
) {
  let n = 0;
  for (; n < limit && !done(); n++) move(p, new Set(keys), yaw, false);
  return done() ? n : -1;
}

it("floats a swimmer at the surface and breaks a long fall", () => {
  const p = at(-26, 9, 8);
  expect(hold(p, [], north, () => p.tr.swim)).toBeGreaterThan(20);
  let deepest = p.y;
  for (let i = 0; i < 240; i++) {
    move(p, new Set(), north, false);
    deepest = Math.min(deepest, p.y);
  }
  expect(deepest).toBeLessThan(float - 0.3);
  expect(p.y).toBeCloseTo(float, 1);
  expect([p.health, p.state, p.grounded]).toEqual([100, "Tread", false]);
  expect(p.breath).toBe(100);
  // The same drop onto the ground beside the tank is not survivable unhurt.
  const hard = { ...at(-18, 9, 0), grounded: false };
  hold(hard, [], north, () => hard.grounded);
  expect(hard.health).toBeLessThan(100);
});
it("swims, stays inside the tank and tires when sprinting", () => {
  const p = at(-29, float, 3);
  move(p, new Set(), north, false);
  const start = p.z;
  for (let i = 0; i < 60; i++) move(p, new Set(["KeyW", "Run"]), north, false);
  expect(p.state).toBe("Swim");
  expect(p.z - start).toBeGreaterThan(2);
  expect(p.z - start).toBeLessThan(3.3);
  expect(p.facing).toBeCloseTo(0, 1);
  const paced = p.z;
  for (let i = 0; i < 60; i++)
    move(p, new Set(["KeyW", "Run", "ShiftLeft"]), north, false);
  expect(p.z - paced).toBeGreaterThan(3.6);
  expect(p.stamina).toBeLessThan(95);
  // The walls hold the swimmer in.
  for (let i = 0; i < 600; i++) move(p, new Set(["KeyW", "Run"]), north, false);
  expect(p.z).toBeCloseTo(14 - 0.32, 1);
  for (let i = 0; i < 600; i++) move(p, new Set(["KeyA", "Run"]), north, false);
  expect(p.x).toBeCloseTo(-30 + 0.32, 1);
  expect(p.tr.swim).toBe(true);
});
it("dives with C, runs out of air after twenty seconds and recovers on top", () => {
  const p = at(-27, float, 6);
  expect(hold(p, ["KeyC"], north, () => p.y === 0, 240)).toBeGreaterThan(20);
  expect(p.state).toBe("Underwater");
  expect(p.breath).toBeLessThan(100);
  for (let i = 0; i < 60 * 18; i++) move(p, new Set(["KeyC"]), north, false);
  expect(p.breath).toBeGreaterThan(0);
  expect(p.health).toBe(100);
  for (let i = 0; i < 60 * 4; i++) move(p, new Set(["KeyC"]), north, false);
  expect(p.breath).toBe(0);
  expect(p.health).toBeLessThan(90);
  expect(p.health).toBeGreaterThan(60);
  // Space rises. Air returns within a second at the surface.
  expect(
    hold(p, ["Space"], north, () => p.state !== "Underwater", 300),
  ).toBeGreaterThan(10);
  const hurt = p.health;
  for (let i = 0; i < 60; i++) move(p, new Set(), north, false);
  expect([p.breath, p.health]).toEqual([100, hurt]);
  // Left under long enough, the swimmer drowns and respawns.
  const lost = at(-27, 0, 6);
  for (let i = 0; i < 60 * 35 && !lost.respawns; i++)
    move(lost, new Set(["KeyC"]), north, false);
  expect(lost.respawns).toBe(1);
  expect(lost.breath).toBe(100);
});
it("leaves the water by the steps and cannot attack while swimming", () => {
  const p = at(-22.6, float, 13.4),
    c = new Combat();
  move(p, new Set(), north, false);
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.slot = bowSlot;
  c.unsheathe();
  c.step(p, new Set(["Fire"]), north, 0, p);
  expect(c.ammo.loaded).toBe(1);
  // The steps rise southwards from the north-east corner.
  expect(
    hold(p, ["KeyW", "Run"], south, () => !p.tr.swim && p.grounded, 400),
  ).toBeGreaterThan(5);
  expect(p.y).toBeGreaterThan(1.5);
  hold(p, ["KeyW", "Run"], south, () => p.y > 2.7, 200);
  expect(p.y).toBeGreaterThan(2.7);
  expect(p.tr.swim).toBe(false);
  expect(p.state).not.toBe("Swim");
  // Standing at the top: running on, the bow would go on the back.
  p.vx = p.vz = 0;
  for (let i = 0; i < 30; i++) c.step(p, new Set(), south, 0, p);
  // A tap of attack: the bow looses as it is let go.
  c.step(p, new Set(["Fire"]), south, 0, p);
  c.step(p, new Set(), south, 0, p);
  expect(c.ammo.loaded).toBe(0);
});
it("grabs the rope from a running jump and swings as a pendulum", () => {
  const rope = ropes[0];
  expect(candidate(at(-26, 3.6, 1), north)).toBeUndefined();
  expect(candidate(at(-26, 4, 5.6), north)?.kind).toBe("rope");
  expect(candidate(at(-26, 0.5, 6.5), north)).toBeUndefined();
  expect(candidate(at(-26, 7.5, 6.5), north)).toBeUndefined();
  const p = at(-26, 3.6, 0.5);
  hold(p, ["KeyW", "Run"], north, () => p.z > 1.45);
  move(p, new Set(["KeyW", "Run"]), north, true);
  expect(
    hold(p, ["KeyW", "Run"], north, () => !!candidate(p, north), 80),
  ).toBeGreaterThan(5);
  move(p, new Set(["KeyW", "Run", "KeyE"]), north, false);
  expect(p.state).toBe("Rope");
  const ride = p.tr.ride!;
  expect(ride.omega).toBeGreaterThan(0.5);
  const reach = ride.reach;
  let far = -Infinity,
    back = Infinity,
    apex = 0;
  for (let i = 0; i < 400; i++) {
    move(p, new Set(), north, false);
    if (!p.tr.ride) break;
    far = Math.max(far, p.z);
    back = Math.min(back, p.z);
    apex = Math.max(apex, Math.abs(ride.angle));
    // The feet stay on the arc.
    expect(Math.hypot(p.x - rope.x, p.y - rope.y, p.z - rope.z)).toBeCloseTo(
      reach,
      2,
    );
  }
  expect(p.tr.ride).toBeTruthy();
  expect(far).toBeGreaterThan(rope.z + 1.5);
  expect(back).toBeLessThan(rope.z - 1);
  // Pumping forward on the downswing builds the arc.
  for (let i = 0; i < 600 && p.tr.ride; i++)
    move(
      p,
      new Set(ride.omega > 0 ? ["KeyW", "Run"] : ["KeyS", "Run"]),
      north,
      false,
    );
  expect(p.tr.ride ? Math.abs(ride.angle) + 1 : 2).toBeGreaterThan(apex + 0.2);
  // Let go on the way up and carry the speed out over the water.
  const q = at(-26, 3.6, 0.5);
  hold(q, ["KeyW", "Run"], north, () => q.z > 1.45);
  move(q, new Set(["KeyW", "Run"]), north, true);
  hold(q, ["KeyW", "Run"], north, () => !!candidate(q, north), 80);
  move(q, new Set(["KeyW", "Run", "KeyE"]), north, false);
  hold(q, [], north, () => q.tr.ride!.angle > 0.25, 200);
  move(q, new Set(), north, true);
  expect(q.tr.ride).toBeNull();
  expect(q.vz).toBeGreaterThan(2);
  expect(q.vy).toBeGreaterThan(2);
  hold(q, [], north, () => q.tr.swim || q.grounded, 300);
  expect(q.health).toBe(100);
});
it("lifts, carries and sets down the cell", () => {
  const p = at(cell.box.x + 0.6, 0, cell.box.z);
  const tap = (who = p) => {
    stepCarry(who, new Set());
    return stepCarry(who, new Set(["KeyL"]));
  };
  expect(carryPrompt(p)).toBe("L  Lift power cell");
  expect(carryPrompt(at(0, 0, 0))).toBe("");
  // Floating above it is too far: the cell has to be dived for.
  expect(carryPrompt(at(cell.box.x + 0.6, 1.15, cell.box.z))).toBe("");
  tap(at(0, 0, 0));
  expect(cell.held).toBe(false);
  tap();
  expect([cell.held, p.tr.carry]).toEqual([true, true]);
  expect(carryPrompt(p)).toBe("L  Put down");
  // Held in front of the chest, and it slows the carrier.
  stepCarry(p, new Set());
  expect(cell.box.y).toBeCloseTo(p.y + 1.1);
  const free = at(0, 0, -20),
    loaded = at(3, 0, -20);
  loaded.tr.carry = true;
  for (let i = 0; i < 60; i++) {
    move(free, new Set(["KeyW", "Run", "ShiftLeft"]), north, false);
    move(loaded, new Set(["KeyW", "Run", "ShiftLeft"]), north, false);
  }
  expect(free.vz).toBe(9);
  expect(loaded.vz).toBeCloseTo(4.5);
  // No fighting with full hands.
  const c = new Combat();
  c.step(loaded, new Set(["Fire"]), north, 0, loaded);
  expect(c.swing).toBe(0);
  expect(new PlayerDriver().motion(1 / 60, loaded, c, 0).upper).toBe("carry");
  // Put down away from the pedestal: it stays where it was left.
  expect(tap()).toBeUndefined();
  expect([cell.held, cell.placed, p.tr.carry]).toEqual([false, false, false]);
  expect(Math.hypot(cell.box.x - p.x, cell.box.z - p.z)).toBeCloseTo(0.5);
  // Grabbing a ledge drops it.
  tap();
  p.tr.grip = {
    kind: "wall",
    b: solids[3],
    x: 1,
    z: 0,
    path: [],
    pivot: spawn(),
    reach: 0,
    angle: 0,
    omega: 0,
  };
  stepCarry(p, new Set());
  expect(cell.held).toBe(false);
  // Set down at the pedestal: delivered, once.
  p.tr.grip = null;
  tap();
  Object.assign(p, at(pedestal.x, 0, pedestal.z - 1));
  expect(carryPrompt(p)).toBe("L  Set the cell on the pedestal");
  expect(tap()).toBe("delivered");
  expect(cell.placed).toBe(true);
  expect(cell.box.y).toBeCloseTo(1.09);
  expect(tap()).toBeUndefined();
  expect(cell.held).toBe(false);
  expect(carryPrompt(p)).toBe("");
});
it("can finish the salvage mission from the stairs to the pedestal", () => {
  const p = at(-20.8, 0, 1),
    t = new Tracker(mission("salvage")!);
  let leg = 0;
  const run = (
    keys: string[],
    yaw: number | (() => number),
    done: () => boolean,
    limit = 1500,
  ) => {
    leg++;
    for (let i = 0; i < limit && !done(); i++) {
      const held = new Set(keys);
      const result = stepCarry(p, held);
      move(p, held, typeof yaw === "number" ? yaw : yaw(), false);
      t.update(
        {
          x: p.x,
          y: p.y,
          z: p.z,
          state: p.state,
          grounded: p.grounded,
          built: false,
          detected: false,
          civilianHurt: false,
        },
        result === "delivered" ? [{ type: "deliver" }] : [],
      );
    }
    expect(
      done(),
      "leg " + leg + " " + [p.x, p.y, p.z, p.state, p.breath],
    ).toBe(true);
  };
  const to = (x: number, z: number) => () => Math.atan2(x - p.x, z - p.z);
  const near =
    (x: number, z: number, r = 0.4) =>
    () =>
      Math.hypot(p.x - x, p.z - z) < r;
  // Up the outside stairs to the deck, then over the wall into the water.
  run(["KeyW", "Run"], north, () => p.z > 9 && p.y > 2.7);
  run(["KeyW", "Run"], -east, () => p.tr.swim);
  // Swim over the cell, sink, lift it.
  run(
    ["KeyW", "Run"],
    to(cell.box.x + 0.5, cell.box.z),
    near(cell.box.x + 0.5, cell.box.z, 0.5),
  );
  run(["KeyC"], north, () => p.y === 0);
  expect(t.done(0)).toBe(true);
  run(["KeyC"], north, () => true);
  run(["KeyC", "KeyL"], north, () => cell.held, 2);
  // Surface, swim to the steps and walk out with it.
  run(["Space"], north, () => p.state !== "Underwater");
  expect(p.breath).toBeGreaterThan(40);
  run(["KeyW", "Run"], to(-22.6, 13.6), near(-22.6, 13.6, 0.6));
  run(["KeyW", "Run"], south, () => !p.tr.swim && p.y > 2.7);
  expect(cell.held).toBe(true);
  // Across the deck, down the stairs, round to the pedestal.
  run(["KeyW", "Run"], to(-20.8, 8.5), near(-20.8, 8.5, 0.5));
  run(["KeyW", "Run"], south, () => p.z < 1.2 && p.grounded);
  run(["KeyW", "Run"], to(-19, 3.6), near(-19, 3.6, 0.5));
  run([], north, () => true);
  run(["KeyL"], north, () => t.status === "complete", 3);
  expect(p.health).toBe(100);
  expect(t.reward).toBe(250);
});
it("animates swimming, the rope and carrying", () => {
  for (const state of ["Swim", "Tread", "Underwater", "Rope"]) {
    const name = baseClip({ state, speed: 2 });
    expect(clips[name] ?? liveClips[name], state).toBeDefined();
    expect(name, state).not.toBe("idle");
  }
  expect(clips.carry).toBeDefined();
  const rig = makeRig(),
    p = at(-26, 4, 7);
  p.tr.ride = {
    kind: "rope",
    index: 0,
    along: 0,
    speed: 0,
    path: [],
    angle: 0.4,
    omega: 0,
    heading: 0,
    reach: 5.9,
  };
  expect(swingMount(p, rig)).toEqual({ x: 0, y: 0, z: 0, tilt: -0.4 });
  const pose = restPose();
  expect(gripHands(rig, pose, p)).toBe(true);
  expect(solve(rig, pose).at[index.RightHand][1]).toBeCloseTo(1.93, 2);
  // A swimmer is busy for the upper body layer too.
  const swimmer = at(-26, 1.15, 8);
  swimmer.tr.swim = true;
  const c = new Combat();
  c.equip(4);
  c.unsheathe();
  expect(
    new PlayerDriver().motion(1 / 60, swimmer, c, 0).upper,
  ).toBeUndefined();
});
