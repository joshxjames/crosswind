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

// The archer's form on top of the bow clips (src/moves/bow.ts), fitted to
// the figure each frame after the animator: the upper body pitched to the
// aim as one piece from the waist, so the bow arm, the drawing arm and the
// head keep their shape whether the shot goes up or down, and the string
// hand put on the nock wherever the draw has it. No rendering here, so the
// form can be tested against the figures' own meshes.

// Clips that aim the bow, and so follow the aim's pitch.
const aimed = new Set([
  "aim",
  "bowDraw",
  "bowHold",
  "bowTremble",
  "bowRelease",
  "bowQuickShot",
  "bowRunShot",
  "bowAirShot",
]);
// Clips with an arrow on the string and the string hand on it.
const onString = new Set(["aim", "bowDraw", "bowHold", "bowTremble"]);
// How the pitch is shared between the spine and the chest.
const spineShare = 0.35;
// The string at rest, this far behind the grip (bow frame, metres).
export const braceHeight = 0.215;
// The bow's grip in the right hand's frame, where the renderer puts it.
export const gripOffset: Vec = [0, -0.07, 0.02];
// The string fingers in the left hand's frame.
const fingers: Vec = [0, -0.075, 0.012];
// The anchor: under the jaw on the string side, in the head's
// frame on the reference figure.
const anchor: Vec = [-0.04, -0.02, 0.14];
// The arrow's 0.745 m: the longest draw leaves the head past the bow.
const longest = 0.7;
const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scaled = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
// The grip and the nock in character space, for a pose solved on `rig`:
// the bow upright and turned to the aim, the string `pull` of the way from
// rest to full draw. A full draw brings the nock back level with the
// anchor at the jaw, so each figure draws as far as its arms reach.
export function bowLine(rig: Rig, s: Solved, pitch: number, pull: number) {
  const grip = plus(
    s.at[index.RightHand],
    rotate(s.turn[index.RightHand], gripOffset),
  );
  const q = euler((pitch * 180) / Math.PI);
  const aim = rotate(q, [0, 0, 1]),
    jaw = plus(
      s.at[index.Head],
      rotate(s.turn[index.Head], scaled(anchor, rig.scale)),
    );
  const reach =
    (grip[0] - jaw[0]) * aim[0] +
    (grip[1] - jaw[1]) * aim[1] +
    (grip[2] - jaw[2]) * aim[2];
  const full = Math.min(longest, Math.max(braceHeight + 0.2, reach));
  const back = braceHeight + pull * (full - braceHeight);
  return { grip, back, nock: plus(grip, scaled(aim, -back)) };
}
// Where the string fingers of the left hand are.
export function stringFingers(rig: Rig, s: Solved): Vec {
  return plus(
    s.at[index.LeftHand],
    rotate(s.turn[index.LeftHand], scaled(fingers, rig.scale)),
  );
}
// Turn one bone by a rotation given in character space.
function turnBone(rig: Rig, pose: Pose, bone: number, by: number) {
  if (!by) return;
  const s = solve(rig, pose);
  const parent = s.turn[bone - 1];
  const lift = euler((by * 180) / Math.PI);
  pose.q[bone] = multiply(
    multiply(conjugate(parent), multiply(lift, parent)),
    pose.q[bone],
  );
}
// Two-bone reach for an arm. The solver keeps a limb's front on the side
// it bends towards, as a knee does; an elbow bends the other way, so the
// arm is turned half round about its own length after, which leaves the
// elbow and hand where they were and gives the elbow its own bend.
const half: Quat = [0, 1, 0, 0],
  unhalf: Quat = [0, -1, 0, 0];
export function reachArm(
  rig: Rig,
  pose: Pose,
  hand: number,
  target: Vec,
  pole: Vec,
  weight = 1,
) {
  if (weight <= 0) return;
  const lower = hand - 1,
    upper = hand - 2;
  const before = [pose.q[upper], pose.q[lower], pose.q[hand]];
  reach(rig, pose, hand, target, pole);
  pose.q[upper] = multiply(pose.q[upper], half);
  pose.q[lower] = multiply(multiply(unhalf, pose.q[lower]), half);
  pose.q[hand] = multiply(unhalf, pose.q[hand]);
  if (weight < 1)
    for (let i = 0; i < 3; i++)
      pose.q[upper + i] = nlerp(before[i], pose.q[upper + i], weight);
}
const ease = (t: number) => t * t * (3 - 2 * t);
export class BowForm {
  // How much of the form is on: the pitch, and the hand on the string.
  aim = 0;
  hold = 0;
  // How far behind the grip the nocked arrow sits, for the renderer.
  back = braceHeight;
  apply(
    rig: Rig,
    pose: Pose,
    dt: number,
    upper: string | undefined,
    pitch: number,
    string: { arrow: boolean; pull: number },
  ) {
    const aiming = aimed.has(upper ?? ""),
      holding = aiming && string.arrow && onString.has(upper ?? "");
    this.aim = Math.min(1, Math.max(0, this.aim + (aiming ? dt : -dt) / 0.1));
    // Off the string at once on a release; onto it as the clip comes in.
    this.hold = Math.min(
      1,
      Math.max(0, this.hold + (holding ? dt / 0.1 : -dt / 0.03)),
    );
    const a = ease(this.aim);
    if (a > 0 && pitch) {
      turnBone(rig, pose, index.Spine, pitch * spineShare * a);
      turnBone(rig, pose, index.Chest, pitch * (1 - spineShare) * a);
    }
    if (!string.arrow) return;
    const s = solve(rig, pose);
    const { nock, back } = bowLine(rig, s, pitch, string.pull);
    this.back = back;
    const h = ease(this.hold);
    if (h <= 0) return;
    // The wrist goes where it puts the string fingers on the nock, the
    // elbow staying on the side the clip has it.
    const tips = stringFingers(rig, s),
      wrist = s.at[index.LeftHand];
    const target = plus(nock, [
      wrist[0] - tips[0],
      wrist[1] - tips[1],
      wrist[2] - tips[2],
    ]);
    const shoulder = s.at[index.LeftUpperArm],
      elbow = s.at[index.LeftLowerArm];
    const pole: Vec = [
      elbow[0] - (shoulder[0] + target[0]) / 2,
      elbow[1] - (shoulder[1] + target[1]) / 2,
      elbow[2] - (shoulder[2] + target[2]) / 2,
    ];
    reachArm(rig, pose, index.LeftHand, target, pole, h);
  }
}
