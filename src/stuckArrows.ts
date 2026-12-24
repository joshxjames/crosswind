import type { Point } from "./controller";
import type { Box } from "./world";
import { stuckArrows as tuning } from "./archery";
import { pluckSeconds, pluckTug } from "./moves/pluck";

// Arrows that have struck something stay there, at the angle they flew
// in, the point a little way into what they hit. One in a body or a
// moving thing goes with it: it is kept in the frame of the box it struck
// (its centre, and for a patrol agent its turn as well), so a lift carries
// it up and a walking man carries it along. The renderer fixes one in a
// figure to the nearest bone, so it falls with the body.

// What an arrow can be fixed to beyond the box: a target to know when it
// is gone, and an agent to turn with.
type Holder = { hp: number; kind: string };
// Pulling one out (src/combat.ts pluck): the ticks the reach, the tug and
// the hand coming back take, and the tick of them the arrow comes free on
// (the clip's tug frame, src/moves/pluck.ts); the ticks of the reach in
// which the player steps in to within `standoff` (metres, across the
// ground from the feet to the grip) of the shaft, and how far to the right
// of the chest the right hand meets it. Below `low` metres over the feet
// the body stoops to it, above `high` it reaches up, and above `top` it
// is out of reach.
export const pluckTuning = {
  ticks: Math.round(pluckSeconds * 60),
  tug: Math.round(pluckTug * pluckSeconds * 60),
  step: 14,
  standoff: { low: 0.46, mid: 0.52, high: 0.26 },
  side: 0.2,
  low: 0.8,
  high: 1.6,
  // The highest a shaft can be over the feet and still be reached.
  top: 2.1,
};
export type PluckBand = "low" | "mid" | "high";
export const bandOf = (above: number): PluckBand =>
  above < pluckTuning.low ? "low" : above > pluckTuning.high ? "high" : "mid";
type Turner = { yaw: number };
export type Stuck = {
  // Counts up, for the renderer to know an arrow it has seen before.
  id: number;
  // The point, inside the surface, and the line of flight (a unit vector),
  // in the frame of `on`: offset from its centre and, with `agent`,
  // turned back by its yaw. Without `on`, in the world.
  at: Point;
  dir: Point;
  on?: Box;
  target?: Holder;
  agent?: Turner;
  // It struck a man-at-arms' shield.
  shield?: boolean;
};
const turn = (v: Point, yaw: number) => {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
};
export class StuckArrows {
  list: Stuck[] = [];
  private next = 1;
  // An arrow flying along `dir` (a unit vector) strikes at `at`: kept
  // there, its point `depth` in, fixed to `on` if given.
  add(
    at: Point,
    dir: Point,
    depth: number,
    on?: Box,
    target?: Holder,
    agent?: Turner,
    shield?: boolean,
  ) {
    const tip = {
      x: at.x + dir.x * depth,
      y: at.y + dir.y * depth,
      z: at.z + dir.z * depth,
    };
    let local = tip,
      line = { ...dir };
    if (on) {
      local = { x: tip.x - on.x, y: tip.y - on.y, z: tip.z - on.z };
      if (agent) {
        local = turn(local, -agent.yaw);
        line = turn(line, -agent.yaw);
      }
    }
    const s: Stuck = { id: this.next++, at: local, dir: line, on, target };
    if (agent) s.agent = agent;
    if (shield) s.shield = true;
    this.list.push(s);
    // The oldest go first.
    if (this.list.length > tuning.keep)
      this.list.splice(0, this.list.length - tuning.keep);
    return s;
  }
  // Where an arrow's point is now, and the line it lies along, in the world.
  place(s: Stuck) {
    if (!s.on) return { at: s.at, dir: s.dir };
    const at = s.agent ? turn(s.at, s.agent.yaw) : s.at,
      dir = s.agent ? turn(s.dir, s.agent.yaw) : s.dir;
    return {
      at: { x: s.on.x + at.x, y: s.on.y + at.y, z: s.on.z + at.z },
      dir,
    };
  }
  // Drop the arrows in things that are gone: a crate broken, a pane
  // shattered, a built piece fallen, a training bot down. A body keeps its
  // arrows; the renderer hides them with it.
  step() {
    if (this.list.some(gone)) this.list = this.list.filter((s) => !gone(s));
  }
  // The nearest arrow within reach of `p` that is not in a living foe,
  // and whose shaft is no higher than `top` over the feet, else
  // undefined. It stays where it is.
  nearest(p: Point, top = Infinity) {
    let best: Stuck | undefined,
      nearest = tuning.reach;
    for (const s of this.list) {
      if (s.target && s.target.hp > 0) continue;
      if (this.grip(s).y - p.y > top) continue;
      const { at } = this.place(s),
        d = Math.hypot(
          at.x - p.x,
          Math.max(0, Math.abs(at.y - p.y - 0.9) - 0.9),
          at.z - p.z,
        );
      if (d < nearest) {
        nearest = d;
        best = s;
      }
    }
    return best;
  }
  // Pull `s` out: gone from where it struck. False if it was already gone.
  take(s: Stuck) {
    const i = this.list.indexOf(s);
    if (i < 0) return false;
    this.list.splice(i, 1);
    return true;
  }
  // The nearest arrow within reach of `p`, pulled out at once and gone,
  // else undefined. In play the hand reaches for it first (src/combat.ts
  // pluck); the arrow comes free at the tug.
  pull(p: Point) {
    const s = this.nearest(p);
    return s && this.take(s) ? s : undefined;
  }
  // Where a hand closes on the shaft of `s`, in the world: `grip` back
  // from the point along the line it flew in, clear of what it is in.
  grip(s: Stuck) {
    const { at, dir } = this.place(s),
      k = tuning.grip;
    return { x: at.x - dir.x * k, y: at.y - dir.y * k, z: at.z - dir.z * k };
  }
  clear() {
    this.list = [];
  }
}
const gone = (s: Stuck) =>
  !!s.target && s.target.hp <= 0 && s.target.kind !== "npc";
