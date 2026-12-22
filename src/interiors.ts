import manifest from "../assets/manifest.json";
import { box, decor, solids, type Box } from "./world";
import { city } from "./district";
import { GLASS, IRON, OAK, PLANK, STONE } from "./architecture";

// Shop Row: a street of buildings you can walk into, about the West Arcade
// (-64, 0). A tavern, a smithy, a provisioner and apothecary, a fletcher,
// three town houses and, down a crooked lane, the witch's store. Each has
// real walls, floors, stairs to an upper floor, furniture, windows and a
// doorway that the player and the townsfolk walk through. The outer walls
// keep their storey ledges, so every roof is still climbed from the street.
//
// Everything is laid out here as boxes and placed models, with no browser
// dependencies: the controller, the camera and the navigation grid use the
// boxes, and src/interiorVisuals.ts draws the models, lamps and signs.

// The ground this street owns. Nothing of the district's is kept inside it
// but the paint on the ground.
export const shopRow = { x0: -100, x1: -30, z0: -28, z1: 28 };

export const wallThickness = 0.5;
// The upper floor's top and the height of the steps up to it.
export const upper = 3,
  rise = 0.25,
  tread = 0.35;
type Point = { x: number; y: number; z: number };
type Side = "n" | "s" | "e" | "w";
export type Kind =
  "tavern" | "smithy" | "provisioner" | "fletcher" | "witch" | "house";
export type Building = {
  id: string;
  name: string;
  kind: Kind;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height: number;
  // Two storeys, or one tall room (the witch's).
  storeys: 1 | 2;
  // Just outside the doorway and just inside it, on the navigation grid.
  outside: Point;
  inside: Point;
};
// A model from the asset library standing in a room. Its collision box is
// its upright bounds, turned with it (quarter turns only).
export type Prop = {
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale?: number;
  solid?: boolean;
};
// Shapes the visuals draw that the asset library has none of.
export type Feature =
  | { kind: "cauldron"; x: number; y: number; z: number; r: number }
  | { kind: "herbs"; x: number; y: number; z: number; tint: string }
  | {
      kind: "sign";
      x: number;
      y: number;
      z: number;
      text: string;
      facing: Side;
      tint: string;
    };
export type Lamp = Point & { colour: [number, number, number]; range: number };

export const buildings: Building[] = [];
// Walls, floors, roofs, stairs and fixed furniture: drawn and solid.
export const structure: Box[] = [];
// Floors, beams, sills, shutters, bottles and bundles: drawn only.
export const trim: Box[] = [];
// Fire, coals, the cauldron's brew, candles and the witch's jars: drawn
// glowing, never solid.
export const glows: Box[] = [];
export const props: Prop[] = [];
export const features: Feature[] = [];
export const lamps: Lamp[] = [];

// Extents to a box.
const span = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  colour: string,
) =>
  box(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (z0 + z1) / 2,
    Math.abs(x1 - x0),
    Math.abs(y1 - y0),
    Math.abs(z1 - z0),
    colour,
  );
const solid = (b: Box) => (structure.push(b), b);
const drawn = (b: Box) => (trim.push(b), b);
const lit = (b: Box) => (glows.push(b), b);

// Palette: dressed stone, rubble, limewashed plaster, dark oak, roof tiles
// and the witch's mossy thatch, as the material pass reads them.
export const tones = {
  ashlar: "#a39a8c",
  rubble: "#7f786f",
  plaster: "#e6cf9f",
  wash: "#efdcb0",
  ochre: "#e2c99c",
  oak: "#4a3a2e",
  tiles: "#9c4a32",
  moss: "#4f5a3c",
  woad: "#2c4a73",
  fire: "#ff8a2a",
  brew: "#59ff7a",
  candle: "#ffd27a",
};

// Openings in a wall: doorways and windows. `at` is the centre along the
// wall; each is a gap from `bottom` to `top`.
type Opening = { at: number; width: number; bottom: number; top: number };
const doorHeight = 2.4;
const window0 = { bottom: 1, top: 2.2 },
  window1 = { bottom: 3.9, top: 5.1 };

// One wall of a building, cut round its openings. Walls along x run the
// building's full width; walls along z fit between them.
function wall(b: Building, side: Side, colour: string, openings: Opening[]) {
  const t = wallThickness,
    alongX = side === "n" || side === "s",
    from = alongX ? b.x0 : b.z0 + t,
    to = alongX ? b.x1 : b.z1 - t,
    // The wall's band across its run.
    c0 =
      side === "s"
        ? b.z0
        : side === "n"
          ? b.z1 - t
          : side === "w"
            ? b.x0
            : b.x1 - t,
    c1 = c0 + t,
    piece = (a0: number, a1: number, y0: number, y1: number, tone = colour) =>
      a1 - a0 > 1e-6 && y1 - y0 > 1e-6
        ? solid(
            alongX
              ? span(a0, a1, y0, y1, c0, c1, tone)
              : span(c0, c1, y0, y1, a0, a1, tone),
          )
        : undefined,
    flat = (
      a0: number,
      a1: number,
      y0: number,
      y1: number,
      out: number,
      depth: number,
      tone: string,
    ) => {
      // A thin board on the outer face, standing `out` proud of it.
      const face = side === "s" || side === "w" ? c0 : c1,
        sign = side === "s" || side === "w" ? -1 : 1,
        d0 = face + sign * (out - depth),
        d1 = face + sign * out;
      return drawn(
        alongX
          ? span(a0, a1, y0, y1, Math.min(d0, d1), Math.max(d0, d1), tone)
          : span(Math.min(d0, d1), Math.max(d0, d1), y0, y1, a0, a1, tone),
      );
    };
  // Openings that share a column cut the same run.
  const columns = new Map<number, Opening[]>();
  for (const o of openings) {
    const key = Math.round(o.at * 100);
    columns.set(key, [...(columns.get(key) ?? []), o]);
  }
  const sorted = [...columns.values()].sort((p, q) => p[0].at - q[0].at);
  let cursor = from;
  for (const gaps of sorted) {
    const width = Math.max(...gaps.map((g) => g.width)),
      a0 = gaps[0].at - width / 2,
      a1 = gaps[0].at + width / 2;
    piece(cursor, a0, 0, b.height);
    let y = 0;
    for (const g of [...gaps].sort((p, q) => p.bottom - q.bottom)) {
      piece(a0, a1, y, g.bottom);
      y = g.top;
      if (g.bottom > 0) {
        // Leaded glass in the opening, with an oak sill, a lintel and a
        // pair of shutters folded back against the wall.
        const mid = (c0 + c1) / 2;
        solid(
          alongX
            ? span(a0, a1, g.bottom, g.top, mid - 0.03, mid + 0.03, GLASS)
            : span(mid - 0.03, mid + 0.03, g.bottom, g.top, a0, a1, GLASS),
        );
        flat(a0 - 0.1, a1 + 0.1, g.bottom - 0.08, g.bottom, 0.1, 0.18, OAK);
        flat(a0 - 0.06, a1 + 0.06, g.top, g.top + 0.08, 0.05, 0.1, OAK);
        const leaf = (a1 - a0) / 2;
        for (const s of [-1, 1]) {
          const edge = s < 0 ? a0 - 0.04 : a1 + 0.04;
          flat(
            Math.min(edge, edge + s * leaf),
            Math.max(edge, edge + s * leaf),
            g.bottom,
            g.top,
            0.04,
            0.035,
            PLANK,
          );
        }
      } else {
        // A doorway: an oak frame round it.
        flat(a0 - 0.12, a0, 0, g.top + 0.12, 0.06, 0.12, OAK);
        flat(a1, a1 + 0.12, 0, g.top + 0.12, 0.06, 0.12, OAK);
        flat(a0 - 0.12, a1 + 0.12, g.top, g.top + 0.14, 0.06, 0.12, OAK);
      }
    }
    piece(a0, a1, y, b.height);
    cursor = a1;
  }
  piece(cursor, to, 0, b.height);
}

// The rectangle `r` less the rectangle `hole`, as up to four rectangles.
type Rect = { x0: number; x1: number; z0: number; z1: number };
export function subtract(r: Rect, hole: Rect): Rect[] {
  const h = {
    x0: Math.max(r.x0, hole.x0),
    x1: Math.min(r.x1, hole.x1),
    z0: Math.max(r.z0, hole.z0),
    z1: Math.min(r.z1, hole.z1),
  };
  if (h.x0 >= h.x1 || h.z0 >= h.z1) return [r];
  return [
    { x0: r.x0, x1: h.x0, z0: r.z0, z1: r.z1 },
    { x0: h.x1, x1: r.x1, z0: r.z0, z1: r.z1 },
    { x0: h.x0, x1: h.x1, z0: r.z0, z1: h.z0 },
    { x0: h.x0, x1: h.x1, z0: h.z1, z1: r.z1 },
  ].filter((q) => q.x1 - q.x0 > 1e-6 && q.z1 - q.z0 > 1e-6);
}
// The room inside a building's walls.
export const room = (b: Building): Rect => ({
  x0: b.x0 + wallThickness,
  x1: b.x1 - wallThickness,
  z0: b.z0 + wallThickness,
  z1: b.z1 - wallThickness,
});
// A straight flight up to the upper floor: steps of `rise` on treads of
// `tread`, from `from` along `axis` in direction `dir`, `width` wide about
// `lane` across it. Returns the hole the floor above leaves for it: over
// every step from the third, which a climber's head would come near. Each
// flight starts a step's length clear of the wall, so it is walked onto
// end on.
type Flight = {
  axis: "x" | "z";
  from: number;
  dir: 1 | -1;
  lane: number;
  width?: number;
};
const steps = Math.round(upper / rise);
function stairs(f: Flight): Rect {
  const w = f.width ?? 1.1;
  for (let k = 1; k <= steps; k++) {
    const a0 = f.from + f.dir * (k - 1) * tread,
      a1 = f.from + f.dir * k * tread,
      lo = Math.min(a0, a1),
      hi = Math.max(a0, a1);
    solid(
      f.axis === "x"
        ? span(lo, hi, 0, k * rise, f.lane - w / 2, f.lane + w / 2, OAK)
        : span(f.lane - w / 2, f.lane + w / 2, 0, k * rise, lo, hi, OAK),
    );
  }
  const a0 = f.from + f.dir * 2 * tread,
    a1 = f.from + f.dir * steps * tread;
  return f.axis === "x"
    ? {
        x0: Math.min(a0, a1),
        x1: Math.max(a0, a1),
        z0: f.lane - w / 2,
        z1: f.lane + w / 2,
      }
    : {
        x0: f.lane - w / 2,
        x1: f.lane + w / 2,
        z0: Math.min(a0, a1),
        z1: Math.max(a0, a1),
      };
}
type Spec = {
  id: string;
  name: string;
  kind: Kind;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  wall: string;
  roof?: string;
  storeys?: 1 | 2;
  height?: number;
  door: { side: Side; at: number; width?: number; height?: number };
  // Window centres on each wall, ground floor and upper floor.
  windows?: Partial<{ [S in Side]: [number[], number[]] }>;
  stairs?: Flight;
  chimney?: { x: number; z: number };
};
function building(s: Spec) {
  const storeys = s.storeys ?? 2,
    height = s.height ?? (storeys === 2 ? 6 : 4.5),
    outward = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] }[s.door.side],
    face = { n: s.z1, s: s.z0, e: s.x1, w: s.x0 }[s.door.side],
    at = (d: number) =>
      s.door.side === "n" || s.door.side === "s"
        ? { x: s.door.at, y: 0, z: face + outward[1] * d }
        : { x: face + outward[0] * d, y: 0, z: s.door.at };
  const b: Building = {
    id: s.id,
    name: s.name,
    kind: s.kind,
    x0: s.x0,
    x1: s.x1,
    z0: s.z0,
    z1: s.z1,
    height,
    storeys,
    outside: at(1.5),
    inside: at(-1.5),
  };
  buildings.push(b);
  for (const side of ["s", "n", "w", "e"] as Side[]) {
    const [low, high] = s.windows?.[side] ?? [[], []],
      single = storeys === 1;
    const openings: Opening[] = [
      ...low.map((a) => ({
        at: a,
        width: single ? 0.8 : 1,
        ...(single ? { bottom: 1.2, top: 2.1 } : window0),
      })),
      ...(single ? [] : high.map((a) => ({ at: a, width: 1, ...window1 }))),
    ];
    if (side === s.door.side)
      openings.push({
        at: s.door.at,
        width: s.door.width ?? 1.6,
        bottom: 0,
        top: s.door.height ?? doorHeight,
      });
    wall(b, side, s.wall, openings);
  }
  const r = room(b);
  // Boards on the ground floor, a ceiling of planks and a tiled roof top
  // flush with the walls, so a climber steps from the wall top onto it.
  drawn(span(r.x0, r.x1, 0.02, 0.03, r.z0, r.z1, PLANK));
  solid(span(r.x0, r.x1, height - 0.3, height - 0.1, r.z0, r.z1, PLANK));
  solid(
    span(r.x0, r.x1, height - 0.1, height, r.z0, r.z1, s.roof ?? tones.tiles),
  );
  // Oak beams across the short way under each ceiling.
  const alongX = r.x1 - r.x0 < r.z1 - r.z0,
    length = alongX ? r.z1 - r.z0 : r.x1 - r.x0;
  const beams = (y: number) => {
    for (let a = 1.6; a < length - 0.8; a += 2.2)
      drawn(
        alongX
          ? span(r.x0, r.x1, y - 0.2, y, r.z0 + a - 0.09, r.z0 + a + 0.09, OAK)
          : span(r.x0 + a - 0.09, r.x0 + a + 0.09, y - 0.2, y, r.z0, r.z1, OAK),
      );
  };
  beams(height - 0.3);
  if (storeys === 2 && s.stairs) {
    const hole = stairs(s.stairs);
    for (const q of subtract(r, hole))
      solid(span(q.x0, q.x1, upper - 0.2, upper, q.z0, q.z1, PLANK));
    beams(upper - 0.2);
    // A rail round the open sides of the stairwell.
    const f = s.stairs,
      w = f.width ?? 1.1,
      rail = (x0: number, x1: number, z0: number, z1: number) =>
        solid(span(x0, x1, upper, upper + 1, z0, z1, OAK));
    const low = f.from + f.dir * 2 * tread;
    for (const sgn of [-1, 1]) {
      const edge = f.lane + (sgn * w) / 2;
      const against =
        f.axis === "x"
          ? Math.min(Math.abs(edge - r.z0), Math.abs(edge - r.z1))
          : Math.min(Math.abs(edge - r.x0), Math.abs(edge - r.x1));
      if (against < 0.05) continue;
      const out0 = edge + (sgn > 0 ? 0 : -0.08),
        out1 = out0 + 0.08;
      if (f.axis === "x") rail(hole.x0, hole.x1, out0, out1);
      else rail(out0, out1, hole.z0, hole.z1);
    }
    const e0 = f.dir > 0 ? low - 0.08 : low,
      e1 = e0 + 0.08;
    if (f.axis === "x") rail(e0, e1, hole.z0, hole.z1);
    else rail(hole.x0, hole.x1, e0, e1);
    // A plank floor upstairs too.
    for (const q of subtract(r, hole))
      drawn(span(q.x0, q.x1, upper, upper + 0.012, q.z0, q.z1, PLANK));
  }
  if (s.chimney)
    solid(
      span(
        s.chimney.x - 0.5,
        s.chimney.x + 0.5,
        height,
        height + 1.8,
        s.chimney.z - 0.5,
        s.chimney.z + 0.5,
        STONE,
      ),
    );
  return b;
}
// A hearth against a wall: a stone base, a breast up to the ceiling and a
// fire glowing in its mouth.
function hearth(x0: number, x1: number, z0: number, z1: number, top: number) {
  solid(span(x0, x1, 0, 1.1, z0, z1, STONE));
  drawn(span(x0, x1, 1.1, top, z0 + 0.15, z1 - 0.15, STONE));
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    wide = x1 - x0 > z1 - z0;
  lit(
    wide
      ? span(cx - 0.6, cx + 0.6, 0.25, 0.75, z0 - 0.03, z1 + 0.03, tones.fire)
      : span(x0 - 0.03, x1 + 0.03, 0.25, 0.75, cz - 0.6, cz + 0.6, tones.fire),
  );
}
const counter = (x0: number, x1: number, z0: number, z1: number) =>
  solid(span(x0, x1, 0, 1.05, z0, z1, OAK));
// Tall shelves against a wall, with pots, jars and bolts standing proud of
// the face that looks into the room.
const shelf = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  facing: Side,
  top = 2.4,
  goods: string[] = [],
) => {
  solid(span(x0, x1, 0, top, z0, z1, OAK));
  const alongX = facing === "n" || facing === "s",
    length = alongX ? x1 - x0 : z1 - z0,
    front = { n: z1, s: z0, e: x1, w: x0 }[facing],
    toward = facing === "n" || facing === "e" ? 1 : -1;
  let i = 0;
  if (goods.length)
    for (const y of [0.9, 1.5, 2.1].filter((y) => y < top - 0.2))
      for (let a = 0.25; a < length - 0.2; a += 0.42) {
        const tone = goods[i++ % goods.length],
          h = 0.16 + ((i * 37) % 5) * 0.03,
          d0 = front + toward * 0.01,
          d1 = front + toward * 0.13;
        drawn(
          alongX
            ? span(
                x0 + a,
                x0 + a + 0.18,
                y,
                y + h,
                Math.min(d0, d1),
                Math.max(d0, d1),
                tone,
              )
            : span(
                Math.min(d0, d1),
                Math.max(d0, d1),
                y,
                y + h,
                z0 + a,
                z0 + a + 0.18,
                tone,
              ),
        );
      }
};
const bed = (x0: number, x1: number, z0: number, z1: number, y = upper) => {
  solid(span(x0, x1, y, y + 0.45, z0, z1, OAK));
  drawn(
    span(
      x0 + 0.05,
      x1 - 0.05,
      y + 0.45,
      y + 0.55,
      z0 + 0.05,
      z1 - 0.05,
      tones.woad,
    ),
  );
};
const prop = (
  model: string,
  x: number,
  z: number,
  yaw = 0,
  y = 0,
  solid = true,
  scale = 1,
) => props.push({ model, x, y, z, yaw, solid, scale });
// Barrels, sacks and crates kept to an upper floor.
const store = (x: number, z: number) => prop("prop.crate", x, z, 0, upper);

// ---- The street ------------------------------------------------------

// The Wind and Lantern: the tavern, north of the street on the west side,
// with a beer garden beside it.
building({
  id: "tavern",
  name: "The Wind and Lantern",
  kind: "tavern",
  x0: -97,
  x1: -82,
  z0: 6,
  z1: 18,
  wall: tones.ashlar,
  door: { side: "s", at: -89, width: 2 },
  windows: {
    s: [
      [-94, -85],
      [-94, -89, -85],
    ],
    n: [[], [-93, -86]],
    w: [[], [9, 15]],
    e: [[9], [12]],
  },
  stairs: { axis: "x", from: -95.4, dir: 1, lane: 16.95 },
  chimney: { x: -96, z: 11.3 },
});
hearth(-96.5, -95.6, 10, 12.6, upper - 0.2);
counter(-89, -84, 12.7, 13.3);
prop("prop.barrelrack", -83.3, 15.5, -Math.PI / 2);
prop("prop.cask", -88.3, 16.8);
prop("prop.cask", -87.5, 16.9);
for (const [x, z] of [
  [-92, 9.5],
  [-92, 13.5],
  [-86.5, 8.8],
] as const) {
  prop("prop.table", x, z);
  prop("prop.bench", x, z - 0.95);
  prop("prop.bench", x, z + 0.95, Math.PI);
}
prop("prop.stool", -87.5, 12.2);
prop("prop.stool", -85.2, 12.2);
// Mugs on the bar and a lantern hung over it.
for (const x of [-88.4, -87.1, -85.6, -84.6])
  drawn(span(x - 0.06, x + 0.06, 1.05, 1.2, 12.86, 12.98, "#8a6a4a"));
// A lantern on a chain over the bar.
drawn(span(-86.51, -86.49, 2.25, upper - 0.2, 12.99, 13.01, IRON));
drawn(span(-86.6, -86.4, 2.0, 2.04, 12.9, 13.1, IRON));
lit(span(-86.56, -86.44, 2.04, 2.22, 12.94, 13.06, tones.candle));
drawn(span(-86.6, -86.4, 2.22, 2.26, 12.9, 13.1, IRON));
bed(-90, -88, 15.4, 17.4);
bed(-86.5, -84.5, 15.4, 17.4);
prop("prop.coffer", -95.5, 8, 0, upper);
prop("prop.table", -88, 9.5, 0, upper);
lamps.push({ x: -95, y: 1.6, z: 11.3, colour: [1, 0.6, 0.28], range: 11 });
// The beer garden east of it: tables under the open sky, a fence and a
// lamp post.
for (const z of [9.5, 13]) {
  prop("prop.table", -77.5, z);
  prop("prop.bench", -77.5, z - 0.95);
  prop("prop.bench", -77.5, z + 0.95, Math.PI);
}
prop("prop.fence", -80, 6.6);
prop("prop.fence", -75, 6.6);
solid(span(-81.1, -80.9, 0, 2.6, 15.9, 16.1, OAK));
lit(span(-81.08, -80.92, 2.62, 2.82, 15.92, 16.08, tones.candle));
drawn(span(-81.15, -80.85, 2.82, 2.86, 15.85, 16.15, IRON));
features.push({
  kind: "sign",
  x: -89,
  y: 3.1,
  z: 5.55,
  text: "The Wind & Lantern",
  facing: "s",
  tint: "#2c4a73",
});

// Hollow and Hearth: provisions and remedies, south of the street.
building({
  id: "provisioner",
  name: "Hollow & Hearth Provisions",
  kind: "provisioner",
  x0: -97,
  x1: -86,
  z0: -15,
  z1: -6,
  wall: tones.plaster,
  door: { side: "n", at: -91 },
  windows: {
    n: [
      [-95, -88],
      [-95, -91, -88],
    ],
    s: [[], [-94, -89]],
    w: [[], [-10.5]],
    e: [[-8.5], []],
  },
  stairs: { axis: "z", from: -13.4, dir: 1, lane: -87.05 },
});
counter(-95, -89.5, -10.8, -10.2);
shelf(-96.4, -88.6, -14.5, -14.05, "n", 2.4, [
  "#6a4c9c",
  "#2c4a73",
  "#c9d6df",
  "#7a5c3a",
  "#8e5a8a",
]);
shelf(-96.5, -96.05, -13.6, -7.4, "e", 2.2, ["#c9d6df", "#6a4c9c", "#7a5c3a"]);
prop("prop.sack", -89.2, -7.2);
prop("prop.sack", -88.6, -7.4, 0.4);
prop("prop.cask", -95.6, -7.1);
prop("prop.applecask", -95.5, -8.0);
prop("prop.produce", -93.5, -10.5, 0, 1.05, false);
prop("prop.produce", -91.2, -10.5, Math.PI, 1.05, false);
store(-95, -13);
store(-95, -8);
prop("prop.coffer", -91, -14, 0, upper);
// Herbs drying from the beams.
for (const x of [-94.5, -93.2, -91.8, -90.4])
  features.push({ kind: "herbs", x, y: 2.75, z: -12.5, tint: "#6f8a46" });
lamps.push({ x: -91.5, y: 2.3, z: -9.5, colour: [1, 0.72, 0.42], range: 9 });
features.push({
  kind: "sign",
  x: -91,
  y: 3.1,
  z: -5.45,
  text: "Hollow & Hearth",
  facing: "n",
  tint: "#3d5a2c",
});

// The Ironhand smithy, north of the street on the east side.
building({
  id: "smithy",
  name: "Ironhand Smithy",
  kind: "smithy",
  x0: -54,
  x1: -44,
  z0: 6,
  z1: 16,
  wall: tones.rubble,
  door: { side: "s", at: -49, width: 2 },
  windows: {
    s: [
      [-52, -46],
      [-52, -49, -46],
    ],
    e: [[], [11]],
    n: [[], [-51]],
  },
  stairs: { axis: "x", from: -45.5, dir: -1, lane: 14.95 },
  chimney: { x: -52.9, z: 12.7 },
});
// The forge: a stone hearth with coals, and its hood.
solid(span(-53.5, -51.6, 0, 1, 11.4, 14, STONE));
lit(span(-53.1, -52, 1, 1.04, 11.9, 13.5, "#c4461a"));
drawn(span(-53.5, -51.8, 2, upper - 0.2, 11.6, 13.8, STONE));
prop("prop.anvil", -50, 12.6);
counter(-49.2, -45.5, 9.2, 9.8);
prop("prop.weaponstand", -45.2, 12.4, -Math.PI / 2);
prop("prop.whetstone", -51.6, 8);
prop("prop.cask", -52.6, 9.8);
prop("weapon.sword", -47.6, 9.5, Math.PI / 2, 1.07, false);
store(-52.5, 9);
store(-52.5, 7.5);
lamps.push({ x: -52, y: 1.7, z: 12.7, colour: [1, 0.5, 0.2], range: 10 });
features.push({
  kind: "sign",
  x: -49,
  y: 3.1,
  z: 5.55,
  text: "Ironhand Smithy",
  facing: "s",
  tint: "#3a3a40",
});

// The Grey Goose fletcher, south of the street on the east side.
building({
  id: "fletcher",
  name: "The Grey Goose",
  kind: "fletcher",
  x0: -54,
  x1: -46,
  z0: -14,
  z1: -6,
  wall: tones.ochre,
  door: { side: "n", at: -50 },
  windows: {
    n: [
      [-52.5, -47.5],
      [-52, -48],
    ],
    s: [[], [-50]],
    w: [[], [-10]],
  },
  stairs: { axis: "z", from: -12.5, dir: 1, lane: -47.05 },
});
counter(-53.5, -50, -10.3, -9.7);
// A rack of bows on the west wall, and arrows standing in casks.
drawn(span(-53.5, -53.42, 1, 2.6, -9.4, -6.9, OAK));
for (const z of [-9, -8.3, -7.6])
  prop("weapon.bow", -53.3, z, Math.PI / 2, 1.15, false);
for (const [x, z] of [
  [-52.8, -12.9],
  [-52, -13],
]) {
  prop("prop.cask", x, z);
  for (let i = 0; i < 6; i++)
    drawn(
      span(
        x - 0.2 + (i % 3) * 0.18,
        x - 0.18 + (i % 3) * 0.18,
        0.8,
        1.45,
        z - 0.1 + Math.floor(i / 3) * 0.2,
        z - 0.08 + Math.floor(i / 3) * 0.2,
        "#cfa66b",
      ),
    );
}
solid(span(-49.8, -48.2, 0, 0.85, -13.4, -12.7, PLANK));
store(-52.5, -12);
lamps.push({ x: -50, y: 2.3, z: -9.5, colour: [1, 0.72, 0.42], range: 8 });
features.push({
  kind: "sign",
  x: -50,
  y: 3.1,
  z: -5.45,
  text: "The Grey Goose",
  facing: "n",
  tint: "#6b4b2f",
});

// Three town houses, open to anyone who walks in.
function home(
  id: string,
  spec: Omit<Spec, "id" | "name" | "kind" | "wall"> & { wall?: string },
) {
  const b = building({
    id,
    name: "Town house",
    kind: "house",
    wall: tones.wash,
    ...spec,
  });
  const r = room(b);
  // A hearth on the west wall, a table with stools, and a bed upstairs.
  const cz = (r.z0 + r.z1) / 2;
  hearth(r.x0, r.x0 + 0.9, cz - 1.2, cz + 1.2, upper - 0.2);
  const tx = (r.x0 + r.x1) / 2 + 0.6;
  prop("prop.table", tx, cz);
  prop("prop.stool", tx - 0.7, cz - 0.85);
  prop("prop.stool", tx + 0.7, cz + 0.85);
  prop("prop.bucket", r.x0 + 0.4, cz + 1.7);
  bed(r.x1 - 2.1, r.x1 - 0.1, cz - 0.6, cz + 1.4);
  prop("prop.coffer", r.x0 + 1.2, cz, Math.PI / 2, upper);
  return b;
}
home("house-north", {
  x0: -41,
  x1: -33,
  z0: 6,
  z1: 14,
  door: { side: "s", at: -37 },
  windows: {
    s: [
      [-39.5, -34.5],
      [-39.5, -34.5],
    ],
    e: [[], [10]],
  },
  stairs: { axis: "x", from: -34.5, dir: -1, lane: 12.95 },
  chimney: { x: -40.3, z: 10 },
});
home("house-south", {
  x0: -43,
  x1: -34,
  z0: -15,
  z1: -6,
  door: { side: "n", at: -38 },
  windows: {
    n: [
      [-41, -35.5],
      [-41, -35.5],
    ],
    e: [[], [-10.5]],
  },
  stairs: { axis: "x", from: -35.5, dir: -1, lane: -13.95 },
});
home("house-lane", {
  x0: -83,
  x1: -75,
  z0: -15,
  z1: -6,
  wall: tones.plaster,
  door: { side: "n", at: -79 },
  windows: {
    n: [
      [-81.5, -76.5],
      [-81.5, -76.5],
    ],
    w: [[], [-9]],
  },
  stairs: { axis: "x", from: -76.5, dir: -1, lane: -13.95 },
});

// The crooked lane: in off the street between the provisioner and the
// lane house, a dog-leg west past their backs, and on down to the witch's
// door. Beams cross it overhead and herbs and a green lamp hang there.
// A storehouse closes it to the east, a garden wall to the west.
solid(span(-86, -75, 0, 6, -27, -17.5, "#b18573"));
solid(span(-89.5, -89, 0, 2.4, -19, -15, tones.rubble));
solid(span(-75.5, -75, 0, 2.4, -17.5, -15, tones.rubble));
// A low wall across the lane's far end, to vault from the south road.
solid(span(-89, -86, 0, 1.3, -27.5, -27, tones.rubble));
for (const z of [-8.5, -12.5])
  drawn(span(-86, -83, 4.1, 4.3, z - 0.1, z + 0.1, OAK));
for (const z of [-20.5, -24.5])
  drawn(span(-89, -86, 3.7, 3.9, z - 0.1, z + 0.1, OAK));
for (const [x, z] of [
  [-85.2, -8.5],
  [-83.8, -12.5],
  [-88.2, -20.5],
  [-86.8, -24.5],
  [-87.5, -24.5],
])
  features.push({ kind: "herbs", x, y: 3.55, z, tint: "#55703a" });
lit(span(-84.6, -84.4, 3.4, 3.75, -12.6, -12.4, tones.brew));
prop("prop.cask", -82, -16.3);
prop("prop.sack", -80.8, -16.5);
prop("prop.cratestack", -77.5, -16.4);
features.push({
  kind: "sign",
  x: -84.5,
  y: 3,
  z: -5.6,
  text: "The Crooked Cauldron",
  facing: "n",
  tint: "#2b3a24",
});

// The Crooked Cauldron: the witch's store, one tall dim room under a
// mossy roof, green with the light of her brew.
export const witchHouse = building({
  id: "witch",
  name: "The Crooked Cauldron",
  kind: "witch",
  x0: -98,
  x1: -89,
  z0: -27,
  z1: -19,
  wall: tones.oak,
  roof: tones.moss,
  storeys: 1,
  door: { side: "e", at: -23, width: 1.4, height: 2.2 },
  windows: { n: [[-94], []], s: [[-95], []], e: [[-20.5], []] },
});
export const cauldron = { x: -94.5, y: 0, z: -22.5, r: 0.62 };
features.push({ kind: "cauldron", ...cauldron });
lit(
  span(
    cauldron.x - 0.48,
    cauldron.x + 0.48,
    0.84,
    0.86,
    cauldron.z - 0.48,
    cauldron.z + 0.48,
    tones.brew,
  ),
);
// Embers under the pot.
lit(
  span(
    cauldron.x - 0.22,
    cauldron.x + 0.22,
    0.02,
    0.07,
    cauldron.z - 0.22,
    cauldron.z + 0.22,
    "#b8401a",
  ),
);
solid(span(-91.9, -91.3, 0, 1, -26.5, -24.2, OAK));
shelf(-97.5, -97.05, -26, -20, "e", 2.6);
// Boards along her shelves, with jars and bottles; a few glow faintly.
for (const y of [1.25, 1.95])
  drawn(span(-97.05, -96.75, y - 0.05, y, -26, -20, PLANK));
for (let i = 0; i < 18; i++) {
  const z = -25.85 + (i % 9) * 0.64,
    y = i < 9 ? 1.25 : 1.95,
    h = 0.14 + (i % 3) * 0.06,
    tone = ["#3f6b4a", "#5b4a72", "#7a5c3a", "#3b5a6b", "#6b6a4a"][i % 5],
    x0 = -97.0 + (i % 2) * 0.06;
  if (i % 4 === 1)
    lit(
      span(
        x0,
        x0 + 0.13,
        y,
        y + h,
        z,
        z + 0.13,
        ["#2f9a4a", "#7b5aa8", "#3a8f9a"][i % 3],
      ),
    );
  else drawn(span(x0, x0 + 0.15, y, y + h, z, z + 0.15, tone));
}
// Candles and a skull on the counter.
for (const z of [-26.2, -24.5])
  lit(span(-91.66, -91.54, 1, 1.18, z, z + 0.1, tones.candle));
drawn(span(-91.69, -91.51, 1, 1.15, -25.45, -25.27, "#bfb59c"));
for (const [x, z] of [
  [-96, -25.5],
  [-95, -20.5],
  [-93, -26],
  [-92.6, -20.2],
  [-96.5, -21.5],
  [-94.2, -24.8],
  [-91, -21],
])
  features.push({ kind: "herbs", x, y: 3.6, z, tint: "#6b8a3a" });
features.push({ kind: "herbs", x: -88.75, y: 2.45, z: -23.9, tint: "#7a8a3a" });
features.push({ kind: "herbs", x: -88.75, y: 2.45, z: -22.1, tint: "#5f7a3a" });
features.push({
  kind: "sign",
  x: -88.45,
  y: 2.9,
  z: -23,
  text: "Remedies & Curses",
  facing: "e",
  tint: "#24301e",
});
lamps.push({ x: -94.5, y: 1.4, z: -22.5, colour: [0.35, 1, 0.45], range: 9 });
// Her herb garden behind the wall.
for (let i = 0; i < 6; i++)
  features.push({
    kind: "herbs",
    x: -97 + i * 1.3,
    y: 0.5,
    z: -17,
    tint: i % 2 ? "#4f6b30" : "#6f8a46",
  });

// The West Arcade itself: a market hall open at both ends, with side
// exits on the street, its roof flush with the walls, and stalls about it.
{
  const shell = "#cfbfac",
    white = "#eae0cc",
    slate = "#556979",
    x = -64,
    z = 0;
  for (const sign of [-1, 1]) {
    for (const offset of [-4, 4])
      solid(box(x + sign * 6, 2.75, z + offset, 0.6, 5.5, 5, shell));
    for (const offset of [-5, 5])
      solid(box(x + sign * 3, 2.75, z + offset, 0.65, 5.5, 0.65, white));
    solid(box(x + sign * 4.5, 1.55, z, 1.35, 3.1, 1.35, slate));
    drawn(box(x, 4.85, z + sign * 6.5, 12.8, 1.05, 0.3, "#b9583f"));
  }
  solid(box(x, 5.75, z, 12.6, 0.5, 13, white));
  drawn(box(x, 0.041, z, 5, 0.02, 13, "#bc7357"));
  for (const [sx, sz, model] of [
    [-70, 9, "prop.stall"],
    [-58, 9, "prop.stallcart"],
    [-70, -9, "prop.stallcart"],
    [-58, -9, "prop.stall"],
  ] as const)
    prop(model, sx, sz, sz > 0 ? Math.PI : 0);
  prop("prop.well", -64, -13.5);
  prop("prop.cart", -60.5, 15, Math.PI / 2);
  prop("prop.hay", -58.6, 14.2);
}

// Cobbles: the street from the west road to the yard, the crooked lane
// and its dog-leg, and a way north past the tavern's garden.
for (const [x0, x1, z0, z1] of [
  [-100, -30, -4.5, 4.5],
  [-86, -83, -15, -4.5],
  [-89, -75, -17.5, -15],
  [-89, -86, -27.5, -17.5],
  [-73.5, -70.5, 4.5, 28],
  [-57.5, -54.5, -28, -4.5],
])
  drawn(span(x0, x1, 0.006, 0.016, z0, z1, "#858f96"));

// ---- Shops --------------------------------------------------------------

// Where a shopkeeper keeps behind the counter and where a customer stands
// before it, on the navigation grid.
export type Counter = {
  shop: string;
  building: string;
  keeper: [number, number][];
  customer: Point;
};
export const counters: Counter[] = [
  {
    shop: "tavern",
    building: "tavern",
    keeper: [
      [-87, 15],
      [-85, 15],
    ],
    customer: { x: -86, y: 0, z: 11 },
  },
  {
    shop: "provisioner",
    building: "provisioner",
    keeper: [
      [-94, -12],
      [-91, -12],
    ],
    customer: { x: -92, y: 0, z: -9 },
  },
  {
    shop: "smithy",
    building: "smithy",
    keeper: [
      [-48, 11],
      [-46, 11],
    ],
    customer: { x: -47, y: 0, z: 8 },
  },
  {
    shop: "fletcher",
    building: "fletcher",
    keeper: [
      [-52, -12],
      [-50, -12],
    ],
    customer: { x: -52, y: 0, z: -8 },
  },
  {
    shop: "witch",
    building: "witch",
    keeper: [
      [-93, -25],
      [-93, -26],
    ],
    customer: { x: -90, y: 0, z: -25 },
  },
];
// Townsfolk who come and go through the doors: tavern patrons and
// customers at the counters, walking loops in from the street and out.
export const visitors: [number, number][][] = [
  [
    [-89, 2],
    [-89, 8],
    [-90, 11],
    [-86, 11],
    [-89, 8],
    [-89, 2],
    [-78, 3],
  ],
  [
    [-93, 2],
    [-89, 7],
    [-94, 12],
    [-90, 11],
    [-89, 7],
    [-89, 2],
  ],
  [
    [-92, -2],
    [-91, -8],
    [-93, -9],
    [-91, -8],
    [-91, -2],
    [-80, -2],
  ],
  [
    [-49, 2],
    [-49, 8],
    [-47, 8],
    [-49, 8],
    [-49, 2],
    [-40, 2],
  ],
  [
    [-50, -2],
    [-50, -8],
    [-52, -8],
    [-50, -8],
    [-50, -2],
    [-54, 0],
  ],
];
// Every route the shops add to the city's townsfolk (src/patrol.ts):
// shopkeepers pacing behind their counters, then the visitors.
export const keepers = counters.map((c) => c.keeper);
export const shopFolk = [...keepers, ...visitors];

// The building whose rooms hold a point, if any.
export function roomAt(p: { x: number; y: number; z: number }) {
  for (const b of buildings) {
    const r = room(b);
    if (
      p.x > r.x0 &&
      p.x < r.x1 &&
      p.z > r.z0 &&
      p.z < r.z1 &&
      p.y > -0.5 &&
      p.y < b.height - 0.3
    )
      return b;
  }
  return undefined;
}

// ---- Installing -----------------------------------------------------------

const inside = (b: Box, r: Rect) =>
  b.x > r.x0 && b.x < r.x1 && b.z > r.z0 && b.z < r.z1;
// Paving painted on the ground in squares wider than any street. The
// district's street strips are taken, so none runs under a wall: the
// street paints its own.
const groundPaint = (b: Box) =>
  b.y < 0.06 && b.h <= 0.03 && Math.min(b.w, b.d) > 8;
// Clear the street's ground of the district's blocks and streets, keeping
// the paving under them. Returns what was taken.
export function claim() {
  const taken: Box[] = [];
  for (const c of city.values())
    for (const list of [c.solid, c.detail])
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        if (!inside(b, shopRow) || groundPaint(b)) continue;
        taken.push(...list.splice(i, 1));
      }
  for (const b of taken) {
    const i = solids.indexOf(b);
    if (i >= 0) solids.splice(i, 1);
  }
  return taken;
}
// The upright bounds of a placed model, turned with it.
const dimensions = new Map(
  manifest.assets.map((a) => [a.id, a.dimensions as number[]]),
);
export function propBox(p: Prop): Box {
  const [w, h, d] = dimensions.get(p.model) ?? [0.5, 0.5, 0.5],
    s = p.scale ?? 1,
    quarter = Math.round(p.yaw / (Math.PI / 2)) % 2 !== 0;
  return box(
    p.x,
    p.y + (h * s) / 2,
    p.z,
    (quarter ? d : w) * s,
    h * s,
    (quarter ? w : d) * s,
    OAK,
  );
}
// Collision for the models: solid, but never drawn as boxes. The cauldron
// is drawn by src/interiorVisuals.ts too.
export const furnishing: Box[] = [
  ...props.filter((p) => p.solid).map(propBox),
  box(cauldron.x, 0.43, cauldron.z, cauldron.r * 2, 0.86, cauldron.r * 2, IRON),
];
let installed = false;
// Put the street into the world: before the renderer batches the world,
// so its walls, floors and stairs are drawn with everything else.
export function installInteriors() {
  if (!installed) claim();
  installed = true;
  for (const b of structure) if (!solids.includes(b)) solids.push(b);
  for (const b of trim) if (!decor.includes(b)) decor.push(b);
}
// The models' collision boxes, once the world has been drawn. Tests and
// headless runs call it straight after installInteriors.
export function installFurnishing() {
  for (const b of furnishing) if (!solids.includes(b)) solids.push(b);
}
