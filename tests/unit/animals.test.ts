import { beforeAll, describe, expect, it } from "vitest";
import {
  beastBones,
  beastGeometry,
  beastPose,
  beastRig,
  beasts,
  gaitOf,
  stillBeast,
  type Beast,
  type GaitName,
} from "../../src/animalFigure";
import {
  Animals,
  lost,
  natures,
  strideOf,
  type Tribe,
  type WildLand,
} from "../../src/animals";
import { installCity } from "../../src/district";
import { beyond, river, riverDistance, trunkAt } from "../../src/nature";
import { rockIn } from "../../src/rocks";
import {
  euler,
  multiply,
  rotate,
  type Quat,
  type Vec,
} from "../../src/skeleton";
import { terrainAt } from "../../src/terrain";
import { wildLand } from "../../src/wild";

const still = {
  speed: 0,
  gait: "walk" as GaitName,
  phase: 0,
  time: 1,
  graze: 0,
  alert: 0,
  lie: 0,
  look: 0,
  turn: 0,
};
// Where each bone is, posed.
function placed(kind: Beast, over: Partial<typeof still>) {
  const rig = beastRig(kind),
    pose = beastPose(kind, stillBeast(), { ...still, ...over }),
    out: { q: Quat; at: Vec }[] = [];
  rig.forEach((j, i) => {
    const q = euler(pose.x[i], pose.y[i], pose.z[i]);
    if (j.parent < 0) {
      out[i] = { q, at: [j.at[0], j.at[1] + pose.rise, j.at[2]] };
      return;
    }
    const p = out[j.parent],
      k = ["ArmL", "ArmR"].indexOf(j.name),
      o = rotate(p.q, [
        j.offset[0],
        j.offset[1] + (k < 0 ? 0 : pose.slide[k * 2]),
        j.offset[2] + (k < 0 ? 0 : pose.slide[k * 2 + 1]),
      ]);
    out[i] = {
      q: multiply(p.q, q),
      at: [p.at[0] + o[0], p.at[1] + o[1], p.at[2] + o[2]],
    };
  });
  return out;
}
const bone = (n: string) => beastBones.indexOf(n);

describe("the animals' bodies", () => {
  it("are whole, on bones that are there, at two sizes of detail", () => {
    for (const kind of beasts)
      for (const detail of [0, 1]) {
        const g = beastGeometry(kind, detail),
          n = g.positions.length / 3;
        expect(g.positions.every(Number.isFinite)).toBe(true);
        expect(g.normals.every(Number.isFinite)).toBe(true);
        expect(Math.max(...g.indices)).toBeLessThan(n);
        expect(Math.max(...g.joints)).toBeLessThan(beastBones.length);
        for (let i = 0; i < n; i += 7) {
          const w = g.weights.slice(i * 4, i * 4 + 4);
          expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
        }
        // Lit from outside: the back's normals point up, the belly's down.
        let up = 0,
          under = 0;
        for (let i = 0; i < n; i++) {
          const [x, y, z] = g.positions.slice(i * 3, i * 3 + 3),
            size = beastRig(kind)[bone("ArmL")].at[1];
          if (Math.abs(z) > size * 0.3 || Math.abs(x) > size * 0.16) continue;
          if (y > size) up = Math.max(up, g.normals[i * 3 + 1]);
          else under = Math.min(under, g.normals[i * 3 + 1]);
        }
        expect(up).toBeGreaterThan(0.6);
        expect(under).toBeLessThan(-0.6);
        // On the ground, not in it.
        let low = Infinity;
        for (let i = 1; i < g.positions.length; i += 3)
          low = Math.min(low, g.positions[i]);
        expect(low).toBeGreaterThan(-0.015);
        expect(low).toBeLessThan(0.015);
        expect(g.indices.length / 3).toBeLessThan(detail ? 6500 : 2200);
      }
  });
  it("keep each foot where it was put down while it bears weight", () => {
    for (const kind of ["hind", "boar", "fox"] as const)
      for (const name of ["walk", "trot"] as const) {
        const g = gaitOf(kind, name),
          speed = name === "walk" ? 1.1 : 3;
        for (const [leg, foot] of [
          [0, "HindHoofL"],
          [1, "HindHoofR"],
          [2, "HoofL"],
          [3, "HoofR"],
        ] as const) {
          // Until the heel comes up.
          const marks = [0.05, 0.25, 0.45, 0.65].map((u) => {
            const phase = (g.legs[leg] + u * g.duty) % 1,
              at = placed(kind, { speed, gait: name, phase })[bone(foot)].at;
            return { y: at[1], z: at[2] + u * g.duty * g.stride };
          });
          const size = beastRig(kind)[bone("ArmL")].at[1];
          for (const m of marks) {
            expect(Math.abs(m.z - marks[0].z)).toBeLessThan(size * 0.04);
            expect(Math.abs(m.y - marks[0].y)).toBeLessThan(size * 0.04);
          }
        }
      }
  });
  it("reach the ground to feed", () => {
    for (const kind of beasts) {
      const size = beastRig(kind)[bone("ArmL")].at[1],
        up = placed(kind, {})[bone("Head")].at[1],
        down = placed(kind, { graze: 1 })[bone("Head")].at[1];
      expect(down).toBeLessThan(up * 0.8);
      expect(down).toBeLessThan(size * 0.82);
    }
  });
});

const plain = (over: Partial<WildLand> = {}): WildLand => ({
  ground: () => 0,
  open: () => true,
  forest: () => 0,
  site: () => undefined,
  wind: () => ({ x: 0, z: 0 }),
  ...over,
});
const sky = { night: 0, dusk: 0 };
const run = (
  a: Animals,
  seconds: number,
  threats: { x: number; y: number; z: number; loud: number }[] = [],
) => {
  for (let i = 0; i < seconds * 30; i++)
    a.step(1 / 30, { x: 0, y: 0, z: 0 }, threats, sky);
};
const herd = (tribe: Tribe, land = plain(), seed = 5) => {
  const a = new Animals(land, seed);
  a.settle(tribe, { x: 0, z: 30, radius: 5 });
  return a;
};
const middle = (a: Animals) => {
  const l = a.list;
  return {
    x: l.reduce((s, m) => s + m.pos.x, 0) / l.length,
    z: l.reduce((s, m) => s + m.pos.z, 0) / l.length,
  };
};

describe("how they behave", () => {
  it("let be, they feed, look about and stay near their home", () => {
    for (const tribe of ["deer", "boar", "rabbit"] as const) {
      const a = herd(tribe),
        did = new Set<string>();
      for (let i = 0; i < 90; i++) {
        run(a, 1);
        for (const m of a.list) did.add(m.doing);
      }
      expect(did.has("feed")).toBe(true);
      expect(did.has("look")).toBe(true);
      expect(did.has("walk")).toBe(true);
      expect(did.has("flee")).toBe(false);
      for (const m of a.list)
        expect(Math.hypot(m.pos.x, m.pos.z - 30)).toBeLessThan(12);
    }
  });
  it("look up at someone some way off, and run from one who comes close", () => {
    const a = herd("deer"),
      far = { x: 0, y: 0, z: -10, loud: 0.8 };
    run(a, 1, [far]);
    expect(a.list.some((m) => m.doing === "alert")).toBe(true);
    expect(a.list.some((m) => m.doing === "flee")).toBe(false);
    const at = { x: 0, y: 0, z: 14, loud: 0.8 },
      before = middle(a);
    run(a, 3, [at]);
    expect(a.list.every((m) => m.doing === "flee")).toBe(true);
    const after = middle(a);
    expect(after.z - before.z).toBeGreaterThan(12);
    expect(Math.max(...a.list.map((m) => m.speed))).toBeGreaterThan(7);
    expect(a.list.some((m) => m.gait === "gallop")).toBe(true);
    // Clear of it they stop to look back, and settle again.
    run(a, 60, [at]);
    expect(a.list.every((m) => m.doing !== "flee")).toBe(true);
    for (const m of a.list)
      expect(Math.hypot(m.pos.x, m.pos.z - 14)).toBeGreaterThan(
        natures.deer.flight,
      );
  });
  it("let a creeping player nearer than a running one", () => {
    // The nearest each can come, straight at a herd.
    const nearest = (loud: number) => {
      const a = herd("deer");
      for (let z = -40; z < 30; z += 0.05) {
        a.step(1 / 30, { x: 0, y: 0, z: 0 }, [{ x: 0, y: 0, z, loud }], sky);
        if (a.list.some((m) => m.doing === "flee"))
          return Math.min(
            ...a.list.map((m) => Math.hypot(m.pos.x, m.pos.z - z)),
          );
      }
      return 0;
    };
    expect(nearest(0.45)).toBeLessThan(nearest(0.8));
    expect(nearest(0.8)).toBeLessThan(nearest(1.6));
    expect(nearest(0.45)).toBeGreaterThan(6);
  });
  it("rabbits go down their hole and come up again when it is quiet", () => {
    const a = herd("rabbit"),
      by = { x: 9, y: 0, z: 30, loud: 1 };
    run(a, 6, [by]);
    expect(a.list.every((m) => m.doing === "gone")).toBe(true);
    // Not while someone stands there.
    run(a, 60, [by]);
    expect(a.list.every((m) => m.doing === "gone")).toBe(true);
    run(a, 45);
    expect(a.list.every((m) => m.doing !== "gone")).toBe(true);
  });
  it("go round what stands in the way", () => {
    // A wall across the way they would run, with its ends open.
    const wall = (x: number, z: number, r: number) =>
      !(Math.abs(z - 42) < 1 + r && Math.abs(x) < 9 + r);
    const a = herd("deer", plain({ open: wall }));
    for (let i = 0; i < 240; i++) {
      a.step(
        1 / 30,
        { x: 0, y: 0, z: 0 },
        [{ x: 0, y: 0, z: 16, loud: 1.2 }],
        sky,
      );
      for (const m of a.list) expect(wall(m.pos.x, m.pos.z, 0.2)).toBe(true);
    }
    expect(middle(a).z).toBeGreaterThan(44);
  });
  it("cover the ground their strides take", () => {
    const a = herd("deer"),
      m = a.list[0];
    let gone = 0,
      turns = 0,
      x = m.pos.x,
      z = m.pos.z,
      was = m.phase;
    for (let i = 0; i < 150; i++) {
      a.step(
        1 / 30,
        { x: 0, y: 0, z: 0 },
        [{ x: 0, y: 0, z: 14, loud: 1 }],
        sky,
      );
      gone += Math.hypot(m.pos.x - x, m.pos.z - z) / strideOf(m);
      turns += (m.phase - was + 1) % 1;
      x = m.pos.x;
      z = m.pos.z;
      was = m.phase;
    }
    expect(gone).toBeGreaterThan(3);
    expect(Math.abs(gone - turns)).toBeLessThan(0.6);
  });
});

describe("out in the country", () => {
  beforeAll(() => installCity());
  const eyes = [
    { x: 0, y: 0, z: 180 },
    { x: 200, y: 0, z: 420 },
    { x: -250, y: 0, z: -60 },
  ];
  it("are brought in out of sight, on ground that suits them", () => {
    const kinds = new Set<Tribe>();
    for (const eye of eyes) {
      const a = new Animals(wildLand(), 3);
      a.populate(1.25);
      for (let i = 0; i < 900; i++) {
        const known = new Set(a.groups);
        a.step(1 / 30, eye, [], sky, () => true);
        for (const g of a.groups) {
          if (known.has(g)) continue;
          kinds.add(g.tribe);
          // In plain view, none comes nearer than this.
          expect(
            Math.hypot(g.home.x - eye.x, g.home.z - eye.z),
          ).toBeGreaterThan(110);
        }
      }
      for (const m of a.list) {
        const { x, y, z } = m.pos;
        expect(beyond(x, z)).toBeGreaterThan(6);
        expect(riverDistance(x, z)).toBeGreaterThan(river.half);
        expect(y).toBeCloseTo(terrainAt(x, z), 5);
        expect(trunkAt(x, z, 0.05)).toBeUndefined();
        expect(rockIn(x, z, 0.05, y + 0.4)).toBe(false);
      }
    }
    expect(kinds.size).toBeGreaterThan(1);
  });
  it("chased about, never run through trees, rocks, the river or a town", () => {
    const eye = { ...eyes[1] },
      a = new Animals(wildLand(), 3);
    a.populate(1);
    for (let i = 0; i < 600; i++) a.step(1 / 30, eye, [], sky);
    expect(a.list.length).toBeGreaterThan(4);
    for (let i = 0; i < 900; i++) {
      const g = a.groups[Math.floor(i / 300) % a.groups.length],
        c = g.members[0].pos;
      a.step(1 / 30, eye, [{ x: c.x - 8, y: c.y, z: c.z - 5, loud: 1.5 }], sky);
      if (i % 10) continue;
      for (const m of a.list) {
        const { x, z } = m.pos;
        expect(trunkAt(x, z, 0.02)).toBeUndefined();
        expect(beyond(x, z)).toBeGreaterThan(6);
        expect(riverDistance(x, z)).toBeGreaterThan(river.half);
      }
    }
  });
  it("are let go when left behind, and fewer on lower settings", () => {
    const a = new Animals(wildLand(), 3);
    a.populate(1);
    for (let i = 0; i < 900; i++) a.step(1 / 30, eyes[1], [], sky);
    const first = [...a.groups];
    expect(first.length).toBeGreaterThan(2);
    a.step(1 / 30, { x: 200, y: 0, z: 420 + lost * 2.2 }, [], sky);
    expect(a.groups.some((g) => first.includes(g))).toBe(false);
    for (let i = 0; i < 900; i++) a.step(1 / 30, eyes[1], [], sky);
    a.populate(0.25);
    expect(a.groups.length).toBeLessThanOrEqual(2);
    a.populate(0);
    expect(a.list.length).toBe(0);
  });
});
