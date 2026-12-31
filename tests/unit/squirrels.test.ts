import { beforeAll, describe, expect, test } from "vitest";
import { installCity } from "../../src/district";
import { growTree, shapesOf, type Bough } from "../../src/treeModels";
import { shapeOf, treesAbout, girthOf, type Tree } from "../../src/nature";
import { held, onWay, Squirrels, shy, type Squirrel } from "../../src/squirrels";
import { terrainAt } from "../../src/terrain";

const grown = new Map<string, Bough[]>();
const boughs = (t: Tree) => {
  const k = shapeOf(t, shapesOf(t.kind)),
    name = t.kind + k;
  if (!grown.has(name)) grown.set(name, growTree(t.kind, k).boughs);
  return grown.get(name);
};
const at = { x: -65, z: 285 },
  eye = { x: at.x, y: 0, z: at.z },
  calm = { night: 0, rain: 0 };
beforeAll(() => {
  installCity();
  eye.y = terrainAt(at.x, at.z);
});
const run = (
  w: Squirrels,
  seconds: number,
  threats: () => { x: number; y: number; z: number; loud: number }[],
  each: (q: Squirrel, dt: number) => void = () => {},
  sky = calm,
  most = 6,
) => {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    w.step(dt, eye, threats(), sky, most);
    for (const q of w.list) each(q, dt);
  }
};

describe("squirrels", () => {
  test("live on the ground, up the stems and along the boughs, and leap between trees", () => {
    const w = new Squirrels({ boughs, sees: () => true }),
      seen = new Map<string, number>(),
      last = new Map<number, [number, number, number]>();
    let fastest = 0,
      chased = 0;
    run(w, 240, () => [], (q, dt) => {
      const doing = q.place.on + ":" + q.doing;
      seen.set(doing, (seen.get(doing) ?? 0) + dt);
      if (q.chase) chased += dt;
      const p = q.pose.at,
        o = last.get(q.id);
      expect(p.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...q.pose.up)).toBeCloseTo(1, 3);
      if (o) fastest = Math.max(fastest, Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) / dt);
      last.set(q.id, [...p]);
      if (q.place.on !== "air") {
        // Never far from what it stands on.
        const h = held(q.place).at;
        expect(Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2])).toBeLessThan(2.4);
      }
    });
    if (process.env.SHOW)
      console.log(
        [...seen].map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", "),
        `fastest ${fastest.toFixed(1)}, chasing ${chased.toFixed(0)}`,
      );
    for (const k of ["ground:go", "stem:go", "bough:go", "air:go"])
      expect(seen.get(k) ?? 0, k).toBeGreaterThan(0);
    expect(fastest).toBeLessThan(8);
  });
  test("run up the far side of a tree from someone who comes near, and stay there", () => {
    const w = new Squirrels({ boughs, sees: () => true });
    run(w, 3, () => []);
    const q = w.list.find((o) => o.place.on === "ground")!;
    expect(q).toBeDefined();
    const p = { x: q.pose.at[0] + 5, y: q.pose.at[1], z: q.pose.at[2], loud: 1 };
    run(w, 4, () => [p]);
    expect(q.place.on).toBe("stem");
    if (q.place.on !== "stem") return;
    const { tree } = q.place.stem,
      axis = () =>
        q.place.on === "stem" ? onWay(q.place.stem.ways[0], q.place.s).at : [0, 0, 0],
      away = [tree.x - p.x, tree.z - p.z],
      side = [q.pose.at[0] - axis()[0], q.pose.at[2] - axis()[2]],
      cos =
        (away[0] * side[0] + away[1] * side[1]) /
        Math.hypot(...away) /
        Math.hypot(...side);
    expect(cos).toBeGreaterThan(0.8);
    expect(q.pose.at[1] - tree.y).toBeGreaterThan(1.8);
    expect(q.doing).toBe("freeze");
    // Whoever it is walks round the tree, and it goes round too.
    let t = 0;
    run(w, 4, () => {
      t += 1 / 60;
      const a = Math.atan2(p.x - tree.x, p.z - tree.z) + t * 0.5;
      return [{ ...p, x: tree.x + Math.sin(a) * 4, z: tree.z + Math.cos(a) * 4 }];
    }, (o) => {
      if (o !== q || t < 1) return;
      const a = Math.atan2(p.x - tree.x, p.z - tree.z) + t * 0.5,
        s = [o.pose.at[0] - axis()[0], o.pose.at[2] - axis()[2]];
      expect((Math.sin(a) * s[0] + Math.cos(a) * s[1]) / Math.hypot(...s)).toBeLessThan(-0.6);
    });
    // Left alone, it comes away in time.
    run(w, 40, () => []);
    expect(q.alarm).toBeLessThanOrEqual(0);
  });
  test("are in their nests at night, and only where there are trees", () => {
    const w = new Squirrels({ boughs, sees: () => false });
    run(w, 1, () => []);
    expect(w.list.length).toBeGreaterThan(2);
    for (const q of w.list) {
      let near = Infinity;
      treesAbout(q.pose.at[0], q.pose.at[2], 9, (t) => {
        if (girthOf(t)) near = Math.min(near, Math.hypot(t.x - q.pose.at[0], t.z - q.pose.at[2]));
      });
      expect(near).toBeLessThan(8);
    }
    run(w, 1, () => [], undefined, { night: 1, rain: 0 });
    expect(w.list.length).toBe(0);
    expect(shy).toBeGreaterThan(5);
  });
});
