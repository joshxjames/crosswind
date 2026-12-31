import { beforeAll, describe, expect, test } from "vitest";
import { closedAt, sunThrough } from "../../src/canopy";
import { move, spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { berth, footing } from "../../src/horses";
import { logsNear, logTop } from "../../src/logs";
import {
  beyond,
  girthOf,
  hash,
  landAt,
  slight,
  trailDistance,
  treesAbout,
  trunkAt,
  woodAt,
} from "../../src/nature";
import { roadDistance } from "../../src/realm";
import { surfaceUnder } from "../../src/sound";
import { terrainAt } from "../../src/terrain";
import { growTree, shading, shapesOf } from "../../src/treeModels";
import { Beams, Fireflies, LeafFall, shadeOver } from "../../src/woodland";
import { wind } from "../../src/wind";

beforeAll(() => {
  installCity();
});
const forest = (x: number, z: number) => {
  const y = terrainAt(x, z);
  return y === -Infinity ? 0 : woodAt(x, z, landAt(x, z, y, 0.1).forest);
};
// Places well inside the woods, and out in open country.
const places = (want: (w: number) => boolean, n: number) => {
  const out: { x: number; z: number }[] = [];
  for (let k = 0; out.length < n && k < 6000; k++) {
    const x = (hash(k, 1, 5) - 0.5) * 780,
      z = 170 + hash(k, 2, 5) * 880;
    if (beyond(x, z) > 40 && roadDistance(x, z) > 25 && want(forest(x, z)))
      out.push({ x, z });
  }
  return out;
};
const sun = (() => {
    const l = Math.hypot(0.45, 0.8, 0.4);
    return { x: -0.45 / l, y: 0.8 / l, z: 0.4 / l };
  })(),
  size = () => undefined;

describe("a wood", () => {
  test("is closed in by trees, and open country is not", () => {
    const stems = (p: { x: number; z: number }) => {
        let n = 0;
        treesAbout(p.x, p.z, 20, (t) => {
          if (girthOf(t) && Math.hypot(t.x - p.x, t.z - p.z) < 20) n++;
        });
        return n;
      },
      mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length,
      inside = places((w) => w > 0.9, 60),
      outside = places((w) => w < 0.02, 60);
    expect(mean(inside.map(stems))).toBeGreaterThan(18);
    expect(mean(outside.map(stems))).toBeLessThan(
      mean(inside.map(stems)) * 0.4,
    );
    expect(mean(inside.map((p) => closedAt(p.x, p.z)))).toBeGreaterThan(0.65);
    expect(mean(outside.map((p) => closedAt(p.x, p.z)))).toBeLessThan(0.15);
  });
  test("keeps its paths clear, and has logs lying in it off them", () => {
    let logs = 0,
      stood = 0;
    for (const { x, z } of places((w) => w > 0.6, 120)) {
      treesAbout(x, z, 12, (t) => {
        if (t.wood && girthOf(t))
          expect(trailDistance(t.x, t.z)).toBeGreaterThan(1.5);
      });
      for (const l of logsNear(x, z)) {
        logs++;
        const top = logTop(l.x, l.z);
        if (top === -Infinity) continue;
        stood++;
        expect(surfaceUnder({ x: l.x, y: top, z: l.z })).toBe("wood");
      }
    }
    expect(stood).toBeGreaterThan(2);
    expect(logs).toBeGreaterThan(5);
  });
  test("lets some of the sun down, and more of it than its leaves would", () => {
    let lit = 0,
      n = 0;
    for (const { x, z } of places((w) => w > 0.9, 40))
      for (let i = 0; i < 30; i++) {
        const k = sunThrough(x + hash(i, 1) * 8, z + hash(i, 2) * 8, 0, sun);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(1);
        lit += k;
        n++;
      }
    expect(lit / n).toBeGreaterThan(0.08);
    expect(lit / n).toBeLessThan(0.5);
    // What casts the shadows has the same wood, and part of the leaves.
    for (const kind of ["highoak", "highbeech", "fir", "birch"])
      for (let s = 0; s < shapesOf(kind); s++) {
        const { mid } = growTree(kind, s),
          thin = shading(mid),
          leaves = (g: typeof mid) => {
            let k = 0;
            for (let t = 0; t < g.i.length; t += 3)
              k += +(g.a[g.i[t] * 2] > 0.5);
            return k;
          };
        expect(thin.i.length / 3 - leaves(thin)).toBe(mid.i.length / 3 - leaves(mid));
        expect(leaves(thin) / leaves(mid)).toBeGreaterThan(0.03);
        expect(leaves(thin) / leaves(mid)).toBeLessThan(0.25);
      }
  });
});

describe("getting about in a wood", () => {
  test("someone who runs straight on slides round the stems", () => {
    let caught = 0,
      far = 0;
    const from = places((w) => w > 0.8, 30).filter(
      (p) => !trunkAt(p.x, p.z, 0.4),
    );
    for (const [k, at] of from.entries()) {
      const p = Object.assign(spawn(), {
          ...at,
          y: terrainAt(at.x, at.z),
          grounded: true,
        }),
        yaw = hash(k, 9) * 6.28;
      for (let i = 0; i < 360; i++) move(p, new Set(["KeyW", "Run"]), yaw, false);
      const gone = Math.hypot(p.x - at.x, p.z - at.z);
      far += gone;
      if (gone < 4) caught++;
      expect(trunkAt(p.x, p.z, 0.1)).toBeUndefined();
    }
    expect(caught / from.length).toBeLessThan(0.15);
    expect(far / from.length).toBeGreaterThan(14);
  });
  test("a horse asked to go at a tree goes round it", () => {
    let met = 0,
      round = 0;
    for (const { x, z } of places((w) => w > 0.8, 40))
      treesAbout(x, z, 10, (t) => {
        const g = girthOf(t);
        if (!g || t.kind === "fir") return;
        // Four metres short of it, head on.
        const at = { x: t.x, z: t.z - 4 - g },
          lean = berth(at, 0, 5);
        if (footing(at.x, at.z, 0, terrainAt(at.x, at.z)) === undefined) return;
        met++;
        if (lean) round++;
        expect(Math.abs(lean)).toBeLessThan(1);
      });
    expect(met).toBeGreaterThan(20);
    expect(round / met).toBeGreaterThan(0.9);
    // And straight on where nothing stands.
    const [open] = places((w) => w < 0.01, 1);
    let clear = true;
    treesAbout(open.x, open.z, 12, () => void (clear = false));
    if (clear) expect(berth(open, 1, 6)).toBe(0);
  });
});

describe("the air of a wood", () => {
  const eye = { x: -65, y: 0, z: 285 };
  test("has beams only where the light gets down, and none by a low sun", () => {
    const b = new Beams(size);
    b.settle(eye, sun, 20);
    expect(b.list.length).toBeGreaterThan(5);
    for (const q of b.list) {
      expect(shadeOver(q, sun, size, 2)).toBeLessThan(2);
      expect(closedAt(q.x, q.z)).toBeGreaterThan(0.4);
    }
    // They fade in and out, never jump.
    let last = new Map(b.list.map((q) => [q, q.shown]));
    for (let i = 0; i < 1200; i++) {
      b.step(1 / 60, eye, sun, 20);
      for (const q of b.list)
        expect(Math.abs(q.shown - (last.get(q) ?? 0))).toBeLessThan(0.05);
      last = new Map(b.list.map((q) => [q, q.shown]));
    }
    b.settle(eye, { x: 0.99, y: 0.05, z: 0 }, 20);
    expect(b.list.length).toBe(0);
  });
  test("has leaves that swing down with the wind and come to rest", () => {
    const f = new LeafFall(size);
    let down = 0,
      drift = 0,
      n = 0;
    for (let i = 0; i < 60 * 40; i++) {
      const was = f.list.map((l) => ({ x: l.x, y: l.y, z: l.z, lying: l.lying, alive: l.alive }));
      f.step(1 / 60, eye, 120);
      f.list.forEach((l, k) => {
        const o = was[k];
        if (!o?.alive || !l.alive || o.lying > 0) return;
        if (l.lying > 0) {
          down++;
          expect(l.y - terrainAt(l.x, l.z)).toBeLessThan(0.1);
          return;
        }
        // Never up, and never as fast as a stone.
        expect(l.y).toBeLessThanOrEqual(o.y + 1e-6);
        expect((o.y - l.y) * 60).toBeLessThan(2.4);
        drift += (l.x - o.x) * wind.x + (l.z - o.z) * wind.z;
        n++;
      });
    }
    expect(down).toBeGreaterThan(20);
    expect(n).toBeGreaterThan(1000);
    expect(drift).toBeGreaterThan(0);
  });
  test("has fireflies near the ground, that go dark between", () => {
    const f = new Fireflies();
    for (let i = 0; i < 600; i++) f.step(1 / 60, eye, 40);
    expect(f.list.length).toBeGreaterThan(10);
    expect(f.list.some((g) => g.lit === 0)).toBe(true);
    expect(f.list.some((g) => g.lit > 0.5)).toBe(true);
    for (const g of f.list) {
      const up = g.y - terrainAt(g.x, g.z);
      expect(up).toBeGreaterThan(0);
      expect(up).toBeLessThan(2.6);
    }
  });
  test("has twiggy things that nobody bumps into", () => {
    expect(slight("hazel") && slight("sapling")).toBe(true);
    expect(slight("fir")).toBe(false);
  });
});
