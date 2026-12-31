import { expect, it, vi } from "vitest";
import {
  anglerTuning,
  Anglers,
  keepClear,
  lineOf,
  openWater,
  outOfTheWay,
  rodOf,
  rods,
  spots,
  standing,
  toSpot,
  toWorld,
  type Phase,
} from "../../src/anglers";
import { river } from "../../src/nature";
import {
  bridges,
  jetties,
  onLand,
  runAt,
  waterStairs,
} from "../../src/riverside";
import { swimmable } from "../../src/riverLife";

const dt = 1 / 60;
vi.setConfig({ testTimeout: 60_000 });

it("places between eight and fourteen anglers on quays, stages and the bridge", () => {
  expect(spots.length).toBeGreaterThanOrEqual(8);
  expect(spots.length).toBeLessThanOrEqual(14);
  const places = new Set(spots.map((s) => s.place));
  expect(places).toEqual(new Set(["quay", "jetty", "bridge"]));
  // Some sit, some stand.
  expect(spots.some((s) => s.seat === "edge")).toBe(true);
  expect(spots.some((s) => s.seat === "stand" || s.seat === "lean")).toBe(true);
  // Never two on top of each other.
  for (const a of spots)
    for (const b of spots)
      if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(4);
});

it("sits each on solid ground at the water's edge, facing the water", () => {
  for (const s of spots) {
    // On the surface they are drawn on, the basket too.
    expect(standing(s.x, s.z)).toBeCloseTo(s.y, 5);
    expect(standing(s.basket.x, s.basket.z)).toBeCloseTo(s.y, 5);
    // A step or two forward is over open water (or the parapet, then the
    // water), well within reach of the edge.
    const ahead = toWorld(s, 0, 0, 1.2);
    if (s.place === "bridge") {
      const out = toWorld(s, 0, 0, 3.6);
      expect(swimmable(out.x, out.z)).toBeDefined();
    } else {
      expect(standing(ahead.x, ahead.z)).toBeUndefined();
      expect(swimmable(ahead.x + 0, ahead.z)).toBeDefined();
    }
    // The way they face is out from the bank.
    if (s.place !== "bridge") {
      const r = runAt(s.x);
      const into = Math.cos(s.yaw);
      expect(s.z > (r.north + r.south) / 2 ? into < 0 : into > 0).toBe(true);
    }
  }
});

it("keeps them off the water stairs, off the walkers' ground and off the bridges' ends", () => {
  for (const s of spots) {
    expect(outOfTheWay(s)).toBe(true);
    for (const w of waterStairs) {
      const a = w.dir > 0 ? w.x : w.x - 6,
        b = w.dir > 0 ? w.x + 6 : w.x;
      const r = runAt(w.x),
        z = w.bank === "north" ? r.north : r.south;
      if (Math.abs(s.z - z) < 3) expect(s.x < a - 1 || s.x > b + 1).toBe(true);
    }
    if (s.place === "quay") {
      expect(onLand(s.x, s.z)).toBe(true);
      for (const b of bridges)
        expect(Math.abs(s.x - b.x)).toBeGreaterThan(b.half + 3);
    }
  }
});

it("casts only onto open water, clear of piers, stages, stairs and boats", () => {
  const set = new Anglers(7);
  const landings: { x: number; z: number }[] = [];
  for (const s of spots) {
    expect(openWater(s.cast.x, s.cast.z)).toBe(true);
    // Not on the stage they sit on.
    for (const j of jetties)
      expect(
        s.cast.x > j.x0 &&
          s.cast.x < j.x1 &&
          s.cast.z > j.z0 &&
          s.cast.z < j.z1,
      ).toBe(false);
  }
  for (let i = 0; i < 60 * 300; i++) {
    set.step(dt);
    for (const a of set.list)
      if (a.phase === "wait" || a.phase === "bite") {
        expect(openWater(a.float.x, a.float.z)).toBe(true);
        expect(
          Math.hypot(a.float.x - a.landed.x, a.float.z - a.landed.z),
        ).toBeLessThanOrEqual(anglerTuning.tether + 1e-6);
        if (a.t < dt * 1.5) landings.push({ ...a.float });
      }
  }
  expect(landings.length).toBeGreaterThan(spots.length);
});

it("drifts a float downstream on the current", () => {
  const set = new Anglers(3);
  const a = set.list[1];
  a.phase = "wait";
  a.t = 0;
  a.dur = 100;
  a.biting = false;
  const x0 = a.float.x;
  for (let i = 0; i < 60 * 3; i++) set.step(dt);
  // The river runs east to west.
  expect(a.float.x).toBeLessThan(x0 - 0.05);
});

it("goes round the loop: cast, wait, bite, strike, reel, land, bait", () => {
  const set = new Anglers(11);
  const seen = new Set<string>();
  const order: Record<string, Phase[]> = {};
  for (const a of set.list) order[a.id] = [a.phase];
  for (let i = 0; i < 60 * 600; i++) {
    set.step(dt);
    for (const a of set.list) {
      const o = order[a.id];
      if (o[o.length - 1] !== a.phase) {
        seen.add(o[o.length - 1] + ">" + a.phase);
        o.push(a.phase);
      }
    }
  }
  // Only these steps follow one another.
  const allowed = new Set([
    "cast>wait",
    "wait>bite",
    "wait>reel",
    "bite>strike",
    "strike>reel",
    "reel>land",
    "reel>bait",
    "land>bait",
    "bait>cast",
  ]);
  for (const s of seen) expect(allowed.has(s)).toBe(true);
  for (const s of allowed) expect(seen.has(s)).toBe(true);
  // Fish are caught, though not every time; in ten minutes every angler
  // lands a few.
  const caught = set.list.map((a) => a.caught);
  expect(Math.min(...caught)).toBeGreaterThanOrEqual(2);
  expect(Math.max(...caught)).toBeLessThanOrEqual(25);
});

it("times each phase within its limits", () => {
  const set = new Anglers(5);
  const T = anglerTuning;
  for (let i = 0; i < 60 * 240; i++) {
    set.step(dt);
    for (const a of set.list) {
      const range: Record<Phase, readonly [number, number]> = {
        cast: [T.cast, T.cast],
        wait: T.wait,
        bite: T.bite,
        strike: [T.strike, T.strike],
        reel: a.hooked ? T.reel : [T.miss, T.miss],
        land: [T.land, T.land],
        bait: T.bait,
      };
      const [lo, hi] = range[a.phase];
      expect(a.dur).toBeGreaterThanOrEqual(lo - 1e-9);
      expect(a.dur).toBeLessThanOrEqual(hi + 1e-9);
      expect(a.t).toBeLessThan(a.dur + dt * 3);
    }
  }
});

it("is deterministic for a seed", () => {
  const a = new Anglers(42),
    b = new Anglers(42),
    c = new Anglers(43);
  for (let i = 0; i < 60 * 120; i++) {
    a.step(dt);
    b.step(dt);
    c.step(dt);
  }
  const state = (s: Anglers) =>
    JSON.stringify(
      s.list.map((x) => [x.phase, x.t, x.float, x.caught, x.seed, x.glance]),
    );
  expect(state(a)).toBe(state(b));
  expect(state(a)).not.toBe(state(c));
});

it("brings a bite on sooner with fish about the float", () => {
  const time = (fishy: boolean) => {
    const set = new Anglers(9);
    const a = set.list[0];
    a.phase = "wait";
    a.t = 0;
    a.dur = 12;
    a.biting = true;
    const life = {
      schools: [{ fish: fishy ? [{ x: a.float.x + 1, z: a.float.z }] : [] }],
    };
    for (let i = 1; i < 60 * 20; i++) {
      set.step(dt, undefined, life);
      if (a.phase !== "wait") return i * dt;
    }
    return Infinity;
  };
  expect(time(true)).toBeLessThan(time(false) * 0.6);
});

it("keeps the rod's butt in the hands and the line's end on the water while waiting", () => {
  const set = new Anglers(2);
  for (let i = 0; i < 60 * 120; i++) {
    set.step(dt);
    if (i % 20) continue;
    for (const a of set.list) {
      const line = lineOf(a, set.time),
        rod = rodOf(a, set.time, line.end);
      // A rod keeps its length as it bends.
      let l = 0;
      for (let k = 1; k < rod.points.length; k++)
        l += Math.hypot(
          rod.points[k].x - rod.points[k - 1].x,
          rod.points[k].y - rod.points[k - 1].y,
          rod.points[k].z - rod.points[k - 1].z,
        );
      expect(l).toBeCloseTo(rods[a.spot.seat].length, 6);
      // The butt stays by the body.
      const [bx, by, bz] = toSpot(a.spot, rod.butt);
      expect(Math.hypot(bx, bz)).toBeLessThan(0.4);
      expect(by).toBeGreaterThan(0.2);
      // The tip is out over the water and above it.
      expect(rod.tip.y).toBeGreaterThan(river.level + 0.5);
      if (a.phase === "wait") {
        expect(line.end.y).toBeGreaterThan(river.level - 0.05);
        expect(line.end.y).toBeLessThan(river.level + 0.05);
        expect(swimmable(line.end.x, line.end.z)).toBeDefined();
      }
      // A fish is under the water while played, out of it once landed.
      if (line.fishState === "water")
        expect(line.fish!.y).toBeLessThan(river.level);
      if (line.fishState === "held")
        expect(line.fish!.y).toBeGreaterThan(a.spot.y);
    }
  }
});

it("bends the rod more under a hooked fish than while waiting", () => {
  const set = new Anglers(4);
  let waiting = 0,
    playing = 0;
  for (let i = 0; i < 60 * 300; i++) {
    set.step(dt);
    for (const a of set.list) {
      const line = lineOf(a, set.time),
        rod = rodOf(a, set.time, line.end),
        sag = Math.hypot(
          rod.tip.x - rod.straight.x,
          rod.tip.y - rod.straight.y,
          rod.tip.z - rod.straight.z,
        );
      if (a.phase === "wait") waiting = Math.max(waiting, sag);
      if (a.phase === "reel" && a.hooked) playing = Math.max(playing, sag);
    }
  }
  expect(playing).toBeGreaterThan(waiting * 3);
  expect(playing).toBeGreaterThan(0.4);
});

it("keeps the player out of where an angler sits", () => {
  const s = spots[0];
  const body = { x: s.x + 0.1, y: s.y, z: s.z, vx: -1, vz: 0 };
  expect(keepClear(s, body)).toBe(true);
  expect(Math.hypot(body.x - s.x, body.z - s.z)).toBeGreaterThanOrEqual(
    anglerTuning.body + 0.32 - 1e-6,
  );
  expect(body.vx).toBeGreaterThanOrEqual(-1e-9);
  // Far above (on a roof) or below (swimming), no.
  const above = { x: s.x, y: s.y + 3, z: s.z, vx: 0, vz: 0 };
  expect(keepClear(s, above)).toBe(false);
});
