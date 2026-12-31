import { afterAll, beforeAll, expect, it } from "vitest";
import { city, districtSpawn, installCity, town } from "../../src/district";
import { move, spawn } from "../../src/controller";
import { solids, type Box } from "../../src/world";
import { Navigation, cellKey, inWorld } from "../../src/navigation";
import { survey } from "../../src/crowd";
import { heightAt, landscapeTrees } from "../../src/nature";
import { river, riverZ } from "../../src/riverCourse";
import { riverWater } from "../../src/river";
import { riversideAnchors } from "../../src/anchors";
import {
  bridges,
  deckAt,
  inChannel,
  jetties,
  mill,
  moorings,
  northFace,
  onLand,
  quarter,
  riverBlocks,
  riverObstacles,
  runs,
  southFace,
  walkable,
  waterStairs,
} from "../../src/riverside";

const before = solids.length;
beforeAll(() => installCity());
afterAll(() => {
  solids.splice(before);
});
const mine = (b: Box) => b.z < quarter.top;

it("runs its quays straight along both banks, the river reaching each face", () => {
  expect(runs[0].x0).toBe(quarter.x0);
  expect(runs.at(-1)!.x1).toBe(quarter.x1);
  for (const r of runs)
    for (let x = r.x0; x <= r.x1; x += 0.5) {
      // Each face stands in the river along the whole run.
      expect(r.north).toBeLessThanOrEqual(riverZ(x) + river.half + 1e-6);
      expect(r.south).toBeGreaterThanOrEqual(riverZ(x) - river.half - 1e-6);
    }
  // A channel boats can use all the way through.
  for (const r of runs) expect(r.north - r.south).toBeGreaterThan(14);
  expect(northFace(0)).toBe(runs[2].north);
  expect(southFace(500)).toBe(runs.at(-1)!.south);
});

it("is dry ground on the quays and deep water between them", () => {
  for (const r of runs) {
    const x = (r.x0 + r.x1) / 2;
    expect(riverWater(x, r.north + 0.5)).toBeUndefined();
    expect(riverWater(x, r.south - 0.5)).toBeUndefined();
    expect(heightAt(x, r.north + 20)).toBeLessThan(0);
    // Deep enough to swim right up to the quay walls.
    for (const z of [r.north - 0.3, (r.north + r.south) / 2, r.south + 0.3]) {
      const w = riverWater(x, z)!;
      expect(w, `${x}, ${z}`).toBeDefined();
      expect(w.surface - w.floor).toBeGreaterThan(2.3);
    }
  }
  // Nothing grows through the quarter.
  expect(
    landscapeTrees(1).filter(
      (t) =>
        t.x > quarter.x0 - 2 &&
        t.x < quarter.x1 + 2 &&
        t.z < quarter.top + 2 &&
        t.z > quarter.south - 2,
    ),
  ).toEqual([]);
});

it("walks out of the South Gate down to the quay and over the Gate Bridge", () => {
  const p = Object.assign(spawn(), { x: 0, y: 0, z: -110, facing: Math.PI });
  const keys = new Set(["KeyW", "Run"]);
  const yaw = Math.PI;
  let top = 0;
  for (let i = 0; i < 2400 && p.z > southFace(0) - 14; i++) {
    move(p, keys, yaw, false);
    top = Math.max(top, p.y);
  }
  // Through the gate, up the ramp, over the deck and down on the far bank.
  expect(p.z).toBeLessThan(southFace(0) - 13);
  expect(top).toBeCloseTo(bridges[0].deck, 1);
  expect(p.y).toBeCloseTo(0, 2);
  expect(p.tr.swim).toBe(false);
});

it("lets a swimmer out by the water stairs", () => {
  for (const s of waterStairs) {
    const r = runs.find((q) => s.x >= q.x0 && s.x < q.x1)!,
      north = s.bank === "north",
      // Afloat beside the foot of the flight, swimming up it, then on to
      // the quay at the top.
      x = s.x + s.dir * 6.4,
      z = (north ? r.north : r.south) + (north ? -0.8 : 0.8);
    const p = Object.assign(spawn(), { x, y: river.level - 1.45, z });
    const up = s.dir > 0 ? -Math.PI / 2 : Math.PI / 2,
      ashore = north ? 0 : Math.PI;
    for (let i = 0; i < 600; i++)
      move(p, new Set(["KeyW"]), p.y > -0.6 ? ashore : up, false);
    expect(p.y, JSON.stringify(s)).toBeCloseTo(0, 3);
    expect(p.tr.swim).toBe(false);
    expect(onLand(p.x, p.z)).toBe(true);
  }
});

it("lets a swimmer out of the quarter along the river, both ways", () => {
  for (const x of [quarter.x0, quarter.x1]) {
    const west = x === quarter.x0,
      from = x + (west ? 6 : -6),
      p = Object.assign(spawn(), {
        x: from,
        y: river.level - 1.45,
        z: (northFace(from) + southFace(from)) / 2,
      });
    const yaw = west ? -Math.PI / 2 : Math.PI / 2;
    for (let i = 0; i < 900; i++) move(p, new Set(["KeyW"]), yaw, false);
    if (west) expect(p.x).toBeLessThan(x - 5);
    else expect(p.x).toBeGreaterThan(x + 5);
  }
});

it("routes the town's walkers over the bridges and never over the water", () => {
  const nav = new Navigation();
  for (const goal of [
    { x: 0, y: 0, z: southFace(0) - 20 },
    { x: 160, y: 0, z: southFace(160) - 15 },
    { x: 200, y: 0, z: northFace(200) + 4 },
  ]) {
    const path = nav.far({ ...districtSpawn }, goal, 80000);
    expect(path.length, JSON.stringify(goal)).toBeGreaterThan(3);
    expect(
      Math.hypot(path.at(-1)!.x - goal.x, path.at(-1)!.z - goal.z),
    ).toBeLessThan(2);
    for (const [i, n] of path.entries()) {
      expect(inWorld(n.x, n.z), JSON.stringify(n)).toBe(true);
      if (inChannel(n.x, n.z)) expect(deckAt(n.x, n.z)).toBeDefined();
      // Between nodes too: the pulled-straight legs keep to the ground.
      const m = path[i - 1];
      if (m)
        for (let t = 0; t <= 1; t += 0.05) {
          const x = m.x + (n.x - m.x) * t,
            z = m.z + (n.z - m.z) * t;
          if (z < -127.5) expect(walkable(x, z), `${x}, ${z}`).toBe(true);
        }
    }
    // Over the river the route keeps to a deck at the deck's height.
    for (const n of path.filter((n) => inChannel(n.x, n.z)))
      expect(n.y).toBeCloseTo(deckAt(n.x, n.z)!, 6);
  }
});

it("gives the crowd places on the quays, none on the water or the bridges", () => {
  const nav = new Navigation(),
    found = survey(nav, districtSpawn);
  const out = found.spots.filter((s) => s.z < quarter.top);
  expect(out.length).toBeGreaterThan(400);
  for (const s of out) {
    expect(onLand(s.x, s.z, 0.8), JSON.stringify(s)).toBe(true);
    expect(deckAt(s.x, s.z)).toBeUndefined();
  }
  // Both banks.
  expect(out.some((s) => s.z < southFace(s.x))).toBe(true);
  expect(nav.reach(districtSpawn).has(cellKey(160, southFace(160) - 12))).toBe(
    true,
  );
}, 60_000);

it("builds the quarter in the town's kit, on its ground, clear of the water", () => {
  const houses = town.houses.filter((h) => mine(h.box));
  expect(houses.length).toBeGreaterThan(80);
  for (const { box: b } of houses) {
    expect([6, 9, 12]).toContain(b.h);
    for (const [x, z] of [
      [b.x - b.w / 2, b.z - b.d / 2],
      [b.x + b.w / 2, b.z + b.d / 2],
    ])
      expect(onLand(x, z), `${b.x}, ${b.z}`).toBe(true);
  }
  expect(houses.filter((h) => h.pitched).length).toBeGreaterThan(20);
  expect(houses.filter((h) => !h.pitched).length).toBeGreaterThan(20);
  // Ladders, planks and hoists to climb by.
  expect(town.ladders.filter((l) => l.z < quarter.top).length).toBeGreaterThan(
    2,
  );
  expect(
    town.links.filter((l) => l.kind === "plank" && l.a.z < quarter.top).length,
  ).toBeGreaterThan(3);
  expect(riversideAnchors.length).toBeGreaterThan(2);
  for (const a of riversideAnchors)
    expect(onLand(a.land.x, a.land.z)).toBe(true);
  // The quarter's boxes are filed in the district's chunks beyond the wall.
  const chunks = [...city.values()].filter((c) => c.z * 32 < quarter.top);
  expect(chunks.length).toBeGreaterThan(30);
});

it("springs its bridges high over the water and tells the boats where to steer", () => {
  for (const b of bridges) {
    expect(b.soffit - river.level).toBeGreaterThan(2.8);
    expect(deckAt(b.x, (b.north + b.south) / 2)).toBe(b.deck);
    expect(deckAt(b.x, b.north + b.ramp + 0.5)).toBeUndefined();
    // Room for a boat between its piers.
    const zs = [
      b.north,
      ...new Set(b.piers.flatMap((p) => [p.z1, p.z0])),
      b.south,
    ].sort((p, q) => q - p);
    for (let i = 0; i + 1 < zs.length; i += 2)
      expect(zs[i] - zs[i + 1]).toBeGreaterThan(3.5);
    // Every pier is a block and is covered by the obstacle circles.
    for (const p of b.piers) {
      expect(riverBlocks).toContainEqual(p);
      expect(
        riverObstacles.some(
          (o) =>
            Math.hypot(o.x - (p.x0 + p.x1) / 2, o.z - (p.z0 + p.z1) / 2) <= o.r,
        ),
      ).toBe(true);
    }
  }
  // Stages, the mill race and the boats are in the water.
  for (const j of jetties)
    expect(inChannel((j.x0 + j.x1) / 2, (j.z0 + j.z1) / 2)).toBe(true);
  expect(inChannel(mill.x, mill.z)).toBe(true);
  // Each flight of water stairs and each boat beside a single run of quay.
  for (const b of riverBlocks) {
    const a = runs.find((r) => b.x0 >= r.x0 - 1e-6 && b.x1 <= r.x1 + 1e-6);
    expect(a, JSON.stringify(b)).toBeDefined();
  }
  for (const m of moorings)
    expect(inChannel(m.x, m.z), JSON.stringify(m)).toBe(true);
});
