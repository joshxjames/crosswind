import { Canvas, leaves, type Rgb } from "./foliage";
import {
  hash,
  landAt,
  noise,
  smooth,
  trailDistance,
  treesAbout,
  girthOf,
  woodAt,
} from "./nature";
import { lattice } from "./lattice";
import { rockTop } from "./rocks";
import { shaderNoise } from "./wind";
import { random, type TreeGeo } from "./treeModels";

// What grows and lies on the floor of a wood: ferns, a low cover of ivy and
// bramble, fallen leaves in drifts, toadstools. Pure arithmetic: the picture
// they are cut from, their shapes, and where each stands.
// src/undergrowthVisuals.ts draws them.
//
// Layers are what make a wood read as one: light that has got through the
// crowns is taken up again by shrubs, then by ferns, then by what creeps, and
// what is left falls on dead leaves. (Guerrilla's Horizon, "Between Tech and
// Art: The Vegetation of Horizon Zero Dawn", GDC 2018, and Croteam's Serious
// Sam 4, GDC 2019, both build forests so, by rings about the eye, with ground
// of its own under the trees.)

export const floorSize = 512;
type Patch = { u0: number; v0: number; u1: number; v1: number };
const cell = (x: number, y: number, w: number, h: number): Patch => ({
  u0: (x + 1.5) / floorSize,
  v0: (y + 1.5) / floorSize,
  u1: (x + w - 1.5) / floorSize,
  v1: (y + h - 1.5) / floorSize,
});
// Where each thing lies in the picture.
const spots = {
  fronds: [
    [0, 0, 118, 384],
    [118, 0, 118, 384],
  ],
  litter: [
    [236, 0, 138, 256],
    [374, 0, 138, 256],
  ],
  creeper: [
    [236, 256, 138, 128],
    [374, 256, 138, 128],
  ],
  // Single leaves, to fall: oak, beech, birch, a russet oak.
  single: [
    [0, 384, 96, 128],
    [96, 384, 96, 128],
    [192, 384, 96, 128],
    [288, 384, 96, 128],
  ],
  // Plain white, for what has its colour in its corners.
  plain: [[400, 400, 96, 96]],
} satisfies Record<string, [number, number, number, number][]>;
type Named = keyof typeof spots;
export const patchOf = (name: Named, i = 0) => {
  const list = spots[name] as [number, number, number, number][];
  return cell(...list[i % list.length]);
};
export const singles = spots.single.length;

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
// A fern's frond: a stem with leaflets either side, each cut into teeth,
// longest a third of the way up.
function frond(c: Canvas, seed: number) {
  const next = random(seed),
    { w, h } = c,
    young: Rgb = [0.42, 0.55, 0.19],
    old: Rgb = [0.21, 0.33, 0.1];
  c.ground(blend(old, young, 0.4));
  const mid = w / 2,
    n = 30;
  for (let i = n; i >= 0; i--) {
    const t = 0.1 + (i / n) * 0.88,
      y = h * t,
      long = w * 0.49 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.13) ** 0.75) ** 0.9;
    for (const side of [-1, 1]) {
      const a = side * (1.22 - 0.35 * t),
        l = Math.max(4, long * (0.9 + next() * 0.14)),
        tone = blend(old, young, 0.25 + 0.5 * t + next() * 0.25),
        dx = Math.sin(a),
        dy = Math.cos(a),
        teeth = Math.max(3, Math.round(l / 4.4));
      for (let k = 0; k < teeth; k++) {
        const s = (k + 0.4) / teeth,
          px = mid + dx * l * s,
          py = y + dy * l * s,
          tooth = (6.6 * (1 - s) ** 0.6 + 1.6) * Math.min(1, l / 26);
        for (const up of [-1, 1]) {
          const b = a + up * side * 0.95;
          c.line(
            px,
            py,
            px + Math.sin(b) * tooth,
            py + Math.cos(b) * tooth,
            2.3 * (1 - s * 0.35),
            0.8,
            times(tone, 0.84 + 0.12 * up + next() * 0.14),
          );
        }
      }
      c.line(mid, y, mid + dx * l, y + dy * l, 0.9, 0.4, times(tone, 1.16));
    }
  }
  c.line(mid, 1, mid, h * 0.97, 1.9, 0.6, [0.33, 0.34, 0.14]);
}
const fallen: Rgb[] = [
  [0.46, 0.33, 0.19],
  [0.38, 0.265, 0.16],
  [0.52, 0.4, 0.23],
  [0.32, 0.235, 0.155],
  [0.57, 0.46, 0.25],
  [0.42, 0.25, 0.14],
];
// Leaves lying anyhow, thinner towards the edges.
function drift(c: Canvas, seed: number) {
  const next = random(seed),
    { w, h } = c;
  c.ground([0.4, 0.27, 0.13]);
  const n = 190;
  for (let i = 0; i < n; i++) {
    const a = next() * 6.283,
      r = Math.sqrt(next()) * 0.92,
      x = w / 2 + Math.cos(a) * r * (w / 2 - 14),
      y = h / 2 + Math.sin(a) * r * (h / 2 - 14),
      look = next() < 0.55 ? leaves.oak : next() < 0.75 ? leaves.beech : leaves.poplar,
      tone = times(fallen[Math.floor(next() * fallen.length)], 0.62 + 0.5 * (i / n) + next() * 0.14);
    c.leaf(x, y, next() * 6.283, 20 + next() * 10, 0.7 + next() * 0.3, look, tone, next() < 0.5 ? 1 : -1);
  }
}
// Ivy and bramble: three-lobed leaves on trailing stems.
function creeper(c: Canvas, seed: number) {
  const next = random(seed),
    { w, h } = c,
    young: Rgb = [0.34, 0.45, 0.17],
    old: Rgb = [0.15, 0.25, 0.09];
  c.ground(blend(old, young, 0.3));
  const look = leaves.beech;
  for (let s = 0; s < 7; s++) {
    let x = w * (0.2 + 0.6 * next()),
      y = 2,
      a = (next() - 0.5) * 1.1;
    for (let k = 0; k < 9; k++) {
      const nx = x + Math.sin(a) * 13,
        ny = y + Math.cos(a) * 13;
      if (nx < 10 || nx > w - 10 || ny > h - 8) break;
      c.line(x, y, nx, ny, 1, 0.8, [0.3, 0.22, 0.13]);
      x = nx;
      y = ny;
      a += (next() - 0.5) * 0.8;
      const b = a + (k % 2 ? 1 : -1) * (0.7 + next() * 0.5),
        tone = times(blend(old, young, next() ** 1.6), 0.75 + next() * 0.45);
      for (const lobe of [-0.85, 0.85, 0])
        c.leaf(x, y, b + lobe, lobe ? 13 : 18, 1, look, times(tone, lobe ? 0.9 : 1.06), 1);
    }
  }
}
export function* paintFloor(): Generator<void, Uint8Array> {
  const data = new Uint8Array(floorSize * floorSize * 4),
    canvas = ([x, y, w, h]: number[]) => new Canvas(data, x, y, w, h, floorSize);
  for (const [i, s] of spots.fronds.entries()) {
    frond(canvas(s), 301 + i);
    yield;
  }
  for (const [i, s] of spots.litter.entries()) {
    drift(canvas(s), 311 + i);
    yield;
  }
  for (const [i, s] of spots.creeper.entries()) creeper(canvas(s), 321 + i);
  yield;
  const singleLooks: [keyof typeof leaves, Rgb][] = [
    ["oak", [0.66, 0.5, 0.17]],
    ["beech", [0.74, 0.5, 0.15]],
    ["poplar", [0.85, 0.7, 0.2]],
    ["oak", [0.58, 0.31, 0.12]],
  ];
  for (const [i, s] of spots.single.entries()) {
    const c = canvas(s),
      [name, tone] = singleLooks[i];
    c.ground(tone);
    c.leaf(c.w / 2, 12, 0, 104, 1, leaves[name], tone, 1);
    c.line(c.w / 2, 2, c.w / 2, 30, 1.5, 1.2, times(tone, 0.6));
  }
  const p = canvas(spots.plain[0]);
  p.ground([1, 1, 1]);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.dab(x, y, [1, 1, 1], 1);
  return data;
}

// ---- Shapes ----
type Vec = [number, number, number];
const empty = (): TreeGeo => ({ p: [], n: [], c: [], a: [], uv: [], i: [] });
function put(g: TreeGeo, p: Vec, n: Vec, c: Rgb, kind: number, bend: number, u: number, v: number) {
  const l = Math.hypot(...n) || 1;
  g.p.push(...p);
  g.n.push(n[0] / l, n[1] / l, n[2] / l);
  g.c.push(...c, 1);
  g.a.push(kind, bend);
  g.uv.push(u, v);
  return g.p.length / 3 - 1;
}
// A crown of fronds arching out of one root, a metre across.
export function fern(fronds: number, parts: number, seed: number): TreeGeo {
  const g = empty(),
    next = random(seed);
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (next() - 0.5) * 0.6,
      long = 0.78 + next() * 0.36,
      wide = long * 0.36,
      rise = 0.95 + next() * 0.3,
      dx = Math.sin(a),
      dz = Math.cos(a),
      { u0, v0, u1, v1 } = patchOf("fronds", f),
      shade = 0.82 + next() * 0.34,
      columns = parts > 2 ? [-1, 0, 1] : [-1, 1];
    let first = -1;
    for (let k = 0; k <= parts; k++) {
      const t = k / parts,
        // Up, over, and hanging at the tip.
        angle = rise * (1 - t) - 0.65 * t,
        out = long * (Math.sin(t * 1.5) * 0.72 + 0.05 * t),
        y = long * (rise * 1.12 * t - 0.92 * t * t) + 0.03,
        row = g.p.length / 3;
      for (const x of columns) {
        const w = x * wide * 0.5,
          // Either half hangs from the stem.
          sag = parts > 2 ? (x ? -0.07 * long : 0) : 0,
          tone = shade * (0.42 + 0.72 * t ** 0.7);
        put(
          g,
          [dx * out + dz * w, y + sag, dz * out - dx * w],
          [dx * (-Math.sin(angle) * 0.5 + 0.35) + dz * x * 0.45, 1, dz * (-Math.sin(angle) * 0.5 + 0.35) - dx * x * 0.45],
          [tone, tone, tone * 0.96],
          1,
          0.02 + 0.3 * t * t,
          u0 + ((x + 1) / 2) * (u1 - u0),
          v0 + t * (v1 - v0),
        );
      }
      if (first >= 0) {
        const n = columns.length;
        for (let x = 0; x + 1 < n; x++)
          g.i.push(first + x, first + x + 1, row + x + 1, first + x, row + x + 1, row + x);
      }
      first = row;
    }
  }
  return g;
}
// Sheets of a picture leaning every way over a patch of ground: a low cover
// of leaves, or, laid nearly flat, a drift of dead ones.
export function patch(
  name: "creeper" | "litter",
  sheets: number,
  spread: number,
  size: number,
  lean: [number, number],
  seed: number,
): TreeGeo {
  const g = empty(),
    next = random(seed);
  for (let s = 0; s < sheets; s++) {
    const a = (s / sheets) * Math.PI * 2 + next(),
      r = s ? spread * (0.35 + 0.65 * next()) : 0,
      turn = next() * Math.PI * 2,
      tip = lean[0] + (lean[1] - lean[0]) * next(),
      { u0, v0, u1, v1 } = patchOf(name, s),
      dx = Math.sin(turn),
      dz = Math.cos(turn),
      long = size * (0.85 + next() * 0.3),
      wide = long * (name === "litter" ? 0.6 : 1.05),
      x0 = Math.cos(a) * r - (dx * long * Math.cos(tip)) / 2,
      z0 = Math.sin(a) * r - (dz * long * Math.cos(tip)) / 2,
      shade = 0.8 + next() * 0.35,
      row = g.p.length / 3;
    for (const t of [0, 1])
      for (const x of [-1, 1]) {
        const out = long * Math.cos(tip) * t,
          up = long * Math.sin(tip) * t + (name === "litter" ? 0.03 + 0.012 * s : -0.02),
          tone = shade * (name === "litter" ? 0.95 : 0.6 + 0.45 * t);
        put(
          g,
          [x0 + dx * out + (dz * x * wide) / 2, up, z0 + dz * out - (dx * x * wide) / 2],
          [-dx * Math.sin(tip) * 0.6, 1, -dz * Math.sin(tip) * 0.6],
          [tone, tone, tone],
          1,
          name === "litter" ? 0 : 0.05 * t,
          u0 + ((x + 1) / 2) * (u1 - u0),
          v0 + t * (v1 - v0),
        );
      }
    g.i.push(row, row + 1, row + 3, row, row + 3, row + 2);
  }
  return g;
}
// A troop of toadstools: red with white flecks under birches, brown elsewhere.
export function toadstools(red: boolean, seed: number): TreeGeo {
  const g = empty(),
    next = random(seed),
    { u0, v0, u1, v1 } = patchOf("plain"),
    u = (u0 + u1) / 2,
    v = (v0 + v1) / 2,
    lin = (c: Rgb): Rgb => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2],
    cap = lin(red ? [0.76, 0.13, 0.07] : [0.52, 0.36, 0.2]),
    stem = lin([0.86, 0.82, 0.72]),
    gill = lin([0.7, 0.62, 0.5]),
    fleck = lin([0.95, 0.92, 0.85]),
    around = 9;
  for (let m = 0; m < 5; m++) {
    const a = next() * 6.283,
      r = m ? 0.1 + next() * 0.2 : 0,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      s = (m ? 0.45 + next() * 0.4 : 1) * 0.15,
      rings: [number, number, Rgb, number][] = [
        [0.16, -0.1, stem, 0],
        [0.13, 0.75, stem, 0],
        [0.52, 0.72, gill, -0.7],
        [0.55, 0.78, cap, 0.2],
        [0.46, 0.94, cap, 0.7],
        [0.24, 1.06, cap, 1.6],
        [0.02, 1.1, cap, 4],
      ];
    rings.forEach(([w, h, c, up], k) => {
      const row = g.p.length / 3;
      for (let q = 0; q < around; q++) {
        const t = (q / around) * Math.PI * 2,
          spot = red && k > 3 && k < 6 && (q * 7 + k * 3 + m) % 4 === 0;
        put(
          g,
          [x + Math.cos(t) * w * s, h * s, z + Math.sin(t) * w * s],
          [Math.cos(t), up, Math.sin(t)],
          spot ? fleck : c,
          1,
          0,
          u,
          v,
        );
      }
      if (k)
        for (let q = 0; q < around; q++) {
          const p = row - around + q,
            n = row - around + ((q + 1) % around);
          g.i.push(p, n, row + ((q + 1) % around), p, row + ((q + 1) % around), row + q);
        }
    });
  }
  return g;
}

// ---- Where each stands ----
export type FloorKind = "fern" | "creeper" | "litter" | "red" | "brown";
export type Plant = {
  x: number;
  y: number;
  z: number;
  gx: number;
  gz: number;
  scale: number;
  tall: number;
  turn: number;
  tint: Rgb;
};
// How thick ferns grow at a place, 0..1. They come in beds.
export const fernBed = (x: number, z: number) =>
  smooth(0.4, 0.62, shaderNoise(x / 15 + 5, z / 15 + 23));
const seeds: Record<FloorKind, number> = {
  fern: 620,
  creeper: 640,
  litter: 660,
  red: 680,
  brown: 690,
};
// How often a square of the lattice has one, and how large it is.
function chance(kind: FloorKind, x: number, z: number, wood: number, way: number) {
  const bed = fernBed(x, z),
    off = smooth(0.7, 1.7, way);
  switch (kind) {
    case "fern":
      // Along the skirts of the wood and in its glades too, never on a trail.
      return Math.min(1, wood * 1.4) * (0.1 + 0.9 * bed) * off;
    case "creeper":
      return wood * (0.92 - 0.5 * bed) * (0.35 + 0.65 * smooth(0.35, 0.6, noise(x / 7, z / 7, 612))) * off;
    case "litter":
      return wood * (0.85 - 0.35 * bed);
    default:
      return wood * 0.02 * off;
  }
}
// One to a square of a lattice `gap` metres wide, the same whenever it is
// come upon. Calls back for each that stands in the square tile.
export function floorPlants(
  kind: FloorKind,
  x0: number,
  z0: number,
  size: number,
  gap: number,
  each: (p: Plant) => void,
) {
  const s = seeds[kind];
  for (let i = Math.ceil(x0 / gap - 0.5); (i + 0.5) * gap < x0 + size; i++)
    for (let j = Math.ceil(z0 / gap - 0.5); (j + 0.5) * gap < z0 + size; j++) {
      const roll = hash(i, j, s);
      if (roll > 0.98) continue;
      const x = (i + 0.5 + (hash(i, j, s + 1) - 0.5) * 0.9) * gap,
        z = (j + 0.5 + (hash(i, j, s + 2) - 0.5) * 0.9) * gap,
        { h, gx, gz } = lattice(x, z),
        slope = Math.hypot(gx, gz);
      if (slope > 0.95) continue;
      const wood = woodAt(x, z, landAt(x, z, h, slope).forest);
      if (wood < 0.12 || roll >= chance(kind, x, z, wood, trailDistance(x, z)))
        continue;
      if (rockTop(x, z) > h - 0.1) continue;
      let stem = false;
      treesAbout(x, z, 0.8, (t) => {
        const g = girthOf(t);
        return (stem = !!g && Math.hypot(t.x - x, t.z - z) < g + 0.16);
      });
      if (stem) continue;
      const pick = hash(i, j, s + 3),
        grown = kind === "fern" ? 0.62 + 0.62 * pick * (0.6 + 0.4 * wood) : 0.75 + 0.5 * pick,
        autumn = kind === "fern" && pick > 0.88;
      each({
        x,
        y: h - 0.02,
        z,
        gx,
        gz,
        scale: grown,
        tall: grown * (0.85 + 0.3 * hash(i, j, s + 4)),
        turn: hash(i, j, s + 5) * Math.PI * 2,
        tint: autumn
          ? [1.6, 1.05, 0.55]
          : pick > 0.6
            ? [1.1, 1.05, 0.85]
            : pick < 0.2
              ? [0.8, 0.9, 0.85]
              : [1, 1, 1],
      });
    }
}
