import { afterAll, beforeAll, expect, it } from "vitest";
import {
  city,
  districtSpawn,
  installCity,
  landmarks,
  town,
} from "../../src/district";
import { Navigation, cellKey } from "../../src/navigation";
import { move, spawn } from "../../src/controller";
import { beyond } from "../../src/nature";
import { terrainAt } from "../../src/terrain";
import { quarterAt } from "../../src/town";
import { solids, type Box } from "../../src/world";

const before = solids.length;
beforeAll(() => installCity());
afterAll(() => {
  solids.splice(before);
});
const plan = (b: Box) => {
  const w = b.cross ? b.d : b.w,
    d = b.cross ? b.w : b.d;
  return { x0: b.x - w / 2, x1: b.x + w / 2, z0: b.z - d / 2, z1: b.z + d / 2 };
};
const meets = (
  a: ReturnType<typeof plan>,
  b: ReturnType<typeof plan>,
  pad = -0.01,
) =>
  a.x0 < b.x1 + pad &&
  a.x1 > b.x0 - pad &&
  a.z0 < b.z1 + pad &&
  a.z1 > b.z0 - pad;

it("lines the streets with terraces of every quarter", () => {
  const { houses } = town;
  expect(houses.length).toBeGreaterThan(300);
  expect(houses.filter((h) => h.pitched).length).toBeGreaterThan(100);
  expect(houses.filter((h) => !h.pitched).length).toBeGreaterThan(100);
  for (const q of ["poor", "crafts", "rich", "common"])
    expect(houses.filter((h) => h.quarter === q).length, q).toBeGreaterThan(20);
  // Two to four storeys, every one with a front the kit can dress.
  for (const { box: b } of houses) {
    expect([6, 9, 12]).toContain(b.h);
    expect(Math.min(b.w, b.d)).toBeGreaterThanOrEqual(4);
  }
  expect(town.streets.length).toBeGreaterThan(50);
});

it("builds no house into another or into the town's fixtures", () => {
  const mine = new Set(town.houses.map((h) => h.box));
  const others = solids.filter(
    (b) => !mine.has(b) && !b.angle && Math.max(b.w, b.d) < 100 && b.h > 0.5,
  );
  const bad: string[] = [];
  for (const [i, { box: a }] of town.houses.entries()) {
    const p = plan(a);
    for (const { box: b } of town.houses.slice(i + 1))
      if (meets(p, plan(b))) bad.push(`${a.x},${a.z} into ${b.x},${b.z}`);
    for (const b of others)
      if (
        b.y - b.h / 2 < 0.05 &&
        meets(p, plan(b)) &&
        // Stairs and ladders stand against the houses, not in them.
        !(b.h <= 0.25 && b.w <= 1.4 && b.d <= 1.4)
      )
        bad.push(`${a.x},${a.z} into fixture ${JSON.stringify(b)}`);
  }
  expect(bad.slice(0, 5)).toEqual([]);
});

it("leaves the West Arcade's ground to the shop street", () => {
  const reserved = { x0: -100, x1: -30, z0: -28, z1: 28 };
  const inside = [...city.values()]
    .flatMap((c) => [...c.solid, ...c.detail])
    // Paving on the ground may run under it.
    .filter((b) => b.y + b.h / 2 > 0.05 && meets(plan(b), reserved));
  expect(inside).toEqual([]);
});

it("keeps every landmark, with the North Gate open on the road", () => {
  expect(landmarks.map((l) => l.name).sort()).toEqual(
    [
      "Spice Market",
      "Exchange Hall",
      "Skywalk",
      "Bell Court",
      "North Gate",
      "The Yard",
      "Watch Keep",
      "Cedar Park",
      "Glass Gardens",
      "South Works",
      "West Arcade",
      "Salt Tower",
      "South Gate",
      "Riverside",
    ].sort(),
  );
  const gate = landmarks.find((l) => l.name === "North Gate")!;
  expect(gate.z).toBeGreaterThan(110);
  // Every gate can be walked through, out onto the road and the tracks.
  for (const [x, z, yaw] of [
    [-27, 112, 0],
    [-114, 0, -Math.PI / 2],
    [114, 1, Math.PI / 2],
  ]) {
    const p = Object.assign(spawn(), { x, z });
    for (let i = 0; i < 480; i++) move(p, new Set(["KeyW", "Run"]), yaw, false);
    expect(beyond(p.x, p.z)).toBeGreaterThan(20);
    expect(p.y).toBeCloseTo(terrainAt(p.x, p.z), 2);
  }
});

it("joins every quarter to the market by street", () => {
  const reached = new Navigation().reach(districtSpawn);
  const near = (x: number, z: number) => {
    for (let dx = -3; dx <= 3; dx++)
      for (let dz = -3; dz <= 3; dz++)
        if (reached.has(cellKey(x + dx, z + dz))) return true;
    return false;
  };
  const places: [string, number, number][] = [
    ["North Gate", -27, 112],
    ["cathedral square", 105, 0],
    ["South Works", 0, -86],
    ["Watch Keep gate", -64, 50],
    ["Watch Keep yard", -64, 64],
    ["arcade, west end", -104, 0],
    ["arcade, south side", -65, -31],
    ["arcade, north side", -60, 31],
    ["Salt Tower", 0, 80],
    ["Glass Gardens", 64, 64],
    ["Cedar Park", -64, -64],
  ];
  for (const [name, x, z] of places) expect(near(x, z), name).toBe(true);
  // Most of every quarter's street is in reach.
  for (const q of ["poor", "crafts", "rich", "common"] as const) {
    const lanes = town.streets.filter((s) => {
      const k = quarterAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2).kind;
      return k === q;
    });
    const joined = lanes.filter((s) =>
      near(Math.round((s.x0 + s.x1) / 2), Math.round((s.z0 + s.z1) / 2)),
    );
    expect(joined.length / lanes.length, q).toBeGreaterThan(0.8);
  }
}, 120_000);

it("joins the flat roofs with planks, stairs and ladders", () => {
  const kinds = (k: string) => town.links.filter((l) => l.kind === k);
  expect(kinds("plank").length).toBeGreaterThan(20);
  expect(kinds("stairs").length).toBeGreaterThan(8);
  expect(kinds("ladder").length).toBeGreaterThan(5);
  // Each lands on a flat roof at the height it gives.
  for (const l of town.links) {
    const top = l.kind === "plank" ? [l.a, l.b] : [l.b];
    for (const p of top)
      expect(
        town.roofs.some(
          (r) =>
            Math.abs(r.y - p.y) < 0.01 &&
            Math.abs(p.x - r.x) <= r.w / 2 + 0.01 &&
            Math.abs(p.z - r.z) <= r.d / 2 + 0.01,
        ),
        JSON.stringify(l),
      ).toBe(true);
  }
});
