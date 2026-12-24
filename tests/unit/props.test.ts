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
import { bombRadius, Combat, fuseTicks, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { move, spawn, type Player } from "../../src/controller";
import {
  bowSlot,
  ids,
  installSites,
  items,
  recipes,
  recipeText,
  sites,
} from "../../src/inventory";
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
// The chest inside the vault north-west of the yard.
const vault = sites.findIndex((s) => s.x === -27.6 && s.z === 27.6);
const prop = (c: Combat, body: object) =>
  c.targets.find((t) => t.body === body)!;

it("throws a lit bomb that rolls, burns its fuse down and bursts", () => {
  const c = new Combat(),
    p = at(-19, 0, -22);
  expect(c.pack.count(ids.bomb)).toBe(0);
  c.pack.give(ids.bomb, 1);
  tick(c, p, ["KeyK"], 0, 0.1);
  // Lit in the hand and drawn back; a tap throws it after the shortest
  // wind-up.
  expect([c.bombs.length, c.pack.count(ids.bomb), !!c.lit]).toEqual([
    0,
    0,
    true,
  ]);
  expect(c.feedback).toBe("Bomb lit  /  0 left");
  expect(c.cues.map((q) => q.name)).toContain("fuse");
  // It lands, bounces and rolls to a stop, hissing, and goes off when the
  // fuse has burnt for three seconds from when it was lit, not when it
  // lands.
  let burnt = 1,
    rested = 0,
    hisses = 0;
  while ((c.lit || c.bombs.length) && burnt < 400) {
    c.cues = [];
    tick(c, p, [], 0, 0.1);
    hisses += c.cues.filter((q) => q.name === "fuse").length;
    if (c.bombs[0]?.resting) rested++;
    burnt++;
  }
  expect(burnt).toBe(fuseTicks);
  expect(rested).toBeGreaterThan(30);
  expect(hisses).toBeGreaterThanOrEqual(6);
  expect(c.blasts.length).toBe(1);
  const blast = c.blasts[0];
  // Short of the bots, on the ground in front of them.
  expect(blast.y).toBeCloseTo(bombRadius, 2);
  expect(blast.z).toBeGreaterThan(-16);
  expect(blast.z).toBeLessThan(-11.5);
  const [left, middle, right] = c.targets;
  expect(middle.hp).toBeLessThan(100);
  expect(middle.hp).toBeLessThan(left.hp);
  expect(middle.hp).toBeLessThan(right.hp);
  expect(p.health).toBe(100);
  for (let i = 0; i < 20; i++) tick(c, p, [], 0);
  expect(c.blasts.length).toBe(0);
  // None left to throw.
  tick(c, p, ["KeyK"], 0);
  expect(c.bombs.length).toBe(0);
  expect(c.feedback).toBe("No bombs - craft them in the field pack");
  expect(c.pack.count(ids.bomb)).toBe(0);
});
it("bounces a bomb off a wall instead of bursting on it", () => {
  const c = new Combat(),
    p = at(20, 0, -18),
    wall = c.build.place({ slot: 0, turn: 0, mat: 0, x: 20, z: -14, y: 0 }, p)!;
  c.pack.give(ids.bomb, 1);
  const eye = { x: p.x, y: p.y + 2, z: p.z - 4 };
  c.step(p, new Set(["KeyK"]), 0, 0.12, eye);
  while (!c.bombs.length) c.step(p, idle, 0, 0.12, eye);
  let turned = false;
  for (let i = 0; i < 60; i++) {
    c.step(p, idle, 0, 0.12, eye);
    turned ||= c.bombs[0].velocity.z < 0;
  }
  // Back off the face, never through it, and still burning.
  expect(turned).toBe(true);
  expect(c.bombs[0].origin.z).toBeLessThan(-14.15);
  expect(wall.target.hp).toBe(wall.max);
  for (let i = 0; i < fuseTicks; i++) c.step(p, idle, 0, 0, p);
  expect(wall.target.hp).toBeLessThan(wall.max);
  c.build.clear();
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
it("crafts a bomb from gathered saltpetre and sulfur, charcoal and a fuse", () => {
  const c = new Combat(),
    bag = c.pack;
  const make = (id: number) =>
    bag.craft(recipes.findIndex((r) => r.makes === id));
  // Nothing in the pack to start with but wood, stone and metal.
  expect(make(ids.powder)).toBe("Not enough materials");
  expect(make(ids.bomb)).toBe("Not enough materials");
  // Two harvests of saltpetre and one of sulfur at the yard's row.
  const pile = (id: number) =>
    sites.find((s) => s.kind === "node" && s.loot[0].id === id && s.x < 50)!;
  bag.collect(pile(ids.saltpetre));
  bag.collect(pile(ids.saltpetre));
  bag.collect(pile(ids.sulfur));
  expect([bag.count(ids.saltpetre), bag.count(ids.sulfur)]).toEqual([6, 2]);
  expect(make(ids.charcoal)).toBe("Crafted 2 Charcoal");
  expect(make(ids.fuse)).toBe("Crafted 2 Fuse");
  expect(make(ids.powder)).toBe("Crafted 1 Black powder");
  expect(make(ids.bomb)).toBe("Crafted 1 Bomb");
  expect(bag.count(ids.bomb)).toBe(1);
  // Wood for the charcoal and the fuse, metal for the shell.
  expect([bag.count(ids.wood), bag.count(ids.metal)]).toEqual([172, 88]);
  expect([
    bag.count(ids.saltpetre),
    bag.count(ids.sulfur),
    bag.count(ids.charcoal),
    bag.count(ids.powder),
    bag.count(ids.fuse),
  ]).toEqual([2, 1, 1, 0, 1]);
  // Not enough saltpetre for a second charge: nothing is spent.
  expect(make(ids.powder)).toBe("Not enough materials");
  expect(bag.count(ids.saltpetre)).toBe(2);
  expect(bag.spend(ids.bomb, 2)).toBe(false);
  expect(bag.count(ids.bomb)).toBe(1);
  // Every recipe reads clearly in the pack.
  expect(recipes.map(recipeText)).toContain(
    "Black powder ×1  /  3 Saltpetre + 1 Sulfur + 1 Charcoal",
  );
  expect(recipes.map(recipeText)).toContain(
    "Bomb ×1  /  1 Black powder + 2 Metal + 1 Fuse",
  );
});
it("never leaves a bomb or gun ammunition in a chest or a pile", () => {
  for (const site of sites)
    for (const stack of site.loot) {
      expect(stack.id, site.name).not.toBe(ids.bomb);
      expect(items[stack.id].name, site.name).not.toMatch(/round|grenade/i);
    }
  // Bombs come only from the workbench, and only from powder.
  const bombs = recipes.filter((r) => r.makes === ids.bomb);
  expect(bombs.length).toBe(1);
  expect(bombs[0].cost.map((c) => c.id)).toContain(ids.powder);
  // Saltpetre and sulfur grow at the yard row and in the city, and chests
  // hold some saltpetre and sulfur too.
  for (const id of [ids.saltpetre, ids.sulfur]) {
    const piles = sites.filter((s) => s.kind === "node" && s.loot[0].id === id);
    expect(piles.map((s) => s.x > 50)).toEqual([false, true]);
    expect(
      sites.some((s) => s.kind === "cache" && s.loot.some((l) => l.id === id)),
    ).toBe(true);
  }
});
it("shatters glass with one shot and opens the window as a way in", () => {
  const c = new Combat(),
    p = at(-26.5, 0, 22.6);
  const pane = prop(c, glass[0]);
  // The pane blocks the opening until it breaks.
  for (let i = 0; i < 80; i++) move(p, new Set(["KeyW", "KeyE"]), 0, false);
  expect(p.z).toBeLessThan(23.8);
  Object.assign(p, at(-26.5, 0, 21));
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.slot = bowSlot;
  c.unsheathe();
  // A tap of attack: the bow looses as it is let go.
  c.step(p, new Set(["Fire"]), 0, 0, { x: p.x, y: 1.9, z: p.z });
  c.step(p, idle, 0, 0, { x: p.x, y: 1.9, z: p.z });
  for (let i = 0; i < 12 && pane.hp; i++) c.step(p, idle, 0, 0, p);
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
  expect(c.pack.count(ids.powder)).toBe(2);
  expect(c.pack.count(ids.fuse)).toBe(2);
  expect(c.pack.count(ids.bomb)).toBe(0);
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
      { type: "collect", id: ids.powder, qty: 2 },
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
  c.pack.collect(sites[vault]);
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
  expect(next.pack.count(ids.powder)).toBe(2);
  expect(next.pack.remaining[vault]).toBe(0);
});
it("upgrades a version 1 checkpoint to the current save format", () => {
  const c = new Combat(),
    t = new Tracker(mission("courier")!);
  const run = capture(c, at(0, 0, -2), 0, 0.2, t);
  // What version 1 stored: six weapons with the pistol in hand, arrows,
  // pistol and rifle rounds, bandages and medkits but no grenades, no
  // vault chest or mineral piles, and five targets.
  const old = {
    ...blank(),
    version: 1,
    run: {
      ...run,
      slot: 4,
      gear: [
        ...run.gear,
        { owned: true, loaded: 8 },
        { owned: false, loaded: 0 },
      ],
      other: [0, 32, 0, 2, 0],
      remaining: run.remaining.slice(0, vault),
      targets: run.targets.slice(0, 5),
    },
  };
  const save = parse(JSON.parse(JSON.stringify(old))).save!;
  expect(save.version).toBe(VERSION);
  expect(save.run?.slot).toBe(0);
  // The silver purse, added since, comes in empty.
  expect(save.run?.other).toEqual([0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
  expect(save.run?.remaining).toEqual(run.remaining);
  restoreRange();
  const next = new Combat();
  restore(save.run!, next, spawn());
  expect(next.pack.count(ids.bomb)).toBe(0);
  expect(next.pack.count(ids.bandage)).toBe(2);
  expect(prop(next, glass[0]).hp).toBe(15);
  // A version 1 save with no checkpoint only changes its number.
  expect(parse({ ...blank(), version: 1 }).save).toEqual(blank());
});
it("animates pushing and throwing", () => {
  expect(clips[baseClip({ state: "Push", speed: 1.8 })].name).toBe("push");
  const c = new Combat(),
    d = new PlayerDriver();
  c.lob = 15;
  expect(d.motion(1 / 60, spawn(), c, 0)).toMatchObject({
    upper: "throw",
    scrub: 0.5,
  });
  expect(clips.throw).toBeDefined();
  expect(idle.size).toBe(0);
});
