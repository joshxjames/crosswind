import { beyond, heightAt, trunkAt } from "./nature";
import { quarter } from "./riverside";
import { edge } from "./realm";

// The ground of the open country as something to stand on. The hills are
// one smooth function (heightAt in src/nature.ts), but they are drawn as
// triangles over a lattice (src/countryVisuals.ts), so everything that walks,
// rides, falls or flies there asks this for the height of those same
// triangles: feet then rest exactly on what is seen.
//
// Inside a town the ground is one of its solids, so this has nothing to say
// there. In the riverside quarter, where the quays drop sheer into the river
// between two points of the lattice, it gives the true height instead.

// Metres between the points of the lattice, and points along a tile's side.
export const cell = 4,
  tileCells = 32;
const span = tileCells * cell,
  row = tileCells + 1;
const tiles = new Map<number, Float32Array>();
function tileOf(a: number, b: number) {
  const k = (a + 512) * 1024 + b + 512;
  let t = tiles.get(k);
  if (t) return t;
  t = new Float32Array(row * row);
  for (let j = 0; j < row; j++)
    for (let i = 0; i < row; i++)
      t[j * row + i] = heightAt(a * span + i * cell, b * span + j * cell);
  tiles.set(k, t);
  return t;
}
// The height at a point of the lattice, by its indices.
export function node(i: number, j: number) {
  const a = Math.floor(i / tileCells),
    b = Math.floor(j / tileCells);
  return tileOf(a, b)[(j - b * tileCells) * row + i - a * tileCells];
}
export const sheer = (x: number, z: number) =>
  x > quarter.x0 - 30 &&
  x < quarter.x1 + 30 &&
  z > quarter.south - 8 &&
  z < quarter.top + 2;
// The lattice's own height and slope anywhere. Each square is cut from its
// low corner (x and z least) to its high one, as the drawn one is.
export function lattice(x: number, z: number) {
  const u = x / cell,
    v = z / cell,
    i = Math.floor(u),
    j = Math.floor(v),
    a = Math.floor(i / tileCells),
    b = Math.floor(j / tileCells),
    t = tileOf(a, b),
    at = (j - b * tileCells) * row + i - a * tileCells,
    fu = u - i,
    fv = v - j,
    h00 = t[at],
    h11 = t[at + row + 1];
  if (fu >= fv) {
    const h10 = t[at + 1];
    return {
      h: h00 + (h10 - h00) * fu + (h11 - h10) * fv,
      gx: (h10 - h00) / cell,
      gz: (h11 - h10) / cell,
    };
  }
  const h01 = t[at + row];
  return {
    h: h00 + (h01 - h00) * fv + (h11 - h01) * fu,
    gx: (h11 - h01) / cell,
    gz: (h01 - h00) / cell,
  };
}
// The ground outside the towns, or -Infinity inside one.
export function terrainAt(x: number, z: number) {
  // Crosswind's streets, where it is asked most, by everyone every tick.
  if (x > -128 && x < 128 && z > -128 && z < 128) return -Infinity;
  if (beyond(x, z) <= 0) return -Infinity;
  return sheer(x, z) ? heightAt(x, z) : lattice(x, z).h;
}
// Its rise per metre along x and z, level in a town or on the quays.
export function terrainSlope(x: number, z: number) {
  if (beyond(x, z) <= 0 || sheer(x, z)) return { x: 0, z: 0 };
  const l = lattice(x, z);
  return { x: l.gx, z: l.gz };
}
// The floor whatever is there: the terrain, or a town's street at 0.
export const groundAt = (x: number, z: number) =>
  Math.max(terrainAt(x, z), beyond(x, z) <= 0 ? 0 : -Infinity);

// Steeper than this is a crag, not a hill: nobody walks up it, and whoever
// stands on it slides off.
export const steepest = 1.15;

// The lie of the land as an obstacle to a body going from (x0, z0) to
// (x1, z1) with its feet at `y`: a trunk, the edge of the world, or ground
// too steep to climb. The step up onto a quay or a town's paving is as high
// as any kerb.
export function barred(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  r: number,
) {
  if (
    (x1 < edge.x0 && x1 < x0) ||
    (x1 > edge.x1 && x1 > x0) ||
    (z1 < edge.z0 && z1 < z0) ||
    (z1 > edge.z1 && z1 > z0)
  )
    return "edge" as const;
  const h = terrainAt(x1, z1);
  if (h === -Infinity) return;
  if (h > y + 0.001) {
    const run = Math.hypot(x1 - x0, z1 - z0),
      rise = h - Math.max(y, terrainAt(x0, z0));
    if (h - y > 0.45 || (rise > run * steepest + 0.01 && h - y > 0.29))
      return "steep" as const;
    // A crag climbed in small steps is still a crag.
    const s = terrainSlope(x1, z1);
    if (rise > 0 && Math.hypot(s.x, s.z) > steepest) return "steep" as const;
  }
  const t = trunkAt(x1, z1, r);
  if (
    t &&
    y < t.y + 5 &&
    Math.hypot(x1 - t.x, z1 - t.z) < Math.hypot(x0 - t.x, z0 - t.z)
  )
    return "trunk" as const;
  return;
}
// Where an arrow or a blast's edge flying from one point to another meets
// the ground, 0..1 along the way, or nothing.
export function strike(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
) {
  const under = (t: number) =>
    a.y + (b.y - a.y) * t <
    terrainAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
  if (beyond(a.x, a.z) < -90 && beyond(b.x, b.z) < 0) return;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
  if (under(0)) return;
  for (let i = 1; i <= n; i++) {
    if (!under(i / n)) continue;
    let lo = (i - 1) / n,
      hi = i / n;
    for (let k = 0; k < 10; k++) {
      const mid = (lo + hi) / 2;
      if (under(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }
  return;
}
