import {
  beyond,
  castle,
  fieldAt,
  hash,
  landAt,
  noise,
  river,
  riverDistance,
  smooth,
  treeNear,
  treeSpan,
  treeStep,
  treeTile,
  windmill,
} from "./nature";
import { lattice } from "./lattice";
import { edge, roadDistance, spurDistance, yardDistance } from "./realm";
import { quarter } from "./riverside";
import { logsNear, logTop } from "./logs";

// Rocks: their shapes, where they lie, and how high each stands over the
// ground, so that it can be walked round, stood on and hidden behind. Pure
// arithmetic; src/rockVisuals.ts draws them.
//
// A rock is what is left of a block when pieces have been struck off it: a
// ball cut by planes at random, its edges worn round, more or less by what
// has happened to it, then roughened. (Peytavie and others, "Procedural
// Generation of Rock Piles using Aperiodic Tiling", 2009, wear theirs down
// the same way.) They lie where rocks do: broken off steep ground and fallen
// below it, rolled down by the river, cleared to the edges of fields, and here
// and there one that the ice left in the middle of nowhere.

export type RockShape = "boulder" | "slab" | "crag" | "cobble";
export type RockGeo = {
  p: number[];
  n: number[];
  // How shut in from the sky it is, and how much moss could hold.
  c: number[];
  i: number[];
};
type Cut = {
  // Planes struck off, how far out the nearest and furthest lie, and how
  // sharp the edges are left.
  planes: number;
  near: number;
  far: number;
  sharp: number;
  // Along x, y and z.
  size: [number, number, number];
  rough: number;
  // Height of the beds it parts along, in its own metres, and how far they
  // step.
  beds?: [number, number];
  tilt?: number;
  seed: number;
};
const cuts: Record<RockShape, Cut[]> = {
  // Weathered round, the size of a cow.
  boulder: [
    {
      planes: 17,
      near: 0.74,
      far: 1.02,
      sharp: 13,
      size: [1.08, 0.84, 0.94],
      rough: 0.05,
      seed: 3,
    },
    {
      planes: 13,
      near: 0.66,
      far: 1.04,
      sharp: 20,
      size: [1.0, 0.92, 1.1],
      rough: 0.045,
      seed: 8,
    },
  ],
  // Low and flat, parting along its beds.
  slab: [
    {
      planes: 11,
      near: 0.72,
      far: 1.05,
      sharp: 30,
      size: [1.35, 0.46, 0.95],
      rough: 0.035,
      beds: [0.17, 0.05],
      tilt: 0.16,
      seed: 21,
    },
  ],
  // A piece of the hill's own bones, standing on end.
  crag: [
    {
      planes: 12,
      near: 0.62,
      far: 1.05,
      sharp: 34,
      size: [0.92, 1.28, 0.8],
      rough: 0.05,
      beds: [0.26, 0.055],
      tilt: 0.3,
      seed: 34,
    },
    {
      planes: 14,
      near: 0.62,
      far: 1.02,
      sharp: 30,
      size: [1.2, 1.02, 0.86],
      rough: 0.05,
      beds: [0.22, 0.05],
      tilt: -0.24,
      seed: 55,
    },
  ],
  // Lying about loose.
  cobble: [
    {
      planes: 10,
      near: 0.7,
      far: 1.02,
      sharp: 12,
      size: [1.05, 0.68, 0.9],
      rough: 0.04,
      seed: 61,
    },
  ],
};
export const rockShapes = Object.keys(cuts) as RockShape[];
export const formsOf = (s: RockShape) => cuts[s].length;

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A ball of triangles, each side of the first twenty halved `times` over.
function ball(times: number) {
  const g = (1 + Math.sqrt(5)) / 2,
    v: number[][] = [
      [-1, g, 0],
      [1, g, 0],
      [-1, -g, 0],
      [1, -g, 0],
      [0, -1, g],
      [0, 1, g],
      [0, -1, -g],
      [0, 1, -g],
      [g, 0, -1],
      [g, 0, 1],
      [-g, 0, -1],
      [-g, 0, 1],
    ].map((a) => a.map((k) => k / Math.hypot(1, g)));
  let f: number[][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let t = 0; t < times; t++) {
    const mid = new Map<number, number>(),
      half = (a: number, b: number) => {
        const k = Math.min(a, b) * 65536 + Math.max(a, b);
        let m = mid.get(k);
        if (m === undefined) {
          const c = v[a].map((q, i) => q + v[b][i]),
            l = Math.hypot(...c);
          v.push(c.map((q) => q / l));
          mid.set(k, (m = v.length - 1));
        }
        return m;
      };
    f = f.flatMap(([a, b, c]) => {
      const x = half(a, b),
        y = half(b, c),
        z = half(c, a);
      return [
        [a, x, z],
        [b, y, x],
        [c, z, y],
        [x, y, z],
      ];
    });
  }
  return { v, f };
}
const noise3 = (x: number, y: number, z: number, seed: number) =>
  (noise(x + z * 0.37, y - z * 0.61, seed) +
    noise(y + 7.1, z + x * 0.43, seed + 5) +
    noise(z - 3.7, x - y * 0.29, seed + 9)) /
    3 -
  0.5;
// A rock about a metre from its middle to its sides. `detail` is how many
// times the ball is halved: 3 close by, 1 far off.
export function rockGeo(
  shape: RockShape,
  form: number,
  detail: number,
): RockGeo {
  const cut = cuts[shape][form],
    next = random(cut.seed),
    planes: number[][] = [];
  // Spread about the ball, so that no side is left without.
  for (let i = 0; i < cut.planes; i++) {
    const y = 1 - ((i + 0.5) / cut.planes) * 2 + (next() - 0.5) * 0.25,
      a = i * 2.39996 + (next() - 0.5) * 0.9,
      r = Math.sqrt(Math.max(0, 1 - y * y)),
      l = Math.hypot(Math.cos(a) * r, y, Math.sin(a) * r) || 1;
    planes.push([
      (Math.cos(a) * r) / l,
      y / l,
      (Math.sin(a) * r) / l,
      cut.near + (cut.far - cut.near) * next() ** 0.8,
    ]);
  }
  const { v, f } = ball(detail),
    ct = Math.cos(cut.tilt ?? 0),
    st = Math.sin(cut.tilt ?? 0),
    at = v.map(([x, y, z]) => {
      // How far out the nearest plane cuts, with the meeting of two rounded.
      // Nothing sticks out past a ball, so no corner runs to a spike.
      let sum = (1 / 1.03) ** cut.sharp;
      for (const [nx, ny, nz, d] of planes) {
        const k = x * nx + y * ny + z * nz;
        if (k > 0.05) sum += (k / d) ** cut.sharp;
      }
      let r = sum ** (-1 / cut.sharp);
      r *= 1 + noise3(x * 1.7, y * 1.7, z * 1.7, cut.seed) * 0.22;
      r *= 1 + noise3(x * 5, y * 5, z * 5, cut.seed + 3) * cut.rough * 2.4;
      if (detail > 2)
        r *= 1 + noise3(x * 13, y * 13, z * 13, cut.seed + 6) * cut.rough * 1.3;
      if (cut.beds) {
        // Hard beds stand out and soft ones step back.
        const [thick, step] = cut.beds,
          h = (y * r * ct + x * r * st) / thick + noise3(x, y, z, 77),
          b = h - Math.floor(h);
        r *=
          1 -
          step * (smooth(0, 0.16, b) * (1 - smooth(0.72, 0.98, b)) * -1 + 1);
        r *= 1 + (hash(Math.floor(h), cut.seed, 5) - 0.5) * step * 1.8;
      }
      // It spreads toward its foot, as what stands in the ground does.
      const foot = 1 + 0.42 * smooth(0.25, -0.75, y);
      return [
        x * r * cut.size[0] * foot,
        y * r * cut.size[1],
        z * r * cut.size[2] * foot,
      ];
    }),
    n = at.map(() => [0, 0, 0]);
  for (const [a, b, c] of f) {
    const u = at[b].map((q, i) => q - at[a][i]),
      w = at[c].map((q, i) => q - at[a][i]),
      m = [
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ];
    for (const k of [a, b, c]) for (let i = 0; i < 3; i++) n[k][i] += m[i];
  }
  const g: RockGeo = { p: [], n: [], c: [], i: f.flat() };
  at.forEach((p, k) => {
    const l = Math.hypot(...n[k]) || 1,
      ny = n[k][1] / l,
      // Dark where it meets the ground, and under its overhangs.
      low = smooth(-0.35, 0.35, p[1] / cut.size[1]),
      shut = (0.45 + 0.55 * low) * (0.72 + 0.28 * smooth(-0.6, 0.3, ny)),
      moss = smooth(0.25, 0.85, ny);
    g.p.push(...p);
    g.n.push(...n[k].map((q) => q / l));
    g.c.push(shut, moss, low, 1);
  });
  return g;
}

// How high the top of a rock is over its middle, over a grid seen from above;
// so far down where there is none of it that it counts for nothing.
const cells = 30,
  span = 1.7,
  none = -9;
const tops = new Map<string, Float32Array>();
function topOf(shape: RockShape, form: number) {
  const name = shape + form;
  let t = tops.get(name);
  if (t) return t;
  t = new Float32Array(cells * cells).fill(none);
  const g = rockGeo(shape, form, 3),
    at = (v: number) => ((v + span) / (2 * span)) * (cells - 1);
  for (let k = 0; k < g.i.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((m) => g.i[k + m] * 3),
      ax = at(g.p[a]),
      az = at(g.p[a + 2]),
      bx = at(g.p[b]),
      bz = at(g.p[b + 2]),
      cx = at(g.p[c]),
      cz = at(g.p[c + 2]),
      area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue;
    for (
      let j = Math.ceil(Math.min(az, bz, cz));
      j <= Math.max(az, bz, cz);
      j++
    )
      for (
        let i = Math.ceil(Math.min(ax, bx, cx));
        i <= Math.max(ax, bx, cx);
        i++
      ) {
        const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / area,
          w = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / area;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const y = g.p[a + 1] * (1 - u - w) + g.p[b + 1] * u + g.p[c + 1] * w;
        t[j * cells + i] = Math.max(t[j * cells + i], y);
      }
  }
  tops.set(name, t);
  return t;
}
export type Rock = {
  x: number;
  y: number;
  z: number;
  scale: number;
  // How tall it is for its width.
  tall: number;
  turn: number;
  shape: RockShape;
  form: number;
  // Its place in the order small ones are left out in, 0..1.
  rank: number;
  // Large enough to be in the way, and not just underfoot.
  solid: boolean;
};
// Rocks keep this far from the middle of the road.
const verge = 5.6;
function clear(x: number, z: number, r: number) {
  if (
    x < edge.x0 + 3 ||
    x > edge.x1 - 3 ||
    z < edge.z0 + 3 ||
    z > edge.z1 - 3 ||
    beyond(x, z) < 9 + r ||
    roadDistance(x, z) < verge + r ||
    spurDistance(x, z) < 11 + r ||
    yardDistance(x, z) < 19 + r ||
    Math.hypot(x - castle.x, z - castle.z) < castle.radius + 5 + r ||
    Math.hypot(x - windmill.x, z - windmill.z) < 15 + r ||
    riverDistance(x, z) < river.half + 1.5 + r
  )
    return false;
  if (
    x > quarter.x0 - 12 - r &&
    x < quarter.x1 + 12 + r &&
    z > quarter.south - 12 - r &&
    z < quarter.top + 12 + r
  )
    return false;
  return !treeNear(x, z, r * 1.15 + 0.4);
}
// Settles a rock into the ground: far enough down that its lower side is
// covered on a slope.
function lay(
  x: number,
  z: number,
  scale: number,
  shape: RockShape,
  roll: (n: number) => number,
): Rock {
  const form = Math.floor(roll(1) * formsOf(shape)),
    [w, h, d] = cuts[shape][form].size,
    r = scale * Math.max(w, d) * 0.95,
    tall = scale * (0.85 + roll(2) * 0.3);
  let low = Infinity;
  for (const [i, j] of [
    [0, 0],
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ])
    low = Math.min(low, lattice(x + i, z + j).h);
  const middle = lattice(x, z).h;
  return {
    x,
    // Its middle stands a little over the lowest ground round it.
    // and never goes under altogether on a steep one.
    y: Math.max(
      Math.min(
        low + tall * h * (0.3 + roll(3) * 0.18),
        middle + tall * h * 0.42,
      ),
      middle - tall * h * 0.35,
    ),
    z,
    scale,
    tall,
    turn: roll(4) * Math.PI * 2,
    shape,
    form,
    rank: roll(5),
    solid: scale > 0.42,
  };
}
function* rocksIn(i: number, j: number): Generator<Rock> {
  const roll = (n: number) => hash(i, j, 400 + n),
    x = (i + 0.5 + (roll(10) - 0.5) * 0.95) * treeStep,
    z = (j + 0.5 + (roll(11) - 0.5) * 0.95) * treeStep;
  if (beyond(x, z) < 9 || riverDistance(x, z) < river.half) return;
  const { h, gx, gz } = lattice(x, z),
    slope = Math.hypot(gx, gz),
    // They come in patches, not one here and one there.
    patch = smooth(0.42, 0.72, noise(x / 46, z / 46, 420)),
    // How steep it is a little way up the hill: what falls comes from there.
    up =
      slope > 0.06
        ? lattice(x + (gx / slope) * 15, z + (gz / slope) * 15)
        : undefined,
    over = up ? Math.hypot(up.gx, up.gz) : 0;
  let chance = 0.007 + 0.03 * patch,
    shape: RockShape = "boulder",
    // Radius in metres: many small and a few great.
    size = 0.45 + 2 * roll(12) ** 3.2;
  const steep = smooth(0.34, 0.62, slope),
    fallen = smooth(0.4, 0.7, over) * (1 - steep);
  chance += steep * (0.07 + 0.3 * patch) + fallen * (0.05 + 0.2 * patch);
  // Heather and stone up on the moor.
  chance += smooth(18, 60, h) * 0.05 * (0.4 + patch);
  if (steep > 0.3 && roll(13) < 0.75) {
    shape = roll(14) < 0.7 ? "crag" : "slab";
    size = 0.8 + 2.3 * roll(12) ** 2.2;
  } else if (roll(13) < 0.22) shape = "slab";
  const bank = riverDistance(x, z) < river.half + 9;
  if (bank) {
    chance = Math.max(chance, 0.14);
    shape = "boulder";
    size = 0.35 + 0.9 * roll(12) ** 2;
  }
  // Most squares have none: no need to ask what grows there.
  if (roll(15) >= Math.max(chance, 0.1)) return;
  if (landAt(x, z, h, slope).farm > 0.5) {
    // Cleared off the land and left along its edges.
    if (fieldAt(x, z).edge > 2.2) return;
    chance = 0.1;
    size = 0.3 + 0.35 * roll(12);
    shape = roll(14) < 0.5 ? "cobble" : "boulder";
  }
  if (roll(15) >= chance || !clear(x, z, size)) return;
  const first = lay(x, z, size, shape, roll);
  yield first;
  // Smaller pieces about its foot, more of them down the slope.
  const some = Math.floor((bank ? 5 : 2 + size * 2.4) * (0.5 + roll(16)));
  for (let k = 0; k < some; k++) {
    const own = (n: number) => hash(i * 31 + k, j * 17 - k, 500 + n),
      a =
        slope > 0.1
          ? Math.atan2(-gz, -gx) + (own(1) + own(2) - 1) * 2.4
          : own(1) * Math.PI * 2,
      s = (0.09 + 0.34 * own(3) ** 2.4) * Math.min(1.25, 0.55 + size * 0.4),
      d = size * (0.95 + own(4) * 1.1) + s,
      px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    if (!clear(px, pz, s)) continue;
    yield lay(px, pz, s, own(5) < 0.75 ? "cobble" : shape, own);
  }
}
const tiles = new Map<number, Rock[]>(),
  key = (a: number, b: number) => (a + 512) * 1024 + b + 512;
export const rocksKnown = (a: number, b: number) => tiles.has(key(a, b));
// The rocks of a tile as large as the trees' tiles, worked out when first
// asked for and the same however it is come upon.
export function rocksOf(a: number, b: number) {
  const k = key(a, b);
  let list = tiles.get(k);
  if (list) return list;
  tiles.set(k, (list = []));
  for (let i = a * treeTile; i < (a + 1) * treeTile; i++)
    for (let j = b * treeTile; j < (b + 1) * treeTile; j++)
      list.push(...rocksIn(i, j));
  return list;
}

// Those in the way, by squares a few metres wide, for whoever asks what is
// underfoot. A square is filled from the tiles it touches when first asked
// about.
const square = 8,
  widest = 3.2 * 1.5,
  about = new Map<number, Rock[]>();
const nothing: Rock[] = [];
function near(x: number, z: number) {
  const i = Math.floor(x / square),
    j = Math.floor(z / square),
    k = (i + 1024) * 4096 + j + 2048;
  let list = about.get(k);
  if (list) return list;
  list = [];
  const x0 = i * square - widest,
    x1 = (i + 1) * square + widest,
    z0 = j * square - widest,
    z1 = (j + 1) * square + widest;
  for (let a = Math.floor(x0 / treeSpan); a <= x1 / treeSpan; a++)
    for (let b = Math.floor(z0 / treeSpan); b <= z1 / treeSpan; b++)
      for (const r of rocksOf(a, b))
        if (r.solid) {
          const w = r.scale * span;
          if (
            r.x + w > i * square &&
            r.x - w < (i + 1) * square &&
            r.z + w > j * square &&
            r.z - w < (j + 1) * square
          )
            list.push(r);
        }
  about.set(k, (list = list.length ? list : nothing));
  return list;
}
// The top of one rock over a point, or -Infinity past its sides.
function topAt(r: Rock, x: number, z: number) {
  const dx = x - r.x,
    dz = z - r.z,
    w = r.scale * span;
  if (dx > w || dx < -w || dz > w || dz < -w) return -Infinity;
  const c = Math.cos(r.turn),
    s = Math.sin(r.turn),
    u = (((dx * c - dz * s) / r.scale + span) / (2 * span)) * (cells - 1),
    v = (((dx * s + dz * c) / r.scale + span) / (2 * span)) * (cells - 1),
    i = Math.floor(u),
    j = Math.floor(v);
  if (i < 0 || j < 0 || i >= cells - 1 || j >= cells - 1) return -Infinity;
  const t = topOf(r.shape, r.form),
    o = j * cells + i,
    h00 = t[o],
    h10 = t[o + 1],
    h01 = t[o + cells],
    h11 = t[o + cells + 1],
    fu = u - i,
    fv = v - j;
  // Its rim is where its last whole square ends.
  if (h00 === none || h10 === none || h01 === none || h11 === none)
    return -Infinity;
  return (
    r.y +
    r.tall *
      ((h00 * (1 - fu) + h10 * fu) * (1 - fv) +
        (h01 * (1 - fu) + h11 * fu) * fv)
  );
}
// The height of the rock over a point, or of a fallen tree (src/logs.ts), or
// -Infinity where there is neither.
export function rockTop(x: number, z: number) {
  let best = logTop(x, z);
  for (const r of near(x, z)) best = Math.max(best, topAt(r, x, z));
  return best;
}
// Which way and how steeply a rock's top slopes.
export function rockSlope(x: number, z: number) {
  const e = 0.12,
    h = rockTop(x, z),
    rise = (a: number, b: number) => {
      const hi = rockTop(x + a, z + b),
        lo = rockTop(x - a, z - b);
      if (hi > -Infinity && lo > -Infinity) return (hi - lo) / (2 * e);
      // Over the rim it is sheer.
      return hi > -Infinity ? (hi - h) / e : lo > -Infinity ? (h - lo) / e : 0;
    };
  return { x: rise(e, 0), z: rise(0, e) };
}
// The highest rock that a body `r` wide would come up against, going from one
// point to another: what is ahead of it, not what it is leaving.
export function rockAhead(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  r: number,
) {
  const dx = x1 - x0,
    dz = z1 - z0,
    l = Math.hypot(dx, dz);
  if (l < 1e-7) return -Infinity;
  const ux = (dx / l) * r,
    uz = (dz / l) * r;
  if (
    near(x1 + ux, z1 + uz) === nothing &&
    near(x1, z1) === nothing &&
    !logsNear(x1 + ux, z1 + uz).length &&
    !logsNear(x1, z1).length
  )
    return -Infinity;
  return Math.max(
    rockTop(x1 + ux, z1 + uz),
    rockTop(x1 + ux * 0.64 - uz * 0.77, z1 + uz * 0.64 + ux * 0.77),
    rockTop(x1 + ux * 0.64 + uz * 0.77, z1 + uz * 0.64 - ux * 0.77),
  );
}
// Whether a rock stands higher than `y` anywhere under a body `r` wide.
export function rockIn(x: number, z: number, r: number, y: number) {
  if (rockTop(x, z) > y) return true;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (rockTop(x + Math.cos(a) * r, z + Math.sin(a) * r) > y) return true;
  }
  return false;
}
