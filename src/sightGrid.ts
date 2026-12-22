import type { Point } from "./controller";
import { intersect, type Target } from "./combat";
import { solids, type Box } from "./world";
import { shifting } from "./props";
import { movers } from "./rides";

// Lines of sight for a city full of eyes. A cast against every solid costs
// thousands of box tests; the busy city (src/crowd.ts) has dozens of agents
// looking about ten times a second. The fixed solids are filed by the 8 m
// squares of ground they stand over and a ray visits only the squares it
// crosses, nearest first, stopping once it has hit something nearer than
// the next square. Boxes that move or are built are tested every time.
// The answer is the same as Combat.cast's for whether, and where, a ray is
// stopped (by solids and the bodies of bots and agents).
const cell = 8;
const live = (b: Box) =>
  b.built || shifting.includes(b) || movers.some((m) => m.box === b);
export class SightGrid {
  private cells = new Map<number, Box[]>();
  // Boxes too big to file (the ground, the city walls) and ones that move.
  private always: Box[] = [];
  private known: Box[] = [];
  private stamps = new Map<Box, number>();
  private stamp = 0;
  // Re-file when the solids have changed; cheap when they have not.
  sync() {
    const known = this.known,
      n = solids.length;
    // The same count, and the same boxes at a spread of places and at the
    // end, where anything new goes.
    if (known.length === n) {
      let same = true;
      for (let i = 0; i < n && same; i += 1 + (n >> 6))
        same = known[i] === solids[i];
      for (let i = Math.max(0, n - 32); i < n && same; i++)
        same = known[i] === solids[i];
      if (same) return;
    }
    this.known = [...solids];
    this.cells.clear();
    this.always = [];
    for (const b of solids) {
      // Generously: any turn of the box stays inside this.
      const r = Math.hypot(b.w, b.h, b.d) / 2 + 0.05;
      if (live(b) || r > 40) {
        this.always.push(b);
        continue;
      }
      for (
        let i = Math.floor((b.x - r) / cell);
        i <= Math.floor((b.x + r) / cell);
        i++
      )
        for (
          let j = Math.floor((b.z - r) / cell);
          j <= Math.floor((b.z + r) / cell);
          j++
        ) {
          const k = i * 4096 + j,
            list = this.cells.get(k);
          if (list) list.push(b);
          else this.cells.set(k, [b]);
        }
    }
  }
  cast(
    origin: Point,
    d: Point,
    range: number,
    targets: readonly Target[],
    ignore?: Box,
  ) {
    if (solids.length !== this.known.length) this.sync();
    let distance = range,
      body: Box | undefined;
    const check = (b: Box) => {
      if (b === ignore) return;
      const k = intersect(origin, d, b);
      if (k < distance) {
        body = b;
        distance = k;
      }
    };
    for (const b of this.always) check(b);
    for (const t of targets)
      if (
        t.hp &&
        (t.kind === "bot" || t.kind === "npc") &&
        t.body !== ignore &&
        Math.abs(t.body.x - origin.x) < range + 2 &&
        Math.abs(t.body.z - origin.z) < range + 2
      )
        check(t.body);
    // Walk the squares along the ray in the ground plane.
    const stamp = ++this.stamp,
      stamps = this.stamps;
    let i = Math.floor(origin.x / cell),
      j = Math.floor(origin.z / cell);
    const si = d.x > 0 ? 1 : -1,
      sj = d.z > 0 ? 1 : -1,
      ti = Math.abs(d.x) > 1e-9 ? cell / Math.abs(d.x) : Infinity,
      tj = Math.abs(d.z) > 1e-9 ? cell / Math.abs(d.z) : Infinity;
    let ni =
        Math.abs(d.x) > 1e-9
          ? ((i + (d.x > 0 ? 1 : 0)) * cell - origin.x) / d.x
          : Infinity,
      nj =
        Math.abs(d.z) > 1e-9
          ? ((j + (d.z > 0 ? 1 : 0)) * cell - origin.z) / d.z
          : Infinity;
    for (let guard = 0; guard < 4096; guard++) {
      for (const b of this.cells.get(i * 4096 + j) ?? []) {
        if (stamps.get(b) === stamp) continue;
        stamps.set(b, stamp);
        check(b);
      }
      const next = Math.min(ni, nj);
      if (next >= distance) break;
      if (ni < nj) {
        i += si;
        ni += ti;
      } else {
        j += sj;
        nj += tj;
      }
    }
    return { body, distance };
  }
}
