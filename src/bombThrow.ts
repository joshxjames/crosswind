import type { Point } from "./controller";
import type { Box } from "./world";
import { clips } from "./clips";
import {
  lightCatch,
  lightSeconds,
  throwRelease,
  throwSeconds,
} from "./moves/bomb";
import {
  index,
  makeRig,
  multiply,
  referenceHeight,
  rotate,
  solve,
  type Quat,
  type Vec,
} from "./skeleton";
import { surfaceUnder, type Surface } from "./sound";

// Throwing a black powder bomb, and the bomb's flight and roll. Pure: no
// rendering. Combat (src/combat.ts) lights, cooks and throws; this solves
// the throw for the mark and steps the ball through the world, and the
// same step predicts the arc shown while winding up (src/bombArc.ts).

// The iron ball's radius in metres.
export const bombRadius = 0.13;
export const bombTuning = {
  // Real gravity, and light air drag: a = -drag |v| v (a 0.26 m iron ball
  // of a few kilograms).
  gravity: 9.81,
  drag: 0.006,
  // The hardest throw, metres a second, and the lob: degrees above level
  // for a throw at a mark level with the hand. A mark above or below
  // steepens or flattens it by a third of its own angle, from 25 to 70.
  speed: 15.5,
  loft: 40,
  // Ticks: the lighting clip's length and the tick of it the fuse catches
  // on (counting the key's tick as the first), the shortest wind-up from
  // the catch before a tapped throw goes, the throw clip's length, and the
  // fuse left when a bomb still held is thrown regardless, so it never
  // goes off in the hand.
  lightTicks: Math.round(lightSeconds * 60),
  catchTick: Math.round(lightCatch * lightSeconds * 60),
  minWindup: 15,
  throwTicks: Math.round(throwSeconds * 60),
  autoThrow: 60,
  // Into a surface slower than this (m/s), it stops bouncing and rolls.
  settle: 0.9,
  // The tumble an overhand throw gives it, radians a second.
  spin: 9,
};
// Ticks into the throw clip the bomb leaves the hand at: its release frame.
export const releaseTick = Math.round(throwRelease * bombTuning.throwTicks);
// How a surface takes a bomb: `bounce` the restitution of the speed into
// it, `grip` the share of the speed along it kept through an impact, and
// `roll` the rolling resistance (a share of gravity).
export type Ground = { bounce: number; grip: number; roll: number };
const grounds: { [S in Surface]: Ground } = {
  concrete: { bounce: 0.42, grip: 0.8, roll: 0.12 },
  metal: { bounce: 0.45, grip: 0.85, roll: 0.08 },
  wood: { bounce: 0.34, grip: 0.78, roll: 0.1 },
  grass: { bounce: 0.2, grip: 0.6, roll: 0.35 },
  soft: { bounce: 0.1, grip: 0.45, roll: 0.5 },
  water: { bounce: 0, grip: 0.2, roll: 1 },
};
// Pitched roofs are tiled: livelier than earth, rougher than paving.
const tiles: Ground = { bounce: 0.36, grip: 0.72, roll: 0.16 };
export function groundOf(b: Box, at: Point): Ground {
  if (b.angle && !b.built) return tiles;
  return grounds[surfaceUnder(at, b)];
}
// A ball in the world. `turn` is its orientation, `spin` its angular
// velocity (radians a second about each axis), `normal` the surface it
// rests or rolls on while `resting`.
export type BombBody = {
  origin: Point;
  velocity: Point;
  resting?: boolean;
  normal?: Point;
  ground?: Ground;
  turn?: Quat;
  spin?: Point;
};
export type Contact = { point: Point; body?: Box };
export type Caster = (origin: Point, d: Point, range: number) => Contact;
export type Impact = { point: Point; normal: Point; speed: number; body: Box };

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point, b: Point): Point => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const size = (a: Point) => Math.hypot(a.x, a.y, a.z);
const down = { x: 0, y: -1, z: 0 };

// The outward normal of the face of a box (pitched or not) nearest `p`.
export function normalAt(b: Box, p: Point): Point {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle),
    dy = p.y - b.y,
    run = b.cross ? p.x - b.x : p.z - b.z,
    across = b.cross ? p.z - b.z : p.x - b.x;
  const h = dy * c + run * s,
    deep = run * c - dy * s;
  const toAcross = b.w / 2 - Math.abs(across),
    toTop = b.h / 2 - Math.abs(h),
    toEnd = b.d / 2 - Math.abs(deep);
  let ny = 0,
    nrun = 0,
    nacross = 0;
  if (toTop <= toAcross && toTop <= toEnd) {
    const k = h < 0 ? -1 : 1;
    ny = c * k;
    nrun = s * k;
  } else if (toEnd <= toAcross) {
    const k = deep < 0 ? -1 : 1;
    ny = -s * k;
    nrun = c * k;
  } else nacross = across < 0 ? -1 : 1;
  return b.cross
    ? { x: nrun, y: ny, z: nacross }
    : { x: nacross, y: ny, z: nrun };
}
// Turn `q` on by the rotation `w` (radians a second) over `dt` seconds.
function spun(q: Quat, w: Point, dt: number): Quat {
  const rate = size(w),
    angle = rate * dt;
  if (angle < 1e-6) return q;
  const k = Math.sin(angle / 2) / rate;
  const n = multiply([w.x * k, w.y * k, w.z * k, Math.cos(angle / 2)], q);
  const l = Math.hypot(n[0], n[1], n[2], n[3]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l, n[3] / l];
}
// One tick of a bomb in the world. In the air it falls under gravity
// against air drag; it bounces off what it meets, reflecting the speed into
// the surface by that surface's restitution and losing some along it;
// slow enough, it stays on and rolls, pulled down slopes (5/7 of gravity
// along them, for a solid ball rolling) and slowed by rolling resistance,
// turning by the distance rolled over its radius. Returns the impact, if
// it struck anything this tick.
export function stepBomb(
  b: BombBody,
  cast: Caster,
  dt = 1 / 60,
): Impact | undefined {
  const { gravity: g, drag, settle } = bombTuning,
    v = b.velocity,
    o = b.origin,
    r = bombRadius;
  const on = b.resting ? b.normal : undefined;
  if (on) {
    const k = (5 / 7) * g * dt;
    // Gravity's part along the surface: (0, -g, 0) less its part into it.
    v.x += k * on.y * on.x;
    v.y += k * (on.y * on.y - 1);
    v.z += k * on.y * on.z;
    const into = dot(v, on);
    v.x -= into * on.x;
    v.y -= into * on.y;
    v.z -= into * on.z;
    const speed = size(v),
      slow = (b.ground?.roll ?? 0.12) * g * on.y * dt;
    const keep = speed > slow ? (speed - slow) / speed : 0;
    v.x *= keep;
    v.y *= keep;
    v.z *= keep;
  } else {
    v.y -= g * dt;
    const keep = 1 - drag * size(v) * dt;
    v.x *= keep;
    v.y *= keep;
    v.z *= keep;
  }
  let impact: Impact | undefined;
  const speed = size(v),
    length = speed * dt;
  if (length > 1e-7) {
    const d = { x: v.x / speed, y: v.y / speed, z: v.z / speed };
    const hit = cast(o, d, length + r);
    if (hit.body) {
      const n = normalAt(hit.body, hit.point),
        facing = -dot(d, n);
      // Up to where the ball touches the face, never back past the start.
      const reach = Math.hypot(
          hit.point.x - o.x,
          hit.point.y - o.y,
          hit.point.z - o.z,
        ),
        travel = Math.max(0, reach - r / Math.max(0.35, facing));
      o.x += d.x * travel;
      o.y += d.y * travel;
      o.z += d.z * travel;
      const into = dot(v, n);
      if (into < 0) {
        const ground = groundOf(hit.body, hit.point),
          hard = -into > settle || n.y < 0.5;
        // Rolling on into a rise keeps its speed along it; a real impact
        // scrubs some off.
        const grip = on && !hard ? 1 : ground.grip,
          bounce = hard ? ground.bounce : 0;
        const t = {
          x: v.x - into * n.x,
          y: v.y - into * n.y,
          z: v.z - into * n.z,
        };
        v.x = t.x * grip - into * bounce * n.x;
        v.y = t.y * grip - into * bounce * n.y;
        v.z = t.z * grip - into * bounce * n.z;
        impact = { point: hit.point, normal: n, speed: -into, body: hit.body };
      }
    } else {
      o.x += v.x * dt;
      o.y += v.y * dt;
      o.z += v.z * dt;
    }
  }
  // Is it sitting on something it can roll on?
  b.resting = false;
  const under = cast(o, down, r * 2.2 + 0.02);
  if (under.body) {
    const n = normalAt(under.body, under.point),
      clear = (o.y - under.point.y) * n.y;
    const into = dot(v, n);
    // Coming down hard, it is left for the next tick's sweep to bounce.
    if (
      n.y > 0.45 &&
      clear <= r + 0.012 &&
      into < settle / 2 &&
      into > -settle
    ) {
      o.y += (r - clear) / n.y;
      if (into < 0) {
        v.x -= into * n.x;
        v.y -= into * n.y;
        v.z -= into * n.z;
      }
      b.resting = true;
      b.normal = n;
      b.ground = groundOf(under.body, under.point);
    }
  }
  if (!b.resting) b.normal = undefined;
  // Rolling, it turns with the ground; in the air it keeps its tumble.
  if (b.resting && b.normal) {
    const w = cross(b.normal, v);
    b.spin = { x: w.x / r, y: w.y / r, z: w.z / r };
  }
  if (b.spin) b.turn = spun(b.turn ?? [0, 0, 0, 1], b.spin, dt);
  return impact;
}
// The launch velocity that carries a ball from `from` down onto `to` in a
// lob, with the same gravity and drag as the flight: the angle is the
// loft, steepened or flattened by a third of the angle to the mark, and the
// speed is searched for. Out of reach, it is the hardest throw towards
// the mark at that angle, or `rise` (radians above level) if that is
// steeper. `heading` is the way to throw when the mark is straight above
// or below.
export function solveLaunch(
  from: Point,
  to: Point,
  heading: number,
  rise = 0,
): { velocity: Point; reach: boolean } {
  const { gravity: g, drag, speed: most, loft } = bombTuning,
    dt = 1 / 60;
  const dx = to.x - from.x,
    dz = to.z - from.z,
    far = Math.hypot(dx, dz),
    dy = to.y - from.y;
  const ux = far > 0.05 ? dx / far : Math.sin(heading),
    uz = far > 0.05 ? dz / far : Math.cos(heading);
  const angle = Math.min(
    (70 * Math.PI) / 180,
    Math.max(
      (25 * Math.PI) / 180,
      (loft * Math.PI) / 180 + 0.35 * Math.atan2(dy, far),
    ),
  );
  // How far along it comes down through the mark's height, or -1 if it
  // never rises above it.
  const carry = (speed: number) => {
    let x = 0,
      y = 0,
      vx = speed * Math.cos(angle),
      vy = speed * Math.sin(angle),
      above = y > dy;
    for (let i = 0; i < 900; i++) {
      vy -= g * dt;
      const keep = 1 - drag * Math.hypot(vx, vy) * dt;
      vx *= keep;
      vy *= keep;
      const nx = x + vx * dt,
        ny = y + vy * dt;
      if (above && vy < 0 && ny <= dy)
        return x + ((nx - x) * (y - dy)) / (y - ny);
      above ||= ny > dy;
      x = nx;
      y = ny;
      if (vy < 0 && !above) return -1;
    }
    return -1;
  };
  const launch = (speed: number, a: number) => ({
    x: ux * speed * Math.cos(a),
    y: speed * Math.sin(a),
    z: uz * speed * Math.cos(a),
  });
  if (carry(most) < far)
    return { velocity: launch(most, Math.max(angle, rise)), reach: false };
  let lo = 0.2,
    hi = most;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (carry(mid) < far) lo = mid;
    else hi = mid;
  }
  return { velocity: launch(hi, angle), reach: true };
}
// The bomb's centre in the right palm, in the hand bone's frame (the palm
// faces the hand's -X), and the fuse's turn against the palm: out of the
// ball away from it.
export const palmBall: Vec = [-0.11, -0.07, 0];
export const palmFuse: Quat = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
// The same from the grip a weapon is held at (src/babylon.ts): 0.07 m
// down the hand from the wrist and 0.02 m to the back of it.
export const gripBall: Vec = [
  palmBall[0],
  palmBall[1] + 0.07,
  palmBall[2] - 0.02,
];
// Where the bomb is in the hand at `at` (the wrist, or the grip with
// `gripBall`), turned `turn`.
export function inHand(at: Point, turn: Quat, scale = 1, from = palmBall) {
  const o = rotate(turn, from);
  return {
    at: {
      x: at.x + o[0] * scale,
      y: at.y + o[1] * scale,
      z: at.z + o[2] * scale,
    },
    turn: multiply(turn, palmFuse),
  };
}
// The ball in the hand at the throw's release frame, in character space
// (feet at the origin, +Z forward), from the clip and the rig.
let released: Vec | undefined;
export function releaseOffset(): Vec {
  if (released) return released;
  const clip = clips.throw,
    key = clip.tracks.find((t) => Math.abs(t.t - throwRelease) < 1e-6)!;
  const rig = makeRig(referenceHeight),
    s = solve(rig, { q: key.q, root: key.root });
  const hand = index.RightHand,
    o = rotate(s.turn[hand], palmBall);
  return (released = [
    s.at[hand][0] + o[0],
    s.at[hand][1] + o[1],
    s.at[hand][2] + o[2],
  ]);
}
// That point in the world for a figure standing at `p`, `height` tall,
// facing `facing`. Crouched, the body is lower by as much.
export function releasePoint(
  p: Point & { height: number },
  facing: number,
): Point {
  const [x, y, z] = releaseOffset(),
    c = Math.cos(facing),
    s = Math.sin(facing);
  return {
    x: p.x + x * c + z * s,
    y: p.y + (y * Math.min(p.height, referenceHeight)) / referenceHeight,
    z: p.z - x * s + z * c,
  };
}
// The tumble a throw along `v` gives: backspin, with a little yaw.
export function throwSpin(v: Point): Point {
  const l = Math.hypot(v.x, v.z) || 1,
    k = bombTuning.spin;
  return { x: (v.z / l) * -k, y: 1.5, z: (v.x / l) * k };
}
// The cord's length above the ball with `fuse` ticks of `full` left to
// burn, and where its lit end is for a ball at `at` turned `turn`.
export const fuseLength = (fuse: number, full: number) =>
  0.03 + 0.09 * Math.max(0, fuse / full);
export function fuseTip(at: Point, turn: Quat, fuse: number, full: number) {
  const t = rotate(turn, [0, bombRadius + fuseLength(fuse, full), 0]);
  return { x: at.x + t[0], y: at.y + t[1], z: at.z + t[2] };
}
// The path a ball thrown from `from` at `velocity` will take, a point a
// tick, to the first impact and `after` ticks past it, and where it first
// lands: stepped exactly as a thrown bomb is.
export function predictArc(
  from: Point,
  velocity: Point,
  cast: Caster,
  after = 24,
  most = 240,
) {
  const b: BombBody = { origin: { ...from }, velocity: { ...velocity } },
    points: Point[] = [];
  let landing: Impact | undefined,
    hit = -1;
  for (let i = 0; i < most; i++) {
    const struck = stepBomb(b, cast);
    points.push({ ...b.origin });
    if (struck && !landing) {
      landing = struck;
      hit = i;
    }
    if (landing && i - hit >= after) break;
    if (b.resting && size(b.velocity) < 0.05) break;
  }
  // `hit` is the index of the point it first lands at.
  return { points, landing, hit };
}
