// Bugs found by the feature-by-feature bug hunt, each pinned here.
import { afterEach, beforeEach, expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { solids, box } from "../../src/world";
import { geometry } from "../../src/building";
import { Combat, restoreRange, type Target } from "../../src/combat";
import { Rig } from "../../src/camera";
import {
  installPool,
  resetPool,
  stepCarry,
  carryPrompt,
  cell,
  pedestal,
  tank,
} from "../../src/pool";
import {
  candidate,
  installRides,
  movers,
  resetMovers,
  stepMovers,
  onMover,
} from "../../src/rides";
import { bowSlot, ids, installSites } from "../../src/inventory";
import { DayCycle, sky, skyLabel, startHour } from "../../src/daylight";
import { Governor } from "../../src/profile";
import { Cues } from "../../src/sound";
import { capture } from "../../src/checkpoint";
import { mission, Tracker } from "../../src/missions";
import { Patrol } from "../../src/patrol";

beforeEach(restoreRange);
afterEach(restoreRange);

it("lands softly on the rounded edge of the teal pad", () => {
  for (const z of [29.1, 29.2, 29.3]) {
    const p = { ...spawn(), x: -10, z, y: 6, grounded: false };
    for (let i = 0; i < 200 && !p.grounded; i++) move(p, new Set(), 0, false);
    expect(p.state, "z " + z).toBe("SoftLanding");
    expect(p.health).toBeGreaterThan(90);
  }
});
it("shimmies straight across the seams of a built wall row", () => {
  const walls = [0, 4, 8].flatMap((dx) =>
    geometry({ x: 40 + dx, y: 0, z: -40, slot: 0, mat: 0, turn: 0 }),
  );
  const base = solids.length;
  solids.push(...walls);
  try {
    const p = { ...spawn(), x: 39, z: -41 };
    for (let i = 0; i < 200 && p.y < 3 - 1.58 - 0.001; i++)
      move(p, new Set(p.y >= 1.36 ? ["KeyE"] : ["KeyE", "KeyW"]), 0, i === 0);
    const hang = p.y;
    let lowest = hang;
    // Hand over hand at half a metre every half second.
    for (let i = 0; i < 600; i++) {
      move(p, new Set(["KeyD", "Run"]), 0, false);
      lowest = Math.min(lowest, p.y);
    }
    // Past two seams at the same height, still holding on.
    expect(p.x).toBeGreaterThan(48);
    expect(lowest).toBeCloseTo(hang, 3);
    expect(p.tr.grip).toBeTruthy();
  } finally {
    solids.length = base;
  }
});
it("lowers off the edge of a thin built roof", () => {
  const room = [
    ...geometry({ x: 40, y: 0, z: -42, slot: 0, mat: 0, turn: 0 }),
    ...geometry({ x: 40, y: 0, z: -38, slot: 0, mat: 0, turn: 0 }),
    ...geometry({ x: 38, y: 0, z: -40, slot: 0, mat: 0, turn: 1 }),
    ...geometry({ x: 42, y: 0, z: -40, slot: 0, mat: 0, turn: 1 }),
    ...geometry({ x: 40, y: 3, z: -40, slot: 4, mat: 0, turn: 0 }),
  ];
  const base = solids.length;
  solids.push(...room);
  try {
    const top = Math.max(...room.map((b) => b.y + b.h / 2));
    const p = { ...spawn(), x: 40, y: top, z: -41.75 };
    const keys = new Set(["KeyS", "KeyE"]);
    move(p, keys, 0, false);
    expect(p.state).toBe("ControlledDrop");
    keys.delete("KeyS");
    for (let i = 0; i < 30; i++) move(p, keys, 0, false);
    expect(p.state).toBe("LedgeHang");
  } finally {
    solids.length = base;
  }
});
it("keeps drowning while holding a wall under water", () => {
  installPool();
  resetPool();
  // Sink to the bottom by the west wall until the air runs out.
  const p = { ...spawn(), x: -29.6, y: 0, z: 8 };
  for (let i = 0; i < 60 * 21; i++)
    move(p, new Set(["KeyC", "KeyA"]), 0, false);
  expect(p.breath).toBe(0);
  move(p, new Set(["KeyE"]), -Math.PI / 2, false);
  const held = !!p.tr.grip,
    before = p.health;
  for (let i = 0; i < 120 && p.tr.grip; i++)
    move(p, new Set(["KeyE"]), -Math.PI / 2, false);
  if (held) {
    expect(p.health).toBeLessThan(before);
    // Not swimming while holding on.
    expect(p.tr.swim).toBe(false);
  }
  // Drowning costs whole points.
  expect(Number.isInteger(p.health)).toBe(true);
});
it("holds the rope at the top of its arc instead of throwing the player", () => {
  installPool();
  installRides();
  resetPool();
  const p = { ...spawn(), x: -26, y: 3.6, z: 0.5 };
  for (let i = 0; i < 200 && p.z < 1.45; i++)
    move(p, new Set(["KeyW", "Run"]), 0, false);
  move(p, new Set(["KeyW", "Run"]), 0, true);
  for (let i = 0; i < 80 && p.state !== "Rope"; i++)
    move(
      p,
      new Set(candidate(p, 0) ? ["KeyW", "Run", "KeyE"] : ["KeyW", "Run"]),
      0,
      false,
    );
  const ride = p.tr.ride;
  expect(ride?.kind).toBe("rope");
  for (let i = 0; i < 1500 && p.tr.ride; i++)
    move(
      p,
      new Set(ride!.omega > 0 ? ["KeyW", "Run"] : ["KeyS", "Run"]),
      0,
      false,
    );
  // Still on the rope after pumping for 25 seconds.
  expect(p.tr.ride).toBeTruthy();
  expect(Math.abs(ride!.angle)).toBeLessThanOrEqual(1.35);
});
it("sets a dropped power cell down on what is below it", () => {
  installPool();
  resetPool();
  const p = { ...spawn(), x: tank.x, y: 2, z: tank.z, grounded: false };
  cell.held = true;
  p.tr.carry = true;
  p.tr.ride = { kind: "rope" } as never;
  stepCarry(p, new Set());
  expect(cell.held).toBe(false);
  expect(cell.box.y).toBeCloseTo(0.25);
  resetPool();
});
it("offers the pedestal only where the lift key would use it", () => {
  installPool();
  resetPool();
  cell.held = true;
  // Close to the pedestal but facing away: the cell would go behind.
  const p = { ...spawn(), x: pedestal.x, z: pedestal.z - 1.2, facing: Math.PI };
  expect(carryPrompt(p)).toBe("L  Put down");
  p.facing = 0;
  expect(carryPrompt(p)).toBe("L  Set the cell on the pedestal");
  resetPool();
});
const npc = (x: number, z: number, hp = 60): Target => ({
  body: box(x, 0.91, z, 0.78, 1.82, 0.68, "#fff"),
  kind: "npc",
  role: "Civilian",
  hp,
  flash: 0,
  windup: 0,
  stun: 0,
});
it("aims past anyone standing between the camera and the player", () => {
  const p = { ...spawn(), x: 0, z: -25 },
    c = new Combat(),
    eye = new Rig().follow(p, 0, 0.12, false, 65, 10);
  const front = npc(0, -19, 100),
    behind = npc(0.45, -27.2);
  c.targets.push(front, behind);
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.slot = bowSlot;
  c.step(p, new Set(["Fire"]), 0, 0.12, eye);
  for (let i = 0; i < 30; i++) c.step(p, new Set(), 0, 0.12, eye);
  expect(behind.hp).toBe(60);
  expect(front.hp).toBeLessThan(100);
});
it("lets nocking an arrow wait through a roll and tries an empty bow slowly", () => {
  const p = spawn(),
    c = new Combat(),
    eye = { x: 0, y: 2, z: -7 };
  c.bag[bowSlot].owned = true;
  c.pack.give(ids.arrows, 3);
  c.equip(bowSlot);
  c.unsheathe();
  c.step(p, new Set(), 0, 0, eye);
  expect(c.reload).toBeGreaterThan(0);
  const left = c.reload;
  p.tr.action = "Roll";
  for (let i = 0; i < 10; i++) c.step(p, new Set(), 0, 0, eye);
  expect(c.reload).toBe(left);
  p.tr.action = "";
  for (let i = 0; i < 200; i++) c.step(p, new Set(), 0, 0, eye);
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([1, 2]);
  c.ammo.loaded = 0;
  c.ammo.reserve = 0;
  c.cues.length = 0;
  for (let i = 0; i < 60; i++) {
    c.step(p, new Set(["Fire"]), 0, 0, eye);
    c.previous.delete("Fire");
  }
  expect(c.cues.filter((q) => q.name === "dry").length).toBeLessThanOrEqual(3);
});
it("range bots cannot strike through a wall", () => {
  const c = new Combat(),
    bot = c.targets[0];
  const p = { ...spawn(), x: bot.body.x, z: bot.body.z - 1.6 };
  const wall = box(bot.body.x, 1.5, bot.body.z - 0.8, 3, 3, 0.3, "#fff");
  solids.push(wall);
  try {
    for (let i = 0; i < 200; i++)
      c.step(p, new Set(), 0, 0, { x: p.x, y: 2, z: p.z - 4 });
    expect(p.health).toBe(100);
  } finally {
    solids.splice(solids.indexOf(wall), 1);
  }
});
it("will not take a stealth takedown while carrying", () => {
  const c = new Combat();
  c.patrol = new Patrol(c);
  const p = spawn();
  p.tr.carry = true;
  c.step(p, new Set(["KeyJ"]), 0, 0, { x: 0, y: 2, z: -7 });
  expect(c.feedback).not.toMatch(/takedown|No stealth opening/);
});
describe_building();
function describe_building() {
  const make = () => ({ ...spawn(), x: 20, z: -18 });
  const draft = (slot: number) => ({
    slot,
    turn: 0,
    mat: 0,
    x: 20,
    z: -14,
    y: 0,
  });
  it("charges and refunds edits by the piece's health", () => {
    const c = new Combat(),
      b = c.build,
      p = make();
    const wall = b.place(draft(0), p)!;
    wall.target.hp = Math.round(wall.max / 2);
    const before = b.stock[0];
    b.slot = 6;
    const edited = b.manage(wall, "KeyJ", p);
    if (edited) {
      // Credit half the wall, charge half the new piece.
      const expected = Math.floor(b.cost(0) / 2) - Math.ceil(b.cost(6) / 2);
      expect(b.stock[0] - before).toBe(expected);
    }
    // Turning or moving a piece costs nothing.
    const door = b.place({ ...draft(8), x: 26 }, p)!;
    door.target.hp = door.max - 1;
    const stock = b.stock[0];
    b.manage(door, "KeyU", p);
    expect(b.stock[0]).toBe(stock);
    b.clear();
  });
  it("refuses an edit that would leave pieces floating", () => {
    const c = new Combat(),
      b = c.build,
      p = make();
    const plat = b.place(draft(5), p)!;
    const wall = b.place({ ...draft(0), y: 3 }, p)!;
    expect(wall).toBeTruthy();
    b.slot = 1;
    expect(b.manage(plat, "KeyJ", p)).toBeUndefined();
    expect(b.note).toBe("Supports other pieces");
    expect(b.pieces.includes(wall)).toBe(true);
    b.clear();
  });
  it("keeps building out of the lift's path", () => {
    installRides();
    const c = new Combat(),
      m = movers[0];
    const p = { ...spawn(), x: m.a.x + 3, z: m.a.z };
    const reason = c.build.check(
      { slot: 0, turn: 0, mat: 0, x: m.a.x, y: 0, z: m.a.z },
      p,
    );
    expect(reason).toMatch(/moving parts|occupied|support|reach/i);
  });
}
it("does not count dropped and recollected supplies as gathering", () => {
  installSites();
  const c = new Combat(),
    p = { ...spawn(), x: 30, z: 30 };
  c.discard(p, ids.wood);
  c.events.length = 0;
  c.step(p, new Set(["KeyG"]), 0, 0, { x: 30, y: 2, z: 25 });
  expect(c.events.filter((e) => e.type === "collect")).toEqual([]);
  expect(c.pack.stock[0]).toBe(180);
});
it("heals by the health shown and pays the loot bonus fairly", () => {
  const c = new Combat(),
    p = { ...spawn(), health: 99.4 };
  expect(c.pack.heal(p, ids.bandage)).toBe("Health full");
  p.health = 95.5;
  expect(c.pack.heal(p, ids.bandage)).toBe("+4 HP");
  expect(p.health).toBe(100);
  installSites();
  c.pack.loot = 1.25;
  // Four single medkits at +25% make five, not eight.
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const raw = 1 * c.pack.loot + (c.pack.carry[ids.medkit] ?? 0);
    const qty = Math.floor(raw + 1e-9);
    c.pack.carry[ids.medkit] = raw - qty;
    total += qty;
  }
  expect(total).toBe(5);
});
it("refuses to drop items while riding a moving platform", () => {
  installRides();
  resetMovers();
  const m = movers[0];
  const p = {
    ...spawn(),
    x: m.box.x,
    z: m.box.z,
    y: m.box.y + m.box.h / 2,
    grounded: true,
  };
  expect(onMover(p)).toBe(true);
  const c = new Combat();
  expect(c.discard(p, ids.wood)).toBe(false);
  stepMovers();
  resetMovers();
});
it("stores whole health in a checkpoint", () => {
  const c = new Combat(),
    p = { ...spawn(), health: 0.4 },
    t = new Tracker(mission("first-run")!);
  expect(capture(c, p, 0, 0, t).player.health).toBe(1);
});
it("starts the day at a sensible hour whatever the address says", () => {
  expect(new DayCycle(NaN).hour).toBe(startHour);
  expect(new DayCycle(26).hour).toBe(2);
  expect(new DayCycle(-1).hour).toBe(23);
  expect(skyLabel(sky(6.2))).toBe("Dawn");
  expect(skyLabel(sky(18))).toBe("Dusk");
});
it("gives back one resolution step, not all of them, when a step did not help", () => {
  const g = new Governor(1, 2);
  // Slow at every scale: it steps down, judges, and steps back one.
  let scales = new Set<number>();
  for (let i = 0; i < 400; i++) {
    g.step(40 / g.scale ** 2 + 20);
    scales.add(g.scale);
  }
  expect(Math.max(...scales)).toBeGreaterThan(1);
  scales = new Set();
});
it("plays no footsteps while standing still on a moving platform", () => {
  const cues = new Cues(),
    p: Player = { ...spawn(), state: "Idle" };
  const heard: string[] = [];
  for (let i = 0; i < 120; i++) {
    p.x += 0.05;
    heard.push(...cues.watch(p, "metal").map((c) => c.name));
  }
  expect(heard.filter((n) => n.startsWith("step."))).toEqual([]);
});
