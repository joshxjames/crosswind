import type { Key, Source } from "../clips";
import type { Move, Moveset } from "../combat";
import { kick, kickClips, planted } from "./kicks";

// Bare-handed brawling: a boxer's stance, left foot forward, both fists up
// by the chin. Every key carries the legs as well, so standing still the
// feet step into each blow; on the move the gait keeps the legs.
type Part = Omit<Key, "t">;
const k = (t: number, ...parts: Part[]): Key => Object.assign({ t }, ...parts);
const stance: Part = {
  root: [0, -0.04, 0],
  hips: [0, 10],
  chest: [2, -6],
  head: [0, -4],
  legL: [-20, 0, -4],
  shinL: [22],
  footL: [-2],
  legR: [8, 0, 6],
  shinR: [20],
  footR: [-26],
};
// Fists up: the left a little ahead of the right.
const guardL: Part = { armL: [-58, 28, -14], foreL: [-120] };
const guardR: Part = { armR: [-52, -26, 16], foreR: [-124] };
const guard: Part = { ...stance, ...guardL, ...guardR };
// Weight forward on the lead leg, the back heel up.
const forward: Part = {
  legL: [-26, 0, -4],
  shinL: [30],
  footL: [-4],
  legR: [16, 0, 6],
  shinR: [16],
  footR: [-12],
};
// A short step in with the lead foot, carried by the hips.
const stepIn = (z: number): Part => ({ root: [0, -0.06, z] });
// Phase of a move's first blow, where its strike key sits.
const at = (m: Move, i = 0) => m.hits[i] / m.ticks;

export const jab: Move = {
  clip: "fistJab",
  ticks: 10,
  hits: [3],
  damage: 0.8,
  recover: 12,
  limb: "handL",
  impact: "punch",
};
export const cross: Move = {
  clip: "fistCross",
  ticks: 12,
  hits: [4],
  damage: 1,
  recover: 15,
  limb: "handR",
  impact: "punch",
};
export const hook: Move = {
  clip: "fistHook",
  ticks: 14,
  hits: [6],
  damage: 1.15,
  recover: 17,
  limb: "handL",
  impact: "punch",
};
export const uppercut: Move = {
  clip: "fistUppercut",
  ticks: 18,
  hits: [7],
  damage: 1.7,
  recover: 22,
  limb: "handR",
  impact: "punch",
  label: "Uppercut",
};
export const roundhouse: Move = {
  clip: "fistRoundhouse",
  ticks: 22,
  hits: [10],
  damage: 1.9,
  reach: 1.25,
  recover: 26,
  body: true,
  limb: "footR",
  cue: "swingHeavy",
  impact: "punch",
  label: "Roundhouse kick",
};
export const haymaker: Move = {
  clip: "fistHaymaker",
  ticks: 26,
  hits: [13],
  damage: 2,
  recover: 28,
  body: true,
  limb: "handR",
  impact: "punch",
  label: "Haymaker",
};
export const backfist: Move = {
  clip: "fistBackfist",
  ticks: 26,
  hits: [14],
  damage: 2,
  reach: 1.1,
  recover: 28,
  body: true,
  limb: "handR",
  impact: "punch",
  label: "Spinning back fist",
};
export const frontKick: Move = {
  clip: "fistFrontKick",
  ticks: 24,
  hits: [10],
  damage: 1.9,
  reach: 1.3,
  recover: 27,
  body: true,
  limb: "footR",
  impact: "punch",
  label: "Front kick",
};
export const hammer: Move = {
  clip: "fistHammer",
  ticks: 18,
  hits: [9],
  damage: 1.5,
  recover: 20,
  cost: 12,
  slam: 5,
  body: true,
  limb: "handR",
  impact: "punch",
  label: "Hammer fist",
};
// Kicks from the shared set. In the combo a low kick to the thigh takes
// the hook's place every other time, and the push kick joins the finishers.
export const legKick = kick("legKick", "fist", {
  damage: 1.15,
  reach: 1.15,
  recover: 18,
  cost: 9,
  label: "Leg kick",
});
export const teep = kick("teep", "fist", {
  damage: 1.8,
  reach: 1.35,
  recover: 23,
  cost: 9,
  label: "Push kick",
});
export const sideKick = kick("sideKick", "fist", {
  damage: 2,
  reach: 1.35,
  recover: 28,
  label: "Side kick",
});
export const axeKick = kick("axeKick", "fist", {
  damage: 2.2,
  reach: 1.2,
  recover: 30,
  label: "Axe kick",
});
// Slow and strong, and it sweeps the whole space in front.
export const spinKick = kick("spinKick", "fist", {
  damage: 2.6,
  reach: 1.4,
  arc: 0,
  recover: 36,
  cost: 26,
  cue: "swingHeavy",
  label: "Spinning hook kick",
});
// From a sprint: a leap carried on by the run, the blow landing in the air.
export const flyingKick = kick("flyingKick", "fist", {
  damage: 2,
  reach: 1.4,
  recover: 32,
  cost: 12,
  lunge: 1.5,
  cue: "swingHeavy",
  label: "Flying kick",
});
// In the air on the move: the same kick, carried on by the jump.
export const airKick = kick("airKick", "fist", {
  damage: 2,
  reach: 1.4,
  recover: 30,
  cost: 12,
  cue: "swingHeavy",
  label: "Flying kick",
});
// Jab, cross, a hook or a leg kick in turn, then an uppercut, roundhouse or
// push kick in turn. Heavies go haymaker, side kick, spinning back fist, axe
// kick, front kick, spinning hook kick; a heavy straight off the finisher is
// always the spinning hook kick.
export const fistMoves: Moveset = {
  combo: [jab, cross, [hook, legKick], [uppercut, roundhouse, teep]],
  heavy: [haymaker, sideKick, backfist, axeKick, frontKick, spinKick],
  link: spinKick,
  run: flyingKick,
  aerial: airKick,
  air: hammer,
};

export const fists: { [name: string]: Source } = {
  ...kickClips("fist", guard, [
    "legKick",
    "teep",
    "sideKick",
    "axeKick",
    "spinKick",
    "flyingKick",
    "airKick",
  ]),
  // Lead hand snaps straight out, the left shoulder turning in behind it.
  fistJab: {
    seconds: 0.17,
    events: [[at(jab), "strike"]],
    keys: [
      k(0, guard),
      k(0.12, guard, { root: [0, -0.05, -0.01], chest: [4, -10] }),
      k(at(jab), guard, forward, stepIn(0.06), {
        hips: [0, 18],
        spine: [2, 8],
        chest: [6, 18],
        head: [4, -12],
        armL: [-90, -8, -4],
        foreL: [-4],
        handL: [0, 0, -10],
      }),
      k(0.55, guard, forward, stepIn(0.05), {
        hips: [0, 16],
        chest: [4, 10],
        armL: [-78, 18, -10],
        foreL: [-60],
      }),
      k(1, guard),
    ],
  },
  // The rear hand drives across, the back foot pivots and the hips turn.
  fistCross: {
    seconds: 0.2,
    events: [[at(cross), "strike"]],
    keys: [
      k(0, guard),
      k(0.15, guard, {
        root: [0, -0.06, -0.02],
        hips: [0, 16],
        chest: [2, 4],
        armR: [-46, -20, 22],
        foreR: [-130],
      }),
      k(at(cross), guard, forward, stepIn(0.07), {
        hips: [0, -14],
        spine: [4, -10],
        chest: [8, -26],
        head: [4, 14],
        legR: [12, 6, 6],
        footR: [-6, -14],
        armR: [-92, 6, 6],
        foreR: [-4],
        handR: [0, 0, 10],
        armL: [-62, 30, -12],
        foreL: [-124],
      }),
      k(0.6, guard, forward, stepIn(0.05), {
        hips: [0, -8],
        chest: [4, -14],
        armR: [-70, -24, 14],
        foreR: [-80],
      }),
      k(1, guard),
    ],
  },
  // The lead arm bent square at the elbow swings round level with the jaw,
  // the weight rolling from the lead leg onto the back one.
  fistHook: {
    seconds: 0.23,
    events: [[at(hook), "strike"]],
    keys: [
      k(0, guard),
      k(0.22, guard, {
        root: [0, -0.07, 0],
        hips: [0, -10],
        spine: [2, -6],
        chest: [4, -16],
        head: [0, 10],
        armL: [-70, -10, -50],
        foreL: [-96],
      }),
      k(at(hook), guard, stepIn(0.03), {
        hips: [0, 16],
        spine: [4, 10],
        chest: [6, 28],
        head: [2, -14],
        legL: [-22, -10, -4],
        footL: [-2, 12],
        armL: [-90, 40, -40],
        foreL: [-90],
        handL: [0, 0, -12],
      }),
      k(0.7, guard, stepIn(0.02), {
        hips: [0, 20],
        chest: [4, 36],
        armL: [-80, 60, -20],
        foreL: [-104],
      }),
      k(1, guard),
    ],
  },
  // The rear fist dips with the knees and drives up under the chin.
  fistUppercut: {
    seconds: 0.3,
    events: [[at(uppercut), "strike"]],
    keys: [
      k(0, guard),
      k(0.24, guard, {
        root: [0, -0.13, 0],
        hips: [0, 18],
        spine: [8, 10],
        chest: [12, 16],
        head: [-6, -10],
        legL: [-34, 0, -4],
        shinL: [44],
        footL: [-10],
        legR: [-4, 0, 6],
        shinR: [40],
        footR: [-36],
        armR: [-10, -10, 26],
        foreR: [-120],
      }),
      k(at(uppercut), guard, forward, stepIn(0.05), {
        hips: [0, -10],
        spine: [-4, -8],
        chest: [-8, -22],
        head: [-8, 10],
        armR: [-62, -24, 8],
        foreR: [-108],
        handR: [-20],
      }),
      k(0.62, guard, forward, stepIn(0.04), {
        root: [0, -0.02, 0.04],
        hips: [0, -12],
        chest: [-10, -24],
        armR: [-118, -26, 8],
        foreR: [-110],
      }),
      k(1, guard),
    ],
  },
  // Turned on the lead foot, the back leg swings round shin first at the
  // ribs, the arms swinging the other way for balance.
  fistRoundhouse: {
    seconds: 0.37,
    events: [[at(roundhouse), "strike"]],
    keys: planted(
      [
        k(0, guard),
        k(0.22, guard, {
          root: [0, -0.06, 0.03],
          hips: [0, 30],
          chest: [4, -18],
          legL: [-16, -20, -4],
          shinL: [24],
          footL: [-6, 24],
          legR: [-40, 0, 30],
          shinR: [90],
          footR: [-30],
        }),
        k(at(roundhouse), guard, {
          root: [0, -0.04, 0.06],
          hips: [0, -40, 10],
          spine: [-6, 6, -8],
          chest: [-6, 16, -4],
          head: [4, 20, -6],
          legL: [-4, -40, -4],
          shinL: [10],
          footL: [-4, 30],
          legR: [-88, 0, 60],
          shinR: [8],
          footR: [40],
          armL: [-40, 36, -40],
          foreL: [-100],
          armR: [-30, -20, 40],
          foreR: [-110],
        }),
        k(0.66, guard, {
          root: [0, -0.06, 0.06],
          hips: [0, -30, -8],
          chest: [0, 8],
          legR: [-40, 0, 30],
          shinR: [96],
          footR: [-20],
          legL: [-10, -30, -4],
          shinL: [20],
          footL: [-4, 24],
        }),
        k(1, guard),
      ],
      "L",
    ),
  },
  // A big looping overhand from the back hand, the whole body falling in.
  fistHaymaker: {
    seconds: 0.43,
    events: [[at(haymaker), "strike"]],
    keys: [
      k(0, guard),
      k(0.36, guard, {
        root: [0, -0.08, -0.06],
        hips: [0, 34],
        spine: [-4, 16],
        chest: [-8, 34],
        head: [0, -26],
        legL: [-12, 0, -4],
        shinL: [20],
        footL: [-6],
        legR: [12, 0, 8],
        shinR: [34],
        footR: [-40],
        armR: [-80, 50, 70],
        foreR: [-80],
        armL: [-74, 30, -8],
        foreL: [-60],
      }),
      k(at(haymaker), guard, forward, {
        root: [0, -0.1, 0.12],
        hips: [0, -24],
        spine: [10, -14],
        chest: [16, -32],
        head: [8, 20],
        legL: [-34, 0, -4],
        shinL: [40],
        footL: [-6],
        legR: [20, 8, 6],
        shinR: [20],
        footR: [-4, -14],
        armR: [-100, 14, 6],
        foreR: [-28],
        armL: [-50, 30, -16],
        foreL: [-124],
      }),
      k(0.72, guard, forward, {
        root: [0, -0.09, 0.12],
        hips: [0, -28],
        spine: [12, -16],
        chest: [18, -38],
        armR: [-60, -50, 0],
        foreR: [-40],
      }),
      k(1, guard),
    ],
  },
  // A full turn on the lead foot, the back fist whipping round at the end.
  fistBackfist: {
    seconds: 0.43,
    events: [[at(backfist), "strike"]],
    keys: [
      k(0, guard),
      k(0.16, guard, { root: [0, -0.07, 0], hips: [0, 30], chest: [2, 10] }),
      k(0.3, guard, {
        root: [0, -0.06, 0.02],
        hips: [0, 110],
        chest: [2, 16],
        head: [0, 30],
        legR: [-20, 0, 20],
        shinR: [50],
        footR: [-30],
      }),
      k(0.44, guard, {
        root: [0, -0.05, 0.05],
        hips: [0, 200],
        chest: [2, 24],
        head: [0, 30],
        legR: [-10, 0, 14],
        shinR: [40],
        footR: [-30],
        armR: [-70, 30, 70],
        foreR: [-110],
      }),
      k(at(backfist), guard, stepIn(0.08), {
        hips: [0, 330],
        spine: [2, -8],
        chest: [6, -20],
        head: [2, 10],
        armR: [-90, -14, 40],
        foreR: [-6],
        handR: [0, 0, 20],
      }),
      k(0.78, guard, stepIn(0.07), {
        hips: [0, 350],
        chest: [4, -10],
        armR: [-70, -20, 24],
        foreR: [-70],
      }),
      k(1, guard),
    ],
  },
  // The back knee comes up and the foot pushes straight out, heel first.
  fistFrontKick: {
    seconds: 0.4,
    events: [[at(frontKick), "strike"]],
    keys: planted(
      [
        k(0, guard),
        k(0.22, guard, {
          root: [0, -0.02, 0],
          spine: [-6],
          chest: [-6, -6],
          legR: [-92, 0, 6],
          shinR: [110],
          footR: [-10],
          legL: [-10, 0, -4],
          shinL: [14],
        }),
        k(at(frontKick), guard, {
          root: [0, 0, 0.06],
          hips: [0, 0],
          spine: [-14],
          chest: [-10, -4],
          head: [10],
          legR: [-94, 0, 4],
          shinR: [6],
          footR: [-30],
          legL: [-6, 0, -4],
          shinL: [12],
          footL: [-6],
          armL: [-40, 30, -30],
          foreL: [-110],
        }),
        k(0.66, guard, {
          root: [0, -0.02, 0.06],
          spine: [-6],
          legR: [-80, 0, 6],
          shinR: [100],
          footR: [-10],
        }),
        k(1, guard, stepIn(0.06)),
      ],
      "L",
    ),
  },
  // In the air: both fists clasped high and brought down hard in front.
  fistHammer: {
    seconds: 0.3,
    events: [[at(hammer), "strike"]],
    keys: [
      k(0, guard, {
        legL: [-40, 0, -4],
        shinL: [60],
        legR: [-20, 0, 6],
        shinR: [70],
      }),
      k(0.3, {
        root: [0, 0.04, 0],
        spine: [-10],
        chest: [-16],
        head: [-10],
        armR: [-176, -10, 10],
        foreR: [-50],
        armL: [-176, 10, -10],
        foreL: [-50],
        legL: [-50, 0, -4],
        shinL: [80],
        legR: [-30, 0, 6],
        shinR: [90],
      }),
      k(at(hammer), {
        root: [0, -0.04, 0.04],
        spine: [16],
        chest: [24],
        head: [10],
        armR: [-70, -20, 4],
        foreR: [-20],
        armL: [-70, 20, -4],
        foreL: [-20],
        legL: [-60, 0, -4],
        shinL: [90],
        footL: [10],
        legR: [-30, 0, 6],
        shinR: [80],
        footR: [10],
      }),
      k(0.75, {
        root: [0, -0.06, 0.04],
        spine: [20],
        chest: [26],
        armR: [-40, -16, 6],
        foreR: [-40],
        armL: [-40, 16, -6],
        foreL: [-40],
        legL: [-40, 0, -4],
        shinL: [60],
        legR: [-20, 0, 6],
        shinR: [50],
      }),
      k(1, guard),
    ],
  },
};
