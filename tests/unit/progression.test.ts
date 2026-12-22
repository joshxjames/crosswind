import { isChallenge } from "../../src/challenges";
import { expect, it } from "vitest";
import {
  abilities,
  available,
  award,
  buy,
  discover,
  fresh,
  level,
  maxLevel,
  need,
  next,
  perks,
  points,
  upgrades,
} from "../../src/progression";
import { mission, missions, Tracker } from "../../src/missions";
import { basePerks, weapons } from "../../src/catalog";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { opportunity } from "../../src/stealth";
import { spawn } from "../../src/controller";
import { bowSlot, ids, sites } from "../../src/inventory";
import { plans } from "../../src/building";

function clear(id: string, ticks = 600, sides = false) {
  const m = mission(id)!;
  const t = new Tracker(m, {
    progress: m.objectives.map((o) => (o.side && !sides ? 0 : (o.count ?? 1))),
    elapsed: ticks,
  });
  t.status = "complete";
  return t;
}
it("maps experience to levels with a cap", () => {
  expect([0, 149, 150, 449, 450, 2250].map(level)).toEqual([1, 1, 2, 2, 3, 6]);
  expect(level(1e9)).toBe(maxLevel);
  for (let n = 2; n <= maxLevel; n++)
    expect(need(n)).toBeGreaterThan(need(n - 1));
});
it("pays in full once, a fifth on repeats, and keeps the best time", () => {
  const p = fresh();
  const first = award(p, clear("first-run", 900, true));
  expect(first).toEqual({
    xp: 200,
    level: 2,
    levelled: true,
    unlocked: ["Quick hands"],
  });
  expect(award(p, clear("first-run", 500)).xp).toBe(30);
  award(p, clear("first-run", 700));
  expect(p.missions["first-run"]).toEqual({ runs: 3, best: 500 });
  expect(p.xp).toBe(260);
});
it("pays nothing for a mission that was not completed", () => {
  const p = fresh(),
    t = new Tracker(mission("courier")!);
  t.fail("Time up");
  expect(award(p, t).xp).toBe(0);
  expect(award(p, new Tracker(mission("courier")!)).xp).toBe(0);
  expect(p.missions).toEqual({});
  expect(p.xp).toBe(0);
});
it("unlocks missions along the chain", () => {
  const p = fresh();
  // The yard chain opens one mission at a time. The city's challenges
  // (src/challenges.ts) and errands are offered about the streets from the
  // start, except the story, which opens deed by deed.
  const yard = missions.filter((m) => !isChallenge(m) && m.mode !== "city");
  expect(yard.filter((m) => available(p, m)).map((m) => m.id)).toEqual([
    "first-run",
  ]);
  expect(available(p, mission("c-ledger")!)).toBe(true);
  expect(available(p, mission("c-petition")!)).toBe(false);
  expect(next(p)?.id).toBe("first-run");
  award(p, clear("first-run"));
  expect(available(p, mission("range-clear")!)).toBe(true);
  expect(available(p, mission("courier")!)).toBe(true);
  expect(available(p, mission("supply-run")!)).toBe(false);
  expect(next(p)?.id).toBe("range-clear");
  for (const m of missions) award(p, clear(m.id));
  expect(next(p)).toBeUndefined();
});
it("spends one point per rank and enforces both limits", () => {
  const p = fresh();
  expect(points(p)).toBe(0);
  expect(buy(p, "weapon1")).toBe(false);
  p.xp = need(6);
  expect(points(p)).toBe(5);
  expect([1, 2, 3, 4].map(() => buy(p, "weapon1"))).toEqual([
    true,
    true,
    true,
    false,
  ]);
  expect(buy(p, "reinforced")).toBe(true);
  expect(buy(p, "thrift")).toBe(true);
  expect(buy(p, "thrift")).toBe(false);
  expect(buy(p, "nonsense")).toBe(false);
  expect(points(p)).toBe(0);
  expect(upgrades.length).toBe(weapons.length + 2);
});
it("awards discovery experience once per landmark", () => {
  const p = fresh();
  expect(discover(p, "Bell Court")?.xp).toBe(15);
  expect(discover(p, "Bell Court")).toBeUndefined();
  expect(p.xp).toBe(15);
});
it("derives neutral perks for a new career and every ability by its level", () => {
  expect(perks(fresh())).toEqual(basePerks());
  const p = { ...fresh(), xp: need(6), reinforced: 2, thrift: 1 };
  p.weapons[bowSlot] = 2;
  const k = perks(p);
  expect([k.reload, k.noise, k.heal, k.reach, k.loot]).toEqual([
    0.8, 0.6, 1.4, 0.6, 1.25,
  ]);
  expect(k.damage[bowSlot]).toBeCloseTo(1.3);
  expect(k.structure).toBeCloseTo(1.4);
  expect(k.cost).toBeCloseTo(0.9);
  expect(abilities.map((a) => a.level)).toEqual([2, 3, 4, 5, 6]);
});
it("applies perks inside combat, inventory, stealth and construction", () => {
  restoreRange();
  const p = { ...spawn(), x: -19, z: -17 };
  const profile = { ...fresh(), xp: need(6), reinforced: 1, thrift: 2 };
  profile.weapons[bowSlot] = 2;
  const c = new Combat();
  c.apply(perks(profile));
  // Bow: 55 x 1.3 rounds to 72, and nocking shortens from 32 ticks to 26.
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 4);
  c.slot = bowSlot;
  c.unsheathe();
  const bot = c.targets[1];
  // A tap of attack: the bow looses as it is let go.
  c.step(p, new Set(["Fire"]), 0, 0, { x: p.x, y: 1.2, z: p.z });
  c.step(p, new Set(), 0, 0, { x: p.x, y: 1.2, z: p.z });
  expect(c.reload).toBe(26);
  for (let i = 0; i < 15; i++) c.step(p, new Set(), 0, 0, p);
  expect(bot.hp).toBe(28);
  // Scavenger and field medic.
  expect(c.pack.collect(sites[1]).gained).toEqual([{ id: ids.wood, qty: 15 }]);
  p.health = 10;
  expect(c.pack.heal(p, ids.bandage)).toBe("+35 HP");
  // Thrift and reinforced frames.
  const builder = { ...spawn(), x: 20, z: -18 };
  const wood = c.build.stock[0];
  const wall = c.build.place(
    { slot: 0, turn: 0, mat: 0, x: 20, z: -14, y: 0 },
    builder,
  )!;
  expect(c.build.cost(0)).toBe(Math.ceil(plans[0].cost * 0.8));
  expect(c.build.stock[0]).toBe(wood - c.build.cost(0));
  expect(wall.max).toBe(Math.round(plans[0].hp * 1.2));
  c.build.clear();
  // Long reach: a rear takedown from 2.5 m.
  c.patrol = new Patrol(c, false, true);
  const guard = c.patrol.agents[0];
  guard.yaw = Math.PI;
  c.reload = c.cooldown = c.swing = 0;
  const stalker = { ...spawn(), z: guard.pos.z + 2.5 };
  expect(opportunity(c.patrol, stalker, Math.PI)?.kind).toBe("Rear");
  c.apply(basePerks());
  expect(opportunity(c.patrol, stalker, Math.PI)).toBeUndefined();
  restoreRange();
});
