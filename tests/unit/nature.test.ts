import { inRealm } from "../../src/realm";
import { terrainAt } from "../../src/terrain";
import { beforeAll, describe, expect, it } from "vitest";
import {
  beyond,
  blocked,
  castle,
  fieldAt,
  heightAt,
  landAt,
  landscapeTrees,
  onPath,
  parkLawns,
  parkTrees,
  river,
  riverDistance,
  townPlanting,
  treeMargin,
  treeReach,
  townEdge,
} from "../../src/nature";
import { road, roadDistance } from "../../src/realm";
import { city, installCity } from "../../src/district";
import { solids } from "../../src/world";
import { presets, resolve, defaultCustom } from "../../src/quality";

beforeAll(() => installCity());

describe("terrain beyond the town", () => {
  it("is flat inside the towns and level at their edges", () => {
    for (const [x, z] of [
      [0, 0],
      [127, -127],
      [128, 864],
      [220, 780],
    ])
      expect(heightAt(x, z)).toBe(0);
    for (const [x, z] of [
      [-129, 40],
      [60, 129],
      [130, 0],
      [128, 766],
      [30, 900],
    ])
      expect(Math.abs(heightAt(x, z))).toBeLessThan(0.3);
  });
  it("rises into hills and mountains that show over the roofs", () => {
    // The castle crag stands high enough to be seen from the yard over
    // anything 34 metres tall at the edge of the town.
    const over = (x: number, z: number, top: number) =>
      top / Math.hypot(x, z) > 34 / 128;
    expect(over(castle.x, castle.z, heightAt(castle.x, castle.z) + 30)).toBe(
      true,
    );
    let peaks = 0;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 32)
      if (heightAt(Math.cos(a) * 1600, Math.sin(a) * 1600) > 250) peaks++;
    expect(peaks).toBeGreaterThan(8);
  });
  it("changes smoothly, with the river below its banks", () => {
    for (let x = -600; x <= 600; x += 37) {
      const z = -150 - (x % 200);
      const step = Math.abs(heightAt(x + 2, z) - heightAt(x, z));
      expect(step).toBeLessThan(3);
    }
    const x = 40,
      z = -238 + 34 * Math.sin(x / 190 + 0.6) + 14 * Math.sin(x / 71 + 2.1);
    expect(riverDistance(x, z)).toBeLessThan(0.01);
    expect(heightAt(x, z)).toBeLessThan(river.level);
    expect(heightAt(x, z + 80)).toBeGreaterThan(river.level);
  });
  it("lays fields out in a regular grid", () => {
    const a = fieldAt(300, 200);
    expect(a.edge).toBeGreaterThanOrEqual(0);
    expect(fieldAt(300.5, 200.2).col).toBe(a.col);
    const land = landAt(0, -400);
    for (const k of ["forest", "farm", "wet"] as const) {
      expect(land[k]).toBeGreaterThanOrEqual(0);
      expect(land[k]).toBeLessThanOrEqual(1);
    }
  });
});
describe("trees beyond the towns", () => {
  const trees = landscapeTrees(1);
  it("are deterministic and scale with density", () => {
    expect(landscapeTrees(1)).toEqual(trees);
    const sparse = landscapeTrees(0.35);
    // Woods keep more of their trees than open country does, or they would
    // not be woods.
    expect(sparse.length).toBeLessThan(trees.length * 0.75);
    expect(sparse.filter((t) => !t.wood).length).toBeLessThan(
      trees.filter((t) => !t.wood).length * 0.45,
    );
    expect(landscapeTrees(0)).toEqual([]);
    expect(trees.length).toBeGreaterThan(2000);
  });
  it("stand well outside the towns, off the river, the road and the castle", () => {
    for (const t of trees) {
      expect(beyond(t.x, t.z)).toBeGreaterThanOrEqual(treeMargin);
      expect(Math.hypot(t.x, t.z)).toBeLessThanOrEqual(treeReach);
      expect(riverDistance(t.x, t.z)).toBeGreaterThan(river.half);
      expect(Math.hypot(t.x - castle.x, t.z - castle.z)).toBeGreaterThan(
        castle.radius,
      );
      // Rooted on the ground as it is walked on.
      const up = t.y - terrainAt(t.x, t.z);
      if (up === Infinity || !inRealm(t.x, t.z)) continue;
      expect(up).toBeLessThan(0.05);
      expect(up).toBeGreaterThan(-0.7);
    }
    for (const t of trees)
      expect(roadDistance(t.x, t.z)).toBeGreaterThan(road.half + 4);
    // A crown of eight metres cannot lean over a street nine metres away.
    expect(treeMargin).toBeGreaterThan(8);
  });
  it("mix several kinds", () => {
    const kinds = new Set(trees.map((t) => t.kind));
    for (const k of ["oak", "beech", "pine", "poplar", "bush"])
      expect(kinds.has(k as never)).toBe(true);
  });
});
describe("planting in town", () => {
  const plan = townPlanting(1);
  it("is deterministic", () => {
    expect(townPlanting(1)).toEqual(plan);
    expect(townPlanting(0.5).grass.length).toBeLessThan(plan.grass.length);
  });
  it("keeps every plant off solids and painted paths, inside the town", () => {
    const spots = [
      ...plan.grass,
      ...plan.flowers,
      ...plan.bushes,
      ...plan.moss,
    ];
    expect(spots.length).toBeGreaterThan(5000);
    for (const s of spots) {
      expect(blocked(s.x, s.z, 0, 1)).toBe(false);
      expect(onPath(s.x, s.z, 0.05)).toBe(false);
      expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThan(townEdge);
    }
    // Shrubs keep a metre from anything standing.
    for (const b of plan.bushes) expect(blocked(b.x, b.z, 0.9, 1)).toBe(false);
  });
  it("puts lawns where the district paints its parks", () => {
    const greens = [...city.values()].flatMap((c) =>
      c.detail.filter((b) => b.w === 26 && b.d === 26 && b.h < 0.05),
    );
    expect(parkLawns).toHaveLength(greens.length);
    for (const p of parkLawns)
      expect(
        greens.some(
          (g) => Math.abs(g.x - p.x) < 0.01 && Math.abs(g.z - p.z) < 0.01,
        ),
      ).toBe(true);
    // Most grass grows on those lawns.
    const onLawn = plan.grass.filter((g) =>
      parkLawns.some(
        (p) => Math.max(Math.abs(g.x - p.x), Math.abs(g.z - p.z)) < p.half,
      ),
    );
    expect(onLawn.length).toBeGreaterThan(plan.grass.length * 0.7);
  });
  it("finds the district's trees to dress", () => {
    const trees = parkTrees();
    expect(trees.length).toBeGreaterThan(20);
    for (const t of trees) {
      expect(solids.some((b) => b === t.crown)).toBe(true);
      expect(t.crown.w).toBeLessThan(4);
    }
  });
});
it("scales planting with the graphics level", () => {
  const order = [presets.low, presets.medium, presets.high, presets.ultra];
  for (let i = 1; i < order.length; i++) {
    expect(order[i].foliage).toBeGreaterThanOrEqual(order[i - 1].foliage);
    expect(order[i].trees).toBeGreaterThanOrEqual(order[i - 1].trees);
  }
  const custom = resolve("custom", defaultCustom(), false);
  expect(custom.foliage).toBeGreaterThan(0);
  expect(custom.trees).toBeGreaterThan(0);
});
