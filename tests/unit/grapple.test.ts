import { afterAll, beforeAll, expect, it } from "vitest";
import { anchors, candidate, installRides } from "../../src/rides";
import {
  cityAnchors,
  leewardAnchors,
  riversideAnchors,
} from "../../src/anchors";
import { leewardSolids } from "../../src/leeward";
import {
  castTicks,
  glint,
  grappleTuning,
  handReach,
  hookPoint,
  spinAngle,
  starTexture,
  startHook,
  swingStep,
  turnsMade,
  windProgress,
  windTicks,
  type Hook,
} from "../../src/grapple";
import { clearAt, move, spawn, type Player } from "../../src/controller";
import { solids, type Box } from "../../src/world";
import { installCity } from "../../src/district";
import {
  installFurnishing,
  installInteriors,
  shopRow,
} from "../../src/interiors";
import { installProps } from "../../src/props";
import { installPool } from "../../src/pool";
import { installSites } from "../../src/inventory";
import { restoreRange } from "../../src/combat";
import { baseClip } from "../../src/animator";
import { clips } from "../../src/clips";

// Everything solid in play: the town, the shop street, the fixtures, the
// props, the pool, the pickups and the range.
const before = solids.length;
beforeAll(() => {
  installCity();
  installInteriors();
  installFurnishing();
  installRides();
  installProps();
  installPool();
  installSites();
  restoreRange();
});
afterAll(() => {
  solids.splice(before);
});
const at = (x: number, y: number, z: number): Player => ({
  ...spawn(),
  x,
  y,
  z,
});
const yawTo = (p: { x: number; z: number }, a: { x: number; z: number }) =>
  Math.atan2(a.x - p.x, a.z - p.z);
function step(p: Player, keys: string[], yaw: number, jump = false) {
  move(p, new Set(keys), yaw, jump);
}
// The body swept along a straight line is clear of every solid.
function sweep(a: { x: number; y: number; z: number }, b: typeof a) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.05);
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const point = {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k,
    };
    if (!clearAt(point)) return point;
  }
}
const top = (b: Box) => b.y + b.h / 2;

it("hangs thirty to sixty hoists about the town, apart and off the yard", () => {
  expect(cityAnchors.length).toBeGreaterThanOrEqual(30);
  expect(cityAnchors.length).toBeLessThanOrEqual(60);
  expect(anchors[0].kind).toBe("gallows");
  // The town's, then the riverside quarter's out of the South Gate.
  const ours = 1 + cityAnchors.length + riversideAnchors.length;
  expect(anchors.slice(1, ours)).toEqual([...cityAnchors, ...riversideAnchors]);
  // And the next city's (src/leeward.ts).
  expect(anchors.slice(ours)).toEqual(leewardAnchors);
  expect(leewardAnchors.length).toBeGreaterThanOrEqual(8);
  for (const [i, a] of cityAnchors.entries()) {
    expect(a.kind).toBe("hoist");
    expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeLessThan(120);
    // Not on the shop street, nor in grapple range of the yard.
    expect(
      a.x > shopRow.x0 &&
        a.x < shopRow.x1 &&
        a.z > shopRow.z0 &&
        a.z < shopRow.z1,
    ).toBe(false);
    expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeGreaterThan(32 + 18);
    for (const b of cityAnchors.slice(i + 1))
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(15);
  }
  // Spread over the whole town, every quarter of it.
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    expect(
      cityAnchors.filter((a) => a.x * sx > 0 && a.z * sz > 0).length,
    ).toBeGreaterThanOrEqual(4);
  // Roofs of two, three and four storeys and the towers.
  expect(new Set(cityAnchors.map((a) => a.land.y)).size).toBeGreaterThan(3);
});

// Only the town being played in has its boxes in play (src/place.ts).
function inTown(a: (typeof anchors)[number], work: () => void) {
  if (!leewardAnchors.includes(a)) return work();
  const held = solids.slice();
  solids.length = 0;
  for (const b of leewardSolids) solids.push(b);
  try {
    work();
  } finally {
    solids.length = 0;
    for (const b of held) solids.push(b);
  }
}
it("lands every hoist on a roof, past clear air, from a clear throw", () => {
  const check = (i: number, a: (typeof anchors)[number]) => {
    const name = "anchor " + i + " at " + [a.x, a.z].map((v) => v.toFixed(1));
    // The landing stands on top of a solid, clear of everything else.
    const under = solids.filter(
      (b) =>
        !b.angle &&
        Math.abs(top(b) - a.land.y) < 0.005 &&
        Math.abs(a.land.x - b.x) < (b.cross ? b.d : b.w) / 2 - 0.3 &&
        Math.abs(a.land.z - b.z) < (b.cross ? b.w : b.d) / 2 - 0.3,
    );
    expect(under.length, name).toBeGreaterThan(0);
    expect(clearAt(a.land), name).toBe(true);
    // The hanging point and the hook are in clear air, the hook out past
    // the wall.
    expect(clearAt(a.via), name).toBe(true);
    expect(clearAt({ ...a, y: a.y - 0.2 }, 0.4), name).toBe(true);
    // Over the edge onto the roof without touching anything.
    expect(
      sweep(a.via, { ...a.land, y: a.land.y + 0.02 }),
      name,
    ).toBeUndefined();
    if (a.kind === "gallows") return;
    // A throw from the street (or a lower roof) the grapple is offered at,
    // in a straight line to the hanging point.
    const from = a.from!;
    expect(clearAt(from), name).toBe(true);
    expect(clearAt({ ...from, y: from.y - 0.05 }), name).toBe(false);
    expect(sweep(from, a.via), name).toBeUndefined();
    const p = at(from.x, from.y, from.z);
    const found = candidate(p, yawTo(from, a));
    expect(found?.kind, name).toBe("grapple");
    expect(found?.index, name).toBe(i);
  };
  for (const [i, a] of anchors.entries()) inTown(a, () => check(i, a));
});

it("reels in from a standstill at the hoists and stands on the roof", () => {
  // A sample of them: the controller's collision is slow to run for all.
  const picked = anchors.filter((_, i) => i % 6 === 1);
  const reel = (a: (typeof anchors)[number]) => {
    const name = "hoist at " + [a.x, a.z].map((v) => v.toFixed(1));
    const p = at(a.from!.x, a.from!.y, a.from!.z),
      yaw = yawTo(p, a);
    step(p, [], yaw);
    step(p, ["KeyE"], yaw);
    expect(p.state, name).toBe("GrappleWind");
    let ticks = 0;
    while ((p.tr.ride || !p.grounded) && ticks < 400) {
      step(p, [], yaw);
      ticks++;
      expect(clearAt(p), name).toBe(true);
    }
    expect(Math.hypot(p.x - a.land.x, p.z - a.land.z), name).toBeLessThan(0.1);
    expect(p.y, name).toBeCloseTo(a.land.y, 2);
    // A wind-up and a throw first, then the pull.
    expect(ticks, name).toBeGreaterThan(windTicks() + castTicks(4));
  };
  for (const a of picked) inTown(a, () => reel(a));
});

it("swings on a run at the hoists and still comes up onto the roof", () => {
  // Where the street under the hook is open: over a lower roof the pull is
  // straight.
  const open = cityAnchors.filter((a) => a.open);
  expect(open.length).toBeGreaterThan(cityAnchors.length / 2);
  const picked = open.filter((_, i) => i % 4 === 1);
  let landed = 0,
    swung = 0;
  for (const a of picked) {
    const name = "hoist at " + [a.x, a.z].map((v) => v.toFixed(1));
    const p = at(a.from!.x, a.from!.y, a.from!.z),
      yaw = yawTo(p, a);
    p.vx = Math.sin(yaw) * 6;
    p.vz = Math.cos(yaw) * 6;
    step(p, ["KeyW", "ShiftLeft"], yaw);
    step(p, ["KeyE", "KeyW", "ShiftLeft"], yaw);
    expect(p.tr.ride?.hook?.swinging, name).toBe(true);
    let ticks = 0;
    while (p.tr.ride && ticks < 600) {
      if (p.tr.ride.hook?.phase === "swing") swung++;
      step(p, [], yaw);
      ticks++;
      // Never through a wall, and the hands never past the rope.
      expect(clearAt(p), name).toBe(true);
      const h = p.tr.ride?.hook;
      if (h?.phase === "swing")
        expect(
          Math.hypot(p.x - a.x, p.y + handReach - a.y, p.z - a.z),
        ).toBeLessThanOrEqual(h.length + 1e-6);
    }
    expect(p.tr.ride, name).toBeNull();
    if (Math.hypot(p.x - a.land.x, p.z - a.land.z) < 0.1) landed++;
  }
  expect(swung).toBeGreaterThan(picked.length * 10);
  expect(landed).toBe(picked.length);
});

it("keeps the gadget course grapple, and lets a jump put the hook away", () => {
  const p = at(27, 0, 24),
    south = Math.PI;
  step(p, [], south);
  step(p, ["KeyE"], south);
  expect(p.state).toBe("GrappleWind");
  for (let i = 0; i < 10; i++) step(p, [], south);
  expect(p.tr.ride?.hook?.phase).toBe("wind");
  step(p, [], south, true);
  expect(p.tr.ride).toBeNull();
  // On the ground again and free to walk away.
  for (let i = 0; i < 30; i++) step(p, [], south);
  expect(p.grounded).toBe(true);
  const z = p.z;
  for (let i = 0; i < 30; i++) step(p, ["KeyW"], 0);
  expect(p.z).toBeGreaterThan(z + 0.5);
  // The key again in the throw puts it away too.
  step(p, [], south);
  const q = at(27, 0, 24);
  step(q, [], south);
  step(q, ["KeyE"], south);
  for (let i = 0; i < windTicks() + 2; i++) step(q, [], south);
  expect(q.tr.ride?.hook?.phase).toBe("cast");
  step(q, ["KeyE"], south);
  expect(q.tr.ride).toBeNull();
});

it("times the wind-up, the turns and the throw", () => {
  const t = grappleTuning;
  expect(windTicks()).toBe(Math.round(t.wind * 60));
  expect(t.wind).toBeGreaterThanOrEqual(0.6);
  expect(t.wind).toBeLessThanOrEqual(0.8);
  expect(t.turns).toBeGreaterThanOrEqual(2);
  expect(t.turns).toBeLessThanOrEqual(3);
  // The throw takes longer the further it goes, a fifth to a third of a
  // second.
  let last = 0;
  for (let d = 0; d < 40; d += 0.5) {
    const n = castTicks(d);
    expect(n).toBeGreaterThanOrEqual(last);
    expect(n / 60).toBeGreaterThanOrEqual(0.2 - 1e-9);
    expect(n / 60).toBeLessThanOrEqual(0.35 + 1e-9);
    last = n;
  }
  expect(castTicks(4)).toBeLessThan(castTicks(18));
  // The hook turns faster as the wind-up goes on, and the turns are
  // counted as it comes round.
  expect(spinAngle(0)).toBe(0);
  expect(spinAngle(1)).toBeCloseTo(2 * Math.PI * t.turns);
  const p = { ...at(0, 0, 0), vx: 0, vz: 0 };
  const h: Hook = startHook(p, anchors[0]);
  const counts: number[] = [],
    progress: number[] = [];
  let gap = Infinity;
  for (h.tick = 0; h.tick <= h.wind + h.cast; h.tick++) {
    h.phase = h.tick < h.wind ? "wind" : "cast";
    counts.push(turnsMade(h));
    progress.push(windProgress(h));
    if (h.tick > 0 && h.tick < h.wind) {
      const a = spinAngle(h.tick / h.wind) - spinAngle((h.tick - 1) / h.wind);
      expect(a).toBeGreaterThan(0);
      if (h.tick > 2) expect(a).toBeGreaterThanOrEqual(gap - 1e-9);
      gap = a;
    }
  }
  expect(Math.max(...counts.slice(0, h.wind))).toBe(Math.floor(t.turns));
  for (let i = 1; i < progress.length; i++)
    expect(progress[i]).toBeGreaterThanOrEqual(progress[i - 1]);
  expect(progress[0]).toBe(0);
  expect(progress[h.wind]).toBeCloseTo(0.7);
  expect(progress.at(-1)).toBeCloseTo(1);
  // The hook circles the hand on its half metre of rope, then flies out to
  // the anchor along an arc above the straight line.
  const hand = { x: 1, y: 1.4, z: 2 };
  h.phase = "wind";
  for (h.tick = 0; h.tick < h.wind; h.tick += 5) {
    const k = hookPoint(h, hand, 0.3);
    expect(Math.hypot(k.x - hand.x, k.y - hand.y, k.z - hand.z)).toBeCloseTo(
      Math.hypot(t.spin, 0.08),
    );
  }
  h.phase = "cast";
  h.tick = h.wind;
  const start = hookPoint(h, hand, 0.3);
  expect(Math.hypot(start.x - hand.x, start.y - hand.y, start.z - hand.z)).toBe(
    0,
  );
  h.tick = h.wind + Math.round(h.cast / 2);
  const mid = hookPoint(h, hand, 0.3),
    a = anchors[0];
  const k = (mid.x - hand.x) / (a.x - hand.x);
  expect(mid.y).toBeGreaterThan(hand.y + (a.y - hand.y) * k);
  h.tick = h.wind + h.cast;
  const end = hookPoint(h, hand, 0.3);
  expect(Math.hypot(end.x - a.x, end.y - a.y, end.z - a.z)).toBeLessThan(1e-9);
  // The state plays its own clip.
  expect(baseClip({ state: "GrappleWind", speed: 0 })).toBe("grappleWind");
  expect(clips.grappleWind).toBeDefined();
});

it("reels the pendulum in, the hands never past the rope", () => {
  const anchor = { x: 0, y: 12, z: 0 },
    least = 0.7;
  for (const [x, vz] of [
    [-8, 6],
    [-5, 9],
    [-10, 3],
    [-3, 0],
  ]) {
    let at = { x, y: 1.93, z: 0 },
      v = { x: vz, y: 0, z: 0 },
      length = Math.hypot(x, 12 - 1.93),
      lowest = Infinity,
      passed = false;
    const first = length;
    for (let i = 0; i < 60 * 4; i++) {
      const s = swingStep(at, v, length, anchor, least);
      expect(s.length).toBeLessThanOrEqual(length);
      expect(s.length).toBeGreaterThanOrEqual(least);
      expect(
        Math.hypot(s.at.x - anchor.x, s.at.y - anchor.y, s.at.z - anchor.z),
      ).toBeLessThanOrEqual(s.length + 1e-9);
      at = s.at;
      v = s.v;
      length = s.length;
      lowest = Math.min(lowest, at.y);
      if (at.x > 0) passed = true;
    }
    // Fully reeled in, in about the time the reel takes, hanging under the
    // anchor; on a run the swing carries past it.
    expect(length).toBe(least);
    expect((first - least) / grappleTuning.reel).toBeLessThan(4);
    expect(lowest).toBeGreaterThan(-3);
    if (vz >= 6) expect(passed).toBe(true);
  }
});

it("glints each anchor in turn, brighter in range", () => {
  const n = anchors.length;
  for (let time = 0; time < 30; time += 0.25) {
    const lit = anchors.filter(
      (_, i) => glint(i, time, 40, false).strength > 0.05,
    );
    expect(lit.length).toBeLessThan(n * 0.3);
  }
  for (let i = 0; i < n; i++) {
    let flashes = 0,
      near = 0,
      was = false;
    for (let time = 0; time < 14; time += 1 / 30) {
      const g = glint(i, time, 40, false),
        h = glint(i, time, 10, true);
      expect(g.strength).toBeLessThanOrEqual(1);
      if (g.strength > 0.2 && !was) flashes++;
      was = g.strength > 0.2;
      near = Math.max(near, h.strength);
      if (h.strength)
        expect(h.size).toBeGreaterThan(glint(i, time, 10, false).size);
    }
    expect(flashes).toBeGreaterThanOrEqual(2);
    expect(near).toBeGreaterThan(0.95);
    expect(glint(i, 0.2, 200, false).strength).toBe(0);
  }
  // The star: bright at its heart, nothing in the corners.
  const s = 32,
    star = starTexture(s);
  expect(star[((s / 2) * s + s / 2) * 4 + 3]).toBeGreaterThan(200);
  expect(star[3]).toBeLessThan(5);
});
