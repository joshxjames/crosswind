import type { TreeKind } from "./nature";

// Leaves and bark, painted in code into one picture that every tree is
// drawn from. Pure arithmetic: pixels in, pixels out, so it can be looked at
// and tested without a renderer.
//
// A leaf a few centimetres long is far too small to model, so trees carry
// cards: small sheets, each a whole spray of leaves on its twig, cut out by
// the picture's transparency (as in Botorabi and others, "Next-Generation
// SpeedTree Rendering", GPU Gems 3, chapter 4). Bark runs down the left of the
// picture in strips that repeat along the trunk, so that wood and leaves are
// one material and one draw call.

export type Rgb = [number, number, number];
export type Species = "oak" | "beech" | "spruce" | "scots" | "poplar" | "thorn";
export type Bark = "rough" | "smooth" | "scaly";
export const atlasSize = 1024;
const strip = 128,
  // Kept off a strip's neighbours, which would bleed in from afar.
  margin = 9,
  columns = 3,
  rows = 5,
  left = strip * 3,
  cellW = Math.floor((atlasSize - left) / columns),
  cellH = Math.floor(atlasSize / rows);
// Metres of trunk that a strip of bark covers before it repeats: as many
// pixels a metre up the trunk as half way round it.
export const barkRepeat = 12;
const barks: Bark[] = ["rough", "smooth", "scaly"];
// Which cells hold each species' sprays.
const cells: Record<Species, number[]> = {
  oak: [0, 1, 2],
  beech: [3, 4, 5],
  spruce: [6, 7],
  scots: [8, 9],
  poplar: [10, 11],
  thorn: [12, 13],
};
export const spraysOf = (s: Species) => cells[s].length;
export type Patch = { u0: number; v0: number; u1: number; v1: number };
// Where a spray lies in the picture: its twig comes in at the middle of the
// v0 side and grows towards v1.
export function sprayAt(s: Species, i: number): Patch {
  const c = cells[s][((i % cells[s].length) + cells[s].length) % cells[s].length],
    x = left + (c % columns) * cellW,
    y = Math.floor(c / columns) * cellH,
    pad = 1.5;
  return {
    u0: (x + pad) / atlasSize,
    v0: (y + pad) / atlasSize,
    u1: (x + cellW - pad) / atlasSize,
    v1: (y + cellH - pad) / atlasSize,
  };
}
// The strip of a kind of bark, left to right.
export function barkAt(b: Bark) {
  const i = barks.indexOf(b);
  return {
    u0: (i * strip + margin) / atlasSize,
    u1: ((i + 1) * strip - margin) / atlasSize,
  };
}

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
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// What one leaf looks like.
export type Leaf = {
  // Its half width along its length, both as shares of the length.
  half: (s: number) => number;
  // Length in pixels, at most and least.
  long: [number, number];
  // Its colour in display terms, young and old.
  young: Rgb;
  old: Rgb;
  // Pairs of side veins.
  veins: number;
};
const oval = (wide: number, peak: number) => (s: number) => {
  // Rises to its widest at `peak` and falls to a point at the tip.
  const k = s < peak ? s / peak : (1 - s) / (1 - peak);
  return wide * Math.sin((clamp(k) * Math.PI) / 2) ** 0.8;
};
export const leaves: Record<Exclude<Species, "spruce" | "scots">, Leaf> = {
  // Lobed, broadest past the middle.
  oak: {
    half: (s) =>
      oval(0.33, 0.62)(s) * (0.62 + 0.38 * Math.abs(Math.cos(s * 11.5)) ** 0.7),
    long: [15, 24],
    young: [0.47, 0.53, 0.21],
    old: [0.27, 0.37, 0.13],
    veins: 4,
  },
  beech: {
    half: oval(0.29, 0.46),
    long: [11, 18],
    young: [0.5, 0.57, 0.24],
    old: [0.31, 0.42, 0.155],
    veins: 6,
  },
  // Three-cornered, on long stalks that let it flutter.
  poplar: {
    half: (s) => 0.4 * Math.sin(Math.min(1, s * 3.2) * 1.57) * (1 - s) ** 0.85,
    long: [12, 17],
    young: [0.52, 0.6, 0.27],
    old: [0.35, 0.46, 0.18],
    veins: 4,
  },
  thorn: {
    half: (s) => oval(0.32, 0.5)(s) * (0.86 + 0.14 * Math.cos(s * 31)),
    long: [9, 13],
    young: [0.43, 0.51, 0.21],
    old: [0.24, 0.34, 0.12],
    veins: 3,
  },
};

// A patch of the picture being painted, clipped at its edges.
export class Canvas {
  constructor(
    private data: Uint8Array,
    private x0: number,
    private y0: number,
    readonly w: number,
    readonly h: number,
    // Pixels along the side of the whole picture.
    private size = atlasSize,
  ) {}
  // Lays colour over what is there.
  dab(x: number, y: number, c: Rgb, a: number) {
    if (a <= 0 || x < 1 || y < 0 || x >= this.w - 1 || y >= this.h - 1) return;
    const o = ((this.y0 + y) * this.size + this.x0 + x) * 4,
      d = this.data,
      k = Math.min(1, a);
    for (let i = 0; i < 3; i++)
      d[o + i] += (clamp(c[i]) * 255 - d[o + i]) * (d[o + 3] ? k : 1);
    d[o + 3] = Math.max(d[o + 3], k * 255);
  }
  // A tapering line, lighter along one side.
  line(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    ra: number,
    rb: number,
    c: Rgb,
  ) {
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1,
      l = Math.sqrt(l2),
      r = Math.max(ra, rb) + 1;
    for (
      let y = Math.floor(Math.min(ay, by) - r);
      y <= Math.max(ay, by) + r;
      y++
    )
      for (
        let x = Math.floor(Math.min(ax, bx) - r);
        x <= Math.max(ax, bx) + r;
        x++
      ) {
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2),
          off = ((x - ax) * dy - (y - ay) * dx) / l,
          d = Math.hypot(x - ax - dx * t, y - ay - dy * t),
          rad = ra + (rb - ra) * t;
        const a = rad - d + 0.5;
        if (a <= 0) continue;
        const k = 1 + (0.28 * off) / Math.max(rad, 0.7);
        this.dab(x, y, [c[0] * k, c[1] * k, c[2] * k], a);
      }
  }
  // A leaf from its stalk at (x, y), pointing `turn` round from up.
  leaf(
    x: number,
    y: number,
    turn: number,
    long: number,
    squash: number,
    look: Leaf,
    colour: Rgb,
    fold: number,
  ) {
    const dx = Math.sin(turn),
      dy = Math.cos(turn),
      r = long * 0.5 + 2,
      cx = x + dx * long * 0.5,
      cy = y + dy * long * 0.5;
    for (let py = Math.floor(cy - r); py <= cy + r; py++)
      for (let px = Math.floor(cx - r); px <= cx + r; px++) {
        const u = px - x,
          v = py - y,
          s = (u * dx + v * dy) / long,
          t = (u * dy - v * dx) / long;
        if (s < 0 || s > 1) continue;
        const half = look.half(s) * squash,
          a = (half - Math.abs(t)) * long + 0.5;
        if (a <= 0) continue;
        // Folded along the rib, so one side takes more light; the veins and
        // the rib are paler, and it darkens to the stalk.
        const across = t / Math.max(half, 0.01),
          vein = Math.abs(
            Math.sin((s - Math.abs(t) * 0.8) * look.veins * Math.PI),
          );
        let k = 1 + fold * Math.sign(t) * 0.13 - 0.1 * (1 - s);
        k *= 0.93 + 0.1 * smooth(0, 0.35, vein);
        if (Math.abs(t) * long < 0.8 && long > 14) k *= 1.2;
        k *= 1 - 0.13 * smooth(0.6, 1, Math.abs(across));
        this.dab(px, py, [colour[0] * k, colour[1] * k, colour[2] * k], a);
      }
  }
  // The clear parts take the colour of the leaves about, or the edges of
  // each would be drawn with a dark rim.
  ground(c: Rgb) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const o = ((this.y0 + y) * this.size + this.x0 + x) * 4;
        for (let i = 0; i < 3; i++) this.data[o + i] = c[i] * 255;
        this.data[o + 3] = 0;
      }
  }
}
const twigs: Rgb = [0.27, 0.215, 0.155];
// A spray of broad leaves: a twig that forks, with leaves set along it, those
// at the back darker.
function spray(c: Canvas, look: Leaf, seed: number) {
  const next = random(seed),
    { w, h } = c;
  c.ground(mix(look.old, look.young, 0.35));
  type Twig = { x: number; y: number; a: number; l: number; r: number };
  const shoots: Twig[] = [
    { x: w / 2, y: 1, a: (next() - 0.5) * 0.2, l: h * 0.8, r: 2.1 },
  ];
  const main = shoots[0],
    sides = 8;
  for (let i = 0; i < sides; i++) {
    const t = 0.14 + (i / sides) * 0.72,
      side = i % 2 ? 1 : -1;
    shoots.push({
      x: main.x + Math.sin(main.a) * main.l * t,
      y: main.y + Math.cos(main.a) * main.l * t,
      a: main.a + side * (0.95 - t * 0.35 + (next() - 0.5) * 0.3),
      l: h * (0.5 - 0.24 * Math.abs(t - 0.36)) * (0.85 + next() * 0.3),
      r: 1.3,
    });
  }
  const set: { x: number; y: number; a: number; back: number }[] = [];
  for (const [i, s] of shoots.entries()) {
    const n = Math.round(s.l / (look.long[0] * 0.46));
    let x = s.x,
      y = s.y,
      a = s.a;
    for (let k = 1; k <= n; k++) {
      const nx = x + (Math.sin(a) * s.l) / n,
        ny = y + (Math.cos(a) * s.l) / n,
        r = s.r * (1 - (k / n) * 0.7);
      c.line(x, y, nx, ny, r + 0.2, r, twigs);
      x = nx;
      y = ny;
      a += (next() - 0.5) * 0.24;
      if (i === 0 && k < n * 0.2) continue;
      for (const side of [-1, 1])
        if (next() < 0.9)
          set.push({
            x: x + (next() - 0.5) * 4,
            y: y + (next() - 0.5) * 4,
            a: a + side * (0.55 + next() * 0.75),
            back: next(),
          });
    }
    set.push({ x, y, a, back: 0.9 });
  }
  set.sort((p, q) => p.back - q.back);
  for (const l of set) {
    const age = next(),
      long = look.long[0] + (look.long[1] - look.long[0]) * next(),
      shade = 0.6 + 0.46 * l.back + (next() - 0.5) * 0.14;
    c.leaf(
      l.x,
      l.y,
      l.a + (next() - 0.5) * 0.5,
      long,
      0.62 + 0.38 * next(),
      look,
      mix(look.old, look.young, age * age).map((v) => v * shade) as Rgb,
      next() < 0.5 ? 1 : -1,
    );
  }
}
// A flat bough of spruce: twigs either side of a stem, needles all round.
function bough(c: Canvas, seed: number) {
  const next = random(seed),
    { w, h } = c,
    dark: Rgb = [0.15, 0.225, 0.125],
    pale: Rgb = [0.33, 0.42, 0.205];
  c.ground(mix(dark, pale, 0.4));
  const needles = (
    x: number,
    y: number,
    a: number,
    l: number,
    long: number,
    tip: number,
  ) => {
    const n = Math.round(l / 1.7);
    for (let k = 0; k <= n; k++) {
      const s = k / n,
        px = x + Math.sin(a) * l * s,
        py = y + Math.cos(a) * l * s;
      for (const side of [-1, 1]) {
        const b = a + side * (0.62 + next() * 0.45),
          q = long * (0.72 + next() * 0.4) * (1 - 0.35 * s),
          tone = mix(dark, pale, clamp(next() * 0.7 + tip * s * 0.6)),
          k2 = 0.78 + next() * 0.4;
        c.line(
          px,
          py,
          px + Math.sin(b) * q,
          py + Math.cos(b) * q,
          0.85,
          0.45,
          tone.map((v) => v * k2) as Rgb,
        );
      }
    }
  };
  const sides = 15;
  for (let i = 0; i < sides; i++) {
    const t = 0.03 + (i / sides) * 0.86,
      x = w / 2,
      y = 1 + h * 0.93 * t;
    for (const side of [-1, 1]) {
      const l =
          w * 0.47 * (1 - t) ** 0.62 * (0.8 + next() * 0.24) * (t < 0.1 ? 0.8 : 1),
        a = side * (0.95 + next() * 0.2);
      c.line(x, y, x + Math.sin(a) * l, y + Math.cos(a) * l, 1, 0.5, twigs);
      needles(x, y, a, l, 8.5, 1);
    }
  }
  c.line(w / 2, 1, w / 2, h * 0.94, 2, 0.8, twigs);
  needles(w / 2, h * 0.3, 0, h * 0.66, 9, 1);
}
// Scots pine: long needles in tufts at the ends of bare twigs.
function tufts(c: Canvas, seed: number) {
  const next = random(seed),
    { w, h } = c,
    dark: Rgb = [0.2, 0.29, 0.2],
    pale: Rgb = [0.4, 0.5, 0.32];
  c.ground(mix(dark, pale, 0.4));
  const ends: [number, number, number][] = [];
  const grow = (x: number, y: number, a: number, l: number, left: number) => {
    const bx = x + Math.sin(a) * l,
      by = y + Math.cos(a) * l;
    c.line(x, y, bx, by, 0.7 + left * 0.6, 0.5 + left * 0.5, [0.4, 0.27, 0.17]);
    ends.push([bx, by, a]);
    if (left)
      for (const side of [-1, 0, 1])
        grow(
          bx,
          by,
          a + side * (0.75 + next() * 0.2) + (next() - 0.5) * 0.2,
          l * (0.68 + next() * 0.2),
          left - 1,
        );
  };
  grow(w / 2, 1, 0, h * 0.27, 2);
  for (const [x, y, a] of ends)
    for (let k = 0; k < 84; k++) {
      const b = a + (next() + next() - 1) * 1.9,
        q = 14 + next() * 12,
        back = (k / 84) * 0.5,
        tone = mix(dark, pale, clamp(back + next() * 0.55)),
        s = 0.72 + back * 0.5;
      const ox = x - Math.sin(a) * next() * 13,
        oy = y - Math.cos(a) * next() * 13;
      c.line(
        ox,
        oy,
        ox + Math.sin(b) * q,
        oy + Math.cos(b) * q,
        0.8,
        0.4,
        tone.map((v) => v * s) as Rgb,
      );
    }
}

// Value noise that repeats both ways, so bark meets itself up the trunk and
// round it.
function ring(seed: number, down: number) {
  const next = random(seed),
    size = 64,
    v = Float32Array.from({ length: size * down }, () => next());
  // `round`: whole squares after which it repeats across as well.
  return (x: number, y: number, round: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      fx = x - i,
      fy = y - j,
      u = fx * fx * (3 - 2 * fx),
      w = fy * fy * (3 - 2 * fy),
      at = (a: number, b: number) =>
        v[(((b % down) + down) % down) * size + (((a % round) + round) % round)],
      p = at(i, j) + (at(i + 1, j) - at(i, j)) * u,
      q = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
    return p + (q - p) * w;
  };
}
// Bark: its colour, with how far it stands out kept in the transparency
// between 0.6 (the bottom of a crack) and 1. The shader reads the relief off
// that; a cut-out is only made far below it.
function* paintBark(data: Uint8Array) {
  const h = atlasSize;
  for (const [b, kind] of barks.entries()) {
    const slow = ring(11 + b, 16),
      mid = ring(23 + b, 64),
      fine = ring(37 + b, 256);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < strip; x++) {
        // The strip goes round once between its margins.
        const u = (x + 0.5 - margin) / (strip - 2 * margin),
          bend =
            (slow(u * 5 + 9, v * 16, 5) - 0.5) * 0.07 +
            (mid(u * 9 + 2, v * 64, 9) - 0.5) * 0.022,
          grain = fine(u * 44, v * 256, 44),
          // Lichen and damp in broad patches.
          patch = slow(u * 3, v * 16, 3);
        let high: number, c: Rgb;
        if (kind === "rough") {
          // Long ridges that split and join.
          const r = Math.abs(slow((u + bend) * 13 + 3, v * 16, 13) - 0.5) * 2,
            s = Math.abs(mid((u + bend) * 17, v * 64, 17) - 0.5) * 2,
            crack = smooth(0.05, 0.42, r) * (0.55 + 0.45 * smooth(0.02, 0.4, s));
          high = crack * (0.82 + 0.18 * grain);
          c = mix([0.135, 0.105, 0.08], [0.45, 0.385, 0.31], high);
          c = mix(c, [0.36, 0.385, 0.25], smooth(0.55, 0.8, patch) * 0.45 * high);
        } else if (kind === "smooth") {
          // Grey skin, ringed and scarred.
          const wave = mid(u * 3, v * 64, 3),
            scar = smooth(0.8, 0.9, mid(u * 5 + 20, v * 64, 5));
          high = 0.74 + 0.16 * wave + 0.1 * grain - 0.4 * scar;
          c = mix([0.36, 0.345, 0.31], [0.55, 0.535, 0.485], wave * 0.6 + grain * 0.4);
          c = mix(c, [0.19, 0.17, 0.145], scar * 0.7);
          c = mix(c, [0.42, 0.47, 0.32], smooth(0.5, 0.85, patch) * 0.5);
        } else {
          // Plates that flake, warm where they have come away.
          const r = Math.abs(mid((u + bend) * 11 + 5, v * 64, 11) - 0.5) * 2,
            s = Math.abs(slow(u * 9 + 30, v * 16, 9) - 0.5) * 2;
          high = smooth(0.04, 0.34, r) * smooth(0.02, 0.22, s) * (0.8 + 0.2 * grain);
          c = mix([0.165, 0.115, 0.085], [0.47, 0.345, 0.265], high);
          c = mix(c, [0.4, 0.37, 0.33], smooth(0.4, 0.75, patch) * 0.5);
        }
        const o = (y * atlasSize + b * strip + x) * 4,
          k = 0.9 + 0.2 * grain;
        for (let i = 0; i < 3; i++) data[o + i] = clamp(c[i] * k) * 255;
        data[o + 3] = (0.6 + 0.4 * clamp(high)) * 255;
      }
      if (y % 128 === 127) yield;
    }
  }
}
// The whole picture, a piece at a time.
export function* paintFoliage(): Generator<void, Uint8Array> {
  const data = new Uint8Array(atlasSize * atlasSize * 4);
  yield* paintBark(data);
  for (const [name, list] of Object.entries(cells) as [Species, number[]][])
    for (const [i, c] of list.entries()) {
      const canvas = new Canvas(
          data,
          left + (c % columns) * cellW,
          Math.floor(c / columns) * cellH,
          cellW,
          cellH,
        ),
        seed = 101 + c * 17 + i;
      if (name === "spruce") bough(canvas, seed);
      else if (name === "scots") tufts(canvas, seed);
      else spray(canvas, leaves[name], seed);
      yield;
    }
  return data;
}
// The species a kind of tree may be: which one a tree is goes by its roll.
export const speciesOf: Record<TreeKind, Species[]> = {
  oak: ["oak"],
  beech: ["beech"],
  pine: ["spruce", "scots"],
  poplar: ["poplar"],
  bush: ["thorn"],
  highoak: ["oak"],
  highbeech: ["beech"],
  fir: ["spruce", "scots"],
  birch: ["poplar"],
  sapling: ["beech"],
  hazel: ["beech"],
};
