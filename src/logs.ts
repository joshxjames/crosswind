import {
  hash,
  landAt,
  trailDistance,
  treeNear,
  treeSpan,
  woodAt,
} from "./nature";
import { lattice } from "./lattice";

// Trees that have come down and lie where they fell, and the stumps of those
// that were felled. Pure arithmetic: src/treeModels.ts has their shapes and
// src/countryVisuals.ts draws them. A log is as solid as a boulder
// (src/rocks.ts asks here): jumped onto, walked along, ridden round.

export type Log = {
  x: number;
  y: number;
  z: number;
  // Half its length, its girth, and which way it lies.
  half: number;
  r: number;
  turn: number;
  kind: "log" | "stump";
  shape: number;
  rank: number;
  // Along it, for whoever asks how high it is.
  ax: number;
  az: number;
};
// One to a square of this lattice at most.
const step = 13,
  tile = treeSpan;
// The model's own half length and girth.
export const logModel = { half: 3, r: 0.3, stump: 0.42, tall: 0.62 };
function logIn(i: number, j: number): Log | undefined {
  const roll = (n: number) => hash(i, j, 600 + n);
  if (roll(0) > 0.62) return;
  const x = (i + 0.5 + (roll(1) - 0.5) * 0.7) * step,
    z = (j + 0.5 + (roll(2) - 0.5) * 0.7) * step,
    { h, gx, gz } = lattice(x, z),
    slope = Math.hypot(gx, gz),
    land = landAt(x, z, h, slope);
  if (woodAt(x, z, land.forest) < 0.55 || slope > 0.6) return;
  if (roll(3) < 0.42) {
    if (trailDistance(x, z) < 1.4 || treeNear(x, z, 0.8)) return;
    const s = 0.75 + roll(4) * 0.55;
    return {
      x,
      y: h - 0.06,
      z,
      half: 0,
      r: logModel.stump * s,
      turn: roll(5) * Math.PI * 2,
      kind: "stump",
      shape: 0,
      rank: roll(6),
      ax: 0,
      az: 0,
    };
  }
  // Across the slope, where it came to rest, or any way on the level.
  const turn =
      slope > 0.12
        ? Math.atan2(gz, -gx) + (roll(5) - 0.5) * 0.4 + (roll(7) < 0.5 ? Math.PI : 0)
        : roll(5) * Math.PI * 2,
    half = 1.7 + roll(4) * 1.9,
    r = 0.17 + 0.17 * roll(8),
    // The model lies along its own z.
    ax = Math.sin(turn),
    az = Math.cos(turn);
  let low = Infinity,
    high = -Infinity;
  for (let k = -1; k <= 1; k += 0.5) {
    const px = x + ax * half * k,
      pz = z + az * half * k;
    if (trailDistance(px, pz) < 1.3 || treeNear(px, pz, r)) return;
    const g = lattice(px, pz).h;
    low = Math.min(low, g);
    high = Math.max(high, g);
  }
  // Not bridging a dip, nor half buried in a rise.
  if (high - low > r * 1.1) return;
  return {
    x,
    y: (low + high) / 2 + r * 0.72,
    z,
    half,
    r,
    turn,
    kind: "log",
    shape: Math.floor(roll(9) * 2),
    rank: roll(6),
    ax,
    az,
  };
}
const tiles = new Map<number, Log[]>();
export function logsOf(a: number, b: number) {
  const k = (a + 512) * 1024 + b + 512;
  let list = tiles.get(k);
  if (list) return list;
  tiles.set(k, (list = []));
  for (let i = Math.ceil((a * tile) / step - 0.5); (i + 0.5) * step < (a + 1) * tile; i++)
    for (let j = Math.ceil((b * tile) / step - 0.5); (j + 0.5) * step < (b + 1) * tile; j++) {
      const l = logIn(i, j);
      if (l) list.push(l);
    }
  return list;
}
// Those in the way, by squares a few metres wide.
const square = 8,
  squares = new Map<number, Log[]>(),
  none: Log[] = [];
export function logsNear(x: number, z: number) {
  const i = Math.floor(x / square),
    j = Math.floor(z / square),
    k = (i + 1024) * 4096 + j + 2048;
  let list = squares.get(k);
  if (list) return list;
  list = [];
  const pad = 4.2,
    x0 = i * square,
    z0 = j * square;
  for (let a = Math.floor((x0 - pad) / tile); a <= (x0 + square + pad) / tile; a++)
    for (let b = Math.floor((z0 - pad) / tile); b <= (z0 + square + pad) / tile; b++)
      for (const l of logsOf(a, b)) {
        const w = Math.abs(l.ax) * l.half + l.r + 0.1,
          d = Math.abs(l.az) * l.half + l.r + 0.1;
        if (l.x + w > x0 && l.x - w < x0 + square && l.z + d > z0 && l.z - d < z0 + square)
          list.push(l);
      }
  squares.set(k, (list = list.length ? list : none));
  return list;
}
// How high a log or a stump stands over a point, or -Infinity past its sides.
export function logTop(x: number, z: number) {
  let best = -Infinity;
  for (const l of logsNear(x, z)) {
    const dx = x - l.x,
      dz = z - l.z;
    if (l.kind === "stump") {
      if (Math.hypot(dx, dz) < l.r * 0.95)
        best = Math.max(best, l.y + (l.r / logModel.stump) * logModel.tall);
      continue;
    }
    const along = dx * l.ax + dz * l.az,
      off = Math.abs(dx * l.az - dz * l.ax);
    if (Math.abs(along) < l.half && off < l.r)
      best = Math.max(best, l.y + Math.sqrt(l.r * l.r - off * off));
  }
  return best;
}
