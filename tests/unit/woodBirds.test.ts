import { beforeAll, describe, expect, test } from "vitest";
import { installCity } from "../../src/district";
import { species } from "../../src/birds";
import { shapeOf, trunkAt, type Tree } from "../../src/nature";
import { stemOf } from "../../src/squirrels";
import { growTree, shapesOf } from "../../src/treeModels";
import { terrainAt } from "../../src/terrain";
import { WoodBirds, type Loner } from "../../src/woodBirds";

const grown = new Map<string, ReturnType<typeof growTree>>();
const model = (t: Tree) => {
  const k = shapeOf(t, shapesOf(t.kind)),
    name = t.kind + k;
  if (!grown.has(name)) grown.set(name, growTree(t.kind, k));
  return grown.get(name)!;
};
const birds = (sees = true) =>
  new WoodBirds({
    perches: (t) => model(t).perches.map((p) => ({ ...p, sway: p.bend })),
    stem: (t) => stemOf(t, model(t).boughs),
    sees: () => sees,
  });
const eye = { x: -65, y: 0, z: 285 };
beforeAll(() => {
  installCity();
  eye.y = terrainAt(eye.x, eye.z);
});
const run = (
  w: WoodBirds,
  seconds: number,
  night = 0,
  threats: { x: number; y: number; z: number; loud: number }[] = [],
  each: (l: Loner) => void = () => {},
) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    w.step(1 / 60, eye, threats, { night, rain: 0 }, 1);
    w.list.forEach(each);
  }
};
describe("birds of the woods", () => {
  test("go from perch to perch between the trees, and never through a stem", () => {
    const w = birds(),
      was = new Map<Loner, { x: number; y: number; z: number }>(),
      flown = new Map<string, number>();
    let fastest = 0;
    run(w, 90, 0, [], (l) => {
      const p = l.bird.pos,
        o = was.get(l);
      expect(Number.isFinite(p.x + p.y + p.z + l.bird.yaw + l.bird.pitch)).toBe(true);
      expect(p.y).toBeGreaterThan(terrainAt(p.x, p.z) - 0.06);
      if (l.from) {
        flown.set(l.kind, (flown.get(l.kind) ?? 0) + 1);
        // Clear of the stems, but where it sets off and comes down.
        if (l.t > 0.35 * l.time && l.t < 0.65 * l.time)
          expect(trunkAt(p.x, p.z, 0)).toBeUndefined();
      }
      if (o)
        fastest = Math.max(
          fastest,
          (Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) * 60) /
            species[l.kind].cruise,
        );
      was.set(l, { ...p });
    });
    expect(new Set(w.list.map((l) => l.kind))).toEqual(
      new Set(["tit", "robin", "jay", "woodpecker"]),
    );
    for (const k of ["tit", "robin", "jay", "woodpecker"])
      expect(flown.get(k) ?? 0, k).toBeGreaterThan(20);
    expect(fastest).toBeLessThan(2.2);
  });
  test("leave when someone comes too near, and the shy ones sooner", () => {
    expect(species.jay.shy).toBeGreaterThan(species.tit.shy);
    expect(species.tit.shy).toBeGreaterThan(species.robin.shy);
    const w = birds();
    run(w, 1);
    const l = w.list.find((o) => o.kind === "jay" && !o.from)!,
      at = { ...l.bird.pos },
      someone = { x: at.x + 4, y: at.y, z: at.z, loud: 1 };
    run(w, 6, 0, [someone]);
    expect(Math.hypot(l.bird.pos.x - at.x, l.bird.pos.z - at.z)).toBeGreaterThan(3);
  });
  test("owls have the night to themselves", () => {
    const w = birds(false);
    run(w, 2);
    expect(w.list.some((l) => l.kind === "owl")).toBe(false);
    expect(w.list.length).toBeGreaterThan(4);
    run(w, 6, 1);
    expect(w.list.length).toBeGreaterThan(0);
    expect(w.list.every((l) => l.kind === "owl")).toBe(true);
  });
});
