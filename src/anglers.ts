import { river } from "./riverCourse";
import { current } from "./river";
import {
  bridges,
  deckAt,
  jetties,
  onLand,
  quarter,
  riverBlocks,
  runAt,
  walkable,
  waterStairs,
  moorings,
  mill,
  boathouse,
} from "./riverside";
import { swimmable } from "./riverLife";

// Townsfolk fishing in the riverside quarter (src/riverside.ts): along the
// quay edges, at the ends of the landing stages and over the Gate Bridge's
// parapets. Some sit on the edge with their legs over the water, some on a
// stool, some stand; each has a rod, a line and a float, and a basket or
// a pail beside them.
//
// Each goes round the same loop: casts (the rod back over the shoulder,
// flicked forward, the float flying out in an arc), waits while the float
// bobs and drifts a little on the current, sees it dip, strikes, and
// reels in, with a fish on the line about half the time. A fish is swung
// out of the water to the free hand, unhooked and put in the basket, the
// hook baited again, and the line cast out once more. A school of fish
// (src/riverLife.ts) near the float brings the bite on sooner.
//
// Pure simulation at the fixed 60 Hz step, deterministic for a seed; the
// rod, the line's end, the float and the fish are worked out here in the
// world's own metres so the drawing (src/anglerVisuals.ts) only has to
// pose the figure round them. They keep to the band along the water's edge
// that the town's walkers stay out of (src/riverside.ts `walkable`), clear
// of the water stairs, the mooring posts and the bridges' ends, and nudge
// the player out of where they sit.

export type Seat = "edge" | "stool" | "stand" | "lean";
export type Place = "quay" | "jetty" | "bridge";
export type Vec3 = { x: number; y: number; z: number };
export type Spot = {
  // The figure's root (between the feet, or under the hips for one sat on
  // the edge), on the surface it sits or stands on.
  x: number;
  y: number;
  z: number;
  // The way they face, out over the water: radians about the vertical, 0
  // along +z.
  yaw: number;
  seat: Seat;
  place: Place;
  // Where the float goes when cast straight out, before each cast's own
  // scatter, and how far it may land from it.
  cast: { x: number; z: number };
  // A wicker basket or a wooden pail beside them, on the same surface.
  basket: Vec3;
  pail: boolean;
};
export type Phase =
  "cast" | "wait" | "bite" | "strike" | "reel" | "land" | "bait";
export type Angler = {
  id: number;
  spot: Spot;
  phase: Phase;
  // Seconds into the phase, and how long it lasts.
  t: number;
  dur: number;
  // Where the float came down, and where it has drifted to.
  landed: { x: number; z: number };
  float: { x: number; z: number };
  // The cast under way: where it is going.
  aim: { x: number; z: number };
  hooked: boolean;
  // The fish on the line: its size, a factor on the river's fish.
  size: number;
  caught: number;
  // A wait ends in a bite, or in reeling in to cast again elsewhere.
  biting: boolean;
  // Whether fish were last seen near the float.
  fishy: boolean;
  // Where they glance: radians off the float, and where to next.
  glance: number;
  glanceTo: number;
  glanceIn: number;
  // Someone close by, looked at.
  watch?: { x: number; z: number };
  seed: number;
};

export const anglerTuning = {
  // Seconds for each part of the loop, shortest and longest.
  cast: 1.6,
  wait: [7, 22] as const,
  bite: [1.4, 2.6] as const,
  strike: 0.35,
  reel: [3.2, 5.6] as const,
  miss: 1.3,
  land: 2.6,
  bait: [1.8, 2.8] as const,
  // Chance a bite is hooked, and that a wait ends without one.
  hook: 0.55,
  noBite: 0.22,
  // How far a cast scatters from the spot's mark, out and along.
  scatterOut: 0.6,
  scatterAlong: 1.0,
  // The float drifts on this share of the current, as far as this from
  // where it landed.
  drift: 0.3,
  tether: 1.4,
  // A school this near the float brings a bite on three times as fast.
  school: 6,
  // Within this of an angler someone is looked at.
  watch: 5,
  // The room an angler takes up, and their basket, kept from the player.
  body: 0.32,
  basket: 0.22,
  // Metres of water kept between a float and anything standing in it.
  clear: 0.8,
};
// The rod: where its butt is held in the figure's own space (x right, y
// up from the surface, z forward), how high it is raised (radians over
// the horizontal), how far it turns out to the right, and its length.
export const rods: Record<
  Seat,
  { butt: [number, number, number]; rise: number; out: number; length: number }
> = {
  edge: { butt: [0.13, 0.3, 0.16], rise: 0.6, out: 0.12, length: 3.3 },
  stool: { butt: [0.13, 0.64, 0.14], rise: 0.58, out: 0.12, length: 3.5 },
  stand: { butt: [0.12, 1.0, 0.1], rise: 0.52, out: 0.14, length: 3.6 },
  lean: { butt: [0.12, 1.04, 0.18], rise: 0.3, out: 0.06, length: 3.1 },
};
// Where the free hand takes the fish, in the figure's own space.
export const takes: Record<Seat, [number, number, number]> = {
  edge: [-0.24, 0.6, 0.36],
  stool: [-0.26, 0.92, 0.34],
  stand: [-0.26, 1.24, 0.36],
  lean: [-0.28, 1.26, 0.3],
};
// How the figure sits or stands: the hips' height over the surface, how
// far the root stands back from the water's edge.
export const seatings: Record<Seat, { hips: number; back: number }> = {
  edge: { hips: 0.14, back: 0.22 },
  stool: { hips: 0.47, back: 0.75 },
  stand: { hips: 0, back: 0.5 },
  lean: { hips: 0, back: 0.45 },
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
// A small deterministic random source, one per angler.
function next(a: Angler) {
  a.seed = (a.seed + 0x6d2b79f5) >>> 0;
  let t = a.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: Angler, [lo, hi]: readonly [number, number]) =>
  lo + next(a) * (hi - lo);

// Spot space to the world: x right, z forward, about the spot's yaw.
export function toWorld(s: Spot, x: number, y: number, z: number): Vec3 {
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw);
  return { x: s.x + x * c + z * n, y: s.y + y, z: s.z - x * n + z * c };
}
// And back.
export function toSpot(s: Spot, p: Vec3): [number, number, number] {
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw),
    dx = p.x - s.x,
    dz = p.z - s.z;
  return [dx * c - dz * n, p.y - s.y, dx * n + dz * c];
}

// Water a float may sit on: deep enough for fish, between the quays, and
// a good way clear of everything standing in the river.
export function openWater(x: number, z: number) {
  if (!swimmable(x, z)) return false;
  const pad = anglerTuning.clear;
  return !riverBlocks.some(
    (b) => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad,
  );
}

// Where the quarter's mooring posts stand along the quay edges (laid
// down in src/riverside.ts every 13 m): kept clear of, whether or not a
// post was left out there.
const postAt = (x: number) => {
  const k = Math.round((x - (quarter.x0 + 6)) / 13);
  return Math.abs(x - (quarter.x0 + 6 + 13 * k)) < 2;
};
// Whether a stretch of quay edge is free for an angler: away from the
// bridges' ends, the landing stages, the water stairs, the moored boats,
// the boathouse, the mill, the mooring posts, the quarter's walls and the
// steps in the quay where one run meets the next.
export function freeEdge(x: number, bank: "north" | "south") {
  const r = runAt(x);
  if (x < r.x0 + 2.5 || x > r.x1 - 2.5) return false;
  if (x < quarter.x0 + 5 || x > quarter.x1 - 5) return false;
  if (bridges.some((b) => Math.abs(x - b.x) < b.half + 3.5)) return false;
  if (jetties.some((j) => j.bank === bank && x > j.x0 - 2.5 && x < j.x1 + 2.5))
    return false;
  if (
    waterStairs.some((s) => {
      const a = s.dir > 0 ? s.x : s.x - 6,
        b = s.dir > 0 ? s.x + 6 : s.x;
      return s.bank === bank && x > a - 2 && x < b + 2;
    })
  )
    return false;
  if (
    moorings.some((m) => {
      const along = Math.abs(Math.sin(m.yaw)) > 0.5,
        half = along ? m.length / 2 : 0.8,
        z = bank === "north" ? r.north : r.south;
      return Math.abs(m.z - z) < 3 && Math.abs(x - m.x) < half + 2.5;
    })
  )
    return false;
  if (
    bank === "south" &&
    ((x > boathouse.x0 - 3 && x < boathouse.x1 + 3) ||
      (x > mill.race.x0 - 3 && x < mill.race.x1 + 3))
  )
    return false;
  return !postAt(x);
}

// Who fishes where: quay edges on both banks, three landing stages, and
// both sides of the Gate Bridge. Each mark is moved along the edge to the
// nearest free place, and dropped if there is none near.
const quayMarks: [number, "north" | "south", Seat][] = [
  [12, "north", "stand"],
  [57, "north", "edge"],
  [92, "north", "stool"],
  [170, "north", "edge"],
  [204, "north", "stand"],
  [6, "south", "edge"],
  [88, "south", "stand"],
  [150, "south", "stool"],
];
const jettyMarks = [0, 2, 5];
function quaySpot(x: number, bank: "north" | "south", seat: Seat) {
  let at: number | undefined;
  for (let d = 0; d <= 6 && at === undefined; d += 0.5)
    for (const s of [1, -1])
      if (at === undefined && freeEdge(x + s * d, bank)) at = x + s * d;
  if (at === undefined) return;
  const r = runAt(at),
    face = bank === "north" ? r.north : r.south,
    out = bank === "north" ? -1 : 1,
    back = seatings[seat].back,
    z = face - out * back;
  const yaw = bank === "north" ? Math.PI : 0;
  return spotAt(at, 0, z, yaw, seat, "quay", 3.6);
}
function spotAt(
  x: number,
  y: number,
  z: number,
  yaw: number,
  seat: Seat,
  place: Place,
  reach: number,
  basketSide = -1,
): Omit<Spot, "pail"> {
  const s = { x, y, z, yaw, seat, place } as Spot;
  const c = toWorld(s, rods[seat].out * reach, 0, reach);
  s.cast = { x: c.x, z: c.z };
  s.basket = toWorld(s, basketSide * 0.62, 0, seat === "edge" ? -0.05 : 0);
  return s;
}
export const spots: Spot[] = (() => {
  const list: Omit<Spot, "pail">[] = [];
  for (const [x, bank, seat] of quayMarks) {
    const s = quaySpot(x, bank, seat);
    if (s) list.push(s);
  }
  for (const i of jettyMarks) {
    const j = jetties[i],
      north = j.bank === "north",
      far = north ? j.z0 : j.z1,
      z = far + (north ? 1 : -1) * seatings.edge.back;
    list.push(
      spotAt(
        (j.x0 + j.x1) / 2,
        j.y,
        z,
        north ? Math.PI : 0,
        "edge",
        "jetty",
        3.4,
      ),
    );
  }
  // On the Gate Bridge: leaning on the east parapet over the middle arch,
  // and on the west one between the north quay and the first pier.
  const g = bridges[0],
    span = g.north - g.south;
  for (const [side, z] of [
    [1, g.north - span / 2],
    [-1, g.north - span / 6],
  ] as const)
    list.push(
      spotAt(
        g.x + side * (g.inner - seatings.lean.back),
        g.deck,
        z,
        (side * Math.PI) / 2,
        "lean",
        "bridge",
        3.6,
        // The basket on the deck by the parapet, towards the north bank.
        side > 0 ? -1 : 1,
      ),
    );
  return list.map((s, i) => ({ ...s, pail: i % 3 === 1 }));
})();

// The surface under a spot: the quay's ground, a landing stage's deck or
// the bridge's deck. Undefined where none of those is.
export function standing(x: number, z: number) {
  for (const j of jetties)
    if (x > j.x0 && x < j.x1 && z > j.z0 && z < j.z1) return j.y;
  const d = deckAt(x, z);
  if (d !== undefined) return d;
  if (onLand(x, z)) return quarter.ground;
}
// Whether a spot keeps out of the town's walkers' way: off the ground
// they walk on, or (on the bridge) against its parapet.
export function outOfTheWay(s: Spot) {
  if (s.place === "bridge")
    return Math.abs(Math.abs(s.x - bridges[0].x) - bridges[0].inner) < 0.6;
  return !walkable(s.x, s.z) && !walkable(s.basket.x, s.basket.z);
}

// The rod's angles now: raised over its resting rise, swung round to the
// right (+) or the left, and how hard the line pulls on it, 0 to 1.
export function rodAngles(a: Angler, time: number) {
  const { t, dur } = a;
  const breathe = 0.03 * Math.sin(time * 0.7 + a.id * 1.7);
  switch (a.phase) {
    case "cast": {
      // Back over the shoulder, a hold, the flick forward and down, then
      // easing up to rest.
      const back = 1.15;
      if (t < 0.5)
        return { rise: back * smooth(t / 0.5), swing: 0, load: 0.05 };
      if (t < 0.62) return { rise: back, swing: 0, load: 0.12 };
      if (t < 0.8)
        return {
          rise: lerp(back, -0.22, smooth((t - 0.62) / 0.18)),
          swing: 0,
          load: 0.4,
        };
      return {
        rise: lerp(-0.22, 0, smooth((t - 0.8) / (dur - 0.8))),
        swing: 0,
        load: 0.1,
      };
    }
    case "wait":
      return { rise: breathe, swing: 0, load: 0.06 };
    case "bite":
      return { rise: breathe, swing: 0, load: 0.06 + 0.25 * dipOf(a) };
    case "strike":
      return {
        rise: 0.75 * smooth(t / dur),
        swing: 0,
        load: a.hooked ? 0.85 : 0.2,
      };
    case "reel": {
      if (!a.hooked) return { rise: 0.45, swing: 0, load: 0.1 };
      // The fish fights: the rod sweeps and nods.
      const u = t / dur;
      return {
        rise: 0.72 + 0.1 * Math.sin(t * 2.3),
        swing: 0.22 * Math.sin(t * 1.4) * (1 - u * 0.6),
        load: clamp(0.62 + 0.22 * Math.sin(t * 5.3) - 0.12 * u, 0, 1),
      };
    }
    case "land": {
      // Lifted clear and swung round to the free hand.
      const k = smooth(t / 0.9);
      return {
        rise: lerp(0.75, 0.55, k),
        swing: lerp(0, -0.55, smooth((t - 0.4) / 0.8)),
        load: t < 1.5 ? 0.4 : 0.05,
      };
    }
    case "bait":
      return {
        rise: lerp(0.55, 0.45, smooth(t / dur)),
        swing: lerp(-0.55, -0.3, smooth(t / dur)),
        load: 0.04,
      };
  }
}
// How far the float is pulled under in a bite, 0 to 1: nibbles that
// bob it, then the run that takes it down.
export function dipOf(a: Angler) {
  if (a.phase !== "bite") return 0;
  const u = a.t / a.dur;
  if (u > 0.68) return smooth((u - 0.68) / 0.12);
  return 0.45 * Math.max(0, Math.sin(a.t * 11 + a.id)) ** 6;
}

// The rod from butt to tip: its straight line raised and swung by
// `rodAngles`, bending towards the line's pull. `points` run from the butt
// to the tip in `segments` even steps.
export const segments = 8;
export function rodOf(a: Angler, time: number, end?: Vec3) {
  const s = a.spot,
    r = rods[s.seat],
    g = rodAngles(a, time),
    butt = toWorld(s, ...r.butt),
    rise = r.rise + g.rise,
    turn = s.yaw + r.out + g.swing,
    dir = {
      x: Math.cos(rise) * Math.sin(turn),
      y: Math.sin(rise),
      z: Math.cos(rise) * Math.cos(turn),
    };
  const straight = {
    x: butt.x + dir.x * r.length,
    y: butt.y + dir.y * r.length,
    z: butt.z + dir.z * r.length,
  };
  // Bending: the direction turns, a little more at each step, towards
  // the line, by up to a right angle and a half at the tip under a full
  // load, most of it in the slender top.
  const to = end ?? { x: straight.x, y: straight.y - 1, z: straight.z },
    lx = to.x - straight.x,
    ly = to.y - straight.y,
    lz = to.z - straight.z,
    ll = Math.hypot(lx, ly, lz) || 1;
  const pull = { x: lx / ll, y: ly / ll, z: lz / ll };
  const bend = g.load * 1.5;
  const points: Vec3[] = [butt];
  let p = butt,
    d = dir;
  for (let i = 0; i < segments; i++) {
    const u = (i + 0.5) / segments,
      k = bend * u * u * 0.32;
    const nx = d.x + (pull.x - d.x) * k,
      ny = d.y + (pull.y - d.y) * k,
      nz = d.z + (pull.z - d.z) * k,
      nl = Math.hypot(nx, ny, nz) || 1;
    d = { x: nx / nl, y: ny / nl, z: nz / nl };
    const step = r.length / segments;
    p = { x: p.x + d.x * step, y: p.y + d.y * step, z: p.z + d.z * step };
    points.push(p);
  }
  return { butt, dir, straight, tip: p, points, ...g };
}

// Where the end of the line is now (the float, or the fish), and the
// fish if one is on: hanging, in the hand or going into the basket.
export function lineOf(a: Angler, time: number) {
  const s = a.spot,
    rest = rodOf(a, time),
    tip = rest.straight,
    surface = river.level;
  const hang = { x: tip.x, y: tip.y - 0.7, z: tip.z };
  const hand = toWorld(s, ...takes[s.seat]);
  const onWater = (x: number, z: number, under = 0) => ({
    x,
    y: surface + 0.01 - under,
    z,
  });
  let end: Vec3,
    fish: Vec3 | undefined,
    // The fish's state: thrashing under water, hanging, held, dropped.
    fishState: "water" | "hang" | "held" | "drop" | undefined;
  switch (a.phase) {
    case "cast": {
      const t = a.t;
      if (t < 0.66) end = hang;
      else {
        // Out over the water in an arc, landing where aimed.
        const u = smooth((t - 0.66) / 0.74);
        const from = rest.straight,
          to = onWater(a.aim.x, a.aim.z);
        end = {
          x: lerp(from.x, to.x, u),
          y:
            lerp(from.y, to.y, u) + 2.2 * Math.sin(Math.PI * u) * (1 - u * 0.3),
          z: lerp(from.z, to.z, u),
        };
      }
      break;
    }
    case "wait":
    case "bite":
      end = onWater(
        a.float.x,
        a.float.z,
        0.16 * dipOf(a) - 0.012 * Math.sin(time * 2.1 + a.id),
      );
      break;
    case "strike":
      end = onWater(a.float.x, a.float.z, a.hooked ? 0.1 : 0);
      break;
    case "reel": {
      // Drawn in to under the tip, a hooked fish zigzagging below.
      const u = smooth(a.t / a.dur),
        under = onWater(tip.x, tip.z),
        side = a.hooked ? 0.7 * Math.sin(a.t * 1.9) * (1 - u) : 0,
        sx = Math.cos(s.yaw),
        sz = -Math.sin(s.yaw);
      end = onWater(
        lerp(a.float.x, under.x, u) + sx * side,
        lerp(a.float.z, under.z, u) + sz * side,
        a.hooked ? 0.25 : 0,
      );
      if (a.hooked) {
        fish = end;
        fishState = "water";
      }
      break;
    }
    case "land": {
      const t = a.t,
        under = onWater(tip.x, tip.z, 0.2);
      if (t < 0.9) end = lerpV(under, hang, smooth(t / 0.9));
      else if (t < 1.4) end = lerpV(hang, hand, smooth((t - 0.9) / 0.5));
      else end = hand;
      fish = end;
      fishState = t < 1.25 ? "hang" : "held";
      if (t > 2.0) {
        // Off the hook, into the basket.
        const top = { ...s.basket, y: s.basket.y + 0.3 },
          u = smooth((t - 2.0) / 0.45);
        fish = lerpV(hand, top, u);
        fish.y -= 0.18 * Math.max(0, (t - 2.45) / 0.15);
        fishState = "drop";
        if (t > 2.6) fish = undefined;
      }
      break;
    }
    case "bait":
      end =
        a.t < a.dur - 0.5 ? hand : lerpV(hand, hang, (a.t - a.dur + 0.5) / 0.5);
      break;
  }
  // With a fish on, the float rides up the line above it.
  return { end, fish, fishState, tip };
}
const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
});

// What a body near them is, for the nudge: feet at y.
export type Body = { x: number; y: number; z: number; vx: number; vz: number };
// What the anglers' bite reads off the river: anything with fish in it.
export type Schools = { schools: { fish: { x: number; z: number }[] }[] };

export class Anglers {
  list: Angler[];
  time = 0;
  private tick = 0;
  constructor(seed = 0x5eed) {
    this.list = spots.map((spot, id) => {
      const a: Angler = {
        id,
        spot,
        phase: "wait",
        t: 0,
        dur: 1,
        landed: { ...spot.cast },
        float: { ...spot.cast },
        aim: { ...spot.cast },
        hooked: false,
        size: 1,
        caught: 0,
        biting: true,
        fishy: false,
        glance: 0,
        glanceTo: 0,
        glanceIn: 2,
        seed: (seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0,
      };
      // Each starts somewhere in the loop, so they do not all cast at once.
      const r = next(a);
      if (r < 0.15) this.begin(a, "cast");
      else {
        this.begin(a, "wait");
        a.t = next(a) * a.dur * 0.8;
      }
      return a;
    });
  }
  // Where a cast should land: the spot's mark, scattered, or the mark
  // itself where the scatter would leave open water.
  private aim(a: Angler) {
    const s = a.spot,
      out = (next(a) * 2 - 1) * anglerTuning.scatterOut,
      along = (next(a) * 2 - 1) * anglerTuning.scatterAlong,
      fx = Math.sin(s.yaw),
      fz = Math.cos(s.yaw);
    const x = s.cast.x + fx * out + fz * along,
      z = s.cast.z + fz * out - fx * along;
    return openWater(x, z) ? { x, z } : { ...s.cast };
  }
  private begin(a: Angler, phase: Phase) {
    const T = anglerTuning;
    a.phase = phase;
    a.t = 0;
    switch (phase) {
      case "cast":
        a.dur = T.cast;
        a.aim = this.aim(a);
        break;
      case "wait":
        a.dur = between(a, T.wait);
        a.biting = next(a) >= T.noBite;
        break;
      case "bite":
        a.dur = between(a, T.bite);
        break;
      case "strike":
        a.dur = T.strike;
        a.hooked = next(a) < T.hook;
        a.size = 0.8 + next(a) * 0.7;
        break;
      case "reel":
        a.dur = a.hooked ? between(a, T.reel) : T.miss;
        break;
      case "land":
        a.dur = T.land;
        break;
      case "bait":
        a.dur = between(a, T.bait);
        break;
    }
  }
  private advance(a: Angler) {
    switch (a.phase) {
      case "cast":
        a.landed = { ...a.aim };
        a.float = { ...a.aim };
        return this.begin(a, "wait");
      case "wait":
        return this.begin(a, a.biting ? "bite" : "reel");
      case "bite":
        return this.begin(a, "strike");
      case "strike":
        return this.begin(a, "reel");
      case "reel":
        return this.begin(a, a.hooked ? "land" : "bait");
      case "land":
        a.caught++;
        a.hooked = false;
        return this.begin(a, "bait");
      case "bait":
        return this.begin(a, "cast");
    }
  }
  step(dt: number, body?: Body, life?: Schools) {
    this.time += dt;
    this.tick++;
    const T = anglerTuning;
    for (const a of this.list) {
      // Fish about the float, looked for twice a second: a bite comes
      // sooner.
      if (a.phase !== "wait") a.fishy = false;
      else if (life && (this.tick + a.id) % 30 === 0)
        a.fishy = a.biting && nearFish(a, life);
      a.t += dt * (a.fishy ? 3 : 1);
      if (a.phase === "wait" || a.phase === "bite") {
        // Drifting on the current, held by the line.
        const c = current(a.float.x, a.float.z),
          x = a.float.x + c.x * T.drift * dt,
          z = a.float.z + c.z * T.drift * dt;
        if (
          Math.hypot(x - a.landed.x, z - a.landed.z) < T.tether &&
          openWater(x, z)
        )
          a.float = { x, z };
      }
      if (a.t >= a.dur) this.advance(a);
      // Glances about now and then, back to the float between.
      a.glanceIn -= dt;
      if (a.glanceIn <= 0) {
        const busy = a.phase !== "wait";
        a.glanceTo = busy || next(a) < 0.5 ? 0 : (next(a) * 2 - 1) * 1.3;
        a.glanceIn = 1.5 + next(a) * 4;
      }
      a.glance += (a.glanceTo - a.glance) * Math.min(1, dt * 3);
      a.watch = undefined;
      if (body && Math.abs(body.y - a.spot.y) < 2) {
        const d = Math.hypot(body.x - a.spot.x, body.z - a.spot.z);
        if (d < T.watch && a.phase === "wait")
          a.watch = { x: body.x, z: body.z };
        if (d < 1.5) keepClear(a.spot, body);
      }
    }
  }
}
// Whether one of the river's fish is near the float.
function nearFish(a: Angler, life: Schools) {
  const r = anglerTuning.school;
  for (const s of life.schools)
    for (const f of s.fish)
      if (Math.abs(f.x - a.float.x) < r && Math.abs(f.z - a.float.z) < r)
        return true;
  return false;
}
// The player kept out of where an angler sits and their basket: put back
// on the edge of each, with no speed into it.
export function keepClear(s: Spot, b: Body) {
  if (Math.abs(b.y - s.y) > 0.6) return false;
  let moved = false;
  for (const [x, z, r] of [
    [s.x, s.z, anglerTuning.body],
    [s.basket.x, s.basket.z, anglerTuning.basket],
  ] as const) {
    const dx = b.x - x,
      dz = b.z - z,
      d = Math.hypot(dx, dz),
      room = r + 0.32;
    if (d >= room) continue;
    const nx = d > 1e-6 ? dx / d : -Math.sin(s.yaw),
      nz = d > 1e-6 ? dz / d : -Math.cos(s.yaw);
    b.x = x + nx * room;
    b.z = z + nz * room;
    const into = b.vx * nx + b.vz * nz;
    if (into < 0) {
      b.vx -= into * nx;
      b.vz -= into * nz;
    }
    moved = true;
  }
  return moved;
}

export const anglers = new Anglers();
