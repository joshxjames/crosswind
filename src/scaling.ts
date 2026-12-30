import type { Point } from "./controller";
import type { Navigation, Node } from "./navigation";
import { holds, jumpReach } from "./holds";
import { leapRise } from "./jumpArc";
import {
  along,
  hangAt,
  mantleTicks,
  settleTicks,
  stepTicks,
  type Move,
} from "./traversal";
import type { Box } from "./world";

// Guards climbing buildings after the player (src/patrol.ts): which walls
// can be climbed and where, the way about on a flat top, and the climb
// itself, made of the player's own climbing moves, only slower.
export const scalingTuning = {
  // How many times longer a move takes than the player's: the elite are
  // better at it.
  slow: 1.7,
  elite: 1.35,
  // Ticks to jump for the first hold, and to drop from it.
  leap: 26,
  drop: 24,
  // Getting back over the edge is quicker than getting up.
  over: 0.7,
  // The lowest top that is climbed rather than taken for the ground.
  low: 1.3,
  // Metres kept from the edge of a top, and between two on one wall.
  inset: 0.35,
  apart: 1.3,
};
const top = (b: Box) => b.y + b.h / 2;
const size = (b: Box) => ({
  w: b.cross ? b.d : b.w,
  d: b.cross ? b.w : b.d,
});
// A place to climb: the wall and the way into it, where the climber stands
// below and above, and the holds between.
export type Spot = {
  b: Box;
  x: number;
  z: number;
  foot: Point;
  land: Point;
  holds: number[];
};
// A climb to make on reaching the end of a path, and the top it ends on:
// none for the ground.
export type Ascent = { spot: Spot; up: boolean; on?: Box };
export type Climb = Ascent & {
  phase: "leap" | "hang" | "move" | "drop";
  tick: number;
  // The hold in hand.
  at: number;
  leg: number;
  move?: Move;
  from: Point;
};
export class Scaling {
  private known = new Map<Box, Map<Box | undefined, Spot[]>>();
  constructor(readonly nav: Navigation) {}
  // Forgets the climbs worked out: something has been built or moved.
  clear() {
    this.known.clear();
  }
  // The flat top `p` stands on or has just jumped from; none for the ground.
  under(p: Point) {
    let best: Box | undefined;
    if (p.y < scalingTuning.low) return best;
    for (const b of this.nav.still) {
      const y = top(b);
      if (b.angle || b.feature || y < scalingTuning.low) continue;
      if (y > p.y + 0.3 || y < p.y - 2.5 || (best && y <= top(best))) continue;
      const { w, d } = size(b);
      if (
        Math.min(w, d) > 1.2 &&
        Math.abs(p.x - b.x) <= w / 2 + 0.05 &&
        Math.abs(p.z - b.z) <= d / 2 + 0.05
      )
        best = b;
    }
    return best;
  }
  // Where `b` can be climbed from the ground, or from another top.
  spots(b: Box, base?: Box) {
    let from = this.known.get(b);
    if (!from) this.known.set(b, (from = new Map()));
    let out = from.get(base);
    if (!out) from.set(base, (out = this.find(b, base)));
    return out;
  }
  private find(b: Box, base?: Box) {
    const out: Spot[] = [],
      { nav } = this,
      { w, d } = size(b),
      y0 = base ? top(base) : 0,
      y1 = top(b),
      grips = holds(b).filter((h) => h > y0 + 1.2);
    if (!grips.length || grips[0] - y0 > jumpReach + 0.05) return out;
    for (const [sx, sz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const length = sx ? d : w;
      for (let s = 0.7 - length / 2; s <= length / 2 - 0.7; s++) {
        const at = (o: number, y: number) => ({
          x: b.x + (sx ? sx * (w / 2 + o) : s),
          y,
          z: b.z + (sz ? sz * (d / 2 + o) : s),
        });
        const foot = at(0.5, y0),
          land = at(-0.4, y1),
          clear = at(1, 0);
        if (Math.abs(clear.x) > 126 || Math.abs(clear.z) > 126) continue;
        const stand = {
          x: Math.round(clear.x),
          y: 0,
          z: Math.round(clear.z),
        };
        if (
          base
            ? !within(base, foot)
            : !nav.open(stand.x, stand.z) || !nav.straight(stand, foot)
        )
          continue;
        if (
          nav.column(foot, y0 + 0.1, y1 + 1.75) ||
          nav.column(land, y1 + 0.05, y1 + 1.75)
        )
          continue;
        out.push({ b, x: -sx || 0, z: -sz || 0, foot, land, holds: grips });
      }
    }
    return out;
  }
  // The way across a flat top, round whatever stands on it; as near as the
  // top lets it, when `goal` is past the edge.
  across(b: Box, from: Point, goal: Point): Node[] {
    const y = top(b),
      { w, d } = size(b),
      m = scalingTuning.inset,
      keep = (p: Point): Node => ({
        x: Math.min(b.x + w / 2 - m, Math.max(b.x - w / 2 + m, p.x)),
        y,
        z: Math.min(b.z + d / 2 - m, Math.max(b.z - d / 2 + m, p.z)),
      });
    const start = keep(from),
      end = keep(goal);
    if (this.level(start, end)) return [end];
    // A grid over the top, searched outwards from the start.
    const step = 0.8,
      cell = (i: number, j: number) =>
        keep({ x: start.x + i * step, y, z: start.z + j * step }),
      seen = new Set(["0,0"]),
      queue = [{ i: 0, j: 0, n: start, back: -1 }];
    for (let q = 0; q < queue.length && q < 3000; q++) {
      const c = queue[q];
      if (
        Math.hypot(c.n.x - end.x, c.n.z - end.z) < 1.2 &&
        this.level(c.n, end)
      ) {
        const path = [end];
        for (let k = q; k > 0; k = queue[k].back) path.push(queue[k].n);
        return path.reverse();
      }
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const i = c.i + di,
          j = c.j + dj,
          id = i + "," + j;
        if (
          seen.has(id) ||
          Math.abs(start.x + i * step - b.x) > w / 2 ||
          Math.abs(start.z + j * step - b.z) > d / 2
        )
          continue;
        const n = cell(i, j);
        if (!this.level(c.n, n)) continue;
        seen.add(id);
        queue.push({ i, j, n, back: q });
      }
    }
    return [];
  }
  private level(a: Node, b: Node) {
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.45),
    );
    let last = a;
    for (let i = 1; i <= steps; i++) {
      const next = {
        x: a.x + ((b.x - a.x) * i) / steps,
        y: a.y,
        z: a.z + ((b.z - a.z) * i) / steps,
      };
      if (!this.nav.clear(last, next)) return false;
      last = next;
    }
    return true;
  }
}
const within = (b: Box, p: Point) => {
  const { w, d } = size(b);
  return (
    Math.abs(p.x - b.x) <= w / 2 - scalingTuning.inset &&
    Math.abs(p.z - b.z) <= d / 2 - scalingTuning.inset
  );
};
export function begin(a: Ascent, pos: Point): Climb {
  const c: Climb = {
    ...a,
    phase: a.up ? "leap" : "move",
    tick: 0,
    at: a.up ? 0 : a.spot.holds.length - 1,
    leg: 1,
    from: { x: pos.x, y: pos.y, z: pos.z },
  };
  if (!a.up) c.move = over(c, 1);
  return c;
}
const hang = ({ spot: s }: Climb, i: number) => {
  const p = hangAt(s.foot, s.b, s.x, s.z, s.holds[i]);
  return { ...p, y: Math.max(s.foot.y, p.y) };
};
// Over the edge: up onto the top, or the same backwards.
function over(c: Climb, slow: number): Move {
  const s = c.spot,
    last = s.holds.length - 1,
    ticks = Math.round(mantleTicks * slow * (c.up ? 1 : scalingTuning.over));
  return {
    kind: "mantle",
    from: hang(c, last),
    to: { ...s.land },
    tick: c.up ? 0 : ticks,
    ticks,
    leg: c.leg,
    x: s.x,
    z: s.z,
    release: s.holds[last],
    grab: s.holds[last],
  };
}
// One tick of a climb: where the climber is, or nothing once it is over.
export function climb(c: Climb, slow: number): Point | undefined {
  const s = c.spot,
    T = scalingTuning;
  c.tick++;
  if (c.phase === "leap") {
    // Up off the ground to the first hold, slowing as it nears it, after a
    // short crouch at the foot of the wall (src/jumpArc.ts).
    const { k, rise: r } = leapRise(c.tick, T.leap),
      to = hang(c, 0);
    if (k === 1) rest(c);
    return {
      x: c.from.x + (to.x - c.from.x) * k,
      y: c.from.y + (to.y - c.from.y) * r,
      z: c.from.z + (to.z - c.from.z) * k,
    };
  }
  if (c.phase === "drop") {
    const k = Math.min(1, c.tick / T.drop);
    if (k === 1) return;
    return {
      x: c.from.x + (s.foot.x - c.from.x) * k,
      y: c.from.y + (s.foot.y - c.from.y) * k * k,
      z: c.from.z + (s.foot.z - c.from.z) * k,
    };
  }
  if (c.phase === "hang") {
    const at = hang(c, c.at);
    if (c.tick >= settleTicks * slow) next(c, slow);
    return at;
  }
  const m = c.move!;
  m.tick += m.kind === "mantle" && !c.up ? -1 : 1;
  const p = along(m, m.tick / m.ticks);
  if (m.kind === "mantle") {
    if (c.up && m.tick >= m.ticks) return;
    if (!c.up && m.tick <= 0) rest(c);
  } else if (m.tick >= m.ticks) rest(c);
  return p;
}
function rest(c: Climb) {
  c.phase = "hang";
  c.tick = 0;
  c.move = undefined;
}
function next(c: Climb, slow: number) {
  const s = c.spot,
    to = c.at + (c.up ? 1 : -1);
  c.tick = 0;
  c.leg = -c.leg;
  if (to < 0) {
    c.phase = "drop";
    c.from = hang(c, 0);
    return;
  }
  c.phase = "move";
  if (to >= s.holds.length) {
    c.move = over(c, slow);
    return;
  }
  const kind = c.up ? "up" : "down",
    gap = Math.abs(s.holds[to] - s.holds[c.at]);
  c.move = {
    kind,
    from: hang(c, c.at),
    to: hang(c, to),
    tick: 0,
    ticks: Math.round(stepTicks(kind, gap) * slow),
    leg: c.leg,
    x: s.x,
    z: s.z,
    release: s.holds[c.at],
    grab: s.holds[to],
  };
  c.at = to;
}
// What the hold in hand looks like to the drawing of the player's grip
// (src/characterMotion.ts `gripHands`): the same figure on the same wall.
export function gripOf(c: Climb) {
  if (c.phase === "leap" || c.phase === "drop") return;
  return {
    b: c.spot.b,
    x: c.spot.x,
    z: c.spot.z,
    hold: c.spot.holds[c.at],
    kind: "wall" as const,
    path: [],
    pivot: { x: 0, y: 0, z: 0 },
    angle: 0,
    omega: 0,
    reach: 0,
    age: 100,
    move: c.move,
  };
}
