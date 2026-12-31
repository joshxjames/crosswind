import { decor, solids, type Box } from "./world";
import { city, lawns } from "./district";
import { river, riverDistance, riverSlope, riverZ } from "./riverCourse";
import { quarter as riverside, riversideGround } from "./riverside";

// The countryside around the town and the planting inside it. Pure
// arithmetic, kept free of the renderer so placement can be unit tested:
// the terrain height, where fields, forest and the river lie, and where
// trees, grass, flowers, moss and ivy may grow.

// The boundary walls stand on x and z = ±128 and are a metre thick.
export const wallInner = 127.5,
  wallOuter = 128.5;
// The masonry dressing on the walls stands proud of their faces: a plinth
// to 1.45 m, pilasters 1.6 m wide every 16 m and string courses at 12 and
// 24 m (src/architecture.ts). Plants keep clear of it.
export const wallDress = { plinth: 1.45, out: 0.13, pilasterEvery: 16 };
const nearPilaster = (t: number) => {
  const m = (((t - 8) % 16) + 16) % 16;
  return Math.min(m, 16 - m) < 1.05;
};
// Metres beyond the walls, measured square to them. Zero or less is inside.
export const beyond = (x: number, z: number) =>
  Math.max(Math.abs(x), Math.abs(z)) - wallOuter;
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
// Sharp crests where the noise crosses its middle: mountain ridges.
function ridged(x: number, z: number, octaves: number, seed = 0) {
  let sum = 0,
    amp = 0.5,
    total = 0,
    weight = 1;
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.abs(noise(x, z, seed + o * 17) * 2 - 1);
    n *= n * weight;
    weight = clamp(n * 1.6);
    sum += n * amp;
    total += amp;
    const nx = x * 1.7 - z * 1.1 + 3.1,
      nz = x * 1.1 + z * 1.7 + 1.9;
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
// the town walls, and a windmill on a rise to the north east.
export const castle = { x: -290, z: 395, top: 112, radius: 36 };
export const windmill = { x: 330, z: 250 };
// Ground height outside the walls. Inside the walls the ground is flat.
export function heightAt(x: number, z: number) {
  const e = beyond(x, z);
  if (e <= 0) return 0;
  const r = Math.hypot(x, z);
  // Meadow at the foot of the walls, rolling into hills, then highland
  // and a ring of mountains on the horizon.
  let h = (fbm(x / 190, z / 190, 4, 3) - 0.4) * 44 * smooth(4, 150, e);
  h +=
    Math.pow(fbm(x / 520 + 7.3, z / 520 - 2.1, 4, 5), 1.5) *
    300 *
    smooth(70, 520, e);
  const ridge = ridged(x / 820, z / 820, 5, 9);
  h += ridge * ridge * 700 * smooth(600, 1500, r);
  // The castle crag: a plateau with steep, broken sides.
  const dc = Math.hypot(x - castle.x, z - castle.z);
  const crag =
    castle.top * (1 - smooth(castle.radius, castle.radius + 170, dc)) +
    (dc > castle.radius ? (noise(x / 14, z / 14, 41) - 0.5) * 14 : 0);
  h = Math.max(h, crag - 2 * smooth(castle.radius - 6, castle.radius, dc));
  // The windmill rise.
  const dw = Math.hypot(x - windmill.x, z - windmill.z);
  h = Math.max(h, 62 * (1 - smooth(10, 160, dw)));
  // The river valley.
  const dr = riverDistance(x, z);
  // A gentle shelf from each bank a swimmer can wade out on, then a
  // channel down the middle deep enough to dive in: 4.5 m at the deepest.
  const bed =
    river.level -
    1.1 * (1 - clamp(dr / river.half)) -
    3.4 * smooth(river.half * 0.72, river.half * 0.2, dr);
  h = mix(bed, h, smooth(river.half - 2, river.half + 90, dr));
  // The foot of the walls stays level with the town ground, and the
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
export function landAt(
  x: number,
  z: number,
  h = heightAt(x, z),
  slope = slopeAt(x, z, h),
): Land {
  const e = beyond(x, z),
    r = Math.hypot(x, z);
  const dr = riverDistance(x, z),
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
    smooth(castle.radius + 4, castle.radius + 30, dc);
  const farm =
    (1 - smooth(0.25, 0.45, forest)) *
    (1 - smooth(0.12, 0.2, slope)) *
    (1 - smooth(40, 70, h)) *
    smooth(14, 30, e) *
    (1 - smooth(560, 700, r)) *
    smooth(river.half + 10, river.half + 22, dr);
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

// Planting outside the walls.
export type TreeKind = "oak" | "beech" | "pine" | "poplar" | "bush";
export type Tree = {
  x: number;
  y: number;
  z: number;
  scale: number;
  turn: number;
  kind: TreeKind;
};
// Trees keep this far beyond the walls, so no crown leans over into town.
export const treeMargin = 9;
// Out to here trees are modelled; past it the terrain paints the forest.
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
export function landscapeTrees(density = 1, seed = 7): Tree[] {
  const trees: Tree[] = [];
  if (density <= 0) return trees;
  const next = random(seed);
  const step = 8.5 / Math.sqrt(density);
  for (let gx = -treeReach; gx <= treeReach; gx += step)
    for (let gz = -treeReach; gz <= treeReach; gz += step) {
      const x = gx + (next() - 0.5) * step * 0.9,
        z = gz + (next() - 0.5) * step * 0.9,
        roll = next(),
        pick = next(),
        size = next(),
        turn = next() * Math.PI * 2;
      if (beyond(x, z) < treeMargin || Math.hypot(x, z) > treeReach) continue;
      if (Math.hypot(x - castle.x, z - castle.z) < castle.radius + 6) continue;
      if (Math.hypot(x - windmill.x, z - windmill.z) < 14) continue;
      // Nothing grows through the riverside quarter or over its walls.
      if (
        x > riverside.x0 - treeMargin &&
        x < riverside.x1 + treeMargin &&
        z > riverside.south - treeMargin &&
        z < riverside.top + treeMargin
      )
        continue;
      const dr = riverDistance(x, z);
      if (dr < river.half + 3) continue;
      const land = landAt(x, z);
      if (land.slope > 1.2) continue;
      let chance = land.forest * 0.92,
        kind: TreeKind;
      const highland = smooth(45, 150, land.h);
      kind =
        pick < 0.15 + highland * 0.75 ? "pine" : pick < 0.6 ? "oak" : "beech";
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
      if (roll >= chance) continue;
      trees.push({
        x,
        y: land.h - 0.15,
        z,
        scale: (kind === "bush" ? 0.7 : 0.75) + size * 0.55,
        turn,
        kind,
      });
    }
  return trees;
}

// Planting inside the walls. Nothing here collides: grass, flowers,
// bushes, moss and ivy are drawn only.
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
    if (Math.max(Math.abs(px), Math.abs(pz)) > wallInner - 0.04) return;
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
  for (const sign of [-1, 1])
    for (let t = -wallInner + 0.5; t < wallInner - 0.5; t += along * 0.8) {
      if (noise(t / 5, sign * 9, 29) < 0.35) continue;
      const from = wallDress.out + (nearPilaster(t) ? 0.14 : 0.02);
      base(sign * wallInner, t, -sign, 0, from);
      base(t, sign * wallInner, 0, -sign, from);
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
// Ivy climbing the inside of the town walls, as leaves: position on the
// wall face, the outward normal, size and tint.
export type Leaf = {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  size: number;
  tint: number;
};
export function ivy(density = 1, seed = 11): Leaf[] {
  const next = random(seed);
  const leaves: Leaf[] = [];
  // How far a leaf stands off the wall face: over the plinth and the
  // pilasters it rides on their faces.
  const off = (t: number, y: number) =>
    y < wallDress.plinth || nearPilaster(t) ? wallDress.out + 0.03 : 0.03;
  const faces = [
    { nx: -1, nz: 0, at: (t: number, o: number) => [wallInner - o, t] },
    { nx: 1, nz: 0, at: (t: number, o: number) => [-wallInner + o, t] },
    { nx: 0, nz: -1, at: (t: number, o: number) => [t, wallInner - o] },
    { nx: 0, nz: 1, at: (t: number, o: number) => [t, -wallInner + o] },
  ];
  for (const f of faces) {
    const patches = Math.round(7 * Math.min(1.3, density));
    for (let p = 0; p < patches; p++) {
      const centre = (next() * 2 - 1) * (wallInner - 6);
      const tall = 3 + next() * 8.5;
      // A few vines climb from the ground and branch out as they rise.
      const vines = 6 + Math.floor(next() * 6);
      for (let v = 0; v < vines; v++) {
        let t = centre + (next() - 0.5) * 4.5,
          y = 0;
        const top = tall * (0.5 + next() * 0.5);
        while (y < top) {
          y += 0.07 + next() * 0.08;
          t += (next() - 0.5) * 0.18 + Math.sin(y * 1.3 + v) * 0.03;
          const spread = 0.18 + (y / top) * 0.55;
          for (let k = 0; k < 3; k++) {
            if (next() > 0.8 * density + 0.2) continue;
            const along = t + (next() - 0.5) * spread * 2,
              ly = y + (next() - 0.5) * 0.1;
            const [x, z] = f.at(along, off(along, ly));
            if (Math.abs(f.nx ? z : x) > wallInner - 0.3) continue;
            // None over the open South Gate.
            if (f.nz > 0 && Math.abs(x) < 4.6) continue;
            leaves.push({
              x,
              y: ly,
              z,
              nx: f.nx,
              nz: f.nz,
              size: 0.12 + next() * 0.09,
              tint: next(),
            });
          }
        }
      }
    }
  }
  return leaves;
}
