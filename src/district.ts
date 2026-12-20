import { box, skin, type Box, solids } from "./world";
import type { Point } from "./controller";

export const size = 256,
  chunkSize = 32;
export const landmarks = [
  { name: "Spice Market", x: 64, z: -40, kind: "route" },
  { name: "Exchange Hall", x: 64, z: -12, kind: "route" },
  { name: "Skywalk", x: 64, z: -30, kind: "route", height: 6 },
  { name: "Bell Court", x: 64, z: 6, kind: "plaza" },
  { name: "North Gate", x: 64, z: 39, kind: "guard" },
  { name: "The Yard", x: 0, z: 0, kind: "plaza" },
  { name: "Watch Keep", x: -64, z: 64, kind: "guard" },
  { name: "Cedar Park", x: -64, z: -64, kind: "park" },
  { name: "Glass Gardens", x: 64, z: 80, kind: "park" },
  { name: "South Works", x: 0, z: -88, kind: "plaza" },
  { name: "West Arcade", x: -64, z: 0, kind: "plaza" },
  { name: "Salt Tower", x: 0, z: 80, kind: "plaza" },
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
  pad = "#38bba7";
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
export function generate(seed = 812) {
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
    add(x, h / 2, z, 0.55, h, 0.55, "#805a41");
    add(x, h + 1.1, z, 3.1, 2.5, 3.1, random() > 0.4 ? "#557d64" : "#658f74");
    paint(x, h + 2.7, z, 2.2, 1.2, 2.2, "#789873");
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
  // Roads and paving follow the grid, independently of the decorative seed.
  for (const c of chunks.values()) {
    const x = c.x * 32 + 16,
      z = c.z * 32 + 16;
    if (Math.abs(x) < 32 && Math.abs(z) < 32) continue;
    paint(x, 0.003, z, 32, 0.006, 32, "#c5c0b5");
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
  hall(-64, 0);
  tower(0, 90, 21);
  tower(-75, 64, 18);
  tower(11, -88, 15);
  for (const x of [-75, -53]) block(x, 76, 10, 10, 9, slate, true);
  for (const x of [-8, 8]) block(x, 66, 8, 12, 9, shell);
  add(0, 8.8, 66, 8, 0.4, 3, deck);
  // Modular outer neighbourhoods. The centres remain open courtyards and construction lots.
  for (let x = -112; x <= 112; x += 32)
    for (let z = -112; z <= 112; z += 32) {
      if (Math.abs(x) < 32 && Math.abs(z) < 32) continue;
      if ((x === 48 || x === 80) && z >= -48 && z <= 48) continue;
      if (
        (Math.abs(x) === 16 && Math.abs(z) >= 64 && Math.abs(z) <= 96) ||
        ((x === -80 || x === -48) && z >= -16 && z <= 80)
      )
        continue;
      if (Math.hypot(x + 64, z + 64) < 28 || Math.hypot(x - 64, z - 80) < 26) {
        paint(x, 0.024, z, 26, 0.02, 26, "#98ad7d");
        for (let i = 0; i < 6; i++)
          tree(x + random() * 19 - 9.5, z + random() * 19 - 9.5);
        continue;
      }
      const height = () => 6 + 3 * Math.floor(random() * 4);
      const tint = () =>
        [shell, white, "#b18573", "#9caeaf"][Math.floor(random() * 4)];
      block(x - 6, z - 5, 10, 12, height(), tint(), true);
      block(x + 6, z - 5, 10, 12, height(), tint());
      if (random() < 0.5) block(x, z + 7, 20, 7, height(), tint(), true);
      else {
        tree(x - 8, z + 8);
        stall(x + 6, z + 7, tint());
      }
    }
  for (const x of [-87, -41])
    for (const z of [-10, 10, 40, 60]) block(x, z, 13, 13, 9, ochre, true);
  // Clear of the hall walls either side.
  for (const x of [-70, -58]) for (const z of [-8.2, 8.2]) stall(x, z, rust);
  for (const x of [42, 86])
    for (const z of [-44, -24, 0, 22, 44]) block(x, z, 6, 12, 9, white, true);
  return chunks;
}
export const city = generate(
  typeof location === "undefined"
    ? 812
    : Number(new URLSearchParams(location.search).get("seed") ?? 812),
);
export function installCity() {
  for (const c of city.values())
    for (const b of c.solid) if (!solids.includes(b)) solids.push(b);
}
export function visibleChunks(p: Point) {
  const x = Math.floor(p.x / 32),
    z = Math.floor(p.z / 32);
  return [...city.values()].filter(
    (c) => Math.abs(c.x - x) <= 2 && Math.abs(c.z - z) <= 2,
  );
}
