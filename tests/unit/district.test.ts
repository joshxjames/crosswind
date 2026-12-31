import { beforeAll, afterAll, expect, it } from "vitest";
import {
  city,
  generate,
  visibleChunks,
  chunkDistance,
  detail,
  installCity,
  districtSpawn,
  Survey,
} from "../../src/district";
import { spawn, move } from "../../src/controller";
import { solids } from "../../src/world";
import { Navigation } from "../../src/navigation";
const before = solids.length;
beforeAll(() => installCity());
afterAll(() => {
  solids.splice(before);
});
it("preserves the same layout per seed and changes peripheral blocks", () => {
  // The town's 64 chunks and the riverside quarter's out of the South Gate.
  expect([...city.values()].filter((c) => c.z >= -4 && c.x < 4).length).toBe(
    64,
  );
  expect(city.size).toBeGreaterThan(64);
  expect(generate(812)).toEqual(city);
  expect(generate(813)).not.toEqual(city);
});
it("streams the neighbourhood round the player, nearest first", () => {
  const start = visibleChunks({ x: 0, z: 0, y: 0 });
  expect(start.length).toBeGreaterThan(10);
  expect(start.length).toBeLessThan(26);
  const far = start.map((c) => chunkDistance(c, { x: 0, y: 0, z: 0 }));
  expect(far).toEqual([...far].sort((a, b) => a - b));
  expect(Math.max(...far)).toBeLessThan(detail.reach);
  // From the corner of the town only what stands there.
  const edge = visibleChunks({ x: -127, y: 0, z: 127 });
  expect(edge.length).toBeLessThan(9);
  expect(edge.some((c) => !start.includes(c))).toBe(true);
  // One already built stays a little longer than it takes to be built.
  const c = start[start.length - 1],
    away = { x: (c.x + 0.5) * 32, y: 0, z: (c.z + 1) * 32 + detail.reach + 4 };
  expect(visibleChunks(away)).not.toContain(c);
  expect(visibleChunks(away, city.values(), new Set([c.id]))).toContain(c);
  // Out on the moor nothing of the town is in detail.
  expect(visibleChunks({ x: 60, y: 0, z: 440 })).toEqual([]);
});
it("walks through market and hall without claiming the crossing below deck", () => {
  const s = new Survey(),
    p = Object.assign(spawn(), districtSpawn);
  for (let i = 0; i < 650 && p.z < -7; i++) {
    move(p, new Set(["KeyW", "Run"]), 0, false);
    s.update(p);
  }
  expect(p.z).toBeGreaterThan(-8);
  expect(s.visited.size).toBe(2);
  expect(s.update({ x: 64, y: 6, z: -30 })).toBe(true);
  expect(s.update({ x: 64, y: 6, z: -30 })).toBe(false);
});
it("walks the west stair to the bridge deck", () => {
  const p = Object.assign(spawn(), { x: 52, z: -47 });
  for (let i = 0; i < 300 && p.z < -30; i++)
    move(p, new Set(["KeyW", "Run"]), 0, false);
  expect(p.y).toBeCloseTo(6);
  for (let i = 0; i < 200 && p.x < 64; i++)
    move(p, new Set(["KeyD", "Run"]), 0, false);
  expect(p.x).toBeGreaterThan(63);
  expect(p.y).toBeCloseTo(6);
});
it("routes around the gate without aliasing grid keys", () => {
  const path = new Navigation().route(
    { x: 60, z: 28, y: 0 },
    { x: 60, z: 40, y: 0 },
  );
  expect(path.at(-1)?.z).toBe(40);
  expect(path.some((p) => p.x !== 60)).toBe(true);
});
