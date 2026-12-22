import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Combat } from "../../src/combat";
import { Patrol, type Agent } from "../../src/patrol";
import { spawn, type Player } from "../../src/controller";
import { districtSpawn, installCity } from "../../src/district";
import { installSites } from "../../src/inventory";
import { installRides } from "../../src/rides";
import { plantCover } from "../../src/stealth";
import { solids } from "../../src/world";
import {
  corners,
  crowdTuning,
  density,
  withinRoof,
  viewOf,
} from "../../src/crowd";
import { variantOf, figureTiers } from "../../src/patrolVisuals";
import { capture } from "../../src/checkpoint";
import { blank, parse } from "../../src/save";
import { mission, Tracker } from "../../src/missions";

// The busy city (src/crowd.ts, src/patrol.ts `populate`): townsfolk on
// errands, the watch in pairs and at posts, sentries on the roofs, all
// simulated by distance from the player.
vi.setConfig({ testTimeout: 120_000 });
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
function city(hour = 12) {
  const c = new Combat();
  c.conditions.hour = hour;
  const patrol = (c.patrol = new Patrol(c, true).populate(districtSpawn));
  const p: Player = { ...spawn(), ...districtSpawn };
  const run = (ticks: number, each?: () => void) => {
    for (let i = 0; i < ticks; i++) {
      c.step(p, new Set(), 0, 0, p);
      each?.();
    }
  };
  return { c, patrol, p, run };
}
const crowdOf = (patrol: Patrol) => patrol.agents.filter((a) => a.crowd);
const sentries = (patrol: Patrol) => patrol.agents.filter((a) => a.roof);

it("thins the streets at night and fills them by day", () => {
  expect(density(12)).toBe(1);
  expect(density(15)).toBe(1);
  expect(density(2)).toBeLessThan(0.25);
  expect(density(23.5)).toBeLessThan(0.25);
  // Mornings fill and evenings empty gradually.
  expect(density(7)).toBeGreaterThan(density(6));
  expect(density(21)).toBeLessThan(density(20));
  const day = city(12).patrol,
    night = city(1).patrol;
  const out = (p: Patrol) => crowdOf(p).filter((a) => !a.inside).length;
  expect(out(day)).toBe(crowdTuning.townsfolk);
  expect(out(night)).toBeLessThan(crowdTuning.townsfolk * 0.35);
  expect(out(night)).toBeGreaterThan(0);
});

it("fills the city with townsfolk, the watch and roof sentries", () => {
  const { patrol } = city();
  const folk = crowdOf(patrol);
  expect(folk.length).toBe(crowdTuning.townsfolk);
  expect(patrol.agents.length).toBeGreaterThan(150 + 20);
  // Townsfolk look different: several outfits, dyes and heights.
  const looks = new Set(folk.map((a, n) => variantOf(a, n).key));
  expect(looks.size).toBeGreaterThan(20);
  expect(folk.filter((a) => a.carry).length).toBeGreaterThan(10);
  // The watch walks in pairs and stands posts.
  const watch = patrol.agents.filter((a) => a.lod && a.role === "Watchman");
  expect(watch.filter((a) => a.escort).length).toBeGreaterThanOrEqual(4);
  expect(watch.filter((a) => a.dwell > 300).length).toBeGreaterThanOrEqual(4);
  // Sentries on roofs, bows mostly, all of the city's watch.
  const roof = sentries(patrol);
  expect(roof.length).toBeGreaterThanOrEqual(6);
  expect(roof.filter((a) => a.role === "Archer").length).toBeGreaterThan(
    roof.length / 2,
  );
  for (const a of roof) {
    expect(a.civic && !a.hostile).toBe(true);
    expect(a.pos.y).toBeGreaterThanOrEqual(4);
    expect(patrol.watchmen).toContain(a);
  }
  // None of them is a hostile a mission counts.
  expect(patrol.remaining).toBe(new Patrol(new Combat(), true).remaining);
});

it("keeps the crowd moving: errands, browsing and talking in pairs", () => {
  const { patrol, run } = city();
  const folk = crowdOf(patrol),
    start = folk.map((a) => ({ ...a.pos }));
  let chats = 0,
    walking = 0,
    standing = 0;
  run(60 * 40, () => {
    if (patrol.frame % 60) return;
    for (const a of folk) {
      if (a.inside) continue;
      if (a.state === "Patrol") walking++;
      if (a.state === "Idle") standing++;
    }
    chats += folk.filter(
      (a) => patrol.crowd!.routines.get(a)?.errand === "chat",
    ).length;
  });
  const moved = folk.filter(
    (a, i) => Math.hypot(a.pos.x - start[i].x, a.pos.z - start[i].z) > 4,
  ).length;
  expect(moved).toBeGreaterThan(folk.length * 0.6);
  expect(chats).toBeGreaterThan(0);
  // A mix of walking and standing about.
  expect(walking).toBeGreaterThan(standing * 0.3);
  expect(standing).toBeGreaterThan(walking * 0.2);
  // Nobody walks into a wall: everyone stands somewhere open.
  for (const a of folk)
    if (!a.inside && !a.pos.y)
      expect(
        patrol.nav.open(a.pos.x, a.pos.z) ||
          patrol.nav.open(a.pos.x + 0.5, a.pos.z) ||
          patrol.nav.open(a.pos.x - 0.5, a.pos.z) ||
          patrol.nav.open(a.pos.x, a.pos.z + 0.5) ||
          patrol.nav.open(a.pos.x, a.pos.z - 0.5),
        a.pos.x + "," + a.pos.z,
      ).toBe(true);
});

it("steps people round each other rather than through", () => {
  const { patrol, run } = city();
  let close = 0,
    samples = 0;
  run(60 * 20, () => {
    if (patrol.frame % 30) return;
    const near = patrol.agents.filter(
      (a) => a.target.hp && !a.inside && !a.tier && !a.pos.y,
    );
    for (const [i, a] of near.entries())
      for (const b of near.slice(i + 1)) {
        samples++;
        if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.35) close++;
      }
  });
  expect(samples).toBeGreaterThan(1000);
  expect(close / samples).toBeLessThan(0.002);
});

it("simulates by distance: full near the player, paths only further out", () => {
  const { patrol, p, run } = city();
  run(60);
  const tiers = [0, 1, 2].map(
    (t) => patrol.agents.filter((a) => a.lod && a.tier === t).length,
  );
  expect(tiers.every((n) => n > 5)).toBe(true);
  for (const a of patrol.agents) {
    if (!a.lod || a.group !== "Routine") continue;
    const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
    if (d < crowdTuning.near - 6) expect(a.tier).toBe(0);
    if (d > crowdTuning.mid + 6) expect(a.tier).toBe(2);
  }
  // Far ones still get about: they follow their paths in coarse steps.
  const far = patrol.agents.filter((a) => a.crowd && a.tier === 2),
    from = far.map((a) => ({ ...a.pos }));
  run(60 * 20);
  expect(
    far.filter(
      (a, i) => Math.hypot(a.pos.x - from[i].x, a.pos.z - from[i].z) > 3,
    ).length,
  ).toBeGreaterThan(far.length * 0.4);
  // The figures follow suit: a few dozen in full, the rest stand-ins.
  expect(figureTiers.skinned).toBeLessThanOrEqual(64);
  expect(figureTiers.near).toBeLessThan(figureTiers.skinned);
});

it("keeps roof sentries on their roofs as they walk them", () => {
  const { patrol, run } = city();
  const roof = sentries(patrol),
    seen = new Set<Agent>();
  const start = roof.map((a) => ({ ...a.pos }));
  run(60 * 60, () => {
    for (const a of roof) {
      expect(withinRoof(a.roof!, a.pos)).toBe(true);
      if (a.state === "Patrol") seen.add(a);
    }
  });
  expect(seen.size).toBe(roof.length);
  expect(
    roof.filter(
      (a, i) => Math.hypot(a.pos.x - start[i].x, a.pos.z - start[i].z) > 1,
    ).length,
  ).toBeGreaterThan(roof.length / 2);
});

// A sentry at a corner, looking out over the street below, and a spot in
// the street it looks down on.
function overlook(patrol: Patrol, p: Player) {
  for (const a of sentries(patrol)) {
    const r = a.roof!,
      c = corners(r)[0];
    a.pos = { ...c };
    Object.assign(a.target.body, { x: c.x, y: c.y + 0.91, z: c.z });
    a.path = [];
    a.age = -100000;
    a.yaw = Math.atan2(c.x - (r.x0 + r.x1) / 2, c.z - (r.z0 + r.z1) / 2);
    for (const d of [8, 10, 12, 14]) {
      const x = c.x + d * Math.sin(a.yaw),
        z = c.z + d * Math.cos(a.yaw);
      if (!patrol.nav.open(x, z, 3)) continue;
      Object.assign(p, { x, y: 0, z, height: 1.8 });
      if (patrol.canSee(a, p)) return { a, at: { x, z } };
    }
  }
  return undefined;
}
it("lets a roof sentry see down into the street, further than a guard", () => {
  const { patrol, p } = city();
  const a = sentries(patrol)[0];
  expect(viewOf(a)).toBeGreaterThan(16);
  const found = overlook(patrol, p);
  expect(found).toBeDefined();
  // Close in under the wall of its own building, the roof hides the
  // player from it.
  const { a: sentry } = found!;
  const under = {
    x: sentry.pos.x + 1.9 * Math.sin(sentry.yaw),
    z: sentry.pos.z + 1.9 * Math.cos(sentry.yaw),
  };
  Object.assign(p, { ...under, y: 0 });
  expect(patrol.canSee(sentry, p)).toBe(false);
});

it("warns a trespasser off the roofs, then shoots", () => {
  const { patrol, p, run } = city();
  const a = sentries(patrol).find((s) => s.role === "Archer")!;
  const r = a.roof!;
  a.age = -100000;
  // The player up on the sentry's roof, a few metres in front of it.
  Object.assign(p, {
    x: Math.min(r.x1, a.pos.x + 4 * Math.sin(a.yaw)),
    y: r.y,
    z: Math.min(r.z1, Math.max(r.z0, a.pos.z + 4 * Math.cos(a.yaw))),
  });
  p.x = Math.max(r.x0, p.x);
  a.yaw = Math.atan2(p.x - a.pos.x, p.z - a.pos.z);
  const notes: string[] = [];
  run(60 * 12, () => {
    notes.push(...patrol.combat.notes.splice(0));
    a.age = Math.min(a.age, 0);
  });
  expect(notes.some((n) => /roof/i.test(n))).toBe(true);
  expect(a.hostile).toBe(true);
  expect(p.health).toBeLessThan(100);
  // It never left its roof.
  expect(withinRoof(r, a.pos)).toBe(true);
});

it("sends a townsperson in at a door and back out", () => {
  const { c, patrol, run } = city();
  const a = crowdOf(patrol).find((x) => !x.inside && !x.tier)!;
  const door = { x: a.pos.x + 2, y: 0, z: a.pos.z };
  expect(patrol.sendInside(a, door, 120)).toBe(true);
  run(600, () => {});
  // It went in (and, its time up, may have come out again).
  let went = false;
  const b = crowdOf(patrol).find((x) => !x.inside && !x.tier && x !== a)!;
  patrol.sendInside(b, { x: b.pos.x, y: 0, z: b.pos.z + 1 }, Infinity);
  run(400, () => {
    if (b.inside) went = true;
  });
  expect(went).toBe(true);
  expect(b.inside).toBe(true);
  // Indoors it cannot be struck or seen.
  const hit = c.cast(
    { x: b.pos.x, y: 1, z: b.pos.z - 3 },
    { x: 0, y: 0, z: 1 },
    6,
  );
  expect(hit.target?.body).not.toBe(b.target.body);
  patrol.bringOut(b);
  expect(b.inside).toBe(false);
  expect(b.target.body.y).toBeCloseTo(b.pos.y + 0.91);
  // Somebody who is not one of the crowd is not sent anywhere.
  expect(patrol.sendInside(patrol.agents[0], door)).toBe(false);
  void a;
});

it("saves every agent's health, not only the first eight", () => {
  const { c, patrol, p } = city();
  patrol.agents[100].target.hp = 21;
  const save = blank();
  save.run = capture(c, p, 0, 0, new Tracker(mission("district-sweep")!));
  const back = parse(JSON.parse(JSON.stringify(save))).save!;
  expect(back.run!.agents.length).toBe(patrol.agents.length);
  expect(back.run!.agents[100]).toBe(21);
});
