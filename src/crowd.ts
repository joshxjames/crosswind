import type { Point } from "./controller";
import type { Agent, Patrol } from "./patrol";
import type { Box } from "./world";
import { landmarks } from "./district";
import { leewardLandmarks } from "./leeward";
import { crosswind, outOf, play, type Settlement } from "./realm";
import { cellKey, finish, type Navigation, type Node } from "./navigation";
import { deckAt, farBank, onLand, quarter, quayWatch } from "./riverside";
// Whether two places are on the same side of the river: across it the way
// is over a bridge, which only the long routes know.
const sameBank = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  farBank(a.x, a.z) === farBank(b.x, b.z);

// The busy city: townsfolk going about their errands, the city watch walking
// its rounds in pairs and standing its posts, and sentries on the roofs
// (src/patrol.ts `populate`). Nothing here knows the layout: where people
// stand, walk and keep watch is read at run time from the solids, the
// navigation grid and the landmarks, so the city can be rebuilt under it.
//
// Agents far from the player are simulated more cheaply (`tiers`): near
// ones see, hear and step every tick; further out they only follow their
// paths, deciding less often; furthest away they step every third tick.

export const crowdTuning = {
  // How many of each the city holds.
  townsfolk: 220,
  pairs: 6,
  sentries: 14,
  // Spacing of the lattice of places people go to, in metres.
  lattice: 3,
  // Simulation tiers by distance from the player, in metres, and the
  // ticks between decisions in each.
  near: 46,
  mid: 105,
  decide: [6, 18, 60],
  // Long routes looked up per tick at most, across everyone.
  routes: 3,
  // Walking pace range, a factor on the ordinary walk.
  pace: [0.82, 1.14] as const,
  // Ticks spent at a place: browsing a stall, standing, chatting.
  browse: [480, 1500] as const,
  stand: [240, 900] as const,
  chat: [600, 1500] as const,
  // Errand distance sought, in metres.
  errand: [8, 40] as const,
  // Chance an errand is going over to talk to someone standing about.
  meet: 0.25,
  // Townsfolk who carry something, as a share of all of them.
  carry: 0.22,
  // A roof sentry's sight against a guard's on the ground, and the reach
  // of its bow against an archer's.
  roofSight: 1.6,
  roofRange: 1.7,
};
// The West Arcade is being made into shops (src/interiors.ts): nobody is
// placed there, though people may walk through.
const arcade = { x0: -100, x1: -30, z0: -28, z1: 28 };
// The landmarks of the town being played in.
const marks = () =>
  play.town === crosswind ? landmarks : (leewardLandmarks as typeof landmarks);
// How many live in a town the size of Leeward, against Crosswind's.
export const leewardCrowd = { townsfolk: 120, pairs: 5, sentries: 8 };
const inArcade = (x: number, z: number) =>
  x >= arcade.x0 && x <= arcade.x1 && z >= arcade.z0 && z <= arcade.z1;

// Share of the townsfolk out in the streets at an hour: everyone from mid
// morning to early evening, a few late at night.
export function density(hour: number) {
  const h = ((hour % 24) + 24) % 24,
    low = 0.18,
    ramp = (a: number, b: number) =>
      low + (1 - low) * Math.min(1, Math.max(0, (h - a) / (b - a)));
  if (h < 12) return ramp(5, 8.5);
  return low + (1 - low) * Math.min(1, Math.max(0, (22.5 - h) / 3.5));
}

export type SpotKind = "street" | "plaza" | "stall" | "wall";
// A place to go: where to stand and which way to face there.
export type Spot = { x: number; z: number; kind: SpotKind; face: number };
// A flat roof a sentry can walk: the walk's rectangle, inset from the
// edges, and the height of the top.
export type Roof = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  // Places in the street within sight of its edges.
  streets: number;
};
// The places joined into a graph: each to its neighbours on the lattice it
// can walk straight to, eight at most (-1 for none), by index.
export type Survey = {
  spots: Spot[];
  roofs: Roof[];
  links: Int32Array;
  at: Map<number, number>;
};

const extent = (b: Box) => (b.cross ? { w: b.d, d: b.w } : { w: b.w, d: b.d });
const top = (b: Box) => b.y + b.h / 2;
// The nearest point of a box's footprint to (x, z).
function nearestOn(b: Box, x: number, z: number) {
  const e = extent(b);
  return {
    x: Math.min(b.x + e.w / 2, Math.max(b.x - e.w / 2, x)),
    z: Math.min(b.z + e.d / 2, Math.max(b.z - e.d / 2, z)),
  };
}
// Boxes by the 8 m squares their footprints touch.
function buckets(boxes: Box[]) {
  const map = new Map<number, Box[]>();
  for (const b of boxes) {
    const e = extent(b);
    if (e.w > 60 || e.d > 60) continue;
    for (let i = Math.floor((b.x - e.w / 2) / 8); i <= (b.x + e.w / 2) / 8; i++)
      for (
        let j = Math.floor((b.z - e.d / 2) / 8);
        j <= (b.z + e.d / 2) / 8;
        j++
      ) {
        const k = i * 4096 + j;
        const list = map.get(k);
        if (list) list.push(b);
        else map.set(k, [b]);
      }
  }
  return (x: number, z: number, r: number) => {
    const out = new Set<Box>();
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++)
      for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++)
        for (const b of map.get(i * 4096 + j) ?? []) out.add(b);
    return out;
  };
}
const cached = new Map<Settlement, { count: number; survey: Survey }>();
const around8 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
// Where people can be in the city as it is built now: places on the
// ground joined to `from`, and roofs a sentry can keep. Worked out once for
// a layout.
export const survey = (nav: Navigation, from: Point) =>
  finish(surveying(nav, from));
// The same a little at a time (src/place.ts).
export function* surveying(
  nav: Navigation,
  from: Point,
): Generator<void, Survey> {
  const town = play.town,
    count = nav.boxes.length,
    known = cached.get(town);
  if (known?.count === count) return known.survey;
  const fixed = nav.boxes.filter((b) => !b.built && !b.angle),
    near = buckets(fixed);
  const reach = yield* nav.reaching(from);
  const spots: Spot[] = [];
  const step = crowdTuning.lattice;
  const sites = marks().filter((l) => l.kind !== "park");
  // The town's lattice, and on the same lines the riverside quarter out
  // of the South Gate (src/riverside.ts), off the bridges' decks.
  const lattice: [number, number][] = [];
  // In whole steps from the middle of the world, as `route` looks for them.
  const inner = town.half - 8,
    first = (m: number) => Math.ceil((m - inner) / step) * step;
  for (let x = first(town.x); x <= town.x + inner; x += step)
    for (let z = first(town.z); z <= town.z + inner; z += step)
      lattice.push([x, z]);
  if (town === crosswind)
    for (let x = -120; x <= quarter.x1; x += step)
      for (let z = -120 - step; z >= quarter.south; z -= step)
        if (onLand(x, z, 0.8) && deckAt(x, z) === undefined)
          lattice.push([x, z]);
  for (const [i, [x, z]] of lattice.entries()) {
    if (i % 200 === 199) yield;
    if (!reach.has(cellKey(x, z)) || inArcade(x, z)) continue;
    let stall: { x: number; z: number; d: number } | undefined,
      wall: { x: number; z: number; d: number } | undefined;
    for (const b of near(x, z, 2)) {
      const t = top(b),
        bottom = b.y - b.h / 2,
        e = extent(b);
      if (bottom > 0.3) continue;
      const o = nearestOn(b, x, z),
        d = Math.hypot(o.x - x, o.z - z);
      // A counter: waist high, the size of a stall or a table.
      if (t > 0.6 && t < 1.3 && e.w * e.d < 30 && d < 1.5) {
        if (!stall || d < stall.d) stall = { ...o, d };
      } else if (t >= 3 && d < 1.7 && (!wall || d < wall.d)) wall = { ...o, d };
    }
    const plaza = sites.find((l) => Math.hypot(l.x - x, l.z - z) < 16);
    if (stall)
      spots.push({
        x,
        z,
        kind: "stall",
        face: Math.atan2(stall.x - x, stall.z - z),
      });
    else if (wall && wall.d > 0.01)
      spots.push({
        x,
        z,
        kind: "wall",
        face: Math.atan2(x - wall.x, z - wall.z),
      });
    else
      spots.push({
        x,
        z,
        kind: plaza ? "plaza" : "street",
        face: plaza ? Math.atan2(plaza.x - x, plaza.z - z) : 0,
      });
  }
  yield;
  const roofs = findRoofs(fixed, near, spots);
  yield;
  const at = new Map<number, number>();
  spots.forEach((s, i) => at.set(cellKey(s.x, s.z), i));
  const links = new Int32Array(spots.length * 8).fill(-1);
  for (const [i, s] of spots.entries()) {
    if (i % 60 === 59) yield;
    let k = 0;
    for (const [dx, dz] of around8) {
      const j = at.get(cellKey(s.x + dx * step, s.z + dz * step));
      if (j === undefined) continue;
      // Each pair is tested once and joined both ways.
      if (j < i) {
        for (let m = 0; m < 8; m++)
          if (links[j * 8 + m] === i) links[i * 8 + k++] = j;
        continue;
      }
      if (nav.straight(pt(s.x, s.z), pt(spots[j].x, spots[j].z)))
        links[i * 8 + k++] = j;
    }
  }
  const done = { spots, roofs, links, at };
  cached.set(town, { count, survey: done });
  return done;
}
// Flat tops four to sixteen metres up, wide enough to walk round, with
// nothing standing in the way of the walk and streets below to watch.
function findRoofs(
  fixed: Box[],
  near: ReturnType<typeof buckets>,
  spots: Spot[],
): Roof[] {
  const out: Roof[] = [];
  const blocked = (x: number, z: number, y: number) => {
    for (const o of near(x, z, 1)) {
      const e = extent(o),
        bottom = o.y - o.h / 2;
      if (
        bottom < y + 1.8 &&
        top(o) > y + 0.05 &&
        Math.abs(o.x - x) < e.w / 2 + 0.3 &&
        Math.abs(o.z - z) < e.d / 2 + 0.3
      )
        return true;
    }
    return false;
  };
  // Something on the top, a cap or a chimney, that the walk goes round.
  const ground = new Map<number, Spot>();
  for (const s of spots) ground.set(cellKey(s.x, s.z), s);
  for (const b of fixed) {
    const e = extent(b),
      y = top(b);
    if (y < 4 || y > 16 || e.w < 5 || e.d < 5 || e.w > 40 || e.d > 40) continue;
    if (outOf(play.town, b.x, b.z) > -8 && !onLand(b.x, b.z, 4)) continue;
    if (inArcade(b.x, b.z)) continue;
    let walk: Roof | undefined;
    for (const inset of [0.8, 1.5]) {
      const r = {
        x0: b.x - e.w / 2 + inset,
        x1: b.x + e.w / 2 - inset,
        z0: b.z - e.d / 2 + inset,
        z1: b.z + e.d / 2 - inset,
        y,
        streets: 0,
      };
      let bad = false;
      for (const [a, c] of corners(r).map((p, i, all) => [p, all[(i + 1) % 4]]))
        for (let t = 0; t <= 1 && !bad; t += 0.1)
          bad = blocked(a.x + (c.x - a.x) * t, a.z + (c.z - a.z) * t, y);
      // And it stands on this top, not under another.
      if (!bad) {
        walk = r;
        break;
      }
    }
    if (!walk) continue;
    // Streets within about eight metres of the edges.
    for (let x = Math.floor(walk.x0 - 9); x <= walk.x1 + 9; x += 3)
      for (let z = Math.floor(walk.z0 - 9); z <= walk.z1 + 9; z += 3) {
        const s = ground.get(cellKey(x, z));
        if (s && (s.kind === "street" || s.kind === "plaza")) walk.streets++;
      }
    if (walk.streets >= 4) out.push(walk);
  }
  return out;
}
export const corners = (r: Roof): Node[] => [
  { x: r.x0, y: r.y, z: r.z0 },
  { x: r.x1, y: r.y, z: r.z0 },
  { x: r.x1, y: r.y, z: r.z1 },
  { x: r.x0, y: r.y, z: r.z1 },
];
// The nearest point to `p` a sentry can stand on its roof.
export const onRoof = (r: Roof, p: Point): Node => ({
  x: Math.min(r.x1, Math.max(r.x0, p.x)),
  y: r.y,
  z: Math.min(r.z1, Math.max(r.z0, p.z)),
});
// Whether a point is on the roof's walk (with a little slack).
export const withinRoof = (r: Roof, p: Point, slack = 0.05) =>
  p.x >= r.x0 - slack &&
  p.x <= r.x1 + slack &&
  p.z >= r.z0 - slack &&
  p.z <= r.z1 + slack &&
  Math.abs(p.y - r.y) < 0.05;

type Errand = "walk" | "browse" | "stand" | "chat" | "home" | "visit";
// What one of the crowd is about, beyond its patrol state.
export type Routine = {
  errand: Errand;
  // The townsperson it is talking to.
  partner?: Agent;
  // Its house: where it goes in at night.
  home: Point;
  // The door it has gone in by, and ticks before it comes out (Infinity
  // until called out).
  door?: Point;
  until: number;
  // Its place in the day's turnout: out while below the day's density.
  rank: number;
};

// How far an agent sees a standing player in clear daylight: further from a
// roof, looking down on the streets.
export const viewOf = (a: Agent) =>
  (a.role === "Elite" ? 20 : 16) * (a.roof ? crowdTuning.roofSight : 1);
// How far it strikes from: a roof archer shoots further down.
export const rangeOf = (a: Agent) =>
  a.profile.range * (a.roof && a.role === "Archer" ? crowdTuning.roofRange : 1);
const pt = (x: number, z: number, y = 0) => ({ x, y, z });
type Flat = { x: number; z: number };
const flat = (a: Flat, b: Flat) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (a: Flat, b: Flat) => Math.atan2(b.x - a.x, b.z - a.z);

export class Crowd {
  spots: Spot[] = [];
  roofs: Roof[] = [];
  private graph?: Survey;
  // Scratch for `route`, by place.
  private cost = new Float64Array(0);
  private back = new Int32Array(0);
  private seen = new Uint32Array(0);
  private search = 0;
  private kinds = new Map<SpotKind, Spot[]>();
  // Doors other systems add (src/interiors.ts): townsfolk go home by them.
  doors: Point[] = [];
  routines = new Map<Agent, Routine>();
  // Agents by 2 m squares, rebuilt each tick, for keeping out of each
  // other's way.
  private grid = new Map<number, Agent[]>();
  private filled: Agent[][] = [];
  private frame = 0;
  // Long routes still allowed this tick.
  budget = 0;
  private seed = 0x51a7e;
  constructor(readonly patrol: Patrol) {}
  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private between([lo, hi]: readonly [number, number]) {
    return lo + Math.floor(this.rand() * (hi - lo + 1));
  }
  private pick<T>(list: T[]) {
    return list[Math.floor(this.rand() * list.length)];
  }
  // Survey the city and fill it.
  populate(
    from: Point,
    hour: number,
    counts: Partial<
      Pick<typeof crowdTuning, "townsfolk" | "pairs" | "sentries">
    > = {},
  ) {
    const t = {
        ...crowdTuning,
        ...(play.town === crosswind ? {} : leewardCrowd),
        ...counts,
      },
      patrol = this.patrol,
      found = survey(patrol.nav, from);
    this.spots = found.spots;
    this.graph = found;
    this.roofs = found.roofs;
    for (const s of this.spots) {
      const list = this.kinds.get(s.kind);
      if (list) list.push(s);
      else this.kinds.set(s.kind, [s]);
    }
    if (!this.spots.length) return;
    const out = density(hour);
    const busy = [
      ...(this.kinds.get("stall") ?? []),
      ...(this.kinds.get("plaza") ?? []),
    ];
    // Townsfolk, all over the city, some indoors by night.
    for (let i = 0; i < t.townsfolk; i++) {
      // Half start about the markets and squares, where the city is busiest.
      const s = this.pick(busy.length && this.rand() < 0.5 ? busy : this.spots),
        a = patrol.recruit("Civilian", [pt(s.x, s.z), pt(s.x, s.z + 1)]);
      a.crowd = true;
      a.pace = t.pace[0] + this.rand() * (t.pace[1] - t.pace[0]);
      a.look = Math.floor(this.rand() * 1e6);
      a.yaw = this.rand() * Math.PI * 2;
      a.age = -Math.floor(this.rand() * 240);
      if (this.rand() < t.carry)
        a.carry = this.pick(["prop.sack", "prop.crate", "prop.bucket"]);
      const home = this.homeNear(s),
        r: Routine = { errand: "stand", home, until: 0, rank: this.rand() };
      // Caught part way through standing about, so they set off in turn.
      a.dwell = Math.floor(this.rand() * crowdTuning.stand[1]);
      this.routines.set(a, r);
      if (r.rank >= out) this.hide(a, home, Infinity, "home");
    }
    // The watch in pairs, walking rounds through the quarters.
    const anchors = marks().filter(
      (l) => l.kind !== "park" && !inArcade(l.x, l.z),
    );
    for (let i = 0; i < t.pairs; i++) {
      const l = anchors[i % anchors.length],
        route = this.round(pt(l.x, l.z), i);
      if (route.length < 2) continue;
      const lead = patrol.recruit("Watchman", route),
        side = patrol.recruit(
          "Watchman",
          route.map((p) => pt(p.x + 1, p.z)),
        );
      side.escort = lead;
      side.pace = 1.12;
      lead.pace = 0.95;
      lead.spite = 600 + i * 300;
      side.spite = 900 + i * 300;
    }
    // And a pair walking the north quay outside the South Gate.
    if (t.pairs > 0 && play.town === crosswind) {
      const route = quayWatch.map(([x, z]) => pt(x, z)),
        lead = patrol.recruit("Watchman", route),
        side = patrol.recruit(
          "Watchman",
          route.map((p) => pt(p.x, p.z - 1)),
        );
      side.escort = lead;
      side.pace = 1.12;
      lead.pace = 0.95;
      lead.spite = 900;
      side.spite = 1200;
    }
    // Posts: two at each gate, one in each square.
    for (const l of marks()) {
      if (l.kind === "park" || inArcade(l.x, l.z)) continue;
      const n = l.kind === "guard" ? 2 : l.kind === "plaza" ? 1 : 0;
      for (let k = 0; k < n; k++) {
        const s = this.nearest(pt(l.x + (k ? 3 : -3), l.z), [
          "street",
          "plaza",
        ]);
        if (!s) continue;
        const a = patrol.recruit("Watchman", [
          pt(s.x, s.z),
          pt(s.x + 0.6, s.z + 0.6),
        ]);
        a.dwell = 900;
        a.yaw = Math.atan2(s.x - l.x, s.z - l.z);
        a.spite = 1500 + k * 600;
      }
    }
    // Sentries on the roofs that look down on the most street, spread out.
    const roofs = [...this.roofs].sort((a, b) => b.streets - a.streets),
      chosen: Roof[] = [];
    for (const r of roofs) {
      if (chosen.length >= t.sentries) break;
      const c = pt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      if (
        chosen.some(
          (o) => flat(c, pt((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2)) < 22,
        )
      )
        continue;
      chosen.push(r);
    }
    for (const [i, r] of chosen.entries()) {
      // Two of every three carry a bow.
      const round = corners(r),
        start = i % 4;
      const a = patrol.recruit(i % 3 === 2 ? "Guard" : "Archer", [
        ...round.slice(start),
        ...round.slice(0, start),
      ]);
      a.roof = r;
      a.hostile = false;
      a.civic = a.lawful = true;
      a.dwell = 150;
      a.spite = Infinity;
      patrol.watchmen.push(a);
    }
  }
  // A loop of four places about `centre`, one in each quarter, that join up.
  private round(centre: Point, salt: number) {
    const out: Point[] = [],
      turn = (salt * Math.PI) / 7;
    for (let q = 0; q < 4; q++) {
      const choices = this.spots.filter((s) => {
        const d = flat(s, centre),
          angle = Math.atan2(s.x - centre.x, s.z - centre.z) + turn;
        return (
          d >= 10 &&
          d <= 32 &&
          s.kind !== "wall" &&
          Math.floor(
            ((angle + Math.PI * 4) % (Math.PI * 2)) / (Math.PI / 2),
          ) === q
        );
      });
      for (let tries = 0; tries < 6 && choices.length; tries++) {
        const s = this.pick(choices),
          last = out[out.length - 1];
        if (last && !this.patrol.nav.far(last, pt(s.x, s.z), 5000).length)
          continue;
        out.push(pt(s.x, s.z));
        break;
      }
    }
    return out;
  }
  // A walk on the ground from `from` to `to` over the graph of places,
  // pulled straight where the way is clear: far cheaper than over the
  // metre grid. Undefined when either end is off the graph (in a lane too
  // narrow for the lattice) or the two are not joined; the caller then
  // falls back on the grid.
  route(from: Point, to: Point): Node[] | undefined {
    const g = this.graph,
      nav = this.patrol.nav;
    if (!g) return undefined;
    // The nearest place it can walk straight to, of those about it.
    const enter = (p: Point) => {
      const step = crowdTuning.lattice,
        x0 = Math.round(p.x / step) * step,
        z0 = Math.round(p.z / step) * step,
        near: [number, number][] = [];
      for (let dx = -2; dx <= 2; dx++)
        for (let dz = -2; dz <= 2; dz++) {
          const x = x0 + dx * step,
            z = z0 + dz * step,
            i = g.at.get(cellKey(x, z));
          if (i !== undefined) near.push([Math.hypot(x - p.x, z - p.z), i]);
        }
      near.sort((u, v) => u[0] - v[0]);
      for (const [, i] of near.slice(0, 6))
        if (nav.straight(p, pt(g.spots[i].x, g.spots[i].z))) return i;
      return -1;
    };
    if (!sameBank(from, to)) return undefined;
    const start = enter(from),
      end = enter(to);
    if (start < 0 || end < 0) return undefined;
    const n = g.spots.length;
    if (this.cost.length !== n) {
      this.cost = new Float64Array(n);
      this.back = new Int32Array(n);
      this.seen = new Uint32Array(n);
    }
    const { cost, back, seen } = this,
      stamp = ++this.search,
      goal = g.spots[end],
      h = (i: number) =>
        1.2 * Math.hypot(g.spots[i].x - goal.x, g.spots[i].z - goal.z);
    const heap: number[] = [],
      keys: number[] = [];
    const push = (i: number, k: number) => {
      let j = heap.length;
      heap.push(i);
      keys.push(k);
      while (j > 0) {
        const up = (j - 1) >> 1;
        if (keys[up] <= k) break;
        heap[j] = heap[up];
        keys[j] = keys[up];
        j = up;
      }
      heap[j] = i;
      keys[j] = k;
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop()!,
        k = keys.pop()!;
      if (heap.length) {
        let j = 0;
        for (;;) {
          const l = 2 * j + 1,
            r = l + 1;
          let m = j,
            mk = k;
          if (l < heap.length && keys[l] < mk) {
            m = l;
            mk = keys[l];
          }
          if (r < heap.length && keys[r] < mk) m = r;
          if (m === j) break;
          heap[j] = heap[m];
          keys[j] = keys[m];
          j = m;
        }
        heap[j] = last;
        keys[j] = k;
      }
      return top;
    };
    cost[start] = 0;
    back[start] = -1;
    seen[start] = stamp;
    push(start, h(start));
    let found = false;
    while (heap.length) {
      const i = pop();
      if (i === end) {
        found = true;
        break;
      }
      const si = g.spots[i];
      for (let m = 0; m < 8; m++) {
        const j = g.links[i * 8 + m];
        if (j < 0) break;
        const sj = g.spots[j],
          c = cost[i] + Math.hypot(sj.x - si.x, sj.z - si.z);
        if (seen[j] === stamp && c >= cost[j]) continue;
        seen[j] = stamp;
        cost[j] = c;
        back[j] = i;
        push(j, c + h(j));
      }
    }
    if (!found) return undefined;
    const chain: Point[] = [];
    for (let i = end; i >= 0; i = back[i])
      chain.push(pt(g.spots[i].x, g.spots[i].z));
    chain.reverse();
    chain.push(pt(to.x, to.z));
    // Pulled straight: from each corner on to the farthest place in sight.
    const path: Node[] = [];
    let anchor: Point = from;
    for (let i = 0; i < chain.length;) {
      let j = i;
      while (
        j + 1 < chain.length &&
        flat(anchor, chain[j + 1]) < 30 &&
        nav.straight(anchor, chain[j + 1])
      )
        j++;
      path.push(chain[j]);
      anchor = chain[j];
      i = j + 1;
    }
    return path;
  }
  // The nearest place of the given kinds to `p`.
  nearest(p: Flat, kinds: SpotKind[]) {
    let best: Spot | undefined,
      d = Infinity;
    for (const k of kinds)
      for (const s of this.kinds.get(k) ?? []) {
        const e = flat(s, p);
        if (e < d) {
          d = e;
          best = s;
        }
      }
    return best;
  }
  private homeNear(p: Flat) {
    const s = this.nearest(p, ["wall"]) ?? this.nearest(p, ["street"]);
    return s ? pt(s.x, s.z) : pt(p.x, p.z);
  }
  // Each tick, before anyone moves.
  tick(p: Point, hour: number) {
    const patrol = this.patrol;
    this.frame++;
    this.budget = crowdTuning.routes;
    for (const list of this.filled) list.length = 0;
    this.filled.length = 0;
    for (const a of patrol.agents) {
      if (!a.target.hp || a.inside) continue;
      const k = gridKey(a.pos.x, a.pos.z);
      let list = this.grid.get(k);
      if (!list) this.grid.set(k, (list = []));
      if (!list.length) this.filled.push(list);
      list.push(a);
    }
    // Tiers: near the player everything; further out, paths only.
    if (this.frame % 30 === 0)
      for (const a of patrol.agents) {
        if (!a.lod) continue;
        const d = flat(a.pos, p),
          slack = a.tier ? -4 : 4;
        a.tier =
          a.group !== "Routine" || d < crowdTuning.near + slack
            ? 0
            : d < crowdTuning.mid + slack
              ? 1
              : 2;
      }
    // Indoors: out again when their time is up or morning comes; home
    // when evening thins the streets.
    const out = density(hour),
      turn = this.frame % 120 === 0;
    let moved = 0;
    for (const [a, r] of this.routines) {
      if (!a.target.hp) continue;
      if (a.inside) {
        if (r.until !== Infinity) {
          if (--r.until <= 0) this.emerge(a);
        } else if (r.errand === "home" && turn && r.rank < out && moved < 4) {
          moved++;
          this.emerge(a);
        }
      } else if (
        turn &&
        r.rank >= out &&
        r.errand !== "home" &&
        r.errand !== "visit" &&
        a.group === "Routine" &&
        !a.talking &&
        moved < 4
      ) {
        moved++;
        this.partWays(a);
        const door = this.doors.length
          ? this.doors.reduce((b, d) =>
              flat(d, a.pos) < flat(b, a.pos) ? d : b,
            )
          : r.home;
        this.send(a, door, Infinity, "home");
      }
    }
  }
  // Lists of the agents within about two metres of `p`, refilled on each
  // call.
  private near: Agent[][] = [];
  around(p: Flat) {
    const i = Math.floor(p.x / 2),
      j = Math.floor(p.z / 2),
      out = this.near;
    out.length = 0;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const list = this.grid.get((i + di) * 4096 + (j + dj));
        if (list?.length) out.push(list);
      }
    return out;
  }
  // Sends a townsperson in at a door, for `ticks` (or until called out).
  send(a: Agent, door: Point, ticks: number, errand: Errand = "visit") {
    const r = this.routines.get(a);
    if (!r) return false;
    this.partWays(a);
    r.errand = errand;
    r.door = pt(door.x, door.z, door.y);
    r.until = ticks;
    a.points[1] = pt(door.x, door.z);
    a.waypoint = 1;
    if (a.group === "Routine") a.enter("Patrol");
    return true;
  }
  private hide(a: Agent, door: Point, ticks: number, errand: Errand) {
    const r = this.routines.get(a)!;
    r.errand = errand;
    r.door = pt(door.x, door.z, door.y);
    r.until = ticks;
    a.inside = true;
    a.enter("Idle");
    a.pos = { x: door.x, y: door.y ?? 0, z: door.z };
    a.path = [];
    Object.assign(a.target.body, { x: a.pos.x, y: -500, z: a.pos.z });
  }
  // Back out of the door it went in by, and off on an errand.
  emerge(a: Agent) {
    const r = this.routines.get(a);
    if (!r || !a.inside) return;
    const d = r.door ?? r.home;
    a.inside = false;
    a.pos = { x: d.x, y: d.y ?? 0, z: d.z };
    a.last = { ...a.pos };
    Object.assign(a.target.body, {
      x: a.pos.x,
      y: a.pos.y + 0.91,
      z: a.pos.z,
    });
    r.door = undefined;
    r.until = 0;
    this.next(a);
  }
  // Arrived where it was going.
  arrive(a: Agent) {
    const r = this.routines.get(a)!;
    a.enter("Idle");
    a.path = [];
    const at = this.spotAt(a.pos);
    if (r.errand === "home" || r.errand === "visit") {
      this.hide(a, r.door ?? r.home, r.until, r.errand);
      return;
    }
    // Someone else standing about near by: they fall to talking.
    for (const b of this.around(a.pos).flat()) {
      const s = this.routines.get(b);
      if (
        b === a ||
        !s ||
        s.partner ||
        (s.errand !== "stand" && s.errand !== "browse") ||
        b.state !== "Idle" ||
        flat(a.pos, b.pos) > 2.6
      )
        continue;
      r.errand = s.errand = "chat";
      r.partner = b;
      s.partner = a;
      const talk = this.between(crowdTuning.chat);
      a.age = 0;
      a.dwell = talk;
      b.dwell = b.age + talk;
      a.heading = facing(a.pos, b.pos);
      b.heading = facing(b.pos, a.pos);
      return;
    }
    if (at?.kind === "stall") {
      r.errand = "browse";
      a.dwell = this.between(crowdTuning.browse);
      a.heading = at.face;
    } else {
      r.errand = "stand";
      a.dwell = this.between(crowdTuning.stand);
      if (at && at.kind !== "street") a.heading = at.face;
    }
  }
  // Standing about: talking faces the partner; done, it moves on.
  idle(a: Agent) {
    const r = this.routines.get(a)!;
    if (r.partner) {
      if (r.partner.inside || !r.partner.target.hp) r.partner = undefined;
      else a.heading = facing(a.pos, r.partner.pos);
    }
    if (a.age < a.dwell) return;
    this.partWays(a);
    this.next(a);
  }
  private partWays(a: Agent) {
    const r = this.routines.get(a);
    const b = r?.partner,
      s = b && this.routines.get(b);
    if (r) r.partner = undefined;
    if (s && s.partner === a) {
      s.partner = undefined;
      // The other lingers a moment before going on its way.
      b!.dwell = Math.min(b!.dwell, b!.age + 30 + Math.floor(this.rand() * 90));
    }
  }
  // Off to the next place.
  next(a: Agent) {
    const r = this.routines.get(a)!;
    // Now and then over to someone standing about, to talk.
    if (this.rand() < crowdTuning.meet) {
      const near: Agent[] = [];
      for (const [b, s] of this.routines) {
        const d = flat(a.pos, b.pos);
        if (
          b !== a &&
          !b.inside &&
          b.state === "Idle" &&
          !s.partner &&
          (s.errand === "stand" || s.errand === "browse") &&
          b.dwell - b.age > 400 &&
          d > 3 &&
          d < 35 &&
          sameBank(a.pos, b.pos)
        )
          near.push(b);
      }
      if (near.length) {
        const b = this.pick(near),
          d = flat(a.pos, b.pos);
        r.errand = "walk";
        a.points[0] = pt(a.pos.x, a.pos.z);
        a.points[1] = pt(
          b.pos.x + ((a.pos.x - b.pos.x) / d) * 1.1,
          b.pos.z + ((a.pos.z - b.pos.z) / d) * 1.1,
        );
        a.waypoint = 1;
        a.enter("Patrol");
        return;
      }
    }
    const roll = this.rand(),
      kind: SpotKind =
        roll < 0.35
          ? "stall"
          : roll < 0.65
            ? "plaza"
            : roll < 0.95
              ? "street"
              : "wall";
    const list = this.kinds.get(kind)?.length
      ? this.kinds.get(kind)!
      : this.spots;
    let goal = this.pick(list);
    const [lo, hi] = crowdTuning.errand;
    // Over the river now and then, by a bridge; mostly on this side of it.
    const across = this.rand() < 0.2;
    for (let i = 0; i < 10; i++) {
      const d = flat(goal, a.pos);
      if (
        d >= lo &&
        d <= (across ? hi * 2 : hi) &&
        (across || sameBank(goal, a.pos))
      )
        break;
      goal = this.pick(list);
    }
    r.errand = "walk";
    a.points[0] = pt(a.pos.x, a.pos.z);
    // Not quite on the lattice, so a crowd at a place spreads out.
    a.points[1] = pt(
      goal.x + (this.rand() - 0.5) * 1.6,
      goal.z + (this.rand() - 0.5) * 1.6,
    );
    a.waypoint = 1;
    a.enter("Patrol");
  }
  private spotAt(p: Point) {
    const s = this.nearest(p, ["stall", "wall", "plaza", "street"]);
    return s && flat(s, p) < 2.2 ? s : undefined;
  }
}
const gridKey = (x: number, z: number) =>
  Math.floor(x / 2) * 4096 + Math.floor(z / 2);
