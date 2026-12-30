import type { Player } from "./controller";
import { ladderTargets, rungAt, type Contact, type LadderLine } from "./ladder";
import { ladders } from "./rides";
import {
  conjugate,
  euler,
  fromAxes,
  handShape,
  index,
  multiply,
  nlerp,
  reach,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// The figure on a ladder (src/ladder.ts): hands and feet set on the rungs
// they hold, the hips low enough for the lower foot, swaying over the foot
// that bears the weight and leaning in. Drawn only; the ride moves the
// player. Taking hold eases in, and letting go eases out from where the
// limbs last held.
export const ladderPose = {
  // Seconds to take hold of the ladder, and to let go.
  ease: 0.2,
  // The hips sit at least this far below standing, and this far over what
  // the lower foot needs.
  crouch: 0.08,
  slack: 0.05,
  // Degrees the spine leans in to the ladder, metres the hips come in.
  lean: 5,
  in: 0.05,
  // From the ball of the foot back to the ankle, and the palm's thickness
  // and from the knuckles back to the wrist, on the reference figure.
  ball: 0.15,
  palm: 0.035,
  knuckle: 0.05,
};
type Targets = ReturnType<typeof ladderTargets>;
// The rung phase for the base clip, so that it too follows the height.
export function ladderPhase(p: Player) {
  const r = p.tr.ride;
  if (r?.kind !== "ladder") return undefined;
  return rungAt(ladders[r.index], p.y).phase;
}
export class LadderLimbs {
  private weight = 0;
  private last?: Targets;
  // Fits the pose for this frame. Returns whether it holds the ladder.
  apply(rig: Rig, pose: Pose, p: Player, dt: number) {
    const r = p.tr.ride,
      on = r?.kind === "ladder";
    if (on) {
      const l: LadderLine = ladders[r.index];
      this.last = ladderTargets(l, p.x, p.y, p.z);
    }
    this.weight = Math.min(
      1,
      Math.max(0, this.weight + ((on ? 1 : -1) * dt) / ladderPose.ease),
    );
    if (!this.last || this.weight <= 0) {
      this.last = undefined;
      return false;
    }
    const w = this.weight * this.weight * (3 - 2 * this.weight);
    fitLadder(rig, pose, p, this.last, w);
    return on;
  }
}
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
// An orthonormal turn with its Y axis along `along` and X as near `palm`.
function frame(along: Vec, palm: Vec): Quat {
  const y = unit(along),
    d = palm[0] * y[0] + palm[1] * y[1] + palm[2] * y[2],
    x = unit([palm[0] - d * y[0], palm[1] - d * y[1], palm[2] - d * y[2]]),
    z: Vec = [
      x[1] * y[2] - x[2] * y[1],
      x[2] * y[0] - x[0] * y[2],
      x[0] * y[1] - x[1] * y[0],
    ];
  return fromAxes(x, y, z);
}
// A world point in character space.
const local = (p: Player, c: Contact): Vec => {
  const dx = c.x - p.x,
    dz = c.z - p.z,
    cos = Math.cos(p.facing),
    sin = Math.sin(p.facing);
  return [dx * cos - dz * sin, c.y - p.y, dx * sin + dz * cos];
};
// The pose fitted to the ladder targets, by weight w.
export function fitLadder(
  rig: Rig,
  pose: Pose,
  p: Player,
  t: Targets,
  w: number,
) {
  const k = ladderPose,
    sc = rig.scale,
    feet = t.feet.map((f) => local(p, f)),
    hands = t.hands.map((h) => local(p, h));
  // Low enough for the lower foot to stand on its rung with the knee soft.
  const ankle = [
      index.Hips,
      index.LeftUpperLeg,
      index.LeftLowerLeg,
      index.LeftFoot,
    ]
      .map((i) => rig.offsets[i][1])
      .reduce((a, b) => a + b),
    lowest = Math.min(feet[0][1], feet[1][1]);
  const drop = Math.max(k.crouch * sc, k.slack * sc - lowest);
  pose.root[0] += t.sway * w;
  pose.root[1] -= drop * w;
  pose.root[2] += k.in * sc * w;
  pose.q[index.Spine] = nlerp(
    pose.q[index.Spine],
    multiply(euler(k.lean), pose.q[index.Spine]),
    w,
  );
  // Feet flat, the ball on the rung, the knee forward and a little out.
  [index.LeftFoot, index.RightFoot].forEach((foot, i) => {
    const side = i ? 1 : -1,
      f = feet[i];
    reach(
      rig,
      pose,
      foot,
      [f[0], f[1] + ankle, f[2] - k.ball * sc],
      [side * 0.25, 0.1, 1],
      w,
    );
    const s = solve(rig, pose);
    pose.q[foot] = nlerp(pose.q[foot], conjugate(s.turn[foot - 1]), w);
  });
  // Hands over the bar from behind and above it, the fingers round it, the
  // elbows out and down.
  [index.LeftHand, index.RightHand].forEach((hand, i) => {
    const side = i ? 1 : -1,
      h = hands[i],
      hold = w * t.hands[i].hold;
    if (hold <= 0) return;
    const s = solve(rig, pose),
      shoulder = s.at[hand - 2];
    const reachDir = unit([0, h[1] - shoulder[1], h[2] - shoulder[2]]),
      knuckle = unit([0, reachDir[1] * 0.5 + 0.15, reachDir[2] * 0.5 + 0.5]),
      palm: Vec = [0, -knuckle[2], knuckle[1]],
      wrist: Vec = [
        h[0],
        h[1] - palm[1] * k.palm * sc - knuckle[1] * k.knuckle * sc,
        h[2] - palm[2] * k.palm * sc - knuckle[2] * k.knuckle * sc,
      ];
    reach(rig, pose, hand, wrist, [side * 0.8, -0.5, -0.3], hold);
    const shape = handShape(rig, side),
      turn = multiply(
        frame(knuckle, palm),
        conjugate(frame(shape.knuckle, shape.palm)),
      ),
      after = solve(rig, pose);
    pose.q[hand] = multiply(
      conjugate(after.turn[hand - 1]),
      nlerp(after.turn[hand], turn, hold),
    );
  });
}
