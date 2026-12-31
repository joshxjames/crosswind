import { decor, solids, type Box } from "./world";
import { city, lawns } from "./district";
import { river, riverDistance, riverSlope, riverZ } from "./riverCourse";
import { quarter as riverside, riversideGround } from "./riverside";
import { highland } from "./highland";
import { lattice, sheer } from "./lattice";
import { shaderNoise } from "./wind";
import {
  crosswind,
  edge,
  leeward,
  outOf,
  road,
  roadDistance,
  roadHeight,
  spurDistance,
  yardDistance,
} from "./realm";

// The countryside around the towns and the planting inside them. Pure
// arithmetic, kept free of the renderer so placement can be unit tested:
// the terrain height, where fields, forest and the river lie, and where
// trees, grass, flowers and moss may grow.

// The town's paving ends at x and z = ±128, where the meadow begins.
export const townEdge = crosswind.half;
// Metres beyond the nearer town's edge. Zero or less is in a town.
export const beyond = (x: number, z: number) =>
  Math.min(outOf(crosswind, x, z), outOf(leeward, x, z));
const clamp = (t: number, a = 0, b = 1) => Math.min(b, Math.max(a, t));
export const smooth = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Integer hash of a lattice point to 0..1.
export function hash(i: number, j: number, seed = 0) {
  let h =
    (Math.imul(i | 0, 374761393) +
      Math.imul(j | 0, 668265263) +
      Math.imul(seed | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Smooth value noise, 0..1.
export function noise(x: number, z: number, seed = 0) {
  const i = Math.floor(x),
    j = Math.floor(z),
    fx = x - i,
    fz = z - j;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j, seed),
    b = hash(i + 1, j, seed),
    c = hash(i, j + 1, seed),
    d = hash(i + 1, j + 1, seed);
  return mix(mix(a, b, u), mix(c, d, u), v);
}
export function fbm(x: number, z: number, octaves: number, seed = 0) {
  let sum = 0,
    amp = 0.5,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x, z, seed + o * 31);
    total += amp;
    // Rotate a little each octave so the lattice does not show.
    const nx = x * 1.6 - z * 1.2 + 5.3,
      nz = x * 1.2 + z * 1.6 - 2.7;
    x = nx;
    z = nz;
    amp *= 0.5;
  }
  return sum / total;
}
// A river winds east to west through the valley south of the town. Its
// course lives in src/riverCourse.ts, so the riverside quarter can follow
// its banks.
export { river, riverZ, riverSlope, riverDistance };
// A castle stands on a crag to the north west, high enough to show over
// the rooftops, and a windmill on a rise to the north east.
export const castle = { x: -290, z: 395, top: 112, radius: 36 };
export const windmill = { x: 330, z: 250 };
// How far a point is from the valley the towns lie in: from the line
// between their centres.
function outland(x: number, z: number) {
  const t = Math.min(1, Math.max(0, z / leeward.z));
  return Math.hypot(x - leeward.x * t, z - leeward.z * t);
}
// Ground height outside the towns. Inside them the ground is flat. Past the
// edge of the playable land it rises into the mountains (src/highland.ts),
// which meet the land inside it at the edge.
export function heightAt(x: number, z: number) {
  const out = Math.max(edge.x0 - x, x - edge.x1, edge.z0 - z, z - edge.z1);
  if (out <= 0) return rolling(x, z);
  const h = highland(x, z);
  return out < 40 ? mix(rolling(x, z), h, smooth(0, 40, out)) : h;
}
// The meadows, dales and hills between the towns.
export function rolling(x: number, z: number) {
  const e = beyond(x, z);
  if (e <= 0) return 0;
  // Meadow at the towns' edges, rolling into hills, then highland.
  let h = (fbm(x / 190, z / 190, 4, 3) - 0.4) * 44 * smooth(4, 150, e);
  h +=
    Math.pow(fbm(x / 520 + 7.3, z / 520 - 2.1, 4, 5), 1.5) *
    300 *
    smooth(70, 520, e);
  // The castle crag: a plateau with steep, broken sides.
  const dc = Math.hypot(x - castle.x, z - castle.z);
  const crag =
    castle.top * (1 - smooth(castle.radius, castle.radius + 170, dc)) +
    (dc > castle.radius
      ? (noise(x / 14, z / 14, 41) - 0.5) *
        14 *
        (1 - smooth(castle.radius + 90, castle.radius + 170, dc))
      : 0);
  h = Math.max(h, crag - 2 * smooth(castle.radius - 6, castle.radius, dc));
  // The windmill rise.
  const dw = Math.hypot(x - windmill.x, z - windmill.z);
  h = Math.max(h, 62 * (1 - smooth(10, 160, dw)));
  // The road north and the tracks from the side gates run through broad
  // shallow dales, graded for carts.
  const way = roadDistance(x, z);
  if (way < 150) h = mix(roadHeight(z), h, smooth(road.half + 5, 150, way));
  const spur = spurDistance(x, z);
  if (spur < 60) h = mix(0, h, smooth(road.half + 5, 60, spur));
  // And the horse yards beside them are as level.
  const yard = yardDistance(x, z);
  if (yard < 40) {
    const flat = z > 100 ? roadHeight(z) : 0;
    h = mix(flat, h, smooth(11, 40, yard));
  }
  // The river valley.
  const dr = riverDistance(x, z);
  // A gentle shelf from each bank a swimmer can wade out on, then a
  // channel down the middle deep enough to dive in: 4.5 m at the deepest.
  const bed =
    river.level -
    1.1 * (1 - clamp(dr / river.half)) -
    3.4 * smooth(river.half * 0.72, river.half * 0.2, dr);
  h = mix(bed, h, smooth(river.half - 2, river.half + 90, dr));
  // The towns' edges stay level with their ground, and the
  // riverside quarter's land and dredged channel lie under its paving and
  // quays (src/riverside.ts).
  return riversideGround(x, z, h * smooth(0, 8, e));
}
// Steepness: rise per metre.
export function slopeAt(x: number, z: number, h = heightAt(x, z)) {
  const s = 2;
  return Math.hypot(heightAt(x + s, z) - h, heightAt(x, z + s) - h) / s;
}
export type Land = {
  h: number;
  slope: number;
  // Each 0..1.
  forest: number;
  farm: number;
  wet: number;
};
// ---- Woodland ----
// Within the forest the trees close over: everywhere but in its skirts, in
// glades where old ones have come down, and along the trails that deer have
// trodden. The shader of the land draws the same trails (src/landShading.ts),
// so they are worked out with its own noise.
export const trail = { scale: 78, half: 0.62 };
// Metres to the middle of the nearest trail, near enough.
export function trailDistance(x: number, z: number) {
  const u = x / trail.scale + 40,
    v = z / trail.scale - 17,
    e = 0.01,
    n = shaderNoise(u, v),
    gu = (shaderNoise(u + e, v) - n) / e,
    gv = (shaderNoise(u, v + e) - n) / e;
  return (Math.abs(n - 0.5) / Math.max(0.3, Math.hypot(gu, gv))) * trail.scale;
}
// How far a place is a glade, 0..1.
export const gladeAt = (x: number, z: number) =>
  smooth(0.75, 0.86, shaderNoise(x / 43 + 9.7, z / 43 + 3.3));
// How closed the wood is over a place, 0..1, by how much forest there is.
export const woodAt = (x: number, z: number, forest: number) =>
  forest < 0.3 ? 0 : smooth(0.3, 0.72, forest) * (1 - 0.94 * gladeAt(x, z));
export function landAt(
  x: number,
  z: number,
  h = heightAt(x, z),
  slope = slopeAt(x, z, h),
): Land {
  const e = beyond(x, z),
    r = outland(x, z);
  const dr = riverDistance(x, z),
    way = Math.min(roadDistance(x, z), spurDistance(x, z)),
    dc = Math.hypot(x - castle.x, z - castle.z);
  const wet = 1 - smooth(river.half + 0.5, river.half + 5, dr);
  const f =
    fbm(x / 240 + 11, z / 240 - 4, 3, 21) +
    smooth(20, 90, h) * 0.12 +
    smooth(0.15, 0.5, slope) * 0.12;
  const forest =
    smooth(0.5, 0.6, f) *
    smooth(26, 60, e) *
    (1 - smooth(340, 400, h)) *
    (1 - smooth(0.8, 1.1, slope)) *
    (1 - wet) *
    smooth(castle.radius + 4, castle.radius + 30, dc) *
    smooth(12, 34, way);
  const farm =
    (1 - smooth(0.25, 0.45, forest)) *
    (1 - smooth(0.12, 0.2, slope)) *
    (1 - smooth(40, 70, h)) *
    smooth(14, 30, e) *
    (1 - smooth(560, 700, r)) *
    smooth(river.half + 10, river.half + 22, dr) *
    smooth(8, 14, way);
  return { h, slope, forest, farm, wet };
}
// Fields lie in a rotated grid of strips, every other row shifted. The
// terrain shader draws the same grid, so keep the two in step.
export const fields = { angle: 0.33, long: 58, wide: 36 };
export function fieldAt(x: number, z: number) {
  const c = Math.cos(fields.angle),
    s = Math.sin(fields.angle);
  const u = x * c + z * s,
    v = -x * s + z * c;
  const row = Math.floor(v / fields.wide);
  const shift = (((row % 2) + 2) % 2) * fields.long * 0.5;
  const col = Math.floor((u + shift) / fields.long);
  const fu = u + shift - col * fields.long,
    fv = v - row * fields.wide;
  // Metres to the nearest field boundary.
  const edge = Math.min(fu, fields.long - fu, fv, fields.wide - fv);
  return {
    col,
    row,
    edge,
    alongU: Math.min(fu, fields.long - fu) < edge + 1e-6,
  };
}

// What is growing in a field, by its place in the grid. Worked in small
// whole numbers, so the shader (src/landShading.ts) gets the very same
// answer and the blades that stand there match the ground under them.
export type Crop = "wheat" | "plough" | "greens" | "stubble" | "fallow" | "ley";
export const cropShare: [Crop, number][] = [
  ["wheat", 0.24],
  ["plough", 0.37],
  ["greens", 0.53],
  ["stubble", 0.68],
  ["fallow", 0.79],
  ["ley", 1],
];
export const fieldRoll = (col: number, row: number) =>
  ((((col * 7 + row * 13 + col * row * 3) % 23) + 23) % 23) / 23;
export function cropIn(col: number, row: number): Crop {
  const r = fieldRoll(col, row);
  return cropShare.find(([, to]) => r < to)![0];
}

// Planting outside the towns.
export type TreeKind =
  | "oak"
  | "beech"
  | "pine"
  | "poplar"
  | "bush"
  // Those that grew up in a wood, drawn up tall by the shade of the rest,
  // and what grows under them.
  | "highoak"
  | "highbeech"
  | "fir"
  | "birch"
  | "sapling"
  | "hazel";
export type Tree = {
  x: number;
  y: number;
  z: number;
  scale: number;
  turn: number;
  kind: TreeKind;
  // Its place in the order trees are left out in as the cover thins, 0..1.
  rank: number;
  // Whether it is one of a wood, which thins less than the open country.
  wood?: boolean;
};
// Trees keep this far beyond the towns, so no crown leans over into one.
export const treeMargin = 9;
// Trees are modelled within this far of the eye; past it the terrain paints
// the forest.
export const treeReach = 640;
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
// Trees stand one to a square of this lattice at most, worked out a tile of
// squares at a time as the player comes within sight of it, and are the
// same however they are come upon.
export const treeStep = 8.5,
  treeTile = 16;
export const treeSpan = treeStep * treeTile;
// Asked again and again by what grows between them, so each is kept.
const latticed = new Map<number, Tree | undefined>();
function treeIn(i: number, j: number) {
  const k = (i + 4096) * 8192 + j + 4096;
  let t = latticed.get(k);
  if (!t && !latticed.has(k)) latticed.set(k, (t = treeAt(i, j)));
  return t;
}
// Where nothing may grow.
function barred(x: number, z: number) {
  if (beyond(x, z) < treeMargin) return true;
  if (Math.hypot(x - castle.x, z - castle.z) < castle.radius + 6) return true;
  if (Math.hypot(x - windmill.x, z - windmill.z) < 14) return true;
  // Nothing grows through the riverside quarter.
  if (
    x > riverside.x0 - treeMargin &&
    x < riverside.x1 + treeMargin &&
    z > riverside.south - treeMargin &&
    z < riverside.top + treeMargin
  )
    return true;
  // Nor on the road, the side tracks and the horse lines at their ends.
  if (roadDistance(x, z) < 10 || spurDistance(x, z) < 14) return true;
  if (yardDistance(x, z) < 17) return true;
  return riverDistance(x, z) < river.half + 3;
}
function treeAt(i: number, j: number): Tree | undefined {
  const x = (i + 0.5 + (hash(i, j, 71) - 0.5) * 0.9) * treeStep,
    z = (j + 0.5 + (hash(i, j, 72) - 0.5) * 0.9) * treeStep,
    roll = hash(i, j, 73),
    pick = hash(i, j, 74);
  if (barred(x, z)) return;
  const dr = riverDistance(x, z);
  const land = landAt(x, z);
  if (land.slope > 1.2) return;
  const wood = woodAt(x, z, land.forest);
  if (wood > 0.45) {
    if (roll >= 0.94 || trailDistance(x, z) < 1.9) return;
    return standingAt(x, z, land.h, woodKind(x, z, land.h, wood, pick), i, j);
  }
  // Few in a glade, and more in the skirts of a wood.
  let chance = Math.min(
      land.forest * 0.92,
      0.12 + 0.8 * Math.max(wood, 1 - smooth(0.4, 0.7, land.forest)),
    ),
    kind: TreeKind;
  const highland = smooth(45, 150, land.h);
  kind = pick < 0.15 + highland * 0.75 ? "pine" : pick < 0.6 ? "oak" : "beech";
  // Hedgerows and the odd field tree along field boundaries.
  if (land.farm > 0.5 && fieldAt(x, z).edge < 2.6) {
    chance = Math.max(chance, 0.55);
    kind = pick < 0.7 ? "bush" : pick < 0.9 ? "oak" : "beech";
  }
  // Poplars along the river banks.
  if (dr < river.half + 16 && land.h < 6) {
    chance = Math.max(chance, 0.32);
    kind = pick < 0.6 ? "poplar" : "oak";
  }
  // Lone trees in the meadows.
  chance = Math.max(chance, 0.012);
  if (roll >= chance) return;
  return standingAt(x, z, land.h, kind, i, j);
}
const woodland = new Set<TreeKind>([
  "highoak",
  "highbeech",
  "fir",
  "birch",
  "sapling",
  "hazel",
]);
// Those too slight to be in anyone's way, or to perch in.
export const slight = (k: TreeKind) =>
  k === "bush" || k === "sapling" || k === "hazel";
function standingAt(
  x: number,
  z: number,
  h: number,
  kind: TreeKind,
  i: number,
  j: number,
): Tree {
  const wood = woodland.has(kind),
    inside = x > edge.x0 && x < edge.x1 && z > edge.z0 && z < edge.z1;
  // On the ground as it is drawn and walked on, where it is.
  if (inside) h = sheer(x, z) ? heightAt(x, z) : lattice(x, z).h;
  return {
    x,
    // Sunk a little further out in the hills, where the land is drawn more
    // coarsely.
    y: h - (inside ? 0.15 : 0.45),
    z,
    scale:
      kind === "bush"
        ? 0.7 + hash(i, j, 75) * 0.55
        : wood
          ? 0.82 + hash(i, j, 75) * 0.36
          : 0.75 + hash(i, j, 75) * 0.55,
    turn: hash(i, j, 76) * Math.PI * 2,
    kind,
    rank: hash(i, j, 77),
    ...(wood && { wood }),
  };
}
// What grows at a place in a wood: conifers on the high ground and in dark
// stands of their own, birch where the light gets in, oak and beech between.
function woodKind(
  x: number,
  z: number,
  h: number,
  wood: number,
  pick: number,
): TreeKind {
  const conifers =
      smooth(0.56, 0.7, noise(x / 92, z / 92, 93)) * 0.9 +
      smooth(45, 130, h) * 0.75,
    light =
      smooth(0.6, 0.74, noise(x / 34, z / 34, 94)) * 0.75 +
      (1 - smooth(0.5, 0.95, wood)) * 0.35;
  if (pick < conifers) return "fir";
  const rest = (pick - conifers) / Math.max(0.01, 1 - conifers);
  if (rest < light) return "birch";
  const oaks = smooth(0.35, 0.65, noise(x / 70, z / 70, 95));
  return (rest - light) / Math.max(0.01, 1 - light) < 0.2 + 0.6 * oaks
    ? "highoak"
    : "highbeech";
}
// Between them, on a lattice twice as fine, stands the rest of the wood.
const woodStep = treeStep / 2;
function treeBetween(i: number, j: number): Tree | undefined {
  const x = (i + 0.5 + (hash(i, j, 171) - 0.5) * 0.52) * woodStep,
    z = (j + 0.5 + (hash(i, j, 172) - 0.5) * 0.52) * woodStep,
    roll = hash(i, j, 173);
  if (roll >= 0.86 || beyond(x, z) < 24) return;
  const { h, gx, gz } = lattice(x, z),
    land = landAt(x, z, h, Math.hypot(gx, gz)),
    wood = woodAt(x, z, land.forest);
  if (wood <= 0.25 || roll >= 0.86 * smooth(0.2, 0.6, wood)) return;
  if (land.slope > 1.2 || barred(x, z)) return;
  const way = trailDistance(x, z);
  if (way < 1.7) return;
  // Trees that have made it to the light, and those waiting under them.
  const tall = roll < 0.52 * wood,
    room = tall ? 2.9 : 1.7,
    a = Math.floor(x / treeStep),
    b = Math.floor(z / treeStep);
  for (let u = a - 1; u <= a + 1; u++)
    for (let v = b - 1; v <= b + 1; v++) {
      const t = treeIn(u, v);
      if (t && Math.hypot(t.x - x, t.z - z) < room) return;
    }
  const pick = hash(i, j, 174),
    kind = tall
      ? woodKind(x, z, land.h, wood, pick)
      : // Hazel likes the edges and the light; under firs little grows.
        woodKind(x, z, land.h, 1, 0.35) === "fir" && pick < 0.6
        ? undefined
        : pick < 0.35 + 0.4 * (1 - wood)
          ? "hazel"
          : "sapling";
  return kind && standingAt(x, z, land.h, kind, i + 40000, j - 40000);
}
const treeTiles = new Map<number, Tree[]>();
const treeKey = (a: number, b: number) => (a + 512) * 1024 + b + 512;
export const treesKnown = (a: number, b: number) =>
  treeTiles.has(treeKey(a, b));
// The trees of a tile, all of them whatever the cover.
export function treesOf(a: number, b: number) {
  const k = treeKey(a, b);
  let list = treeTiles.get(k);
  if (list) return list;
  treeTiles.set(k, (list = []));
  for (let i = a * treeTile; i < (a + 1) * treeTile; i++)
    for (let j = b * treeTile; j < (b + 1) * treeTile; j++) {
      const t = treeIn(i, j);
      if (t) list.push(t);
    }
  for (let i = a * treeTile * 2; i < (a + 1) * treeTile * 2; i++)
    for (let j = b * treeTile * 2; j < (b + 1) * treeTile * 2; j++) {
      const t = treeBetween(i, j);
      if (t) list.push(t);
    }
  return list;
}
// Whether a trunk stands within `r` metres of a point, whatever the cover:
// asked of the lattice itself, so no tile need be worked out for it.
export function treeNear(x: number, z: number, r: number) {
  const i0 = Math.floor(x / treeStep),
    j0 = Math.floor(z / treeStep);
  for (let i = i0 - 1; i <= i0 + 1; i++)
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const t = treeIn(i, j);
      if (t && t.kind !== "bush" && Math.hypot(t.x - x, t.z - z) < r + 0.5)
        return true;
    }
  const n = Math.ceil((r + 0.5) / woodStep),
    u0 = Math.floor(x / woodStep),
    v0 = Math.floor(z / woodStep);
  for (let u = u0 - n; u <= u0 + n; u++)
    for (let v = v0 - n; v <= v0 + n; v++) {
      const t = treeBetween(u, v);
      if (t && Math.hypot(t.x - x, t.z - z) < r + 0.5) return true;
    }
  return false;
}
// How much of the forest stands, 0..1, by the graphics preset: what is not
// drawn is not walked into either.
export const cover = { density: 1 };
// A wood is still a wood when the picture is made cheaper: it keeps more of
// its trees than the hedges and the meadows do.
export const woodShare = (density: number) =>
  density <= 0 ? 0 : Math.min(1, 0.44 + 0.62 * density);
// Whether a tree stands at the cover there is, or at another.
export const stands = (t: Tree, density = cover.density) =>
  t.rank < (t.wood ? woodShare(density) : density);
// Every tree within `reach` of a point.
export function landscapeTrees(density = 1, x = 0, z = 0, reach = treeReach) {
  const trees: Tree[] = [];
  if (density <= 0) return trees;
  const t = treeSpan;
  for (let a = Math.floor((x - reach) / t); a <= (x + reach) / t; a++)
    for (let b = Math.floor((z - reach) / t); b <= (z + reach) / t; b++)
      for (const tree of treesOf(a, b))
        if (
          stands(tree, density) &&
          Math.hypot(tree.x - x, tree.z - z) <= reach
        )
          trees.push(tree);
  return trees;
}
// Which of its kind's shapes a tree has (src/treeModels.ts), by its number of
// them. Pines run in stands: spruce here, Scots pine there.
export function shapeOf(t: Tree, shapes: number) {
  const roll =
    t.kind === "pine"
      ? smooth(0.42, 0.58, noise(t.x / 85, t.z / 85, 91)) * 0.9 +
        ((t.rank * 57.1) % 1) * 0.1
      : (t.rank * 57.1) % 1;
  return Math.min(shapes - 1, Math.floor(roll * shapes));
}
// How much taller or squatter a tree stands than its model.
export const stretchOf = (t: Tree) => 0.9 + ((t.turn * 37) % 1) * 0.2;
// The trunk in the way of a body of radius `r`, for the walker and the
// horse. Bushes are pushed through.
const girth: { [k in TreeKind]: number } = {
  oak: 0.46,
  beech: 0.34,
  pine: 0.28,
  poplar: 0.26,
  bush: 0,
  highoak: 0.4,
  highbeech: 0.33,
  fir: 0.29,
  birch: 0.2,
  sapling: 0,
  hazel: 0,
};
export const girthOf = (t: Tree) => girth[t.kind] * t.scale;
// The trees of a tile by squares the size of the lattice's, so that whoever
// asks what is in the way is told of the few about them and not of a wood.
const treeSquares = new Map<number, Tree[][]>();
function squaresOf(a: number, b: number) {
  const k = treeKey(a, b);
  let s = treeSquares.get(k);
  if (s) return s;
  s = [];
  for (const t of treesOf(a, b)) {
    // A few stand a hand's breadth over the line.
    const i = clamp(Math.floor(t.x / treeStep) - a * treeTile, 0, treeTile - 1),
      j = clamp(Math.floor(t.z / treeStep) - b * treeTile, 0, treeTile - 1);
    (s[i * treeTile + j] ??= []).push(t);
  }
  treeSquares.set(k, s);
  return s;
}
// Calls back for each tree in the squares within `reach` of a point that
// stands at the cover there is, until it is told to stop.
export function treesAbout(
  x: number,
  z: number,
  reach: number,
  each: (t: Tree) => boolean | void,
) {
  if (cover.density <= 0) return;
  const i1 = Math.floor((x + reach) / treeStep),
    j1 = Math.floor((z + reach) / treeStep);
  for (let i = Math.floor((x - reach) / treeStep); i <= i1; i++)
    for (let j = Math.floor((z - reach) / treeStep); j <= j1; j++) {
      const a = Math.floor(i / treeTile),
        b = Math.floor(j / treeTile),
        list = squaresOf(a, b)[(i - a * treeTile) * treeTile + j - b * treeTile];
      if (list) for (const t of list) if (stands(t) && each(t)) return;
    }
}
export function trunkAt(x: number, z: number, r: number) {
  if (cover.density <= 0 || beyond(x, z) < treeMargin - 2) return;
  let found: { x: number; y: number; z: number; r: number } | undefined;
  treesAbout(x, z, r + 0.65, (t) => {
    const g = girthOf(t);
    if (!g || Math.hypot(t.x - x, t.z - z) >= g + r) return;
    found = { x: t.x, y: t.y, z: t.z, r: g };
    return true;
  });
  return found;
}

// Planting inside the town. Nothing here collides: grass, flowers,
// bushes and moss are drawn only.
const wide = (b: Box) => Math.max(b.w, b.d) >= 100;
// Every collision box, whether or not the city has been installed yet.
function obstacles() {
  const all = new Set<Box>(solids);
  for (const c of city.values()) for (const b of c.solid) all.add(b);
  return [...all].filter((b) => !wide(b));
}
function footprint(b: Box, x: number, z: number, margin: number) {
  const side = b.cross ? z - b.z : x - b.x,
    run = b.cross ? x - b.x : z - b.z;
  return (
    Math.abs(side) <= b.w / 2 + margin &&
    Math.abs(run) <= (b.d * Math.cos(b.angle)) / 2 + margin
  );
}
// Boxes bucketed by the 4 metre cells their footprint covers, so a
// placement test only looks at its neighbours.
export class BoxIndex {
  private cells = new Map<number, Box[]>();
  constructor(boxes: Box[], reach = 2) {
    for (const b of boxes) {
      const hx = (b.cross ? b.d : b.w) / 2 + reach,
        hz = (b.cross ? b.w : b.d) / 2 + reach;
      for (
        let i = Math.floor((b.x - hx) / 4);
        i <= Math.floor((b.x + hx) / 4);
        i++
      )
        for (
          let j = Math.floor((b.z - hz) / 4);
          j <= Math.floor((b.z + hz) / 4);
          j++
        ) {
          const key = i * 4096 + j;
          const list = this.cells.get(key);
          if (list) list.push(b);
          else this.cells.set(key, [b]);
        }
    }
  }
  near(x: number, z: number) {
    return this.cells.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) ?? [];
  }
}
let solidIndex: { count: number; index: BoxIndex } | undefined;
function solidsNear() {
  // Rebuilt when the solids change; the town is large, so not looked
  // through again on every call.
  if (!solidIndex || solidIndex.count !== solids.length)
    solidIndex = { count: solids.length, index: new BoxIndex(obstacles()) };
  return solidIndex.index;
}
// Whether a solid stands on the ground here: its underside is lower than
// `below`. Tree canopies and roofs overhead do not count.
export function blocked(
  x: number,
  z: number,
  margin = 0,
  below = 1.2,
  index = solidsNear(),
) {
  return index
    .near(x, z)
    .some(
      (b) =>
        b.y - b.h / 2 - Math.abs(Math.sin(b.angle) * b.d) / 2 < below &&
        footprint(b, x, z, margin),
    );
}
// Painted strips on the ground: roads, carpets, lines and markings. Whole
// squares of paving and the park lawns are not paths.
export function paths() {
  const flat = [...decor];
  for (const c of city.values()) flat.push(...c.detail);
  return flat.filter(
    (b) => b.y < 0.1 && b.h < 0.06 && Math.min(b.w, b.d) <= 6 && !b.angle,
  );
}
let pathIndex: BoxIndex | undefined;
export function onPath(
  x: number,
  z: number,
  margin = 0.15,
  index = (pathIndex ??= new BoxIndex(paths())),
) {
  return index.near(x, z).some((b) => footprint(b, x, z, margin));
}
// The park lawns: the square greens the district paints round its parks.
export const parkLawns = [...city.values()]
  .flatMap((c) => c.detail)
  .filter(
    (b) =>
      b.y < 0.1 &&
      b.h < 0.05 &&
      b.w === b.d &&
      b.w > 16 &&
      b.w < 30 &&
      !b.angle,
  )
  .map((b) => ({ x: b.x, z: b.z, half: b.w / 2 }));
// The small lawn south of the yard.
export const yardLawn = lawns.find((l) => l.x === 0)!;
export type Spot = {
  x: number;
  z: number;
  // Scale, turn about the vertical, and a 0..1 tint pick.
  scale: number;
  turn: number;
  tint: number;
};
export type Flower = Spot & { kind: number };
// Every solid that stands on the ground in town, with its footprint.
const buildings = (boxes: Box[]) =>
  boxes.filter(
    (b) => !b.angle && b.y - b.h / 2 < 0.05 && b.h >= 2 && b.w >= 1 && b.d >= 1,
  );
export function townPlanting(density = 1, seed = 3) {
  const next = random(seed);
  const boxes = obstacles(),
    solid = solidsNear(),
    strips = new BoxIndex(paths());
  const clear = (x: number, z: number, margin: number) =>
    !blocked(x, z, margin, 1, solid) && !onPath(x, z, 0.12, strips);
  const grass: Spot[] = [],
    flowers: Flower[] = [],
    bushes: Spot[] = [],
    moss: Spot[] = [];
  const spot = (x: number, z: number, scale: number): Spot => ({
    x,
    z,
    scale,
    turn: next() * Math.PI * 2,
    tint: next(),
  });
  const lawnAreas = [
    ...parkLawns.map((p) => ({ ...p, round: false })),
    { x: yardLawn.x, z: yardLawn.z, half: yardLawn.r, round: true },
  ];
  // Grass clumps, thinner towards the lawn edges.
  const perMetre = 7 * density;
  for (const a of lawnAreas) {
    const n = Math.round((2 * a.half) ** 2 * perMetre);
    for (let i = 0; i < n; i++) {
      const x = a.x + (next() * 2 - 1) * (a.half - 0.3),
        z = a.z + (next() * 2 - 1) * (a.half - 0.3);
      const edge = a.round
        ? a.half - Math.hypot(x - a.x, z - a.z)
        : a.half - Math.max(Math.abs(x - a.x), Math.abs(z - a.z));
      if (edge < 0.2 || next() > smooth(0.2, 1.4, edge)) continue;
      if (!clear(x, z, 0.12)) continue;
      grass.push(spot(x, z, 0.7 + next() * 0.6));
    }
    // Drifts of wildflowers.
    const drifts = Math.round(((2 * a.half) ** 2 / 40) * Math.min(1, density));
    for (let d = 0; d < drifts; d++) {
      const cx = a.x + (next() * 2 - 1) * (a.half - 1.5),
        cz = a.z + (next() * 2 - 1) * (a.half - 1.5),
        kind = Math.floor(next() * 4);
      const count = 6 + Math.floor(next() * 14 * Math.min(1.3, density));
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(next()) * 1.6,
          t = next() * Math.PI * 2;
        const x = cx + Math.cos(t) * r,
          z = cz + Math.sin(t) * r;
        const edge = a.round
          ? a.half - Math.hypot(x - a.x, z - a.z)
          : a.half - Math.max(Math.abs(x - a.x), Math.abs(z - a.z));
        if (edge < 0.4 || !clear(x, z, 0.12)) continue;
        flowers.push({ ...spot(x, z, 0.8 + next() * 0.5), kind });
      }
    }
    // Shrubs, kept off the lawn edges and clear of trunks and walls.
    if (a.round) continue;
    for (let i = 0; i < 9; i++) {
      const x = a.x + (next() * 2 - 1) * (a.half - 2),
        z = a.z + (next() * 2 - 1) * (a.half - 2);
      if (!clear(x, z, 1)) continue;
      bushes.push(spot(x, z, 0.65 + next() * 0.6));
    }
  }
  // Weeds and moss at the foot of walls, on the paving.
  const base = (x: number, z: number, nx: number, nz: number, from = 0.12) => {
    const out = from + next() * 0.22;
    const px = x + nx * out,
      pz = z + nz * out;
    if (Math.max(Math.abs(px), Math.abs(pz)) > townEdge - 0.5) return;
    if (!clear(px, pz, 0.03)) return;
    if (next() < 0.35) moss.push(spot(px, pz, 0.6 + next() * 0.8));
    else grass.push(spot(px, pz, 0.35 + next() * 0.35));
  };
  const along = 0.9 / Math.max(0.3, density);
  for (const b of buildings(boxes)) {
    const hx = b.cross ? b.d / 2 : b.w / 2,
      hz = b.cross ? b.w / 2 : b.d / 2;
    for (const [sx, sz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const length = sx ? hz * 2 : hx * 2;
      for (let t = -length / 2; t < length / 2; t += along) {
        if (noise((b.x + t) / 4, (b.z + t) / 4, 13) < 0.45) continue;
        const x = b.x + (sx ? sx * hx : t),
          z = b.z + (sz ? sz * hz : t);
        base(x, z, sx, sz);
      }
    }
  }
  return { grass, flowers, bushes, moss };
}
// The district's box trees: a slim trunk standing on the ground with a
// square crown above. They get a leafy crown drawn around them.
export function parkTrees() {
  const found: { x: number; z: number; trunk: number; crown: Box }[] = [];
  const boxes = obstacles();
  for (const t of boxes) {
    if (t.angle || t.w > 0.7 || t.d > 0.7 || t.y - t.h / 2 > 0.05) continue;
    if (t.h < 2 || t.h > 5) continue;
    const crown = boxes.find(
      (c) =>
        Math.abs(c.x - t.x) < 0.01 &&
        Math.abs(c.z - t.z) < 0.01 &&
        c.w > 2.5 &&
        c.w < 4 &&
        Math.abs(c.y - c.h / 2 - (t.y + t.h / 2)) < 0.4,
    );
    if (crown) found.push({ x: t.x, z: t.z, trunk: t.h, crown });
  }
  return found;
}
