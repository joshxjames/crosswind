import { river, riverZ } from "./riverCourse";
import type { Box } from "./world";
import {
  CHIMNEY,
  DECK,
  RIDGE,
  TILE,
  TIMBER,
  gutter,
  pitch,
  rect,
  slab,
  subtract,
  type House,
  type Quarter,
  type Rect,
  type Town,
} from "./town";
import { plainBays } from "./facades";
import { doorAt } from "./architecture";
import { ladderShape } from "./ladder";

// The riverside quarter: the town outside its South Gate, from the wall
// down to the river and over it. Stone quays along both banks with water
// stairs and timber landing stages, a stone bridge on piers at the foot of
// the gate road and a timber footbridge downstream, warehouses, fishermen's
// houses, a tavern, a boathouse and a water mill, all in the town's own
// building kit. Its own walls close it off from the countryside, crossing
// the river on water gates with grilles below the surface, so a swimmer
// stays in the quarter while boats pass over.
//
// The plan (where the quays, the bridges and the land are) is pure numbers
// worked out when this module loads, so the terrain, the navigation, the
// river life and the swimmer can read it; `buildRiverside` lays the boxes
// down when the district is built (src/district.ts).

// The quarter's extent: its west and east walls, the town wall's outer
// face to the north and its own south wall beyond the far bank. The quays
// run straight for `run` metres at a time, stepping out or back where the
// river bends.
export const quarter = {
  x0: -40,
  x1: 232,
  top: -128.5,
  south: -256,
  run: 16,
  // Height of the quarter's walls: well above any roof near them.
  wall: 16,
  // The land is level with the town's ground.
  ground: 0,
};
// A straight run of quay on each bank: the face of the north quay (its
// land is to the north, z above it) and of the south quay (land to the
// south). Each face stands where the river is narrowest along the run, so
// the water reaches it everywhere.
export type Run = { x0: number; x1: number; north: number; south: number };
export const runs: Run[] = [];
for (let x = quarter.x0; x < quarter.x1 - 0.01; x += quarter.run) {
  let lo = Infinity,
    hi = -Infinity;
  for (let t = x; t <= x + quarter.run + 1e-9; t += 0.5) {
    lo = Math.min(lo, riverZ(t));
    hi = Math.max(hi, riverZ(t));
  }
  runs.push({
    x0: x,
    x1: x + quarter.run,
    // To a tenth of a metre, so the boxes line up cleanly.
    north: Math.floor((lo + river.half) * 10) / 10,
    south: Math.ceil((hi - river.half) * 10) / 10,
  });
}
// The run a point lies in, the end runs standing for points beyond them.
export function runAt(x: number) {
  const i = Math.floor((x - quarter.x0) / quarter.run);
  return runs[Math.max(0, Math.min(runs.length - 1, i))];
}
export const northFace = (x: number) => runAt(x).north;
export const southFace = (x: number) => runAt(x).south;
// The faces over a stretch of the bank: the one standing furthest out into
// the river (which a building line must stay behind) and the furthest back.
function faces(x0: number, x1: number, bank: "north" | "south") {
  const list = runs.filter((r) => r.x1 > x0 + 1e-6 && r.x0 < x1 - 1e-6);
  const values = list.map((r) => r[bank]);
  return { out: bank === "north" ? Math.max(...values) : Math.min(...values) };
}
const inside = (x: number) => x >= quarter.x0 && x <= quarter.x1;
// The quarter's ground, `pad` metres in from the quay faces and the walls.
export function onLand(x: number, z: number, pad = 0) {
  if (x < quarter.x0 + pad || x > quarter.x1 - pad) return false;
  const r = runAt(x);
  return (
    (z >= r.north + pad && z <= quarter.top - pad) ||
    (z <= r.south - pad && z >= quarter.south + pad)
  );
}
// On the far bank of the river, the quarter's south side.
export const farBank = (x: number, z: number) =>
  inside(x) && z < quarter.top && z < runAt(x).south + 0.5;
// Between the quays: the river's channel through the quarter.
export function inChannel(x: number, z: number) {
  if (!inside(x)) return false;
  const r = runAt(x);
  return z < r.north && z > r.south;
}

// The ground under the quarter, for the terrain (src/nature.ts heightAt):
// the land a little below the paving laid over it, the channel dredged
// deep from quay to quay, and the countryside eased down to the quarter's
// level outside its walls. `h` is the height the countryside would have.
export function riversideGround(x: number, z: number, h: number) {
  const { x0, x1, top, south } = quarter,
    r = runAt(x);
  // Beyond the walls and the water gates the land and river resume.
  const out = Math.max(x0 - x, x - x1, south - z, 0),
    channel = z < r.north + 6 && z > r.south - 6;
  if (channel && out < 24) {
    // A dredged channel: four metres deep at the quays, deeper mid-stream,
    // eased back to the river's own bed beyond the water gates. Under the
    // quay walls the ground stays as low, so the terrain's triangles never
    // rise into the water in front of them.
    const u = Math.min(1, Math.max(0, (z - r.south) / (r.north - r.south)));
    const bed = quarter.ground - 4 - 1.8 * Math.sin(Math.PI * u);
    const k = Math.min(1, out / 24);
    return Math.min(h, bed + (h - bed) * k * k * (3 - 2 * k));
  }
  // Beyond the south wall a raised verge covers the far ends of the
  // quarter's ground slabs.
  const verge = z < south && x > x0 - 1 && x < x1 + 1 && z > south - 120;
  if (z > top || (out > 40 && !verge)) return h;
  const level = quarter.ground - 0.4;
  if (out <= 0) return level;
  const from = verge ? quarter.ground + 0.4 : level,
    k = Math.min(1, out / 40),
    eased = from + (h - from) * k * k * (3 - 2 * k);
  return verge ? Math.max(eased, quarter.ground + 0.3) : eased;
}

// The bridges: where they cross, how wide, the height of the deck over the
// river and the ramps up to it on either bank. `inner` is the half width a
// walker keeps to between the parapets.
export type Bridge = {
  name: string;
  kind: "stone" | "timber";
  x: number;
  half: number;
  inner: number;
  // The quay faces it springs from.
  north: number;
  south: number;
  deck: number;
  // The underside of the deck over the water.
  soffit: number;
  ramp: number;
  // Piers or trestles standing in the water, as footprints.
  piers: Rect[];
};
const gateRun = runAt(0),
  millRun = runAt(160);
export const bridges: Bridge[] = [
  {
    name: "Gate Bridge",
    kind: "stone",
    x: 0,
    half: 3.5,
    inner: 3,
    north: gateRun.north,
    south: gateRun.south,
    deck: 2.2,
    soffit: 1.6,
    ramp: 11,
    piers: [1, 2].map((k) => {
      const z = gateRun.north - ((gateRun.north - gateRun.south) * k) / 3;
      return rect(-5.2, 5.2, z - 1.1, z + 1.1);
    }),
  },
  {
    name: "Mill Bridge",
    kind: "timber",
    x: 160,
    half: 1.3,
    inner: 1.1,
    north: millRun.north,
    south: millRun.south,
    deck: 1.8,
    soffit: 1.5,
    ramp: 9,
    piers: [1, 2].flatMap((k) => {
      const z = millRun.north - ((millRun.north - millRun.south) * k) / 3;
      return [-1, 1].map((s) =>
        rect(160 + s * 1.15 - 0.15, 160 + s * 1.15 + 0.15, z - 0.15, z + 0.15),
      );
    }),
  },
];
// The walking surface of a bridge's deck or ramps, or nothing off them.
export function deckAt(x: number, z: number) {
  for (const b of bridges) {
    if (Math.abs(x - b.x) > b.inner) continue;
    const from = b.south - b.ramp,
      to = b.north + b.ramp;
    if (z < from || z > to) continue;
    return b.deck * Math.min(1, (z - from) / b.ramp, (to - z) / b.ramp);
  }
}
// Where the town's walkers may go in the quarter: its ground, a body's
// width back from the quay edges, the bridges' decks, and the way through
// the South Gate (src/navigation.ts).
export const southGate = { x: 0, half: 3.02 };
export function walkable(x: number, z: number) {
  if (Math.abs(x - southGate.x) <= 3 && z <= -126 && z >= -129.5) return true;
  if (deckAt(x, z) !== undefined) return true;
  return onLand(x, z, 0.8) && !holes.some((h) => within(h, x, z, 0.6));
}
const within = (r: Rect, x: number, z: number, pad = 0) =>
  x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

// The water mill on the south bank: its wheel turns in a race between the
// quay and a stone pier, driven by the current (src/riversideVisuals.ts).
const millAt = runAt(112);
export const mill = {
  x: 112,
  z: millAt.south + 1.3,
  // The axle's height, the wheel's radius and its breadth across the race.
  y: -0.7,
  radius: 2.3,
  width: 1.1,
  // The race: between the quay face and the pier, closed by sluice boards.
  race: rect(107, 117, millAt.south, millAt.south + 2.6),
};
// The boathouse on the south bank: open to the river, with a slipway down
// into the water a swimmer can walk out on.
const boatAt = runAt(46);
export const boathouse = {
  x0: 40,
  x1: 52,
  front: boatAt.south,
  back: boatAt.south - 12,
  slip: rect(42, 50, boatAt.south - 7, boatAt.south + 4),
};
// Ground taken out of the land: the slipway's cut.
const holes: Rect[] = [rect(42, 50, boatAt.south - 7, boatAt.south)];
// Timber landing stages out from the quays, a little above the water.
export type Jetty = Rect & { y: number; bank: "north" | "south" };
export const jetties: Jetty[] = (
  [
    [-30, "north"],
    [44, "north"],
    [108, "north"],
    [190, "north"],
    [-14, "south"],
    [134, "south"],
    [214, "south"],
  ] as const
).map(([x, bank]) => {
  const r = runAt(x),
    out = 5;
  return bank === "north"
    ? { ...rect(x - 1.2, x + 1.2, r.north - out, r.north), y: -0.56, bank }
    : { ...rect(x - 1.2, x + 1.2, r.south, r.south + out), y: -0.56, bank };
});
// Water stairs: flights down the quay face into the river, the way a
// swimmer climbs out. Each runs along the face from `x` towards `dir`.
export const waterStairs = (
  [
    [-20, 1, "north"],
    [74, 1, "north"],
    [148, -1, "north"],
    [20, -1, "south"],
    [58, 1, "south"],
    [180, -1, "south"],
  ] as const
).map(([x, dir, bank]) => ({ x, dir, bank }));
const stairStep = { rise: 0.25, run: 0.5, out: 1.6, treads: 12 };
// Boats tied up at the landing stages and along the quays, drawn only
// (src/riversideVisuals.ts): the hull's middle, the way its bow points
// (radians about the vertical, 0 along +z) and its length.
export type Mooring = { x: number; z: number; yaw: number; length: number };
export const moorings: Mooring[] = [
  // Alongside each stage, on whichever side stays off the next run's quay.
  ...jetties.map((j, i) => ({
    x: j.x1 + 1.8 < runAt(j.x0).x1 ? j.x1 + 0.9 : j.x0 - 0.9,
    z: (j.z0 + j.z1) / 2,
    yaw: i % 2 ? 0 : Math.PI,
    length: 4.6,
  })),
  ...[-12, 64, 128, 222].map((x) => ({
    x,
    z: runAt(x).north - 1,
    yaw: Math.PI / 2,
    length: 5.2,
  })),
  ...[30, 196].map((x) => ({
    x,
    z: runAt(x).south + 1,
    yaw: -Math.PI / 2,
    length: 5.2,
  })),
];
// What stands in the water for boats and fish to keep clear of: piers,
// trestles, landing stages, the mill race, the water stairs and the
// moored boats, as footprints and as circles round them.
export const riverBlocks: Rect[] = [
  ...bridges.flatMap((b) => b.piers),
  ...jetties,
  mill.race,
  rect(boathouse.slip.x0, boathouse.slip.x1, boatAt.south, boathouse.slip.z1),
  ...waterStairs.map((s) => {
    const r = runAt(s.x),
      length = stairStep.run * stairStep.treads,
      x0 = s.dir > 0 ? s.x : s.x - length,
      x1 = s.dir > 0 ? s.x + length : s.x;
    return s.bank === "north"
      ? rect(x0, x1, r.north - stairStep.out, r.north)
      : rect(x0, x1, r.south, r.south + stairStep.out);
  }),
  ...moorings.map((m) => {
    const along = Math.abs(Math.sin(m.yaw)) > 0.5;
    const hx = along ? m.length / 2 : 0.8,
      hz = along ? 0.8 : m.length / 2;
    return rect(m.x - hx, m.x + hx, m.z - hz, m.z + hz);
  }),
];
export const riverObstacles: { x: number; z: number; r: number }[] =
  riverBlocks.flatMap((b) => {
    const w = b.x1 - b.x0,
      d = b.z1 - b.z0,
      r = Math.min(w, d) / 2,
      n = Math.max(1, Math.round(Math.max(w, d) / (2 * r)));
    return Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n;
      return w >= d
        ? { x: b.x0 + w * t, z: (b.z0 + b.z1) / 2, r: r * 1.15 }
        : { x: (b.x0 + b.x1) / 2, z: b.z0 + d * t, r: r * 1.15 };
    });
  });
// Where the river passes the quarter's walls: water gates with grilles
// under the surface. Boats pass over them; nothing else gets through.
export const waterGates = [quarter.x0, quarter.x1].map((x) => {
  const r = runAt(x);
  return { x, north: r.north, south: r.south, grille: -2.2, arch: 3.6 };
});

// A quay watch walking the north quay and back over the Gate Bridge.
export const quayWatch: [number, number][] = [
  [-26, northFace(-26) + 3],
  [80, northFace(80) + 3],
  [150, northFace(150) + 3],
  [80, northFace(80) + 4],
];
// The quarter's landmarks: the gate and the bridge square below it.
export const riversideLandmarks: {
  name: string;
  x: number;
  z: number;
  kind: string;
  height?: number;
}[] = [
  { name: "South Gate", x: 0, z: -132, kind: "guard" },
  {
    name: "Riverside",
    x: 0,
    z: gateRun.north + bridges[0].ramp + 5,
    kind: "plaza",
  },
];

// Boxes that are walked on rather than walked round: the bridges' decks
// and ramps. The navigation takes their height from `deckAt` and never
// treats them as in the way.
export const walkways = new Set<Box>();

// Palette, from the town's.
const STONE = "#b9ad97",
  TRIM = "#9b8f7f",
  QUAY = "#a89a86",
  FLAGS = "#c5c0b5",
  COBBLES = "#858f96",
  OAK = "#5a3f28",
  IRON = "#3d3b38",
  CANVAS = "#cfa66b";
// The quarter's walls and water gates, part of the world's own solids
// like the town wall (src/world.ts): drawn and solid wherever the player
// is, not streamed with the district's chunks.
export const wallBoxes: Box[] = [],
  wallTrim: Box[] = [];
const wallBox =
  (list: Box[]) =>
  (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    colour: string,
  ) => {
    const b: Box = {
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      z: (z0 + z1) / 2,
      w: x1 - x0,
      h: y1 - y0,
      d: z1 - z0,
      colour,
      angle: 0,
    };
    list.push(b);
    return b;
  };
{
  const block = wallBox(wallBoxes),
    drawn = wallBox(wallTrim);
  const wallThick = 0.48;
  const H = quarter.wall,
    { x0, x1, top } = quarter;
  // A curtain wall too thin to give a climber a ledge: only its top holds,
  // far out of reach. Drawn with a plinth, a string course and merlons.
  const curtain = (
    xa: number,
    xb: number,
    za: number,
    zb: number,
    y0 = 0,
    y1 = H,
  ) => {
    const alongX = xb - xa > zb - za;
    block(xa, xb, y0, y1, za, zb, STONE);
    const o = 0.06;
    if (y0 <= 0.01) drawn(xa - o, xb + o, 0, 1.2, za - o, zb + o, TRIM);
    drawn(xa - o, xb + o, y1 - 3.2, y1 - 2.95, za - o, zb + o, TRIM);
    const length = alongX ? xb - xa : zb - za;
    for (let u = 0.6; u < length - 0.6; u += 2.4) {
      const c = (alongX ? xa : za) + u;
      if (alongX) drawn(c - 0.6, c + 0.6, y1, y1 + 1.2, za, zb, STONE);
      else drawn(xa, xb, y1, y1 + 1.2, c - 0.6, c + 0.6, STONE);
    }
  };
  // North, along the line of the town wall past its corner.
  curtain(127.6, x1 + wallThick, top - wallThick, top);
  for (const [x, side] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    const xa = side < 0 ? x - wallThick : x,
      xb = xa + wallThick,
      r = runAt(x);
    curtain(xa, xb, r.north, top);
    curtain(xa, xb, quarter.south, r.south);
    // Over the river: a wall on an arch high enough for boats, and an iron
    // grille under the water.
    curtain(xa, xb, r.south, r.north, waterGates[0].arch, H);
    block(xa, xb, -9, waterGates[0].grille, r.south, r.north, IRON);
    for (let z = r.south + 0.4; z < r.north - 0.2; z += 0.6)
      drawn(
        xa + 0.1,
        xb - 0.1,
        waterGates[0].grille,
        river.level - 0.15,
        z - 0.04,
        z + 0.04,
        IRON,
      );
    // The arch under the wall: voussoirs round from bank to bank.
    const span = r.north - r.south,
      mid = (r.north + r.south) / 2,
      rad = span / 2;
    for (let k = 0; k < 9; k++) {
      const a0 = (Math.PI * k) / 9,
        a1 = (Math.PI * (k + 1)) / 9,
        za = mid - Math.cos(a0) * rad,
        zb = mid - Math.cos(a1) * rad,
        ya = waterGates[0].arch - rad * 0.32 + Math.sin(a0) * rad * 0.32,
        yb = waterGates[0].arch - rad * 0.32 + Math.sin(a1) * rad * 0.32;
      drawn(
        xa - 0.08,
        xb + 0.08,
        Math.min(ya, yb) - 0.1,
        waterGates[0].arch,
        Math.min(za, zb),
        Math.max(za, zb),
        TRIM,
      );
    }
  }
  curtain(
    x0 - wallThick,
    x1 + wallThick,
    quarter.south - wallThick,
    quarter.south,
  );
}
type Api = {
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
  // The town: the quarter's houses, roofs, planks and ladders join its own.
  town: Town;
};
const tints = {
  warehouse: ["#b9ad97", "#cfbfac", "#a89a86", "#bfa27e"],
  house: ["#cfbfac", "#eae0cc", "#b18573", "#9caeaf", "#c9a66b", "#a89a86"],
};

// The streets running from the wall lane down to each quay, as x ranges.
const northStreets: [number, number][] = [
  [-24, -20],
  [-10, 10],
  [26, 30],
  [58, 62],
  [92, 96],
  [126, 130],
  [153, 167],
  [194, 198],
];
// The back rows come closer to the gate road and the footbridge lane.
const backStreets: [number, number][] = northStreets.map(([a, b]) =>
  a === -10 ? [-5, 5] : a === 153 ? [157, 163] : [a, b],
);
const southStreets: [number, number][] = [
  [-24, -20],
  [-10, 10],
  [28, 32],
  [56, 60],
  [86, 90],
  [124, 128],
  [153, 167],
  [194, 198],
];
// Rows of buildings across the north bank, between the lane under the
// town wall and the quay: the back row, the row across Fish Street, and the
// quay front.
const lane = -134,
  backRow = { z0: -146, z1: lane },
  fishStreet = { z0: -151, z1: -146 },
  midRow = { z0: -162, z1: -151 },
  promenade = 10,
  frontDepth = 12;
const southPromenade = 8,
  southDepth = 11,
  southLane = quarter.south + 5;

export function buildRiverside({ add, paint, town }: Api) {
  let state = 0x7e11a5;
  const random = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const range = ([a, b]: readonly [number, number]) => a + random() * (b - a);
  const pick = <T>(list: readonly T[]) =>
    list[Math.floor(random() * list.length)];
  const mine: Box[] = [];
  const solid = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colour: string,
  ) => {
    const b = add(x, y, z, w, h, d, colour);
    mine.push(b);
    return b;
  };
  // A solid from corner to corner.
  const block = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    colour: string,
  ) =>
    solid(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      (z0 + z1) / 2,
      x1 - x0,
      y1 - y0,
      z1 - z0,
      colour,
    );
  const drawn = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    colour: string,
  ) =>
    paint(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      (z0 + z1) / 2,
      x1 - x0,
      y1 - y0,
      z1 - z0,
      colour,
    );
  // A slab of ground: half a metre thick, so the town's tests and
  // dressing read it as ground, not a fixture, with paving painted on it
  // in pieces no larger than a district chunk.
  // Paving painted on the ground, in pieces no larger than a district
  // chunk.
  const pave = (r: Rect, paving = FLAGS) => {
    for (let x = r.x0; x < r.x1 - 0.01; x += 32)
      for (let z = r.z0; z < r.z1 - 0.01; z += 32)
        drawn(
          x,
          Math.min(r.x1, x + 32),
          0,
          0.006,
          z,
          Math.min(r.z1, z + 32),
          paving,
        );
  };
  // The ground itself: slabs half a metre thick and a hundred metres
  // long, so everything that knows the town's ground (a box that long)
  // takes them for ground too. They run on under the town's own floor and
  // under the raised verge beyond the south wall.
  const ground = (r: Rect) => block(r.x0, r.x1, -0.5, 0, r.z0, r.z1, QUAY);
  // A box over a ramp: its top from (z0, y0) to (z1, y1), `thick` deep,
  // `w` wide about x. Pitched about x, as the town's roof slopes are.
  const ramp = (
    x: number,
    w: number,
    z0: number,
    y0: number,
    z1: number,
    y1: number,
    thick: number,
    colour: string,
    drawnOnly = false,
  ) => {
    if (z1 < z0) [z0, y0, z1, y1] = [z1, y1, z0, y0];
    const run = z1 - z0,
      rise = y1 - y0,
      a = Math.atan2(rise, run),
      length = Math.hypot(run, rise),
      // The box's middle sits half its thickness under the top's middle.
      y = (y0 + y1) / 2 - thick / (2 * Math.cos(a)),
      b = (drawnOnly ? paint : solid)(
        x,
        y,
        (z0 + z1) / 2,
        w,
        thick,
        length,
        colour,
      );
    // A positive pitch rises towards -z.
    b.angle = -a;
    return b;
  };

  // ---- Ground and quays ----
  const { x0, x1, top } = quarter;
  const northMost = Math.max(...runs.map((r) => r.north)),
    southMost = Math.min(...runs.map((r) => r.south));
  const quayWall = 2;
  // The quay walls stand on the dredged bed, four metres down: no taller,
  // so they carry no storey ledges, only the hold at the top.
  const quayFoot = quarter.ground - 4;
  // Each run's ground behind its quay wall, on both banks.
  const reach = 100.5;
  pave(rect(x0, x1, northMost + quayWall, top));
  for (const r of runs) {
    ground(rect(r.x0, r.x1, r.north + quayWall, r.north + quayWall + reach));
    pave(rect(r.x0, r.x1, r.north + quayWall, northMost + quayWall));
    for (const [z0, z1] of [[r.north, r.north + quayWall]]) {
      block(r.x0, r.x1, quayFoot, 0, z0, z1, QUAY);
      drawn(r.x0, r.x1, 0, 0.004, z0, z0 + 0.7, TRIM);
    }
    // The south bank, less the slipway's cut.
    const back = r.south - quayWall - reach - 7;
    for (const s of subtract(
      rect(r.x0, r.x1, back, r.south - quayWall),
      holes[0],
    ))
      ground(s.z1 - s.z0 < reach ? { ...s, z0: s.z1 - reach } : s);
    for (const s of subtract(
      rect(r.x0, r.x1, southMost - quayWall, r.south - quayWall),
      holes[0],
    ))
      pave(s);
    const quay = subtract(
      rect(r.x0, r.x1, r.south - quayWall, r.south),
      boathouse.slip,
    );
    for (const q of quay) {
      block(q.x0, q.x1, quayFoot, 0, q.z0, q.z1, QUAY);
      drawn(q.x0, q.x1, 0, 0.004, q.z1 - 0.7, q.z1, TRIM);
    }
  }
  for (const s of subtract(
    rect(x0, x1, quarter.south, southMost - quayWall),
    holes[0],
  ))
    pave(s);
  // Where one run's quay stands further out than the next, a return wall
  // closes the end of its land against the water.
  for (let i = 0; i + 1 < runs.length; i++) {
    const a = runs[i],
      b = runs[i + 1],
      at = a.x1;
    if (Math.abs(a.north - b.north) > 0.01) {
      const out = a.north < b.north ? a : b,
        back = Math.max(a.north, b.north);
      const xa = out === a ? at - 1.5 : at,
        xb = out === a ? at : at + 1.5;
      block(xa, xb, quayFoot, 0, out.north, back, QUAY);
    }
    if (Math.abs(a.south - b.south) > 0.01) {
      const out = a.south > b.south ? a : b,
        back = Math.min(a.south, b.south);
      const xa = out === a ? at - 1.5 : at,
        xb = out === a ? at : at + 1.5;
      block(xa, xb, quayFoot, 0, back, out.south, QUAY);
    }
  }
  // Mooring posts along the quay edges, clear of the stairs and stages.
  const busyEdge = (x: number, bank: "north" | "south") =>
    bridges.some((b) => Math.abs(x - b.x) < b.half + 2) ||
    jetties.some((j) => j.bank === bank && x > j.x0 - 2 && x < j.x1 + 2) ||
    waterStairs.some(
      (s) =>
        s.bank === bank &&
        (s.dir > 0
          ? x > s.x - 1.5 && x < s.x + 7.5
          : x > s.x - 7.5 && x < s.x + 1.5),
    ) ||
    (bank === "south" &&
      (x > boathouse.x0 - 2 && x < boathouse.x1 + 2
        ? true
        : x > mill.race.x0 - 2 && x < mill.race.x1 + 2)) ||
    x < x0 + 3 ||
    x > x1 - 3;
  for (let x = x0 + 6; x < x1 - 4; x += 13)
    for (const bank of ["north", "south"] as const) {
      if (busyEdge(x, bank)) continue;
      const r = runAt(x),
        z = bank === "north" ? r.north + 0.45 : r.south - 0.45;
      solid(x, 0.4, z, 0.34, 0.8, 0.34, OAK);
      drawn(x - 0.21, x + 0.21, 0.72, 0.86, z - 0.21, z + 0.21, IRON);
    }
  // Water stairs down the quay face, tread by tread into the river.
  for (const s of waterStairs) {
    const r = runAt(s.x),
      { rise, run, out, treads } = stairStep;
    for (let k = 0; k < treads; k++) {
      const t = -(k + 1) * rise,
        u0 = s.x + s.dir * k * run,
        u1 = u0 + s.dir * run,
        xa = Math.min(u0, u1),
        xb = Math.max(u0, u1);
      if (s.bank === "north")
        block(xa, xb, t - 3.9, t, r.north - out, r.north, QUAY);
      else block(xa, xb, t - 3.9, t, r.south, r.south + out, QUAY);
    }
  }
  // Landing stages: a deck of planks on posts, two steps down from the
  // quay, iron rings to tie up to.
  for (const j of jetties) {
    block(j.x0, j.x1, j.y - 0.25, j.y, j.z0, j.z1, DECK);
    const far = j.bank === "north" ? j.z0 : j.z1,
      near = j.bank === "north" ? j.z1 : j.z0;
    for (const x of [j.x0 + 0.15, j.x1 - 0.15])
      for (const z of [
        far + (j.bank === "north" ? 0.15 : -0.15),
        (far + near) / 2,
      ])
        block(x - 0.13, x + 0.13, -7, j.y - 0.25, z - 0.13, z + 0.13, OAK);
    // Posts at the far corners stand proud as mooring posts.
    for (const x of [j.x0 + 0.15, j.x1 - 0.15]) {
      const z = far + (j.bank === "north" ? 0.15 : -0.15);
      block(x - 0.13, x + 0.13, j.y, j.y + 0.7, z - 0.13, z + 0.13, OAK);
    }
    // A step between the quay and the stage, each rise one a walker takes
    // in their stride.
    if (j.bank === "north")
      block(j.x0, j.x1, j.y, -0.28, near - 0.6, near, DECK);
    else block(j.x0, j.x1, j.y, -0.28, near, near + 0.6, DECK);
    for (const x of [j.x0 + 0.05, j.x1 - 0.05])
      drawn(x - 0.05, x + 0.05, j.y - 0.6, j.y, j.z0, j.z1, TIMBER);
  }

  // ---- Bridges ----
  for (const b of bridges) {
    const stone = b.kind === "stone",
      colour = stone ? STONE : DECK,
      thick = stone ? 0.6 : 0.3,
      { north, south, deck, ramp: L } = b;
    const parts = [
      ramp(b.x, 2 * b.half, north + L, 0, north, deck, 0.4, colour),
      block(
        b.x - b.half,
        b.x + b.half,
        deck - thick,
        deck,
        south,
        north,
        colour,
      ),
      ramp(b.x, 2 * b.half, south, deck, south - L, 0, 0.4, colour),
    ];
    for (const p of parts) walkways.add(p);
    // Under the ramps on land: a stone abutment, or timber posts.
    for (const [za, zb] of [
      [north, north + L],
      [south - L, south],
    ])
      for (let z = za; z < zb - 0.01; z += stone ? 1 : 1.8) {
        const y = (deckAt(b.x, Math.min(zb, z + 1)) ?? 0) - 0.4,
          y2 = (deckAt(b.x, z) ?? 0) - 0.4,
          under = Math.min(y, y2);
        if (under <= 0.05) continue;
        if (stone)
          drawn(
            b.x - b.half,
            b.x + b.half,
            0,
            under,
            z,
            Math.min(zb, z + 1),
            STONE,
          );
        else
          for (const s of [-1, 1])
            drawn(
              b.x + s * (b.half - 0.2) - 0.08,
              b.x + s * (b.half - 0.2) + 0.08,
              0,
              under,
              z - 0.08,
              z + 0.08,
              TIMBER,
            );
      }
    // Parapets in stone, handrails in timber.
    const wide = b.half - b.inner;
    for (const s of [-1, 1]) {
      const cx = b.x + s * (b.half - wide / 2);
      if (stone) {
        const h = 1.0;
        block(
          cx - wide / 2,
          cx + wide / 2,
          deck,
          deck + h,
          south,
          north,
          STONE,
        );
        // Over the ramps, pitched with them.
        const up = (z0: number, y0: number, z1: number, y1: number) => {
          const p = ramp(cx, wide, z0, y0 + h, z1, y1 + h, h, STONE);
          return p;
        };
        up(north + L, 0, north, deck);
        up(south, deck, south - L, 0);
        // A coping along the outer edge, clear of where walkers' feet go.
        drawn(
          cx + s * 0.06 - 0.12,
          cx + s * 0.06 + 0.12,
          deck + h,
          deck + h + 0.08,
          south,
          north,
          TRIM,
        );
      } else {
        // Posts and a rail.
        const rail = 0.12;
        const xr0 = b.x + s * b.half - (s > 0 ? rail : 0),
          xr1 = xr0 + rail;
        block(xr0, xr1, deck + 0.85, deck + 1.0, south, north, TIMBER);
        ramp(
          (xr0 + xr1) / 2,
          rail,
          north + L,
          0.85,
          north,
          deck + 0.85,
          0.15,
          TIMBER,
        );
        ramp(
          (xr0 + xr1) / 2,
          rail,
          south,
          deck + 0.85,
          south - L,
          0.85,
          0.15,
          TIMBER,
        );
        // Posts under the rail, drawn only: the rail is what holds a
        // walker back.
        for (let z = south; z <= north + 0.01; z += 1.8)
          drawn(xr0, xr1, deck, deck + 0.85, z - 0.06, z + 0.06, TIMBER);
        for (const [za, zb] of [
          [north, north + L],
          [south - L, south],
        ])
          for (let z = za + 1.5; z < zb - 0.5; z += 1.8) {
            const y = deckAt(b.x, z) ?? 0;
            drawn(xr0, xr1, y, y + 0.85, z - 0.06, z + 0.06, TIMBER);
          }
      }
    }
    if (stone) {
      // Piers on broad cutwater plinths, a ledge just above the water.
      for (const p of b.piers) {
        block(p.x0, p.x1, -8, -4.4, p.z0, p.z1, QUAY);
        block(p.x0, p.x1, -4.4, -0.8, p.z0, p.z1, QUAY);
        block(
          p.x0 + 0.8,
          p.x1 - 0.8,
          -0.8,
          deck - thick,
          p.z0 + 0.3,
          p.z1 - 0.3,
          STONE,
        );
      }
      // The arches: haunches stepped in from the piers and the quays up to
      // the underside of the deck, drawn across the whole width.
      const springs = [
        north,
        ...b.piers.flatMap((p) => [p.z1 - 0.3, p.z0 + 0.3]),
        south,
      ];
      for (let i = 0; i + 1 < springs.length; i += 2) {
        const za = springs[i],
          zb = springs[i + 1],
          span = za - zb,
          rad = span / 2,
          crown = deck - thick - 0.15,
          spring = crown - rad,
          n = 12;
        for (let k = 0; k < n; k++) {
          const y0 = spring + (rad * k) / n,
            y1 = spring + (rad * (k + 1)) / n,
            off = rad - Math.sqrt(Math.max(0, rad * rad - (y0 - spring) ** 2)),
            reach = Math.max(off, 0.05);
          drawn(b.x - b.half, b.x + b.half, y0, y1, za - reach, za, STONE);
          drawn(b.x - b.half, b.x + b.half, y0, y1, zb, zb + reach, STONE);
        }
        drawn(b.x - b.half, b.x + b.half, crown, deck - thick, zb, za, STONE);
        // Arch rings on both faces.
        for (const s of [-1, 1])
          for (let k = 0; k < 12; k++) {
            const a0 = (Math.PI * k) / 12,
              a1 = (Math.PI * (k + 1)) / 12,
              mid = (za + zb) / 2,
              z0 = mid - Math.cos(a0) * rad,
              z1 = mid - Math.cos(a1) * rad,
              y = spring + Math.min(Math.sin(a0), Math.sin(a1)) * rad;
            drawn(
              b.x + s * b.half - 0.05,
              b.x + s * b.half + 0.05,
              y - 0.25,
              y + 0.05,
              Math.min(z0, z1),
              Math.max(z0, z1),
              TRIM,
            );
          }
      }
    } else {
      // Trestles: posts down to the bed, braced across.
      for (const p of b.piers)
        block(p.x0, p.x1, -7, deck - thick, p.z0, p.z1, TIMBER);
      for (const z of new Set(b.piers.map((p) => (p.z0 + p.z1) / 2))) {
        drawn(
          b.x - b.half,
          b.x + b.half,
          deck - thick - 0.2,
          deck - thick,
          z - 0.1,
          z + 0.1,
          TIMBER,
        );
        drawn(
          b.x - b.half,
          b.x + b.half,
          -1.2,
          -1.0,
          z - 0.08,
          z + 0.08,
          TIMBER,
        );
      }
    }
  }

  // ---- Buildings ----
  const houses: House[] = [];
  const quarterKind: Quarter = "crafts";
  const nearWall = (xa: number, xb: number, za: number, zb: number) =>
    xa < x0 + 12 ||
    xb > x1 - 12 ||
    za < quarter.south + 12 ||
    (xb > 124 && zb > top - 12);
  // A house: a box from the ground, with the town's tests for a front the
  // kit can dress (src/facades.ts) and a roof added below.
  const house = (
    xa: number,
    xb: number,
    za: number,
    zb: number,
    h: number,
    colour: string,
    along: "x" | "z",
    pitched: boolean,
  ) => {
    if (Math.min(xb - xa, zb - za) < 4) return;
    if (nearWall(xa, xb, za, zb)) h = Math.min(h, 9);
    const b = block(xa, xb, 0, h, za, zb, colour);
    const hs: House = { box: b, quarter: quarterKind, along, pitched };
    houses.push(hs);
    return hs;
  };
  type Style = {
    front: [number, number];
    heights: number[];
    pitch: number;
    tints: string[];
    passage: number;
  };
  const warehouse: Style = {
    front: [11, 15],
    heights: [9, 12, 12],
    pitch: 0.15,
    tints: tints.warehouse,
    passage: 0.25,
  };
  const cottage: Style = {
    front: [4.6, 6.8],
    heights: [6, 6, 9],
    pitch: 0.6,
    tints: tints.house,
    passage: 0.18,
  };
  const townHouse: Style = {
    front: [5.5, 8.5],
    heights: [6, 9, 9, 12],
    pitch: 0.45,
    tints: tints.house,
    passage: 0.15,
  };
  // A terrace from xa to xb between za and zb: frontages from the style,
  // stretched to fill, with now and then a passage through. Fronts on the
  // street side (`facing` +1 high z, -1 low z) are set back a little.
  const terrace = (
    xa: number,
    xb: number,
    za: number,
    zb: number,
    s: Style,
    facing: 1 | -1,
  ) => {
    const len = xb - xa;
    if (len < s.front[0] * 0.8) return;
    const parts: number[] = [];
    let sum = 0;
    while (sum < len) {
      const f =
        parts.length && random() < s.passage
          ? -range([2, 2.6])
          : range(s.front);
      parts.push(f);
      sum += Math.abs(f);
    }
    // Stretch rather than squeeze: the last frontage goes if it overshoots
    // by more than half of itself, or is a passage.
    while (
      parts.length > 1 &&
      (parts.at(-1)! < 0 || sum - len > Math.abs(parts.at(-1)!) / 2)
    )
      sum -= Math.abs(parts.pop()!);
    const fixed = parts.filter((f) => f < 0).reduce((a, f) => a - f, 0),
      total = parts.filter((f) => f > 0).reduce((a, f) => a + f, 0),
      k = (len - fixed) / total;
    if (k <= 0) return;
    let u = xa;
    for (const f of parts) {
      const size = f < 0 ? -f : f * k;
      if (f > 0) {
        const back = random() * 0.6;
        house(
          u,
          u + size,
          facing < 0 ? za + back : za,
          facing > 0 ? zb - back : zb,
          pick(s.heights),
          pick(s.tints),
          "x",
          random() < s.pitch,
        );
      }
      u += size;
    }
  };
  // The segments of a row between the streets running down to the quay.
  const segments = (streets: [number, number][], from: number, to: number) => {
    const out: [number, number][] = [];
    let at = from;
    for (const [a, b] of [...streets].sort((p, q) => p[0] - q[0])) {
      if (a > at + 0.01) out.push([at, Math.min(a, to)]);
      at = Math.max(at, b);
    }
    if (to > at + 0.01) out.push([at, to]);
    return out.filter(([a, b]) => b - a >= 4);
  };
  const xFrom = x0 + 4,
    xTo = x1 - 4;
  // The back row under the town wall and the row across Fish Street.
  const market = [-20, -5];
  for (const [a, b] of segments(backStreets, xFrom, xTo)) {
    terrace(
      a,
      b,
      backRow.z0,
      backRow.z1,
      a > 60 && a < 130 ? townHouse : cottage,
      -1,
    );
    if (a === market[0]) continue;
    terrace(
      a,
      b,
      midRow.z0,
      midRow.z1,
      a < 20 ? cottage : a < 100 ? warehouse : townHouse,
      1,
    );
  }
  // The quay front: warehouses and houses facing the river, and the
  // tavern and the toll house either side of the bridge square.
  for (const [a, b] of segments(northStreets, xFrom, xTo)) {
    const front = faces(a, b, "north").out + promenade;
    if (a === 10) {
      // The tavern on the square's east side, a house beside it.
      house(10.5, 22, front, front + frontDepth, 9, "#c9a66b", "x", true);
      house(22, b, front, front + frontDepth, 9, pick(tints.house), "x", false);
      continue;
    }
    if (b === -10) {
      // The toll house by the bridge, with a flat roof to watch it from.
      house(-19.5, -12.5, front, front + 9, 9, STONE, "x", false);
      continue;
    }
    terrace(
      a,
      b,
      front,
      front + frontDepth,
      a > 25 && a < 130 ? warehouse : townHouse,
      -1,
    );
  }
  // The south bank: a row behind the quay, cottages under the south wall,
  // the chapel by the bridge, the boathouse and the mill on the water.
  const southSkip: [number, number][] = [
    ...southStreets,
    [boathouse.x0 - 3, boathouse.x1 + 3],
    [mill.race.x0 - 4, mill.race.x1 + 4],
  ];
  for (const [a, b] of segments(southSkip, xFrom, xTo)) {
    const front = faces(a, b, "south").out - southPromenade,
      back = front - southDepth;
    if (a === 10) {
      // The bridge chapel: stone, tall, a pitched roof.
      house(10.5, 20.5, back, front, 12, STONE, "z", true);
      terrace(20.5, b, back, front, cottage, 1);
    } else terrace(a, b, back, front, a > 130 ? warehouse : cottage, 1);
    const under = Math.min(back - 5, southLane + 10);
    if (under - southLane >= 6) terrace(a, b, southLane, under, cottage, 1);
  }
  // The mill house on the quay, its wheel in the race before it.
  house(
    mill.race.x0 - 1,
    mill.race.x1 + 1,
    millAt.south - quayWall - 10,
    millAt.south - quayWall,
    9,
    STONE,
    "x",
    true,
  );
  // The race: a pier out in the river, sluice boards at either end.
  const race = mill.race;
  // The pier stands just clear of the water, so the wheel shows over it.
  block(race.x0, race.x1, -4, river.level + 0.5, race.z1 - 0.7, race.z1, QUAY);
  for (const x of [race.x0, race.x1 - 0.3])
    block(x, x + 0.3, -4, river.level + 0.4, race.z0, race.z1 - 0.7, TIMBER);
  // The axle through the house wall to the wheel.
  drawn(
    mill.x - 0.12,
    mill.x + 0.12,
    mill.y - 0.12,
    mill.y + 0.12,
    millAt.south - quayWall - 0.2,
    race.z1 - 0.7,
    OAK,
  );
  // The boathouse: three walls and a roof, open to the river, with a
  // slipway into the water.
  {
    const { x0: a, x1: b, front, back } = boathouse,
      // Walls as thick as the roof's gutter walk is deep, so a climber
      // stands on top of them under the eaves.
      t = 1,
      // Low enough to vault on to, so no climb inside runs into the roof.
      h = 4;
    block(a, a + t, 0, h, back, front - quayWall, STONE);
    block(b - t, b, 0, h, back, front - quayWall, STONE);
    block(a, b, 0, h, back, back + t, STONE);
    // Posts at the open front, under the roof.
    for (const x of [a, b - t])
      block(x, x + t, 0, h, front - quayWall, front, STONE);
    roof({ x0: a, x1: b, z0: back, z1: front }, h, "z", STONE);
    // The slipway, from the floor inside down under the water.
    ramp(
      (boathouse.slip.x0 + boathouse.slip.x1) / 2,
      boathouse.slip.x1 - boathouse.slip.x0,
      boathouse.slip.z0,
      0,
      boathouse.slip.z1,
      river.level - 1.9,
      0.5,
      DECK,
    );
  }
  // Stalls on the quay by the bridge: the fish market.
  // Yards between the middle row and the quay front: lean-to sheds
  // against the backs, stacked timber and crates to hide behind or climb,
  // a rope walk, and the fish market by the gate road.
  for (const [a, b] of segments(backStreets, xFrom, xTo)) {
    if (a === market[0]) {
      for (const [i, x] of [-17.2, -12.5, -7.8].entries())
        for (const [j, z] of [-158, -166].entries())
          stall(x, z, [CANVAS, "#2c4a73", "#8e2a22"][(i + j) % 3]);
      continue;
    }
    const yard = faces(a, b, "north").out + promenade + frontDepth;
    if (midRow.z0 - yard < 6) continue;
    if (a >= 130 && b <= 157) {
      block(a + 1, b - 1, 0, 3.4, midRow.z0 - 8, midRow.z0 - 4.5, TIMBER);
      continue;
    }
    for (let u = a + 0.5; u < b - 3.5; u += 3 + random() * 4) {
      const w = 3.2 + random() * 2;
      if (u + w > b - 0.5) break;
      if (random() < 0.55)
        block(u, u + w, 0, 2.6, midRow.z0 - 2.4, midRow.z0, TIMBER);
      else if (random() < 0.6) {
        const z = yard + 1.2 + random() * 2;
        block(u, u + 1.2, 0, 1.1, z, z + 1.2, OAK);
        if (random() < 0.6) block(u + 1.3, u + 2.5, 0, 1.1, z, z + 1.2, OAK);
        if (random() < 0.5) block(u + 0.4, u + 1.6, 1.1, 2.2, z, z + 1.2, OAK);
      }
      u += w;
    }
  }
  function stall(x: number, z: number, cloth: string) {
    for (const s of [-1, 1])
      paint(x + s * 1.65, 1.35, z, 0.16, 2.7, 0.16, TIMBER);
    solid(x, 2.72, z, 4, 0.18, 3.2, cloth);
    solid(x, 0.47, z, 3.3, 0.94, 1.28, "#cfbfac");
    for (let i = -1; i <= 1; i++)
      drawn(
        x + i - 0.42,
        x + i + 0.42,
        0.94,
        1.1,
        z - 0.38,
        z + 0.38,
        ["#9caeaf", "#b9c4c8", "#8a9aa0"][i + 1],
      );
  }
  {
    const z = faces(-40, -10, "north").out + promenade - 5.5;
    for (const [i, x] of [-36.5, -31, -25.5].entries())
      stall(x, z, [CANVAS, "#2c4a73", "#8e2a22"][i]);
  }

  // Roofs: pitched in the town's way (slopes, a ridge beam, stepped
  // gables, a chimney), flat ones joined by planks.
  function roof(
    r: Rect,
    top: number,
    along: "x" | "z",
    gable: string,
    chimney = false,
  ) {
    const w = r.x1 - r.x0,
      d = r.z1 - r.z0,
      cx = (r.x0 + r.x1) / 2,
      cz = (r.z0 + r.z1) / 2,
      span = (along === "x" ? d : w) / 2 - gutter,
      length = along === "x" ? w : d,
      rise = span * Math.tan(pitch),
      y = top + rise / 2 - slab / (2 * Math.cos(pitch));
    for (const s of [-1, 1]) {
      const off = (s * span) / 2;
      const p = solid(
        along === "x" ? cx : cx + off,
        y,
        along === "x" ? cz + off : cz,
        length,
        slab,
        span / Math.cos(pitch),
        TILE,
      );
      p.angle = s < 0 ? -pitch : pitch;
      if (along === "z") p.cross = true;
    }
    const ridge = solid(
      cx,
      top + rise + 0.03,
      cz,
      along === "x" ? length : 0.32,
      0.16,
      along === "x" ? 0.32 : length,
      RIDGE,
    );
    ridge.feature = "beam";
    const n = Math.max(3, Math.ceil(rise / 0.25));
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
    if (chimney && rise <= 3) {
      const end = random() < 0.5 ? -1 : 1,
        h = rise + 0.9;
      solid(
        along === "x" ? cx + end * (w / 2 - 0.9) : cx,
        top + h / 2,
        along === "x" ? cz : cz + end * (d / 2 - 0.9),
        0.75,
        h,
        0.75,
        CHIMNEY,
      );
    }
  }
  const roofs: Town["roofs"] = [];
  for (const hs of houses) {
    const b = hs.box,
      t = b.y + b.h / 2;
    if (!hs.pitched) {
      roofs.push({ x: b.x, z: b.z, w: b.w, d: b.d, y: t });
      continue;
    }
    roof(
      rect(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2),
      t,
      hs.along,
      random() < 0.5 ? TIMBER : b.colour,
      random() < 0.7,
    );
  }
  // Planks across the alleys and Fish Street between flat roofs a storey
  // apart at most, resting on the lower roof.
  const links: Town["links"] = [];
  const flat = houses.filter((h) => !h.pitched);
  const foot = (b: Box) =>
    rect(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  const footprints = houses.map((h) => foot(h.box));
  for (const [i, A] of flat.entries())
    for (const B of flat.slice(i + 1)) {
      const a = foot(A.box),
        b = foot(B.box),
        ha = A.box.h,
        hb = B.box.h;
      if (Math.abs(ha - hb) > 3.01) continue;
      for (const axis of ["x", "z"] as const) {
        const [lo, hi] =
          axis === "x"
            ? [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)]
            : [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)];
        if (hi - lo < 1.4) continue;
        const [first, second, P, Q] = (
          axis === "x" ? a.x1 <= b.x0 : a.z1 <= b.z0
        )
          ? [a, b, ha, hb]
          : [b, a, hb, ha];
        const from = axis === "x" ? first.x1 : first.z1,
          to = axis === "x" ? second.x0 : second.z0,
          gap = to - from;
        if (gap < 1.6 || gap > 5.2) continue;
        const between =
          axis === "x" ? rect(from, to, lo, hi) : rect(lo, hi, from, to);
        if (
          footprints.some(
            (f) =>
              f.x0 < between.x1 - 0.01 &&
              f.x1 > between.x0 + 0.01 &&
              f.z0 < between.z1 - 0.01 &&
              f.z1 > between.z0 + 0.01,
          )
        )
          continue;
        if (random() > 0.6) continue;
        const y = Math.min(P, Q),
          mid = lo + (hi - lo) * (0.3 + random() * 0.4),
          s = from - (P <= Q ? 0.6 : 0),
          e = to + (Q <= P ? 0.6 : 0),
          c = (s + e) / 2;
        const plank =
          axis === "x"
            ? solid(c, y + 0.06, mid, e - s, 0.12, 0.5, DECK)
            : solid(mid, y + 0.06, c, 0.5, 0.12, e - s, DECK);
        plank.feature = "beam";
        const end = (at: number, yy: number) =>
          axis === "x" ? { x: at, y: yy, z: mid } : { x: mid, y: yy, z: at };
        links.push({
          kind: "plank",
          a: end(from - 0.6, P),
          b: end(to + 0.6, Q),
        });
      }
    }
  // Ladders against plain wall on a few flat-roofed houses, as the town's
  // are placed (src/town.ts): no door, window or shutter behind them, open
  // ground at the foot, on the quarter's ground, and a clear roof landing.
  const ladders: Town["ladders"] = [];
  const clearOf = (r: Rect, y0: number, y1: number, except?: Box) =>
    !mine.some((o) => {
      if (o === except) return false;
      const ext = o.cross ? { w: o.d, d: o.w } : { w: o.w, d: o.d },
        c = Math.abs(Math.cos(o.angle)),
        sn = Math.abs(Math.sin(o.angle)),
        hy = (o.h / 2) * c + (ext.d / 2) * sn;
      return (
        o.x - ext.w / 2 < r.x1 &&
        o.x + ext.w / 2 > r.x0 &&
        o.z - ext.d / 2 < r.z1 &&
        o.z + ext.d / 2 > r.z0 &&
        o.y - hy < y1 &&
        o.y + hy > y0
      );
    });
  const neighbours = (b: Box) =>
    mine.filter(
      (o) => o !== b && Math.abs(o.x - b.x) < 24 && Math.abs(o.z - b.z) < 24,
    );
  for (const hs of [...flat].sort(
    (p, q) => q.box.h - p.box.h || p.box.x - q.box.x,
  )) {
    if (ladders.length >= 6) break;
    const b = hs.box,
      t = b.y + b.h / 2;
    if (t < 6) continue;
    const front = doorAt(b, neighbours(b))?.face;
    for (const bay of plainBays(b)) {
      const f = bay.face,
        s = f.sign,
        at = f.centre + bay.u;
      if (front && front.axis === f.axis && front.sign === f.sign) continue;
      const stand = f.plane + s * ladderShape.stand;
      const l =
        f.axis === "x"
          ? { x: stand, z: at, base: 0, top: t, nx: -s, nz: 0 }
          : { x: at, z: stand, base: 0, top: t, nx: 0, nz: -s };
      if (
        [...ladders, ...town.ladders].some(
          (o) => Math.hypot(o.x - l.x, o.z - l.z) < 14,
        )
      )
        continue;
      // Room in front, from the ground up, on the quarter's ground.
      const out = (d: number) => ({
        x: l.x - l.nx * d,
        z: l.z - l.nz * d,
      });
      const across = { x: l.nz, z: -l.nx };
      const span = (d0: number, d1: number, half: number) => {
        const pts = [d0, d1].flatMap((d) =>
          [-half, half].map((a) => ({
            x: l.x + l.nx * d + across.x * a,
            z: l.z + l.nz * d + across.z * a,
          })),
        );
        return rect(
          Math.min(...pts.map((p) => p.x)),
          Math.max(...pts.map((p) => p.x)),
          Math.min(...pts.map((p) => p.z)),
          Math.max(...pts.map((p) => p.z)),
        );
      };
      const foot0 = out(1.8);
      if (!onLand(foot0.x, foot0.z, 1) || !onLand(l.x, l.z, 1)) continue;
      if (!clearOf(span(-2.2, ladderShape.stand - 0.02, 0.8), 0.05, t - 0.1))
        continue;
      if (
        !clearOf(
          span(ladderShape.stand + 0.01, ladderShape.landing + 0.6, 0.6),
          t + 0.01,
          t + 1.9,
          b,
        )
      )
        continue;
      ladders.push(l);
      links.push({
        kind: "ladder",
        a: { x: l.x, y: 0, z: l.z },
        b: {
          x: l.x + l.nx * ladderShape.landing,
          y: t,
          z: l.z + l.nz * ladderShape.landing,
        },
      });
      break;
    }
  }
  town.houses.push(...houses);
  town.roofs.push(...roofs);
  town.links.push(...links);
  town.ladders.push(...ladders);
  // Cobbles on the streets down to the quays, the lane under the wall
  // and Fish Street.
  const cobble = (r: Rect) => {
    for (let x = r.x0; x < r.x1 - 0.01; x += 32)
      for (let z = r.z0; z < r.z1 - 0.01; z += 32)
        drawn(
          x,
          Math.min(r.x1, x + 32),
          0.006,
          0.012,
          z,
          Math.min(r.z1, z + 32),
          COBBLES,
        );
  };
  cobble(rect(xFrom, xTo, lane, top));
  cobble(rect(xFrom, xTo, fishStreet.z0, fishStreet.z1));
  cobble(rect(-3.5, 3.5, northMost + quayWall + bridges[0].ramp, top));
  cobble(
    rect(-3.5, 3.5, quarter.south, southMost - quayWall - bridges[0].ramp),
  );
  cobble(rect(xFrom, xTo, southLane - 5, southLane));
  return { houses, boxes: mine, roofs, links, ladders };
}
