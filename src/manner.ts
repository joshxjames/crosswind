import {
  euler,
  index,
  multiply,
  nlerp,
  type Pose,
  type Quat,
} from "./skeleton";

// Nobody walks quite like the next person. Each of the townsfolk and guards
// has a bearing of their own, laid over the shared stroll (src/locomotion.ts)
// and idle: how quick their steps are for their speed, how far their arms
// swing and whether one swings more, how upright they hold themselves, how
// much the hips and shoulders turn, and where they tend to look.
export type Manner = {
  // Step rate against the usual at any speed.
  quick: number;
  // Arm swing against the usual, left and right.
  left: number;
  right: number;
  // Forward stoop of the back, degrees (negative: chest out), and how far
  // the head tips down from level, degrees.
  stoop: number;
  chin: number;
  // Turn of the hips and shoulders against the usual.
  roll: number;
};
export const usual: Manner = {
  quick: 1,
  left: 1,
  right: 1,
  stoop: 0,
  chin: 0,
  roll: 1,
};
// Spread evenly over each range, from whole numbers that stay the same for
// a person: their look and where their rounds begin.
const mix = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function mannerOf(seed: number, guard = false): Manner {
  const at = (k: number, lo: number, hi: number) =>
    lo + mix(Math.imul(seed + 1, 7919) + k) * (hi - lo);
  const swing = at(1, guard ? 0.75 : 0.65, guard ? 1.05 : 1.25);
  // People swing one arm a little further, more often the left.
  const uneven = at(2, -0.08, 0.16);
  return {
    quick: at(3, 0.94, 1.07),
    left: swing * (1 + uneven),
    right: swing * (1 - uneven) * (guard ? 0.6 : 1),
    stoop: guard ? at(4, -2.5, 1) : at(4, -1.5, 5),
    chin: guard ? at(5, -9, -6) : at(5, -1, 4),
    roll: at(6, 0.75, 1.35),
  };
}
const hang = [-1, 1].map((side) => ({
  arm: euler(2, 0, side * 5),
  fore: euler(-15, side * -8),
}));
const scaled = (q: Quat, k: number): Quat => nlerp([0, 0, 0, 1], q, k);
// Lays a bearing over a pose, `w` of the way: the arms' swing only while
// walking.
export function carry(pose: Pose, m: Manner, w: number, walking: boolean) {
  if (walking) {
    [index.LeftUpperArm, index.RightUpperArm].forEach((arm, i) => {
      const k = 1 + ((i ? m.right : m.left) - 1) * w;
      pose.q[arm] = nlerp(hang[i].arm, pose.q[arm], k);
      pose.q[arm + 1] = nlerp(hang[i].fore, pose.q[arm + 1], k);
    });
    // The spine's own share of the turn; the head still faces ahead.
    const k = 1 + (m.roll - 1) * w;
    for (const b of [index.Spine, index.Chest, index.Neck, index.Head])
      pose.q[b] = scaled(pose.q[b], k);
  }
  const s = m.stoop * w;
  pose.q[index.Spine] = multiply(euler(s * 0.4), pose.q[index.Spine]);
  pose.q[index.Chest] = multiply(euler(s * 0.6), pose.q[index.Chest]);
  // The arms hang straight down whatever the back does, and the eyes stay
  // on the way ahead.
  for (const arm of [index.LeftUpperArm, index.RightUpperArm])
    pose.q[arm] = multiply(euler(-s), pose.q[arm]);
  pose.q[index.Neck] = multiply(euler(-s * 0.5), pose.q[index.Neck]);
  pose.q[index.Head] = multiply(
    euler(-s * 0.5 + m.chin * w),
    pose.q[index.Head],
  );
}
