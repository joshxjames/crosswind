import { box, skin, type Box, solids } from "./world";
import type { Point } from "./controller";
import { buildTown, gutter, rect, slab, TILE, type Rect } from "./town";
import { buildRiverside, riversideLandmarks, southGate } from "./riverside";

export const size = 256,
  chunkSize = 32;
export const landmarks = [
  { name: "Spice Market", x: 64, z: -40, kind: "route" },
  { name: "Exchange Hall", x: 64, z: -12, kind: "route" },
  { name: "Skywalk", x: 64, z: -30, kind: "route", height: 6 },
  { name: "Bell Court", x: 64, z: 6, kind: "plaza" },
  // The gatehouse in the north wall, the way out of the region.
  { name: "North Gate", x: -27, z: 117, kind: "guard" },
  { name: "The Yard", x: 0, z: 0, kind: "plaza" },
  { name: "Watch Keep", x: -64, z: 64, kind: "guard" },
  { name: "Cedar Park", x: -64, z: -64, kind: "park" },
  { name: "Glass Gardens", x: 64, z: 80, kind: "park" },
  { name: "South Works", x: 0, z: -88, kind: "plaza" },
  { name: "West Arcade", x: -64, z: 0, kind: "plaza" },
  { name: "Salt Tower", x: 0, z: 80, kind: "plaza" },
  // Out of the South Gate: the riverside quarter (src/riverside.ts).
  ...riversideLandmarks,
];
// Grass grows in the parks and south of the yard. n is the blade count.
export const lawns = [
  ...landmarks
    .filter((l) => l.kind === "park")
    .map((l) => ({ x: l.x, z: l.z, r: 15, n: 800 })),
  { x: 0, z: -27, r: 4.5, n: 260 },
];
export const route = landmarks.filter((l) => l.kind === "route");
export class Survey {
  visited = new Set<string>();
  rewards = false;
  update(p: Point) {
    for (const site of route)
      if (
        Math.hypot(site.x - p.x, site.z - p.z) < 4 &&
        Math.abs(p.y - (site.height ?? 0)) < 1.2
      )
        this.visited.add(site.name);
    if (this.visited.size === route.length && !this.rewards) {
      this.rewards = true;
      return true;
    }
    return false;
  }
}
export type Chunk = {
  id: string;
  x: number;
  z: number;
  solid: Box[];
  detail: Box[];
};
const shell = "#cfbfac",
  slate = "#556979",
  white = "#eae0cc",
  rust = "#b9583f",
  gold = "#ffb638",
  // Period colours where the old palette had teal: oak decking for the
  // balconies and bridges, woad for cloth, ochre limewash for houses.
  deck = "#7a5a3a",
  woad = "#2c4a73",
  ochre = "#c9a66b",
  // Landing pads share the yard's verdigris canvas (src/materials.ts).
  pad = "#38bba7",
  // Gate leaves, the cathedral's ashlar, its glass and window trim.
  leaves = "#5a3f28",
  stoneWall = "#b9ad97",
  glassTone = "#2a323b",
  stoneTrim = "#9b8f7f";
export const districtSpawn = { x: 64, y: 0, z: -52 };
export const patrolRoutes = [
  [
    [64, 30],
    [64, 14],
    [72, 14],
    [72, 30],
  ],
  [
    [61, -39],
    [61, -44],
    [67, -44],
    [67, -39],
  ],
  [
    [-64, 62],
    [-57, 62],
    [-57, 68],
    [-64, 68],
  ],
  [
    [70, 42],
    [58, 42],
    [58, 32],
    [70, 32],
  ],
  [
    [7, -11],
    [9, 5, 4],
    [10, 9, 4],
  ],
];
// The main roads: to the North Gate, south from the yard, west to the
// arcade, the market street south to the wall, round the yard and the lane
// inside the town wall.
const roads: Rect[] = [
  rect(-31, -23, 38, 123.5),
  rect(-3, 3, -123.5, -38),
  rect(-123.5, -100, -3, 3),
  rect(61, 67, -123.5, -64),
  rect(-127.5, 127.5, 123.5, 127.5),
  rect(-127.5, 127.5, -127.5, -123.5),
  rect(-127.5, -123.5, -123.5, 123.5),
  rect(123.5, 127.5, -123.5, 123.5),
  rect(-38, 38, 32, 38),
  rect(-38, 38, -38, -32),
  rect(-38, -32, -32, 32),
  rect(32, 38, -32, 32),
];
// The boxes of the squares' trees: stood on and climbed, but drawn as trees
// (src/treeVisuals.ts).
export const leafy = new Set<Box>();
function plan(seed = 812) {
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const chunks = new Map<string, Chunk>();
  function chunk(x: number, z: number) {
    const i = Math.floor(x / chunkSize),
      j = Math.floor(z / chunkSize),
      id = i + "," + j;
    if (!chunks.has(id))
      chunks.set(id, { id, x: i, z: j, solid: [], detail: [] });
    return chunks.get(id)!;
  }
  for (let i = -4; i < 4; i++)
    for (let j = -4; j < 4; j++) chunk(i * 32, j * 32);
  function add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: string,
    solid = true,
  ) {
    const b = box(x, y, z, w, h, d, colour);
    chunk(x, z)[solid ? "solid" : "detail"].push(b);
    return b;
  }
  function paint(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
  ) {
    return add(x, y, z, w, h, d, c, false);
  }
  function tree(x: number, z: number) {
    const h = 2.5 + random();
    for (const b of [
      add(x, h / 2, z, 0.55, h, 0.55, "#805a41"),
      add(x, h + 1.1, z, 3.1, 2.5, 3.1, random() > 0.4 ? "#557d64" : "#658f74"),
      paint(x, h + 2.7, z, 2.2, 1.2, 2.2, "#789873"),
    ])
      leafy.add(b);
  }
  function block(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    c: string,
    balcony = false,
  ) {
    add(x, h / 2, z, w, h, d, c);
    paint(x, h - 0.18, z, w + 0.12, 0.28, d + 0.12, white);
    for (let y = 1.85; y < h - 0.5; y += 3) {
      for (const sign of [-1, 1]) {
        paint(x, y, z + (sign * d) / 2, w - 0.9, 0.86, 0.05, slate);
        paint(x + (sign * w) / 2, y, z, 0.05, 0.86, d - 0.9, slate);
      }
    }
    if (balcony) add(x, 3.1, z - d / 2 - 0.84, w * 0.65, 0.24, 1.68, deck);
  }
  function tower(x: number, z: number, h: number) {
    block(x, z, 8, 8, h, shell);
    add(x, h + 1.5, z, 5, 3, 5, rust);
    // The gilt cap skins the walkable top, never standing on it: anything
    // drawn over a top the player stands on rises no more than `skin`.
    paint(x, h + 3 + skin - 0.15, z, 5.15, 0.3, 5.15, gold);
    paint(x, h + 4.3, z, 0.14, 2.6, 0.14, slate);
    paint(x + 0.88, h + 5, z, 1.7, 0.85, 0.12, woad);
  }
  function stall(x: number, z: number, c: string) {
    for (const s of [-1, 1]) add(x + s * 1.65, 1.35, z, 0.16, 2.7, 0.16, slate);
    add(x, 2.72, z, 4, 0.18, 3.2, c);
    add(x, 0.47, z, 3.3, 0.94, 1.28, shell);
    for (let i = -1; i <= 1; i++) {
      paint(x + i * 1.15, 2.81 + skin - 0.03, z, 0.46, 0.06, 3.2, white);
      paint(x + i, 0.99, z, 0.84, 0.24, 0.77, [gold, woad, rust][i + 1]);
    }
  }
  function hall(x: number, z: number) {
    // Parallel arcade walls leave both ends open and two lateral exits.
    for (const sign of [-1, 1]) {
      for (const offset of [-4, 4])
        add(x + sign * 6, 2.75, z + offset, 0.6, 5.5, 5, shell);
      for (const offset of [-5, 5])
        add(x + sign * 3, 2.75, z + offset, 0.65, 5.5, 0.65, white);
      add(x + sign * 4.5, 1.55, z, 1.35, 3.1, 1.35, slate);
      paint(x, 4.85, z + sign * 6.5, 12.8, 1.05, 0.3, rust);
    }
    // The roof is flush with the outer faces of the walls, so its edge is
    // the next hold above the wall tops.
    add(x, 5.75, z, 12.6, 0.5, 13, white);
    paint(x, 0.041, z, 5, 0.02, 13, "#bc7357");
  }
  function gate(x: number, z: number) {
    for (const s of [-1, 1]) add(x + s * 4, 3, z, 1, 6, 2, slate);
    // Flush with the outer faces of the piers, which climb to it.
    add(x, 6.3, z, 9, 0.6, 2, rust);
    paint(x, 6.3, z - 1.04, 4, 0.2, 0.1, gold);
  }
  // A gate across a road running along x: piers either side and a lintel
  // the arch is drawn under, its leaves swung back against the passage.
  function gateZ(x: number, z: number, out: number) {
    for (const s of [-1, 1]) add(x, 3, z + s * 4, 2, 6, 1, slate);
    add(x, 6.3, z, 2, 0.6, 9, rust);
    for (const s of [-1, 1])
      paint(x + out * 1.9, 3, z + s * 3.35, 1.8, 5.6, 0.22, leaves);
  }
  // Flagstones over the town, cobbles on the market street's old grid.
  for (const c of chunks.values()) {
    const x = c.x * 32 + 16,
      z = c.z * 32 + 16;
    if (Math.abs(x) < 32 && Math.abs(z) < 32) continue;
    paint(x, 0.003, z, 32, 0.006, 32, "#c5c0b5");
    if (!core(x, z)) continue;
    for (const shift of [-16, 16]) {
      paint(x + (shift / 16) * 14.5, 0.011, z, 3, 0.01, 32, "#858f96");
      paint(x, 0.013, z + (shift / 16) * 14.5, 32, 0.01, 3, "#858f96");
    }
  }
  // Keep the north-south route clear. The west stair leads to a roof-to-roof crossing.
  for (const s of [-1, 1]) {
    const x = 64 + s * 12;
    block(x, -30, 12, 12, 6, s < 0 ? shell : rust);
    block(x, -12, 9, 13, 9, s < 0 ? ochre : shell, true);
    block(x, 6, 10, 12, 12, s < 0 ? shell : rust, true);
    stall(64 + s * 5.6, -44, s < 0 ? rust : woad);
    stall(64 + s * 5.6, -39, s < 0 ? woad : rust);
    tree(64 + s * 5.4, 8);
    tower(64 + s * 11, 40, 18);
    paint(64 + s * 3.2, 0.035, -28, 0.17, 0.025, 45, white);
  }
  for (let i = 0; i < 24; i++)
    add(52, (i + 1) / 8, -44.225 + i * 0.35, 3, (i + 1) / 4, 0.35, slate);
  add(64, 5.8, -30, 12, 0.4, 4, deck);
  for (const z of [-31.85, -28.15])
    paint(64, 6 + skin - 0.015, z, 12, 0.03, 0.18, gold);
  for (const x of [81, 85]) add(x, 2, -12, 0.15, 4, 0.15, slate);
  // Raised swing under the arcade on a side lane.
  add(83, 4, -12, 4, 0.18, 0.16, gold).feature = "bar";
  add(76, 0.16, -21, 6, 0.32, 4, pad).feature = "soft";
  for (const z of [-40, -12]) paint(64, 0.058, z, 3, 0.02, 3, gold);
  paint(64, 6 + skin - 0.0125, -30, 3, 0.025, 3, gold);
  gate(64, 34);
  gate(-64, 55);
  hall(64, -12);
  // The West Arcade's hall and stalls stood at (-64, 0): that ground is the
  // shop street now (src/interiors.ts).
  tower(0, 90, 21);
  tower(-75, 64, 18);
  tower(11, -88, 15);
  for (const x of [-75, -53]) block(x, 76, 10, 10, 9, slate, true);
  for (const x of [-8, 8]) block(x, 66, 8, 12, 9, shell);
  add(0, 8.8, 66, 8, 0.4, 3, deck);
  // The parks: lawns of 26 m and their trees.
  for (const [x, z] of [
    [-80, -80],
    [-48, -80],
    [-80, -48],
    [-48, -48],
    [48, 80],
    [80, 80],
  ]) {
    paint(x, 0.024, z, 26, 0.02, 26, "#98ad7d");
    for (let i = 0; i < 6; i++)
      tree(x + random() * 19 - 9.5, z + random() * 19 - 9.5);
  }
  // The houses round the Watch Keep and along the market street.
  for (const x of [-87, -41])
    for (const z of [40, 60]) block(x, z, 13, 13, 9, ochre, true);
  // The Watch Keep's curtain wall: from the houses either side of its gate
  // round the keep, the barracks and the yard behind. In by the gate.
  // Level with the top of the gate's lintel, so the wall walk runs over it.
  for (const x of [-74.5, -53.5]) add(x, 3.3, 55, 12, 6.6, 1.2, stoneWall);
  for (const x of [-92.9, -35.1]) add(x, 3.5, 75.25, 1.2, 7, 17.5, stoneWall);
  // In two lengths, either side of the middle.
  for (const x of [-78.75, -49.25]) add(x, 3.5, 84.6, 29.5, 7, 1.2, stoneWall);
  for (const x of [42, 86])
    for (const z of [-44, -24, 0, 22, 44]) block(x, z, 6, 12, 9, white, true);
  // More stalls on the Spice Market's south side, by the spawn.
  for (const x of [56, 72])
    for (const z of [-58, -63.5]) stall(x, z, x < 64 ? woad : rust);
  // The cathedral on Bell Court's east side: a hollow nave of masonry
  // walls under a tiled roof, buttresses, lancet windows, a door in the
  // west front facing the square, and a bell tower.
  const nave = { x0: 102.4, x1: 117.6, z0: 19.4, z1: 46.6, h: 13 };
  for (const x of [103, 117]) add(x, 6.5, 33, 1.2, 13, 27.2, stoneWall);
  add(110, 6.5, 46, 15.2, 13, 1.2, stoneWall);
  for (const [x, w] of [
    [105.2, 5.6],
    [114.8, 5.6],
  ])
    add(x, 6.5, 20, w, 13, 1.2, stoneWall);
  // Over the door, the wall carries on up to the roof.
  add(110, 9, 20, 4, 8, 1.2, stoneWall);
  for (const z of [24.5, 30.5, 36.5, 42.5])
    for (const s of [-1, 1]) add(110 + s * 8.1, 4.5, z, 1, 9, 1.4, stoneWall);
  for (const z of [27.5, 33.5, 39.5])
    for (const s of [-1, 1]) {
      paint(110 + s * 7.62, 6.6, z, 0.04, 5, 1.1, glassTone);
      paint(110 + s * 7.64, 9.25, z, 0.06, 0.3, 1.4, stoneTrim);
    }
  paint(110, 11.2, 19.35, 2.6, 2.6, 0.04, glassTone);
  paint(110, 11.2, 19.38, 3.1, 3.1, 0.04, stoneTrim);
  // Pews either side of the aisle, and the altar.
  for (let z = 25; z <= 40; z += 1.7)
    for (const s of [-1, 1]) add(110 + s * 3.4, 0.24, z, 4.2, 0.48, 0.42, deck);
  add(110, 0.5, 43.4, 2.6, 1, 1.1, white);
  roofOver(nave.x0, nave.x1, nave.z0, nave.z1, nave.h, "z", stoneWall, 40);
  block(98.5, 15.5, 7, 7, 21, stoneWall);
  for (const [w, h, y] of [
    [4.4, 1.2, 21.6],
    [3.4, 1.6, 23],
    [2.2, 2, 24.8],
    [1.1, 2.4, 27],
  ])
    add(98.5, y, 15.5, w, h, w, slate);
  paint(98.5, 29.2 + skin, 15.5, 0.12, 2, 0.12, gold);
  // Stalls in the cathedral square.
  for (const [x, z] of [
    [100, -5],
    [106, -5],
    [110, 8],
    [116, 8],
  ])
    stall(x, z, [rust, woad][Math.round(x + z) % 2 === 0 ? 0 : 1]);
  // The town's gates, where its roads meet the country. All of them stand
  // open: the North Gate on the road to the next city (src/realm.ts), the
  // South Gate on the riverside quarter, the others on the horse lines.
  gate(-27, 124.5);
  for (const s of [-1, 1])
    paint(-27 + s * 3.35, 3, 126.4, 0.22, 5.6, 1.8, leaves);
  tower(-36, 122.5, 16);
  tower(-18, 122.5, 16);
  gate(0, -124.5);
  for (const x of [-9, 9]) tower(x, -122.5, 16);
  // Its leaves swung back against the passage, and the arch through the
  // wall itself: jambs proud of both faces, too slight to climb, and a
  // lintel the arch is drawn under (src/architecture.ts).
  for (const s of [-1, 1]) {
    paint(s * 3.25, 3, -126.35, 0.3, 6, 1.9, leaves);
    add(s * (southGate.half + 0.24), 3, -128, 0.48, 6, 1.4, slate);
  }
  add(0, 6.3, -128, 2 * southGate.half + 1.56, 0.6, 1.4, rust);
  // The arch under it, on both faces: voussoirs on a curve from the jambs
  // up to the lintel, drawn only.
  for (let i = 0, n = 22; i < n; i++) {
    const a = -southGate.half + (2 * southGate.half * i) / n,
      w = (2 * southGate.half) / n,
      m = (a + w / 2) / southGate.half,
      curve = 4.4 + 1.3 * Math.sqrt(Math.max(0, 1 - m * m));
    for (const z of [-128.72, -127.28])
      paint(a + w / 2, (curve + 6) / 2, z, w, 6 - curve, 0.12, stoneTrim);
  }
  gateZ(-124.5, 0, -1);
  for (const z of [-9, 9]) tower(-122.5, z, 16);
  gateZ(124.5, 1, 1);
  for (const z of [-8, 10]) tower(122.5, z, 16);
  // Market and works stalls by the North Gate and in South Works.
  for (const [x, z] of [
    [-37, 108],
    [-17, 108],
    [-7.5, -84],
    [-7.5, -92],
  ])
    stall(x, z, x < -20 ? woad : rust);
  // A pitched roof over a rectangle, for buildings outside the terraces.
  function roofOver(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    top: number,
    along: "x" | "z",
    gable: string,
    degrees: number,
  ) {
    const a = (degrees * Math.PI) / 180,
      w = x1 - x0,
      d = z1 - z0,
      span = (along === "x" ? d : w) / 2 - gutter,
      rise = span * Math.tan(a),
      y = top + rise / 2 - slab / (2 * Math.cos(a)),
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    for (const s of [-1, 1]) {
      const off = (s * span) / 2,
        p = add(
          along === "x" ? cx : cx + off,
          y,
          along === "x" ? cz + off : cz,
          along === "x" ? w : d,
          slab,
          span / Math.cos(a),
          TILE,
        );
      p.angle = s < 0 ? -a : a;
      if (along === "z") p.cross = true;
    }
    const n = Math.ceil(rise / 0.25);
    for (const end of [-1, 1])
      for (let k = 0; k < n; k++) {
        const y0 = top + (rise * k) / n,
          y1 = top + (rise * (k + 1)) / n,
          half = span * (1 - (k + 1) / n);
        if (half < 0.05) continue;
        if (along === "x")
          paint(
            cx + end * (w / 2 - 0.05),
            (y0 + y1) / 2,
            cz,
            0.1,
            y1 - y0,
            2 * half,
            gable,
          );
        else
          paint(
            cx,
            (y0 + y1) / 2,
            cz + end * (d / 2 - 0.05),
            2 * half,
            y1 - y0,
            0.1,
            gable,
          );
      }
  }
  // The terraces, streets and rooftop routes of the town (src/town.ts).
  const taken = [...chunks.values()]
    .flatMap((c) => c.solid)
    .map((b) => {
      const w = b.cross ? b.d : b.w,
        d = b.cross ? b.w : b.d;
      return rect(b.x - w / 2, b.x + w / 2, b.z - d / 2, b.z + d / 2);
    });
  const town = buildTown({ random, add, paint, taken });
  // Out of the South Gate, down to the river and over it. Its own random
  // stream, so the town keeps its layout.
  buildRiverside({ add, paint, town });
  // Cobbles on the streets, the main roads and the lane inside the wall.
  for (const s of [...town.streets, ...roads]) {
    const x0 = Math.max(s.x0, -127.5),
      x1 = Math.min(s.x1, 127.5),
      z0 = Math.max(s.z0, -127.5),
      z1 = Math.min(s.z1, 127.5);
    if (x1 - x0 < 0.5 || z1 - z0 < 0.5) continue;
    paint(
      (x0 + x1) / 2,
      0.011,
      (z0 + z1) / 2,
      x1 - x0,
      0.01,
      z1 - z0,
      "#858f96",
    );
  }
  return { chunks, town };
}
export const generate = (seed = 812) => plan(seed).chunks;
const built = plan(
  typeof location === "undefined"
    ? 812
    : Number(new URLSearchParams(location.search).get("seed") ?? 812),
);
export const city = built.chunks;
// The town's houses, streets, flat roofs and the planks, stairs and ladders
// that join them (src/town.ts).
export const town = built.town;
// Whether a point is on the travelled part of a street: anywhere in an
// alley, the middle of a wider street. Dressing keeps off it.
const laneCells = new Map<string, Rect[]>();
for (const s of [...town.streets, ...roads])
  for (let i = Math.floor(s.x0 / 16); i <= Math.floor(s.x1 / 16); i++)
    for (let j = Math.floor(s.z0 / 16); j <= Math.floor(s.z1 / 16); j++) {
      const k = i + "," + j;
      if (!laneCells.has(k)) laneCells.set(k, []);
      laneCells.get(k)!.push(s);
    }
export function lane(x: number, z: number) {
  for (const s of laneCells.get(
    Math.floor(x / 16) + "," + Math.floor(z / 16),
  ) ?? []) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    const w = s.x1 - s.x0,
      d = s.z1 - s.z0;
    if (Math.min(w, d) < 3.2) return true;
    const edge =
      w < d ? Math.min(x - s.x0, s.x1 - x) : Math.min(z - s.z0, s.z1 - z);
    if (edge > 1.3) return true;
  }
  return false;
}
// The market street keeps the old grid of roads.
export function core(x: number, z: number) {
  return x > 32 && x < 96 && z > -64 && z < 64;
}
export function installCity() {
  for (const c of city.values())
    for (const b of c.solid) if (!solids.includes(b)) solids.push(b);
}
// The chunks drawn in detail about a point: those with any ground within
// `reach` metres of it. Everything further off is drawn plainly
// (src/farTowns.ts). `kept` ones stay until they are a little further than
// that, so that walking to and fro over a line does not build one twice.
export const detail = { reach: 58, slack: 10 };
export const chunkDistance = (c: { x: number; z: number }, p: Point) =>
  Math.hypot(
    Math.max(c.x * 32 - p.x, p.x - (c.x + 1) * 32, 0),
    Math.max(c.z * 32 - p.z, p.z - (c.z + 1) * 32, 0),
  );
export function visibleChunks(
  p: Point,
  chunks: Iterable<Chunk> = city.values(),
  kept: { has(id: string): boolean } = new Set<string>(),
) {
  return [...chunks]
    .map((c) => ({ c, d: chunkDistance(c, p) }))
    .filter(
      ({ c, d }) => d < detail.reach + (kept.has(c.id) ? detail.slack : 0),
    )
    .sort((a, b) => a.d - b.d)
    .map(({ c }) => c);
}
