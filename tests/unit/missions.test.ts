import { afterAll, beforeAll, expect, it } from "vitest";
import { mission, missions, Tracker, type Facts } from "../../src/missions";
import type { GameEvent } from "../../src/catalog";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { move, spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { installFurnishing, installInteriors } from "../../src/interiors";
import { ids, installSites, sites } from "../../src/inventory";
import { opportunity, plantCover } from "../../src/stealth";
import { installRides } from "../../src/rides";
import { solids, type Box } from "../../src/world";
import { leewardSolids } from "../../src/leeward";
import { leeward, outOf } from "../../src/realm";
import { groundAt } from "../../src/terrain";

const before = solids.length;
beforeAll(() => {
  installCity();
  // Shop Row, as the game installs it with the city (src/interiors.ts).
  installInteriors();
  installFurnishing();
  installSites();
  installRides();
  plantCover();
});
afterAll(() => {
  solids.splice(before);
});
const facts = (over: Partial<Facts> = {}): Facts => ({
  x: 0,
  y: 0,
  z: -2,
  state: "Idle",
  grounded: true,
  built: false,
  detected: false,
  civilianHurt: false,
  ...over,
});
const get = (id: string) => mission(id)!;

it("defines a consistent, reachable mission chain", () => {
  expect(new Set(missions.map((m) => m.id)).size).toBe(missions.length);
  for (const m of missions) {
    const required = m.objectives.filter((o) => !o.side);
    expect(required.length, m.id).toBeGreaterThan(0);
    const stages = [...new Set(required.map((o) => o.stage ?? 0))].sort();
    expect(stages, m.id).toEqual(stages.map((_, i) => i));
    // Every prerequisite exists and the chain ends at an open mission.
    let cursor = m,
      hops = 0;
    while (cursor.requires) {
      cursor = get(cursor.requires);
      expect(cursor, m.id).toBeDefined();
      expect(++hops).toBeLessThan(missions.length);
    }
  }
});
it("covers every objective style the design calls for", () => {
  const used = new Set<string>(
    missions.flatMap((m) => m.objectives.map((o) => o.on)),
  );
  for (const on of [
    "reach",
    "height",
    "state",
    "defeat",
    "takedown",
    "collect",
    "build",
    "distract",
  ])
    expect(used.has(on), on).toBe(true);
  expect(missions.some((m) => m.kind === "Side")).toBe(true);
  expect(missions.some((m) => m.seconds)).toBe(true);
  expect(missions.some((m) => m.objectives.some((o) => o.side))).toBe(true);
});
it("places every waypoint where the player can actually stand", () => {
  const held = solids.slice();
  // Leeward's stand in Leeward's streets (src/leeward.ts).
  const use = (boxes: readonly Box[]) => {
    solids.length = 0;
    for (const b of boxes) solids.push(b);
  };
  for (const m of missions)
    for (const o of m.objectives) {
      if (o.on !== "reach") continue;
      use(outOf(leeward, o.x, o.z) < 0 ? leewardSolids : held);
      const y = o.y ?? groundAt(o.x, o.z);
      const p = Object.assign(spawn(), { x: o.x, z: o.z, y });
      for (let i = 0; i < 30; i++) move(p, new Set(), 0, false);
      expect(p.respawns, o.text).toBe(0);
      expect(Math.hypot(p.x - o.x, p.z - o.z), o.text).toBeLessThan(0.01);
      expect(p.y, o.text).toBeCloseTo(y, 1);
      const t = new Tracker({ ...m, objectives: [{ ...o, stage: 0 }] });
      t.update(facts({ x: p.x, y: p.y, z: p.z, grounded: p.grounded }));
      expect(t.status, o.text).toBe("complete");
    }
  use(held);
});
it("opens required objectives stage by stage and tracks side objectives throughout", () => {
  const t = new Tracker(get("first-run"));
  const enter = (state: string) => {
    t.update(facts({ state: "Run" }));
    return t.update(facts({ state }));
  };
  expect(enter("Swing")).toEqual([]);
  expect(t.stage).toBe(0);
  expect(enter("Dive")).toEqual([4]);
  expect(enter("Mantle")).toEqual([0]);
  expect(enter("Swing")).toEqual([1]);
  expect(enter("Balance")).toEqual([2]);
  expect(t.status).toBe("active");
  expect(enter("SoftLanding")).toEqual([3]);
  expect(t.status).toBe("complete");
  expect(t.reward).toBe(200);
  const elapsed = t.elapsed;
  t.update(facts());
  expect(t.elapsed).toBe(elapsed);
});
it("counts a held state once per entry", () => {
  const t = new Tracker({
    ...get("first-run"),
    objectives: [{ on: "state", states: ["Roll"], count: 2, text: "Roll" }],
  });
  for (let i = 0; i < 20; i++) t.update(facts({ state: "Roll" }));
  expect(t.progress[0]).toBe(1);
  t.update(facts());
  t.update(facts({ state: "Roll" }));
  expect(t.status).toBe("complete");
});
it("filters events by target, item and material", () => {
  const sweep = new Tracker(get("district-sweep"));
  const npc = (role: string): GameEvent => ({
    type: "defeat",
    kind: "npc",
    role,
  });
  sweep.update(facts(), [
    npc("Civilian"),
    { type: "defeat", kind: "bot" },
    { type: "defeat", kind: "structure" },
    npc("Guard"),
    npc("Elite"),
  ]);
  expect(sweep.progress[0]).toBe(2);
  const depot = new Tracker(get("supply-run"));
  depot.update(facts(), [
    { type: "collect", id: ids.wood, qty: 30 },
    { type: "collect", id: ids.stone, qty: 9 },
    { type: "collect", id: ids.saltpetre, qty: 8 },
  ]);
  expect(depot.progress).toEqual([24, 9, 0, 0]);
  const tower = new Tracker(get("watchtower"));
  tower.update(facts({ y: 7, built: true }), [
    { type: "build", slot: 5, mat: 0 },
    { type: "build", slot: 5, mat: 1 },
  ]);
  expect(tower.progress).toEqual([2, 0, 1]);
  tower.update(facts(), [{ type: "build", slot: 4, mat: 0 }]);
  tower.update(facts({ y: 7, built: false }));
  expect(tower.status).toBe("active");
  tower.update(facts({ y: 7, built: true }));
  expect(tower.status).toBe("complete");
});
it("fails on the clock, on detection and on civilian harm", () => {
  const timed = new Tracker(get("courier"));
  for (let i = 0; i < 90 * 60 - 1; i++) timed.update(facts({ z: 30 }));
  expect(timed.status).toBe("active");
  expect(timed.remaining).toBeCloseTo(1 / 60);
  timed.update(facts({ z: 30 }));
  expect([timed.status, timed.reason]).toEqual(["failed", "Time up"]);
  expect(
    timed.update(facts(), [{ type: "collect", id: ids.metal, qty: 24 }]),
  ).toEqual([]);
  const quiet = new Tracker(get("silent-blade"));
  quiet.update(facts({ civilianHurt: true }));
  expect(quiet.status).toBe("active");
  quiet.update(facts({ detected: true }));
  expect(quiet.reason).toBe("Detected");
  const sweep = new Tracker(get("district-sweep"));
  sweep.update(facts({ detected: true }));
  expect(sweep.status).toBe("active");
  sweep.update(facts({ civilianHurt: true }));
  expect(sweep.reason).toBe("Civilian harmed");
});
it("lets the finishing blow beat a failure in the same tick", () => {
  const t = new Tracker(get("silent-blade"), {
    progress: [1, 0, 0],
    elapsed: 9,
  });
  expect(t.stage).toBe(1);
  expect(t.elapsed).toBe(9);
  t.update(facts({ x: 5, z: -24, detected: true }));
  expect(t.status).toBe("complete");
});
it("clamps restored progress to the mission's shape", () => {
  const t = new Tracker(get("range-clear"), {
    progress: [99, -4, 7],
    elapsed: -3,
  });
  expect(t.progress).toEqual([3, 0]);
  expect(t.elapsed).toBe(0);
});
it("completes the range mission through real combat damage", () => {
  restoreRange();
  const c = new Combat(),
    t = new Tracker(get("range-clear"));
  // The dagger from its rack on the left.
  const p = { ...spawn(), x: -21, z: -17 };
  c.step(p, new Set(["KeyG"]), 0, 0, p);
  t.update(facts(), c.events.splice(0));
  expect(t.done(1)).toBe(true);
  for (const target of c.targets.filter((x) => x.kind === "bot"))
    c.damage({ target, amount: 100 });
  c.damage({ target: c.targets[3], amount: 60 });
  t.update(facts(), c.events.splice(0));
  expect(t.status).toBe("complete");
  expect(t.reward).toBe(190);
  restoreRange();
});
it("reports harvests, patrol defeats, takedowns, distractions and builds", () => {
  const c = new Combat();
  c.patrol = new Patrol(c, false, true);
  const p = { ...spawn(), z: -7.25 };
  c.step(p, new Set(["KeyJ"]), Math.PI, 0, p);
  // The takedown plays out before the target goes down.
  for (let i = 0; i < 300 && c.patrol.takedowns.busy; i++)
    c.step(p, new Set(), Math.PI, 0, p);
  expect(c.events).toEqual([
    { type: "defeat", kind: "npc", role: "Guard" },
    { type: "takedown", method: "Rear" },
  ]);
  c.events.length = 0;
  c.cooldown = 0;
  c.step(p, new Set(["KeyN"]), 0, 0, p);
  expect(c.events).toEqual([{ type: "distract" }]);
  c.events.length = 0;
  const pile = sites[1];
  const q = { ...spawn(), x: pile.x, z: pile.z - 1 };
  c.previous.clear();
  c.step(q, new Set(["KeyG"]), 0, 0, q);
  expect(c.events).toEqual([{ type: "collect", id: ids.wood, qty: 12 }]);
  c.events.length = 0;
  const builder = { ...spawn(), x: 20, z: -18 };
  const wall = { slot: 0, turn: 0, mat: 1, x: 20, z: -14, y: 0 };
  const placed = c.build.place(wall, builder)!;
  c.build.manage(placed, "KeyU", builder);
  c.build.place({ ...wall, x: 60 }, builder);
  expect(c.events).toEqual([{ type: "build", slot: 0, mat: 1 }]);
  c.build.clear();
});
it("can finish the stealth mission unseen by sneaking to the fence", () => {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, true));
  const p = { ...spawn(), z: -7.25 };
  const t = new Tracker(get("silent-blade"));
  let yaw = Math.PI;
  const step = (keys: string[]) => {
    const held = new Set(keys);
    move(p, patrol.takedowns.filter(held), yaw, false);
    c.step(p, held, yaw, 0.18, p);
    t.update(
      facts({
        x: p.x,
        y: p.y,
        z: p.z,
        state: p.state,
        grounded: p.grounded,
        detected: patrol.agents.some(
          (a) => a.target.hp && a.role !== "Civilian" && a.group === "Engaged",
        ),
      }),
      c.events.splice(0),
    );
  };
  for (let i = 0; i < 20; i++) step(["KeyC"]);
  // The exercise opens with everyone else looking away from the foliage, so
  // the first guard can be taken at once, unwatched.
  expect(opportunity(patrol, p, yaw)).toMatchObject({
    kind: "Rear",
    watched: false,
  });
  step(["KeyC", "KeyJ"]);
  for (let i = 0; i < 300 && patrol.takedowns.busy; i++) step(["KeyC"]);
  expect(t.done(0)).toBe(true);
  for (let i = 0; i < 900 && t.status === "active"; i++) {
    yaw = Math.atan2(5 - p.x, -24 - p.z);
    step(["KeyC", "KeyW"]);
  }
  expect([t.status, t.reason]).toEqual(["complete", ""]);
  // Walking the same route upright is noticed.
  const loud = new Combat(),
    guards = (loud.patrol = new Patrol(loud, false, true));
  const q = { ...spawn(), z: -7.25 };
  let seen = false;
  for (let i = 0; i < 240; i++) {
    const held = new Set(["KeyW", "ShiftLeft"]);
    move(q, held, Math.PI, false);
    loud.step(q, held, Math.PI, 0.18, q);
    seen ||= guards.agents.some((a) => a.group === "Engaged");
  }
  expect(seen).toBe(true);
});
