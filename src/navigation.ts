import type { Point } from "./controller";
import { solids, type Box } from "./world";
import { shifting } from "./props";
import { movers } from "./rides";

// Boxes that move: the vault gate, the pushable crates and the platforms.
// Their clearance is tested live like built pieces, never cached.
const moving = new Set<Box>([...shifting, ...movers.map((m) => m.box)]);
const live = (b: Box) => b.built || moving.has(b);

export type Node = Point & { link?: "Vault" | "Stairs" };
const key = (x: number, z: number) => x * 512 + z;
const eastRoof = (x: number, z: number) =>
  x >= 7 && x <= 11 && z >= 3 && z <= 11;
function cell(x: number, z: number): Node {
  const stairs = x === 9 && z >= -3 && z <= 2;
  return {
    x,
    z,
    y: eastRoof(x, z) ? 4 : stairs ? ((z + 3.5) * 2) / 3 : 0,
    link: stairs ? "Stairs" : undefined,
  };
}
function overlaps(a: Node, b: Node, o: Box) {
  const w = o.cross ? o.d : o.w,
    d = o.cross ? o.w : o.d;
  const h = o.h + Math.abs(Math.sin(o.angle)) * o.d;
  return (
    Math.min(a.y, b.y) < o.y + h / 2 - 0.01 &&
    Math.max(a.y, b.y) + 1.78 > o.y - h / 2 &&
    Math.min(a.x, b.x) < o.x + w / 2 + 0.31 &&
    Math.max(a.x, b.x) > o.x - w / 2 - 0.31 &&
    Math.min(a.z, b.z) < o.z + d / 2 + 0.31 &&
    Math.max(a.z, b.z) > o.z - d / 2 - 0.31
  );
}
// Cache static edge clearance. Runtime geometry is tested separately per route.
export class Navigation {
  private fixed = solids.filter((b) => !live(b));
  private nearby = new Map<number, Box[]>();
  private local(a: Node) {
    const x = Math.floor(a.x / 8) * 8 + 4,
      z = Math.floor(a.z / 8) * 8 + 4,
      id = key(x, z);
    if (!this.nearby.has(id))
      this.nearby.set(
        id,
        this.fixed.filter(
          (o) =>
            Math.abs(o.x - x) <= 6 + (o.cross ? o.d : o.w) / 2 &&
            Math.abs(o.z - z) <= 6 + (o.cross ? o.w : o.d) / 2,
        ),
      );
    return this.nearby.get(id)!;
  }
  private edges = new Map<number, Node[]>();
  private runtime: Box[] = [];
  private version = -1;
  private count = -1;
  sync(revision: number) {
    if (revision === this.version && this.count === solids.length) return false;
    this.version = revision;
    this.count = solids.length;
    this.runtime = solids.filter(live);
    const fixed = solids.filter((b) => !live(b));
    if (
      fixed.length !== this.fixed.length ||
      fixed.some((b, i) => b !== this.fixed[i])
    ) {
      this.fixed = fixed;
      this.edges.clear();
      this.nearby.clear();
    }
    return true;
  }
  private adjacent(a: Node) {
    const id = key(a.x, a.z);
    let result = this.edges.get(id);
    if (result) return result;
    result = [];
    for (const [dx, dz] of [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ]) {
      const b = cell(a.x + dx, a.z + dz);
      if (Math.abs(b.x) > 126 || Math.abs(b.z) > 126) continue;
      if (a.link || b.link) {
        if (dx || Math.abs(a.y - b.y) > 0.8) continue;
      } else if (a.y !== b.y) continue;
      if (
        this.local(a).some((o) => {
          if (
            (a.link || b.link) &&
            o.x === 9 &&
            ((o.d === 0.375 && o.w === 2) || o.z === 7)
          )
            return false;
          return overlaps(a, b, o);
        })
      )
        continue;
      result.push(b);
    }
    // Authored two-way vaults over the low training hurdles.
    if (a.x === 7)
      for (const z of [-9, -5]) {
        if (Math.abs(a.z - z) === 1)
          result.push({ ...cell(7, 2 * z - a.z), link: "Vault" });
      }
    this.edges.set(id, result);
    return result;
  }
  private nearest(p: Point, advanced: boolean) {
    let best: Node | undefined,
      score = Infinity;
    for (let dx = -3; dx <= 3; dx++)
      for (let dz = -3; dz <= 3; dz++) {
        const n = cell(Math.round(p.x) + dx, Math.round(p.z) + dz);
        if (Math.abs(n.x) > 126 || Math.abs(n.z) > 126 || (!advanced && n.y))
          continue;
        const dist = Math.hypot(n.x - p.x, n.z - p.z, n.y - p.y);
        if (
          dist >= score ||
          !this.adjacent(n).length ||
          this.runtime.some((o) => overlaps(n, n, o))
        )
          continue;
        best = n;
        score = dist;
      }
    return best;
  }
  route(start: Point, goal: Point, advanced = false) {
    const from = this.nearest(start, advanced),
      to = this.nearest(goal, advanced);
    if (!from || !to) return [];
    const queue = [from],
      seen = new Set([key(from.x, from.z)]),
      prev = [-1];
    for (let i = 0; i < queue.length && i < 4096; i++) {
      const a = queue[i];
      if (a.x === to.x && a.z === to.z) {
        const path: Node[] = [];
        for (let j = i; j > 0; j = prev[j]) path.push(queue[j]);
        return path.reverse();
      }
      for (const n of this.adjacent(cell(a.x, a.z))) {
        const id = key(n.x, n.z);
        if (
          seen.has(id) ||
          (!advanced && (n.y || n.link)) ||
          this.runtime.some((o) => overlaps(a, n, o))
        )
          continue;
        queue.push(n);
        prev.push(i);
        seen.add(id);
      }
    }
    return [];
  }
  // Walkable links between grid cells near a point, for debug drawing.
  around(p: Point, radius = 8) {
    const out: [Point, Point][] = [];
    const cx = Math.round(p.x),
      cz = Math.round(p.z);
    for (let x = cx - radius; x <= cx + radius; x++)
      for (let z = cz - radius; z <= cz + radius; z++) {
        if (Math.abs(x) > 126 || Math.abs(z) > 126) continue;
        const a = cell(x, z);
        for (const b of this.adjacent(a))
          // Each link once, except one-way and authored ones.
          if (b.link || b.x > a.x || b.z > a.z)
            out.push([
              { x: a.x, y: a.y + 0.08, z: a.z },
              { x: b.x, y: b.y + 0.08, z: b.z },
            ]);
      }
    return out;
  }
  // For a step of a metre or less: the fixed boxes near `a` cover it.
  clear(a: Node, b: Node) {
    if (this.runtime.some((o) => overlaps(a, b, o))) return false;
    if (a.link || b.link) return true;
    const near =
      Math.abs(a.x - b.x) <= 1 && Math.abs(a.z - b.z) <= 1
        ? this.local(a)
        : this.fixed;
    return !near.some((o) => overlaps(a, b, o));
  }
}
