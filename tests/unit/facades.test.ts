import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// Each test walks every house of the walled town (~400): seconds of work,
// longer when the whole suite runs at once.
vi.setConfig({ testTimeout: 30_000 });
import {
  bounds,
  gripBelow,
  gripRelief,
  relief,
  style,
} from "../../src/architecture";
import { installCity } from "../../src/district";
import { Facades, kitSets, parseKit, type Geo } from "../../src/facades";
import { holds } from "../../src/holds";
import { solids, type Box } from "../../src/world";

// The house fronts from the village kit, checked on the transformed
// triangles themselves: every vertex and every triangle that the renderer
// draws, against the same climbing limits as the procedural dressing.
const before = solids.length;
const kit = parseKit(
  readFileSync(
    resolve(import.meta.dirname, "../../assets/models/village/kit.glb"),
  ),
);
let snapshot = "";
const houses: { owner: Box; near: Box[]; layers: Map<string, Geo> }[] = [];
const totals = { modules: 0, doors: 0, windows: 0, shutters: 0, cut: 0 };
beforeAll(() => {
  installCity();
  snapshot = JSON.stringify(solids);
  const facades = new Facades(kit),
    statics = solids.filter((o) => !o.built && Math.max(o.w, o.d) < 100);
  for (const owner of solids.filter((b) => style(b) === "house")) {
    const own = bounds(owner);
    const near = statics.filter((o) => {
      const q = bounds(o);
      return (
        q.x0 < own.x1 + 2 &&
        q.x1 > own.x0 - 2 &&
        q.y0 < own.y1 + 2 &&
        q.y1 > own.y0 - 2 &&
        q.z0 < own.z1 + 2 &&
        q.z1 > own.z0 - 2
      );
    });
    const { sets, stats } = facades.house(owner, near);
    houses.push({ owner, near, layers: sets });
    for (const k of Object.keys(totals) as (keyof typeof totals)[])
      totals[k] += stats[k];
  }
  // Fronting all ~400 houses of the walled town takes about 10 s.
}, 60_000);
afterAll(() => {
  solids.splice(before);
});
const eps = 1e-6;

it("reads every module of the kit in its four texture sets", () => {
  expect(kit.size).toBeGreaterThanOrEqual(25);
  for (const name of [
    "Wall_UnevenBrick_Straight",
    "Wall_Plaster_Straight",
    "Window_Wide_Flat1",
    "WindowShutters_Wide_Flat_Open",
    "Door_1_Flat",
    "Corner_Exterior_Wood",
  ])
    expect(kit.has(name), name).toBe(true);
  for (const parts of kit.values())
    for (const p of parts) {
      expect(kitSets).toContain(p.set);
      expect(p.positions.length).toBe(p.normals.length);
      expect(p.indices.length % 3).toBe(0);
      expect(Math.max(...p.indices)).toBeLessThan(p.positions.length / 3);
    }
  // Walls are 2 m bays, 3.12 m tall, their outer face at z = 0.
  const wall = kit.get("Wall_UnevenBrick_Straight")!;
  const xs = wall.flatMap((p) =>
    [...p.positions].filter((_, i) => i % 3 === 0),
  );
  expect(Math.min(...xs)).toBeCloseTo(-1, 3);
  expect(Math.max(...xs)).toBeCloseTo(1, 3);
});

it("fronts every house of the yard and the city", () => {
  expect(houses.length).toBeGreaterThan(100);
  for (const { owner, layers } of houses)
    expect(layers.size, JSON.stringify(owner)).toBeGreaterThan(0);
  expect(totals.doors).toBeGreaterThan(80);
  expect(totals.windows).toBeGreaterThan(2000);
  expect(totals.shutters).toBeGreaterThan(500);
  expect(JSON.stringify(solids)).toBe(snapshot);
});

it("keeps every triangle thin on the face and flat in the grip bands", () => {
  const bad: string[] = [];
  let triangles = 0;
  for (const { owner, layers } of houses) {
    const o = bounds(owner),
      base = owner.y - owner.h / 2,
      top = owner.y + owner.h / 2,
      bands = holds(owner).map((h) => [h - gripBelow, h + 0.05]);
    for (const [layer, g] of layers) {
      const proud = (v: number) =>
        Math.max(
          0,
          o.x0 - g.p[v * 3],
          g.p[v * 3] - o.x1,
          o.z0 - g.p[v * 3 + 2],
          g.p[v * 3 + 2] - o.z1,
        );
      for (let v = 0; v < g.p.length / 3; v++) {
        const y = g.p[v * 3 + 1];
        if (![g.p[v * 3], y, g.p[v * 3 + 2]].every(Number.isFinite))
          bad.push(layer + " non-finite");
        if (proud(v) > relief + eps) bad.push(layer + " proud " + proud(v));
        if (y > top + eps) bad.push(layer + " above roof " + y);
        if (y < base - eps) bad.push(layer + " below foot " + y);
      }
      for (let k = 0; k < g.i.length; k += 3) {
        triangles++;
        const t = [g.i[k], g.i[k + 1], g.i[k + 2]],
          y0 = Math.min(...t.map((v) => g.p[v * 3 + 1])),
          y1 = Math.max(...t.map((v) => g.p[v * 3 + 1])),
          most = Math.max(...t.map(proud));
        // A triangle reaching into a band is flat there at every corner,
        // so it is flat across its whole surface.
        if (most > gripRelief + eps)
          for (const [lo, hi] of bands)
            if (y1 > lo + eps && y0 < hi - eps)
              bad.push(`${layer} in grip band ${lo + gripBelow}: ${most}`);
      }
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(triangles).toBeGreaterThan(500000);
});

it("never clashes with another solid or stands on a walkable top", () => {
  const bad: string[] = [];
  for (const { owner, near, layers } of houses) {
    const others = near.filter((o) => o !== owner).map(bounds);
    for (const [layer, g] of layers)
      for (let k = 0; k < g.i.length; k += 3) {
        const t = [g.i[k], g.i[k + 1], g.i[k + 2]],
          c = (axis: number) => t.map((v) => g.p[v * 3 + axis]);
        const [x0, x1] = [Math.min(...c(0)), Math.max(...c(0))],
          [y0, y1] = [Math.min(...c(1)), Math.max(...c(1))],
          [z0, z1] = [Math.min(...c(2)), Math.max(...c(2))];
        for (const a of others) {
          const ox = Math.min(x1, a.x1) - Math.max(x0, a.x0),
            oy = Math.min(y1, a.y1) - Math.max(y0, a.y0),
            oz = Math.min(z1, a.z1) - Math.max(z0, a.z0);
          if (Math.min(ox, oy, oz) >= 0.005)
            bad.push(`${layer} clash ${JSON.stringify(a)}`);
          if (
            ox > relief + 0.01 &&
            oz > relief + 0.01 &&
            y0 >= a.y1 - 0.01 &&
            y1 - a.y1 >= 0.15 &&
            y0 - a.y1 <= 2.2
          )
            bad.push(`${layer} on top ${JSON.stringify(a)}`);
        }
      }
  }
  expect(bad.slice(0, 5)).toEqual([]);
}, 60_000);

it("dresses a house the same way every time", () => {
  const { owner, near, layers } = houses[houses.length >> 1];
  const again = new Facades(kit).house(owner, near).sets;
  expect([...again.keys()]).toEqual([...layers.keys()]);
  for (const [layer, g] of again) {
    expect(g.p).toEqual(layers.get(layer)!.p);
    expect(g.i).toEqual(layers.get(layer)!.i);
  }
});
