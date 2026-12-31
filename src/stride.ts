import { gaits } from "./locomotion";
import {
  conjugate,
  fromAxes,
  euler,
  index,
  length,
  multiply,
  rotate,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// Stride warping and the lean into turns, for every figure that walks or
// runs on the procedural gaits (src/locomotion.ts): the player, civilians
// and guards alike.
//
// Stride warping. Real runners go faster with longer AND quicker steps, the
// stride growing faster than the cadence through the walk, jog and run and
// the cadence rising more near a sprint:
//
//   speed m/s   3     4     5     6     7     9     (running, reference leg)
//   steps/s     2.70  2.94  3.12  3.33  3.67  4.35
//   step m      1.11  1.36  1.60  1.80  1.91  2.07
//
// A cadence curve per family of gaits passes through each clip's own speed
// and step rate, so a clip plays unchanged at its own pace; at any other
// speed the clip plays at the curve's cadence and its steps are stretched or
// shortened about the ground contact to cover the rest, so a foot on the
// ground still moves back exactly as fast as the body goes forward. Between
// the jog and the run (one state, chosen by speed) the curve is shared, so
// cadence and step length carry on through the change. The running curve is
// a power law in each span between anchors: cadence ~ v^0.31 from the jog to
// the run (stride ~ v^0.69), v^0.66 from the run to the sprint, matching
// Dorn, Schache & Pandy 2012 (J Exp Biol 215:1944: below about 7 m/s speed
// comes mostly from stride length, above it from stride frequency) and
// Weyand et al. 2000 (J Appl Physiol 89:1991). The walk follows Grieve's
// stride length proportional to cadence (Grieve & Gear 1966, Ergonomics
// 9:379), cadence ~ v^0.45.
type Anchor = { pace: number; hz: number };
const anchor = (g: { pace: number; seconds: number }): Anchor => ({
  pace: g.pace,
  hz: 2 / g.seconds,
});
const families: { [clip: string]: { anchors: Anchor[]; low: number } } = {};
{
  const stroll = { anchors: [anchor(gaits.stroll)], low: 0.45 },
    walk = { anchors: [anchor(gaits.walk)], low: 0.45 },
    crouch = { anchors: [anchor(gaits.crouchWalk)], low: 0.45 },
    running = {
      anchors: [anchor(gaits.jog), anchor(gaits.run), anchor(gaits.sprint)],
      low: 0.31,
    };
  families.stroll = stroll;
  families.walk = walk;
  families.crouchWalk = crouch;
  families.jog = families.run = families.sprint = running;
}
// Steps a second at ground speed u (for the reference leg) on a family's
// curve: through each anchor, a power law between neighbours, and outside
// them the end span's exponent (or `low` below a lone anchor).
export function cadence(clip: string, u: number): number {
  const f = families[clip];
  if (!f) return 0;
  const a = f.anchors,
    v = Math.max(0.05, u);
  if (a.length === 1) return a[0].hz * Math.pow(v / a[0].pace, f.low);
  let i = 0;
  while (i < a.length - 2 && v > a[i + 1].pace) i++;
  const p = a[i],
    q = a[i + 1],
    k = Math.log(q.hz / p.hz) / Math.log(q.pace / p.pace);
  return p.hz * Math.pow(v / p.pace, k);
}
export const strideTuning = {
  // How far a stride is stretched or shortened at most, before playback
  // makes up the rest.
  least: 0.62,
  most: 1.42,
  // Playback rate limits.
  slow: 0.3,
  fast: 2,
  // Hips kept at least this far short of a straight leg, a share of it.
  reach: 0.985,
  // Steps stretch about this share of the touchdown distance ahead of the
  // hips.
  centre: 0.6,
};
export const warped = (clip: string) => clip in families;
// Playback rate for a gait clip at ground speed v on a figure whose legs
// are k times the reference figure's, the stretch of its steps, and the
// point (metres ahead of the hips) the steps stretch about. The clip, built
// for the figure, covers pace x k a cycle at rate 1; with the stretch and
// rate together the stance foot moves back at v. Figures of other sizes
// move alike at a like Froude number (Alexander 1989, Physiol Rev 69:1199):
// cadence in proportion to 1 / sqrt(k) at speeds in proportion to sqrt(k).
// Steps stretch mostly behind the body: as runners speed up, the foot
// lands only a little further ahead and leaves the ground further behind.
export function strideFor(
  clip: string,
  v: number,
  k = 1,
): { rate: number; stretch: number; centre: number } {
  const T = strideTuning,
    g = gaits[clip as keyof typeof gaits],
    root = Math.sqrt(k);
  const hz = cadence(clip, v / root) / root,
    want = (hz * g.seconds) / 2,
    pace = g.pace * k;
  const stretch = Math.min(
    T.most,
    Math.max(T.least, v / Math.max(1e-3, want * pace)),
  );
  const rate = Math.min(T.fast, Math.max(T.slow, v / (stretch * pace)));
  return { rate, stretch, centre: T.centre * g.plant * k };
}
// Sole of a figure, metres: ankle above the sole, heel behind it and ball
// ahead of it, as src/locomotion.ts builds the gaits with.
export type Sole = { depth: number; heel: number; ball: number };
const feet = [index.LeftFoot, index.RightFoot];
const spineChain = [
  index.Hips,
  index.Spine,
  index.Chest,
  index.Neck,
  index.Head,
];
// Scratch, reused: a figure is warped and leaned once a frame at most.
const goals: Vec[] = [
  [0, 0, 0],
  [0, 0, 0],
];
const turns: Quat[] = [
  [0, 0, 0, 1],
  [0, 0, 0, 1],
];
// The legs alone, forward: for each foot its hip joint, ankle and turn in
// the figure's space. Only the legs, as a full solve of the skeleton for
// each step would cost several times more, run for every figure in view.
type Leg = { hip: Vec; at: Vec; turn: Quat };
function legsOf(rig: Rig, pose: Pose): Leg[] {
  const o = rig.offsets,
    hips = pose.q[index.Hips],
    r = pose.root;
  const base: Vec = [o[0][0] + r[0], o[0][1] + r[1], o[0][2] + r[2]];
  return feet.map((foot) => {
    const upper = foot - 2,
      lower = foot - 1;
    const hip = add(base, rotate(hips, o[upper]));
    const t1 = multiply(hips, pose.q[upper]);
    const knee = add(hip, rotate(t1, o[lower]));
    const t2 = multiply(t1, pose.q[lower]);
    return {
      hip,
      at: add(knee, rotate(t2, o[foot])),
      turn: multiply(t2, pose.q[foot]),
    };
  });
}
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec, fallback: Vec): Vec => {
  const l = length(a);
  return l > 1e-8 ? scale(a, 1 / l) : fallback;
};
const pole: Vec = [0, 0.1, 1];
// Two-bone IK for a leg as skeleton.reach does it, from the hip joint the
// legs pass gave, the foot ending up turned `turn` in the figure's space.
function legReach(
  rig: Rig,
  pose: Pose,
  foot: number,
  hip: Vec,
  goal: Vec,
  turn: Quat,
) {
  const upper = foot - 2,
    lower = foot - 1;
  const l1 = length(rig.offsets[lower]),
    l2 = length(rig.offsets[foot]);
  const line = sub(goal, hip);
  const d = Math.min(
    l1 + l2 - 1e-4,
    Math.max(Math.abs(l1 - l2) + 1e-4, length(line)),
  );
  const dir = unit(line, [0, -1, 0]);
  let hinge = unit(cross(pole, dir), [1, 0, 0]);
  const toPole = unit(cross(dir, hinge), [0, 0, 1]);
  const cos = Math.min(
    1,
    Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)),
  );
  const sin = Math.sqrt(1 - cos * cos);
  const first = add(scale(dir, cos), scale(toPole, sin));
  const mid = add(hip, scale(first, l1));
  const second = unit(sub(add(hip, scale(dir, d)), mid), dir);
  const c = cross(hinge, scale(first, -1));
  if (c[0] * toPole[0] + c[1] * toPole[1] + c[2] * toPole[2] < 0)
    hinge = scale(hinge, -1);
  const frame = (along: Vec) => {
    const y = scale(along, -1);
    return fromAxes(hinge, y, cross(hinge, y));
  };
  const upperWorld = frame(first),
    lowerWorld = frame(second);
  pose.q[upper] = multiply(conjugate(pose.q[index.Hips]), upperWorld);
  pose.q[lower] = multiply(conjugate(upperWorld), lowerWorld);
  pose.q[foot] = multiply(conjugate(lowerWorld), turn);
}
// Where on the ground the heel is or would be: the heel itself while the
// foot is toes up or flat, the ball less the foot's length while it rolls on
// to the ball. Through a stance this point stays put on the ground, and it
// is continuous as the foot rolls from heel to ball.
function heelSpot(at: Vec, turn: Quat, sole: Sole) {
  const ahead = rotate(turn, [0, 0, 1]);
  if (ahead[1] >= 0)
    return at[2] + rotate(turn, [0, -sole.depth, -sole.heel])[2];
  return (
    at[2] + rotate(turn, [0, -sole.depth, sole.ball])[2] - sole.heel - sole.ball
  );
}
// Put both feet where `goals` say, the knees forward, each foot turned as
// `turns` say in the figure's space.
function plant(rig: Rig, pose: Pose) {
  const legs = legsOf(rig, pose);
  for (let i = 0; i < 2; i++)
    legReach(rig, pose, feet[i], legs[i].hip, goals[i], turns[i]);
}
// Yaw about the bone's own up axis, degrees, near enough for small turns.
const yawOf = (q: Quat) => (2 * Math.atan2(q[1], q[3]) * 180) / Math.PI;
// Stretch a gait pose's steps by `k` about the ground contact: each foot's
// ground point moves k times as far from `centre` (metres ahead of the
// hips), the hips come down where
// a longer step would straighten a leg, and the twist of pelvis against
// chest grows with the stride (shoulders turning against the hips). Feet
// keep their pitch, so the heel strike and the roll to the toe stay.
export function warpStride(
  rig: Rig,
  pose: Pose,
  k: number,
  sole: Sole,
  centre = 0,
) {
  if (Math.abs(k - 1) < 1e-3) return;
  const legs = legsOf(rig, pose);
  const l =
    (length(rig.offsets[index.LeftLowerLeg]) +
      length(rig.offsets[index.LeftFoot])) *
    strideTuning.reach;
  // How far the hips must come down for a foot at `p` from hip `h`.
  const need = (h: Vec, p: Vec) =>
    h[1] -
    p[1] -
    Math.sqrt(Math.max(0, l * l - (h[0] - p[0]) ** 2 - (h[2] - p[2]) ** 2));
  let before = 0,
    after = 0;
  // The ground under the figure: the lower sole.
  let ground = Infinity;
  for (const { at, turn } of legs) {
    ground = Math.min(
      ground,
      at[1] + rotate(turn, [0, -sole.depth, -sole.heel])[1],
      at[1] + rotate(turn, [0, -sole.depth, sole.ball])[1],
    );
  }
  for (let i = 0; i < 2; i++) {
    const { at, turn, hip } = legs[i];
    turns[i] = turn;
    const g = goals[i];
    g[0] = at[0];
    g[1] = at[1];
    g[2] = at[2] + (k - 1) * (heelSpot(at, turn, sole) - centre);
    // Only a foot on or near the ground holds the hips up; a swinging foot
    // out of reach just falls short.
    const low = Math.min(
      rotate(turn, [0, -sole.depth, -sole.heel])[1],
      rotate(turn, [0, -sole.depth, sole.ball])[1],
    );
    if (at[1] + low > ground + 0.02) continue;
    const was = Math.max(0, need(hip, at));
    before = Math.max(before, was);
    // A foot stretched out behind rolls further on to its ball, the heel
    // rising, before the hips come down for it, as a runner's does.
    if (g[2] < hip[2] && need(hip, g) > was) {
      const ball = rotate(turn, [0, -sole.depth, sole.ball]),
        bx = g[0] + ball[0],
        by = g[1] + ball[1],
        bz = g[2] + ball[2];
      for (let roll = 4; roll <= 36 && need(hip, g) > was; roll += 4) {
        const t = multiply(euler(roll), turn),
          b = rotate(t, [0, -sole.depth, sole.ball]);
        g[0] = bx - b[0];
        g[1] = by - b[1];
        g[2] = bz - b[2];
        turns[i] = t;
      }
    }
    after = Math.max(after, need(hip, g));
  }
  pose.root[1] -= Math.max(0, after - Math.max(0, before));
  // The twist down the spine, scaled with the stride. Neck and head turn
  // back by as much more, so the head still faces ahead.
  for (const bone of spineChain) {
    const yaw = yawOf(pose.q[bone]);
    pose.q[bone] = multiply(euler(0, yaw * (k - 1)), pose.q[bone]);
  }
  plant(rig, pose);
}
// The lean into turns and with changes of speed, from the figure's own
// motion: banked towards the centre of a turn by the lateral acceleration
// v x yaw rate (atan(a / g), as a runner on a curve leans), capped at 3
// degrees walking up to 14 at a sprint; forward when speeding up, back when
// braking, smoothed.
export const leanTuning = {
  // Share of the physical bank, and its cap from walking to sprinting.
  bank: 0.8,
  walkCap: 3,
  sprintCap: 14,
  walkSpeed: 1.5,
  sprintSpeed: 9,
  // Forward and back lean from acceleration: share of atan(a / g) and caps,
  // degrees.
  pitch: 0.5,
  forward: 7,
  back: 5,
  // Smoothing time constants, seconds: the turn rate and acceleration as
  // measured, and the lean itself.
  measure: 0.18,
  settle: 0.12,
  // Faster than this (radians a second) a facing change is a snap or a
  // teleport, not a turn.
  snap: 25,
};
const gravity = 9.81;
const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Lean {
  // Degrees: positive banks to the figure's right (+x), positive pitches
  // forward.
  bank = 0;
  pitch = 0;
  private facing?: number;
  private speed?: number;
  private turnRate = 0;
  private accel = 0;
  // Advance by dt seconds. `facing` in radians (increasing turns right),
  // `speed` in metres a second; `on` while the figure moves on its feet.
  update(dt: number, facing: number | undefined, speed: number, on: boolean) {
    const T = leanTuning;
    if (dt <= 0) return;
    let rate = 0,
      accel = 0;
    if (facing !== undefined && this.facing !== undefined) {
      rate = shortest(facing - this.facing) / dt;
      if (Math.abs(rate) > T.snap) rate = 0;
    }
    if (this.speed !== undefined) accel = (speed - this.speed) / dt;
    this.facing = facing;
    this.speed = speed;
    const m = 1 - Math.exp(-dt / T.measure);
    this.turnRate += (rate - this.turnRate) * m;
    this.accel += (accel - this.accel) * m;
    let bank = 0,
      pitch = 0;
    if (on) {
      const share = Math.min(
          1,
          Math.max(0, (speed - T.walkSpeed) / (T.sprintSpeed - T.walkSpeed)),
        ),
        cap = T.walkCap + (T.sprintCap - T.walkCap) * share;
      const lateral = speed * this.turnRate;
      bank = Math.max(
        -cap,
        Math.min(cap, (T.bank * Math.atan(lateral / gravity) * 180) / Math.PI),
      );
      pitch = Math.max(
        -T.back,
        Math.min(
          T.forward,
          (T.pitch * Math.atan(this.accel / gravity) * 180) / Math.PI,
        ),
      );
    }
    const k = 1 - Math.exp(-dt / T.settle);
    this.bank += (bank - this.bank) * k;
    this.pitch += (pitch - this.pitch) * k;
  }
  get active() {
    return Math.abs(this.bank) > 0.05 || Math.abs(this.pitch) > 0.05;
  }
}
// Lean a pose by `bank` and `pitch` degrees with the feet left where they
// are: the body tips over the feet, hips shifted towards the lean, pelvis
// and spine rolled with it, the head coming back part way to level, and the
// legs reaching back to the planted feet. The forward lean is mostly in the
// trunk, from the hips up.
export function applyLean(rig: Rig, pose: Pose, bank: number, pitch: number) {
  const legs = legsOf(rig, pose);
  for (let i = 0; i < 2; i++) {
    const at = legs[i].at,
      g = goals[i];
    g[0] = at[0];
    g[1] = at[1];
    g[2] = at[2];
    turns[i] = legs[i].turn;
  }
  // Hips over the ground between the feet, tipped by the bank.
  const ground = Math.min(goals[0][1], goals[1][1]) - 0.05,
    high = rig.offsets[index.Hips][1] + pose.root[1] - ground,
    b = (bank * Math.PI) / 180;
  pose.root[0] += high * Math.sin(b);
  pose.root[1] -= high * (1 - Math.cos(b));
  // Euler roll positive tips the top towards -x, so a bank right is a
  // negative roll.
  pose.q[index.Hips] = multiply(
    euler(pitch * 0.25, 0, -bank * 0.75),
    pose.q[index.Hips],
  );
  pose.q[index.Spine] = multiply(
    euler(pitch * 0.4, 0, -bank * 0.25),
    pose.q[index.Spine],
  );
  pose.q[index.Chest] = multiply(euler(pitch * 0.35), pose.q[index.Chest]);
  pose.q[index.Head] = multiply(
    euler(-pitch * 0.5, 0, bank * 0.4),
    pose.q[index.Head],
  );
  plant(rig, pose);
}
