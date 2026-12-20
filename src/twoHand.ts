import { fist, palmGrip } from "./holster";
import {
  conjugate,
  index,
  length,
  multiply,
  nlerp,
  reach,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";

// The longsword's two-handed grip. The heavy blows, the overhead strike,
// the spin, the plunge, the guard and the parry take the left hand onto
// the hilt below the right, toward the pommel: every frame the left arm is
// solved from where the clip has put the right hand and the sword's grip
// axis, so the hands stay on the hilt through the swing whatever the blend.
// Each clip says through which part of it the off hand holds; it comes on
// and lets go over a short fade, and lighter cuts leave it free.

// How far down the grip from the right hand's place the left one closes,
// metres: a hand's breadth and a finger, between the right fist and the
// pommel (the leather runs from 0.06 m above the right hand's place to
// 0.175 m below it, the pommel 0.2 m below).
export const gripSpacing = 0.105;
// Phases of a clip in which the off hand is fully on the hilt, [on, off],
// coming on over `fade` before and letting go over it after. A whole
// looping clip held is [0, 1].
type Window = { on: number; off: number; fade: number };
const window = (on: number, off: number, fade = 0.08): Window => ({
  on,
  off,
  fade,
});
export const twoHanded: { [clip: string]: Window } = {
  // The combo's overhead finisher, wound up and chopped with both hands,
  // the left letting go in the lunge's follow-through.
  swordChop: window(0.26, 0.66, 0.1),
  swordCleave: window(0.2, 0.86, 0.12),
  swordOverhead: window(0.1, 0.9, 0.08),
  swordSpin: window(0.12, 1, 0.07),
  swordPlunge: window(0.1, 0.76, 0.06),
  // The guard held, and the parry snapping up and turning the blow aside.
  blockSword: window(0, 1, 0),
  parrySword: window(0, 1, 0),
};
// How much the off hand holds at `phase` of `clip`.
export function gripWeight(clip: string | undefined, phase = 0) {
  const w = clip ? twoHanded[clip] : undefined;
  if (!w) return 0;
  const ease = (u: number) => {
    const t = Math.min(1, Math.max(0, u));
    return t * t * (3 - 2 * t);
  };
  if (phase < w.on) return w.fade ? ease(1 - (w.on - phase) / w.fade) : 0;
  if (phase > w.off) return w.fade ? ease(1 - (phase - w.off) / w.fade) : 0;
  return 1;
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec): Vec => times(a, 1 / (length(a) || 1));
// A turn of `angle` radians about the unit `axis`.
const about = (axis: Vec, angle: number): Quat => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
const mirrorFore: Quat = [0, 1, 0, 0];
const angleOf = (q: Quat) => 2 * Math.acos(Math.min(1, Math.abs(q[3])));

// The sword as the right hand holds it in a solved pose: the point of the
// grip in the fist, the way the blade points and its turn.
export function hilt(rig: Rig, pose: Pose) {
  const s = solve(rig, pose),
    hand = s.turn[index.RightHand];
  const turn = multiply(hand, fist);
  return {
    at: add(s.at[index.RightHand], rotate(hand, palmGrip)),
    axis: rotate(turn, [0, 0, 1]),
    turn,
  };
}
// Where the left hand closes on the hilt, and its turn: the right hand's
// own, mirrored across the grip (a left hand is a right one mirrored
// across its own frame's YZ plane, the grip axis in that plane), rolled
// round the grip to whichever turn leaves the wrist least bent once the
// arm is fitted to it. Given the roll it took last frame, it keeps to that
// one unless another bends the wrist clearly less, so the hand does not
// flip round the grip between two turns that are nearly as good.
export function offHand(rig: Rig, pose: Pose, last?: number) {
  const h = hilt(rig, pose),
    s = solve(rig, pose),
    right = s.turn[index.RightHand],
    pole = leftPole(s);
  const at = sub(h.at, times(h.axis, gripSpacing));
  const work: Pose = { q: pose.q.slice(), root: pose.root };
  const fit = (roll: number) => {
    const turn = multiply(about(h.axis, roll), right),
      wrist = sub(at, rotate(turn, palmGrip));
    work.q = pose.q.slice();
    reach(rig, work, index.LeftHand, wrist, pole);
    // The turn is the right hand's, so it is measured against the left
    // forearm turned half round about its length, the mirror of it.
    const fore = multiply(
      solve(rig, work).turn[index.LeftLowerArm],
      mirrorFore,
    );
    return {
      roll,
      turn,
      wrist,
      bend: angleOf(multiply(conjugate(fore), turn)),
    };
  };
  // Settle on the least bent turn near `from`.
  const refine = (from: ReturnType<typeof fit>) => {
    let best = from;
    for (let step = Math.PI / 16; step > 0.01; step /= 2)
      for (const r of [best.roll - step, best.roll + step]) {
        const f = fit(r);
        if (f.bend < best.bend) best = f;
      }
    return best;
  };
  // A coarse sweep round the grip, then a finer one about the best.
  let coarse = fit(-Math.PI);
  for (let k = 1; k < 16; k++) {
    const f = fit(-Math.PI + (k * Math.PI) / 8);
    if (f.bend < coarse.bend) coarse = f;
  }
  let best = refine(coarse);
  if (last !== undefined) {
    const kept = refine(fit(last));
    if (kept.bend < best.bend + 0.2) best = kept;
  }
  return { at, ...best, pole, hilt: h };
}
// The left elbow mirrors the right across the chest, as two hands on one
// hilt hold them, and bends further down, out and forward, clear of it.
export function leftPole(s: Solved): Vec {
  const chest = s.turn[index.Chest],
    elbow = rotate(
      conjugate(chest),
      sub(s.at[index.RightLowerArm], s.at[index.RightUpperArm]),
    );
  const e = unit([-elbow[0], elbow[1], elbow[2]]);
  return rotate(chest, [e[0] - 0.55, e[1] - 0.4, e[2] + 0.2]);
}
// Put the left hand on the hilt, by `weight`. Where the hilt is further
// from the left shoulder than the arm reaches, the right arm brings it in
// toward the body, the sword keeping its turn, until both hands can hold
// it. Returns how far the left hand's grip ends from its place on the
// hilt, metres, and the roll round the grip it took.
export function holdHilt(rig: Rig, pose: Pose, weight: number, last?: number) {
  if (weight <= 0) return { gap: 0, roll: last };
  const arm =
    length(rig.offsets[index.LeftLowerArm]) +
    length(rig.offsets[index.LeftHand]);
  for (let i = 0; i < 3; i++) {
    const s = solve(rig, pose),
      want = offHand(rig, pose, last),
      shoulder = s.at[index.LeftUpperArm],
      gap = length(sub(want.wrist, shoulder)) - 0.97 * arm;
    if (gap <= 0) break;
    // Bring the sword in by the shortfall, scaled by the weight.
    // The right elbow bends down and out as it brings the hilt in, by
    // the chest, which a spin turns round.
    const shift = times(unit(sub(shoulder, want.wrist)), gap * weight);
    reach(
      rig,
      pose,
      index.RightHand,
      add(s.at[index.RightHand], shift),
      rotate(s.turn[index.Chest], [0.75, -0.55, -0.2]),
    );
  }
  const want = offHand(rig, pose, last);
  reach(rig, pose, index.LeftHand, want.wrist, want.pole, weight);
  const s = solve(rig, pose),
    turn = nlerp(s.turn[index.LeftHand], want.turn, Math.min(1, weight));
  pose.q[index.LeftHand] = multiply(
    conjugate(s.turn[index.LeftLowerArm]),
    turn,
  );
  const held = solve(rig, pose),
    grip = add(
      held.at[index.LeftHand],
      rotate(held.turn[index.LeftHand], palmGrip),
    );
  return { gap: length(sub(grip, want.at)), roll: want.roll };
}
// The off hand's hold, eased frame to frame so a change of clip that
// takes or frees it does not snap.
export class TwoHands {
  weight = 0;
  private roll?: number;
  update(dt: number, clip: string | undefined, phase = 0) {
    const want = gripWeight(clip, phase),
      most = dt / 0.08;
    this.weight += Math.max(-most, Math.min(most, want - this.weight));
    return this.weight;
  }
  apply(rig: Rig, pose: Pose) {
    const held = holdHilt(rig, pose, this.weight, this.roll);
    this.roll = this.weight > 0 ? held.roll : undefined;
    return held.gap;
  }
}
