import {
  beyond,
  girthOf,
  river,
  riverDistance,
  slight,
  smooth,
  stretchOf,
  treesAbout,
  trunkAt,
  type Tree,
} from "./nature";
import type { Threat } from "./birds";
import type { Bough } from "./treeModels";
import { rockTop } from "./rocks";
import { sheer, terrainAt } from "./terrain";
import { random } from "./treeModels";

// Squirrels: on the ground about a tree, up its stem, along its boughs and
// over to the next one. Pure arithmetic, so it can be tested without a
// renderer; src/squirrelVisuals.ts draws them. Looks only: nothing in the
// game is changed by them, and nothing can hit them.
//
// They go in bounds with stops between, at up to some five metres a second,
// climb head first both up and down, leap a couple of metres from tree to
// tree, sit up to eat and look round, and when someone comes near make for a
// tree, keep its stem between themselves and whoever it is, and freeze
// (Wildlife Online, "Squirrels: behaviour").

export type Vec = [number, number, number];
const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => {
  const l = long(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const turn = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

// ---- What they run on ----
// A tree's stem and boughs where they stand in the world, each a line of
// points with how far along each is and how thick it is there.
export type Way = { at: Vec[]; r: number[]; along: number[]; total: number };
export type Stem = { tree: Tree; ways: Way[] };
export type BoughsOf = (t: Tree) => Bough[] | undefined;
const way = (points: { at: Vec; r: number }[]): Way => {
  const along = [0];
  for (let i = 1; i < points.length; i++)
    along.push(along[i - 1] + long(sub(points[i].at, points[i - 1].at)));
  return {
    at: points.map((p) => p.at),
    r: points.map((p) => p.r),
    along,
    total: along[along.length - 1],
  };
};
// Where `s` metres along a way is: the point, the way it goes and its radius.
export function onWay(w: Way, s: number) {
  let i = 0;
  while (i < w.at.length - 2 && w.along[i + 1] < s) i++;
  const span = w.along[i + 1] - w.along[i] || 1,
    k = clamp((s - w.along[i]) / span, 0, 1),
    d = sub(w.at[i + 1], w.at[i]);
  return {
    at: add(w.at[i], d, k),
    way: unit(d),
    r: w.r[i] + (w.r[i + 1] - w.r[i]) * k,
  };
}
export function stemOf(tree: Tree, boughs: Bough[]): Stem | undefined {
  const c = Math.cos(tree.turn) * tree.scale,
    s = Math.sin(tree.turn) * tree.scale,
    tall = tree.scale * stretchOf(tree);
  const ways = boughs.map((b) =>
    way(
      b.map(([x, y, z, r]) => ({
        at: [
          tree.x + x * c + z * s,
          tree.y - 0.1 + y * tall,
          tree.z - x * s + z * c,
        ] as Vec,
        r: r * tree.scale,
      })),
    ),
  );
  return ways[0]?.at.length > 2 && ways[0].total > 3
    ? { tree, ways }
    : undefined;
}

// ---- Where one is ----
export type Place =
  | { on: "ground"; x: number; z: number; yaw: number }
  // `s` metres up the stem, at an angle round it, facing `aim`: 0 up, a half
  // turn down.
  | { on: "stem"; stem: Stem; s: number; a: number; aim: number }
  // Along the top of a bough, facing out or back.
  | { on: "bough"; stem: Stem; b: number; s: number; out: 1 | -1 }
  | { on: "air"; from: Vec; to: Place; t: number; time: number };
// The ground, a boulder or a log.
const footing = (x: number, z: number) =>
  Math.max(terrainAt(x, z), rockTop(x, z) ?? -Infinity);
// How a place holds its body: where its feet are, which way is up for it and
// which way it faces.
export type Held = { at: Vec; up: Vec; ahead: Vec };
export function held(p: Place): Held {
  if (p.on === "ground") {
    const y = footing(p.x, p.z),
      e = 0.35,
      gx = (footing(p.x + e, p.z) - footing(p.x - e, p.z)) / (2 * e),
      gz = (footing(p.x, p.z + e) - footing(p.x, p.z - e)) / (2 * e),
      level = Number.isFinite(gx) && Number.isFinite(gz),
      up = level ? unit([-gx, 1, -gz]) : ([0, 1, 0] as Vec),
      f: Vec = [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
    return { at: [p.x, y, p.z], up, ahead: unit(add(f, up, -dot(f, up))) };
  }
  if (p.on === "stem") {
    const { at, way, r } = onWay(p.stem.ways[0], p.s),
      side: Vec = [Math.sin(p.a), 0, Math.cos(p.a)],
      up = unit(add(side, way, -dot(side, way))),
      // Round it, the way the angle grows.
      round: Vec = [
        way[1] * up[2] - way[2] * up[1],
        way[2] * up[0] - way[0] * up[2],
        way[0] * up[1] - way[1] * up[0],
      ];
    return {
      at: add(at, up, r),
      up,
      ahead: unit(
        add(
          [
            way[0] * Math.cos(p.aim),
            way[1] * Math.cos(p.aim),
            way[2] * Math.cos(p.aim),
          ],
          round,
          Math.sin(p.aim),
        ),
      ),
    };
  }
  if (p.on === "bough") {
    const { at, way, r } = onWay(p.stem.ways[p.b], p.s),
      up = unit(add([0, 1, 0], way, -way[1])),
      // A bough that goes nearly straight up is held on its outer side.
      out = unit([at[0] - p.stem.tree.x, 0, at[2] - p.stem.tree.z]),
      over = Math.abs(way[1]) > 0.85 ? unit(add(out, way, -dot(out, way))) : up;
    return {
      at: add(at, over, r),
      up: over,
      ahead: [way[0] * p.out, way[1] * p.out, way[2] * p.out],
    };
  }
  const to = held(p.to),
    k = clamp(p.t / p.time, 0, 1),
    d = sub(to.at, p.from),
    flat = Math.hypot(d[0], d[2]),
    // Thrown: as high in the middle as the time asks.
    rise = 0.5 * 9.8 * p.time * p.time * k * (1 - k),
    f = unit([d[0], d[1] + 4.9 * p.time * p.time * (1 - 2 * k), d[2]]),
    side: Vec = flat > 0.01 ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0];
  return {
    at: [p.from[0] + d[0] * k, p.from[1] + d[1] * k + rise, p.from[2] + d[2] * k],
    up: unit([
      f[1] * side[2] - f[2] * side[1],
      f[2] * side[0] - f[0] * side[2],
      f[0] * side[1] - f[1] * side[0],
    ]),
    ahead: f,
  };
}

// ---- What one is doing ----
export type Doing = "look" | "sit" | "eat" | "dig" | "freeze";
type Step =
  | { do: "run"; x: number; z: number; pace: number }
  | { do: "mount"; stem: Stem }
  | { do: "climb"; s: number; pace: number; a?: number }
  | { do: "down" }
  | { do: "onto"; b: number }
  | { do: "along"; s: number; pace: number }
  | { do: "back" }
  | { do: "leap"; stem: Stem; b: number; s: number }
  | { do: "wait"; time: number; as: Doing };
export type Squirrel = {
  id: number;
  place: Place;
  // Eased after its place, so that it flows from one hold to another.
  pose: Held;
  plan: Step[];
  doing: Doing | "go";
  // Metres a second, eased, and where in its bound it is.
  pace: number;
  gait: number;
  // 0 on all fours, 1 sat up; 1 with its nose down; how hard its tail flicks.
  sat: number;
  nose: number;
  flick: number;
  // Seconds of alarm left, who from, and whether it has got to its hiding
  // place.
  alarm: number;
  from: { x: number; z: number };
  // What it is stopped by: bounds come in bursts.
  burst: number;
  size: number;
  seed: number;
  // One that chases it, or the one it chases, and where it has been.
  chase?: Squirrel;
  trail: Place[];
};
export type Woods = {
  boughs: BoughsOf;
  // Whether a place can be seen, for coming and going out of sight.
  sees: (x: number, y: number, z: number) => boolean;
};
// How near someone who walks may come before one runs.
export const shy = 9;
const near = 11,
  lost = 52;
export class Squirrels {
  list: Squirrel[] = [];
  private roll = random(1789);
  private stems = new Map<Tree, Stem | null>();
  private ids = 0;
  private wait = 0;
  constructor(readonly woods: Woods) {}
  stem(t: Tree) {
    let s = this.stems.get(t);
    if (s === undefined) {
      const b = slight(t.kind) ? undefined : this.woods.boughs(t);
      // Not grown yet: asked again later.
      if (!b && !slight(t.kind)) return;
      s = (b && stemOf(t, b)) || null;
      if (this.stems.size > 160) this.stems.clear();
      this.stems.set(t, s);
    }
    return s ?? undefined;
  }
  // The trees about a point that can be climbed, nearest first.
  private trees(x: number, z: number, reach: number) {
    const out: { t: Tree; d: number }[] = [];
    treesAbout(x, z, reach, (t) => {
      const d = Math.hypot(t.x - x, t.z - z);
      if (!slight(t.kind) && d < reach) out.push({ t, d });
    });
    return out.sort((a, b) => a.d - b.d);
  }
  private good(x: number, z: number) {
    return (
      beyond(x, z) > 4 &&
      terrainAt(x, z) > -Infinity &&
      !sheer(x, z) &&
      riverDistance(x, z) > river.half + 1.5 &&
      !trunkAt(x, z, 0.12)
    );
  }
  // One more, somewhere in the ring round the eye, unseen unless `anywhere`.
  private come(eye: { x: number; z: number }, anywhere: boolean) {
    for (let i = 0; i < 8; i++) {
      const a = this.roll() * Math.PI * 2,
        d = 10 + 26 * Math.sqrt(this.roll()),
        x = eye.x + Math.sin(a) * d,
        z = eye.z + Math.cos(a) * d;
      if (!this.good(x, z)) continue;
      if (!anywhere && d < 34 && this.woods.sees(x, terrainAt(x, z) + 0.5, z))
        continue;
      const home = this.trees(x, z, 7)[0];
      if (!home || !this.stem(home.t)) continue;
      const place: Place = { on: "ground", x, z, yaw: this.roll() * 6.28 };
      const q: Squirrel = {
        id: this.ids++,
        place,
        pose: held(place),
        plan: [],
        doing: "look",
        pace: 0,
        gait: 0,
        sat: 0,
        nose: 0,
        flick: 0,
        alarm: 0,
        from: { x: 0, z: 0 },
        burst: 1,
        size: 0.92 + 0.18 * this.roll(),
        seed: this.roll(),
        trail: [],
      };
      this.list.push(q);
      return q;
    }
  }
  step(
    seconds: number,
    eye: { x: number; y: number; z: number },
    threats: Threat[],
    sky: { night: number; rain: number },
    most: number,
  ) {
    const dt = Math.min(0.05, seconds);
    // Asleep in their nests after dark, and fewer out in the rain.
    const want = sky.night > 0.65 ? 0 : Math.round(most * (1 - 0.6 * sky.rain));
    this.list = this.list.filter((q) => {
      const [x, y, z] = q.pose.at,
        d = Math.hypot(x - eye.x, z - eye.z);
      if (d > lost * 2) return false;
      return !(
        (d > lost || this.list.length > want) &&
        !this.woods.sees(x, y, z)
      );
    });
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.4;
      // Come upon at the start, or after a jump across the map.
      const fresh = !this.list.length;
      for (let i = this.list.length; i < (fresh ? want : Math.min(want, this.list.length + 1)); i++)
        this.come(eye, fresh);
    }
    if (dt <= 0) return;
    for (const q of this.list) this.one(q, dt, threats);
  }
  private one(q: Squirrel, dt: number, threats: Threat[]) {
    // ---- Fright ----
    const [x, y, z] = q.pose.at;
    let worst: Threat | undefined,
      by = 1;
    for (const t of threats) {
      const d = Math.hypot(t.x - x, (t.y - y) * 0.5, t.z - z),
        k = d / (shy * t.loud + 1.5);
      if (k < by) {
        by = k;
        worst = t;
      }
    }
    if (worst) {
      q.from = { x: worst.x, z: worst.z };
      if (q.alarm <= 0) this.flee(q);
      q.alarm = 5 + 5 * q.seed;
    } else if (q.alarm > 0) {
      q.alarm -= dt;
      if (q.alarm <= 0) q.plan = [{ do: "wait", time: 0.6, as: "look" }];
    }
    if (q.chase) {
      this.chased(q, dt);
      return;
    }
    if (q.alarm > 0 && q.place.on === "stem") {
      // Round the stem as whoever it is goes round it, and up if they come
      // right to it.
      const p = q.place,
        hide = Math.atan2(p.stem.tree.x - q.from.x, p.stem.tree.z - q.from.z),
        off = turn(p.a, hide);
      if (Math.abs(off) > 0.25)
        p.a += Math.sign(off) * Math.min(Math.abs(off), dt * 5.5);
      const close = Math.hypot(p.stem.tree.x - q.from.x, p.stem.tree.z - q.from.z);
      if (!q.plan.length && close < 3.2 && p.s < 8)
        q.plan.push({ do: "climb", s: Math.min(p.stem.ways[0].total - 1, p.s + 4), pace: 3.4 });
    }
    if (!q.plan.length) this.think(q);
    this.go(q, dt);
    this.ease(q, dt);
    // Left behind for one that chases it.
    if (this.list.some((o) => o.chase === q)) {
      q.trail.push({ ...q.place });
      if (q.trail.length > 400) q.trail.shift();
    }
  }
  // Away up a tree, one the other way from what frightened it if there is.
  private flee(q: Squirrel) {
    q.plan = [];
    q.burst = 9;
    if (q.chase) q.chase = undefined;
    for (const o of this.list) if (o.chase === q) o.chase = undefined;
    const p = q.place;
    if (p.on === "ground") {
      let best: Stem | undefined,
        least = Infinity;
      for (const { t, d } of this.trees(p.x, p.z, 14)) {
        const s = this.stem(t);
        if (!s) continue;
        const threat = Math.hypot(t.x - q.from.x, t.z - q.from.z),
          score = d - 0.55 * Math.min(12, threat) + (threat < 3 ? 14 : 0);
        if (score < least) {
          least = score;
          best = s;
        }
      }
      if (best)
        q.plan = [
          { do: "run", x: best.tree.x, z: best.tree.z, pace: 5.2 },
          { do: "mount", stem: best },
          { do: "climb", s: 2.6 + 2.8 * this.roll(), pace: 3.6 },
          { do: "wait", time: 6, as: "freeze" },
        ];
      else {
        const a = Math.atan2(p.x - q.from.x, p.z - q.from.z);
        q.plan = [
          { do: "run", x: p.x + Math.sin(a) * 12, z: p.z + Math.cos(a) * 12, pace: 5 },
        ];
      }
    } else if (p.on === "stem")
      q.plan = [
        { do: "climb", s: Math.max(p.s + 0.8, 3.4), pace: 3.4 },
        { do: "wait", time: 6, as: "freeze" },
      ];
    else q.plan = [{ do: "wait", time: 4, as: "freeze" }];
  }
  // What to do next, by where it is.
  private think(q: Squirrel) {
    const r = this.roll(),
      p = q.place;
    if (q.alarm > 0) {
      q.plan = [{ do: "wait", time: 2, as: "freeze" }];
      return;
    }
    q.burst = 0.4 + this.roll();
    if (p.on === "ground") {
      // Two that meet may chase each other up and round a tree.
      const mate =
        r < 0.12 &&
        this.list.find(
          (o) =>
            o !== q &&
            !o.chase &&
            o.alarm <= 0 &&
            o.place.on === "ground" &&
            !this.list.some((c) => c.chase === o || c.chase === q) &&
            Math.hypot(o.pose.at[0] - p.x, o.pose.at[2] - p.z) < 16,
        );
      if (mate) {
        this.pursue(q, mate);
        return;
      }
      const home = this.trees(p.x, p.z, near)[0],
        stem = home && this.stem(home.t);
      if (r > 0.72 && stem) {
        q.plan = this.climbUp(stem);
        return;
      }
      const middle = home?.t ?? { x: p.x, z: p.z };
      for (let i = 0; i < 6; i++) {
        const a = this.roll() * Math.PI * 2,
          d = 1.2 + 5 * this.roll(),
          x = middle.x + Math.sin(a) * d,
          z = middle.z + Math.cos(a) * d;
        if (!this.good(x, z)) continue;
        q.plan = [{ do: "run", x, z, pace: 1.7 + 1.6 * this.roll() }];
        break;
      }
      const as: Doing = r < 0.3 ? "dig" : r < 0.55 ? "eat" : "sit";
      q.plan.push({ do: "wait", time: 1.5 + 5 * this.roll(), as });
      return;
    }
    if (p.on === "stem") {
      q.plan = r < 0.5 && p.s < 7 ? [{ do: "down" }] : this.outOn(p.stem, p.s);
      return;
    }
    if (p.on === "bough") {
      const over = r < 0.65 && this.across(p.stem, p.b);
      if (over) {
        q.plan = [
          { do: "along", s: over.from, pace: 2.4 },
          { do: "wait", time: 0.35 + 0.5 * this.roll(), as: "look" },
          { do: "leap", stem: over.stem, b: over.b, s: over.s },
          { do: "wait", time: 0.3 + this.roll(), as: "look" },
        ];
        if (r < 0.4)
          q.plan.push({ do: "back" }, { do: "wait", time: 0.4, as: "look" });
        return;
      }
      q.plan = [
        { do: "wait", time: 1 + 4 * this.roll(), as: r < 0.8 ? "eat" : "sit" },
        { do: "back" },
        ...(this.roll() < 0.6
          ? ([
              { do: "climb", s: 1.2, pace: 2.6, a: this.roll() * 6.28 },
              { do: "wait", time: 0.7, as: "look" },
              { do: "down" },
            ] as Step[])
          : this.outOn(p.stem, p.s)),
      ];
    }
  }
  private climbUp(stem: Stem): Step[] {
    const { x, z } = stem.tree;
    return [
      { do: "run", x, z, pace: 3 },
      { do: "mount", stem },
      { do: "climb", s: 1.4 + 1.4 * this.roll(), pace: 2.6 },
      { do: "wait", time: 0.5 + this.roll(), as: "look" },
      ...this.outOn(stem, 2),
    ];
  }
  // Up or down to a bough and out along it.
  private outOn(stem: Stem, s: number): Step[] {
    const b = this.pick(stem, s);
    if (!b)
      return [
        { do: "climb", s: Math.min(stem.ways[0].total * 0.7, 6), pace: 2.4, a: this.roll() * 6.28 },
        { do: "wait", time: 1 + 2 * this.roll(), as: "look" },
        { do: "down" },
      ];
    return [
      { do: "climb", s: this.fork(stem, b), pace: 2.9, a: this.bearing(stem, b) },
      { do: "onto", b },
      { do: "along", s: stem.ways[b].total * (0.45 + 0.5 * this.roll()), pace: 2 },
      { do: "wait", time: 1.5 + 3 * this.roll(), as: "sit" },
    ];
  }
  // The lower boughs are the ones that can be seen from the ground.
  private pick(stem: Stem, _s: number) {
    const n = stem.ways.length - 1;
    if (n < 1) return 0;
    return 1 + Math.floor(n * this.roll() ** 1.8);
  }
  // How far up the stem a bough leaves it, and which way it goes.
  private fork(stem: Stem, b: number) {
    const w = stem.ways[0],
      at = stem.ways[b].at[0];
    let best = 0,
      least = Infinity;
    w.at.forEach((p, i) => {
      const d = long(sub(p, at));
      if (d < least) {
        least = d;
        best = w.along[i];
      }
    });
    return best;
  }
  private bearing(stem: Stem, b: number) {
    const w = stem.ways[b],
      end = w.at[Math.min(2, w.at.length - 1)],
      at = w.at[0];
    return Math.atan2(end[0] - at[0], end[2] - at[2]);
  }
  // A leap to another tree from somewhere on this bough, if one is near
  // enough: a couple of metres over, and not much up.
  private across(stem: Stem, b: number) {
    const w = stem.ways[b],
      found: { from: number; stem: Stem; b: number; s: number }[] = [];
    for (const { t } of this.trees(stem.tree.x, stem.tree.z, 11)) {
      if (t === stem.tree) continue;
      const other = this.stem(t);
      if (!other) continue;
      for (let k = 1; k < other.ways.length; k++) {
        const o = other.ways[k];
        for (let i = 1; i < o.at.length; i++)
          for (let j = 1; j < w.at.length; j++) {
            const d = sub(o.at[i], w.at[j]);
            if (d[1] < 0.5 && d[1] > -2.6 && Math.hypot(d[0], d[2]) < 2.7) {
              found.push({ from: w.along[j], stem: other, b: k, s: o.along[i] });
              i = o.at.length;
              break;
            }
          }
      }
      if (found.length > 5) break;
    }
    return found[Math.floor(this.roll() * found.length)];
  }
  // One after the other: a dash to it, and then wherever it goes, a moment
  // behind.
  private pursue(q: Squirrel, mate: Squirrel) {
    const stem = this.trees(mate.pose.at[0], mate.pose.at[2], near)
      .map(({ t }) => this.stem(t))
      .find((s) => s);
    if (!stem) return;
    q.chase = mate;
    q.plan = [];
    q.trail = [];
    mate.trail = [];
    mate.burst = 9;
    const round = this.roll() * 6.28,
      top = Math.min(stem.ways[0].total * 0.6, 6);
    mate.plan = [
      { do: "wait", time: 0.7, as: "look" },
      { do: "run", x: stem.tree.x, z: stem.tree.z, pace: 4.2 },
      { do: "mount", stem },
      // Round and round as it goes up, and down again.
      { do: "climb", s: top, pace: 2.6, a: round + 9.5 },
      { do: "climb", s: 1.1, pace: 2.6, a: round },
      { do: "climb", s: top * 0.8, pace: 2.6, a: round + 7.5 },
      { do: "climb", s: 0.5, pace: 2.6, a: round + 1 },
      { do: "down" },
      { do: "wait", time: 1, as: "look" },
    ];
  }
  private chased(q: Squirrel, dt: number) {
    const m = q.chase!,
      behind = 0.42;
    if (!this.list.includes(m) || m.chase || !m.plan.length) {
      q.chase = undefined;
      q.plan = [];
      if (q.place.on === "air") q.place = q.place.to;
      return;
    }
    const far = long(sub(m.pose.at, q.pose.at)),
      old = m.trail[0];
    // Not up with it yet.
    if (!q.trail.length && far > 1.1 && q.place.on === "ground") {
      this.along(q, m.pose.at[0], m.pose.at[2], 5.2, dt);
      m.trail = m.trail.slice(-Math.round(behind / dt));
      this.ease(q, dt);
      return;
    }
    q.trail = [q.place];
    if (m.trail.length > behind / Math.max(dt, 0.004) && old) {
      m.trail.shift();
      const was = q.pose.at;
      q.place = old;
      q.doing = "go";
      this.ease(q, dt);
      const v = long(sub(q.pose.at, was)) / dt;
      q.pace += (v - q.pace) * Math.min(1, dt * 10);
      q.gait += v * dt;
    } else this.ease(q, dt);
  }
  // ---- Doing it ----
  private go(q: Squirrel, dt: number) {
    const p = q.place,
      s = q.plan[0],
      done = () => q.plan.shift();
    if (p.on === "air") {
      p.t += dt;
      if (p.t >= p.time) {
        q.place = p.to;
        if (s?.do === "leap") done();
      }
      return;
    }
    if (!s) return;
    q.doing = s.do === "wait" ? s.as : "go";
    if (s.do === "wait") {
      q.pace *= 1 - Math.min(1, dt * 14);
      if ((s.time -= dt) <= 0) done();
    } else if (s.do === "run" && p.on === "ground") {
      // In bursts, with a look round between.
      q.burst -= dt;
      if (q.burst < 0) {
        q.doing = "look";
        q.pace *= 1 - Math.min(1, dt * 14);
        if (q.burst < -0.35 - q.seed * 0.5) q.burst = 0.35 + this.roll() * 0.9;
        return;
      }
      const next = q.plan[1],
        stop = next?.do === "mount" ? girthOf(next.stem.tree) + 0.3 : 0.2;
      if (this.along(q, s.x, s.z, s.pace, dt) < stop) done();
    } else if (s.do === "mount" && p.on === "ground") {
      q.place = {
        on: "stem",
        stem: s.stem,
        s: 0.55,
        a: Math.atan2(p.x - s.stem.tree.x, p.z - s.stem.tree.z),
        aim: 0,
      };
      done();
    } else if (s.do === "climb" && p.on === "stem") {
      const up = clamp(s.s, 0.3, p.stem.ways[0].total - 0.1) - p.s,
        // Hiding decides the angle while there is somebody to hide from.
        off = s.a === undefined || q.alarm > 0 ? 0 : s.a - p.a,
        round = off * onWay(p.stem.ways[0], p.s).r * 1.4,
        far = Math.hypot(up, round);
      q.pace += (s.pace - q.pace) * Math.min(1, dt * 12);
      if (far < 0.06) {
        done();
        return;
      }
      const k = Math.min(1, (q.pace * dt) / far);
      p.s = clamp(p.s + up * k, 0.3, p.stem.ways[0].total - 0.1);
      p.a += off * k;
      p.aim += turn(p.aim, Math.atan2(round, up)) * Math.min(1, dt * 9);
      q.gait += q.pace * dt;
    } else if (s.do === "down" && p.on === "stem") {
      if (p.s > 0.7) {
        q.plan.unshift({ do: "climb", s: 0.6, pace: 2.8 });
        return;
      }
      const d = girthOf(p.stem.tree) + 0.28,
        x = p.stem.tree.x + Math.sin(p.a) * d,
        z = p.stem.tree.z + Math.cos(p.a) * d;
      q.place = { on: "ground", x, z, yaw: p.a };
      done();
    } else if (s.do === "onto" && p.on === "stem") {
      q.place = { on: "bough", stem: p.stem, b: s.b, s: 0.35, out: 1 };
      done();
    } else if (s.do === "along" && p.on === "bough") {
      const off = s.s - p.s;
      if (Math.abs(off) < 0.06) {
        done();
        return;
      }
      p.out = off > 0 ? 1 : -1;
      q.pace += (s.pace - q.pace) * Math.min(1, dt * 12);
      const m = Math.min(Math.abs(off), q.pace * dt);
      p.s += Math.sign(off) * m;
      q.gait += m;
    } else if (s.do === "back" && p.on === "bough") {
      if (p.s > 0.5) {
        q.plan.unshift({ do: "along", s: 0.4, pace: 2.2 });
        return;
      }
      q.place = {
        on: "stem",
        stem: p.stem,
        s: this.fork(p.stem, p.b),
        a: this.bearing(p.stem, p.b),
        aim: Math.PI,
      };
      done();
    } else if (s.do === "leap" && p.on === "bough") {
      const to: Place = { on: "bough", stem: s.stem, b: s.b, s: s.s, out: -1 },
        from = q.pose.at,
        d = long(sub(held(to).at, from));
      q.place = { on: "air", from: [...from], to, t: 0, time: clamp(d / 4.6, 0.25, 0.75) };
      q.pace = 4.6;
    } else {
      // Not where this can be done from: think again.
      q.plan = [];
    }
  }
  // Over the ground, round what stands in the way.
  private along(q: Squirrel, x: number, z: number, pace: number, dt: number) {
    const p = q.place;
    if (p.on !== "ground") return 0;
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz);
    let aim = Math.atan2(dx, dz);
    const look = Math.min(0.9, d - 0.1),
      hit =
        look > 0.2 &&
        trunkAt(p.x + Math.sin(aim) * look, p.z + Math.cos(aim) * look, 0.14);
    if (hit && Math.hypot(hit.x - x, hit.z - z) > 0.3) {
      const side = (hit.x - p.x) * Math.cos(aim) - (hit.z - p.z) * Math.sin(aim);
      aim += side > 0 ? -1.1 : 1.1;
    }
    p.yaw += turn(p.yaw, aim) * Math.min(1, dt * 11);
    q.pace += (pace - q.pace) * Math.min(1, dt * 12);
    const m = Math.min(d, q.pace * dt),
      nx = p.x + Math.sin(p.yaw) * m,
      nz = p.z + Math.cos(p.yaw) * m;
    if (terrainAt(nx, nz) === -Infinity || riverDistance(nx, nz) < river.half + 0.6) {
      q.plan = [];
      return d;
    }
    p.x = nx;
    p.z = nz;
    q.gait += m;
    return Math.hypot(x - nx, z - nz);
  }
  // Its body after its place, and how it holds itself.
  private ease(q: Squirrel, dt: number) {
    const to = held(q.place),
      air = q.place.on === "air",
      k = 1 - Math.exp(-dt * (air ? 40 : 20)),
      turned = 1 - Math.exp(-dt * (air ? 14 : 12)),
      a = q.pose;
    if (!Number.isFinite(to.at[1])) return;
    // Never quicker than one can run, however far it has to come round.
    const off = sub(to.at, a.at),
      far = long(off) || 1;
    a.at = add(a.at, off, Math.min(k, (7.5 * dt) / far));
    a.up = unit(add(a.up, sub(to.up, a.up), turned));
    const f = add(a.ahead, sub(to.ahead, a.ahead), turned),
      square = add(f, a.up, -dot(f, a.up));
    // Turned right about: any way round will do.
    a.ahead =
      long(square) > 0.05
        ? unit(square)
        : unit([a.up[1], a.up[2], a.up[0]]);
    const still = q.doing !== "go",
      flat = a.up[1] > 0.6,
      sit = still && flat && (q.doing === "sit" || q.doing === "eat") ? 1 : 0,
      dig = q.doing === "dig" ? 1 : 0;
    q.sat += (sit - q.sat) * Math.min(1, dt * 7);
    q.nose += (dig - q.nose) * Math.min(1, dt * 8);
    // Flicked hard while it is frightened, twitched now and then besides.
    const flick =
      q.alarm > 0 && still ? 1 : q.doing === "look" ? 0.35 : q.doing === "eat" ? 0.1 : 0;
    q.flick += (flick - q.flick) * Math.min(1, dt * 5);
    if (still && q.doing !== "look") q.pace *= 1 - smooth(0, 0.2, dt * 2);
  }
}
