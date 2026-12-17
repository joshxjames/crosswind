import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  barrels,
  gate,
  glass,
  installProps,
  plate,
  pushables,
  puzzle,
  resetProps,
  stepProps,
} from "../../src/props";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { move, spawn, type Player } from "../../src/controller";
import { installSites, recipes, sites } from "../../src/inventory";
import { solids } from "../../src/world";
import { Weather, clearSeconds, rainSeconds } from "../../src/weather";
import { mission, Tracker } from "../../src/missions";
import { capture, restore } from "../../src/checkpoint";
import { blank, parse, VERSION } from "../../src/save";
import { PlayerDriver } from "../../src/characterMotion";
import { baseClip } from "../../src/animator";
import { clips } from "../../src/clips";

const before = solids.length;
beforeAll(() => {
  installSites();
  installProps();
});
afterAll(() => {
  solids.splice(before);
});
beforeEach(() => {
  restoreRange();
  resetProps();
});
const south = Math.PI,
  west = -Math.PI / 2;
const at = (x: number, y: number, z: number): Player => ({
  ...spawn(),
  x,
  y,
  z,
});
const idle = new Set<string>();
// Run movement, props and combat together for one tick.
function tick(c: Combat, p: Player, keys: string[], yaw: number, pitch = 0) {
  const held = new Set(keys);
  const pushing = stepProps(p, held, yaw);
  move(p, held, yaw, false);
  c.step(p, held, yaw, pitch, { x: p.x, y: p.y + 1.4, z: p.z });
  return pushing;
}
const prop = (c: Combat, body: object) =>
  c.targets.find((t) => t.body === body)!;

it("throws a grenade that damages everything near where it lands", () => {
  const c = new Combat(),
    p = at(-19, 0, -22);
  expect(c.pack.count(14)).toBe(1);
  tick(c, p, ["KeyK"], 0, 0.1);
  expect([c.bombs.length, c.pack.count(14), c.lob]).toEqual([1, 0, 18]);
  expect(c.feedback).toBe("Grenade out  /  0 left");
  let flew = 0;
  while (c.bombs.length && flew++ < 200) tick(c, p, [], 0);
  expect(flew).toBeGreaterThan(20);
  expect(flew).toBeLessThan(120);
  const [left, middle, right] = c.targets;
  expect(middle.hp).toBeLessThan(60);
  expect(left.hp).toBeLessThan(100);
  expect(right.hp).toBeLessThan(100);
  expect(middle.hp).toBeLessThan(left.hp);
  expect(p.health).toBe(100);
  expect(c.blasts.length).toBe(1);
  for (let i = 0; i < 20; i++) tick(c, p, [], 0);
  expect(c.blasts.length).toBe(0);
  // None left to throw.
  tick(c, p, ["KeyK"], 0);
  expect(c.bombs.length).toBe(0);
  expect(c.feedback).toBe("No grenades");
  expect(c.pack.count(14)).toBe(0);
});
it("hurts a player standing in the blast and alerts the patrol", () => {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c)),
    p = at(0, 0, -20);
  c.explode({ x: 1.5, y: 0.5, z: -20 });
  tick(c, p, [], 0);
  expect(p.health).toBeLessThan(80);
  expect(p.health).toBeGreaterThan(40);
  const far = at(0, 0, -30);
  c.explode({ x: 1.5, y: 0.5, z: -20 });
  tick(c, far, [], 0);
  expect(far.health).toBe(100);
  expect(patrol.agents[0].noise ?? patrol.agents[0].last).toMatchObject({
    x: 1.5,
    z: -20,
  });
});
it("crafts grenades from metal and stone", () => {
  const c = new Combat(),
    index = recipes.findIndex((r) => r.makes === 14);
  expect(c.pack.craft(index)).toBe("Crafted 1 Grenade");
  expect([c.pack.count(14), c.pack.count(8), c.pack.count(7)]).toEqual([
    2, 84, 116,
  ]);
  expect(c.pack.spend(14, 3)).toBe(false);
  expect(c.pack.count(14)).toBe(2);
});
it("shatters glass with one shot and opens the window as a way in", () => {
  const c = new Combat(),
    p = at(-26.5, 0, 22.6);
  const pane = prop(c, glass[0]);
  // The pane blocks the opening until it breaks.
  for (let i = 0; i < 80; i++) move(p, new Set(["KeyW", "KeyE"]), 0, false);
  expect(p.z).toBeLessThan(23.8);
  Object.assign(p, at(-26.5, 0, 21));
  c.slot = 4;
  c.step(p, new Set(["Fire"]), 0, 0, { x: p.x, y: 1.9, z: p.z });
  expect(pane.hp).toBe(0);
  expect(c.feedback).toBe("Glass shattered");
  expect(solids.includes(glass[0])).toBe(false);
  expect(c.events).toEqual([{ type: "defeat", kind: "prop", role: undefined }]);
  let through = false;
  for (let i = 0; i < 240 && !through; i++) {
    move(p, new Set(["KeyW", "KeyE"]), 0, false);
    through = p.z > 24.6 && p.grounded;
  }
  expect(through).toBe(true);
  expect(p.y).toBeCloseTo(0);
});
it("sets off neighbouring barrels and breaks the pane beside them", () => {
  const c = new Combat(),
    p = at(0, 0, -20);
  const inside = prop(c, barrels[2]),
    pane = prop(c, glass[0]);
  c.damage({ target: inside, amount: 30 });
  expect(c.blasts.length).toBe(1);
  expect(pane.hp).toBe(0);
  expect(solids.includes(barrels[2])).toBe(false);
  // The two outdoor barrels stand too far away to chain.
  expect(prop(c, barrels[0]).hp).toBe(30);
  expect(c.events.filter((e) => e.type === "defeat").length).toBe(2);
  tick(c, p, [], 0);
  expect(p.health).toBe(100);
  // A new session restores every prop.
  restoreRange();
  expect(solids.includes(barrels[2]) && solids.includes(glass[0])).toBe(true);
  expect(prop(new Combat(), glass[0]).hp).toBe(15);
});
it("pushes the crate along one axis and stops it at obstacles", () => {
  const c = new Combat(),
    crate = pushables[0],
    p = at(crate.x, 0, crate.z + 1.4);
  let pushed = 0;
  for (let i = 0; i < 120; i++) pushed += +tick(c, p, ["KeyW"], south);
  expect(pushed).toBeGreaterThan(80);
  expect(crate.z).toBeLessThan(26.5);
  expect(crate.x).toBe(-21.5);
  expect(p.z - crate.z).toBeGreaterThan(0.9);
  expect(p.z - crate.z).toBeLessThan(1.1);
  // Walking away, or alongside, leaves it where it is.
  const rest = crate.z;
  for (let i = 0; i < 40; i++) tick(c, p, ["KeyS"], south);
  for (let i = 0; i < 40; i++) tick(c, p, ["KeyD"], south);
  expect(crate.z).toBe(rest);
  // Pushed west, it stops against the vault wall.
  Object.assign(crate, { x: -21.5, z: 28.4 });
  Object.assign(p, at(-20.3, 0, 28.4));
  for (let i = 0; i < 400; i++) tick(c, p, ["KeyW"], west);
  expect(crate.x).toBeCloseTo(-23.1, 1);
  expect(
    solids.some(
      (s) =>
        s !== crate &&
        Math.abs(s.x - crate.x) < 0.2 &&
        Math.abs(s.z - crate.z) < 0.2 &&
        s.h > 2,
    ),
  ).toBe(false);
});
it("opens the gate while the plate is held and never shuts it on the player", () => {
  const c = new Combat(),
    crate = pushables[0],
    p = at(plate.x, 0, plate.z);
  expect(gate.y).toBe(1.5);
  for (let i = 0; i < 60; i++) tick(c, p, [], 0);
  expect(puzzle.pressed).toBe(true);
  expect(puzzle.open).toBe(1);
  expect(gate.y + gate.h / 2).toBeLessThan(0);
  // Stepping off lets it close again.
  Object.assign(p, at(-20, 0, 20));
  for (let i = 0; i < 60; i++) tick(c, p, [], 0);
  expect([puzzle.pressed, puzzle.open, gate.y]).toEqual([false, 0, 1.5]);
  // The crate holds it open.
  Object.assign(crate, { x: plate.x, z: plate.z + 0.3 });
  for (let i = 0; i < 60; i++) tick(c, p, [], 0);
  expect(puzzle.open).toBe(1);
  // Shut gate blocks the way; open gate lets the player through.
  const walker = at(-22.4, 0, 26.5);
  for (let i = 0; i < 90; i++) tick(c, walker, ["KeyW"], west);
  expect(walker.x).toBeLessThan(-25);
  // Taking the crate away while someone stands in the gateway holds it.
  Object.assign(crate, { x: -21.5, z: 28.5 });
  const stuck = at(gate.x, 0, gate.z);
  for (let i = 0; i < 90; i++) tick(c, stuck, [], 0);
  expect(puzzle.open).toBe(1);
  Object.assign(stuck, at(-26, 0, 26.5));
  for (let i = 0; i < 60; i++) tick(c, stuck, [], 0);
  expect(puzzle.open).toBe(0);
  const shut = at(-22.4, 0, 26.5);
  for (let i = 0; i < 90; i++) tick(c, shut, ["KeyW"], west);
  expect(shut.x).toBeGreaterThan(-23.5);
});
it("can finish the vault mission by solving the plate puzzle", () => {
  const c = new Combat(),
    crate = pushables[0],
    p = at(crate.x, 0, crate.z + 1.3),
    t = new Tracker(mission("break-in")!);
  const run = (
    keys: string[],
    yaw: () => number,
    done: () => boolean,
    limit = 900,
  ) => {
    for (let i = 0; i < limit && !done(); i++) {
      tick(c, p, keys, yaw());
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
        c.events.splice(0),
      );
    }
    expect(done(), [p.x, p.z, crate.z, puzzle.open].join(" ")).toBe(true);
  };
  const to = (x: number, z: number) => () => Math.atan2(x - p.x, z - p.z);
  const near =
    (x: number, z: number, r = 0.35) =>
    () =>
      Math.hypot(p.x - x, p.z - z) < r;
  run(
    ["KeyW"],
    () => south,
    () => puzzle.open === 1,
  );
  expect(Math.hypot(crate.x - plate.x, crate.z - plate.z)).toBeLessThan(
    plate.radius,
  );
  run(["KeyW"], to(-20.2, 25), near(-20.2, 25));
  run(["KeyW"], to(-22.4, 26.5), near(-22.4, 26.5));
  run(["KeyW"], to(-26.5, 26.5), near(-26.5, 26.5));
  run(["KeyW"], to(-27.3, 27.3), near(-27.3, 27.3, 0.5));
  run(
    [],
    () => 0,
    () => Math.hypot(p.vx, p.vz) < 0.1,
  );
  expect(c.pack.prompt(p)).toBe("G  Open supply chest");
  run(
    ["KeyG"],
    () => 0,
    () => t.status === "complete",
    3,
  );
  expect(c.pack.count(14)).toBe(3);
  expect(t.reward).toBe(200);
});
it("pays the side objective for breaking a prop", () => {
  const t = new Tracker(mission("break-in")!);
  t.update(
    {
      x: 0,
      y: 0,
      z: 0,
      state: "Idle",
      grounded: true,
      built: false,
      detected: false,
      civilianHurt: false,
    },
    [
      { type: "defeat", kind: "bot" },
      { type: "defeat", kind: "prop" },
      { type: "collect", id: 14, qty: 2 },
    ],
  );
  expect(t.status).toBe("complete");
  expect(t.reward).toBe(240);
});
it("turns rain on a fixed cycle and dulls enemy senses with it", () => {
  const w = new Weather();
  for (let i = 0; i < clearSeconds * 60; i++) w.step();
  expect(w.rain).toBe(0);
  expect(w.conditions).toEqual({ sight: 1, hearing: 1, rain: 0 });
  expect(w.label).toBe("");
  for (let i = 0; i < 3 * 60; i++) w.step();
  expect(w.rain).toBeCloseTo(0.5);
  for (let i = 0; i < 20 * 60; i++) w.step();
  expect(w.conditions).toEqual({ sight: 0.7, hearing: 0.55, rain: 1 });
  expect(w.label).toMatch(/harder to see and hear/);
  for (let i = 0; i < (rainSeconds - 23) * 60; i++) w.step();
  expect(w.rain).toBe(0);
  // Sight: a guard notices a standing player 14 m ahead only in clear weather.
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c)),
    guard = patrol.agents[0];
  guard.yaw = south;
  const p = at(guard.pos.x, 0, guard.pos.z - 14);
  expect(patrol.canSee(guard, p)).toBe(true);
  c.conditions = { sight: 0.7, hearing: 0.55, rain: 1, hour: 12 };
  expect(patrol.canSee(guard, p)).toBe(false);
  // Hearing: a noise 8 m away carries in the dry and is lost in the rain.
  const noise = { x: guard.pos.x, y: 0, z: guard.pos.z + 8 };
  patrol.hear(noise, 10);
  expect(guard.noise).toBeUndefined();
  c.conditions = { sight: 1, hearing: 1, rain: 0, hour: 12 };
  patrol.hear(noise, 10);
  expect(guard.noise).toMatchObject({ z: noise.z });
});
it("has guards raise the alarm and melee fighters charge", () => {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c));
  const [guard, , melee, ranged] = patrol.agents;
  const p = at(guard.pos.x, 0, guard.pos.z - 2.5);
  guard.yaw = south;
  for (let i = 0; i < 12 && guard.group !== "Engaged"; i++) patrol.step(p, 0);
  expect(guard.group).toBe("Engaged");
  expect(c.feedback).toBe("Guard raises the alarm");
  expect(guard.shout).toBeGreaterThan(500);
  // Allies within earshot head for the player's position.
  for (let i = 0; i < 12; i++) patrol.step(p, 0);
  const near = [melee, ranged].filter(
    (a) => Math.hypot(a.pos.x - guard.pos.x, a.pos.z - guard.pos.z) <= 14,
  );
  expect(near.length).toBeGreaterThan(0);
  for (const a of near) expect(a.group, a.role).not.toBe("Routine");
  // The call does not repeat while its timer runs.
  c.feedback = "";
  guard.enter("Search");
  for (let i = 0; i < 12; i++) patrol.step(p, 0);
  expect(c.feedback).not.toBe("Guard raises the alarm");
  // Charge: a melee fighter in pursuit covers ground faster for a moment.
  const solo = new Combat(),
    squad = (solo.patrol = new Patrol(solo)),
    brute = squad.agents[2];
  const q = at(brute.pos.x, 0, brute.pos.z - 7);
  brute.yaw = south;
  brute.alert = 1;
  brute.enter("Pursue");
  let fastest = 0,
    last = brute.travelled;
  for (let i = 0; i < 120; i++) {
    squad.step(q, 0);
    fastest = Math.max(fastest, brute.travelled - last);
    last = brute.travelled;
  }
  expect(brute.rest).toBeGreaterThan(0);
  expect(fastest * 60).toBeCloseTo(brute.profile.speed * 1.6, 1);
});
it("keeps broken props broken through a checkpoint", () => {
  const c = new Combat(),
    p = at(0, 0, -20);
  c.damage({ target: prop(c, glass[0]), amount: 15 });
  c.pack.collect(sites.at(-1)!);
  const t = new Tracker(mission("break-in")!);
  const run = capture(c, p, 0, 0.2, t);
  expect(run.targets.length).toBe(5 + 4);
  const saved = parse(JSON.parse(JSON.stringify({ ...blank(), run }))).save!;
  expect(saved.run).toEqual(run);
  restoreRange();
  const next = new Combat();
  restore(saved.run!, next, spawn());
  expect(prop(next, glass[0]).hp).toBe(0);
  expect(solids.includes(glass[0])).toBe(false);
  expect(prop(next, barrels[0]).hp).toBe(30);
  expect(next.pack.count(14)).toBe(3);
  expect(next.pack.remaining.at(-1)).toBe(0);
});
it("upgrades a version 1 checkpoint to the current save format", () => {
  const c = new Combat(),
    t = new Tracker(mission("courier")!);
  const run = capture(c, at(0, 0, -2), 0, 0.2, t);
  // What version 1 stored: no grenade count, no vault chest, five targets.
  const old = {
    ...blank(),
    version: 1,
    run: {
      ...run,
      other: run.other.slice(0, 5),
      remaining: run.remaining.slice(0, -1),
      targets: run.targets.slice(0, 5),
    },
  };
  const save = parse(JSON.parse(JSON.stringify(old))).save!;
  expect(save.version).toBe(VERSION);
  expect(save.run?.other).toEqual([...run.other.slice(0, 5), 0]);
  expect(save.run?.remaining).toEqual(run.remaining);
  restoreRange();
  const next = new Combat();
  restore(save.run!, next, spawn());
  expect(next.pack.count(14)).toBe(0);
  expect(prop(next, glass[0]).hp).toBe(15);
  // A version 1 save with no checkpoint only changes its number.
  expect(parse({ ...blank(), version: 1 }).save).toEqual(blank());
});
it("animates pushing and throwing", () => {
  expect(clips[baseClip({ state: "Push", speed: 1.8 })].name).toBe("push");
  const c = new Combat(),
    d = new PlayerDriver();
  c.lob = 9;
  expect(d.motion(1 / 60, spawn(), c, 0)).toMatchObject({
    upper: "throw",
    scrub: 0.5,
  });
  expect(clips.throw).toBeDefined();
  expect(idle.size).toBe(0);
});
