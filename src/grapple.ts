import type { Player, Point } from "./controller";
import type { Anchor } from "./anchors";
import { solids, type Box } from "./world";

// The grapple, from the throw to the landing. Pressing the key starts a
// wind-up: the hook swung round beside the body on half a metre of rope,
// two and a half turns, then thrown out along a low arc to the anchor.
// Once it catches the pull begins: straight in from a standstill, or, from
// a run, a swing under the anchor on a rope that reels in.
export const grappleTuning = {
  // Seconds of the wind-up and the turns of the hook in it.
  wind: 0.7,
  turns: 2.5,
  // Metres of rope between the hand and the spinning hook.
  spin: 0.5,
  // The throw: seconds for the shortest and the longest, and how much
  // longer each metre takes.
  castMin: 0.2,
  castMax: 0.35,
  castPerMetre: 0.0085,
  // How high the arc of the throw rises over its length.
  arc: 0.07,
  // Above this ground speed (m/s) a grapple swings instead of reeling
  // straight in.
  swing: 4,
  // Rope reeled in each second while swinging, the longest swing (s) and
  // gravity (m/s/s, as the controller's).
  reel: 6,
  swingFor: 2.6,
  // The share of a run across the face of the wall kept into the swing,
  // and the share of it lost each tick after.
  across: 0.35,
  damp: 0.04,
  gravity: 20,
  // While winding up, how much of a run is kept, and how fast a walk or
  // a stand comes to rest (a share kept each tick).
  keep: 0.45,
  settle: 0.85,
  // Metres a second of the straight pull.
  pull: 16.2,
};
const tick = 1 / 60;
export type Extent = {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  // A level top that can be stood on.
  flat: boolean;
};
// The space a box takes, as the capsule collision sees it (src/controller.ts
// bounds): a sloped box is a sheared slab, so its extent is a little more
// than its footprint.
export function extent(b: Box): Extent {
  const c = Math.cos(b.angle),
    s = Math.abs(Math.sin(b.angle));
  const run = (b.d * c) / 2,
    up = (b.d * s) / 2 + b.h / (2 * c),
    side = b.w / 2;
  const hx = b.cross ? run : side,
    hz = b.cross ? side : run;
  return {
    x0: b.x - hx,
    x1: b.x + hx,
    y0: b.y - up,
    y1: b.y + up,
    flat: !b.angle,
    z0: b.z - hz,
    z1: b.z + hz,
  };
}
// Height of the hands above the feet when hanging from the rope.
export const handReach = 1.93;
export type Hook = {
  phase: "wind" | "cast" | "swing" | "pull";
  // Ticks since the grapple began, and the length of the wind-up and the
  // throw in ticks.
  tick: number;
  wind: number;
  cast: number;
  // Started from a run: the swing.
  swinging: boolean;
  // The velocity carried in, the velocity on the rope, and its length from
  // the anchor to the hands.
  carried: Point;
  v: Point;
  length: number;
  shortest: number;
  // Ticks into the swing, and where the hook is going.
  swung: number;
  anchor: Point;
  // Along the wall the anchor stands on (unit, level).
  edge: { x: number; z: number };
};
export const windTicks = () => Math.round(grappleTuning.wind * 60);
export function castTicks(distance: number) {
  const t = grappleTuning;
  return Math.round(
    60 *
      Math.min(
        t.castMax,
        Math.max(t.castMin, t.castMin + (distance - 4) * t.castPerMetre),
      ),
  );
}
const hands = (p: Point): Point => ({ x: p.x, y: p.y + handReach, z: p.z });
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// The rope's shortest length: the hands hanging from it at `via`.
export const shortest = (a: Anchor) => Math.max(0.3, gap(a, hands(a.via)));
export function startHook(p: Player, a: Anchor): Hook {
  const carried = { x: p.vx, y: 0, z: p.vz };
  return {
    phase: "wind",
    tick: 0,
    wind: windTicks(),
    cast: castTicks(gap(a, hands(p))),
    swinging: a.open !== false && Math.hypot(p.vx, p.vz) > grappleTuning.swing,
    carried,
    v: { x: p.vx, y: p.vy, z: p.vz },
    length: 0,
    shortest: shortest(a),
    swung: 0,
    anchor: { x: a.x, y: a.y, z: a.z },
    edge: { x: a.nz, z: a.nx },
  };
}
// Where the grapple is, for the animation and the sound: 0 to 1 through the
// wind-up and the throw (seven tenths winding), and the turns made so far.
export const windShare = 0.7;
export function windProgress(h: Hook) {
  if (h.tick < h.wind) return (windShare * h.tick) / h.wind;
  return Math.min(
    1,
    windShare + ((1 - windShare) * (h.tick - h.wind)) / h.cast,
  );
}
// The angle the hook has turned through, k from 0 to 1 of the wind-up:
// slow to start, quickening to the throw.
export const spinAngle = (k: number) =>
  2 * Math.PI * grappleTuning.turns * (0.4 * k + 0.6 * k * k);
export const turnsMade = (h: Hook) =>
  h.phase === "wind"
    ? Math.floor(spinAngle(h.tick / h.wind) / (2 * Math.PI) + 1e-9)
    : Math.ceil(grappleTuning.turns);
// One step of the swing: the hands fall freely, and wherever they end up
// further from the anchor than the rope allows they are pulled back onto
// the sphere it sweeps, losing the speed outwards. The rope shortens as it
// is reeled, never below `least`.
export function swingStep(
  at: Point,
  v: Point,
  length: number,
  anchor: Point,
  least: number,
  dt = tick,
) {
  const t = grappleTuning;
  const rope = Math.max(least, length - t.reel * dt);
  v = { x: v.x, y: v.y - t.gravity * dt, z: v.z };
  let next = { x: at.x + v.x * dt, y: at.y + v.y * dt, z: at.z + v.z * dt };
  const d = gap(next, anchor);
  if (d > rope) {
    const k = rope / d;
    next = {
      x: anchor.x + (next.x - anchor.x) * k,
      y: anchor.y + (next.y - anchor.y) * k,
      z: anchor.z + (next.z - anchor.z) * k,
    };
    v = {
      x: (next.x - at.x) / dt,
      y: (next.y - at.y) / dt,
      z: (next.z - at.z) / dt,
    };
  }
  return { at: next, v, length: rope };
}
type Controls = {
  use: boolean;
  jump: boolean;
  advance: (to: Point, limit?: number) => number;
};
// Whether a straight throw from `from` to `to` meets nothing solid.
export function sightClear(from: Point, to: Point, boxes = solids) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    dz = to.z - from.z;
  for (const b of boxes) {
    if (b.w >= 100 || b.d >= 100) continue;
    const e = extent(b);
    let t0 = 0,
      t1 = 1;
    for (const [o, d, lo, hi] of [
      [from.x, dx, e.x0 + 0.05, e.x1 - 0.05],
      [from.y, dy, e.y0 + 0.05, e.y1 - 0.05],
      [from.z, dz, e.z0 + 0.05, e.z1 - 0.05],
    ]) {
      if (Math.abs(d) < 1e-9) {
        if (o <= lo || o >= hi) {
          t0 = 2;
          break;
        }
        continue;
      }
      let a = (lo - o) / d,
        c = (hi - o) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, c);
      if (t0 > t1) break;
    }
    if (t0 <= t1) return false;
  }
  return true;
}
// Starting a grapple: the throw from the chest to the hanging point.
export const throwLine = (p: Point, a: Anchor) => ({
  from: { x: p.x, y: p.y + 1.4, z: p.z },
  to: { x: a.via.x, y: a.via.y + 1, z: a.via.z },
});
// One tick of a grapple under way. `end` lets go with a velocity, `done`
// stands the player on the roof. Returns true while the grapple holds.
export function grappleTick(
  p: Player,
  h: Hook,
  a: Anchor,
  c: Controls,
  began: boolean,
  end: (vx?: number, vy?: number, vz?: number) => boolean,
  done: () => void,
  path: Point[],
) {
  h.tick++;
  const t = grappleTuning;
  if (h.phase === "wind" || h.phase === "cast") {
    p.state = "GrappleWind";
    p.facing = Math.atan2(a.x - p.x, a.z - p.z);
    // Jump, or the key again, puts the hook away.
    if (c.jump || (c.use && !began)) return end(h.v.x, 0, h.v.z);
    // Walk on or come to rest while winding; off an edge, fall.
    const keep = h.swinging ? t.keep : 0;
    const k = h.swinging ? 1 : t.settle;
    h.v.x = h.swinging ? h.carried.x * keep : h.v.x * k;
    h.v.z = h.swinging ? h.carried.z * keep : h.v.z * k;
    // Short of running under the hook.
    if (Math.hypot(a.x - p.x, a.z - p.z) < 3) h.v.x = h.v.z = 0;
    const standing = c.advance({ x: p.x, y: p.y - 0.03, z: p.z }) < 0;
    p.grounded = standing;
    if (standing) h.v.y = 0;
    else h.v.y -= t.gravity * tick;
    const was = { x: p.x, y: p.y, z: p.z };
    if (
      c.advance({
        x: p.x + h.v.x * tick,
        y: p.y + h.v.y * tick,
        z: p.z + h.v.z * tick,
      }) < 0
    ) {
      h.v.x = h.v.z = 0;
      if (c.advance({ x: p.x, y: p.y + h.v.y * tick, z: p.z }) < 0) h.v.y = 0;
    }
    // Stood still at an edge rather than walk off it mid-throw: the swing
    // carries off it once the hook has caught.
    if (standing && (h.v.x || h.v.z)) {
      const moved = { x: p.x, y: p.y, z: p.z };
      if (c.advance({ x: p.x, y: p.y - 0.05, z: p.z }) === 1) {
        Object.assign(p, was);
        h.v.x = h.v.z = 0;
      } else Object.assign(p, moved);
    }
    if (h.phase === "wind" && h.tick >= h.wind) h.phase = "cast";
    if (h.phase === "cast" && h.tick >= h.wind + h.cast) {
      // Caught. From a run, swing; else reel straight in.
      p.grounded = false;
      p.state = "Grapple";
      const hand = hands(p);
      h.length = gap(a, hand);
      const flat = Math.hypot(a.x - p.x, a.z - p.z);
      if (h.swinging && flat > 3 && h.length > h.shortest + 1) {
        h.phase = "swing";
        // The run carries the swing out from the wall and back; across the
        // face of it, little, so it does not swing into the next house.
        const e = h.edge,
          side = h.carried.x * e.x + h.carried.z * e.z;
        h.v = {
          x: h.carried.x - e.x * side * (1 - t.across),
          y: h.v.y,
          z: h.carried.z - e.z * side * (1 - t.across),
        };
      } else {
        h.phase = "pull";
        path.splice(
          0,
          path.length,
          { ...a.via },
          { ...a.land, y: a.land.y + 0.02 },
        );
      }
    }
    return true;
  }
  p.state = "Grapple";
  if (h.phase === "swing") {
    p.facing = Math.atan2(a.x - p.x, a.z - p.z);
    if (c.jump || (c.use && !began)) return end(h.v.x, h.v.y + 2, h.v.z);
    // Across the wall the swing dies away.
    const e = h.edge,
      side = h.v.x * e.x + h.v.z * e.z;
    h.v.x -= e.x * side * t.damp;
    h.v.z -= e.z * side * t.damp;
    const s = swingStep(hands(p), h.v, h.length, a, h.shortest);
    h.v = s.v;
    h.length = s.length;
    h.swung++;
    const feet = { x: s.at.x, y: s.at.y - handReach, z: s.at.z };
    const blocked = c.advance(feet) < 0;
    const near = gap(p, a.via) < 0.7;
    if (
      blocked ||
      near ||
      h.length <= h.shortest + 0.02 ||
      h.swung >= t.swingFor * 60
    ) {
      // Into the straight pull from here: up to the hanging point and over
      // onto the roof.
      h.phase = "pull";
      path.splice(
        0,
        path.length,
        { ...a.via },
        { ...a.land, y: a.land.y + 0.02 },
      );
    }
    return true;
  }
  // The straight pull.
  if (!path.length) {
    done();
    return true;
  }
  const status = c.advance(path[0], t.pull * tick);
  if (status < 0) return end();
  if (status === 1) path.shift();
  if (c.jump) return end(0, 2, 0);
  if (!path.length) done();
  return true;
}
// Where the hook is drawn, given the hand: whirled round in a circle beside
// the body in the wind-up, flying out along a low arc in the throw, at the
// anchor once it has caught.
export function hookPoint(h: Hook, hand: Point, facing: number): Point {
  const t = grappleTuning,
    a = h.anchor;
  if (h.phase === "wind") {
    const k = Math.min(1, h.tick / h.wind),
      turn = spinAngle(k),
      fx = Math.sin(facing),
      fz = Math.cos(facing);
    // In the upright plane along the facing, a hand's breadth out to the
    // right: over the top and forward, like a lasso.
    const out = 0.08,
      c = Math.cos(turn) * t.spin,
      s = Math.sin(turn) * t.spin;
    return {
      x: hand.x + fz * out + fx * s,
      y: hand.y + c,
      z: hand.z - fx * out + fz * s,
    };
  }
  if (h.phase === "cast") {
    const k = Math.min(1, Math.max(0, (h.tick - h.wind) / h.cast)),
      e = 1 - Math.pow(1 - k, 1.6),
      lift = 4 * t.arc * k * (1 - k) * gap(hand, a);
    return {
      x: hand.x + (a.x - hand.x) * e,
      y: hand.y + (a.y - hand.y) * e + lift,
      z: hand.z + (a.z - hand.z) * e,
    };
  }
  return { ...a };
}
// The glint on anchor i at `time` seconds: a star that flashes for half a
// second and travels up the hook as it does, every few seconds, each
// anchor in its own time. `near` (in range and looked at) flashes it more
// often, larger and brighter; far off it is small and faint, and past 110 m
// it is not drawn. Strength 0 to 1, size in metres, `along` 0 to 1 up the
// hook.
export function glint(
  i: number,
  time: number,
  distance: number,
  near: boolean,
) {
  const period = near ? 1.8 : 4.2 + ((i * 0.618034) % 1) * 2.2,
    offset = ((i * 0.7548777) % 1) * period,
    u = ((((time + offset) % period) + period) % period) / 0.5;
  if (u >= 1 || distance > 110) return { strength: 0, size: 0, along: 0 };
  const flash = Math.sin(Math.PI * u) ** 2,
    far = Math.min(1, Math.max(0, (distance - 18) / 80));
  return {
    strength: flash * (near ? 1 : 0.55 * (1 - 0.6 * far)),
    size: near ? 1.1 : 0.45 + 0.016 * distance,
    along: u,
  };
}
// A four-pointed star with a soft core and fainter diagonals, as RGBA bytes
// on a square `size` pixels wide, for the glint sprite.
export function starTexture(size: number) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 - 1,
        y = ((j + 0.5) / size) * 2 - 1,
        r2 = x * x + y * y,
        u = (x + y) * Math.SQRT1_2,
        w = (x - y) * Math.SQRT1_2;
      const ray = (a: number, b: number) =>
        Math.exp(-Math.abs(a) * 12) * Math.exp(-b * b * 1.2);
      const v = Math.min(
        1,
        Math.exp(-r2 * 9) +
          0.3 * Math.exp(-r2 * 3) +
          (ray(x, y) + ray(y, x) + 0.35 * (ray(u, w) + ray(w, u))) *
            Math.max(0, 1 - Math.sqrt(r2)),
      );
      const o = (j * size + i) * 4;
      data[o] = 255;
      data[o + 1] = 238;
      data[o + 2] = 196;
      data[o + 3] = Math.round(255 * v);
    }
  return data;
}
// Whether a wall stands within `reach` metres ahead at the waist or the
// chest: there the grab key climbs rather than throws.
export function wallAhead(p: Point, yaw: number, reach = 2, boxes = solids) {
  const dx = Math.sin(yaw) * reach,
    dz = Math.cos(yaw) * reach;
  return [0.9, 1.5].some(
    (up) =>
      !sightClear(
        { x: p.x, y: p.y + up, z: p.z },
        { x: p.x + dx, y: p.y + up, z: p.z + dz },
        boxes,
      ),
  );
}
