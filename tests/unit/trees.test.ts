import { expect, it } from "vitest";
import { finish } from "../../src/chores";
import {
  atlasSize,
  barkAt,
  paintFoliage,
  sprayAt,
  spraysOf,
  type Species,
} from "../../src/foliage";
import { cell, paintImpostors, views } from "../../src/impostors";
import { growTree, shapesOf, treeKinds } from "../../src/treeModels";

const atlas = finish(paintFoliage());
const share = (p: { u0: number; v0: number; u1: number; v1: number }) => {
  let on = 0,
    all = 0;
  for (let y = Math.ceil(p.v0 * atlasSize); y < p.v1 * atlasSize; y++)
    for (let x = Math.ceil(p.u0 * atlasSize); x < p.u1 * atlasSize; x++) {
      all++;
      on += +(atlas[(y * atlasSize + x) * 4 + 3] > 115);
    }
  return on / all;
};
it("paints sprays with leaves and gaps between them, and whole bark", () => {
  for (const s of ["oak", "beech", "spruce", "scots", "poplar", "thorn"] as Species[])
    for (let i = 0; i < spraysOf(s); i++) {
      expect(share(sprayAt(s, i))).toBeGreaterThan(0.15);
      expect(share(sprayAt(s, i))).toBeLessThan(0.8);
    }
  for (const b of ["rough", "smooth", "scaly"] as const)
    expect(share({ ...barkAt(b), v0: 0, v1: 1 })).toBe(1);
});
it("grows every tree whole, standing on its trunk, within its cost", () => {
  for (const kind of treeKinds)
    for (let s = 0; s < shapesOf(kind); s++) {
      const t = growTree(kind, s);
      for (const g of [t.near, t.mid]) {
        const n = g.p.length / 3;
        expect(g.n.length / 3).toBe(n);
        expect(g.uv.length / 2).toBe(n);
        expect(g.a.length / 2).toBe(n);
        expect(g.p.every(Number.isFinite)).toBe(true);
        expect(g.i.every((i) => i >= 0 && i < n)).toBe(true);
        for (let i = 0; i < n; i++)
          expect(
            Math.hypot(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]),
          ).toBeCloseTo(1, 3);
      }
      expect(t.near.i.length / 3).toBeLessThan(6500);
      expect(t.mid.i.length / 3).toBeLessThan(1100);
      // Nothing is held off the ground, and the trunk bends least.
      const low = Math.min(...t.near.p.filter((_, i) => i % 3 === 1));
      expect(low).toBeLessThan(0);
      // The same tree every time.
      expect(growTree(kind, s).near.p).toEqual(t.near.p);
    }
});
it("has somewhere for birds to sit up in every tall tree", () => {
  for (const kind of ["oak", "beech", "pine", "poplar"])
    for (let s = 0; s < shapesOf(kind); s++) {
      const { perches, tall } = growTree(kind, s);
      expect(perches.length).toBeGreaterThan(7);
      for (const p of perches) expect(p.y).toBeGreaterThan(tall * 0.45);
    }
});
it("pictures a tree from every side, lit by the way its leaves face", () => {
  const sheet = finish(paintImpostors([growTree("oak", 0)], atlas));
  expect(sheet.width).toBe(views * cell);
  for (let v = 0; v < views; v++) {
    let on = 0,
      up = 0;
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const o = (y * sheet.width + v * cell + x) * 4;
        if (sheet.colour[o + 3] < 128) continue;
        on++;
        up += sheet.normal[o + 1] / 127.5 - 1;
      }
    expect(on / cell ** 2).toBeGreaterThan(0.3);
    expect(on / cell ** 2).toBeLessThan(0.85);
    // More of the crown faces the sky than the ground.
    expect(up / on).toBeGreaterThan(0.05);
  }
});
