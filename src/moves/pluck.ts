import type { Key, Source } from "../clips";

// Pulling a stuck arrow back out, right-handed, in three heights: one in
// the ground, one at chest height in a wall or a post, one high above.
// Each reaches out to the shaft (the hand is laid on it exactly by
// src/characterMotion.ts pluckHand), closes on it, tugs it free with a
// short jerk back at `pluckTug` (the arrow comes out on that frame, in
// src/combat.ts), and brings the hand back in as the body rises or
// settles. The clips own the legs: the player stands to pull.
//
// The low pull is a stoop into a split squat, the way an archer takes
// arrows out of the turf: the left foot forward and flat, the right knee
// dropping towards the ground with the heel up, the trunk folded forward
// over the front thigh and the head down to look at the shaft. The mid
// pull is a step in with the weight on the front foot and the arm out at
// chest height; the high one a reach up on the balls of the feet, the
// trunk upright and the head back.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
// The clip's length and the phase of the tug.
export const pluckSeconds = 0.7,
  pluckTug = 0.57;
// Standing at ease, as the idle.
const stand: Pose = {
  armL: [2, 0, -5],
  foreL: [-8],
  armR: [2, 0, 5],
  foreR: [-8],
  legL: [-1, 0, -2],
  legR: [-1, 0, 2],
};
// Reached out and holding the shaft, then the tug and the rise.
function pull(reached: Pose, tugged: Pose, rising: Pose): Source {
  return {
    seconds: pluckSeconds,
    events: [[pluckTug, "tug"]],
    keys: [
      at(0, stand),
      at(0.42, reached),
      // Closing the hand on the shaft: a moment's settle into it.
      at(0.52, {
        ...reached,
        root: [
          reached.root![0],
          reached.root![1] - 0.01,
          reached.root![2] + 0.005,
        ],
      }),
      at(pluckTug, reached),
      // The jerk: the weight back off the front foot, the elbow pulled
      // back past the trunk.
      at(0.66, tugged),
      at(0.82, rising),
      at(1, stand),
    ],
  };
}
export const pluck: { [name: string]: Source } = {
  pluckLow: pull(
    {
      root: [0.02, -0.46, 0.06],
      hips: [26, 8, 0],
      spine: [28, 4, 0],
      chest: [20, 6, 6],
      neck: [2],
      head: [14, -6],
      armR: [-58, 0, 14],
      foreR: [-12],
      handR: [8],
      armL: [-18, 0, -14],
      foreL: [-42],
      handL: [6],
      legL: [-112, 0, -6],
      shinL: [100],
      footL: [-14],
      legR: [-10, 0, 8],
      shinR: [90],
      footR: [34],
    },
    {
      root: [0.02, -0.43, 0.0],
      hips: [22, 4, 0],
      spine: [18, 0, 0],
      chest: [10, -4, 2],
      neck: [2],
      head: [14, -4],
      armR: [-30, 0, 18],
      foreR: [-58],
      handR: [-6],
      armL: [-16, 0, -16],
      foreL: [-40],
      handL: [6],
      legL: [-106, 0, -6],
      shinL: [96],
      footL: [-12],
      legR: [-6, 0, 8],
      shinR: [86],
      footR: [32],
    },
    {
      root: [0.01, -0.16, 0.0],
      hips: [10],
      spine: [6],
      chest: [2, -4],
      head: [6],
      armR: [-16, 0, 14],
      foreR: [-72],
      armL: [-6, 0, -10],
      foreL: [-24],
      legL: [-55, 0, -4],
      shinL: [65],
      footL: [-20],
      legR: [-4, 0, 4],
      shinR: [44],
      footR: [-4],
    },
  ),
  pluckMid: pull(
    {
      root: [0.01, -0.06, 0.08],
      hips: [6, 6, 0],
      spine: [6, 4, 0],
      chest: [4, 8, 4],
      head: [4, -8],
      armR: [-74, 0, 8],
      foreR: [-14],
      handR: [6],
      armL: [-10, 0, -12],
      foreL: [-30],
      legL: [-26, 0, -4],
      shinL: [22],
      footL: [-2],
      legR: [12, 0, 6],
      shinR: [14],
      footR: [-10],
    },
    {
      root: [0.01, -0.05, -0.02],
      hips: [2, 0, 0],
      spine: [0, -2, 0],
      chest: [-4, -6, 0],
      head: [2, -2],
      armR: [-46, 0, 20],
      foreR: [-74],
      handR: [-8],
      armL: [-8, 0, -14],
      foreL: [-30],
      legL: [-16, 0, -4],
      shinL: [16],
      footL: [0],
      legR: [8, 0, 6],
      shinR: [16],
      footR: [-6],
    },
    {
      root: [0, -0.02, 0],
      hips: [2],
      chest: [0, -4],
      armR: [-20, 0, 12],
      foreR: [-66],
      armL: [-2, 0, -8],
      foreL: [-16],
      legL: [-6, 0, -3],
      shinL: [8],
      legR: [2, 0, 3],
      shinR: [6],
    },
  ),
  pluckHigh: pull(
    {
      root: [0.01, 0.04, 0.04],
      hips: [-4, 4, 0],
      spine: [-6, 4, 0],
      chest: [-8, 8, 4],
      neck: [-6],
      head: [-18, -6],
      armR: [-150, 0, 14],
      foreR: [-10],
      handR: [6],
      armL: [-14, 0, -18],
      foreL: [-26],
      legL: [-8, 0, -4],
      shinL: [4],
      footL: [-16],
      legR: [10, 0, 5],
      shinR: [6],
      footR: [-28],
    },
    {
      root: [0.01, -0.03, -0.02],
      hips: [-2, 0, 0],
      spine: [-2, -2, 0],
      chest: [-4, -6, 2],
      neck: [-4],
      head: [-12, -2],
      armR: [-118, 0, 22],
      foreR: [-56],
      handR: [-8],
      armL: [-10, 0, -16],
      foreL: [-26],
      legL: [-12, 0, -4],
      shinL: [16],
      footL: [0],
      legR: [8, 0, 5],
      shinR: [14],
      footR: [-6],
    },
    {
      root: [0, -0.02, 0],
      chest: [-2, -4],
      head: [-4],
      armR: [-36, 0, 12],
      foreR: [-70],
      armL: [-4, 0, -8],
      foreL: [-16],
      legL: [-6, 0, -3],
      shinL: [8],
      legR: [2, 0, 3],
      shinR: [6],
    },
  ),
};
