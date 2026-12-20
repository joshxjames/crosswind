import {
  conjugate,
  euler,
  index,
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
import { sheathTuning, type Carried } from "./sling";

// The sword's scabbard and the dagger's sheath, and the hand that puts each
// blade away and draws it again. Pure: the renderer places the meshes and
// the blade from what this works out, and the tests check it.
//
// A blade model has its grip at the origin and its point along +Z; the
// sheaths are made the same way, so a blade sits home when its frame is the
// sheath's.
export type Blade = Exclude<Carried, "bow">;
// Blades sit angled in the fist: the blade's turn is the hand's times this.
export const fist = euler(38);
// The grip in the hand's frame, from the hand joint.
export const palmGrip: Vec = [0, -0.07, 0.02];
// Where each sheath hangs, in the frame of the bone it is strapped to, for
// the 1.81 m reference figure: `mouth` where the blade goes in, `turn` the
// sheath's frame (Y X Z degrees, as euler) leaned over by `lean` degrees
// to the figure's left, `length` the sheath from its mouth.
//  - The sword rides across the back, its hilt up behind the right
//    shoulder and the scabbard running down to the left hip outside the
//    hood and cloak. On the left hip, where it hangs on a belt, a blade
//    this long meets the left arm as it swings and the hips and tunic of
//    some of the figures; across the back both arms and legs swing clear,
//    it reads from behind, and the draw goes up over the shoulder.
//  - The dagger lies across the small of the back on the belt, its hilt
//    to the right where the right hand reaches round for it and its point
//    to the left, above the seat and clear of both arms as they swing.
export const sheaths = {
  sword: {
    bone: index.Chest,
    mouth: [0.08, 0.3, -0.21] as Vec,
    turn: [100, 0, 0] as Vec,
    lean: 28,
    length: 1.1,
    // Where the blade's frame starts along its own +Z: the guard.
    guard: 0.085,
    width: 0.064,
    thick: 0.03,
  },
  dagger: {
    bone: index.Hips,
    mouth: [0.12, 0.1, -0.2] as Vec,
    turn: [0, -90, 90] as Vec,
    lean: -6,
    length: 0.42,
    guard: 0.06,
    width: 0.042,
    thick: 0.028,
  },
};
// The sheath's frame in character space for a figure posed as `solved`:
// where the blade's grip sits when it is home, and its turn.
export function seat(rig: Rig, solved: Solved, blade: Blade) {
  const k = sheaths[blade],
    hips = solved.turn[k.bone],
    turn = multiply(hips, multiply(euler(0, 0, -k.lean), euler(...k.turn)));
  const mouth = rotate(hips, [
    k.mouth[0] * rig.scale,
    k.mouth[1] * rig.scale,
    k.mouth[2] * rig.scale,
  ]);
  const back = rotate(turn, [0, 0, -k.guard]);
  const base = solved.at[k.bone];
  return {
    at: [
      base[0] + mouth[0] + back[0],
      base[1] + mouth[1] + back[1],
      base[2] + mouth[2] + back[2],
    ] as Vec,
    turn,
  };
}
type Place = { at: Vec; turn: Quat };
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
const along = (m: Place, d: number): Place => {
  const off = rotate(m.turn, [0, 0, d]);
  return {
    at: [m.at[0] + off[0], m.at[1] + off[1], m.at[2] + off[2]],
    turn: m.turn,
  };
};
// The blade's place for a sheathing at `pos`: in the hand, carried to the
// mouth of the sheath with the point turned into it (an arm's pull out
// along the sheath), slid home along it, and left there.
export function bladePlacement(
  blade: Blade,
  pos: number,
  hand: Place,
  home: Place,
): Place {
  const t = sheathTuning;
  if (pos <= 0) return hand;
  if (pos >= t.seated) return home;
  const out = along(home, -t.pull[blade]);
  if (pos >= t.mouth)
    return along(
      home,
      -t.pull[blade] * (1 - smooth((pos - t.mouth) / (t.seated - t.mouth))),
    );
  const k = smooth(pos / t.mouth);
  return {
    at: hand.at.map((v, i) => v + (out.at[i] - v) * k) as Vec,
    turn: nlerp(hand.turn, out.turn, k),
  };
}
// How much the hand holds the hilt through a sheathing at `pos`: all the
// way to the seat, letting go after.
export function holding(pos: number) {
  const t = sheathTuning;
  if (pos <= 0) return 0;
  return 1 - smooth((pos - t.seated) / (t.release - t.seated));
}
// The blade held in the right hand of a figure posed as `solved`.
export function inHand(solved: Solved): Place {
  const turn = solved.turn[index.RightHand],
    at = solved.at[index.RightHand],
    grip = rotate(turn, palmGrip);
  return {
    at: [at[0] + grip[0], at[1] + grip[1], at[2] + grip[2]],
    turn: multiply(turn, fist),
  };
}
// Put the hand on the blade for a sheathing at `pos`, in place on `pose`:
// the right hand on the hilt wherever the blade is, its palm turned to it.
// Says where the blade and the sheath are, in character space.
export function sheathHands(rig: Rig, pose: Pose, blade: Blade, pos: number) {
  const before = solve(rig, pose),
    home = seat(rig, before, blade);
  const at = bladePlacement(blade, pos, inHand(before), home);
  const w = holding(pos);
  if (w > 0 && pos > 0) {
    const hand = multiply(at.turn, conjugate(fist)),
      grip = rotate(hand, palmGrip);
    const target: Vec = [
      at.at[0] - grip[0],
      at.at[1] - grip[1],
      at.at[2] - grip[2],
    ];
    // Up over the shoulder for the sword the elbow goes up and out; round
    // to the back for the dagger it goes out and back.
    const pole: Vec = blade === "sword" ? [0.7, 0.5, 0.3] : [0.7, 0.1, -0.7];
    reach(rig, pose, index.RightHand, target, pole, w);
    const s = solve(rig, pose),
      local = multiply(conjugate(s.turn[index.RightLowerArm]), hand);
    pose.q[index.RightHand] = nlerp(pose.q[index.RightHand], local, w);
  }
  return { blade: at, sheath: home };
}
