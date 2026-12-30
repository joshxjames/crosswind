import { expect, it } from "vitest";
import { city, town } from "../../src/district";
import { bounds, doorAt, faces } from "../../src/architecture";
import { faceBays, doorBayOf, bay } from "../../src/facades";
import {
  inward,
  ladderShape,
  ladderTargets,
  ladderTick,
  limbRungs,
  pairs,
  rungAt,
  rungBar,
  rungCount,
  rungGap,
  rungHeights,
  stepEase,
  stepTime,
  topRest,
  tread,
} from "../../src/ladder";
import { fitLadder } from "../../src/ladderLimbs";
import { ladders } from "../../src/rides";
import { spawn } from "../../src/controller";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

const tower = ladders[0];
const whole = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;
const limbs = (y: number, l = tower) => Object.values(limbRungs(l, y));

it("spaces the rungs evenly from the ground to the roof", () => {
  for (const l of ladders) {
    const g = rungGap(l);
    expect(g).toBeGreaterThan(0.37);
    expect(g).toBeLessThan(0.43);
    expect(tread(l, 0)).toBe(l.base);
    expect(tread(l, rungCount(l))).toBeCloseTo(l.top, 9);
    // A bar under every tread between, none above the roof edge.
    const bars = rungHeights(l);
    expect(bars.length).toBe(rungCount(l) - 1);
    bars.forEach((y, i) =>
      expect(y + ladderShape.bar / 2).toBeCloseTo(tread(l, i + 1), 9),
    );
    expect(Math.max(...bars)).toBeLessThan(l.top);
  }
});

it("rests with every limb on a rung, hands four above the feet", () => {
  for (let k = 0; k <= topRest(tower); k++) {
    const y = tread(tower, k),
      r = limbRungs(tower, y);
    expect(rungAt(tower, y)).toEqual({ k, phase: 0 });
    expect(r).toEqual({
      leftFoot: k,
      rightFoot: k,
      rightHand: k + ladderShape.hands,
      leftHand: k + ladderShape.hands,
    });
  }
});

it("moves each limb one rung a step, right hand and left foot first", () => {
  const g = rungGap(tower);
  for (const k of [0, 5, topRest(tower) - 1]) {
    let was = limbs(tread(tower, k));
    for (let i = 1; i <= 200; i++) {
      const phase = i / 200,
        y = tread(tower, k) + g * phase,
        now = limbs(y);
      // Only ever up, never past the next rung.
      now.forEach((v, j) => {
        expect(v).toBeGreaterThanOrEqual(was[j] - 1e-12);
        expect(v - (j < 2 ? k : k + ladderShape.hands)).toBeLessThanOrEqual(1);
      });
      was = now;
      const r = limbRungs(tower, y);
      // The second pair waits on its rungs while the first moves off.
      if (phase < 0.44) {
        expect(r.rightFoot).toBe(k);
        expect(r.leftHand).toBe(k + ladderShape.hands);
      }
      // The first pair is on its new rungs before the second is half way.
      if (phase > 0.7) {
        expect(r.leftFoot).toBe(k + 1);
        expect(r.rightHand).toBe(k + 1 + ladderShape.hands);
      }
    }
    // The left foot leads the right through the step.
    const mid = limbRungs(tower, tread(tower, k) + g * 0.4);
    expect(mid.leftFoot).toBeGreaterThan(mid.rightFoot);
    expect(mid.rightHand).toBeGreaterThan(mid.leftHand);
    expect(pairs(0)).toEqual({ a: 0, b: 0, handA: 0, handB: 0 });
    expect(pairs(1)).toEqual({ a: 1, b: 1, handA: 1, handB: 1 });
  }
});

it("works the limbs out from the height alone", () => {
  // The same height gives the same limbs however it was reached: up, down,
  // quickly or slowly.
  const climb = (dt: number, want: number, from: number) => {
    const seen = new Map<number, number[]>();
    let y = tread(tower, from),
      dir = 0;
    for (let i = 0; i < 2000; i++) {
      const next = ladderTick(tower, y, want, dir, dt);
      if (next.off) break;
      y = next.y;
      dir = next.dir;
      seen.set(Math.round(y * 1e4), limbs(y));
    }
    return { y, seen };
  };
  const slow = climb(1 / 120, 1, 0),
    fast = climb(1 / 30, 1, 0),
    down = climb(1 / 60, -1, topRest(tower));
  expect(slow.y).toBeCloseTo(tread(tower, topRest(tower)), 9);
  expect(down.y).toBeCloseTo(tread(tower, 0), 9);
  for (const run of [slow, fast, down])
    for (const [key, v] of run.seen)
      expect(v).toEqual(limbs(key / 1e4).map((x) => expect.closeTo(x, 3)));
});

it("finishes the step under way before stopping, on the rungs", () => {
  const g = rungGap(tower);
  for (const want of [1, -1]) {
    let y = tread(tower, 6),
      dir = 0,
      ticks = 0;
    // A few ticks of climbing, let go part way through a step.
    for (let i = 0; i < 7; i++) {
      const n = ladderTick(tower, y, want, dir);
      y = n.y;
      dir = n.dir;
    }
    expect(rungAt(tower, y).phase).toBeGreaterThan(0);
    while (rungAt(tower, y).phase && ticks++ < 100) {
      const n = ladderTick(tower, y, 0, dir);
      y = n.y;
      dir = n.dir;
    }
    // On the next tread in the way it was going, every limb planted.
    expect(y).toBeCloseTo(tread(tower, 6 + want), 9);
    expect(limbs(y).every(whole)).toBe(true);
    expect(ladderTick(tower, y, 0, dir).y).toBe(y);
    expect(Math.abs(y - tread(tower, 6))).toBeCloseTo(g, 9);
  }
});

it("climbs at a climber's pace, easing each step", () => {
  // One rung a step in 0.3 to 0.45 s.
  expect(ladderShape.seconds).toBeGreaterThanOrEqual(0.3);
  expect(ladderShape.seconds).toBeLessThanOrEqual(0.45);
  let y = tread(tower, 0),
    dir = 0,
    ticks = 0;
  while (y < tread(tower, 10) - 1e-9) {
    const n = ladderTick(tower, y, 1, dir);
    y = n.y;
    dir = n.dir;
    ticks++;
  }
  expect(ticks / 60 / 10).toBeCloseTo(ladderShape.seconds, 1);
  // Slower on the tread than in the middle of the step, never still.
  const rate = (t: number) => stepEase(t + 1e-4) - stepEase(t);
  expect(rate(0)).toBeLessThan(rate(0.5));
  expect(rate(0)).toBeGreaterThan(0);
  for (const phase of [0, 0.1, 0.5, 0.93, 1])
    expect(stepEase(stepTime(phase))).toBeCloseTo(phase, 9);
});

it("sets planted hands and feet exactly on the rungs and rails", () => {
  for (const l of [tower, ...ladders.slice(1, 6)])
    for (let k = 0; k <= topRest(l); k++) {
      const t = ladderTargets(l, l.x, tread(l, k), l.z);
      for (const f of t.feet) {
        expect(f.y).toBeCloseTo(tread(l, k), 9);
        expect(inward(l, f.x, f.z)).toBeCloseTo(ladderShape.out, 9);
      }
      for (const h of t.hands) {
        const j = k + ladderShape.hands;
        expect(h.hold).toBe(1);
        expect(inward(l, h.x, h.z)).toBeCloseTo(ladderShape.out, 9);
        if (j <= topRest(l)) expect(h.y).toBeCloseTo(rungBar(l, j), 9);
        else {
          // Past the last rung, on the rails above the roof.
          const across = Math.hypot(
            h.x - l.x - l.nx * ladderShape.out,
            h.z - l.z - l.nz * ladderShape.out,
          );
          expect(across).toBeCloseTo(ladderShape.half, 9);
          expect(h.y).toBeGreaterThan(l.top - ladderShape.bar);
          expect(h.y).toBeLessThan(l.top + ladderShape.above);
        }
      }
    }
});

it("puts the figure's hands and feet where the targets are", () => {
  const rig = makeRig(),
    ankle = [index.Hips, index.LeftUpperLeg, index.LeftLowerLeg, index.LeftFoot]
      .map((i) => rig.offsets[i][1])
      .reduce((a, b) => a + b);
  const facing = Math.atan2(tower.nx, tower.nz);
  const world = (p: { x: number; y: number; z: number }, a: number[]) => ({
    x: p.x + a[0] * Math.cos(facing) + a[2] * Math.sin(facing),
    y: p.y + a[1],
    z: p.z - a[0] * Math.sin(facing) + a[2] * Math.cos(facing),
  });
  for (let y = 0; y <= 2.4; y += 0.02) {
    const p = { ...spawn(), x: tower.x, y, z: tower.z, facing };
    const t = ladderTargets(tower, p.x, y, p.z),
      pose = restPose();
    fitLadder(rig, pose, p, t, 1);
    const s = solve(rig, pose);
    [index.LeftFoot, index.RightFoot].forEach((foot, i) => {
      const a = world(p, s.at[foot]);
      expect(a.y - ankle).toBeCloseTo(t.feet[i].y, 3);
      expect(Math.hypot(a.x - t.feet[i].x, a.z - t.feet[i].z)).toBeCloseTo(
        0.15,
        3,
      );
    });
    [index.LeftHand, index.RightHand].forEach((hand, i) => {
      const a = world(p, s.at[hand]),
        c = t.hands[i];
      // The wrist a palm's thickness and a little of the hand off the bar.
      expect(Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z)).toBeCloseTo(
        Math.hypot(0.035, 0.05),
        3,
      );
    });
  }
});

// The house a ladder stands against, the face and where along it.
function against(l: (typeof town.ladders)[number]) {
  for (const h of town.houses)
    for (const [k, f] of faces(h.box).entries()) {
      const normal = f.axis === "x" ? [f.sign, 0] : [0, f.sign];
      if (normal[0] !== -l.nx || normal[1] !== -l.nz) continue;
      const plane = f.axis === "x" ? l.x : l.z,
        along = f.axis === "x" ? l.z : l.x;
      if (Math.abs(plane - f.sign * ladderShape.stand - f.plane) > 1e-6)
        continue;
      if (Math.abs(along - f.centre) > f.length / 2) continue;
      return { house: h, face: f, k, u: along - f.centre };
    }
}
const statics = [...city.values()].flatMap((c) => c.solid);
const near = (b: (typeof statics)[number]) =>
  statics.filter((o) => {
    if (o === b || o.built || Math.max(o.w, o.d) >= 100) return false;
    const q = bounds(o),
      own = bounds(b);
    return (
      q.x0 < own.x1 + 2 &&
      q.x1 > own.x0 - 2 &&
      q.y0 < own.y1 + 2 &&
      q.y1 > own.y0 - 2 &&
      q.z0 < own.z1 + 2 &&
      q.z1 > own.z0 - 2
    );
  });

it("stands the town's ladders against plain wall, one to a house", () => {
  expect(town.ladders.length).toBeGreaterThan(15);
  expect(town.ladders.length).toBeLessThan(30);
  const seen = new Set<unknown>();
  for (const l of town.ladders) {
    const on = against(l);
    expect(on, JSON.stringify(l)).toBeDefined();
    const { house, face, k, u } = on!;
    expect(house.pitched).toBe(false);
    expect(seen.has(house)).toBe(false);
    seen.add(house);
    expect(l.top).toBeCloseTo(house.box.y + house.box.h / 2, 9);
    // The door this house is drawn with (src/village.ts), and every
    // window and open shutter on the face: none behind the ladder's rails
    // or the climber.
    const door = doorAt(house.box, near(house.box)),
      front =
        door && door.face.axis === face.axis && door.face.sign === face.sign,
      plan = faceBays(
        house.box,
        k,
        face.length,
        front ? doorBayOf(face, door.u) : -1,
      ),
      width = bay * plan.stretch,
      span = ladderShape.half + 0.1;
    for (const row of plan.fill)
      row.forEach((fill, i) => {
        if (fill === "blank") return;
        const lo = -face.length / 2 + i * width,
          hi = lo + width,
          // Open shutters swing out over the bays beside.
          reach = fill === "open" ? width * 0.5 : 0;
        expect(u + span <= lo - reach || u - span >= hi + reach, fill).toBe(
          true,
        );
      });
  }
});

it("leaves open ground at the foot and a clear step off at the top", () => {
  for (const l of town.ladders) {
    const { house } = against(l)!;
    const across = { x: l.nz, z: -l.nx };
    const free = (
      inFrom: number,
      inTo: number,
      y0: number,
      y1: number,
      half: number,
    ) => {
      const pts = [inFrom, inTo].flatMap((d) =>
        [-half, half].map((a) => ({
          x: l.x + l.nx * d + across.x * a,
          z: l.z + l.nz * d + across.z * a,
        })),
      );
      const r = {
        x0: Math.min(...pts.map((p) => p.x)),
        x1: Math.max(...pts.map((p) => p.x)),
        z0: Math.min(...pts.map((p) => p.z)),
        z1: Math.max(...pts.map((p) => p.z)),
      };
      return statics.filter((o) => {
        const q = bounds(o);
        return (
          q.x0 < r.x1 &&
          q.x1 > r.x0 &&
          q.z0 < r.z1 &&
          q.z1 > r.z0 &&
          q.y0 < y1 &&
          q.y1 > y0
        );
      });
    };
    // Room to stand and climb in front of the wall, from the ground up.
    expect(
      free(-1.2, ladderShape.stand - 0.02, 0.05, l.top - 0.1, 0.45),
      JSON.stringify(l),
    ).toEqual([]);
    // Nothing on the roof where the climber steps off, nor over the rails.
    expect(
      free(
        ladderShape.stand + 0.01,
        ladderShape.landing + 0.6,
        l.top + 0.01,
        l.top + 1.9,
        0.45,
      ).filter((o) => o !== house.box),
      JSON.stringify(l),
    ).toEqual([]);
    // The landing is on this house's roof, and the link the navigation
    // and route tests use goes from the foot to it.
    const roof = town.roofs.find(
      (r) =>
        Math.abs(r.x - house.box.x) < 1e-9 &&
        Math.abs(r.z - house.box.z) < 1e-9,
    )!;
    const land = {
      x: l.x + l.nx * ladderShape.landing,
      z: l.z + l.nz * ladderShape.landing,
    };
    expect(Math.abs(land.x - roof.x)).toBeLessThan(roof.w / 2 - 0.3);
    expect(Math.abs(land.z - roof.z)).toBeLessThan(roof.d / 2 - 0.3);
    expect(
      town.links.some(
        (k) =>
          k.kind === "ladder" &&
          Math.abs(k.a.x - l.x) < 1e-9 &&
          Math.abs(k.a.z - l.z) < 1e-9 &&
          Math.abs(k.b.x - land.x) < 1e-9 &&
          Math.abs(k.b.z - land.z) < 1e-9 &&
          k.b.y === l.top,
      ),
    ).toBe(true);
  }
  expect(town.links.filter((k) => k.kind === "ladder").length).toBe(
    town.ladders.length,
  );
});
