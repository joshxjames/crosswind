import { box, type Box } from "./world";
import { chunkSize, type Chunk } from "./district";
import {
  buildTown,
  rect,
  SLATE,
  SLATE_RIDGE,
  type Quarter,
  type Rect,
} from "./town";
import { leeward as here, type Way } from "./realm";

// Leeward, the next city along the road: smaller than Crosswind and colder,
// grey stone under slate, laid out about a square where its two main streets
// cross. The Wardens keep it (src/wardens.ts), from their hall at the head of
// the south street down to the Toll Gate at its foot, where the road comes
// in. Like Crosswind it has no wall: nothing but the Wardens' eyes stops
// anyone walking in over the fields.
//
// The houses, lanes and rooftop routes come from the same builder as
// Crosswind's (src/town.ts), given this town's land, colours and seed. All
// of it is in world coordinates, about the centre src/realm.ts gives.

const X = here.x,
  Z = here.z,
  H = here.half;
// A rectangle and a point given from the middle of the town.
const area = (x0: number, x1: number, z0: number, z1: number): Rect =>
  rect(X + x0, X + x1, Z + z0, Z + z1);
const at = (x: number, z: number) => ({ x: X + x, z: Z + z });

export const leewardLandmarks = [
  { name: "Toll Gate", ...at(0, -88), kind: "guard" },
  { name: "Cross Market", ...at(0, 0), kind: "plaza" },
  { name: "Warden Hall", ...at(0, 32), kind: "guard" },
  { name: "The Beacon", ...at(-58, -48), kind: "plaza" },
  { name: "Lantern Row", ...at(58, -30), kind: "plaza" },
  { name: "Slate Yard", ...at(57, 53), kind: "plaza" },
  { name: "Pilgrims' Rest", ...at(-56, 44), kind: "park" },
];
export const leewardMark = (name: string) =>
  leewardLandmarks.find((l) => l.name === name)!;
// Where someone who falls to the Wardens comes round: outside the gate.
export const leewardSpawn = { x: X + 5.5, y: 0, z: Z - 91 };

const stone = "#9aa3a6",
  dark = "#5d676d",
  ash = "#b4b8b6",
  oak = "#5a3f28",
  deck = "#7a5a3a",
  trim = "#c3c6c1",
  iron = "#556979",
  dye = "#2c4a73",
  ochre = "#b8862b";
const cobbles = "#858f96",
  flags = "#b3b8b8";
export const tints = ["#9caeaf", "#aab2b0", "#8f989c", "#c0bdb3", "#a3a39b"];

const quarterAt = (x: number, z: number): Quarter => {
  const u = x - X,
    v = z - Z;
  if (Math.hypot(u, v) < 44) return "rich";
  if (u > 0 && v > 0) return "crafts";
  if (u < 0 && v < 0) return "poor";
  return "common";
};
// The two main streets and the land kept for the town's landmarks.
const streets = [area(-3.5, 3.5, -H, 26), area(-H, H, -3.5, 3.5)];
const keepout: Rect[] = [
  area(-19, 19, -19, 19),
  area(-22, 22, 24, 74),
  area(-4, 4, -H, 26),
  area(-H, H, -4, 4),
  area(-24, 24, -H, -76),
  area(-70, -46, -60, -36),
  area(45, 72, -42, -18),
  area(43, 72, 39, 68),
  area(-71, -41, 29, 59),
];

function plan() {
  let state = 9377 >>> 0;
  const random = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const chunks = new Map<string, Chunk>();
  const chunk = (x: number, z: number) => {
    const i = Math.floor(x / chunkSize),
      j = Math.floor(z / chunkSize),
      id = i + "," + j;
    let c = chunks.get(id);
    if (!c) chunks.set(id, (c = { id, x: i, z: j, solid: [], detail: [] }));
    return c;
  };
  type Put = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: string,
  ) => Box;
  const add: Put = (x, y, z, w, h, d, c) => {
      const b = box(x, y, z, w, h, d, c);
      chunk(x, z).solid.push(b);
      return b;
    },
    paint: Put = (x, y, z, w, h, d, c) => {
      const b = box(x, y, z, w, h, d, c);
      chunk(x, z).detail.push(b);
      return b;
    };
  // The same from the middle of the town.
  const put: Put = (x, y, z, w, h, d, c) => add(X + x, y, Z + z, w, h, d, c),
    draw: Put = (x, y, z, w, h, d, c) => paint(X + x, y, Z + z, w, h, d, c);

  for (let x = -H + 16; x < H; x += 32)
    for (let z = -H + 16; z < H; z += 32) draw(x, 0.003, z, 32, 0.006, 32, flags);

  // ---- The Toll Gate ----
  function turret(x: number, z: number, w: number, h: number) {
    put(x, h / 2, z, w, h, w, stone);
    draw(x, h - 0.18, z, w + 0.12, 0.28, w + 0.12, trim);
    // A stepped slate cap.
    put(x, h + 0.7, z, w - 1.4, 1.4, w - 1.4, dark);
    put(x, h + 2, z, w - 3.4, 1.2, w - 3.4, dark);
    draw(x, h + 3.9, z, 0.12, 2.6, 0.12, iron);
    draw(x + 0.75, h + 4.7, z, 1.5, 0.8, 0.08, dye);
  }
  for (const s of [-1, 1]) {
    put(s * 4, 3, -90, 1, 6, 2, dark);
    turret(s * 8.6, -89, 8, 15);
    // The leaves swung back.
    draw(s * 3.35, 3, -91.9, 0.22, 5.6, 1.8, oak);
  }
  put(0, 6.3, -90, 9, 0.6, 2, stone);
  // The toll house, and the counter under its eaves.
  put(18.5, 3, -83, 8, 6, 9, ash);
  put(13.4, 0.5, -82, 0.8, 1, 3.4, deck);
  draw(13.4, 1.02, -82, 0.95, 0.06, 3.6, oak);
  for (const z of [-84, -80]) put(12.9, 1.3, z, 0.16, 2.6, 0.16, oak);
  put(13.7, 2.7, -82, 1.9, 0.16, 5, SLATE);
  // And the Wardens' guardroom across the road from it.
  put(-18.5, 3, -83, 8, 6, 9, stone);

  // ---- Cross Market ----
  draw(0, 0.024, 0, 24, 0.02, 24, "#9fa6a8");
  // The old market cross on its steps.
  for (const [w, y] of [
    [5, 0.125],
    [3.8, 0.375],
    [2.6, 0.625],
  ])
    put(0, y, 0, w, 0.25, w, ash);
  put(0, 2.6, 0, 0.7, 3.7, 0.7, stone);
  put(0, 4.85, 0, 1.9, 0.5, 0.5, stone);
  function stall(x: number, z: number, c: string, across = false) {
    const [w, d] = across ? [1.28, 3.3] : [3.3, 1.28];
    for (const s of [-1, 1])
      if (across) put(x, 1.35, z + s * 1.65, 0.16, 2.7, 0.16, iron);
      else put(x + s * 1.65, 1.35, z, 0.16, 2.7, 0.16, iron);
    put(x, 2.72, z, across ? 3.2 : 4, 0.18, across ? 4 : 3.2, c);
    put(x, 0.47, z, w, 0.94, d, "#cfbfac");
    for (let i = -1; i <= 1; i++)
      draw(
        across ? x : x + i,
        0.99,
        across ? z + i : z,
        0.8,
        0.24,
        0.77,
        [ochre, dye, "#b9583f"][i + 1],
      );
  }
  for (const [x, z, c, across] of [
    [-10, -9, dye, false],
    [10, -9, ochre, false],
    [-10, 9, ochre, false],
    [10, 9, dye, false],
    [-15, -13, "#8d969b", true],
    [15, 13, "#8d969b", true],
  ] as const)
    stall(x, z, c, across);

  // ---- Warden Hall ----
  // A court open to the street, the hall across its head and a turret at
  // each corner.
  put(0, 8, 57, 22, 16, 14, stone);
  draw(0, 15.82, 57, 22.12, 0.28, 14.12, trim);
  for (const [x, z] of [
    [-12, 50],
    [12, 50],
    [-12, 64],
    [12, 64],
  ])
    turret(x, z, 5, 20);
  // The great door, its arch and the wheel window over it.
  draw(0, 2.6, 49.93, 3.4, 5.2, 0.12, oak);
  draw(0, 5.45, 49.92, 4.2, 0.5, 0.2, trim);
  for (const s of [-1, 1]) draw(s * 1.95, 2.6, 49.92, 0.5, 5.2, 0.2, trim);
  draw(0, 10, 49.94, 3, 3, 0.1, "#2a323b");
  // The court's walls, high enough to be over the head and low enough to
  // climb, with the gap where the street comes in.
  for (const s of [-1, 1]) {
    put(s * 18, 1.7, 47, 0.9, 3.4, 40, stone);
    put(s * 11.5, 1.7, 26.6, 13.8, 3.4, 0.9, stone);
    // The barracks along each side.
    put(s * 14.6, 3, 38, 5.4, 6, 14, ash);
  }

  // ---- The Beacon ----
  put(-58, 13, -48, 9, 26, 9, stone);
  draw(-58, 25.82, -48, 9.12, 0.28, 9.12, trim);
  for (const [x, z] of [
    [-4, -4],
    [4, -4],
    [-4, 4],
    [4, 4],
  ])
    put(-58 + x, 26.6, -48 + z, 1, 1.2, 1, stone);
  // The fire basket's plinth.
  put(-58, 26.4, -48, 1.8, 0.8, 1.8, dark);

  // ---- Lantern Row ----
  for (const [x, z, c] of [
    [52, -35, ochre],
    [64, -35, dye],
    [52, -25, dye],
    [64, -25, ochre],
  ] as const)
    stall(x, z, c);

  // ---- Slate Yard ----
  // Quarried blocks in stacks to climb about on, and the hoist over them.
  for (const [x, z, w, h, d] of [
    [48, 44, 3, 1.4, 2],
    [48, 46.3, 3, 0.7, 2],
    [54, 45, 2.4, 2.1, 2.4],
    [66, 44, 3.2, 1.4, 2.2],
    [66, 47.4, 2, 2.8, 2],
    [49, 62, 2.4, 1.4, 3.4],
    [52.6, 62, 2.4, 2.8, 2.4],
    [67, 61, 3, 0.7, 3],
    [67, 61, 2, 1.4, 2],
    [58, 64, 4, 1.4, 1.6],
  ])
    put(x, h / 2, z, w, h, d, "#7b868c");
  for (const s of [-1, 1]) put(58 + s * 2.6, 3.2, 54, 0.35, 6.4, 0.35, oak);
  put(58, 6.55, 54, 6, 0.3, 0.4, oak);
  draw(58, 4.7, 54, 0.05, 3.4, 0.05, "#cfa66b");
  draw(58, 2.6, 54, 1.4, 0.9, 1.1, "#7b868c");

  // ---- Pilgrims' Rest ----
  draw(-56, 0.024, 44, 26, 0.02, 26, "#98ad7d");
  for (const [x, z] of [
    [-65, 35],
    [-47, 36],
    [-66, 52],
    [-46, 53],
    [-56, 55],
  ]) {
    const h = 2.7 + random() * 0.9;
    put(x, h / 2, z, 0.55, h, 0.55, "#805a41");
    put(x, h + 1.1, z, 3.1, 2.5, 3.1, random() > 0.5 ? "#557d64" : "#658f74");
    draw(x, h + 2.7, z, 2.2, 1.2, 2.2, "#789873");
  }
  // The shrine the pilgrims come to.
  put(-56, 0.2, 44, 4, 0.4, 4, ash);
  put(-56, 1.5, 44, 1.5, 2.2, 1.5, stone);
  put(-56, 2.75, 44, 2.1, 0.3, 2.1, trim);

  // ---- The houses ----
  const taken = [...chunks.values()]
    .flatMap((c) => c.solid)
    .map((b) => rect(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2));
  const b = H - 4;
  const town = buildTown(
    { random, add, paint, taken },
    {
      edge: area(-b, b, -b, b),
      bands: [
        area(-b, -4, -b, -4),
        area(4, b, -b, -4),
        area(-b, -4, 4, b),
        area(4, b, 4, b),
      ],
      keepout,
      kept: [keepout[0], keepout[1]],
      quarterAt,
      tints,
      tile: SLATE,
      ridge: SLATE_RIDGE,
      ladders: 16,
      stairs: 22,
    },
  );
  for (const s of [...town.streets, ...streets]) {
    const x0 = Math.max(s.x0, X - H + 0.5),
      x1 = Math.min(s.x1, X + H - 0.5),
      z0 = Math.max(s.z0, Z - H + 0.5),
      z1 = Math.min(s.z1, Z + H - 0.5);
    if (x1 - x0 < 0.5 || z1 - z0 < 0.5) continue;
    paint(
      (x0 + x1) / 2,
      0.011,
      (z0 + z1) / 2,
      x1 - x0,
      0.01,
      z1 - z0,
      cobbles,
    );
  }
  return { chunks, town };
}
const built = plan();
export const leewardCity = built.chunks;
export const leewardTown = built.town;
// Everything that stands there, its ground first as in src/world.ts. The
// town's boxes are the game's `solids` while the player is about here
// (src/place.ts).
export const leewardSolids: Box[] = [
  box(X, -0.5, Z, 2 * H, 1, 2 * H, "#adbdc6"),
  ...[...leewardCity.values()].flatMap((c) => c.solid),
];
export const leewardWay = (x: number, z: number): Way => ({ ...at(x, z), y: 0 });
