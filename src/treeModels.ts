import { barkAt, barkRepeat, sprayAt, spraysOf, type Bark, type Species } from "./foliage";
import { logModel } from "./logs";

// The shapes of trees, grown in code. Pure geometry, so it can be drawn and
// tested without a renderer.
//
// Broadleaved trees grow by space colonisation (Runions, Lane and
// Prusinkiewicz, "Modeling Trees with a Space Colonization Algorithm", 2007):
// buds reach for points of light scattered through the space the crown will
// fill, each point drawing the nearest bud until one gets there. It gives the
// forks, the gaps and the unevenness of real crowns without any being drawn
// by hand. Wood is as thick as what it carries (da Vinci's rule: a limb's
// section is the sum of its branches'). Conifers are set out in whorls about
// a straight stem, as they grow.
//
// Leaves are cards from the picture in src/foliage.ts, one to a twig's end,
// lit as the rounded crown they are part of and not as flat sheets.

export type TreeGeo = {
  p: number[];
  n: number[];
  // Colour, with how far the light is kept off as its brightness.
  c: number[];
  // (kind, bend): kind 0 is wood and 1 leaves; bend scales the sway.
  a: number[];
  uv: number[];
  i: number[];
};
type Vec = [number, number, number];
const empty = (): TreeGeo => ({ p: [], n: [], c: [], a: [], uv: [], i: [] });
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

// A joint of the wood: where it is, what it grows from and how thick it is.
type Joint = { at: Vec; from: number; r: number; tips: number };
// What a tree of a kind is like.
type Habit = {
  species: Species;
  bark: Bark;
  height: number;
  // Radius of the trunk at the ground.
  girth: number;
  // Metres of clear trunk under the crown.
  clear: number;
  // Whether a point of the unit cube, x and z from -1 to 1 and y from 0 to
  // 1 up the crown, is inside it, and how wide the crown is.
  wide: number;
  crown: (r: number, y: number) => boolean;
  // Points of light in it.
  light: number;
  // Metres a shoot grows at a time, how near a point has to be come to, and
  // how strongly shoots turn up.
  step: number;
  reach: number;
  up: number;
  // Stems from the ground.
  stems: number;
  // How large a spray is, along its twig, in metres, and how many twigs carry
  // one.
  spray: number;
  leafy: number;
  // Sprays to a twig's end.
  tuft: number;
  seed: number;
  // The bark's own shade over the picture's, for a kind that has no strip of
  // its own, and how many sprays go into one of the lighter model.
  skin?: number;
  spread?: number;
  // Whether its thin wood is drawn close by, or left out as lost in leaves.
  twiggy?: boolean;
};
// Where the wood of a broadleaved tree goes.
function grow(h: Habit): Joint[] {
  const next = random(h.seed),
    joints: Joint[] = [],
    tall = h.height - h.clear;
  // The crown is not even: it has a few heads of leaves with gaps between.
  const heads = Array.from({ length: 7 }, (_, i): Vec => {
    const a = (i / 7) * Math.PI * 2 + next(),
      r = i ? 0.35 + next() * 0.4 : 0;
    return [Math.cos(a) * r, 0.3 + next() * 0.55, Math.sin(a) * r];
  });
  const light: Vec[] = [];
  for (let tries = 0; light.length < h.light && tries < h.light * 30; tries++) {
    const x = next() * 2 - 1,
      y = next(),
      z = next() * 2 - 1,
      r = Math.hypot(x, z);
    if (!h.crown(r, y)) continue;
    const near = Math.min(
      ...heads.map((q) => Math.hypot(q[0] - x, (q[1] - y) * 1.2, q[2] - z)),
    );
    if (next() < smooth(0.3, 0.62, near) * 0.85) continue;
    light.push([x * h.wide, h.clear + y * tall, z * h.wide]);
  }
  for (let s = 0; s < h.stems; s++) {
    const a = (s / h.stems) * Math.PI * 2 + next(),
      out = h.stems > 1 ? 0.12 + next() * 0.2 : 0;
    let at: Vec = [Math.cos(a) * out, -0.3, Math.sin(a) * out],
      from = -1;
    const lean: Vec = [
      Math.cos(a) * (h.stems > 1 ? 0.35 : 0) + (next() - 0.5) * 0.16,
      1,
      Math.sin(a) * (h.stems > 1 ? 0.35 : 0) + (next() - 0.5) * 0.16,
    ];
    const steps = Math.max(2, Math.ceil((h.clear + 0.3 + tall * 0.12) / h.step));
    for (let i = 0; i <= steps; i++) {
      joints.push({ at, from, r: 0, tips: 0 });
      from = joints.length - 1;
      const w = add(lean, [(next() - 0.5) * 0.22, 0, (next() - 0.5) * 0.22]);
      at = add(at, unit(w), (h.clear + 0.3 + tall * 0.12) / steps);
    }
  }
  // Which joint is nearest each point of light, kept as joints are added.
  const near = light.map(() => ({ j: -1, d: Infinity }));
  let known = 0;
  for (let round = 0; round < 90 && light.length; round++) {
    for (; known < joints.length; known++) {
      const { at } = joints[known];
      for (let i = 0; i < light.length; i++) {
        const d = Math.hypot(
          light[i][0] - at[0],
          light[i][1] - at[1],
          light[i][2] - at[2],
        );
        if (d < near[i].d) near[i] = { j: known, d };
      }
    }
    const pull = new Map<number, Vec>();
    for (let i = light.length - 1; i >= 0; i--) {
      if (near[i].d < h.reach) {
        light.splice(i, 1);
        near.splice(i, 1);
        continue;
      }
      const { j } = near[i],
        w = unit(sub(light[i], joints[j].at));
      pull.set(j, add(pull.get(j) ?? [0, 0, 0], w));
    }
    let grew = false;
    for (const [j, w] of pull) {
      if (joints.length > 1400) break;
      const l = Math.hypot(...w);
      if (l < 0.05) continue;
      const { from, at } = joints[j],
        // Wood keeps on the way it was going.
        along: Vec = from >= 0 ? unit(sub(at, joints[from].at)) : [0, 1, 0],
        way = unit(
          add(
            add(add(unit(w), along, 0.45), [0, 1, 0], h.up),
            [next() - 0.5, next() - 0.5, next() - 0.5],
            0.28,
          ),
        ),
        to = add(at, way, h.step);
      // Not where a shoot already is.
      if (
        joints.some(
          (o) =>
            Math.hypot(o.at[0] - to[0], o.at[1] - to[1], o.at[2] - to[2]) <
            h.step * 0.35,
        )
      )
        continue;
      joints.push({ at: to, from: j, r: 0, tips: 0 });
      grew = true;
    }
    if (!grew) break;
  }
  return joints;
}
// Thickness from the tips down, fitted to the girth at the ground.
function thicken(joints: Joint[], girth: number, power = 2.05) {
  const sum = joints.map(() => 0),
    kids = joints.map(() => 0);
  for (const j of joints) if (j.from >= 0) kids[j.from]++;
  for (let i = joints.length - 1; i >= 0; i--) {
    const j = joints[i];
    if (!kids[i]) {
      sum[i] = 1;
      j.tips = 1;
    }
    if (j.from >= 0) {
      sum[j.from] += sum[i] + 0.06;
      joints[j.from].tips += j.tips;
    }
  }
  const most = Math.max(...joints.map((j, i) => (j.from < 0 ? sum[i] : 0)));
  joints.forEach((j, i) => {
    j.r = Math.max(0.012, girth * (sum[i] / most) ** (1 / power));
  });
  return kids;
}

type Wood = { sides: (r: number) => number; least: number; skip: number };
// Puts bark on the joints: a tube along each run of them, a fork's thickest
// branch carrying on from what is under it.
function clothe(
  g: TreeGeo,
  joints: Joint[],
  bark: Bark,
  bend: (at: Vec, r: number) => number,
  shade: (at: Vec) => number,
  detail: Wood,
  flare: number,
  skin = 1,
) {
  const { u0, u1 } = barkAt(bark),
    kids: number[][] = joints.map(() => []);
  joints.forEach((j, i) => j.from >= 0 && kids[j.from].push(i));
  const starts = joints.flatMap((j, i) => (j.from < 0 ? [i] : []));
  const run = (from: number, first: number) => {
    const line = from >= 0 ? [from, first] : [first];
    for (let at = first; ; ) {
      const on = kids[at].sort((a, b) => joints[b].r - joints[a].r);
      for (const k of on.slice(1)) if (joints[k].r >= detail.least) starts2.push([at, k]);
      if (!on.length || joints[on[0]].r < detail.least) {
        if (on.length) line.push(on[0]);
        break;
      }
      line.push((at = on[0]));
    }
    if (line.length < 2) return;
    // Fewer joints where the detail is low.
    const kept = line.filter(
      (id, i) =>
        i % (joints[id].r < 0.07 ? detail.skip + 1 : detail.skip) === 0 ||
        i === line.length - 1 ||
        i === 1,
    );
    const thick = joints[line[Math.min(1, line.length - 1)]].r,
      sides = detail.sides(thick),
      half = Math.max(1, Math.round(sides / 2)),
      rounds = half * 2;
    let u: Vec = [1, 0, 0],
      along = 0,
      base = -1;
    kept.forEach((id, k) => {
      const at = joints[id].at,
        a = joints[kept[Math.max(0, k - 1)]].at,
        b = joints[kept[Math.min(kept.length - 1, k + 1)]].at,
        w = unit(sub(b, a));
      if (k === 0) u = unit(cross(Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], w));
      else {
        u = unit(add(u, w, -(u[0] * w[0] + u[1] * w[1] + u[2] * w[2])));
        along += Math.hypot(...sub(at, joints[kept[k - 1]].at));
      }
      const v = cross(w, u);
      // A branch starts inside its parent, no thicker than itself.
      let r = from >= 0 && k === 0 ? Math.min(joints[id].r, thick * 1.15) : joints[id].r;
      if (k === kept.length - 1) r *= 0.4;
      const start = g.p.length / 3,
        // A pale bark is only so on wood that has had time to turn.
        dim = shade(at) * (r > 0.035 ? skin : 1);
      // The bark goes twice round: a corner more where each time ends.
      for (let q = 0; q < rounds + 2; q++) {
        const s = q <= half ? q : q - 1,
          t = (s / rounds) * Math.PI * 2,
          c = Math.cos(t),
          n = Math.sin(t);
        // The trunk spreads into its roots, not evenly.
        const low = from < 0 ? Math.max(0, 1 - Math.max(0, at[1]) / 1.1) : 0,
          root = 1 + flare * low ** 2 * (0.75 + 0.6 * Math.sin(t * 3 + 1) ** 2),
          d: Vec = [
            u[0] * c + v[0] * n,
            u[1] * c + v[1] * n,
            u[2] * c + v[2] * n,
          ];
        const at2 = add(at, d, r * root);
        g.p.push(...at2);
        g.n.push(...unit(add(d, [0, 1, 0], low * flare * 0.3)));
        g.c.push(dim, dim, dim, 1);
        g.a.push(0, bend(at, r));
        // As large on a twig as on the trunk.
        const m = q <= half ? s / half : s / half - 1,
          share = Math.min(1, (Math.PI * r) / 1.1 + 0.12);
        g.uv.push(u0 + (u1 - u0) * m * share, along / barkRepeat);
      }
      if (base >= 0)
        for (let q = 0; q < rounds + 1; q++)
          if (q !== half)
            g.i.push(
              base + q,
              start + q,
              start + q + 1,
              base + q,
              start + q + 1,
              base + q + 1,
            );
      base = start;
    });
  };
  const starts2: [number, number][] = starts.map((s) => [-1, s]);
  while (starts2.length) run(...starts2.pop()!);
}
// One spray: a sheet from its twig outwards, folded a little along the
// middle so that it is never seen quite edge on.
function card(
  g: TreeGeo,
  at: Vec,
  along: Vec,
  across: Vec,
  long: number,
  wide: number,
  species: Species,
  pick: number,
  normal: Vec,
  shade: number,
  tone: Vec,
  bend: number,
  fold: number,
) {
  const { u0, v0, u1, v1 } = sprayAt(species, pick),
    face = unit(cross(along, across)),
    start = g.p.length / 3,
    columns = fold ? [-1, 0, 1] : [-1, 1];
  for (const y of [0, 1])
    for (const x of columns) {
      const lift = fold * (x ? 0 : 1) - fold * 0.5,
        p = add(
          add(add(at, along, y * long), across, (x * wide) / 2),
          face,
          lift * wide,
        );
      g.p.push(...p);
      // Mostly the crown's own roundness, with a little of the sheet's.
      const side = unit(add(face, across, -x * 0.5)),
        toward = side[0] * normal[0] + side[1] * normal[1] + side[2] * normal[2];
      g.n.push(...unit(add(normal, side, 0.4 * Math.sign(toward || 1))));
      const s = shade * (0.86 + 0.14 * y);
      g.c.push(tone[0] * s, tone[1] * s, tone[2] * s, 1);
      g.a.push(1, bend + y * long * 0.09);
      g.uv.push(u0 + ((x + 1) / 2) * (u1 - u0), v0 + y * (v1 - v0));
    }
  const w = columns.length;
  for (let x = 0; x + 1 < w; x++)
    g.i.push(
      start + x,
      start + x + 1,
      start + w + x + 1,
      start + x,
      start + w + x + 1,
      start + w + x,
    );
}
export type Perch = { x: number; y: number; z: number; bend: number };
// What a tree keeps out of the light: its lighter model with most of its
// sprays left out, in clumps, as real crowns let sun down between their
// heads of leaves. The sheets that stand for leaves stop far more light than
// leaves do, all the more as the light sees them: too small there for their
// gaps to show. The floor of a wood under them would lie in one even shade.
export function shading(g: TreeGeo, kept = 0.1, clump = 1.4): TreeGeo {
  const i: number[] = [];
  for (let t = 0; t < g.i.length; t += 3) {
    const v = g.i[t];
    if (g.a[v * 2] > 0.5) {
      // By where the sheet's first corner is, so that all of it goes or stays.
      const first = v - (v % 4),
        q = [0, 1, 2].map((k) => Math.floor(g.p[first * 3 + k] / clump) * 0.731),
        roll = Math.sin(q[0] * 127.1 + q[1] * 311.7 + q[2] * 74.7) * 43758.5453;
      if (roll - Math.floor(roll) > kept) continue;
    }
    i.push(g.i[t], g.i[t + 1], g.i[t + 2]);
  }
  return { ...g, i };
}
// The wood something small can run on: the stem from the ground up, then each
// bough thick enough, out from the stem; x, y, z and the radius there.
export type Bough = [number, number, number, number][];
export type Tree = {
  boughs: Bough[];
  // Close by, and further off: the same tree with fewer, larger sprays.
  near: TreeGeo;
  mid: TreeGeo;
  tall: number;
  wide: number;
  perches: Perch[];
};
type Spray = {
  at: Vec;
  along: Vec;
  long: number;
  wide: number;
  roll: number;
  pick: number;
};
// Every tree leans in the wind as the square of its height, and its twigs a
// little more than its trunk.
const swaying = (height: number, k: number) => (at: Vec, r = 0.01) =>
  (Math.max(0, at[1] - 1) / height) ** 2 * k +
  (r < 0.05 ? Math.max(0, at[1] / height) * 0.05 : 0);
// Sprays and wood put together at both sizes.
function assemble(
  species: Species,
  bark: Bark,
  joints: Joint[],
  sprays: Spray[],
  height: number,
  middle: Vec,
  round: Vec,
  sway: number,
  flare: number,
  spread: number,
  skin = 1,
  twiggy = false,
): Tree {
  const bend = swaying(height, sway),
    next = random(Math.round(height * 977) + sprays.length),
    ends = sprays.map((s) => add(s.at, s.along, s.long * 0.55));
  // How shut in a point is: the leaves over and outside it, near by.
  const closed = (at: Vec) => {
    let k = 0;
    for (const e of ends) {
      const d = sub(e, at),
        l = Math.hypot(...d);
      if (l > 2.6) continue;
      k += (0.35 + Math.max(0, d[1] / (l + 0.4))) * (1 - l / 2.6);
    }
    return k;
  };
  const shut = ends.map(closed),
    typical = [...shut].sort((a, b) => a - b)[Math.floor(shut.length * 0.92)] || 1;
  const light = (k: number, y: number) =>
    (1.06 - 0.56 * clamp(k / typical)) * (0.84 + 0.2 * clamp(y / height));
  const leaf = (g: TreeGeo, i: number, size: number, fold: number) => {
    const s = sprays[i],
      ref: Vec = Math.abs(s.along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      a = unit(cross(ref, s.along)),
      b = cross(s.along, a),
      c = Math.cos(s.roll),
      n = Math.sin(s.roll),
      across: Vec = [
        a[0] * c + b[0] * n,
        a[1] * c + b[1] * n,
        a[2] * c + b[2] * n,
      ],
      out = sub(ends[i], middle),
      normal = unit([
        out[0] / round[0] ** 2,
        out[1] / round[1] ** 2 + 0.25 / round[1],
        out[2] / round[2] ** 2,
      ]),
      warm = (next() - 0.5) * 0.16;
    card(
      g,
      // A larger one stays about the same middle, so the crown keeps its size.
      add(s.at, s.along, s.long * (0.5 - 0.62 * size)),
      s.along,
      across,
      s.long * size,
      s.wide * size,
      species,
      s.pick,
      normal,
      light(shut[i], ends[i][1]) * (0.92 + next() * 0.16),
      [1 + warm, 1, 1 - warm],
      bend(s.at),
      fold,
    );
  };
  const near = empty(),
    mid = empty(),
    dim = (at: Vec) => 0.5 + 0.5 * light(closed(at), at[1] + height * 0.4);
  clothe(
    near,
    joints,
    bark,
    bend,
    dim,
    { sides: (r) => (r > 0.2 ? 12 : r > 0.1 ? 8 : r > 0.06 ? 6 : r > 0.02 ? 4 : 2), least: twiggy ? 0.0125 : 0.026, skip: 1 },
    flare,
    skin,
  );
  sprays.forEach((_, i) => leaf(near, i, 1, 0.12));
  clothe(
    mid,
    joints,
    bark,
    bend,
    dim,
    { sides: (r) => (r > 0.2 ? 6 : 4), least: 0.07, skip: 3 },
    flare * 0.8,
    skin,
  );
  // One in so many, each as much larger as makes up for the rest.
  const every = spread;
  sprays.forEach(
    (_, i) => i % every === 0 && leaf(mid, i, Math.sqrt(every) * 0.88, 0),
  );
  let tall = 0,
    wide = 0;
  for (let i = 0; i < near.p.length; i += 3) {
    tall = Math.max(tall, near.p[i + 1]);
    wide = Math.max(wide, Math.hypot(near.p[i], near.p[i + 2]));
  }
  // Where a bird can sit: the topmost twigs, not one under another.
  const top = Math.max(...ends.map((e) => e[1])),
    perches: Perch[] = [];
  for (const i of [...ends.keys()].sort((a, b) => ends[b][1] - ends[a][1])) {
    const s = sprays[i],
      at = add(s.at, s.along, s.long * 0.5);
    if (at[1] < top * 0.55) break;
    if (perches.some((o) => Math.hypot(o.x - at[0], o.z - at[2]) < 0.6)) continue;
    perches.push({ x: at[0], y: at[1], z: at[2], bend: bend(s.at) });
  }
  return { near, mid, tall, wide, perches, boughs: boughsOf(joints) };
}
function boughsOf(joints: Joint[]): Bough[] {
  const kids: number[][] = joints.map(() => []);
  joints.forEach((j, i) => j.from >= 0 && kids[j.from].push(i));
  // Along the thickest wood until it is too thin to run on.
  const follow = (from: number[], first: number, least: number) => {
    const line = [...from, first];
    for (let at = first; ; ) {
      const on = kids[at].reduce(
        (a, b) => (a < 0 || joints[b].r > joints[a].r ? b : a),
        -1,
      );
      if (on < 0 || joints[on].r < least) return line;
      line.push((at = on));
    }
  };
  const first = joints.findIndex((j) => j.from < 0);
  if (first < 0) return [];
  const stem = follow([], first, 0.055),
    rank = new Set(stem),
    point = (i: number): Bough[number] => [...joints[i].at, joints[i].r],
    out = [stem.map(point)];
  for (const s of stem)
    for (const k of kids[s]) {
      if (rank.has(k) || joints[k].r < 0.02 || joints[k].at[1] < 1.6) continue;
      const line = follow([s], k, 0.012);
      const a = joints[s].at,
        b = joints[line[line.length - 1]].at;
      if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.1) out.push(line.map(point));
    }
  return out;
}
function broadleaf(h: Habit): Tree {
  const joints = grow(h),
    kids = thicken(joints, h.girth),
    next = random(h.seed + 5),
    sprays: Spray[] = [];
  const middle: Vec = [0, h.clear + (h.height - h.clear) * 0.36, 0];
  joints.forEach((j, i) => {
    if (j.from < 0 || j.at[1] < h.clear * 0.7) return;
    // On every end, and here and there along the thin wood behind it.
    const end = !kids[i];
    if (!end && (j.r > h.girth * 0.24 || next() > h.leafy)) return;
    const along = unit(sub(j.at, joints[j.from].at)),
      out = unit(sub(j.at, middle));
    const n = end ? h.tuft : 1;
    for (let k = 0; k < n; k++) {
      const way = unit(
          add(
            add(add(along, out, 0.55), [0, 1, 0], 0.12),
            [next() - 0.5, next() - 0.5, next() - 0.5],
            end && !k ? 0.5 : 1.9,
          ),
        ),
        long = h.spray * (0.8 + next() * 0.45);
      sprays.push({
        at: j.at,
        along: way,
        long,
        wide: long * (0.9 + next() * 0.2),
        roll: next() * Math.PI * 2,
        pick: Math.floor(next() * spraysOf(h.species)),
      });
    }
  });
  return assemble(
    h.species,
    h.bark,
    joints,
    sprays,
    h.height,
    middle,
    [h.wide, (h.height - h.clear) * 0.6, h.wide],
    h.stems > 1 ? 0.25 : 0.45,
    h.stems > 1 ? 0 : 0.75,
    h.spread ?? 4,
    h.skin,
    h.twiggy,
  );
}
// A spruce: whorls of boughs that droop under their own weight and turn up at
// the ends, shorter to the top. In a wood the lower ones have died and gone:
// `bare` metres of stem, `whorls` of boughs over it.
function spruce(
  height: number,
  seed: number,
  bare = 1.5,
  whorls = 21,
  reach = 3.25,
): Tree {
  const next = random(seed),
    joints: Joint[] = [],
    sprays: Spray[] = [],
    girth = 0.3;
  const stem: number[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    joints.push({
      at: [
        Math.sin(i * 0.9 + seed) * 0.05,
        -0.3 + (height + 0.2) * k,
        Math.cos(i * 0.7) * 0.05,
      ],
      from: i - 1,
      r: girth * (1 - k) ** 0.85 + 0.02,
      tips: 1,
    });
    stem.push(i);
  }
  // Dead stubs up the bare stem.
  for (let w = 0; bare > 3 && w < 9; w++) {
    const y = 1.7 + (w / 9) * (bare - 1.9),
      a = next() * 6.3,
      l = 0.35 + next() * 0.7,
      parent = Math.max(0, Math.round(((y + 0.3) / (height + 0.2)) * steps));
    joints.push({ at: [0, y, 0], from: parent, r: 0.032, tips: 1 });
    joints.push({
      at: [Math.cos(a) * l, y - 0.06 + next() * 0.1, Math.sin(a) * l],
      from: joints.length - 1,
      r: 0.027,
      tips: 1,
    });
  }
  const from = bare;
  for (let w = 0; w < whorls; w++) {
    const k = w / (whorls - 1),
      y = from + (height - from - 0.35) * k ** 0.93,
      // Uneven: here and there a bough is short or gone.
      long = (reach * (1 - k) ** 0.8 + 0.28) * (0.9 + next() * 0.2),
      n = Math.max(4, Math.round(7.5 - k * 3.5)),
      turn = next() * 6.3;
    for (let b = 0; b < n; b++) {
      if (next() < 0.07 && k < 0.8) continue;
      const a = turn + ((b + (next() - 0.5) * 0.5) / n) * Math.PI * 2,
        l = long * (0.75 + next() * 0.35),
        droop = 0.42 * (1 - k) - 0.35 * k,
        flat: Vec = [Math.cos(a), 0, Math.sin(a)],
        at: Vec = [0, y + (next() - 0.5) * 0.3, 0],
        parts = Math.max(1, Math.round(l / 1.15));
      let here = at,
        parent = stem[
          Math.min(steps, Math.max(0, Math.round(((y + 0.3) / (height + 0.2)) * steps)))
        ];
      for (let s = 0; s < parts; s++) {
        const t = s / parts,
          way = unit(add(flat, [0, 1, 0], -droop * (1 - t * 1.25))),
          size = l / parts,
          to = add(here, way, size);
        if (l > 1.2) {
          joints.push({ at: here, from: parent, r: 0.035 * (1 - t) + 0.012, tips: 1 });
          parent = joints.length - 1;
        }
        const wide = Math.min(size * 1.7, 1.75) * (1 - 0.18 * t);
        // Two to a length, pitched like a roof: branchlets hang from a
        // spruce's boughs, and are what is seen of it from the side.
        for (const side of [-1, 1])
          sprays.push({
            at: add(here, way, -size * 0.1),
            along: unit(add(way, [0, -1, 0], 0.12 * next())),
            long: size * 1.6,
            wide: wide * 1.1,
            roll: side * (0.42 + next() * 0.5),
            pick: Math.floor(next() * 2),
          });
        here = to;
      }
    }
  }
  // The leader.
  for (let b = 0; b < 3; b++)
    sprays.push({
      at: [0, height - 0.9, 0],
      along: [0, 1, 0],
      long: 1.3,
      wide: 0.7,
      roll: (b / 3) * Math.PI,
      pick: b,
    });
  return assemble(
    "spruce",
    "scaly",
    joints,
    sprays,
    height,
    [0, height * 0.2, 0],
    [reach * 0.8, height * 0.75, reach * 0.8],
    0.42,
    0.5,
    3,
  );
}

// One that has come down: a stem lying along z, snapped at one end and sawn or
// rotted at the other, with what is left of its boughs.
function lying(seed: number, bark: Bark): Tree {
  const next = random(seed),
    joints: Joint[] = [],
    { half, r } = logModel,
    parts = 7;
  for (let i = 0; i <= parts; i++) {
    const t = i / parts;
    joints.push({
      at: [Math.sin(t * 5 + seed) * 0.05, Math.sin(t * 4 + seed) * 0.03, (t * 2 - 1) * half],
      from: i - 1,
      r: r * (1 - 0.32 * t),
      tips: 1,
    });
  }
  for (let k = 0; k < 4; k++) {
    const at = 2 + Math.floor(next() * (parts - 2)),
      a = next() * Math.PI - 0.2,
      l = 0.3 + next() * 0.55,
      from = joints[at].at;
    for (const [s, w] of [
      [0.5, 0.055],
      [1, 0.036],
    ])
      joints.push({
        at: [from[0] + Math.cos(a) * (r * 0.6 + l * s), from[1] + Math.sin(a) * (r * 0.6 + l * s), from[2] + l * s * 0.5],
        from: s < 1 ? at : joints.length - 1,
        r: w,
        tips: 1,
      });
  }
  const near = empty(),
    mid = empty(),
    dim = (at: Vec) => 0.62 + 0.38 * smooth(-0.25, 0.25, at[1]);
  // Lying on its side, it does not spread into roots.
  clothe(near, joints, bark, () => 0, dim, { sides: (q) => (q > 0.1 ? 10 : 4), least: 0.02, skip: 1 }, 0);
  clothe(mid, joints, bark, () => 0, dim, { sides: (q) => (q > 0.1 ? 6 : 4), least: 0.05, skip: 2 }, 0);
  for (const g of [near, mid]) {
    end(g, joints[0].at, [0, 0, -1], r * 1.0, 10, 0.03);
    end(g, joints[parts].at, [0, 0, 1], r * 0.3, 8, 0.14);
  }
  return { near, mid, tall: 0.8, wide: 6.5, perches: [], boughs: [] };
}
// The end of a stem: pale wood in rings, dished or drawn out to a splinter.
function end(g: TreeGeo, at: Vec, way: Vec, r: number, sides: number, out: number) {
  const { u0, u1 } = barkAt("smooth"),
    first = g.p.length / 3,
    a = unit(cross(Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], way)),
    b = cross(way, a);
  for (const [k, light] of [
    [1, 0.75],
    [0.72, 1.5],
    [0, 1.15],
  ])
    for (let q = 0; q < sides; q++) {
      const t = (q / sides) * Math.PI * 2,
        c = Math.cos(t) * r * k,
        n = Math.sin(t) * r * k,
        p = add(add(add(at, a, c), b, n), way, out * (1 - k) * (0.6 + 0.8 * ((q * 5) % 3)));
      g.p.push(...p);
      g.n.push(...way);
      g.c.push(1.25 * light, light, 0.72 * light, 1);
      g.a.push(0, 0.2);
      g.uv.push(u0 + (u1 - u0) * (0.5 + 0.3 * k * Math.cos(t)), 0.3 + 0.02 * k * Math.sin(t));
    }
  for (let ring = 0; ring < 2; ring++)
    for (let q = 0; q < sides; q++) {
      const p = first + ring * sides + q,
        n = first + ring * sides + ((q + 1) % sides);
      g.i.push(p, n, n + sides, p, n + sides, p + sides);
    }
}
// What is left standing of one that was felled.
function stump(): Tree {
  const joints: Joint[] = [
      { at: [0, -0.3, 0], from: -1, r: 0.4, tips: 1 },
      { at: [0, 0.12, 0], from: 0, r: 0.36, tips: 1 },
      { at: [0.01, 0.4, 0], from: 1, r: 0.34, tips: 1 },
      { at: [0.02, logModel.tall, 0], from: 2, r: 0.34 / 0.4, tips: 1 },
    ],
    build = (sides: number) => {
      const g = empty();
      clothe(g, joints, "rough", () => 0, (at) => 0.6 + 0.5 * smooth(0, 0.6, at[1]), { sides: () => sides, least: 0, skip: 1 }, 1.1);
      end(g, [0.02, logModel.tall, 0], [0, 1, 0], 0.335, sides, 0.02);
      return g;
    };
  return { near: build(14), mid: build(7), tall: 0.9, wide: 0.9, perches: [], boughs: [] };
}

// The trees there are of each kind: a few of each, so that no two beside each
// other need be the same.
const makers: Record<string, (() => Tree)[]> = {
  oak: [31, 77].map(
    (seed, i) => () =>
      broadleaf({
        species: "oak",
        bark: "rough",
        height: 11.4 + i * 0.9,
        girth: 0.46,
        clear: 2.5 + i * 0.4,
        wide: 5.6 - i * 0.4,
        // Broad and domed.
        crown: (r, y) => r < Math.sqrt(1 - (y - 0.22) ** 2 / (y > 0.22 ? 0.61 : 0.07)),
        light: 700,
        step: 0.62,
        reach: 0.95,
        up: 0.1,
        stems: 1,
        spray: 1.7,
        leafy: 0.75,
        tuft: 3,
        seed,
      }),
  ),
  beech: [12, 58].map(
    (seed, i) => () =>
      broadleaf({
        species: "beech",
        bark: "smooth",
        height: 13.8 - i * 0.7,
        girth: 0.36,
        clear: 2.9 + i * 0.7,
        wide: 4.1 + i * 0.3,
        // Taller than wide, an egg on its broad end.
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.93 + 0.07) ** 0.72) ** 0.7,
        light: 640,
        step: 0.62,
        reach: 0.95,
        up: 0.42,
        stems: 1,
        spray: 1.65,
        leafy: 0.75,
        tuft: 3,
        seed,
      }),
  ),
  pine: [
    () => spruce(15.2, 9),
    () =>
      broadleaf({
        species: "scots",
        bark: "scaly",
        height: 14.4,
        girth: 0.29,
        clear: 7.4,
        wide: 3.7,
        // A bare red stem under a flat, broken top.
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.8 + 0.2) ** 0.85) ** 0.6,
        light: 330,
        step: 0.6,
        reach: 0.9,
        up: 0.16,
        stems: 1,
        spray: 1.6,
        leafy: 0.8,
        tuft: 3,
        seed: 21,
      }),
  ],
  poplar: [
    () =>
      broadleaf({
        species: "poplar",
        bark: "smooth",
        height: 16.5,
        girth: 0.28,
        clear: 1.2,
        wide: 1.35,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.94 + 0.05) ** 0.75) ** 0.75,
        light: 620,
        step: 0.5,
        reach: 0.62,
        up: 0.62,
        stems: 1,
        spray: 1.35,
        leafy: 0.95,
        tuft: 3,
        seed: 40,
      }),
  ],
  bush: [5, 66].map(
    (seed, i) => () =>
      broadleaf({
        species: "thorn",
        bark: "rough",
        height: 2.5 + i * 0.4,
        girth: 0.07,
        clear: 0,
        wide: 1.75 - i * 0.2,
        crown: (r, y) => r < Math.sqrt(Math.max(0, 1 - (y - 0.28) ** 2 / (y > 0.28 ? 0.52 : 0.16))),
        light: 420,
        step: 0.27,
        reach: 0.3,
        up: 0.2,
        stems: 6,
        spray: 0.9,
        leafy: 1,
        tuft: 4,
        seed,
      }),
  ),
  // Drawn up by the shade of their neighbours: a long clean stem under a high
  // narrow crown, its leaves in fewer and larger sprays, since they are seen
  // from below and there are many of them.
  highoak: [131, 177, 212].map(
    (seed, i) => () =>
      broadleaf({
        species: "oak",
        bark: "rough",
        height: 17.6 + i * 1.1,
        girth: 0.4,
        clear: 6.2 + i * 0.7,
        wide: 4.3 - i * 0.2,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.86 + 0.12) ** 0.85) ** 0.6,
        light: 270,
        step: 0.95,
        reach: 1.3,
        up: 0.3,
        stems: 1,
        spray: 2.5,
        leafy: 0.62,
        tuft: 2,
        seed,
      }),
  ),
  highbeech: [140, 158, 199].map(
    (seed, i) => () =>
      broadleaf({
        species: "beech",
        bark: "smooth",
        height: 19.5 - i * 1.2,
        girth: 0.33,
        clear: 7.6 - i * 0.6,
        wide: 3.9 + i * 0.2,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.9 + 0.08) ** 0.8) ** 0.62,
        light: 270,
        step: 0.95,
        reach: 1.3,
        up: 0.5,
        stems: 1,
        spray: 2.5,
        leafy: 0.62,
        tuft: 2,
        seed,
      }),
  ),
  fir: [
    () => spruce(18.5, 109, 5.6, 16, 2.75),
    () => spruce(20.5, 117, 7.4, 16, 2.6),
    () =>
      broadleaf({
        species: "scots",
        bark: "scaly",
        height: 18,
        girth: 0.29,
        clear: 10.4,
        wide: 3.3,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.8 + 0.2) ** 0.85) ** 0.6,
        light: 230,
        step: 0.75,
        reach: 1.1,
        up: 0.16,
        stems: 1,
        spray: 2,
        leafy: 0.75,
        tuft: 2,
        seed: 121,
      }),
  ],
  // White stems in the light, their small leaves hanging loose.
  birch: [133, 145].map(
    (seed, i) => () =>
      broadleaf({
        species: "poplar",
        bark: "smooth",
        height: 13.6 + i * 1.5,
        girth: 0.17,
        clear: 3.8 + i * 1.1,
        wide: 2.5,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.92 + 0.07) ** 0.7) ** 0.75,
        light: 230,
        step: 0.7,
        reach: 0.95,
        up: 0.55,
        stems: 1,
        spray: 1.9,
        leafy: 0.6,
        tuft: 2,
        seed,
        skin: 3.1,
        spread: 3,
      }),
  ),
  // A young one waiting under the rest.
  sapling: [150, 163].map(
    (seed, i) => () =>
      broadleaf({
        species: "beech",
        bark: "smooth",
        height: 4 + i * 1.4,
        girth: 0.045,
        clear: 0.7 + i * 0.4,
        wide: 1.25 + i * 0.25,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.92 + 0.06) ** 0.7) ** 0.8,
        light: 150,
        step: 0.36,
        reach: 0.5,
        up: 0.35,
        stems: 1,
        spray: 1.1,
        leafy: 0.9,
        tuft: 3,
        seed,
        spread: 3,
        twiggy: true,
      }),
  ),
  // Rods from one stool, arching out.
  hazel: [170, 185].map(
    (seed, i) => () =>
      broadleaf({
        species: "beech",
        bark: "rough",
        height: 3.1 + i * 0.6,
        girth: 0.05,
        clear: 0.5,
        wide: 1.75 + i * 0.2,
        crown: (r, y) => r < Math.sqrt(Math.max(0, 1 - (y - 0.5) ** 2 / (y > 0.5 ? 0.28 : 0.42))),
        light: 130,
        step: 0.45,
        reach: 0.6,
        up: 0.35,
        stems: 7,
        spray: 1.15,
        leafy: 0.75,
        tuft: 2,
        seed,
        spread: 3,
        twiggy: true,
      }),
  ),
  log: [() => lying(3, "rough"), () => lying(8, "smooth")],
  stump: [stump],
  // Limes in the towns' squares, kept to a round head over a clean trunk.
  park: [14, 83].map(
    (seed) => () =>
      broadleaf({
        species: "beech",
        bark: "rough",
        height: parkTrunk + 3.5,
        girth: 0.24,
        clear: parkTrunk - 0.3,
        wide: 2.35,
        crown: (r, y) => r < Math.sin(Math.PI * clamp(y * 0.9 + 0.1) ** 0.7) ** 0.55,
        light: 330,
        step: 0.4,
        reach: 0.5,
        up: 0.25,
        stems: 1,
        spray: 1.15,
        leafy: 0.95,
        tuft: 3,
        seed,
      }),
  ),
  shrub: [3, 28].map(
    (seed) => () =>
      broadleaf({
        species: "thorn",
        bark: "rough",
        height: 1.05,
        girth: 0.03,
        clear: 0,
        wide: 0.72,
        crown: (r, y) => r < Math.sqrt(Math.max(0, 1 - (y - 0.35) ** 2 / (y > 0.35 ? 0.43 : 0.3))),
        light: 130,
        step: 0.15,
        reach: 0.2,
        up: 0.2,
        stems: 5,
        spray: 0.44,
        leafy: 0.8,
        tuft: 3,
        seed,
      }),
  ),
};
// The trunk of a tree in a town's square is this tall in the model.
export const parkTrunk = 3;
export const treeKinds = Object.keys(makers);
export const shapesOf = (kind: string) => makers[kind].length;
export const growTree = (kind: string, shape: number) => makers[kind][shape]();
