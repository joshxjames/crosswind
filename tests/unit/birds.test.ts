import { beforeAll, describe, expect, it } from "vitest";
import { Birds, species, type BirdKind, type Country, type Threat } from "../../src/birds";
import { birdModel, birdPose } from "../../src/birdVisuals";
import { birdCountry, disturbing, type TreePerch } from "../../src/birdCountry";
import { growTree } from "../../src/treeModels";
import { beyond, landscapeTrees, river, riverDistance, type TreeKind } from "../../src/nature";
import { growthAt } from "../../src/meadow";
import { installCity } from "../../src/district";
import { terrainAt } from "../../src/terrain";

const day = { night: 0, rain: 0, dusk: 0 },
  far: Threat[] = [];
// A flat field with one tree in it.
const field: Country = {
  ground: () => 0,
  clear: () => 4,
  site(kind, near, reach, roll) {
    const x = near.x + (roll() - 0.5) * reach,
      z = near.z + (roll() - 0.5) * reach;
    return kind === "ground"
      ? { kind, x, z, radius: 5 }
      : {
          kind,
          x,
          z,
          perches: Array.from({ length: 60 }, (_, i) => ({
            x: x + Math.cos(i) * (1 + i * 0.05),
            y: 9 + (i % 7) * 0.3,
            z: z + Math.sin(i) * (1 + i * 0.05),
            sway: 0,
          })),
        };
  },
};
const eye = { x: 0, y: 0, z: 0 };
const run = (b: Birds, seconds: number, threats = far, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    b.step(1 / 60, eye, threats, day);
    each?.();
  }
};

describe("flocks", () => {
  it("feed on the ground, walking, pecking and looking up", () => {
    const b = new Birds(field, 3);
    b.populate(1, eye);
    expect(b.flocks).toHaveLength(5);
    const seen = new Set<string>();
    run(b, 12, far, () => {
      for (const f of b.flocks)
        if (f.settled && f.site.kind === "ground")
          for (const o of f.birds) {
            seen.add(o.doing);
            expect(o.pos.y).toBeLessThan(0.2);
          }
    });
    for (const d of ["walk", "peck", "look"]) expect(seen).toContain(d);
  });
  it("go up from someone near, in a wave, and come down somewhere else", () => {
    const b = new Birds(field, 5);
    b.populate(0.2, eye);
    const f = b.flocks[0],
      at = { ...f.site },
      threat = { x: at.x, y: f.birds[0].pos.y, z: at.z, loud: 1 };
    run(b, 0.1, [threat]);
    expect(f.settled).toBe(false);
    const waits = f.birds.map((o) => o.leave);
    expect(Math.max(...waits)).toBeGreaterThan(Math.min(...waits) + 0.1);
    run(b, 4, [threat]);
    expect(f.birds.every((o) => o.pos.y > 2)).toBe(true);
    let settled = 0;
    run(b, 90, [threat], () => {
      if (f.settled) settled++;
    });
    expect(settled).toBeGreaterThan(0);
    expect(Math.hypot(f.site.x - threat.x, f.site.z - threat.z)).toBeGreaterThan(
      species[f.kind].shy,
    );
  });
  it("fly as birds of their kind can: no hovering, no jumps, no crowding", () => {
    const b = new Birds(field, 9);
    b.populate(1, eye);
    for (const f of b.flocks) {
      b.scare(f, eye);
      f.time = 40;
    }
    run(b, 5);
    const was = new Map<object, { x: number; y: number; z: number }>();
    let close = 0,
      pairs = 0;
    run(b, 15, far, () => {
      for (const f of b.flocks) {
        const s = species[f.kind];
        for (const o of f.birds) {
          const v = Math.hypot(o.v.x, o.v.y, o.v.z),
            p = was.get(o);
          if (o.doing === "fly") {
            expect(v).toBeGreaterThan(s.cruise * 0.35);
            expect(v).toBeLessThan(s.cruise * 1.8);
            expect(o.pos.y).toBeGreaterThan(1);
          }
          if (p)
            expect(
              Math.hypot(o.pos.x - p.x, o.pos.y - p.y, o.pos.z - p.z),
            ).toBeLessThan(0.6);
          was.set(o, { ...o.pos });
          expect(Math.abs(o.roll)).toBeLessThan(1.2);
        }
        for (let i = 1; i < f.birds.length; i++) {
          const p = f.birds[i - 1].pos,
            q = f.birds[i].pos;
          pairs++;
          if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < s.length * 0.6)
            close++;
        }
      }
    });
    expect(close / pairs).toBeLessThan(0.01);
  });
  it("keep together", () => {
    const b = new Birds(field, 11);
    b.populate(1, eye);
    for (const f of b.flocks) {
      b.scare(f, eye);
      f.time = 60;
    }
    run(b, 25);
    for (const f of b.flocks) {
      const n = f.birds.length,
        cx = f.birds.reduce((t, o) => t + o.pos.x, 0) / n,
        cz = f.birds.reduce((t, o) => t + o.pos.z, 0) / n,
        spread =
          f.birds.reduce(
            (t, o) => t + Math.hypot(o.pos.x - cx, o.pos.z - cz),
            0,
          ) / n;
      expect(spread).toBeLessThan(28);
    }
  });
  it("come back in from out of sight when left behind", () => {
    const b = new Birds(field, 2);
    b.populate(0.4, eye);
    const gone = { x: 0, y: 0, z: 0 };
    for (; gone.x < 420; gone.x += 20) b.step(1 / 60, gone, far, day);
    for (const f of b.flocks)
      expect(
        Math.hypot(f.birds[0].pos.x - gone.x, f.birds[0].pos.z),
      ).toBeLessThan(275);
  });
  it("are there already when the player is set down somewhere new", () => {
    const b = new Birds(field, 2);
    b.populate(1, eye);
    b.step(1 / 60, { x: 900, y: 0, z: 0 }, far, day);
    for (const f of b.flocks) {
      expect(f.settled).toBe(true);
      expect(
        Math.hypot(f.birds[0].pos.x - 900, f.birds[0].pos.z),
      ).toBeLessThan(130);
    }
  });
  it("mind the player more the faster they come", () => {
    const at = { x: 0, y: 0, z: 0, height: 1.8 },
      loud = (vx: number, height = 1.8) =>
        disturbing({ ...at, vx, vz: 0, height }, [])[0].loud;
    expect(loud(6)).toBeGreaterThan(loud(1.5));
    expect(loud(1.5, 1)).toBeLessThan(loud(1.5));
  });
});

describe("the land as birds see it", () => {
  const kinds: TreeKind[] = ["oak", "beech", "pine", "poplar", "bush"],
    perches = Object.fromEntries(
      kinds.map((k) => [
        k,
        growTree(k, 0).perches.map((p) => ({ ...p, sway: p.bend * 0.35 })),
      ]),
    ) as unknown as Record<TreeKind, TreePerch[]>;
  let land: Country;
  beforeAll(() => {
    installCity();
    landscapeTrees(1, 40, 300, 200);
    land = birdCountry((t) => perches[t.kind] ?? []);
  });
  it("has perches at the top of every kind of tree", () => {
    for (const k of kinds.slice(0, 4)) {
      expect(perches[k].length).toBeGreaterThan(0);
      for (const p of perches[k]) expect(p.y).toBeGreaterThan(5);
    }
  });
  it("feeds them in short grass, off the river and out of the streets", () => {
    let n = 1;
    const roll = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    let found = 0;
    for (let i = 0; i < 30; i++) {
      const s = land.site("ground", { x: 40, z: 300 }, 110, roll);
      if (!s || s.kind !== "ground") continue;
      found++;
      if (beyond(s.x, s.z) <= 0) continue;
      expect(growthAt(s.x, s.z)?.tall ?? 0).toBeLessThan(0.3);
      expect(riverDistance(s.x, s.z)).toBeGreaterThan(river.half);
      expect(land.ground(s.x, s.z)).toBeCloseTo(terrainAt(s.x, s.z), 5);
    }
    expect(found).toBeGreaterThan(20);
    const t = land.site("tree", { x: 40, z: 300 }, 150, roll);
    expect(t?.kind).toBe("tree");
  });
});

describe("the bird models", () => {
  it("are whole, and fold their wings along the body", () => {
    for (const kind of Object.keys(species) as BirdKind[]) {
      const m = birdModel(kind),
        n = m.p.length / 3;
      expect(m.i.every((i) => i >= 0 && i < n)).toBe(true);
      expect(m.p.every(Number.isFinite)).toBe(true);
      expect(m.i.length / 3).toBeLessThan(650);
      let spread = 0,
        folded = 0;
      for (let i = 0; i < n; i++)
        if (m.part[i * 4] === 2) {
          spread = Math.max(spread, Math.abs(m.p[i * 3]));
          folded = Math.max(folded, Math.abs(m.fold[i * 3]));
        }
      expect(spread).toBeGreaterThan(0.78);
      expect(folded).toBeLessThan(0.2);
    }
  });
  it("hold the head still while the body walks on under it", () => {
    const b = new Birds(field, 3);
    b.populate(1, eye);
    const bird = b.flocks.find((f) => f.kind === "pigeon")!.birds[0];
    bird.doing = "walk";
    const s = species.pigeon,
      at = (step: number) => {
        bird.step = step;
        return step * 2 * s.step + birdPose("pigeon", bird).b[1] * s.length;
      };
    // Through the hold, the head moves on far less than the body does.
    const head = at(0.3) - at(0.02),
      body = 0.28 * 2 * s.step;
    expect(Math.abs(head)).toBeLessThan(body * 0.55);
  });
});
