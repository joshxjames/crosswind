import type { Point } from "./controller";
import { solids, type Box } from "./world";
import { shifting } from "./props";
import type { Ascent } from "./scaling";
import { deckAt, quarter, walkable, walkways } from "./riverside";
import { riverDistance, river, trunkAt } from "./nature";
import { inRealm, outOf, play, crosswind } from "./realm";
import { rockIn, rockTop } from "./rocks";
import { steepest, terrainAt, terrainSlope } from "./terrain";

// Boxes that move: the vault gate and the pushable crates. Their clearance
// is tested live like built pieces, never cached.
const moving = new Set<Box>(shifting);
const live = (b: Box) => b.built || moving.has(b);
// The bridges' decks and ramps are walked on, never in the way: a cell on
// them takes its height from the deck (src/riverside.ts).
const still = (b: Box) => !live(b) && !walkways.has(b);

// `climb` is a wall to climb once there (src/scaling.ts). `deck` marks a
// cell on a bridge: off the ground, but walked like it. `wild` marks one in
// the fields about the town, at the height of the land there.
export type Node = Point & {
  link?: "Vault" | "Stairs";
  climb?: Ascent;
  deck?: boolean;
  wild?: boolean;
};
// How far out of town the grid goes: as far as the guards will chase.
export const outskirts = 60;
const inTown = (x: number, z: number) => outOf(play.town, x, z) <= 0;
// Fields and tracks round the town that can be walked over: not the
// riverside quarter, which has ground of its own, the river, a crag or a
// tree.
function fields(x: number, z: number) {
  const e = outOf(play.town, x, z);
  if (e <= 0 || e > outskirts || !inRealm(x, z, 2)) return false;
  if (
    play.town === crosswind &&
    z < quarter.top + 3 &&
    x > quarter.x0 - 4 &&
    x < quarter.x1 + 4
  )
    return false;
  if (riverDistance(x, z) < river.half + 4) return false;
  const s = terrainSlope(x, z);
  return (
    Math.hypot(s.x, s.z) < steepest &&
    !trunkAt(x, z, 0.4) &&
    rockTop(x, z) === -Infinity &&
    !rockIn(x, z, 0.5, terrainAt(x, z) + 0.3)
  );
}
// Out in the open country, on neither a town's paving nor a quay or bridge.
export const wildAt = (x: number, z: number) =>
  terrainAt(x, z) > -Infinity && !walkable(x, z);
// The ground the grid covers: the town being played in, the fields about
// it, and out of Crosswind's South Gate the riverside quarter, its quays and
// bridges, but not the river between them.
export const inWorld = (x: number, z: number) =>
  inTown(x, z) || walkable(x, z) || fields(x, z);
// Up off the ground for good: on the yard's terrace or its stairs. A
// bridge deck counts as ground.
const raised = (n: Node) => !!n.y && !n.deck;
// The grid's extent about a town, for the arrays the long routes use.
function extent() {
  const { x, z, half } = play.town,
    out = half + outskirts + 2,
    home = play.town === crosswind,
    x0 = x - out,
    z0 = home ? Math.floor(quarter.south) - 2 : z - out,
    x1 = home ? Math.max(x + out, Math.ceil(quarter.x1) + 3) : x + out;
  return { x0, z0, w: x1 - x0 + 1, d: z + out - z0 + 1 };
}
// A cell's place in the maps, counted from the middle of the town.
const key = (x: number, z: number) =>
  (x - play.town.x + 512) * 1024 + z - play.town.z + 512;
// The terrace reached by the yard stairs.
export const eastRoof = (x: number, z: number) =>
  x >= 7 && x <= 11 && z >= 3 && z <= 11;
function cell(x: number, z: number): Node {
  if (z < -126) {
    const deck = deckAt(x, z);
    if (deck !== undefined) return { x, z, y: deck, deck: true };
  }
  if (!inTown(x, z) && !walkable(x, z))
    return { x, z, y: terrainAt(x, z), deck: true, wild: true };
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
// The grid key of a ground cell, as `Navigation.reach` gives them.
export const cellKey = (x: number, z: number) =>
  key(Math.round(x), Math.round(z));
// A binary heap of nodes by priority, for the long routes.
class Heap {
  private items: Node[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(n: Node, k: number) {
    const { items, keys } = this;
    let i = items.length;
    items.push(n);
    keys.push(k);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up] <= k) break;
      items[i] = items[up];
      keys[i] = keys[up];
      i = up;
    }
    items[i] = n;
    keys[i] = k;
  }
  pop() {
    const { items, keys } = this,
      top = items[0],
      last = items.pop()!,
      k = keys.pop()!;
    if (items.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i,
          mk = k;
        if (l < items.length && keys[l] < mk) {
          m = l;
          mk = keys[l];
        }
        if (r < items.length && keys[r] < mk) m = r;
        if (m === i) break;
        items[i] = items[m];
        keys[i] = keys[m];
        i = m;
      }
      items[i] = last;
      keys[i] = k;
    }
    return top;
  }
}
// Runs work that comes in pieces through to its end.
export function finish<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
// Cache static edge clearance. Runtime geometry is tested separately per route.
export class Navigation {
  // Laid over the town being played in, among `boxes`.
  constructor(public boxes: readonly Box[] = solids) {
    this.fixed = boxes.filter(still);
  }
  private fixed: Box[];
  private grid = extent();
  private nearby = new Map<number, Box[]>();
  // The boxes that never move and were not built.
  get still(): readonly Box[] {
    return this.fixed;
  }
  // Whether anything is in the way of a body at `p`, from y0 up to y1.
  column(p: Point, y0: number, y1: number) {
    const hit = (o: Box) => {
      const h = o.h + Math.abs(Math.sin(o.angle)) * o.d;
      return (
        o.y - h / 2 < y1 &&
        o.y + h / 2 > y0 &&
        Math.abs(o.x - p.x) < (o.cross ? o.d : o.w) / 2 + 0.3 &&
        Math.abs(o.z - p.z) < (o.cross ? o.w : o.d) / 2 + 0.3
      );
    };
    return this.local(p).some(hit) || this.runtime.some(hit);
  }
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
    if (revision === this.version && this.count === this.boxes.length) return false;
    this.version = revision;
    this.count = this.boxes.length;
    this.runtime = this.boxes.filter(live);
    const fixed = this.boxes.filter(still);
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
      if (!inWorld(b.x, b.z)) continue;
      if (a.link || b.link) {
        if (dx || Math.abs(a.y - b.y) > 0.8) continue;
      } else if (a.deck || b.deck) {
        // Up and down a bridge's ramps a step at a time, or a hillside.
        if (Math.abs(a.y - b.y) > (a.wild || b.wild ? steepest : 0.45))
          continue;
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
        if (!inWorld(n.x, n.z) || (!advanced && raised(n))) continue;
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
          (!advanced && (raised(n) || n.link)) ||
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
  // Whether a ground cell can be stood on and left: clear of the fixed
  // boxes and anything built, with at least `ways` ways out of it.
  open(x: number, z: number, ways = 1) {
    const n = cell(Math.round(x), Math.round(z));
    if (n.y || n.link || !inWorld(n.x, n.z)) return false;
    return (
      this.adjacent(n).filter((b) => !b.y && !b.link).length >= ways &&
      !this.runtime.some((o) => overlaps(n, n, o))
    );
  }
  // Ground cells joined to `from` without links, as keys (see `cellKey`),
  // up to `limit` of them.
  reach(from: Point, limit = 140000) {
    return finish(this.reaching(from, limit));
  }
  // The same a little at a time, for a town got ready while the player is on
  // the way there (src/place.ts).
  *reaching(from: Point, limit = 140000): Generator<void, Set<number>> {
    const start = this.nearest(from, false),
      seen = new Set<number>();
    if (!start) return seen;
    const queue: Node[] = [start];
    seen.add(key(start.x, start.z));
    for (let i = 0; i < queue.length && seen.size < limit; i++) {
      if (i % 150 === 149) yield;
      for (const n of this.adjacent(queue[i])) {
        const id = key(n.x, n.z);
        if (raised(n) || n.link || n.wild || seen.has(id)) continue;
        seen.add(id);
        queue.push(n);
      }
    }
    return seen;
  }
  // A straight walk on the ground from `a` to `b` touches nothing fixed or
  // built and keeps to the ground the grid covers, not the river: tested in
  // steps of under half a metre. A bridge is walked cell by cell, up its
  // ramps and over, so no straight walk goes on to one.
  straight(a: Point, b: Point) {
    const length = Math.hypot(b.x - a.x, b.z - a.z),
      steps = Math.max(1, Math.ceil(length / 0.45));
    const at = (x: number, z: number): Node => {
      if (!inTown(x, z) && !walkable(x, z) && terrainAt(x, z) > -Infinity)
        return { x, y: terrainAt(x, z), z, wild: true };
      const deck = z < -126 ? deckAt(x, z) : undefined;
      return { x, y: deck ?? 0, z, deck: deck !== undefined };
    };
    let last: Node = at(a.x, a.z);
    for (let i = 1; i <= steps; i++) {
      const next = at(
        a.x + ((b.x - a.x) * i) / steps,
        a.z + ((b.z - a.z) * i) / steps,
      );
      if (
        next.deck ||
        (!inTown(next.x, next.z) && !inWorld(next.x, next.z)) ||
        (next.wild && Math.abs(next.y - last.y) > 0.5)
      )
        return false;
      if (
        this.local(last).some((o) => overlaps(last, next, o)) ||
        this.runtime.some((o) => overlaps(last, next, o))
      )
        return false;
      last = next;
    }
    return true;
  }
  // A ground route over any distance for the crowd and the city watch:
  // A* over the grid, at most `budget` cells looked at, then pulled straight
  // where the way is clear, so walkers cut corners instead of stepping
  // along the grid.
  // Costs and the way back by grid cell for `far`, reused between calls:
  // a cell's entries count only when stamped with the current call.
  private costs = new Float32Array(this.grid.w * this.grid.d);
  private back = new Int32Array(this.grid.w * this.grid.d);
  private stamps = new Uint32Array(this.grid.w * this.grid.d);
  private stamp = 0;
  far(start: Point, goal: Point, budget = 24000) {
    const from = this.nearest(start, false),
      to = this.nearest(goal, false);
    if (!from || !to) return [];
    const { grid } = this,
      index = (n: Point) => (n.x - grid.x0) * grid.d + n.z - grid.z0;
    // Leaning on the distance left a little, which looks at far fewer
    // cells in the open for routes barely longer; they are pulled straight
    // afterwards in any case.
    const h = (n: Node) => 1.3 * (Math.abs(n.x - to.x) + Math.abs(n.z - to.z));
    const { costs, back, stamps } = this,
      stamp = ++this.stamp,
      heap = new Heap(),
      nodes = new Map<number, Node>();
    const start0 = index(from);
    costs[start0] = 0;
    back[start0] = -1;
    stamps[start0] = stamp;
    nodes.set(start0, from);
    heap.push(from, h(from));
    let found = -1;
    for (let looked = 0; heap.size && looked < budget; looked++) {
      const a = heap.pop()!,
        ia = index(a),
        ga = costs[ia];
      if (a.x === to.x && a.z === to.z) {
        found = ia;
        break;
      }
      for (const n of this.adjacent(nodes.get(ia) ?? a)) {
        if (raised(n) || n.link) continue;
        const i = index(n),
          gn = ga + 1;
        if (stamps[i] === stamp && gn >= costs[i]) continue;
        if (this.runtime.length && this.runtime.some((o) => overlaps(a, n, o)))
          continue;
        stamps[i] = stamp;
        costs[i] = gn;
        back[i] = ia;
        nodes.set(i, n);
        heap.push(n, gn + h(n));
      }
    }
    if (found < 0) return [];
    const cells: Node[] = [];
    for (let i = found; i !== start0 && i >= 0; i = back[i])
      cells.push(nodes.get(i)!);
    cells.reverse();
    // Pulled straight: from each corner, on to the farthest cell in sight.
    const path: Node[] = [];
    let anchor: Point = from;
    for (let i = 0; i < cells.length;) {
      let j = i;
      while (
        j + 1 < cells.length &&
        j + 1 - i < 28 &&
        this.straight(anchor, cells[j + 1])
      )
        j++;
      path.push(cells[j]);
      anchor = cells[j];
      i = j + 1;
    }
    // On from the last cell to the goal itself, when it can be stood on.
    const end = {
      x: goal.x,
      y:
        (goal.z < -126 ? deckAt(goal.x, goal.z) : undefined) ??
        (inTown(goal.x, goal.z) || walkable(goal.x, goal.z)
          ? 0
          : terrainAt(goal.x, goal.z)),
      z: goal.z,
    };
    if (
      Math.hypot(end.x - anchor.x, end.z - anchor.z) > 0.05 &&
      this.straight(anchor, end)
    )
      path.push(end);
    return path;
  }
  // Walkable links between grid cells near a point, for debug drawing.
  around(p: Point, radius = 8) {
    const out: [Point, Point][] = [];
    const cx = Math.round(p.x),
      cz = Math.round(p.z);
    for (let x = cx - radius; x <= cx + radius; x++)
      for (let z = cz - radius; z <= cz + radius; z++) {
        if (!inWorld(x, z)) continue;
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
