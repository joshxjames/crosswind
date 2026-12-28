import { afterAll, beforeAll, expect, it } from "vitest";
import { shopFolk } from "../../src/interiors";
import { Combat } from "../../src/combat";
import { Patrol, type Agent } from "../../src/patrol";
import { spawn } from "../../src/controller";
import { districtSpawn, installCity } from "../../src/district";
import { installSites } from "../../src/inventory";
import { installRides } from "../../src/rides";
import { plantCover } from "../../src/stealth";
import { solids } from "../../src/world";
import { mission, Tracker, type Facts } from "../../src/missions";
import { watchTuning } from "../../src/watch";

// The city watch (src/watch.ts, src/patrol.ts) run through the sim as the
// game sets the areas up (src/main.ts reset).
const before = solids.length;
beforeAll(() => {
  installCity();
  installSites();
  installRides();
  plantCover();
});
afterAll(() => {
  solids.splice(before);
});
// Whether the player's weapon is drawn, set by the test rather than by the
// holster (src/sling.ts), so these stay about how the watch reacts.
function rig(c: Combat) {
  const state = { drawn: false };
  Object.defineProperty(c, "armed", { get: () => state.drawn });
  return state;
}
function city() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, true)),
    weapon = rig(c);
  // Out of everyone's way, as if the player were elsewhere in the city.
  const p = { ...spawn(), x: 120, z: 120 };
  const run = (ticks: number, each?: () => void) => {
    for (let i = 0; i < ticks; i++) {
      c.step(p, new Set(), 0, 0, p);
      each?.();
    }
  };
  return { c, patrol, p, run, weapon };
}
// The patrol district with the watch, everyone else out of the picture, and
// the player standing six metres in front of the first watchman.
function yard() {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c, false, false, true)),
    weapon = rig(c);
  const [w, partner] = patrol.watchmen;
  for (const a of patrol.agents)
    if (a.role !== "Watchman") {
      a.target.hp = 0;
      a.seen = -1;
    }
  const p = {
    ...spawn(),
    x: w.pos.x + 6 * Math.sin(w.yaw),
    z: w.pos.z + 6 * Math.cos(w.yaw),
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) c.step(p, new Set(), 0, 0, p);
  };
  return { c, patrol, p, run, weapon, w, partner };
}
const engaged = (a: Agent) => a.group === "Engaged";

it("puts the city watch on the streets, at peace with the player", () => {
  const { patrol, p, run } = city();
  Object.assign(p, districtSpawn);
  expect(patrol.watchmen.length).toBeGreaterThanOrEqual(3);
  // Five townsfolk, and Shop Row's keepers and customers (src/interiors.ts).
  expect(patrol.agents.filter((a) => a.role === "Civilian").length).toBe(
    5 + shopFolk.length,
  );
  for (const w of patrol.watchmen) {
    expect(w.role).toBe("Watchman");
    expect(w.hostile).toBe(false);
  }
  run(240);
  expect(patrol.watchmen.some(engaged)).toBe(false);
  // The watch is not among the hostiles a mission counts.
  expect(patrol.remaining).toBe(4);
  // The patrol district has a pair of its own; the default patrol has none.
  const c = new Combat();
  expect(new Patrol(c, false, false, true).watchmen.length).toBe(2);
  expect(new Patrol(c).watchmen.length).toBe(0);
  expect(new Patrol(c, false, true).watchmen.length).toBe(0);
});

it("has a watchman now and then pick on a townsperson, hurting but never killing", () => {
  const { patrol, run } = city();
  const folk = patrol.agents.filter((a) => a.role === "Civilian");
  let harassed = 0,
    staggered = 0,
    cowered = 0,
    lowest = Infinity;
  run(60 * 90, () => {
    if (patrol.watchmen.some((w) => w.state === "Harass")) harassed++;
    for (const v of folk) {
      if (v.staggered) staggered++;
      if (v.state === "Cower") cowered++;
      lowest = Math.min(lowest, v.target.hp);
    }
  });
  expect(harassed).toBeGreaterThan(0);
  expect(staggered).toBeGreaterThan(0);
  expect(cowered).toBeGreaterThan(0);
  expect(folk.some((v) => v.target.hp < v.profile.hp)).toBe(true);
  expect(lowest).toBeGreaterThanOrEqual(watchTuning.floor);
  expect(folk.every((v) => v.target.hp > 0)).toBe(true);
  // Their bullying is not the player harming the townsfolk.
  expect(patrol.civilianHurt).toBe(false);
  // Not constant: the watch spends most of its time on its rounds.
  expect(harassed).toBeLessThan(60 * 90 * 0.5);
});

it("leaves a player who runs through the town alone", () => {
  const { patrol, p, run } = city();
  const guards = patrol.agents.filter((a) => a.role !== "Civilian");
  // Past each guard in turn, sprinting close by in full view.
  for (const g of guards) {
    Object.assign(p, {
      x: g.pos.x + 2.5 * Math.sin(g.yaw),
      y: g.pos.y,
      z: g.pos.z + 2.5 * Math.cos(g.yaw),
      vx: 6,
      state: "Sprint",
      grounded: true,
    });
    run(180);
    expect(guards.some(engaged), g.role).toBe(false);
  }
  expect(guards.some((g) => g.hostile)).toBe(false);
  expect(p.health).toBe(100);
});

it("has a struck guard fight back, and only those who saw it join in", () => {
  const { c, patrol, p, run } = city();
  const [a, partner, far] = patrol.watchmen;
  Object.assign(p, { x: a.pos.x, z: a.pos.z - 3 });
  const from = (b: Agent) => Math.atan2(p.x - b.pos.x, p.z - b.pos.z);
  a.yaw = from(a);
  // Looking the other way, it sees nothing, but comes to look.
  partner.yaw = from(partner) + Math.PI;
  run(1);
  partner.yaw = from(partner) + Math.PI;
  c.damage({ target: a.target, amount: 10, source: "melee" });
  run(1);
  expect(a.hostile).toBe(true);
  expect(partner.hostile).toBe(false);
  // It sees the next blow.
  partner.yaw = from(partner);
  c.damage({ target: a.target, amount: 10, source: "melee" });
  run(1);
  expect(partner.hostile).toBe(true);
  expect(engaged(a) && engaged(partner)).toBe(true);
  expect(far.hostile).toBe(false);
  // The ordinary combat AI then fights the player.
  run(240);
  expect(p.health).toBeLessThan(100);
});

it("lets a guard killed unseen go unavenged", () => {
  const { c, patrol, p, run, weapon } = city();
  const [a, partner] = patrol.watchmen;
  weapon.drawn = false;
  Object.assign(p, { x: a.pos.x, z: a.pos.z - 3 });
  run(1);
  partner.yaw = Math.atan2(partner.pos.x - p.x, partner.pos.z - p.z);
  c.damage({ target: a.target, amount: 1000, source: "melee" });
  run(1);
  expect(patrol.agents.some((b) => b.lawful && b.hostile)).toBe(false);
});

it("brings the guards near by down on a player who hurts a townsperson", () => {
  const { c, patrol, p, run } = city();
  const [a, , far] = patrol.watchmen;
  const victim = patrol.agents.find((b) => b.role === "Civilian")!;
  Object.assign(victim.pos, { x: a.pos.x + 5, z: a.pos.z });
  Object.assign(p, { x: a.pos.x + 6, z: a.pos.z });
  run(1);
  // Even one facing away hears it.
  a.yaw = Math.atan2(a.pos.x - p.x, a.pos.z - p.z);
  c.damage({ target: victim.target, amount: 5, source: "melee" });
  run(1);
  expect(a.hostile).toBe(true);
  expect(far.hostile).toBe(false);
});

it("warns and stands off at a drawn weapon, but never attacks for it", () => {
  const { c, p, run, weapon, w, partner } = yard();
  run(60);
  expect(w.wary).toBe(0);
  expect(w.group).toBe("Routine");
  weapon.drawn = true;
  const notes: string[] = [];
  let confronted = false;
  for (let i = 0; i < 1200; i++) {
    run(1);
    notes.push(...c.notes.splice(0));
    if (w.state === "Confront") confronted = true;
  }
  expect(notes.some((n) => n.startsWith("Watchman: "))).toBe(true);
  expect(confronted).toBe(true);
  expect(w.hostile || partner.hostile).toBe(false);
  expect(p.health).toBe(100);
});

it("settles the watch back to its rounds once the weapon is put away", () => {
  const { w, run, weapon } = yard();
  weapon.drawn = true;
  run(150);
  expect(w.wary).toBeGreaterThan(watchTuning.bark);
  expect(w.group).toBe("Alert");
  weapon.drawn = false;
  run(600);
  expect(w.hostile).toBe(false);
  expect(w.wary).toBe(0);
  expect(w.group).toBe("Routine");
});

it("notices a drawn weapon sooner on patrol and in stealth training", () => {
  for (const training of [false, true]) {
    const alert = (drawn: boolean) => {
      const c = new Combat(),
        patrol = (c.patrol = new Patrol(c, false, training));
      rig(c).drawn = drawn;
      const [guard] = patrol.agents;
      for (const a of patrol.agents) if (a !== guard) a.target.hp = 0;
      // Past the opening hold of the training exercise.
      guard.age = Math.max(guard.age, 0);
      const p = {
        ...spawn(),
        x: guard.pos.x + 8 * Math.sin(guard.yaw),
        z: guard.pos.z + 8 * Math.cos(guard.yaw),
      };
      for (let i = 0; i < 24; i++) c.step(p, new Set(), 0, 0, p);
      return guard.alert;
    };
    const sheathed = alert(false),
      drawn = alert(true);
    expect(sheathed, "training " + training).toBeGreaterThan(0);
    expect(drawn, "training " + training).toBeGreaterThan(sheathed * 1.4);
  }
});

it("backs townsfolk away from a drawn weapon close by", () => {
  const near = (drawn: boolean) => {
    const c = new Combat(),
      patrol = (c.patrol = new Patrol(c));
    rig(c).drawn = drawn;
    const civilian = patrol.agents[1];
    for (const a of patrol.agents) if (a !== civilian) a.target.hp = 0;
    const p = {
      ...spawn(),
      x: civilian.pos.x + 5.5 * Math.sin(civilian.yaw),
      z: civilian.pos.z + 5.5 * Math.cos(civilian.yaw),
    };
    for (let i = 0; i < 12; i++) c.step(p, new Set(), 0, 0, p);
    return civilian.state;
  };
  expect(near(false)).not.toBe("Retreat");
  expect(near(true)).toBe("Retreat");
});

it("does not fail 'leave the civilian unharmed' for harming the watch", () => {
  const { c, patrol, p, run } = city();
  const t = new Tracker(mission("gate-breach")!);
  const facts = (): Facts => ({
    x: p.x,
    y: p.y,
    z: p.z,
    state: p.state,
    grounded: p.grounded,
    built: false,
    detected: false,
    civilianHurt: patrol.civilianHurt,
  });
  run(1);
  for (const w of patrol.watchmen)
    c.damage({ target: w.target, amount: 1000, source: "melee" });
  run(1);
  t.update(facts(), c.events.splice(0));
  expect(t.status).toBe("active");
  // Nor do they count towards defeating the market patrol.
  expect(t.progress[0]).toBe(0);
  // Hurting a townsperson still does.
  const civilian = patrol.agents.find((a) => a.role === "Civilian")!;
  c.damage({ target: civilian.target, amount: 5, source: "melee" });
  run(1);
  t.update(facts(), c.events.splice(0));
  expect([t.status, t.reason]).toEqual(["failed", "Civilian harmed"]);
});
