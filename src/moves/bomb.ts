import type { Key, Source } from "../clips";

// Throwing a black powder bomb overhand, right-handed. The wind-up holds
// the lit bomb cocked behind the head: weight back on the right foot, the
// shoulders turned side-on, the upper arm out level with the shoulder and
// the forearm stood up behind it, and the left arm out in front pointing
// at the mark. The throw strides onto the left foot, turns the hips and
// then the shoulders through, and the arm whips over last, letting go high
// and in front of the head at `throwRelease`; the follow-through carries
// the hand down across the body and the back leg comes through.
// Before either, the bomb is lit: held in the right hand in front of the
// chest, fuse up, while the left brings a smouldering slow match up to
// the end of the fuse (laid on it exactly by src/characterMotion.ts
// lightHands); the head bends to watch, the fuse catches at `lightCatch`
// with a spit of sparks, the match hand comes away and the right arm
// swings back into the wind-up.
// Standing, the clips own the legs too; walking, the gait keeps them.
type Pose = Omit<Key, "t">;
const at = (t: number, p: Pose): Key => ({ t, ...p });
// The phase of the throw clip the bomb leaves the hand at, and its length.
export const throwRelease = 0.3,
  throwSeconds = 0.5;
// The lighting's length and the phase the fuse catches at.
export const lightSeconds = 0.6,
  lightCatch = 2 / 3;
// The bomb at the chest, the match coming to it.
const lighting: Pose = {
  root: [0, -0.02, 0.01],
  hips: [0, 4, 0],
  spine: [4, 2, 0],
  chest: [6, 4, 0],
  neck: [8],
  head: [16, -4],
  armR: [-34, 0, -6],
  foreR: [-96],
  handR: [-10],
  armL: [-40, 0, 6],
  foreL: [-100],
  handL: [10],
  legL: [-6, 0, -3],
  shinL: [6],
  legR: [2, 0, 4],
  shinR: [6],
};
const cocked: Pose = {
  root: [0, -0.035, -0.05],
  hips: [0, 18, 0],
  spine: [-4, 10, 0],
  chest: [-6, 22, -6],
  neck: [0, -12],
  head: [4, -20, 4],
  armR: [-90, 0, 108],
  foreR: [-105],
  handR: [-20],
  armL: [-84, -38, -4],
  foreL: [-14],
  handL: [0],
  legL: [-24, 0, -4],
  shinL: [14],
  footL: [8],
  legR: [8, 0, 7],
  shinR: [24],
  footR: [-12],
};
export const bomb: { [name: string]: Source } = {
  lightBomb: {
    seconds: lightSeconds,
    events: [[lightCatch, "catch"]],
    keys: [
      at(0, {
        armR: [-10, 0, 4],
        foreR: [-40],
        armL: [2, 0, -5],
        foreL: [-10],
      }),
      // The bomb comes up to the chest; the match hand follows it in.
      at(0.3, {
        ...lighting,
        armL: [-30, 0, 2],
        foreL: [-90],
      }),
      at(0.52, lighting),
      // Caught: the head starts back from the spit of sparks.
      at(lightCatch, { ...lighting, head: [10, -6], neck: [4] }),
      // The match hand drops away and the bomb goes back over the
      // shoulder, the weight onto the right foot.
      at(0.82, {
        root: [0, -0.03, -0.03],
        hips: [0, 12, 0],
        spine: [-2, 8, 0],
        chest: [-4, 16, -4],
        neck: [0, -8],
        head: [4, -14, 2],
        armR: [-80, 0, 70],
        foreR: [-112],
        handR: [-16],
        armL: [-60, -24, -4],
        foreL: [-30],
        legL: [-16, 0, -4],
        shinL: [12],
        footL: [6],
        legR: [6, 0, 6],
        shinR: [18],
        footR: [-8],
      }),
      at(1, cocked),
    ],
  },
  // Held drawn back, the fuse burning: a slow settle of the weight.
  windup: {
    seconds: 1.6,
    loop: true,
    keys: [
      at(0, cocked),
      at(0.5, {
        ...cocked,
        root: [0, -0.045, -0.055],
        chest: [-6, 27, -6],
        shinR: [27],
      }),
    ],
  },
  throw: {
    seconds: throwSeconds,
    events: [[throwRelease, "release"]],
    keys: [
      at(0, cocked),
      // The stride lands and the hips open; the arm lags behind, laid
      // back further as the chest is pulled round.
      at(0.16, {
        root: [0, -0.05, 0.02],
        hips: [0, 2, 0],
        spine: [-2, 8, 0],
        chest: [-8, 18, 4],
        neck: [0, -8],
        head: [2, -12, 0],
        armR: [-96, 18, 102],
        foreR: [-118],
        handR: [-30],
        armL: [-60, -20, -10],
        foreL: [-40],
        legL: [-30, 0, -4],
        shinL: [16],
        footL: [14],
        legR: [18, 0, 6],
        shinR: [22],
        footR: [-22],
      }),
      // Release: the chest has turned square and tipped away from the arm,
      // the arm is high and forward, nearly straight, the wrist snapping.
      at(throwRelease, {
        root: [0, -0.06, 0.07],
        hips: [0, -12, 0],
        spine: [6, -6, 0],
        chest: [10, -10, 14],
        neck: [0, 6],
        head: [-6, 10, -6],
        armR: [-165, 10, 30],
        foreR: [-18],
        handR: [16],
        armL: [-22, 10, -26],
        foreL: [-70],
        legL: [-36, 0, -4],
        shinL: [28],
        footL: [8],
        legR: [26, 0, 4],
        shinR: [30],
        footR: [-34],
      }),
      // Follow-through: down across the body, bent over the front leg,
      // the back leg swinging through.
      at(0.62, {
        root: [0, -0.07, 0.09],
        hips: [0, -22, 0],
        spine: [14, -14, 0],
        chest: [26, -26, 8],
        neck: [0, 10],
        head: [-18, 14, -4],
        armR: [-48, 0, -22],
        foreR: [-36],
        handR: [10],
        armL: [8, 0, -22],
        foreL: [-80],
        legL: [-42, 0, -4],
        shinL: [38],
        footL: [2],
        legR: [8, 0, 4],
        shinR: [52],
        footR: [-30],
      }),
      at(1, {
        root: [0, -0.02, 0.03],
        hips: [0, -10, 0],
        spine: [4, -4, 0],
        chest: [8, -8, 2],
        head: [-6, 6],
        armR: [-20, 0, 8],
        foreR: [-40],
        armL: [-4, 0, -12],
        foreL: [-40],
        legL: [-12, 0, -4],
        shinL: [12],
        footL: [0],
        legR: [2, 0, 4],
        shinR: [18],
        footR: [-10],
      }),
    ],
  },
};
