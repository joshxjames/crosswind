import { describe, expect, it } from "vitest";
import { clumps, growthAt, swardAt } from "../../src/meadow";
import { bladeClump, rings } from "../../src/meadowVisuals";
import { beyond, cropIn, fieldAt, fieldRoll, landAt, river } from "../../src/nature";
import { along, roadDistance } from "../../src/realm";
import { terrainAt } from "../../src/terrain";
import { landDefinitions, landFragment } from "../../src/landShading";
import { blow, gustAt, shaderHash, wind } from "../../src/wind";
import { heights, grid, highland, pack, unpack } from "../../src/highland";
import { place, triangulate } from "../../src/highlandMesh";
import { form, horizons } from "../../src/highlandShade";
import { edge } from "../../src/realm";
import { heightAt } from "../../src/nature";

describe("the meadow", () => {
  it("stands on the ground, off the road and out of the towns", () => {
    let grown = 0;
    clumps(-60, 240, 90, 0.9, 5, (x, z, g) => {
      grown++;
      expect(g.y).toBeCloseTo(terrainAt(x, z), 4);
      expect(roadDistance(x, z)).toBeGreaterThan(1.9);
      expect(g.tall).toBeGreaterThan(0.03);
      expect(g.tall).toBeLessThan(1.6);
    });
    expect(grown).toBeGreaterThan(3000);
    for (const p of along(150, 700)) expect(growthAt(p.x, p.z)).toBeUndefined();
    clumps(-20, -20, 24, 1, 5, () => expect.unreachable());
    for (let x = -300; x < 300; x += 17) {
      const g = growthAt(x, -238);
      if (g) expect(g.y).toBeGreaterThan(river.level);
      expect(beyond(0, 0)).toBeLessThan(0);
    }
  });
  it("is the same however it is come upon", () => {
    const one: number[] = [],
      two: number[] = [];
    clumps(0, 240, 24, 1, 5, (x, z) => one.push(x, z));
    clumps(0, 240, 12, 1, 5, (x, z) => two.push(x, z));
    clumps(12, 240, 12, 1, 5, (x, z) => two.push(x, z));
    clumps(0, 252, 12, 1, 5, (x, z) => two.push(x, z));
    clumps(12, 252, 12, 1, 5, (x, z) => two.push(x, z));
    expect(two.length).toBe(one.length);
    expect(two.sort()).toEqual(one.sort());
  });
  it("grows what the field is painted with", () => {
    const seen = new Set<string>();
    for (let x = -400; x < 460; x += 9)
      for (let z = -400; z < 700; z += 9) {
        if (beyond(x, z) < 20 || landAt(x, z).farm < 0.9) continue;
        const f = fieldAt(x, z);
        if (f.edge < 3) continue;
        const crop = cropIn(f.col, f.row),
          g = growthAt(x, z);
        seen.add(crop);
        if (crop === "plough" && g) expect(g.wild).toBe(true);
        if (crop === "wheat" && g && !g.wild) expect(g.tall).toBeGreaterThan(0.6);
      }
    expect(seen.size).toBeGreaterThan(3);
    for (let c = -40; c < 40; c++) {
      const r = fieldRoll(c, 7 - c);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    }
  });
  it("hands over from one ring of blades to the next without a gap", () => {
    for (const [reach, foliage] of [
      [30, 0.5],
      [46, 0.75],
      [80, 1.3],
    ]) {
      const grass = rings(reach, foliage).filter((r) => !r.flowers);
      expect(grass[0].rise).toBeUndefined();
      for (let i = 1; i < grass.length; i++) {
        expect(grass[i].rise).toEqual(grass[i - 1].fade);
        expect(grass[i].blades * grass[i].levels).toBeLessThan(
          grass[i - 1].blades * grass[i - 1].levels,
        );
      }
      expect(grass[grass.length - 1].fade[1]).toBe(reach);
    }
    expect(rings(0, 1)).toEqual([]);
  });
  it("has blades with their roots at the ground and tips that bend most", () => {
    const g = bladeClump(12, 4, 1, 0.3, 2);
    for (let i = 0; i < g.count; i++) {
      const y = g.p[i * 3 + 1],
        bend = g.a[i * 2 + 1];
      expect(y).toBeGreaterThanOrEqual(0);
      if (y === 0) expect(bend).toBe(0);
      expect(g.n[i * 3 + 1]).toBeGreaterThan(0.3);
    }
  });
});
describe("the wind", () => {
  it("carries its gusts along", () => {
    const at = { x: 40, z: 300 },
      before = gustAt(at.x, at.z),
      was = { x: wind.awayX, z: wind.awayZ };
    for (let i = 0; i < 120; i++) blow(1 / 60, 0);
    const dx = wind.awayX - was.x,
      dz = wind.awayZ - was.z;
    expect(Math.hypot(dx, dz)).toBeGreaterThan(8);
    expect(gustAt(at.x + dx, at.z + dz)).toBeCloseTo(before, 6);
    expect(Math.hypot(wind.x, wind.z)).toBeCloseTo(1, 6);
  });
  it("blows harder in the rain", () => {
    for (let i = 0; i < 600; i++) blow(1 / 30, 0);
    const dry = wind.strength;
    for (let i = 0; i < 600; i++) blow(1 / 30, 1);
    expect(wind.strength).toBeGreaterThan(dry * 1.3);
  });
  it("has the hash the shaders use", () => {
    for (let i = -50; i < 50; i += 7) {
      const h = shaderHash(i, i * 3);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
    }
    // Both work from the same numbers.
    expect(landDefinitions).toContain("vec3(.235,.315,.115)");
    expect(swardAt(0, 0).every((c) => c > 0.1 && c < 0.6)).toBe(true);
    expect(landFragment).toContain("23.)/23.");
  });
});
describe("the mountains", () => {
  const h = heights();
  it("survive being packed", () => {
    expect(h.length).toBe((grid.size + 1) ** 2);
    expect(unpack(pack(h))).toEqual(h);
  });
  it("meet the playable land at its edge", () => {
    for (let z = edge.z0; z < edge.z1; z += 23)
      for (const x of [edge.x0, edge.x1])
        expect(
          Math.abs(heightAt(x - 0.01, z) - heightAt(x + 0.01, z)),
        ).toBeLessThan(0.2);
    for (let x = edge.x0 - 60; x < edge.x0; x += 3)
      expect(Math.abs(heightAt(x, 300) - heightAt(x + 1, 300))).toBeLessThan(2.5);
  });
  it("are drawn close to their true shape, clear of the playable land", () => {
    const { points, triangles } = triangulate(h);
    expect(triangles.length / 3).toBeLessThan(200000);
    let worst = 0;
    for (let t = 0; t < triangles.length; t += 3 * 97) {
      const c = [0, 1, 2].map((q) => points[triangles[t + q]]),
        p = c.map(place),
        x = (p[0].x + p[1].x + p[2].x) / 3,
        z = (p[0].z + p[1].z + p[2].z) / 3,
        y = (h[c[0]] + h[c[1]] + h[c[2]]) / 3;
      expect(
        x > edge.x0 && x < edge.x1 && z > edge.z0 && z < edge.z1,
      ).toBe(false);
      worst = Math.max(worst, Math.abs(y - highland(x, z)));
      // Facing up, as the tiles are.
      const up =
        (p[1].z - p[0].z) * (p[2].x - p[0].x) -
        (p[1].x - p[0].x) * (p[2].z - p[0].z);
      expect(up).toBeLessThan(0);
    }
    expect(worst).toBeLessThan(14);
  });
  it("shade their gullies and each other", () => {
    const f = form(h);
    let least = 255;
    for (let i = 2; i < f.length; i += 4) least = Math.min(least, f[i]);
    expect(least).toBeLessThan(190);
    const s = horizons(h);
    let shaded = 0;
    for (let i = 0; i < s.length; i += 4) if (s[i] > 40) shaded++;
    expect(shaded).toBeGreaterThan((s.length / 4) * 0.1);
  });
});
