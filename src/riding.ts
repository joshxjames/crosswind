import { carriedTo, reinEnd, stirrup, type HorsePose } from "./horseFigure";
import {
  conjugate,
  euler,
  index,
  multiply,
  nlerp,
  reach,
  rotate,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// A rider on the horse rather than above it: the hands on the reins and the
// feet in the stirrups wherever the stride takes them, and the back giving
// with the saddle so that the head stays nearly still.
export const ridingTuning = {
  // How much of the saddle's pitch the back takes up.
  give: 0.75,
  // The wrist from the end of the rein in the fist, and the ankle from the
  // tread the ball of the foot is on.
  wrist: [0.02, 0.035, -0.065] as Vec,
  ankle: [0, 0.1, -0.11] as Vec,
  // Heels a little lower than the toes, degrees.
  heel: -7,
};
// Where the figure stands about the horse, as `sitting` gives it.
export type Seat = { y: number; ahead: number; tilt: number };
// `k` is how far into the saddle they are: getting on, the hands and feet
// come to it over the last of the way.
export function ride(
  rig: Rig,
  pose: Pose,
  horse: HorsePose,
  seat: Seat,
  k = 1,
  // Off when the hands are busy, as with the hood.
  hands = true,
) {
  const T = ridingTuning,
    w = Math.max(0, (k - 0.8) / 0.2);
  if (w <= 0) return;
  // The back first, as the arms hang from it.
  const deg = (-seat.tilt * 180) / Math.PI,
    give = Math.max(-16, Math.min(16, deg * T.give)) * w;
  for (const [bone, share] of [
    [index.Spine, 0.4],
    [index.Chest, 0.35],
    [index.Neck, 0.25],
  ] as const)
    pose.q[bone] = multiply(euler(give * share), pose.q[bone]);
  // From the horse's space to the figure's, which is lifted and tipped.
  const back = euler(deg),
    local = (p: Vec): Vec =>
      rotate(back, [p[0], p[1] - seat.y, p[2] - seat.ahead]);
  const plus = (a: Vec, b: Vec, side: number): Vec => [
    a[0] + b[0] * side,
    a[1] + b[1],
    a[2] + b[2],
  ];
  for (const side of [-1, 1]) {
    const hand = carriedTo(horse, "Rein", [
        reinEnd.x * side,
        reinEnd.y,
        reinEnd.z,
      ]),
      tread = carriedTo(horse, "Body", [
        stirrup.x * side,
        stirrup.y,
        stirrup.z,
      ]);
    if (hands)
      reach(
        rig,
        pose,
        side < 0 ? index.LeftHand : index.RightHand,
        local(plus(hand, T.wrist, side)),
        [side * 0.35, -1, -0.45],
        w,
      );
    const foot = side < 0 ? index.LeftFoot : index.RightFoot;
    reach(
      rig,
      pose,
      foot,
      local(plus(tread, T.ankle, side)),
      [side * 0.62, 0.1, 1],
      w,
    );
    level(pose, foot, euler(T.heel + deg, side * 14), w);
  }
}
// Turns a foot to `turn` in the figure's own space, whatever the leg does.
function level(pose: Pose, foot: number, turn: Quat, w: number) {
  const shin = [index.Hips, foot - 2, foot - 1].reduce<Quat>(
    (q, b) => multiply(q, pose.q[b]),
    [0, 0, 0, 1],
  );
  pose.q[foot] = nlerp(pose.q[foot], multiply(conjugate(shin), turn), w);
}
// A carter on the bench: hips on it, knees bent over the edge and feet flat
// on the board, both hands before them on the reins.
export function drive(rig: Rig, pose: Pose, k = 1, hands = true) {
  const w = Math.max(0, (k - 0.5) / 0.5);
  if (w <= 0) return;
  const to = (bone: number, q: Quat) => {
    pose.q[bone] = nlerp(pose.q[bone], q, w);
  };
  pose.root = [
    pose.root[0] * (1 - w),
    pose.root[1] * (1 - w) + (0.47 - rig.offsets[0][1]) * w,
    pose.root[2] * (1 - w),
  ];
  to(index.Hips, euler(0));
  to(index.Spine, euler(5));
  to(index.Chest, euler(4));
  for (const side of [-1, 1]) {
    const left = side < 0;
    to(
      left ? index.LeftUpperLeg : index.RightUpperLeg,
      euler(-80, side * 9, side * 4),
    );
    to(left ? index.LeftLowerLeg : index.RightLowerLeg, euler(66));
    to(left ? index.LeftFoot : index.RightFoot, euler(14));
    if (hands)
      reach(
        rig,
        pose,
        left ? index.LeftHand : index.RightHand,
        [side * 0.12, 0.78, 0.4],
        [side * 0.5, -1, -0.4],
        w,
      );
  }
}
