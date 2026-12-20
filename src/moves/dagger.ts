import type { Key, Source } from "../clips";
import type { Move, Moveset } from "../combat";
import { kick, kickClips } from "./kicks";

// The dagger: quick, close work in the right hand, the left hand up to check
// and cover. Short swings, short reach, the feet always moving under them.
// Every key carries the legs too, so standing still the feet step into each
// cut; on the move the gait keeps the legs.
type Part = Omit<Key, "t">;
const k = (t: number, ...parts: Part[]): Key => Object.assign({ t }, ...parts);
// A low knife-fighter's stance, left foot forward, blade held at the waist.
const stance: Part = {
  root: [0, -0.06, 0],
  hips: [0, 8],
  chest: [6, -4],
  head: [-4],
  legL: [-24, 0, -6],
  shinL: [28],
  footL: [-4],
  legR: [10, 0, 8],
  shinR: [26],
  footR: [-34],
};
const ready: Part = {
  ...stance,
  armR: [-40, -14, 18],
  foreR: [-84],
  armL: [-50, 22, -18],
  foreL: [-104],
};
// Weight forward onto the lead leg.
const forward: Part = {
  legL: [-30, 0, -6],
  shinL: [36],
  footL: [-6],
  legR: [18, 0, 8],
  shinR: [18],
  footR: [-14],
};
const stepIn = (z: number, y = -0.08): Part => ({ root: [0, y, z] });
// The blade turned point down in the fist, along the forearm.
const reverse: Part = { handR: [0, 0, 180] };
const at = (m: Move, i = 0) => m.hits[i] / m.ticks;

export const stab: Move = {
  clip: "daggerStab",
  ticks: 8,
  hits: [3],
  damage: 0.8,
  recover: 10,
  limb: "handR",
  cue: "whoosh",
  impact: "stab",
};
export const slash: Move = {
  clip: "daggerSlash",
  ticks: 10,
  hits: [4],
  damage: 1,
  recover: 12,
  limb: "handR",
  impact: "stab",
};
export const backhand: Move = {
  clip: "daggerBackhand",
  ticks: 10,
  hits: [4],
  damage: 1.1,
  recover: 12,
  limb: "handR",
  impact: "stab",
};
export const gut: Move = {
  clip: "daggerGut",
  ticks: 14,
  hits: [6],
  damage: 1.7,
  recover: 17,
  limb: "handR",
  impact: "stab",
  label: "Gut stab",
};
export const double: Move = {
  clip: "daggerDouble",
  ticks: 22,
  hits: [8, 13],
  damage: 1,
  recover: 21,
  lunge: 4.5,
  body: true,
  limb: "handR",
  impact: "stab",
  label: "Lunging double stab",
};
export const spin: Move = {
  clip: "daggerSpin",
  ticks: 22,
  hits: [12],
  damage: 2,
  reach: 1.15,
  recover: 21,
  body: true,
  limb: "handR",
  impact: "stab",
  label: "Spinning slash",
};
export const drop: Move = {
  clip: "daggerDrop",
  ticks: 18,
  hits: [10],
  damage: 1.8,
  recover: 20,
  cost: 12,
  slam: 7,
  body: true,
  limb: "handR",
  impact: "stab",
  label: "Drop stab",
};
// Kicks from the shared set, held to the dagger's guard.
export const teep = kick("teep", "dagger", {
  damage: 1.3,
  reach: 1.1,
  recover: 22,
  cost: 14,
  label: "Push kick",
});
export const spinKick = kick("spinKick", "dagger", {
  damage: 1.9,
  reach: 1.15,
  arc: 0,
  recover: 36,
  cost: 26,
  cue: "swingHeavy",
  label: "Spinning hook kick",
});
export const flyingKick = kick("flyingKick", "dagger", {
  damage: 1.55,
  reach: 1.15,
  recover: 32,
  cost: 12,
  lunge: 1.5,
  cue: "swingHeavy",
  label: "Flying kick",
});
// In the air on the move: the same kick, carried on by the jump.
export const airKick = kick("airKick", "dagger", {
  damage: 1.55,
  reach: 1.15,
  recover: 30,
  cost: 12,
  cue: "swingHeavy",
  label: "Flying kick",
});
// Stab, reverse slash, backhand, gut stab. Heavies alternate the lunging
// double stab and the spinning slash; a heavy straight off the gut stab
// kicks, a push kick or a spinning hook kick in turn.
export const daggerMoves: Moveset = {
  combo: [stab, slash, backhand, gut],
  heavy: [double, spin],
  link: [teep, spinKick],
  run: flyingKick,
  aerial: airKick,
  air: drop,
};

export const dagger: { [name: string]: Source } = {
  ...kickClips("dagger", ready, ["teep", "spinKick", "flyingKick", "airKick"]),
  // A straight, fast thrust from the waist, the left hand drawn back.
  daggerStab: {
    seconds: 0.13,
    events: [[at(stab), "strike"]],
    keys: [
      k(0, ready),
      k(0.14, ready, {
        hips: [0, 14],
        chest: [6, 8],
        armR: [-30, -6, 24],
        foreR: [-110],
      }),
      k(at(stab), ready, forward, stepIn(0.07), {
        hips: [0, -12],
        spine: [6, -8],
        chest: [10, -20],
        head: [0, 12],
        armR: [-90, 0, 6],
        foreR: [-4],
        armL: [-30, 20, -24],
        foreL: [-110],
      }),
      k(0.6, ready, forward, stepIn(0.05), {
        hips: [0, -8],
        chest: [8, -12],
        armR: [-66, -14, 14],
        foreR: [-60],
      }),
      k(1, ready),
    ],
  },
  // The grip flips point down and the blade sweeps right to left across.
  daggerSlash: {
    seconds: 0.17,
    events: [[at(slash), "strike"]],
    keys: [
      k(0, ready),
      k(0.2, ready, reverse, {
        hips: [0, 20],
        spine: [2, 12],
        chest: [4, 26],
        head: [0, -14],
        armR: [-80, 40, 64],
        foreR: [-60],
      }),
      k(at(slash), ready, forward, reverse, stepIn(0.05), {
        hips: [0, -8],
        spine: [6, -8],
        chest: [8, -16],
        head: [0, 10],
        armR: [-90, -24, 14],
        foreR: [-18],
        armL: [-30, 20, -26],
        foreL: [-100],
      }),
      k(0.7, ready, forward, reverse, stepIn(0.04), {
        hips: [0, -16],
        chest: [6, -32],
        armR: [-66, -70, -4],
        foreR: [-40],
      }),
      k(1, ready),
    ],
  },
  // Back the other way, left to right, the back of the hand leading.
  daggerBackhand: {
    seconds: 0.17,
    events: [[at(backhand), "strike"]],
    keys: [
      k(0, ready, {
        hips: [0, -14],
        chest: [6, -30],
        armR: [-70, -76, -4],
        foreR: [-60],
      }),
      k(0.2, ready, {
        hips: [0, -18],
        spine: [4, -12],
        chest: [6, -34],
        head: [0, 14],
        armR: [-76, -84, -6],
        foreR: [-90],
        handR: [0, 0, -30],
      }),
      k(at(backhand), ready, forward, stepIn(0.04), {
        hips: [0, 4],
        spine: [6, 4],
        chest: [8, 8],
        head: [0, -6],
        armR: [-90, -10, 10],
        foreR: [-20],
        handR: [0, 0, -20],
        armL: [-40, 30, -20],
        foreL: [-110],
      }),
      k(0.7, ready, forward, stepIn(0.04), {
        hips: [0, 14],
        chest: [6, 24],
        armR: [-70, 40, 60],
        foreR: [-30],
      }),
      k(1, ready),
    ],
  },
  // The finisher: dropped low on bent knees, the blade driven up and in
  // under the ribs, the left hand pulling the target onto it.
  daggerGut: {
    seconds: 0.23,
    events: [[at(gut), "strike"]],
    keys: [
      k(0, ready),
      k(0.26, ready, {
        root: [0, -0.14, -0.02],
        hips: [0, 16],
        spine: [10, 8],
        chest: [14, 14],
        head: [-10],
        legL: [-36, 0, -6],
        shinL: [50],
        footL: [-12],
        legR: [0, 0, 8],
        shinR: [44],
        footR: [-40],
        armR: [-8, -4, 22],
        foreR: [-100],
        armL: [-70, 20, -14],
        foreL: [-60],
      }),
      k(at(gut), ready, forward, stepIn(0.1, -0.1), {
        hips: [0, -14],
        spine: [8, -10],
        chest: [10, -22],
        head: [-2, 12],
        armR: [-58, 0, 8],
        foreR: [-62],
        handR: [-30],
        armL: [-44, 10, -24],
        foreL: [-120],
      }),
      k(0.66, ready, forward, stepIn(0.1, -0.08), {
        hips: [0, -14],
        chest: [6, -20],
        armR: [-100, -20, 8],
        foreR: [-60],
        handR: [-40],
      }),
      k(1, ready),
    ],
  },
  // Lunge in off the back foot and stab twice, the second deeper.
  daggerDouble: {
    seconds: 0.37,
    events: [
      [at(double), "strike"],
      [at(double, 1), "strike"],
    ],
    keys: [
      k(0, ready),
      k(0.2, ready, {
        root: [0, -0.12, -0.04],
        hips: [0, 16],
        chest: [8, 12],
        legL: [-20, 0, -6],
        shinL: [40],
        legR: [6, 0, 8],
        shinR: [50],
        footR: [-50],
        armR: [-30, -4, 24],
        foreR: [-116],
      }),
      k(at(double), ready, {
        root: [0, -0.16, 0.2],
        hips: [0, -10],
        spine: [10, -8],
        chest: [14, -16],
        head: [-4, 10],
        legL: [-56, 0, -6],
        shinL: [62],
        footL: [-6],
        legR: [30, 0, 8],
        shinR: [10],
        footR: [-30],
        armR: [-90, 0, 6],
        foreR: [-4],
        armL: [-20, 20, -30],
        foreL: [-110],
      }),
      k(0.48, ready, {
        root: [0, -0.15, 0.22],
        hips: [0, 6],
        chest: [12, 6],
        legL: [-54, 0, -6],
        shinL: [60],
        footL: [-6],
        legR: [28, 0, 8],
        shinR: [12],
        footR: [-30],
        armR: [-60, -8, 22],
        foreR: [-90],
      }),
      k(at(double, 1), ready, {
        root: [0, -0.17, 0.26],
        hips: [0, -14],
        spine: [12, -10],
        chest: [16, -22],
        head: [-4, 14],
        legL: [-58, 0, -6],
        shinL: [66],
        footL: [-8],
        legR: [32, 0, 8],
        shinR: [8],
        footR: [-30],
        armR: [-94, 0, 4],
        foreR: [-2],
        armL: [-20, 20, -30],
        foreL: [-110],
      }),
      k(0.8, ready, forward, stepIn(0.12), {
        hips: [0, -6],
        chest: [8, -10],
        armR: [-60, -14, 16],
        foreR: [-70],
      }),
      k(1, ready),
    ],
  },
  // A full turn on the lead foot, reverse grip, the blade sweeping out
  // round the turn at the end.
  daggerSpin: {
    seconds: 0.37,
    events: [[at(spin), "strike"]],
    keys: [
      k(0, ready),
      k(0.14, ready, reverse, {
        root: [0, -0.1, 0],
        hips: [0, -30],
        chest: [6, -20],
        armR: [-60, -70, 0],
        foreR: [-80],
      }),
      k(0.3, ready, reverse, {
        root: [0, -0.1, 0.02],
        hips: [0, -120],
        chest: [6, -20],
        head: [0, -30],
        legR: [-24, 0, 16],
        shinR: [50],
        footR: [-30],
        armR: [-50, -40, 10],
        foreR: [-90],
      }),
      k(0.42, ready, reverse, {
        root: [0, -0.1, 0.04],
        hips: [0, -210],
        chest: [6, -24],
        head: [0, -30],
        legR: [-14, 0, 14],
        shinR: [40],
        footR: [-30],
        armR: [-70, 40, 60],
        foreR: [-60],
      }),
      k(at(spin), ready, forward, reverse, stepIn(0.08, -0.12), {
        hips: [0, -330],
        spine: [6, -10],
        chest: [10, -20],
        head: [0, 10],
        armR: [-90, -24, 16],
        foreR: [-14],
        armL: [-30, 30, -40],
        foreL: [-90],
      }),
      k(0.78, ready, forward, reverse, stepIn(0.08, -0.1), {
        hips: [0, -352],
        chest: [8, -30],
        armR: [-66, -70, -4],
        foreR: [-40],
      }),
      k(1, ready),
    ],
  },
  // From a jump: the blade raised overhead in reverse grip and driven down
  // in front of the knees as the body drops.
  daggerDrop: {
    seconds: 0.3,
    events: [[at(drop), "strike"]],
    keys: [
      k(0, ready, {
        legL: [-40, 0, -6],
        shinL: [60],
        legR: [-20, 0, 8],
        shinR: [70],
      }),
      k(0.35, reverse, {
        root: [0, 0.04, 0],
        spine: [-10],
        chest: [-14],
        head: [-14],
        armR: [-172, -10, 10],
        foreR: [-40],
        armL: [-110, 20, -20],
        foreL: [-60],
        legL: [-60, 0, -6],
        shinL: [100],
        footL: [10],
        legR: [-40, 0, 8],
        shinR: [110],
        footR: [10],
      }),
      k(at(drop), reverse, {
        root: [0, -0.08, 0.06],
        spine: [18],
        chest: [26],
        head: [10],
        armR: [-80, -16, 6],
        foreR: [-10],
        armL: [-50, 20, -30],
        foreL: [-90],
        legL: [-70, 0, -6],
        shinL: [100],
        footL: [10],
        legR: [-30, 0, 8],
        shinR: [80],
        footR: [10],
      }),
      k(0.78, reverse, {
        root: [0, -0.1, 0.06],
        spine: [22],
        chest: [30],
        armR: [-50, -14, 8],
        foreR: [-20],
        armL: [-40, 20, -24],
        foreL: [-80],
        legL: [-50, 0, -6],
        shinL: [70],
        legR: [-20, 0, 8],
        shinR: [60],
      }),
      k(1, ready),
    ],
  },
};
