// World-space foot locking: a post-pass after the clips and Grounding.
// Within a cyclic gait the feet are planted by construction, but starts,
// stops, turns on the spot, pivots and changes of clip slide them. Here a
// foot that comes to rest on the ground (low, and still in the world) is
// pinned where it landed, the leg bent to it (two-bone IK) and the foot kept
// at its world heading, until the clip lifts it (it rises, or races off) or
// the body has moved so far from it that it has to step: then it lets go
// over a moment, lifted a little on the way so it reads as a step. Two
// solves of the skeleton a figure a frame at most.
import {
  conjugate,
  index,
  multiply,
  parents,
  rotate,
  reach,
  restPose,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

export type Stance = { x: number; y: number; z: number; facing: number };
// The states in which the feet are on the ground and may be pinned.
export const lockable = new Set([
  "Idle",
  "Walk",
  "Run",
  "Sprint",
  "Crouch",
  "Sneak",
  "Land",
  "SoftLanding",
  "HardLand",
]);
const feet = [index.LeftFoot, index.RightFoot];
// Thresholds, for the 1.81 m reference figure (scaled by the rig): ankle
// height over its rest height to count as down and to count as lifted;
// world speed of the animated foot to come to rest, plus a share of the
// body's speed for a gait that does not quite match its ground speed; the
// speed at which a foot is taken to have lifted; the stretch from the
// animated foot at which a pinned foot has to step.
export const footLimits = {
  down: 0.06,
  lifted: 0.1,
  still: 0.45,
  stillShare: 0.15,
  off: 1.6,
  stretch: 0.26,
  // Seconds to let go, and how high a step lifts the foot.
  release: 0.14,
  // The ball of the foot ahead of the ankle, and below it by the ankle's
  // height.
  ball: 0.13,
  step: 0.07,
};
type Lock = {
  // Pinned: world position of the ankle and world heading of the foot.
  on: boolean;
  at: Vec;
  facing: number;
  // 1 pinned, falling to 0 while letting go.
  weight: number;
  // Letting go because the body moved on (a step), not because it lifted.
  stepping: boolean;
  // The animated foot last frame, in the world, for its speed.
  last: Vec;
  seen: boolean;
};
const lock = (): Lock => ({
  on: false,
  at: [0, 0, 0],
  facing: 0,
  weight: 0,
  stepping: false,
  last: [0, 0, 0],
  seen: false,
});
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yaw = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
function toWorld(s: Stance, v: Vec): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  return [s.x + v[0] * c + v[2] * n, s.y + v[1], s.z - v[0] * n + v[2] * c];
}
function toLocal(s: Stance, v: Vec): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing),
    x = v[0] - s.x,
    z = v[2] - s.z;
  return [x * c - z * n, v[1] - s.y, x * n + z * c];
}
export class FootLock {
  private locks = [lock(), lock()];
  // How much of the pass is applied: eases in and out with `on`.
  private weight = 0;
  private body: Vec = [0, 0, 0];
  private ankle = -1;
  // Whether each foot is pinned now (for tests and the debug overlay).
  get pinned() {
    return this.locks.map((l) => l.on);
  }
  clear() {
    for (const l of this.locks) {
      l.on = false;
      l.weight = 0;
      l.seen = false;
      l.stepping = false;
    }
  }
  // `on`: on the ground in a state the feet can be pinned in, not climbing,
  // riding, swimming, thrown or down.
  apply(rig: Rig, pose: Pose, dt: number, s: Stance, on: boolean) {
    if (this.ankle < 0)
      this.ankle = solve(rig, restPose()).at[index.LeftFoot][1];
    // In at once: a foot is pinned where it already is, so nothing jumps,
    // and pins left over from before are let go. Out over a moment.
    if (on && this.weight < 1) {
      this.clear();
      this.weight = 1;
    } else if (!on) this.weight *= Math.exp(-14 * dt);
    const moved = Math.hypot(s.x - this.body[0], s.z - this.body[2]),
      rose = Math.abs(s.y - this.body[1]);
    const bodySpeed = dt > 0 ? moved / dt : 0;
    this.body = [s.x, s.y, s.z];
    // Off the ground, or carried somewhere at once (a teleport, a cut).
    if (this.weight < 0.02 || moved > 2 || rose > 1) this.clear();
    if (this.weight < 0.02) return;
    const sc = rig.scale,
      L = footLimits;
    const solved = solve(rig, pose);
    let pinned = false;
    const goals: (Vec | undefined)[] = [undefined, undefined];
    const turns: number[] = [0, 0];
    feet.forEach((foot, i) => {
      const l = this.locks[i],
        local = solved.at[foot],
        world = toWorld(s, local);
      const speed =
        l.seen && dt > 0
          ? Math.hypot(world[0] - l.last[0], world[2] - l.last[2]) / dt
          : Infinity;
      l.last = world;
      l.seen = true;
      // The ankle's height over where it stands at rest (the stance's
      // ground, as Grounding has already lifted the feet onto steps).
      const height = local[1] - this.ankle;
      // The foot's heading in the world: its toe direction from the clip.
      const toe = rotateY(solved.turn[foot]);
      const heading = s.facing + toe;
      // What is pinned is the ball of the foot, across the ground: the
      // ankle takes its height from the clip, so the heel still rolls up
      // off the ground at the end of a stance instead of the leg being
      // stretched straight to hold the ankle down. The ankle goes where
      // the ball, the foot turned to its pinned heading, puts it.
      const turned = (twist: number) => multiply(yaw(twist), solved.turn[foot]);
      const ankleFrom = (ball: Vec, twist: number): Vec => {
        const o = rotate(turned(twist), [0, -this.ankle, L.ball * sc]);
        return [ball[0] - o[0], local[1], ball[2] - o[2]];
      };
      if (l.on) {
        const goal0 = ankleFrom(toLocal(s, l.at), wrap(l.facing - heading));
        const stretch = Math.hypot(goal0[0] - local[0], goal0[2] - local[2]);
        const other = this.locks[1 - i];
        if (height > L.lifted * sc || speed > L.off) {
          // The clip lifts it: let go towards where the clip has it.
          l.on = false;
          l.stepping = false;
        } else if (
          stretch > L.stretch * sc &&
          // One foot steps at a time: while the other is stepping (until it
          // is down again), this one waits, unless stretched far.
          (!(!other.on && other.stepping) || stretch > 1.6 * L.stretch * sc)
        ) {
          // The body has moved on from it: it steps.
          l.on = false;
          l.stepping = true;
        }
      } else if (
        l.weight <= 0 &&
        on &&
        height < L.down * sc &&
        speed < L.still + L.stillShare * bodySpeed
      ) {
        // Come to rest: pinned where it is, so nothing jumps.
        const o = rotate(solved.turn[foot], [0, -this.ankle, L.ball * sc]);
        l.on = true;
        l.at = toWorld(s, [local[0] + o[0], local[1] + o[1], local[2] + o[2]]);
        l.facing = heading;
        l.stepping = false;
      }
      if (l.on) l.weight = 1;
      else l.weight = Math.max(0, l.weight - dt / L.release);
      if (l.weight <= 0) return;
      const w = l.weight * this.weight;
      // While letting go, the pin slides to the animated foot (reach with a
      // part weight), lifted on the way when it is a step.
      turns[i] = wrap(l.facing - heading) * w;
      const goal = ankleFrom(toLocal(s, l.at), turns[i]);
      if (!l.on && l.stepping) {
        const t = 1 - l.weight;
        goal[1] += Math.sin(Math.PI * t) * L.step * sc;
      }
      goals[i] = goal;
      pinned = true;
    });
    if (!pinned) return;
    feet.forEach((foot, i) => {
      const goal = goals[i];
      if (!goal) return;
      const w = this.locks[i].weight * this.weight;
      reach(rig, pose, foot, goal, [0, 0.2, 1], ease(w));
    });
    // Keep a pinned foot's heading in the world while the body turns.
    if (!turns[0] && !turns[1]) return;
    const after = solve(rig, pose);
    feet.forEach((foot, i) => {
      if (!turns[i]) return;
      const want = multiply(yaw(turns[i]), after.turn[foot]);
      pose.q[foot] = multiply(conjugate(after.turn[parents[foot]]), want);
    });
  }
}
const ease = (t: number) => t * t * (3 - 2 * t);
// Heading of a joint's local +Z about the vertical, in character space.
function rotateY(q: Quat) {
  const [x, y, z, w] = q;
  // The rotated +Z axis: third column of the rotation matrix.
  const zx = 2 * (x * z + w * y),
    zz = 1 - 2 * (x * x + y * y);
  return Math.atan2(zx, zz);
}
