import { beforeAll, describe, expect, it } from "vitest";
import { installCity } from "../../src/district";
import { footing } from "../../src/horses";
import { lattice } from "../../src/lattice";
import { beyond, landscapeTrees, river, riverDistance } from "../../src/nature";
import { edge, roadDistance, spurDistance, yardDistance } from "../../src/realm";
import {
  formsOf,
  rockGeo,
  rockShapes,
  rocksOf,
  rockTop,
  type Rock,
} from "../../src/rocks";
import { barred, steepest, terrainAt, terrainSlope } from "../../src/terrain";
import { dt, move, spawn } from "../../src/controller";

let all: Rock[], solid: Rock[];
beforeAll(() => {
  installCity();
  all = [];
  for (let a = -4; a <= 3; a++) for (let b = -4; b <= 8; b++) all.push(...rocksOf(a, b));
  solid = all.filter((r) => r.solid);
});

describe("the shapes of rocks", () => {
  it("are whole at every size, with their faces outwards", () => {
    for (const s of rockShapes)
      for (let f = 0; f < formsOf(s); f++)
        for (const detail of [1, 2, 3]) {
          const g = rockGeo(s, f, detail),
            n = g.p.length / 3;
          expect(g.p.every(Number.isFinite)).toBe(true);
          expect(g.i.every((i) => i < n)).toBe(true);
          let out = 0;
          for (let i = 0; i < n; i++)
            out += +(
              g.p[i * 3] * g.n[i * 3] +
                g.p[i * 3 + 1] * g.n[i * 3 + 1] +
                g.p[i * 3 + 2] * g.n[i * 3 + 2] >
              0
            );
          expect(out / n).toBeGreaterThan(0.97);
        }
  });
});
describe("where they lie", () => {
  it("is out of the towns, off the road, the yards and the river", () => {
    expect(all.length).toBeGreaterThan(2000);
    expect(solid.length).toBeGreaterThan(400);
    for (const r of all) {
      expect(beyond(r.x, r.z)).toBeGreaterThan(8);
      expect(roadDistance(r.x, r.z)).toBeGreaterThan(5.6);
      expect(spurDistance(r.x, r.z)).toBeGreaterThan(11);
      expect(yardDistance(r.x, r.z)).toBeGreaterThan(19);
      expect(riverDistance(r.x, r.z)).toBeGreaterThan(river.half);
    }
  });
  it("is clear of the trunks of trees", () => {
    const trees = landscapeTrees(1, 60, 400, 260).filter((t) => t.kind !== "bush");
    for (const r of solid)
      for (const t of trees)
        if (Math.abs(t.x - r.x) < 5 && Math.abs(t.z - r.z) < 5)
          expect(Math.hypot(t.x - r.x, t.z - r.z)).toBeGreaterThan(r.scale * 0.9);
  });
  it("is in the ground, not over it", () => {
    for (const r of solid) {
      const c = Math.cos(r.turn),
        s = Math.sin(r.turn),
        g = rockGeo(r.shape, r.form, 1);
      let least = Infinity;
      for (let i = 0; i < g.p.length; i += 3) {
        const x = r.x + (g.p[i] * c + g.p[i + 2] * s) * r.scale,
          z = r.z + (-g.p[i] * s + g.p[i + 2] * c) * r.scale;
        least = Math.min(least, r.y + g.p[i + 1] * r.tall - lattice(x, z).h);
      }
      expect(least).toBeLessThan(0);
      expect(rockTop(r.x, r.z)).toBeGreaterThan(lattice(r.x, r.z).h);
    }
  });
});
describe("rocks in the way", () => {
  const big = () =>
    solid.filter(
      (r) =>
        r.shape === "boulder" &&
        r.scale > 1.3 &&
        r.x > edge.x0 + 20 &&
        r.x < edge.x1 - 20 &&
        terrainAt(r.x, r.z) - lattice(r.x, r.z).h > 0.9,
    );
  it("stop a walker at their side, whichever way they come", () => {
    const list = big().slice(0, 12);
    expect(list.length).toBeGreaterThan(5);
    let met = 0;
    for (const r of list)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2,
          p = spawn();
        p.x = r.x + Math.sin(a) * (r.scale * 1.7 + 1);
        p.z = r.z + Math.cos(a) * (r.scale * 1.7 + 1);
        p.y = terrainAt(p.x, p.z);
        // Not off another rock, and up no crag.
        if (rockTop(p.x, p.z) > -Infinity) continue;
        const s = terrainSlope(p.x, p.z);
        if (Math.hypot(s.x, s.z) > steepest * 0.5) continue;
        p.grounded = true;
        const yaw = Math.atan2(r.x - p.x, r.z - p.z);
        let least = Infinity;
        for (let i = 0; i < 3 / dt; i++) {
          move(p, new Set(["KeyW"]), yaw, false);
          least = Math.min(least, p.y - terrainAt(p.x, p.z));
        }
        // Never sunk into it, whether it was met, rounded or stepped up on.
        expect(least).toBeGreaterThan(-0.06);
        met++;
      }
    expect(met).toBeGreaterThan(20);
  });
  it("stop the body, not only its middle", () => {
    let held = 0;
    for (const r of big().slice(0, 30)) {
      const y = lattice(r.x + r.scale * 1.8, r.z).h;
      for (let x = r.x + r.scale * 1.8; x > r.x; x -= 0.05)
        if (barred(x, r.z, x - 0.05, r.z, y, 0.35) === "rock") {
          held++;
          expect(rockTop(x, r.z)).toBeLessThan(y + 0.45);
          break;
        }
    }
    expect(held).toBeGreaterThan(5);
  });
  it("are ridden round, not over", () => {
    for (const r of big().slice(0, 20))
      expect(footing(r.x, r.z, 0, lattice(r.x, r.z).h)).toBeUndefined();
  });
});
