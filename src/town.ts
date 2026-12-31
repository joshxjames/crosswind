import type { Box } from "./world";
import { doorAt, hash } from "./architecture";
import { plainBays } from "./facades";
import { ladderShape } from "./ladder";

// The town around the yard: quarters, streets and the terraced
// houses that line them. Generated from a seed with src/district.ts, which
// owns the landmarks and the hand-built core (the market street, the Watch
// Keep, the parks). Pure arithmetic, so it can be tested without a renderer.
//
// The plan: four bands of land round the yard are cut by a recursive split
// into city blocks, with a street in every cut, wide at the first cuts and
// narrowing to alleys. Each block is lined with a terrace of houses facing
// its streets, round a courtyard when it is deep enough. Fronts are set
// back a little house by house, so no street runs dead straight. Some
// houses take a pitched roof of clay tiles; the rest keep a flat roof, and
// planks, stairs and ladders link those into rooftop routes.

export type Rect = { x0: number; x1: number; z0: number; z1: number };
export const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({
  x0,
  x1,
  z0,
  z1,
});
const overlap = (a: Rect, b: Rect, pad = 0) =>
  a.x0 < b.x1 + pad &&
  a.x1 > b.x0 - pad &&
  a.z0 < b.z1 + pad &&
  a.z1 > b.z0 - pad;
// What is left of r with k taken out of it: up to four rectangles.
export function subtract(r: Rect, k: Rect): Rect[] {
  if (!overlap(r, k)) return [r];
  const out: Rect[] = [];
  if (k.z0 > r.z0) out.push(rect(r.x0, r.x1, r.z0, k.z0));
  if (k.z1 < r.z1) out.push(rect(r.x0, r.x1, k.z1, r.z1));
  const z0 = Math.max(r.z0, k.z0),
    z1 = Math.min(r.z1, k.z1);
  if (k.x0 > r.x0) out.push(rect(r.x0, k.x0, z0, z1));
  if (k.x1 < r.x1) out.push(rect(k.x1, r.x1, z0, z1));
  return out;
}
const inside = (r: Rect, x: number, z: number) =>
  x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

export type Quarter =
  | "market"
  | "church"
  | "watch"
  | "crafts"
  | "poor"
  | "rich"
  | "common"
  | "arcade"
  | "yard";
// The quarters, first match wins. Names are for maps and challenges.
export const quarters: { name: string; kind: Quarter; rect: Rect }[] = [
  { name: "The Yard", kind: "yard", rect: rect(-38, 38, -38, 38) },
  // Built by the interiors (src/interiors.ts): a street of shops.
  { name: "West Arcade", kind: "arcade", rect: rect(-100, -30, -28, 28) },
  { name: "Market Quarter", kind: "market", rect: rect(32, 93, -70, 56) },
  { name: "Cathedral Close", kind: "church", rect: rect(93, 128, -12, 56) },
  { name: "Watch Ward", kind: "watch", rect: rect(-100, -30, 28, 92) },
  { name: "Merchants' Hill", kind: "rich", rect: rect(28, 128, 56, 128) },
  {
    name: "Craftsmen's Quarter",
    kind: "crafts",
    rect: rect(-36, 128, -128, -70),
  },
  {
    name: "Craftsmen's Quarter",
    kind: "crafts",
    rect: rect(93, 128, -70, -12),
  },
  { name: "Rag Row", kind: "poor", rect: rect(-128, -36, -128, -28) },
  { name: "Rag Row", kind: "poor", rect: rect(-128, -100, -28, 128) },
  { name: "Old Town", kind: "common", rect: rect(-128, 128, -128, 128) },
  // Outside the South Gate, down to the river (src/riverside.ts).
  { name: "Riverside", kind: "crafts", rect: rect(-48, 240, -264, -128) },
];
export function quarterAt(x: number, z: number) {
  return quarters.find((q) => inside(q.rect, x, z))!;
}

// Land no generic house is built on: the yard, the shop street the
// interiors build, the hand-built core and landmarks, and the main roads.
// Each includes the street round it.
export const keepout: Rect[] = [
  // The yard and the street round it.
  rect(-38, 38, -38, 38),
  // The West Arcade: reserved for the interiors, with streets to its edges.
  rect(-104, -26, -33, 33),
  // The market core along x = 64 (src/district.ts).
  rect(35, 93, -67, 53),
  // Cathedral square and the cathedral precinct.
  rect(93, 124, -10, 12),
  rect(93, 124, 12, 53),
  // The Watch Keep.
  rect(-97, -31, 28, 87),
  // Cedar Park and Glass Gardens.
  rect(-97, -31, -97, -33),
  rect(31, 97, 63, 97),
  // Salt Tower and South Works.
  rect(-15, 15, 56, 99),
  rect(-15, 22, -102, -74),
  // The North Gate road and the square before the gate.
  rect(-32, -22, 36, 128),
  rect(-44, -10, 104, 128),
  // The south road, the west road, and the market street south to the wall.
  rect(-3.5, 3.5, -128, -36),
  rect(-128, -100, -3.5, 3.5),
  rect(59, 69, -128, -64),
];
// The paving ends at 128; a lane runs round the town inside it.
export const bound = 123;

type Style = {
  // Frontage and depth of a house, in metres.
  front: [number, number];
  depth: [number, number];
  // Storeys of 3 m: 6 is two storeys, 12 four.
  heights: number[];
  // Chance of a pitched roof, of a passage through a terrace, and how far a
  // front may be set back from the line.
  pitch: number;
  passage: number;
  jog: number;
  // Largest block before it is cut again, and the alley widths.
  block: number;
  alley: [number, number];
  tints: string[];
  // Gables: stone (the wall tint) or timber.
  timber: number;
};
const styles: Record<"poor" | "crafts" | "rich" | "common", Style> = {
  poor: {
    front: [4, 5.6],
    depth: [5.5, 7.5],
    heights: [6, 6, 6, 9],
    pitch: 0.6,
    passage: 0.2,
    jog: 0.9,
    block: 24,
    alley: [1.9, 2.6],
    tints: ["#a89a86", "#9e9080", "#b5a48a", "#8f8578", "#b18573"],
    timber: 0.7,
  },
  crafts: {
    front: [5, 8],
    depth: [7, 9],
    heights: [6, 6, 9, 9],
    pitch: 0.5,
    passage: 0.18,
    jog: 0.6,
    block: 30,
    alley: [2.4, 3.4],
    tints: ["#c9a66b", "#b18573", "#cfbfac", "#bfa27e", "#a8876a"],
    timber: 0.5,
  },
  rich: {
    front: [7, 10],
    depth: [9, 11],
    heights: [9, 12, 12],
    pitch: 0.45,
    passage: 0.12,
    jog: 0.3,
    block: 40,
    alley: [3.4, 4.4],
    tints: ["#eae0cc", "#e3d6bd", "#d8c7a4", "#cfbfac", "#9caeaf"],
    timber: 0.2,
  },
  common: {
    front: [4.5, 7.5],
    depth: [7, 9.5],
    heights: [6, 9, 9, 12],
    pitch: 0.5,
    passage: 0.15,
    jog: 0.7,
    block: 32,
    alley: [2.4, 3.6],
    tints: ["#cfbfac", "#eae0cc", "#b18573", "#9caeaf", "#c9a66b"],
    timber: 0.45,
  },
};
// What a town is built to: its land and what is kept free of houses, the
// bands of it that are cut into blocks, how its quarters lie, the colours of
// its walls where they are not the usual ones, and of its tiles.
export type Plan = {
  edge: Rect;
  bands: Rect[];
  keepout: Rect[];
  // Those of them no stair or ladder may stand in either.
  kept: Rect[];
  quarterAt: (x: number, z: number) => Quarter;
  tints?: string[];
  tile: string;
  ridge: string;
  ladders: number;
  stairs: number;
};

// Roof pitch, how far the slopes stand back from the eaves (a gutter walk,
// so climbers can stand at the top of a wall), and the slab thickness.
export const pitch = (32 * Math.PI) / 180,
  gutter = 0.75,
  slab = 0.25;
export const TILE = "#9a4a35",
  RIDGE = "#6e3326",
  DECK = "#7a5a3a",
  CHIMNEY = "#8a7d6e",
  TIMBER = "#6b4b2f",
  // Leeward's roofs and ridges (src/leeward.ts, src/materials.ts).
  SLATE = "#456b87",
  SLATE_RIDGE = "#3f6079";
// Cloths on the washing lines: undyed linen (canvas) and the town's dyes.
const linen = ["#cfa66b", "#e8dcc4", "#8e2a22", "#2c4a73", "#b8862b"];

export type House = {
  box: Box;
  quarter: Quarter;
  // The axis the terrace runs along: the ridge of a pitched roof follows it.
  along: "x" | "z";
  pitched: boolean;
};
export type Roof = { x: number; z: number; w: number; d: number; y: number };
export type Link = {
  kind: "plank" | "stairs" | "ladder";
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
};
export type Ladder = {
  x: number;
  z: number;
  base: number;
  top: number;
  nx: number;
  nz: number;
};
// About how many ladders the town has, and how far apart they keep.
export const ladderTarget = 22,
  ladderApart = 14;
export type Town = {
  houses: House[];
  streets: Rect[];
  blocks: Rect[];
  // Flat house tops at least two storeys up, walkable end to end.
  roofs: Roof[];
  // Planks between roofs, stairs and ladders up to them.
  links: Link[];
  ladders: Ladder[];
};

type Api = {
  random: () => number;
  add: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: string,
  ) => Box;
  paint: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: string,
  ) => Box;
  // Footprints of everything built before the town.
  taken: Rect[];
};

// Crosswind's: four bands round the yard, each with its own grain.
const crosswind: Plan = {
  edge: rect(-bound, bound, -bound, bound),
  bands: [
    rect(-bound, bound, 38, bound),
    rect(-bound, bound, -bound, -38),
    rect(-bound, -38, -38, 38),
    rect(38, bound, -38, 38),
  ],
  keepout,
  kept: keepout.slice(0, 3),
  quarterAt: (x, z) => quarterAt(x, z).kind,
  tile: TILE,
  ridge: RIDGE,
  ladders: ladderTarget,
  stairs: 40,
};

export function buildTown(
  { random, add, paint, taken }: Api,
  plan: Plan = crosswind,
): Town {
  const { keepout, edge, quarterAt } = plan;
  const styleOf = (q: Quarter): Style => {
    const s =
      styles[q === "poor" || q === "crafts" || q === "rich" ? q : "common"];
    return plan.tints ? { ...s, tints: plan.tints } : s;
  };
  const range = ([a, b]: [number, number]) => a + random() * (b - a);
  const pick = <T>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)];
  const streets: Rect[] = [],
    blocks: { r: Rect; q: Quarter }[] = [],
    houses: House[] = [];
  // Recursive cuts: each puts a street across the longer side.
  function cut(r: Rect, level: number) {
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      q = quarterAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2),
      s = styleOf(q);
    if (Math.max(w, d) <= s.block || Math.min(w, d) < 8) {
      blocks.push({ r, q });
      return;
    }
    const gap =
        level === 0
          ? 6
          : level === 1
            ? 4.6
            : level === 2
              ? range([3.4, 4.4])
              : range(s.alley),
      alongX = w >= d,
      len = alongX ? w : d,
      at = (0.36 + random() * 0.28) * len;
    if (alongX) {
      const x = r.x0 + at;
      streets.push(rect(x - gap / 2, x + gap / 2, r.z0, r.z1));
      cut(rect(r.x0, x - gap / 2, r.z0, r.z1), level + 1);
      cut(rect(x + gap / 2, r.x1, r.z0, r.z1), level + 1);
    } else {
      const z = r.z0 + at;
      streets.push(rect(r.x0, r.x1, z - gap / 2, z + gap / 2));
      cut(rect(r.x0, r.x1, r.z0, z - gap / 2), level + 1);
      cut(rect(r.x0, r.x1, z + gap / 2, r.z1), level + 1);
    }
  }
  for (const r of plan.bands) cut(r, 0);
  // Blocks and streets stop at the land kept for other things, whose edges
  // are streets already: what is left of a block is built up to them.
  const clip = (list: Rect[]) =>
    keepout.reduce((rs, k) => rs.flatMap((r) => subtract(r, k)), list);
  const parts = blocks.flatMap(({ r }) =>
    clip([r])
      .filter((p) => Math.min(p.x1 - p.x0, p.z1 - p.z0) >= 4.5)
      .map((p) => ({
        r: p,
        q: quarterAt((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2),
      })),
  );
  blocks.splice(0, blocks.length, ...parts);
  streets.splice(0, streets.length, ...clip(streets));
  const blocked = (r: Rect) =>
    keepout.some((k) => overlap(k, r)) || taken.some((t) => overlap(t, r, 1.2));
  // A house on the strip r, its street on side `facing` (+1 the high side of
  // the other axis, -1 the low side, 0 both), the terrace running `along`.
  function house(r: Rect, along: "x" | "z", facing: -1 | 0 | 1, q: Quarter) {
    const s = styleOf(q);
    const back = random() * s.jog;
    const b = { ...r };
    const depth = along === "x" ? b.z1 - b.z0 : b.x1 - b.x0;
    if (facing && depth - back >= 4.5) {
      if (along === "x") {
        if (facing > 0) b.z1 -= back;
        else b.z0 += back;
      } else if (facing > 0) b.x1 -= back;
      else b.x0 += back;
    }
    const w = b.x1 - b.x0,
      d = b.z1 - b.z0;
    if (Math.min(w, d) < 4 || blocked(b)) return;
    const h = pick(s.heights);
    const box = add(
      (b.x0 + b.x1) / 2,
      h / 2,
      (b.z0 + b.z1) / 2,
      w,
      h,
      d,
      pick(s.tints),
    );
    const across = along === "x" ? d : w;
    houses.push({
      box,
      quarter: q,
      along,
      pitched: across >= 4.5 && random() < s.pitch,
    });
  }
  // A terrace along a strip: frontages drawn from the style and stretched
  // to fill it, with now and then a passage left through to the back.
  function terrace(
    r: Rect,
    along: "x" | "z",
    facing: -1 | 0 | 1,
    q: Quarter,
    passages: boolean,
  ) {
    const s = styleOf(q);
    const len = along === "x" ? r.x1 - r.x0 : r.z1 - r.z0;
    if (len < s.front[0] * 0.8) return;
    const parts: number[] = [];
    let sum = 0;
    while (sum < len) {
      const f =
        passages && parts.length && random() < s.passage
          ? -range([2, 2.6])
          : range(s.front);
      parts.push(f);
      sum += Math.abs(f);
    }
    // Stretch or squeeze the houses (not the passages) to fill the strip.
    const fixed = parts.filter((f) => f < 0).reduce((a, f) => a - f, 0),
      houseLen = parts.filter((f) => f > 0).reduce((a, f) => a + f, 0),
      k = (len - fixed) / houseLen;
    if (k <= 0) return;
    let u = along === "x" ? r.x0 : r.z0;
    for (const f of parts) {
      const size = f < 0 ? -f : f * k;
      if (f > 0)
        house(
          along === "x"
            ? rect(u, u + size, r.z0, r.z1)
            : rect(r.x0, r.x1, u, u + size),
          along,
          facing,
          q,
        );
      u += size;
    }
  }
  const courts: { r: Rect; q: Quarter }[] = [];
  for (const { r, q } of blocks) {
    const s = styleOf(q);
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      depth = range(s.depth);
    if (Math.min(w, d) < 4) continue;
    if (Math.min(w, d) < 2 * depth + 5) {
      const along = w >= d ? "x" : "z",
        short = Math.min(w, d);
      if (short <= 13) terrace(r, along, 0, q, false);
      else {
        // Two terraces back to back, with a narrow yard between when wide.
        const half = short > 17 ? (short - 2) / 2 : short / 2;
        if (along === "x") {
          terrace(rect(r.x0, r.x1, r.z0, r.z0 + half), "x", -1, q, false);
          terrace(rect(r.x0, r.x1, r.z1 - half, r.z1), "x", 1, q, false);
        } else {
          terrace(rect(r.x0, r.x0 + half, r.z0, r.z1), "z", -1, q, false);
          terrace(rect(r.x1 - half, r.x1, r.z0, r.z1), "z", 1, q, false);
        }
      }
      continue;
    }
    // Round a courtyard: the long sides run the full length.
    const side = range(s.depth);
    terrace(rect(r.x0, r.x1, r.z0, r.z0 + depth), "x", -1, q, true);
    terrace(rect(r.x0, r.x1, r.z1 - depth, r.z1), "x", 1, q, true);
    terrace(
      rect(r.x0, r.x0 + side, r.z0 + depth, r.z1 - depth),
      "z",
      -1,
      q,
      true,
    );
    terrace(
      rect(r.x1 - side, r.x1, r.z0 + depth, r.z1 - depth),
      "z",
      1,
      q,
      true,
    );
    courts.push({
      r: rect(r.x0 + side, r.x1 - side, r.z0 + depth, r.z1 - depth),
      q,
    });
  }
  // Courtyards: gardens behind the rich houses, sheds and workshops in
  // the poorer quarters.
  for (const { r, q } of courts) {
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0;
    if (w < 5 || d < 5) continue;
    const cx = (r.x0 + r.x1) / 2,
      cz = (r.z0 + r.z1) / 2;
    if (blocked(r)) continue;
    if (q === "rich" || (q === "common" && random() < 0.4)) {
      const trunk = 2.6 + random();
      add(cx, trunk / 2, cz, 0.55, trunk, 0.55, "#805a41");
      add(
        cx,
        trunk + 1.1,
        cz,
        3.1,
        2.5,
        3.1,
        random() > 0.4 ? "#557d64" : "#658f74",
      );
    } else if (q === "crafts" || q === "poor") {
      // A lean-to shed against one side: low enough to vault from.
      const sw = Math.min(4, w - 3),
        sd = Math.min(2.6, d - 3);
      if (sw >= 2 && sd >= 1.6)
        add(
          r.x0 + sw / 2 + 0.05,
          1.3,
          r.z0 + sd / 2 + 0.05,
          sw,
          2.6,
          sd,
          TIMBER,
        );
    }
  }

  // Roofs.
  const roofs: Roof[] = [];
  const tan = Math.tan(pitch),
    cos = Math.cos(pitch);
  for (const hs of houses) {
    const b = hs.box,
      top = b.y + b.h / 2;
    if (!hs.pitched) {
      roofs.push({ x: b.x, z: b.z, w: b.w, d: b.d, y: top });
      continue;
    }
    // Two slopes meet at a ridge along the terrace, from gutter to ridge.
    const span = (hs.along === "x" ? b.d : b.w) / 2 - gutter,
      length = hs.along === "x" ? b.w : b.d,
      rise = span * tan,
      y = top + rise / 2 - slab / (2 * cos);
    for (const s of [-1, 1]) {
      // A negative pitch rises towards +z (or +x when crossed).
      const off = (s * span) / 2;
      const p = add(
        hs.along === "x" ? b.x : b.x + off,
        y,
        hs.along === "x" ? b.z + off : b.z,
        length,
        slab,
        span / cos,
        plan.tile,
      );
      p.angle = s < 0 ? -pitch : pitch;
      if (hs.along === "z") p.cross = true;
    }
    // A ridge beam along the top, walkable as a balance beam.
    const ridge = add(
      b.x,
      top + rise + 0.03,
      b.z,
      hs.along === "x" ? length : 0.32,
      0.16,
      hs.along === "x" ? 0.32 : length,
      plan.ridge,
    );
    ridge.feature = "beam";
    // Gables: stepped boards under the slopes at both ends.
    const timber = random() < styleOf(hs.quarter).timber;
    const n = Math.max(3, Math.ceil(rise / 0.25));
    for (const end of [-1, 1])
      for (let k = 0; k < n; k++) {
        const y0 = top + (rise * k) / n,
          y1 = top + (rise * (k + 1)) / n,
          half = span * (1 - (k + 1) / n);
        if (half < 0.05) continue;
        const t = 0.1;
        if (hs.along === "x")
          paint(
            b.x + end * (b.w / 2 - t / 2),
            (y0 + y1) / 2,
            b.z,
            t,
            y1 - y0,
            2 * half,
            timber ? TIMBER : b.colour,
          );
        else
          paint(
            b.x,
            (y0 + y1) / 2,
            b.z + end * (b.d / 2 - t / 2),
            2 * half,
            y1 - y0,
            t,
            timber ? TIMBER : b.colour,
          );
      }
    // A chimney stack through the ridge near one gable.
    // Kept low enough to climb onto from the roof.
    if (rise <= 3 && random() < 0.7) {
      const end = random() < 0.5 ? -1 : 1,
        inset = 0.9,
        h = rise + 0.9;
      add(
        hs.along === "x" ? b.x + end * (b.w / 2 - inset) : b.x,
        top + h / 2,
        hs.along === "x" ? b.z : b.z + end * (b.d / 2 - inset),
        0.75,
        h,
        0.75,
        CHIMNEY,
      );
    }
  }

  // Houses facing each other across a street: pairs of faces with the gap
  // between them and the run they share.
  type Facing = {
    a: House;
    b: House;
    axis: "x" | "z";
    from: number;
    to: number;
    lo: number;
    hi: number;
  };
  const cells = new Map<string, House[]>();
  const key = (i: number, j: number) => i + "," + j;
  for (const hs of houses) {
    const b = hs.box;
    for (
      let i = Math.floor((b.x - b.w / 2) / 8);
      i <= Math.floor((b.x + b.w / 2) / 8);
      i++
    )
      for (
        let j = Math.floor((b.z - b.d / 2) / 8);
        j <= Math.floor((b.z + b.d / 2) / 8);
        j++
      ) {
        const list = cells.get(key(i, j));
        if (list) list.push(hs);
        else cells.set(key(i, j), [hs]);
      }
  }
  const near = (x: number, z: number) =>
    cells.get(key(Math.floor(x / 8), Math.floor(z / 8))) ?? [];
  const pairs: Facing[] = [];
  const seen = new Set<string>();
  for (const [ia, a] of houses.entries()) {
    const A = a.box;
    for (const axis of ["x", "z"] as const) {
      // Look across from the high face of A.
      const face = axis === "x" ? A.x + A.w / 2 : A.z + A.d / 2;
      const cands = new Set<House>();
      for (const probe of [face + 2, face + 5])
        for (const t of [-0.4, 0, 0.4]) {
          const along = axis === "x" ? A.z + t * A.d : A.x + t * A.w;
          for (const h of axis === "x"
            ? near(probe, along)
            : near(along, probe))
            cands.add(h);
        }
      for (const b of cands) {
        if (b === a) continue;
        const B = b.box;
        const other = axis === "x" ? B.x - B.w / 2 : B.z - B.d / 2;
        const gap = other - face;
        if (gap < 1.6 || gap > 5.2) continue;
        const lo = Math.max(
            axis === "x" ? A.z - A.d / 2 : A.x - A.w / 2,
            axis === "x" ? B.z - B.d / 2 : B.x - B.w / 2,
          ),
          hi = Math.min(
            axis === "x" ? A.z + A.d / 2 : A.x + A.w / 2,
            axis === "x" ? B.z + B.d / 2 : B.x + B.w / 2,
          );
        if (hi - lo < 1.4) continue;
        // Open ground between them, not another house.
        const between =
          axis === "x" ? rect(face, other, lo, hi) : rect(lo, hi, face, other);
        if (
          [...cands].some(
            (c) =>
              c !== a &&
              c !== b &&
              overlap(
                between,
                rect(
                  c.box.x - c.box.w / 2,
                  c.box.x + c.box.w / 2,
                  c.box.z - c.box.d / 2,
                  c.box.z + c.box.d / 2,
                ),
                -0.01,
              ),
          ) ||
          taken.some((t) => overlap(between, t, -0.01))
        )
          continue;
        const id = ia + ":" + houses.indexOf(b);
        if (seen.has(id)) continue;
        seen.add(id);
        pairs.push({ a, b, axis, from: face, to: other, lo, hi });
      }
    }
  }
  const links: Link[] = [];
  // What lies on the flat roofs by their edges, and what hangs across the
  // streets, for keeping ladders clear of them.
  const onRoof: Rect[] = [],
    overhead: Rect[] = [];
  // Planks between flat roofs across the alleys, a storey apart at most.
  for (const p of pairs) {
    if (p.a.pitched || p.b.pitched) continue;
    const ha = p.a.box.y + p.a.box.h / 2,
      hb = p.b.box.y + p.b.box.h / 2;
    if (Math.abs(ha - hb) > 3.01 || random() > 0.55) continue;
    // Resting 0.6 m on the lower roof, or both, and up against the wall of
    // a taller one.
    const y = Math.min(ha, hb),
      mid = p.lo + (p.hi - p.lo) * (0.3 + random() * 0.4),
      from = p.from - (ha <= hb ? 0.6 : 0),
      to = p.to + (hb <= ha ? 0.6 : 0),
      length = to - from,
      centre = (from + to) / 2;
    const plank =
      p.axis === "x"
        ? add(centre, y + 0.06, mid, length, 0.12, 0.5, DECK)
        : add(mid, y + 0.06, centre, 0.5, 0.12, length, DECK);
    plank.feature = "beam";
    onRoof.push(
      p.axis === "x"
        ? rect(from, to, mid - 0.25, mid + 0.25)
        : rect(mid - 0.25, mid + 0.25, from, to),
    );
    const end = (at: number, yy: number) =>
      p.axis === "x" ? { x: at, y: yy, z: mid } : { x: mid, y: yy, z: at };
    links.push({
      kind: "plank",
      a: end(p.from - 0.6, ha),
      b: end(p.to + 0.6, hb),
    });
  }
  // Washing lines across the narrow streets, under the eaves.
  for (const p of pairs) {
    if (p.a.quarter === "rich" || random() > 0.3) continue;
    const ha = p.a.box.y + p.a.box.h / 2,
      hb = p.b.box.y + p.b.box.h / 2,
      y = Math.min(ha, hb) - 1.7;
    if (y < 3.6) continue;
    const mid = p.lo + (p.hi - p.lo) * (0.2 + random() * 0.6),
      gap = p.to - p.from,
      centre = (p.from + p.to) / 2,
      line = (
        c: number,
        along: number,
        w: number,
        h: number,
        yy: number,
        colour: string,
      ) =>
        p.axis === "x"
          ? paint(c, yy, along, w, h, 0.03, colour)
          : paint(along, yy, c, 0.03, h, w, colour);
    line(centre, mid, gap, 0.025, y, "#a88a5c");
    overhead.push(
      p.axis === "x"
        ? rect(p.from, p.to, mid - 0.3, mid + 0.3)
        : rect(mid - 0.3, mid + 0.3, p.from, p.to),
    );
    for (let u = p.from + 0.5; u < p.to - 0.6; u += 0.6 + random() * 0.5) {
      if (random() < 0.3) continue;
      const w = 0.35 + random() * 0.35,
        h = 0.45 + random() * 0.45;
      if (u + w > p.to - 0.2) break;
      line(u + w / 2, mid, w, h, y - h / 2 - 0.02, pick(linen));
      u += w;
    }
  }
  // Balconies over the wider streets.
  const extras: Rect[] = [];
  for (const p of pairs) {
    if (p.to - p.from < 3.8 || random() > 0.22) continue;
    for (const [hs, s] of [
      [p.a, 1],
      [p.b, -1],
    ] as const) {
      const b = hs.box,
        top = b.y + b.h / 2;
      if (top < 9 || random() < 0.5) continue;
      const w = Math.min(3, p.hi - p.lo - 0.6),
        mid = (p.lo + p.hi) / 2,
        face = s > 0 ? p.from : p.to,
        out = 1.1,
        c = face + (s * out) / 2;
      if (w < 1.6) continue;
      if (p.axis === "x") add(c, 3.1, mid, out, 0.24, w, DECK);
      else add(mid, 3.1, c, w, 0.24, out, DECK);
      extras.push(
        p.axis === "x"
          ? rect(c - out / 2, c + out / 2, mid - w / 2, mid + w / 2)
          : rect(mid - w / 2, mid + w / 2, c - out / 2, c + out / 2),
      );
    }
  }
  // Stairs and ladders up to the flat roofs, on faces with room in front:
  // what they take, and a way past them, clear of every house and fixture.
  const ladders: Ladder[] = [];
  const footprint = (b: Box) =>
    rect(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  const kept = plan.kept;
  const clearOf = (r: Rect, ahead: Rect) =>
    !houses.some((h) => overlap(ahead, footprint(h.box), -0.01)) &&
    !kept.some((k) => overlap(k, ahead)) &&
    !taken.some((t) => overlap(t, ahead)) &&
    !extras.some((t) => overlap(t, r, 0.3)) &&
    ahead.x0 > edge.x0 &&
    ahead.x1 < edge.x1 &&
    ahead.z0 > edge.z0 &&
    ahead.z1 < edge.z1;
  // A strip along a face: from `u0` to `u1` along it, `out` deep from it.
  const strip = (
    b: Box,
    axis: "x" | "z",
    s: 1 | -1,
    u0: number,
    u1: number,
    from: number,
    out: number,
  ) => {
    const face = axis === "x" ? b.x + (s * b.w) / 2 : b.z + (s * b.d) / 2,
      a = face + s * from,
      c = face + s * (from + out);
    return axis === "x"
      ? rect(Math.min(a, c), Math.max(a, c), u0, u1)
      : rect(u0, u1, Math.min(a, c), Math.max(a, c));
  };
  let stairs = 0;
  // Houses with stairs up, and those that drew a ladder.
  const stepped = new Set<House>(),
    wanted: House[] = [];
  for (const hs of houses) {
    if (hs.pitched) continue;
    const b = hs.box,
      top = b.y + b.h / 2;
    const sides = (
      [
        ["x", 1],
        ["x", -1],
        ["z", 1],
        ["z", -1],
      ] as const
    ).filter(() => random() < 0.5);
    for (const [axis, s] of sides) {
      const length = axis === "x" ? b.d : b.w,
        centre = axis === "x" ? b.z : b.x,
        face = axis === "x" ? b.x + (s * b.w) / 2 : b.z + (s * b.d) / 2;
      if (top <= 9 && stairs < plan.stairs && length >= 3 && random() < 0.6) {
        // Wooden steps along the wall, 0.25 up for every 0.35 along, the
        // head at this house's roof, the foot along the terrace.
        const steps = top * 4,
          run = 0.35,
          wide = 1.3,
          dir = random() < 0.5 ? 1 : -1,
          head = centre + dir * (length / 2 - 0.8),
          start = head - dir * (steps - 0.5) * run,
          u0 = Math.min(start - (dir * run) / 2, head + (dir * run) / 2),
          u1 = Math.max(start - (dir * run) / 2, head + (dir * run) / 2),
          zone = strip(b, axis, s, u0, u1, 0, wide),
          ahead = strip(b, axis, s, u0 - 0.8, u1 + 0.8, 0, wide + 2.4);
        if (!clearOf(zone, ahead)) continue;
        extras.push(strip(b, axis, s, u0 - 1, u1 + 1, 0, wide + 1));
        stairs++;
        stepped.add(hs);
        const c = face + (s * wide) / 2;
        for (let i = 0; i < steps; i++) {
          const y = (i + 1) / 4,
            u = start + dir * (i + 0.5) * run;
          if (axis === "x") add(c, y - 0.1, u, wide, 0.2, run, DECK);
          else add(u, y - 0.1, c, run, 0.2, wide, DECK);
        }
        // Stringers under the treads, rising with them.
        const len = Math.hypot(steps * run, top),
          slope = Math.atan2(top, steps * run),
          mid = (u0 + u1) / 2;
        for (const e of [-1, 1]) {
          const across = c + e * (wide / 2 - 0.05);
          const piece =
            axis === "x"
              ? paint(
                  across,
                  top / 2 - 0.25,
                  mid,
                  0.08,
                  0.22,
                  len - 0.4,
                  TIMBER,
                )
              : paint(
                  mid,
                  top / 2 - 0.25,
                  across,
                  0.08,
                  0.22,
                  len - 0.4,
                  TIMBER,
                );
          // A negative pitch rises towards +z, or +x when crossed.
          piece.angle = -dir * slope;
          if (axis === "z") piece.cross = true;
        }
        const foot = start - dir * 0.7;
        links.push({
          kind: "stairs",
          a: axis === "x" ? { x: c, y: 0, z: foot } : { x: foot, y: 0, z: c },
          b:
            axis === "x"
              ? { x: face - s * 0.6, y: top, z: head }
              : { x: head, y: top, z: face - s * 0.6 },
        });
        continue;
      }
      // A house that draws a ladder here is first in line for one, placed
      // after this pass where a ladder would really stand. The second draw
      // keeps the stream as it was, so the stairs keep their places.
      if (top >= 6 && length >= 3 && random() < 0.25) {
        random();
        if (!wanted.includes(hs)) wanted.push(hs);
      }
    }
  }
  // Ladders, one to a house at most and none where it has stairs: against
  // plain wall from the ground to the roof, clear of doors, windows and
  // open shutters (src/facades.ts), under no balcony or washing line, with
  // open ground at the foot and a clear step off onto the roof at the top.
  // A corner bay is better than one mid-face, a side, back or alley wall
  // better than the street front with the door.
  const around = (b: Box) =>
    houses
      .map((h) => h.box)
      .filter(
        (o) => o !== b && Math.abs(o.x - b.x) < 24 && Math.abs(o.z - b.z) < 24,
      );
  // The houses that drew one first, then others in a fixed order of their
  // own, until there are about as many as the town has always had, none
  // within sight of another.
  const pool = [
    ...wanted,
    ...houses
      .filter((h) => !wanted.includes(h))
      .sort((a, b) => hash(a.box, 911) - hash(b.box, 911)),
  ];
  for (const hs of pool) {
    if (ladders.length >= plan.ladders) break;
    const b = hs.box,
      top = b.y + b.h / 2;
    if (hs.pitched || top < 6 || stepped.has(hs)) continue;
    const front = doorAt(b, around(b))?.face;
    let best: { score: number; l: Ladder } | undefined;
    for (const bayAt of plainBays(b)) {
      const f = bayAt.face,
        { axis, sign: s } = f,
        at = f.centre + bayAt.u,
        reach = ladderShape.half + 0.17;
      const zone = strip(b, axis, s, at - reach, at + reach, 0, 0.8),
        ahead = strip(b, axis, s, at - 0.6, at + 0.6, 0, 1.8),
        over = strip(b, axis, s, at - 0.8, at + 0.8, 0, 1.4),
        landing = strip(b, axis, s, at - 0.7, at + 0.7, -1.4, 1.4);
      if (!clearOf(zone, ahead)) continue;
      if (overhead.some((o) => overlap(o, over))) continue;
      if (onRoof.some((o) => overlap(o, landing))) continue;
      // How much better this spot is than another.
      const corner = bayAt.i === 0 || bayAt.i === bayAt.count - 1,
        side = f.length < 4,
        main = front && front.axis === axis && front.sign === s,
        alley = pairs.some(
          (p) =>
            p.axis === axis &&
            ((s > 0 && p.a === hs) || (s < 0 && p.b === hs)) &&
            at > p.lo &&
            at < p.hi,
        );
      const score =
        (corner ? 2 : 0) + (side ? 2 : main ? 0 : 1) + (alley ? 1 : 0);
      if (best && best.score >= score) continue;
      if (
        ladders.some(
          (o) =>
            Math.hypot(
              o.x - (axis === "x" ? f.plane : at),
              o.z - (axis === "x" ? at : f.plane),
            ) < ladderApart,
        )
      )
        continue;
      const stand = f.plane + s * ladderShape.stand;
      best = {
        score,
        l:
          axis === "x"
            ? { x: stand, z: at, base: 0, top, nx: -s, nz: 0 }
            : { x: at, z: stand, base: 0, top, nx: 0, nz: -s },
      };
    }
    if (!best) continue;
    const l = best.l;
    extras.push(
      l.nx
        ? strip(b, "x", -l.nx as 1 | -1, l.z - 1, l.z + 1, 0, 2)
        : strip(b, "z", -l.nz as 1 | -1, l.x - 1, l.x + 1, 0, 2),
    );
    ladders.push(l);
    links.push({
      kind: "ladder",
      a: { x: l.x, y: 0, z: l.z },
      b: {
        x: l.x + l.nx * ladderShape.landing,
        y: top,
        z: l.z + l.nz * ladderShape.landing,
      },
    });
  }
  return {
    houses,
    streets,
    blocks: blocks.map((b) => b.r),
    roofs,
    links,
    ladders,
  };
}
