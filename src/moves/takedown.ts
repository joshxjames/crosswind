import type { Key, Source } from "../clips";

// Paired takedown clips (src/takedown.ts): one for the player and one for
// the target, played together at the same progress, the player standing
// behind the target facing the same way. Both are whole-body clips on the
// base layer. The player's hands are laid on the target as the clip plays
// (src/takedownPose.ts), so these give the body, the legs and roughly
// where the arms go; the reach for the mouth, the neck or the shoulder is
// finished there.
//
// Every target clip ends the same way: the knees go, then the body folds
// forward onto its face and lies there.
type Part = Omit<Key, "t">;
const k = (t: number, ...parts: Part[]): Key => Object.assign({ t }, ...parts);

// Standing as the idle stands, for the first key of a target's clip.
const stood: Part = {
  armL: [2, 0, -5],
  foreL: [-8],
  armR: [2, 0, 5],
  foreR: [-8],
  legL: [-1, 0, -2],
  legR: [-1, 0, 2],
};
// Limp: the arms hang, the head drops.
const limp: Part = {
  spine: [10],
  chest: [12],
  neck: [10],
  head: [22],
  armL: [6, 0, -8],
  foreL: [-14],
  armR: [6, 0, 8],
  foreR: [-14],
};
// On both knees, slumped forward.
const kneeling: Part = {
  root: [0, -0.44, 0.02],
  hips: [14],
  spine: [16],
  chest: [16],
  neck: [10],
  head: [26],
  armL: [-16, 0, -10],
  foreL: [-20],
  armR: [-16, 0, 10],
  foreR: [-20],
  legL: [-14, 0, -4],
  shinL: [100],
  footL: [30],
  legR: [-14, 0, 4],
  shinR: [100],
  footR: [30],
};
// Half way down onto the face, the hands going out to the ground.
const pitching: Part = {
  root: [0, -0.6, 0.3],
  hips: [52],
  spine: [10],
  chest: [8],
  neck: [4],
  head: [6, 30],
  armL: [-60, 0, -24],
  foreL: [-30],
  armR: [-56, 0, 22],
  foreR: [-26],
  legL: [-48, 0, -4],
  shinL: [104],
  footL: [30],
  legR: [-48, 0, 4],
  shinR: [100],
  footR: [30],
};
// Face down on the ground, head turned to one side.
export const facedown: Part = {
  root: [0, -0.8, 0.5],
  hips: [86],
  spine: [2],
  chest: [2],
  neck: [-6],
  head: [-14, 70, 0],
  armL: [-10, 0, -28],
  foreL: [-22],
  armR: [-16, 0, 30],
  foreR: [-30],
  handR: [0, 0, 20],
  legL: [-4, 0, -6],
  shinL: [12],
  footL: [40],
  legR: [-10, 0, 8],
  shinR: [24],
  footR: [40],
};
// The way down from `t`, the last third or so of a target's clip.
const collapse = (t: number) => [
  k(t, kneeling),
  k(t + (1 - t) * 0.5, pitching),
  k(t + (1 - t) * 0.82, facedown, { root: [0, -0.79, 0.5] }),
  k(1, facedown),
];
// The player: feet apart, knees soft, close in behind.
const braced: Part = {
  root: [0, -0.06, 0],
  hips: [0, 6],
  spine: [8],
  chest: [6],
  legL: [-18, 0, -6],
  shinL: [24],
  footL: [-6],
  legR: [12, 0, 8],
  shinR: [20],
  footR: [-14],
};
// Down on one knee beside the body, then stood up again.
const kneelBeside: Part = {
  root: [0, -0.5, 0.04],
  hips: [18],
  spine: [16],
  chest: [14],
  head: [16],
  legL: [-84, 0, -6],
  shinL: [92],
  footL: [-8],
  legR: [-2, 0, 8],
  shinR: [112],
  footR: [40],
};
const rising: Part = {
  root: [0, -0.18, 0],
  hips: [6],
  spine: [8],
  chest: [6],
  legL: [-30, 0, -6],
  shinL: [44],
  footL: [-10],
  legR: [10, 0, 6],
  shinR: [34],
  footR: [-16],
};
const stand: Part = {
  armL: [2, 0, -6],
  foreL: [-16],
  armR: [2, 0, 8],
  foreR: [-30],
};
// The neck snap: a long step behind, upright, the right hand cupping the
// chin from the right and the left on the back of the head, the arms doing
// the reach so the chest stays clear of the target's back. The hands are
// finished against the target as it plays (src/takedownPose.ts).
const snapHold: Part = {
  root: [0.07, -0.04, 0],
  hips: [0, -8],
  spine: [-10, -4],
  chest: [-6, -25],
  neck: [2, 8],
  head: [-5, 10, 4],
  legL: [2, 0, -8],
  shinL: [14],
  footL: [-12],
  legR: [18, 0, 8],
  shinR: [16],
  footR: [-14],
  armR: [-70, 20, 20],
  foreR: [-84],
  armL: [-104, -10, -24],
  foreL: [-86],
};
// The target, its chin pulled up and back by the hand under it: tipped
// back onto its heels at the knees, the head back, both hands up at the
// wrist under its jaw.
const chinHeld: Part = {
  root: [0, -0.18, 0.04],
  hips: [8],
  spine: [-4],
  chest: [-6],
  neck: [-28],
  head: [-2],
  armL: [-100, 10, 24],
  foreL: [-118],
  armR: [-84, -10, -24],
  foreR: [-104],
  legL: [-40, 0, -4],
  shinL: [76],
  footL: [-30],
  legR: [-34, 0, 4],
  shinR: [74],
  footR: [-34],
};
const chinKicking: Part = {
  ...chinHeld,
  root: [0, -0.19, 0.03],
  legL: [-46, 0, -6],
  shinL: [54],
  footL: [10],
  armL: [-96, 16, 18],
  armR: [-114, -6, -16],
};
// The sleeper hold on a townsperson, a head shorter: the same choke, the
// player more upright over them.
const sleeperChoke: Part = {
  root: [0.03, 0.06, 0.05],
  hips: [-8, -6],
  spine: [4, -14, 1],
  chest: [7, -15, 9],
  neck: [12, 32, 16],
  head: [-25, -10, 1],
  legL: [4, 0, -8],
  shinL: [24],
  footL: [-12],
  legR: [25, 0, 8],
  shinR: [13],
  footR: [-14],
  armR: [-84, 30, 26],
  foreR: [-112],
  handR: [0, 0, -20],
  armL: [-110, -10, -30],
  foreL: [-100],
};
const sleeperClawing: Part = {
  root: [0, -0.09, -0.02],
  spine: [-10],
  chest: [1],
  neck: [-5],
  head: [-2],
  armL: [-112, 10, 16],
  foreL: [-110],
  armR: [-112, -10, -16],
  foreR: [-110],
  legL: [-30, 0, -4],
  shinL: [57],
  legR: [-16, 0, 4],
  shinR: [63],
  hips: [6],
};
const sleeperKicking: Part = {
  ...sleeperClawing,
  root: [0, -0.07, -0.06],
  legL: [-40, 0, -6],
  shinL: [49],
  footL: [10],
  armL: [-104, 16, 10],
  armR: [-118, -6, -20],
};
// The dagger hold: close in behind the target's left shoulder, upright and
// leaning back a little, the left shoulder turned forward to reach round
// its head, the head tipped away to the right, the feet square and clear
// of the target's heels.
const daggerHold: Part = {
  root: [-0.12, 0, 0],
  hips: [0, 6],
  spine: [-8, 8, -2],
  chest: [-4, 20, -4],
  neck: [-8, -13, -9],
  head: [-11, 14, 0],
  legL: [-4, 0, -10],
  shinL: [14],
  footL: [-8],
  legR: [14, 0, 8],
  shinR: [20],
  footR: [-14],
};
// The aerial: landed in a crouch a step behind the target, the blade up.
const aerialLanding: Part = {
  root: [0, -0.26, 0],
  hips: [10],
  spine: [2],
  chest: [2],
  head: [4],
  legL: [-50, 0, -8],
  shinL: [100],
  footL: [-20],
  legR: [-36, 0, 8],
  shinR: [110],
  footR: [-10],
  armL: [-80, 0, -24],
  foreL: [-30],
  armR: [-150, 0, 20],
  foreR: [-60],
};
// Pinned: the right knee on the small of the back, the shin over the
// seat, the left foot on the ground beside the legs, leant over the body.
const aerialPin: Part = {
  root: [-0.15, -0.17, 0],
  hips: [25],
  spine: [20],
  chest: [24],
  head: [10],
  legR: [-70, 0, 8],
  shinR: [145],
  footR: [20],
  legL: [-48, 0, -27],
  shinL: [92],
  footL: [-10],
  armL: [-50, 0, -20],
  foreL: [-30],
  armR: [-70, 0, 10],
  foreR: [-10],
};
// Risen beside the body, clear of its legs.
const aerialAside: Part = {
  root: [-0.55, -0.1, 0],
  hips: [8],
  spine: [8],
  chest: [6],
  legL: [-20, 0, -4],
  shinL: [30],
  footL: [-10],
  legR: [-4, 0, 2],
  shinR: [24],
  footR: [-14],
  armL: [-20, 0, -14],
  foreL: [-30],
  armR: [-20, 0, 14],
  foreR: [-40],
};
// The target at the stab: pulled back and down onto bent knees, the hands
// up at the arm over its mouth.
const daggerStabbed: Part = {
  root: [0, -0.19, 0.05],
  hips: [-2],
  spine: [-5],
  chest: [-5, 0, -2],
  neck: [-4],
  head: [-6, -10, -4],
  armL: [-46, 0, 20],
  foreL: [-96],
  armR: [-40, 0, -18],
  foreR: [-92],
  legL: [-43, 0, -4],
  shinL: [84],
  footL: [-34],
  legR: [-38, 0, 4],
  shinR: [80],
  footR: [-34],
};
export const takedown: { [name: string]: Source } = {
  // The dagger: the left hand over the mouth, pulling the head back and
  // down, the blade into the side of the neck, then a step back and down on
  // one knee beside the falling body.
  tdDagger: {
    seconds: 100 / 60,
    keys: [
      // The left arm swung wide round the head as the hand comes to the
      // mouth.
      k(0, braced, daggerHold, {
        armL: [-50, -50, -130],
        foreL: [-10],
        armR: [-40, 10, 40],
        foreR: [-110],
      }),
      k(0.12, braced, daggerHold, {
        armL: [-120, -14, -40],
        foreL: [-90],
        armR: [-62, 30, 48],
        foreR: [-120],
        handR: [0, 0, 180],
      }),
      k(0.34, braced, daggerHold, {
        spine: [-8, 4, -2],
        chest: [-4, 12, -4],
        armL: [-90, 0, -90],
        foreL: [-50],
        armR: [-96, 10, 26],
        foreR: [-70],
        handR: [0, 0, 180],
      }),
      k(0.5, braced, {
        root: [0, -0.16, 0],
        legL: [-6, 0, -10],
        shinL: [30],
        legR: [4, 0, 8],
        shinR: [30],
        spine: [-4],
        chest: [-2, -6],
        head: [10],
        armL: [-30, -20, -70],
        foreL: [-40],
        armR: [-80, 10, 24],
        foreR: [-80],
        handR: [0, 0, 180],
      }),
      // Down on one knee, the forward knee turned out past the body's feet.
      k(0.7, kneelBeside, {
        legL: [-84, -28, -6],
        armL: [-60, 0, -14],
        foreL: [-50],
        armR: [-50, 0, 20],
        foreR: [-70],
      }),
      k(0.86, rising, stand),
      k(1, stand),
    ],
  },
  tdDaggerVictim: {
    seconds: 100 / 60,
    keys: [
      k(0, stood, { root: [0, 0, 0.04] }),
      k(0.1, {
        root: [0, -0.18, 0.05],
        hips: [-2],
        spine: [-5],
        chest: [-5],
        neck: [-4],
        head: [-6, -8],
        armL: [-40, 0, 24],
        foreL: [-100],
        armR: [-36, 0, -20],
        foreR: [-96],
        // Knees giving as the head is pulled back and down.
        legL: [-42, 0, -4],
        shinL: [80],
        footL: [-32],
        legR: [-36, 0, 4],
        shinR: [76],
        footR: [-32],
      }),
      k(0.34, daggerStabbed),
      // Held still on the blade while the hand comes off the mouth.
      k(0.38, daggerStabbed),
      k(0.48, limp, {
        root: [0, -0.16, 0.03],
        armL: [-14, 0, -8],
        armR: [-14, 0, 8],
        head: [8, -10],
        legL: [-20, 0, -4],
        shinL: [40],
        legR: [-16, 0, 4],
        shinR: [36],
      }),
      ...collapse(0.64),
    ],
  },
  // The sword: the left hand on the shoulder, the blade drawn back low at
  // the hip and run through the back, held, then drawn out.
  tdSword: {
    seconds: 104 / 60,
    keys: [
      k(0, braced, {
        armL: [-80, 0, -10],
        foreL: [-30],
        armR: [24, 10, 24],
        foreR: [-70],
      }),
      k(0.18, braced, {
        root: [0, -0.1, -0.04],
        hips: [0, 24],
        spine: [4, 10],
        chest: [4, 14],
        armL: [-78, 0, -6],
        foreL: [-34],
        armR: [30, 30, 26],
        foreR: [-100],
        handR: [-40],
      }),
      k(0.29, braced, {
        root: [0, -0.14, 0.1],
        hips: [0, -14],
        spine: [10, -10],
        chest: [12, -12],
        legL: [-34, 0, -6],
        shinL: [40],
        legR: [22, 0, 8],
        shinR: [16],
        armL: [-74, 0, -8],
        foreL: [-40],
        armR: [-70, 0, 4],
        foreR: [-10],
        handR: [-46],
      }),
      k(0.5, braced, {
        root: [0, -0.14, 0.1],
        hips: [0, -12],
        spine: [10, -8],
        chest: [12, -10],
        legL: [-34, 0, -6],
        shinL: [40],
        legR: [22, 0, 8],
        shinR: [16],
        armL: [-72, 0, -8],
        foreL: [-44],
        armR: [-66, 0, 4],
        foreR: [-14],
        handR: [-46],
      }),
      k(0.66, braced, {
        root: [0, -0.08, -0.04],
        hips: [0, 10],
        spine: [4, 6],
        chest: [2, 8],
        armL: [-30, 0, -14],
        foreL: [-40],
        armR: [10, 20, 26],
        foreR: [-80],
        handR: [-30],
      }),
      k(0.84, rising, stand, { armR: [-20, 0, 14], foreR: [-50] }),
      k(1, stand, { armR: [-14, 0, 10], foreR: [-40] }),
    ],
  },
  tdSwordVictim: {
    seconds: 104 / 60,
    keys: [
      k(0, stood),
      k(0.16, stood, {
        root: [0, 0, -0.02],
        spine: [-4],
        chest: [-4, 0, 6],
        head: [-6, 20],
        armL: [-10, 0, -14],
      }),
      k(0.3, {
        root: [0, 0.03, 0.04],
        hips: [-4],
        spine: [-6],
        chest: [-8],
        neck: [-10],
        head: [-20],
        armL: [-40, 0, -46],
        foreL: [-40],
        armR: [-34, 0, 50],
        foreR: [-40],
        legL: [-2, 0, -4],
        footL: [26],
        legR: [2, 0, 4],
        footR: [26],
      }),
      k(0.5, {
        root: [0, 0.02, 0.04],
        hips: [-3],
        spine: [-4],
        chest: [-6],
        neck: [-4],
        head: [-12],
        armL: [-30, 0, -40],
        foreL: [-50],
        armR: [-26, 0, 44],
        foreR: [-46],
        legL: [-2, 0, -4],
        footL: [20],
        legR: [2, 0, 4],
        footR: [20],
      }),
      k(0.64, limp, {
        root: [0, -0.12, 0.04],
        legL: [-16, 0, -4],
        shinL: [32],
        legR: [-12, 0, 4],
        shinR: [28],
      }),
      ...collapse(0.76),
    ],
  },
  // Bare hands (or the bow, slung): the rear choke, the struggle, the
  // twist, and the body let fall.
  tdSnap: {
    seconds: 120 / 60,
    keys: [
      // The hands go up and round, the body kept back.
      k(0, braced, {
        spine: [0],
        chest: [-2],
        armR: [-70, 30, 60],
        foreR: [-70],
        armL: [-100, 0, -30],
        foreL: [-90],
      }),
      k(0.1, braced, snapHold),
      // Held through the struggle, swaying back with it.
      k(0.3, braced, snapHold, { chest: [-8, -27] }),
      k(0.48, braced, snapHold, { chest: [-5, -21] }),
      k(0.56, braced, snapHold),
      // The twist: the chin wrenched round to the left, the head the
      // other way, the chest turning with it.
      ...[0.6, 0.65].map((t) =>
        k(t, braced, snapHold, {
          chest: [-4, 5],
          hips: [0, 4],
          armR: [-74, 10, 10],
          armL: [-110, -14, -16],
        }),
      ),
      k(0.72, braced, {
        root: [0, -0.18, 0],
        spine: [14],
        chest: [12],
        head: [14],
        armR: [-50, 10, 20],
        foreR: [-60],
        armL: [-50, 0, -20],
        foreL: [-60],
      }),
      k(0.86, rising, stand),
      k(1, stand),
    ],
  },
  tdSnapVictim: {
    seconds: 120 / 60,
    keys: [
      k(0, stood),
      k(0.1, chinHeld),
      k(0.3, chinKicking),
      k(0.48, chinHeld, { head: [-2, 10], chest: [-6, 8] }),
      k(0.56, chinHeld, { head: [-4, -8] }),
      // Wrenched round, and gone.
      k(0.6, limp, {
        root: [0, -0.2, 0.05],
        spine: [-2],
        chest: [-4],
        neck: [-6, 24],
        head: [-8, 44, 12],
        legL: [-38, 0, -4],
        shinL: [72],
        legR: [-32, 0, 4],
        shinR: [68],
      }),
      k(0.66, limp, {
        root: [0, -0.18, 0.02],
        head: [18, 40, 16],
        legL: [-22, 0, -4],
        shinL: [44],
        legR: [-18, 0, 4],
        shinR: [40],
      }),
      ...collapse(0.76),
    ],
  },
  // A townsperson held until they pass out, the struggle fading.
  tdSleeper: {
    seconds: 150 / 60,
    keys: [
      k(0, braced, {
        spine: [0],
        chest: [-2],
        armR: [-80, 30, 60],
        foreR: [-70],
        armL: [-70, 0, -20],
        foreL: [-70],
      }),
      k(0.08, sleeperChoke),
      k(0.24, sleeperChoke, {
        root: [0.03, 0.04, 0.03],
        hips: [-8, -16],
        chest: [5, -27, 9],
      }),
      k(0.4, sleeperChoke, {
        root: [0.03, 0.06, 0.04],
        hips: [-8, -2],
        chest: [7, -13, 9],
      }),
      k(0.56, sleeperChoke, { root: [0.03, 0.02, 0.05] }),
      k(0.7, sleeperChoke, {
        root: [0.03, -0.02, 0.06],
        spine: [5, -14, 1],
        chest: [4, -19, 9],
      }),
      // Down on a knee to the left of the body, clear of its legs.
      k(0.8, kneelBeside, {
        root: [-0.2, -0.5, -0.05],
        armR: [-60, 10, 20],
        foreR: [-70],
        armL: [-60, 0, -20],
        foreL: [-70],
      }),
      k(0.92, rising, stand),
      k(1, stand),
    ],
  },
  tdSleeperVictim: {
    seconds: 150 / 60,
    keys: [
      k(0, stood),
      k(0.08, sleeperClawing),
      k(0.24, sleeperKicking),
      k(0.4, sleeperClawing, { head: [-2, 10] }),
      k(0.56, sleeperClawing, {
        root: [0, -0.15, -0.03],
        armL: [-80, 10, 10],
        foreL: [-90],
        armR: [-70, -10, -10],
        foreR: [-80],
        shinL: [71],
        shinR: [75],
      }),
      k(0.69, limp, {
        root: [0, -0.2, -0.02],
        legL: [-22, 0, -4],
        shinL: [44],
        legR: [-18, 0, 4],
        shinR: [40],
      }),
      ...collapse(0.78),
    ],
  },
  // A blade in hand: the left hand on the shoulder, the pommel brought down
  // on the back of the head.
  tdPommel: {
    seconds: 84 / 60,
    keys: [
      // Upright, the head back off the target's.
      k(0, braced, {
        neck: [-6],
        head: [-4, -8],
        armL: [-80, 0, -10],
        foreL: [-30],
        armR: [-30, 0, 30],
        foreR: [-80],
      }),
      k(0.24, braced, {
        root: [0, -0.04, -0.02],
        hips: [0, 14],
        chest: [0, 12],
        neck: [-6],
        head: [-4, -8],
        armL: [-80, 0, -8],
        foreL: [-34],
        armR: [-150, 20, 40],
        foreR: [-80],
        handR: [60],
      }),
      k(0.36, braced, {
        root: [0, -0.12, 0.06],
        hips: [0, -10],
        spine: [12, -6],
        chest: [18, -10],
        armL: [-76, 0, -8],
        foreL: [-40],
        armR: [-100, 0, 20],
        foreR: [-50],
        handR: [60],
      }),
      // Stepped back from the body as it drops, the feet square, clear of
      // the shins folding back under it.
      k(0.5, braced, {
        root: [0, -0.16, 0.04],
        spine: [12],
        chest: [12],
        legL: [-8, 0, -14],
        shinL: [30],
        footL: [-8],
        armL: [-60, 0, -10],
        foreL: [-50],
        armR: [-60, 0, 20],
        foreR: [-70],
      }),
      k(0.72, kneelBeside, {
        armL: [-50, 0, -14],
        foreL: [-50],
        armR: [-40, 0, 20],
        foreR: [-60],
      }),
      k(0.88, rising, stand),
      k(1, stand),
    ],
  },
  tdPommelVictim: {
    seconds: 84 / 60,
    keys: [
      k(0, stood),
      k(0.2, stood, {
        root: [0, 0, -0.02],
        spine: [-4],
        chest: [-4, 0, 6],
        head: [-6, 24],
        armL: [-10, 0, -14],
        armR: [-20, 0, 10],
        foreR: [-40],
      }),
      k(0.36, {
        spine: [6],
        chest: [10],
        neck: [16],
        head: [24, 10],
        armL: [-14, 0, -20],
        foreL: [-20],
        armR: [-14, 0, 20],
        foreR: [-24],
      }),
      k(0.48, limp, {
        root: [0, -0.18, 0],
        legL: [-22, 0, -4],
        shinL: [44],
        legR: [-18, 0, 4],
        shinR: [40],
      }),
      ...collapse(0.6),
    ],
  },
  // Dropped from above: the landing drives the target flat, a knee comes
  // down on the back and the blow lands; then the player stands.
  tdAerial: {
    seconds: 90 / 60,
    keys: [
      // Landed a step behind, upright enough to keep off its back.
      k(0, aerialLanding),
      // The left foot out beside its legs, the right knee lifted over them.
      k(0.07, aerialLanding, {
        root: [-0.1, -0.22, 0],
        hips: [14],
        legL: [-55, 0, -20],
        shinL: [95],
        legR: [-100, 0, 4],
        shinR: [130],
      }),
      k(0.14, aerialLanding, {
        root: [-0.13, -0.18, 0],
        hips: [20],
        spine: [8],
        chest: [8],
        legL: [-50, 0, -22],
        shinL: [92],
        legR: [-100, 0, 6],
        shinR: [140],
        footR: [-20],
      }),
      // The right knee down on the small of the back, the left foot on the
      // ground beside the legs, the blade driven down.
      k(0.2, aerialPin, { root: [-0.15, -0.13, 0], footR: [0] }),
      k(0.26, aerialPin),
      k(0.46, aerialPin, {
        armR: [-60, 0, 14],
        foreR: [-30],
      }),
      k(0.5, aerialPin, {
        legR: [-80, 0, 6],
        shinR: [150],
        footR: [-20],
        armR: [-50, 0, 14],
        foreR: [-36],
      }),
      // The knee lifted off, a step aside off the body and back past the
      // feet.
      k(0.53, aerialPin, {
        root: [-0.15, -0.16, 0],
        hips: [16],
        legR: [-90, 0, 4],
        shinR: [150],
        footR: [-40],
        armR: [-40, 0, 14],
        foreR: [-40],
      }),
      k(0.6, aerialAside, {
        root: [-0.48, -0.1, 0],
        hips: [10],
        legR: [-80, 0, -6],
        shinR: [120],
        footR: [-30],
      }),
      k(0.68, aerialAside),
      k(0.82, rising, stand, { root: [-0.5, -0.14, 0] }),
      k(1, stand),
    ],
  },
  tdAerialVictim: {
    seconds: 90 / 60,
    keys: [
      k(0, stood, { chest: [10], head: [10] }),
      k(0.08, pitching, { root: [0, -0.4, 0.3], hips: [40] }),
      k(0.18, facedown, { root: [0, -0.77, 0.5] }),
      k(0.24, facedown, { root: [0, -0.8, 0.5], chest: [6], head: [-20, 70] }),
      k(1, facedown),
    ],
  },
};
// Each clip is a state of the base layer, named as the clip.
export const pairedStates = Object.fromEntries(
  Object.keys(takedown).map((name) => [name, name]),
);
