import { beyond, heightAt, trunkAt } from "./nature";
import { lattice, sheer } from "./lattice";
import { edge } from "./realm";
import { rockAhead, rockSlope, rockTop } from "./rocks";

export { cell, lattice, node, sheer, tileCells } from "./lattice";

// The ground of the open country as something to stand on. The hills are
// one smooth function (heightAt in src/nature.ts), but they are drawn as
// triangles over a lattice (src/countryVisuals.ts), so everything that walks,
// rides, falls or flies there asks this for the height of those same
// triangles: feet then rest exactly on what is seen.
//
// Inside a town the ground is one of its solids, so this has nothing to say
// there. In the riverside quarter, where the quays drop sheer into the river
// between two points of the lattice, it gives the true height instead.

// The ground outside the towns, or -Infinity inside one.
export function terrainAt(x: number, z: number) {
  // Crosswind's streets, where it is asked most, by everyone every tick.
  if (x > -128 && x < 128 && z > -128 && z < 128) return -Infinity;
  if (beyond(x, z) <= 0) return -Infinity;
  if (sheer(x, z)) return heightAt(x, z);
  // A boulder is ground too, as far as anyone can get up on it.
  return Math.max(lattice(x, z).h, rockTop(x, z));
}
// Its rise per metre along x and z, level in a town or on the quays.
export function terrainSlope(x: number, z: number) {
  if (beyond(x, z) <= 0 || sheer(x, z)) return { x: 0, z: 0 };
  const l = lattice(x, z);
  if (rockTop(x, z) > l.h) return rockSlope(x, z);
  return { x: l.gx, z: l.gz };
}
// The floor whatever is there: the terrain, or a town's street at 0.
export const groundAt = (x: number, z: number) =>
  Math.max(terrainAt(x, z), beyond(x, z) <= 0 ? 0 : -Infinity);

// Steeper than this is a crag, not a hill: nobody walks up it, and whoever
// stands on it slides off.
export const steepest = 1.15;

// The lie of the land as an obstacle to a body going from (x0, z0) to
// (x1, z1) with its feet at `y`: a trunk, a boulder, the edge of the world, or ground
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
  // The side of a rock, met by the body and not by its middle.
  if (rockAhead(x0, z0, x1, z1, r) > y + 0.45) return "rock" as const;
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

// Where an arrow flying from one point to another meets the trunk of a tree
// outside the towns, 0..1 along the way, or nothing. For the short way it
// goes in a tick: only the tree nearest the middle of it is looked at.
export function strikeTrunk(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    run = dx * dx + dz * dz;
  if (run < 1e-8) return;
  const t = trunkAt((a.x + b.x) / 2, (a.z + b.z) / 2, Math.sqrt(run) / 2);
  if (!t) return;
  const ox = a.x - t.x,
    oz = a.z - t.z,
    along = (ox * dx + oz * dz) / run,
    off = along * along - (ox * ox + oz * oz - t.r * t.r) / run;
  // Loosed from against the bark, it is let by.
  if (off <= 0 || ox * ox + oz * oz <= t.r * t.r) return;
  const k = -along - Math.sqrt(off);
  if (k < 0 || k > 1 || a.y + (b.y - a.y) * k > t.y + 5) return;
  return k;
}
