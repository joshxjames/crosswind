import manifest from "../assets/manifest.json";
import { decor, solids, waters, type Box } from "./world";
import {
  type Chunk,
  city,
  core,
  districtSpawn,
  landmarks,
  lane,
  patrolRoutes,
} from "./district";
import { sites } from "./inventory";
import { missions } from "./missions";
import { anchors, ladders, ropes, zips } from "./rides";
import { plate } from "./props";
import { bots, crates } from "./combat";
import { architecture, GLASS, PLANK } from "./architecture";
import { parkLawns } from "./nature";
import { quarterAt, type Quarter } from "./town";
import { finish } from "./navigation";
import { onLand } from "./riverside";
import {
  leewardCity,
  leewardLandmarks,
  leewardQuarterAt,
  leewardSolids,
  leewardStreets,
  leewardTown,
} from "./leeward";
import { leeward, outOf } from "./realm";
import { counter, register } from "./wardens";

// Town dressing: barrels, sacks, stalls, carts, wells, fences, lanterns,
// torches, braziers and banners laid out around the town. None of it
// collides. It stands against walls, in corners and at the edges of open
// ground, and keeps clear of everything the game uses: routes, patrols,
// mission marks, harvest sites, spawns, rides and the roads. The layout is
// worked out from the world once, after every fixture is installed, and is
// the same on every run.
export type Kind =
  | "cask"
  | "sack"
  | "hay"
  | "cratestack"
  | "cart"
  | "well"
  | "fence"
  | "lantern"
  | "torch"
  | "brazier"
  | "stall"
  | "bannerpole"
  | "anvil"
  | "wallbanner"
  | "vine"
  | "table"
  | "bench"
  | "stool"
  | "coffer"
  | "weaponstand"
  | "barrelrack"
  | "produce"
  | "whetstone"
  | "bucket"
  | "barrow";
export const models: { [K in Kind]: string } = {
  cask: "prop.cask",
  sack: "prop.sack",
  hay: "prop.hay",
  cratestack: "prop.cratestack",
  cart: "prop.cart",
  well: "prop.well",
  fence: "prop.fence",
  lantern: "prop.lantern",
  torch: "prop.torch",
  brazier: "prop.brazier",
  stall: "prop.stall",
  bannerpole: "prop.bannerpole",
  anvil: "prop.anvil",
  wallbanner: "prop.wallbanner",
  vine: "prop.vine",
  table: "prop.table",
  bench: "prop.bench",
  stool: "prop.stool",
  coffer: "prop.coffer",
  weaponstand: "prop.weaponstand",
  barrelrack: "prop.barrelrack",
  produce: "prop.produce",
  whetstone: "prop.whetstone",
  bucket: "prop.bucket",
  barrow: "prop.barrow",
};
// Other models a kind may be drawn with, picked piece by piece. Each is
// sized by its own model.
export const variants: Partial<{ [K in Kind]: string[] }> = {
  cask: ["prop.cask", "prop.cask", "prop.applecask"],
  stall: ["prop.stall", "prop.stall", "prop.stallcart"],
  wallbanner: ["prop.wallbanner", "prop.wallpennant"],
  vine: ["prop.vine", "prop.vinetall"],
};
// Cloth for awnings and banners: madder red, woad blue and ochre.
export const cloth = ["#8e2a22", "#2c4a73", "#b8862b"];
// A placed piece. (x, y, z) is the centre of its base and yaw turns the
// model, whose back is +Z. w, h and d are its upright bounds in the world.
export type Piece = {
  kind: Kind;
  // The model it is drawn with: the kind's own or one of its variants.
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  cloth?: string;
};
type Rect = { x0: number; x1: number; z0: number; z1: number };
// A town to be dressed: its boxes and chunks, where its roads run, how far
// it reaches, and what kind of quarter a place in it is. `busy` places have
// more standing about.
type Ground = {
  seed: number;
  boxes: readonly Box[];
  chunks: readonly Chunk[];
  onRoad(r: Rect): boolean;
  inside(r: Rect): boolean;
  yard(x: number, z: number): boolean;
  busy(x: number, z: number): boolean;
  quarterAt(x: number, z: number): Quarter;
  middle: { x: number; z: number };
  reach: number;
};
const size = (id: string) => {
  const a = manifest.assets.find((m) => m.id === id)!;
  return a.dimensions as [number, number, number];
};
// Mounted pieces hang on walls at this height, below the first storey ledge.
export const mountHeight = 1.9;
// Spawn points of every mode and the e2e routes through the yard and town.
export const starts = [
  { x: 0, z: -2 },
  { x: 0, z: -7.25 },
  { x: 0, z: -20 },
  { x: 11.05, z: -22 },
  { x: 20, z: -18 },
  { x: -19, z: -17 },
  { x: districtSpawn.x, z: districtSpawn.z },
];
type Line = { a: { x: number; z: number }; b: { x: number; z: number } };
export const testRoutes: { line: Line; r: number }[] = [
  // The yard course: north over the roof steps, then west to the soft mat.
  { line: { a: { x: 0, z: -2 }, b: { x: 0, z: 22 } }, r: 3.2 },
  { line: { a: { x: 1, z: 21 }, b: { x: -10, z: 21 } }, r: 3 },
  // The town walk up the market street.
  { line: { a: { x: 64, z: -60 }, b: { x: 64, z: 60 } }, r: 4.8 },
];
// The yard is busy with courses and drills, so dressing on its ground is
// placed by hand in its quiet corners, and still checked like the rest.
const back = Math.PI;
export const yardPieces: [Kind, number, number, number][] = [
  // A smith's corner and a cart south of the depot's harvest row.
  ["anvil", 20, -25.6, back],
  ["brazier", 23.2, -25.8, 0],
  ["cart", 27.2, -25.9, back],
  ["whetstone", 24.6, -25.7, back],
  ["cask", 16.4, -25.5, 0.3],
  ["cask", 17.3, -25.7, -0.2],
  ["sack", 15.5, -25.85, 0.5],
  ["cratestack", 13.6, -26, back],
  // Hay and stores along the west edge behind the range.
  ["hay", -30.2, -21, back / 2],
  ["hay", -30.2, -19.8, back / 2],
  ["fence", -28.9, -20.4, back / 2],
  ["cratestack", -30.4, -13.5, back / 2],
  ["cask", -30.5, -11.6, 0.2],
  ["cask", -30.4, -10.7, -0.4],
  ["coffer", -30.3, -9.2, back / 2],
  // Arms for the range and the drill ground.
  ["weaponstand", -30.3, -16.6, back / 2],
  ["weaponstand", -8.6, -3.4, 0],
  // Banners either side of the start line.
  ["bannerpole", -5.6, -3.2, 0],
  ["bannerpole", 4.8, -3.6, 0],
];
export const yard = (x: number, z: number) =>
  Math.abs(x) < 32 && Math.abs(z) < 32;
// The travelled part of the streets: the market street's grid of road
// bands, and elsewhere the alleys and the middle of the town's streets
// (src/district.ts).
export function onRoad(r: Rect) {
  for (const [x, z] of [
    [r.x0, r.z0],
    [r.x1, r.z0],
    [r.x0, r.z1],
    [r.x1, r.z1],
    [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2],
  ]) {
    const cx = Math.floor(x / 32) * 32 + 16,
      cz = Math.floor(z / 32) * 32 + 16;
    if (yard(cx, cz)) continue;
    if (!core(cx, cz)) {
      if (lane(x, z)) return true;
      continue;
    }
    if (Math.abs(x - cx) > 12.9 || Math.abs(z - cz) > 12.9) return true;
  }
  return false;
}
// Leeward's (src/leeward.ts): its lanes to the walls, and its two main
// streets but for a strip along each side.
const lanes = [...leewardTown.streets, ...leewardStreets];
const leewardRoad = (r: Rect) =>
  lanes.some((s) => {
    if (r.x1 < s.x0 || r.x0 > s.x1 || r.z1 < s.z0 || r.z0 > s.z1) return false;
    const w = s.x1 - s.x0,
      d = s.z1 - s.z0,
      strip = Math.min(w, d) < 3.2 ? 0 : 0.95;
    return w < d
      ? r.x1 > s.x0 + strip && r.x0 < s.x1 - strip
      : r.z1 > s.z0 + strip && r.z0 < s.z1 - strip;
  });
const grounds: Record<"crosswind" | "leeward", () => Ground> = {
  crosswind: () => ({
    seed: 4127,
    boxes: solids,
    chunks: [...city.values()],
    onRoad,
    // Inside the town, or on the riverside quarter's ground clear of its
    // quay edges (src/riverside.ts).
    inside: (r) =>
      Math.max(
        Math.abs(r.x0),
        Math.abs(r.x1),
        Math.abs(r.z0),
        Math.abs(r.z1),
      ) <= 124 ||
      (onLand(r.x0, r.z0, 1) && onLand(r.x1, r.z1, 1)),
    yard,
    busy: (x, z) => yard(x, z) || core(x, z),
    quarterAt: (x, z) => quarterAt(x, z).kind,
    middle: { x: 0, z: 0 },
    reach: 120,
  }),
  leeward: () => ({
    seed: 9377,
    boxes: leewardSolids,
    chunks: [...leewardCity.values()],
    onRoad: leewardRoad,
    inside: (r) =>
      outOf(leeward, r.x0, r.z0) < -2 && outOf(leeward, r.x1, r.z1) < -2,
    yard: () => false,
    busy: (x, z) => Math.hypot(x - leeward.x, z - leeward.z) < 40,
    quarterAt: leewardQuarterAt,
    middle: { x: leeward.x, z: leeward.z },
    reach: leeward.half - 4,
  }),
};
const toRect = (b: { x: number; z: number; w: number; d: number }): Rect => ({
  x0: b.x - b.w / 2,
  x1: b.x + b.w / 2,
  z0: b.z - b.d / 2,
  z1: b.z + b.d / 2,
});
const span = (b: Box) => {
  const w = b.cross ? b.d : b.w,
    d = b.cross ? b.w : b.d,
    h = b.h + Math.abs(Math.sin(b.angle)) * d;
  return {
    ...toRect({ x: b.x, z: b.z, w, d }),
    y0: b.y - h / 2,
    y1: b.y + h / 2,
  };
};
// Distance from a point to a rectangle, zero inside it.
const rectDistance = (r: Rect, x: number, z: number) =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
function segmentRect(l: Line, r: Rect) {
  const { a, b } = l;
  // The slab test: does the segment cross the rectangle?
  let t0 = 0,
    t1 = 1;
  for (const [p, d, lo, hi] of [
    [a.x, b.x - a.x, r.x0, r.x1],
    [a.z, b.z - a.z, r.z0, r.z1],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) t0 = 2;
      continue;
    }
    const u = (lo - p) / d,
      v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  if (t0 <= t1) return 0;
  const toSegment = (x: number, z: number) => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      k = Math.max(
        0,
        Math.min(
          1,
          ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1),
        ),
      );
    return Math.hypot(a.x + dx * k - x, a.z + dz * k - z);
  };
  return Math.min(
    rectDistance(r, a.x, a.z),
    rectDistance(r, b.x, b.z),
    toSegment(r.x0, r.z0),
    toSegment(r.x1, r.z0),
    toSegment(r.x0, r.z1),
    toSegment(r.x1, r.z1),
  );
}
// Everything a piece must keep its distance from, as points and lines with
// the clearance each needs.
export function keepClear(dressed = ornament()) {
  const points: { x: number; z: number; r: number; y?: number }[] = [];
  const lines: { line: Line; r: number }[] = [...testRoutes];
  for (const s of sites) points.push({ x: s.x, z: s.z, r: 2.2 });
  for (const m of missions)
    for (const o of m.objectives)
      if (o.on === "reach")
        points.push({ x: o.x, z: o.z, r: (o.radius ?? 2) + 1.5 });
  for (const l of [...landmarks, ...leewardLandmarks])
    points.push({ x: l.x, z: l.z, r: l.kind === "route" ? 5 : 3.5 });
  for (const s of [...starts, counter, register]) points.push({ ...s, r: 4 });
  for (const route of patrolRoutes)
    route.forEach(([x, z], i) => {
      const [nx, nz] = route[(i + 1) % route.length];
      lines.push({ line: { a: { x, z }, b: { x: nx, z: nz } }, r: 1.8 });
    });
  for (const l of ladders) points.push({ x: l.x, z: l.z, r: 2.5 });
  for (const z of zips) lines.push({ line: { a: z.from, b: z.to }, r: 2 });
  for (const a of anchors) {
    points.push(
      { x: a.x, z: a.z, r: 2.5 },
      { x: a.land.x, z: a.land.z, r: 2.5 },
    );
  }
  for (const r of ropes) points.push({ x: r.x, z: r.z, r: r.length + 1.5 });
  points.push({ x: plate.x, z: plate.z, r: 2 });
  for (const t of [...bots, ...crates]) points.push({ x: t.x, z: t.z, r: 3 });
  const areas: Rect[] = [
    ...waters.map((w) => toRect({ ...w, w: w.w + 2, d: w.d + 2 })),
    // The vault and the yard the pushable crate is moved about in.
    { x0: -32, x1: -17, z0: 17, z1: 32 },
    // Lawns, where the planting grows.
    ...parkLawns.map((l) =>
      toRect({ x: l.x, z: l.z, w: 2 * l.half, d: 2 * l.half }),
    ),
    // The street in front of every door.
    ...doors(dressed).map((b) => {
      const r = span(b);
      const thin = r.x1 - r.x0 < r.z1 - r.z0;
      return thin
        ? { x0: r.x0 - 1.8, x1: r.x1 + 1.8, z0: r.z0 - 0.5, z1: r.z1 + 0.5 }
        : { x0: r.x0 - 0.5, x1: r.x1 + 0.5, z0: r.z0 - 1.8, z1: r.z1 + 1.8 };
    }),
  ];
  return { points, lines, areas };
}
// The drawn-only dressing of buildings, made exactly as the renderer makes
// it: the yard's fixtures at once, the town chunk by chunk.
export function ornament() {
  const city2 = [...city.values()];
  const inCity = new Set(city2.flatMap((c) => c.solid));
  return [
    ...architecture(
      solids.filter((b) => !inCity.has(b)),
      solids,
    ),
    ...city2.flatMap((c) => architecture(c.solid, solids)),
  ];
}
// Doorways: tall plank leaves standing on the ground.
export const doors = (pieces: Box[]) =>
  pieces.filter((b) => b.colour === PLANK && b.h > 1.8 && b.y - b.h / 2 < 0.1);
// Boxes a piece may not pass through: every solid but the ground, and every
// raised decoration. Bucketed in 8 m cells.
function obstacles(town: Ground, extra: Box[]) {
  const raised = (b: Box) => {
    const s = span(b);
    return s.y1 > 0.06 && Math.max(b.w, b.d) < 100;
  };
  const all = [
    ...new Set([
      ...town.boxes,
      ...(town.boxes === solids ? decor : []),
      ...town.chunks.flatMap((c) => [...c.solid, ...c.detail]),
      ...extra,
    ]),
  ].filter(raised);
  type Span = ReturnType<typeof span> & { box: Box };
  const cells = new Map<string, Span[]>();
  const spans = all.map((b) => ({ ...span(b), box: b }));
  for (const s of spans) {
    for (let i = Math.floor(s.x0 / 8); i <= Math.floor(s.x1 / 8); i++)
      for (let j = Math.floor(s.z0 / 8); j <= Math.floor(s.z1 / 8); j++) {
        const k = i + "," + j;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k)!.push(s);
      }
  }
  return {
    near(r: Rect): Span[] {
      const i0 = Math.floor(r.x0 / 8),
        i1 = Math.floor(r.x1 / 8),
        j0 = Math.floor(r.z0 / 8),
        j1 = Math.floor(r.z1 / 8);
      if (i0 === i1 && j0 === j1) return cells.get(i0 + "," + j0) ?? [];
      const out = new Set<Span>();
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++)
          for (const s of cells.get(i + "," + j) ?? []) out.add(s);
      return [...out];
    },
    spans,
  };
}
// Rectangles bucketed in 8 m cells, for quick overlap queries.
class Grid<T extends Rect> {
  private cells = new Map<string, T[]>();
  add(r: T, grow = 0) {
    for (
      let i = Math.floor((r.x0 - grow) / 8);
      i <= Math.floor((r.x1 + grow) / 8);
      i++
    )
      for (
        let j = Math.floor((r.z0 - grow) / 8);
        j <= Math.floor((r.z1 + grow) / 8);
        j++
      ) {
        const k = i + "," + j;
        const list = this.cells.get(k);
        if (list) list.push(r);
        else this.cells.set(k, [r]);
      }
  }
  near(r: Rect) {
    const i0 = Math.floor(r.x0 / 8),
      i1 = Math.floor(r.x1 / 8),
      j0 = Math.floor(r.z0 / 8),
      j1 = Math.floor(r.z1 / 8);
    if (i0 === i1 && j0 === j1) return this.cells.get(i0 + "," + j0) ?? [];
    const out = new Set<T>();
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const s of this.cells.get(i + "," + j) ?? []) out.add(s);
    return [...out];
  }
}
// The upright bounds of a piece, for its kind and turn.
export function footprint(kind: Kind, yaw: number, model = models[kind]) {
  const [w, h, d] = size(model);
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw));
  return { w: c * w + s * d, h, d: s * w + c * d };
}
export const pieceRect = (p: Piece): Rect => toRect(p);
const cached: { [where: string]: Piece[] } = {};
// The layout of a town. Call after the world's fixtures are installed.
export function dressing(
  seed?: number,
  where: "crosswind" | "leeward" = "crosswind",
) {
  if (seed === undefined && cached[where]) return cached[where];
  const pieces = finish(lay(grounds[where](), where, seed));
  if (seed === undefined) cached[where] = pieces;
  return pieces;
}
// The same a little at a time, for a town the player is still on the way to.
export function* dressingFor(
  where: "crosswind" | "leeward",
): Generator<void, Piece[]> {
  return (cached[where] ??= yield* lay(grounds[where](), where));
}
function* lay(
  town: Ground,
  where: "crosswind" | "leeward",
  seed = town.seed,
): Generator<void, Piece[]> {
  const { yard, busy } = town;
  let state = seed >>> 0;
  const random = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pick = <T>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)];
  // Variants and the later passes draw from streams of their own, so the
  // first pass lays out the same whichever models are drawn.
  const stream = (start: number) => {
    let at = start >>> 0;
    return () =>
      (at = (Math.imul(at, 1664525) + 1013904223) >>> 0) / 4294967296;
  };
  const looks = stream(seed * 7 + 3),
    later = stream(seed * 13 + 11);
  const look = (kind: Kind) => {
    const list = variants[kind];
    return list ? list[Math.floor(looks() * list.length)] : models[kind];
  };
  const dressed: Box[] = [];
  // One by one: a town's worth is too many to pass as arguments in a browser
  // with a small stack.
  if (where === "crosswind") for (const b of ornament()) dressed.push(b);
  else
    for (const c of town.chunks) {
      for (const b of architecture(c.solid, town.boxes as Box[]))
        dressed.push(b);
      yield;
    }
  const world = obstacles(town, dressed),
    clear = keepClear(dressed),
    placed: Piece[] = [];
  const areas = new Grid<Rect>();
  for (const a of clear.areas) areas.add(a);
  const taken = new Grid<Rect & { piece: Piece }>();
  const free = (r: Rect, y0: number, y1: number, gap = 0.02) =>
    world
      .near(r)
      .every(
        (s) =>
          s.x1 <= r.x0 + gap ||
          s.x0 >= r.x1 - gap ||
          s.z1 <= r.z0 + gap ||
          s.z0 >= r.z1 - gap ||
          s.y1 <= y0 + 0.01 ||
          s.y0 >= y1 - 0.01,
      );
  const away = (r: Rect, ground: boolean) =>
    clear.points.every(
      (p) => rectDistance(r, p.x, p.z) >= (ground ? p.r : p.r * 0.5),
    ) &&
    (!ground || clear.lines.every((l) => segmentRect(l.line, r) >= l.r)) &&
    areas
      .near(r)
      .every(
        (a) => a.x1 <= r.x0 || a.x0 >= r.x1 || a.z1 <= r.z0 || a.z0 >= r.z1,
      );
  const spaced = (r: Rect, y0: number, y1: number, margin: number) =>
    taken.near(r).every(({ piece: q, ...o }) => {
      return (
        o.x1 + margin <= r.x0 ||
        o.x0 - margin >= r.x1 ||
        o.z1 + margin <= r.z0 ||
        o.z0 - margin >= r.z1 ||
        q.y + q.h <= y0 ||
        q.y >= y1
      );
    });
  const inYard = (r: Rect) =>
    yard(r.x0, r.z0) ||
    yard(r.x1, r.z1) ||
    yard(r.x0, r.z1) ||
    yard(r.x1, r.z0);
  function tryPlace(
    kind: Kind,
    x: number,
    y: number,
    z: number,
    yaw: number,
    extra: Partial<Piece> = {},
    authored = false,
  ) {
    const model = extra.model ?? models[kind];
    const f = footprint(kind, yaw, model);
    const piece: Piece = { kind, model, x, y, z, yaw, ...f, ...extra };
    const r = toRect(piece),
      ground = y < 0.5;
    if (!town.inside(r)) return;
    if (ground && inYard(r) && !authored) return;
    if (ground && town.onRoad(r)) return;
    if (
      // Touching is allowed, overlapping by more than a few millimetres not.
      !free(r, y, y + f.h, 0.004) ||
      !away(r, ground) ||
      !spaced(r, y, y + f.h, kind === "cask" || kind === "sack" ? 0.03 : 0.12)
    )
      return;
    placed.push(piece);
    taken.add({ ...r, piece }, 0.2);
    return piece;
  }
  for (const [kind, x, z, yaw] of where === "crosswind" ? yardPieces : [])
    tryPlace(
      kind,
      x,
      0,
      z,
      yaw,
      { cloth: cloth[Math.floor(Math.abs(x)) % 3] },
      true,
    );
  // Walls: the upright faces of buildings, towers, piers and the boundary.
  const walls = world.spans.filter(
    ({ box: b }) =>
      !b.angle &&
      !b.built &&
      !b.feature &&
      b.h >= 3.5 &&
      Math.min(b.w, b.d) >= 2.5 &&
      b.y - b.h / 2 < 0.05,
  );
  type Face = {
    x: number;
    z: number;
    nx: number;
    nz: number;
    length: number;
    top: number;
  };
  const faces: Face[] = [];
  for (const s of walls) {
    const b = s.box;
    faces.push(
      { x: s.x1, z: b.z, nx: 1, nz: 0, length: s.z1 - s.z0, top: s.y1 },
      { x: s.x0, z: b.z, nx: -1, nz: 0, length: s.z1 - s.z0, top: s.y1 },
      { x: b.x, z: s.z1, nx: 0, nz: 1, length: s.x1 - s.x0, top: s.y1 },
      { x: b.x, z: s.z0, nx: 0, nz: -1, length: s.x1 - s.x0, top: s.y1 },
    );
  }
  // A model's back (+Z) goes to the wall: its front faces the normal.
  const facing = (f: Face) => Math.atan2(-f.nx, -f.nz);
  // A point on the face, `along` from its middle, `out` from the wall.
  const at = (f: Face, along: number, out: number) => ({
    x: f.x + f.nx * out - f.nz * along,
    z: f.z + f.nz * out + f.nx * along,
  });
  // How far detail on the wall stands proud around a spot, so a piece is
  // set just beyond it. Undefined where something larger is in the way.
  function proud(
    f: Face,
    along: number,
    half: number,
    y1: number,
    y0 = 0.06,
    mounted = false,
  ) {
    // A light on the wall keeps off windows and doors.
    const margin = mounted ? 0.35 : 0;
    const a = at(f, along - half - margin, 0),
      b = at(f, along + half + margin, 0.45);
    const r: Rect = {
      x0: Math.min(a.x, b.x),
      x1: Math.max(a.x, b.x),
      z0: Math.min(a.z, b.z),
      z1: Math.max(a.z, b.z),
    };
    let out = 0;
    for (const s of world.near(r)) {
      if (s.y1 <= y0 - margin || s.y0 >= y1 + margin) continue;
      if (s.x1 <= r.x0 || s.x0 >= r.x1 || s.z1 <= r.z0 || s.z0 >= r.z1)
        continue;
      if (mounted && (s.box.colour === GLASS || s.box.colour === PLANK))
        return undefined;
      const reach =
        f.nx > 0
          ? s.x1 - f.x
          : f.nx < 0
            ? f.x - s.x0
            : f.nz > 0
              ? s.z1 - f.z
              : f.z - s.z0;
      if (reach > 0.4) return undefined;
      out = Math.max(out, reach);
    }
    return out;
  }
  const clutter: Kind[] = [
    "cask",
    "cask",
    "sack",
    "hay",
    "cratestack",
    "cart",
    "stall",
    "anvil",
  ];
  // What stands about in each quarter of the town (src/town.ts), and how
  // much: the terraces are long, so the town at large is dressed more
  // sparsely than the market and the yard.
  const trades: Partial<Record<Quarter, Kind[]>> = {
    crafts: ["cask", "cratestack", "cratestack", "anvil", "cart", "sack"],
    poor: ["sack", "hay", "hay", "cask", "cratestack"],
    rich: ["cask", "cart", "stall"],
    church: ["stall", "cask", "sack"],
  };
  for (const [i, f] of faces.entries()) {
    if (i % 24 === 23) yield;
    if (f.length < 1.4) continue;
    const yaw = facing(f);
    const quarter = town.quarterAt(f.x, f.z),
      share = busy(f.x, f.z) ? 0.42 : quarter === "rich" ? 0.24 : 0.4,
      stock = trades[quarter] ?? clutter;
    let along = -f.length / 2 + 0.3 + random() * 1.5;
    while (along < f.length / 2 - 0.3) {
      const roll = random();
      if (roll < share) {
        let kind = pick(stock);
        // Fewer large pieces, and only where the wall runs on.
        if (kind === "anvil" && random() < 0.6) kind = "cratestack";
        const model = look(kind);
        const f0 = footprint(kind, yaw, model);
        const width = Math.abs(f.nx) ? f0.d : f0.w,
          depth = Math.abs(f.nx) ? f0.w : f0.d;
        const centre = along + width / 2;
        if (centre + width / 2 > f.length / 2 - 0.1) break;
        const stand = proud(f, centre, width / 2, f0.h);
        if (stand !== undefined) {
          const spot = at(f, centre, stand + 0.06 + depth / 2);
          // Round things sit at a slight angle; the rest square to the wall.
          const turn =
            kind === "cask" || kind === "sack"
              ? yaw + (random() - 0.5) * 0.6
              : yaw;
          const done = tryPlace(kind, spot.x, 0, spot.z, turn, {
            cloth: kind === "stall" ? pick(cloth) : undefined,
            model,
          });
          if (done && (kind === "cask" || kind === "sack")) {
            // A cluster: one or two more beside it, sometimes a sack on top.
            const more = 1 + Math.floor(random() * 2);
            for (let i = 1; i <= more; i++) {
              const next = at(
                f,
                centre + i * (width + 0.05),
                stand + 0.06 + depth / 2 + (random() - 0.5) * 0.12,
              );
              const other = random() < 0.6 ? kind : "sack";
              tryPlace(other, next.x, 0, next.z, yaw + (random() - 0.5) * 0.8, {
                model: look(other),
              });
            }
          }
          if (done && kind === "stall")
            for (const side of [-1, 1])
              if (random() < 0.5) {
                const next = at(
                  f,
                  centre + side * (width / 2 + 0.45),
                  stand + 0.36,
                );
                tryPlace(
                  random() < 0.5 ? "cask" : "sack",
                  next.x,
                  0,
                  next.z,
                  yaw,
                );
              }
          if (done && kind === "hay" && random() < 0.5) {
            // A small pen: a fence run in front of the bales.
            const fence = at(f, centre, stand + 0.06 + depth + 0.6);
            tryPlace("fence", fence.x, 0, fence.z, yaw);
          }
        }
        along += width + 0.8 + random() * 3;
      } else along += 1.2 + random() * 2.4;
    }
    // Wall lights, a little above head height, spaced along the face.
    if (f.top >= 5 && f.length >= 4) {
      const kind: Kind = random() < 0.55 ? "torch" : "lantern";
      const gap = (busy(f.x, f.z) ? 7 : 9) + random() * 4;
      for (
        let a = -f.length / 2 + 1.5 + random() * 2;
        a < f.length / 2 - 1.2;
        a += gap
      ) {
        const fp = footprint(kind, yaw);
        const depth = Math.abs(f.nx) ? fp.w : fp.d;
        const stand = proud(f, a, 0.2, mountHeight + fp.h, mountHeight, true);
        if (stand === undefined) continue;
        const spot = at(f, a, stand + 0.04 + depth / 2);
        tryPlace(kind, spot.x, mountHeight, spot.z, yaw);
      }
    }
  }
  // Open ground near walls: braziers, banner poles, wells and carts. Each
  // kind keeps its distance from others of its kind.
  const spread: { kind: Kind; every: number; near: [number, number] }[] = [
    { kind: "well", every: 48, near: [2.2, 6] },
    { kind: "bannerpole", every: 12, near: [1, 3.5] },
    { kind: "brazier", every: 13, near: [1.2, 4] },
  ];
  const wallCells = new Map<string, typeof walls>();
  for (const s of walls)
    for (
      let i = Math.floor((s.x0 - 6) / 8);
      i <= Math.floor((s.x1 + 6) / 8);
      i++
    )
      for (
        let j = Math.floor((s.z0 - 6) / 8);
        j <= Math.floor((s.z1 + 6) / 8);
        j++
      ) {
        const k = i + "," + j;
        if (!wallCells.has(k)) wallCells.set(k, []);
        wallCells.get(k)!.push(s);
      }
  const nearest = (x: number, z: number) => {
    let best = Infinity;
    for (const s of wallCells.get(
      Math.floor(x / 8) + "," + Math.floor(z / 8),
    ) ?? [])
      best = Math.min(best, rectDistance(s, x, z));
    return best;
  };
  for (const { kind, every, near } of spread) {
    const mine: Piece[] = [];
    for (let gx = -town.reach; gx <= town.reach; gx += 3)
      for (let gz = -town.reach; gz <= town.reach; gz += 3) {
        if (random() > 0.35) continue;
        const x = town.middle.x + gx + (random() - 0.5) * 2,
          z = town.middle.z + gz + (random() - 0.5) * 2;
        const gap = nearest(x, z);
        if (gap < near[0] || gap > near[1]) continue;
        if (mine.some((p) => Math.hypot(p.x - x, p.z - z) < every)) continue;
        const done = tryPlace(
          kind,
          x,
          0,
          z,
          Math.floor(random() * 4) * (Math.PI / 2),
          {
            cloth: kind === "bannerpole" ? pick(cloth) : undefined,
          },
        );
        if (done) mine.push(done);
      }
  }
  // A later pass, after everything above: banners and ivy on the walls,
  // and chests, racks, tables and the like at their feet, in what room is
  // left.
  const choose = <T>(list: readonly T[]) =>
    list[Math.floor(later() * list.length)];
  // A piece against a face, `along` from its middle, with its foot at y.
  const against = (
    f: Face,
    kind: Kind,
    along: number,
    y: number,
    extra: Partial<Piece> = {},
    // How far below its foot it reaches (a banner's cloth hangs down).
    below = 0,
  ) => {
    const model = extra.model ?? models[kind],
      yaw = facing(f),
      fp = footprint(kind, yaw, model);
    const width = Math.abs(f.nx) ? fp.d : fp.w,
      depth = Math.abs(f.nx) ? fp.w : fp.d;
    if (Math.abs(along) + width / 2 > f.length / 2 - 0.2) return undefined;
    const stand = proud(f, along, width / 2, y + fp.h, y - below + 0.06, y > 0);
    if (stand === undefined) return undefined;
    const spot = at(f, along, stand + 0.04 + depth / 2);
    return tryPlace(kind, spot.x, y, spot.z, yaw, { ...extra, model });
  };
  const goods: Kind[] = [
    "coffer",
    "barrelrack",
    "table",
    "bucket",
    "barrow",
    "produce",
    "coffer",
    "stool",
  ];
  for (const [i, f] of faces.entries()) {
    if (i % 24 === 23) yield;
    if (f.length < 3) continue;
    if (f.top >= 6 && f.length >= 5 && later() < 0.7)
      against(
        f,
        "wallbanner",
        (later() - 0.5) * (f.length - 3),
        2.6,
        { model: look("wallbanner"), cloth: choose(cloth) },
        0.8,
      );
    if (f.top >= 4 && later() < 0.35)
      against(f, "vine", (later() - 0.5) * (f.length - 2), 0.7, {
        model: look("vine"),
      });
    for (
      let along = -f.length / 2 + 0.8 + later() * 3;
      along < f.length / 2 - 0.8;
      along += 2.5 + later() * 6
    ) {
      if (later() > (busy(f.x, f.z) ? 0.22 : 0.2)) continue;
      const kind = choose(goods);
      const done = against(f, kind, along, 0);
      // A bench drawn up to the table.
      if (done && kind === "table") {
        const out = size(done.model)[2] / 2 + size(models.bench)[2] / 2 + 0.12;
        tryPlace(
          "bench",
          done.x - Math.sin(done.yaw) * out,
          0,
          done.z - Math.cos(done.yaw) * out,
          done.yaw,
        );
      }
    }
  }
  // Produce and stools beside the stalls.
  for (const stall of placed.filter((p) => p.kind === "stall")) {
    const [w, , d] = size(stall.model);
    const c = Math.cos(stall.yaw),
      s = Math.sin(stall.yaw);
    for (const side of [-1, 1]) {
      if (later() < 0.4) continue;
      const kind = choose(["produce", "stool", "bucket", "produce"] as Kind[]);
      const lx = side * (w / 2 + 0.45),
        lz = -d / 2 + 0.3;
      tryPlace(
        kind,
        stall.x + lx * c + lz * s,
        0,
        stall.z - lx * s + lz * c,
        stall.yaw,
      );
    }
  }
  return placed;
}
// Where flames burn on the placed pieces, from each model's flame socket.
export function flames(pieces: Piece[]) {
  return pieces.flatMap((p) => {
    const info = manifest.assets.find((a) => a.id === p.model);
    const s = (info?.sockets as { flame?: number[] } | undefined)?.flame;
    if (!s) return [];
    const c = Math.cos(p.yaw),
      n = Math.sin(p.yaw);
    return [
      {
        x: p.x + s[0] * c + s[2] * n,
        y: p.y + s[1],
        z: p.z - s[0] * n + s[2] * c,
        kind: p.kind,
      },
    ];
  });
}
