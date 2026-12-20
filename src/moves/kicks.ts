import type { Key, Source } from "../clips";
import type { Move } from "../combat";
import { euler, index, makeRig, restPose, solve, type Vec } from "../skeleton";

// Kicks shared by every melee weapon: each weapon plays them from its own
// guard, so the arms keep hold of what they carry while the legs kick. The
// clips own the legs (moves made with `kick` are body moves), and every key
// on the ground is planted: the root is moved so the support foot stays
// where the guard put it, whatever the bend of the knees and the turn of
// the hips. Only the flying kick leaves the ground, and the player with it.
type Part = Omit<Key, "t">;
export type Kick =
  | "legKick"
  | "teep"
  | "sideKick"
  | "axeKick"
  | "spinKick"
  | "flyingKick"
  | "airKick";
// Ticks each kick lasts and the tick its blow lands, the same for every
// weapon. Damage, reach and recovery are the weapon's to set.
export const kickTiming: { [k in Kick]: { ticks: number; hits: number[] } } = {
  legKick: { ticks: 16, hits: [7] },
  teep: { ticks: 20, hits: [8] },
  sideKick: { ticks: 24, hits: [11] },
  axeKick: { ticks: 28, hits: [15] },
  spinKick: { ticks: 34, hits: [20] },
  flyingKick: { ticks: 32, hits: [14] },
  airKick: { ticks: 30, hits: [13] },
};
// Upward speed of the flying kick's leap, in metres per second: up and down
// again in about 27 ticks, the blow landing near the top. The last stride
// plants and springs for `flyingRise` ticks before the feet leave.
export const flyingLeap = 4.5,
  flyingRise = 3;
// The striking foot of each kick.
const foot: { [k in Kick]: Move["limb"] } = {
  legKick: "footR",
  teep: "footL",
  sideKick: "footR",
  axeKick: "footR",
  spinKick: "footR",
  flyingKick: "footR",
  airKick: "footR",
};
const title = (k: Kick) => k[0].toUpperCase() + k.slice(1);
// A kick for the weapon whose clips start with `prefix`.
export function kick(
  name: Kick,
  prefix: string,
  m: Omit<Move, "clip" | "ticks" | "hits" | "limb">,
): Move {
  return {
    clip: prefix + title(name),
    ...kickTiming[name],
    body: true,
    limb: foot[name],
    impact: "punch",
    // The flying kicks hold the speed they are carried at until the feet
    // are down again; off a sprint the take-off follows a planted stride.
    ...(name === "flyingKick"
      ? { leap: flyingLeap, rise: flyingRise, carry: true }
      : name === "airKick"
        ? { carry: true }
        : {}),
    ...m,
  };
}

// Forward kinematics of a part on the reference figure, to plant its feet.
const joint: { [j: string]: number } = {
  hips: index.Hips,
  spine: index.Spine,
  chest: index.Chest,
  neck: index.Neck,
  head: index.Head,
  armL: index.LeftUpperArm,
  foreL: index.LeftLowerArm,
  handL: index.LeftHand,
  armR: index.RightUpperArm,
  foreR: index.RightLowerArm,
  handR: index.RightHand,
  legL: index.LeftUpperLeg,
  shinL: index.LeftLowerLeg,
  footL: index.LeftFoot,
  legR: index.RightUpperLeg,
  shinR: index.RightLowerLeg,
  footR: index.RightFoot,
};
const rig = makeRig();
function ankle(p: Part, side: "L" | "R"): Vec {
  const pose = restPose();
  for (const [j, a] of Object.entries(p))
    if (j in joint && a) pose.q[joint[j]] = euler(a[0], a[1] ?? 0, a[2] ?? 0);
  pose.root = p.root ?? [0, 0, 0];
  return solve(rig, pose).at[side === "L" ? index.LeftFoot : index.RightFoot];
}
// The part with its root moved so that the `side` foot is at `at`.
function plant(p: Part, side: "L" | "R", at: Vec): Part {
  const now = ankle(p, side),
    r = p.root ?? [0, 0, 0];
  return {
    ...p,
    root: [r[0] + at[0] - now[0], r[1] + at[1] - now[1], r[2] + at[2] - now[2]],
  };
}

// Keys with their roots moved to keep the `side` foot where the first key
// put it: a kick authored freely, stood on its support foot.
export function planted(keys: Key[], side: "L" | "R"): Key[] {
  const at = ankle(keys[0], side);
  return keys.map((k) => ({ ...plant(k, side, at), t: k.t }));
}

// The keys of each kick, over the weapon's guard. The guard is left foot
// forward; rear-leg kicks stand on the left foot, the push kick on the right.
// A flying kick gives its first and last poses (`from` and `to`) in place of
// the guard's and is drawn along smooth curves; a key with a foot named
// stands that foot on the ground.
type Plan = {
  support?: "L" | "R";
  from?: Part;
  to?: [Part, ("L" | "R")?];
  keys: [number, Part, ("L" | "R")?][];
};
const h = (k: Kick) => kickTiming[k].hits[0] / kickTiming[k].ticks;
const plans: { [k in Kick]: Plan } = {
  // A low round kick: the back shin swung into the thigh, the hips turning
  // over on the lead foot.
  legKick: {
    support: "L",
    keys: [
      [
        0.2,
        {
          hips: [0, 22],
          chest: [2, -10],
          head: [0, -10],
          legL: [-16, 0, -4],
          shinL: [28],
          footL: [-8],
          legR: [-38, 0, 24],
          shinR: [74],
          footR: [-10],
        },
      ],
      [
        h("legKick"),
        {
          hips: [0, -38, 6],
          spine: [-4, -4, -4],
          chest: [-2, -6],
          head: [2, 44],
          legL: [-12, 0, -4],
          shinL: [20],
          footL: [-6],
          legR: [-66, 0, 52],
          shinR: [10],
          footR: [30],
        },
      ],
      [
        0.7,
        {
          hips: [0, -16],
          chest: [0, 4],
          head: [0, 10],
          legL: [-16, 0, -4],
          shinL: [26],
          footL: [-8],
          legR: [-36, 0, 22],
          shinR: [80],
          footR: [-10],
        },
      ],
    ],
  },
  // The push kick: the lead knee drawn up and the sole driven straight out
  // into the belly, leaning back over the rear foot.
  teep: {
    support: "R",
    keys: [
      [
        0.18,
        {
          spine: [-6],
          chest: [-4, -4],
          legL: [-84, 0, -4],
          shinL: [108],
          footL: [-12],
          legR: [6, 0, 6],
          shinR: [24],
          footR: [-26],
        },
      ],
      [
        h("teep"),
        {
          hips: [0, -6],
          spine: [-14],
          chest: [-8, -2],
          head: [14, 6],
          legL: [-88, 0, -4],
          shinL: [4],
          footL: [-46],
          legR: [4, 0, 6],
          shinR: [16],
          footR: [-18],
        },
      ],
      [
        0.66,
        {
          spine: [-8],
          chest: [-4],
          head: [6],
          legL: [-72, 0, -4],
          shinL: [98],
          footL: [-14],
          legR: [6, 0, 6],
          shinR: [22],
          footR: [-24],
        },
      ],
    ],
  },
  // Turned side on, the back knee chambered across the body and the heel
  // thrust straight out at the ribs, the body leaning away from it.
  sideKick: {
    support: "L",
    keys: [
      [
        0.24,
        {
          hips: [0, -60],
          spine: [0, 20, 6],
          chest: [0, 24],
          head: [0, 16],
          legL: [-14, 0, -4],
          shinL: [34],
          footL: [-10],
          legR: [-60, 0, 54],
          shinR: [118],
          footR: [-10],
        },
      ],
      [
        h("sideKick"),
        {
          hips: [0, -84],
          spine: [0, 24, 16],
          chest: [-4, 30, 6],
          head: [0, 26, -12],
          legL: [-6, 0, -4],
          shinL: [14],
          footL: [-6],
          legR: [-10, 0, 84],
          shinR: [2],
          footR: [-20],
        },
      ],
      [
        0.7,
        {
          hips: [0, -50],
          spine: [0, 16, 6],
          chest: [0, 20],
          head: [0, 14],
          legL: [-14, 0, -4],
          shinL: [30],
          footL: [-8],
          legR: [-56, 0, 48],
          shinR: [112],
          footR: [-10],
        },
      ],
    ],
  },
  // The straight back leg swung up high in front and the heel brought down
  // like an axe on the collar bone.
  axeKick: {
    support: "L",
    keys: [
      [
        0.22,
        {
          hips: [0, 12],
          spine: [-6],
          chest: [-6],
          legL: [-10, 0, -4],
          shinL: [16],
          footL: [-6],
          legR: [-90, 0, 18],
          shinR: [30],
          footR: [10],
        },
      ],
      [
        0.4,
        {
          hips: [0, 4],
          spine: [-16],
          chest: [-10],
          head: [14],
          legL: [-6, 0, -4],
          shinL: [8],
          footL: [-4],
          legR: [-138, 0, 10],
          shinR: [6],
          footR: [20],
        },
      ],
      [
        h("axeKick"),
        {
          hips: [0, 0],
          spine: [8],
          chest: [8],
          head: [-4],
          legL: [-10, 0, -4],
          shinL: [22],
          footL: [-8],
          legR: [-84, 0, 6],
          shinR: [4],
          footR: [-10],
        },
      ],
      [
        0.74,
        {
          spine: [6],
          chest: [6],
          legL: [-14, 0, -4],
          shinL: [28],
          footL: [-8],
          legR: [-36, 0, 6],
          shinR: [36],
          footR: [-2],
        },
      ],
    ],
  },
  // The spinning hook kick: a full turn to the right on the lead foot, the
  // head leading over the right shoulder, the back leg swinging out straight
  // and hooking the heel through in front before it folds back down.
  spinKick: {
    support: "L",
    keys: [
      [
        0.12,
        {
          hips: [0, 40],
          chest: [2, 8],
          head: [0, 10],
          legL: [-12, 0, -2],
          shinL: [30],
          footL: [-10],
          legR: [6, 0, 8],
          shinR: [30],
          footR: [-20],
        },
      ],
      [
        0.26,
        {
          hips: [0, 120],
          chest: [2, 10],
          head: [0, 50],
          legL: [-4, 0, 0],
          shinL: [18],
          footL: [-8],
          legR: [-20, 0, 30],
          shinR: [74],
          footR: [-10],
        },
      ],
      [
        0.4,
        {
          hips: [0, 205, 8],
          spine: [-4, 0, -6],
          chest: [-2, 6],
          head: [0, 44],
          legL: [-2, 0, 0],
          shinL: [12],
          footL: [-6],
          legR: [-40, 0, 70],
          shinR: [40],
          footR: [10],
        },
      ],
      [
        0.5,
        {
          hips: [0, 255, 14],
          spine: [-6, 0, -12],
          chest: [-4, 0, -4],
          head: [0, 34],
          legL: [-2, 0, 0],
          shinL: [10],
          footL: [-6],
          legR: [-56, 0, 90],
          shinR: [16],
          footR: [20],
        },
      ],
      [
        h("spinKick"),
        {
          hips: [0, 292, 18],
          spine: [-6, 0, -16],
          chest: [-4, -4, -6],
          head: [0, 22, 6],
          legL: [-2, 0, 0],
          shinL: [10],
          footL: [-6],
          legR: [-64, 0, 98],
          shinR: [10],
          footR: [20],
        },
      ],
      [
        0.68,
        {
          hips: [0, 335, 10],
          spine: [-4, 0, -8],
          chest: [-2, -6],
          head: [0, 0],
          legL: [-4, 0, 0],
          shinL: [16],
          footL: [-6],
          legR: [-56, 0, 64],
          shinR: [50],
          footR: [0],
        },
      ],
      [
        0.8,
        {
          hips: [0, 378, 4],
          spine: [-2],
          chest: [0, -6],
          head: [0, -10],
          legL: [-12, 0, -4],
          shinL: [24],
          footL: [-6],
          legR: [-34, 0, 18],
          shinR: [88],
          footR: [-10],
        },
      ],
      [
        0.9,
        {
          hips: [0, 372],
          head: [0, -6],
          legL: [-18, 0, -4],
          shinL: [26],
          footL: [-6],
          legR: [-2, 0, 8],
          shinR: [34],
          footR: [-22],
        },
      ],
    ],
  },
  // Off a sprint: the last stride plants the left foot and springs off it
  // as the right knee drives up, the body turning side on in the air with
  // the right side to the mark and leaning away from it, the left leg tucked
  // under. The right knee is drawn up to the chest, the foot by the hip,
  // then the leg is shot out straight, heel first at chest height, while
  // still in the air; folded back, the body turns square again, the left leg
  // reaches for the ground and the run goes on from the landing stride.
  flyingKick: {
    from: {
      // The plant: the left foot coming down under the hips, the right leg
      // trailing from the stride before, leaning into the run.
      root: [0, -0.03, 0],
      hips: [0, -4],
      spine: [10],
      chest: [4],
      head: [-6],
      legL: [-26, 0, -4],
      shinL: [34],
      footL: [-8],
      legR: [18, 0, 6],
      shinR: [70],
      footR: [12],
    },
    keys: [
      // The spring as the feet leave: the left leg straight behind, pushing
      // off the toes, the right knee driven up in front.
      [
        flyingRise / 32,
        {
          root: [0, -0.01, 0.03],
          hips: [0, -14],
          spine: [8],
          chest: [4],
          head: [-4, 10],
          legL: [16, 0, -4],
          shinL: [22],
          footL: [24],
          legR: [-70, 0, 14],
          shinR: [104],
          footR: [-8],
        },
      ],
      // Turning side on, both legs drawing up.
      [
        0.19,
        {
          root: [0, 0.04, 0.04],
          hips: [0, -58, -6],
          spine: [-4, 10, 10],
          chest: [-2, 8, 4],
          head: [0, 40, -6],
          legL: [-44, 0, -10],
          shinL: [84],
          footL: [6],
          legR: [-36, 0, 78],
          shinR: [136],
          footR: [-10],
        },
      ],
      // The chamber: side on, the right knee pulled up high, the foot
      // tucked in by the hip, the left leg folded under.
      [
        0.28,
        {
          root: [0, 0.08, 0.04],
          hips: [0, -84, -8],
          spine: [-6, 6, 14],
          chest: [-4, 4, 6],
          head: [0, 70, -12],
          legL: [-72, 0, -10],
          shinL: [124],
          footL: [10],
          legR: [0, 0, 120],
          shinR: [148],
          footR: [-12],
        },
      ],
      // The blow: the leg driven out straight, heel first at the chest.
      [
        h("flyingKick"),
        {
          root: [0, 0.1, 0.02],
          hips: [0, -88, -10],
          spine: [-4, 8, 18],
          chest: [-4, 6, 8],
          head: [0, 70, -16],
          legL: [-66, 0, -10],
          shinL: [120],
          footL: [10],
          legR: [-20, 0, 92],
          shinR: [2],
          footR: [-22],
        },
      ],
      // Held out a moment.
      [
        0.52,
        {
          root: [0, 0.08, 0.02],
          hips: [0, -86, -8],
          spine: [-4, 8, 16],
          chest: [-4, 6, 6],
          head: [0, 68, -14],
          legL: [-62, 0, -10],
          shinL: [116],
          footL: [10],
          legR: [-16, 0, 88],
          shinR: [14],
          footR: [-20],
        },
      ],
      // Folded back to the chamber.
      [
        0.66,
        {
          root: [0, 0.06, 0.04],
          hips: [0, -68, -6],
          spine: [-4, 10, 10],
          chest: [-2, 8, 4],
          head: [0, 44, -8],
          legL: [-54, 0, -8],
          shinL: [104],
          footL: [6],
          legR: [-12, 0, 104],
          shinR: [138],
          footR: [-12],
        },
      ],
      // Squared up again, the legs unfolding under the body.
      [
        0.79,
        {
          root: [0, 0.03, 0.04],
          hips: [0, -12],
          spine: [4],
          chest: [2],
          head: [-2, 6],
          legL: [-40, 0, -6],
          shinL: [60],
          footL: [-8],
          legR: [-14, 0, 8],
          shinR: [62],
          footR: [-12],
        },
      ],
      // Reaching for the ground: the left leg out in front, the right
      // trailing, as a runner coming down from a bound.
      [
        0.875,
        {
          root: [0, 0.01, 0.03],
          hips: [0, -4],
          spine: [6],
          chest: [2],
          head: [-4],
          legL: [-40, 0, -4],
          shinL: [30],
          footL: [-6],
          legR: [8, 0, 6],
          shinR: [70],
          footR: [4],
        },
      ],
      // Touching down on the left foot, the knee giving to soak it up.
      [
        (flyingRise + 27) / 32,
        {
          hips: [0, -2],
          spine: [10],
          chest: [4],
          head: [-6],
          legL: [-30, 0, -4],
          shinL: [48],
          footL: [-12],
          legR: [-6, 0, 6],
          shinR: [86],
          footR: [6],
        },
        "L",
      ],
    ],
    // Running on: the left leg under the hips driving back, the right knee
    // coming through for the next stride.
    to: [
      {
        spine: [9],
        chest: [4],
        head: [-6],
        legL: [-12, 0, -4],
        shinL: [30],
        footL: [-2],
        legR: [-40, 0, 6],
        shinR: [96],
        footR: [-4],
      },
      "L",
    ],
  },
  // In the air on the move, already off the ground: the same side-on kick
  // gathered from the jump without the spring, the right knee chambered and
  // shot out while the jump carries the body on, then the legs reach down
  // to land running.
  airKick: {
    from: {
      root: [0, 0.02, 0],
      hips: [0, -6],
      spine: [6],
      chest: [2],
      head: [-4],
      legL: [-46, 0, -6],
      shinL: [80],
      footL: [-4],
      legR: [-30, 0, 8],
      shinR: [86],
      footR: [-8],
    },
    keys: [
      // Turning side on, both knees drawing up.
      [
        0.16,
        {
          root: [0, 0.04, 0.04],
          hips: [0, -56, -6],
          spine: [-4, 10, 10],
          chest: [-2, 8, 4],
          head: [0, 40, -6],
          legL: [-58, 0, -10],
          shinL: [112],
          footL: [6],
          legR: [-34, 0, 76],
          shinR: [136],
          footR: [-10],
        },
      ],
      // The chamber.
      [
        0.25,
        {
          root: [0, 0.07, 0.04],
          hips: [0, -84, -8],
          spine: [-6, 6, 14],
          chest: [-4, 4, 6],
          head: [0, 70, -12],
          legL: [-72, 0, -10],
          shinL: [124],
          footL: [10],
          legR: [0, 0, 120],
          shinR: [148],
          footR: [-12],
        },
      ],
      // The blow.
      [
        h("airKick"),
        {
          root: [0, 0.08, 0.02],
          hips: [0, -88, -10],
          spine: [-4, 8, 18],
          chest: [-4, 6, 8],
          head: [0, 70, -16],
          legL: [-66, 0, -10],
          shinL: [120],
          footL: [10],
          legR: [-20, 0, 92],
          shinR: [2],
          footR: [-22],
        },
      ],
      // Held out a moment.
      [
        0.52,
        {
          root: [0, 0.07, 0.02],
          hips: [0, -86, -8],
          spine: [-4, 8, 16],
          chest: [-4, 6, 6],
          head: [0, 68, -14],
          legL: [-62, 0, -10],
          shinL: [116],
          footL: [10],
          legR: [-16, 0, 88],
          shinR: [14],
          footR: [-20],
        },
      ],
      // Folded back.
      [
        0.66,
        {
          root: [0, 0.05, 0.04],
          hips: [0, -66, -6],
          spine: [-4, 10, 10],
          chest: [-2, 8, 4],
          head: [0, 44, -8],
          legL: [-54, 0, -8],
          shinL: [104],
          footL: [6],
          legR: [-12, 0, 104],
          shinR: [138],
          footR: [-12],
        },
      ],
      // Squared up, the legs unfolding.
      [
        0.8,
        {
          root: [0, 0.02, 0.03],
          hips: [0, -10],
          spine: [4],
          chest: [2],
          head: [-2, 4],
          legL: [-42, 0, -6],
          shinL: [58],
          footL: [-8],
          legR: [-12, 0, 8],
          shinR: [64],
          footR: [-12],
        },
      ],
    ],
    // Ready to come down running, the left leg reaching in front.
    to: [
      {
        root: [0, 0.01, 0.03],
        hips: [0, -4],
        spine: [6],
        chest: [2],
        head: [-4],
        legL: [-40, 0, -4],
        shinL: [32],
        footL: [-6],
        legR: [6, 0, 6],
        shinR: [72],
        footR: [4],
      },
    ],
  },
};

// Monotone cubic through the keys, one number at a time: no overshoot past a
// key (so no knee bends back the wrong way), and no corner at one either.
function monotone(t: number[], y: number[]): (x: number) => number {
  const n = t.length,
    d = t.slice(1).map((ti, i) => (y[i + 1] - y[i]) / (ti - t[i] || 1)),
    m = y.map((_, i) =>
      i === 0
        ? d[0]
        : i === n - 1
          ? d[n - 2]
          : d[i - 1] * d[i] <= 0
            ? 0
            : (d[i - 1] + d[i]) / 2,
    );
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i],
      b = m[i + 1] / d[i],
      s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      m[i] = k * a * d[i];
      m[i + 1] = k * b * d[i];
    }
  }
  // The ends ease in and out of their keys.
  m[0] = m[n - 1] = 0;
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > t[i + 1]) i++;
    const h = t[i + 1] - t[i] || 1,
      u = Math.min(1, Math.max(0, (x - t[i]) / h)),
      u2 = u * u,
      u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * y[i] +
      (u3 - 2 * u2 + u) * h * m[i] +
      (-2 * u3 + 3 * u2) * y[i + 1] +
      (u3 - u2) * h * m[i + 1]
    );
  };
}
// The keys sampled along smooth curves at every tick of a move `ticks`
// long, so the pose flows through each key rather than turning a corner at
// it, as the plain key to key blend would. Samples that the blend between
// their neighbours already gives to within `within` degrees (and as many
// millimetres of root) are left out, to keep the exported clips small.
export function splined(keys: Key[], ticks: number, within = 5): Key[] {
  const t = keys.map((k) => k.t);
  const parts = [...new Set(keys.flatMap((k) => Object.keys(k)))].filter(
    (j) => j !== "t",
  ) as (keyof Key)[];
  const curves = parts.map((j) => {
    const axes = [0, 1, 2].map((a) =>
      monotone(
        t,
        keys.map((k) => (k[j] as number[] | undefined)?.[a] ?? 0),
      ),
    );
    return [j, axes] as const;
  });
  // Every value of every sample, roots in millimetres.
  const values = [...Array(ticks + 1).keys()].map((i) =>
    curves.flatMap(([j, axes]) =>
      axes.map((f) => f(i / ticks) * (j === "root" ? 1000 : 1)),
    ),
  );
  const close = (from: number, to: number) => {
    for (let i = from + 1; i < to; i++) {
      const u = (i - from) / (to - from);
      if (
        values[i].some(
          (v, n) =>
            Math.abs(
              v - values[from][n] - (values[to][n] - values[from][n]) * u,
            ) > within,
        )
      )
        return false;
    }
    return true;
  };
  const kept = [0];
  for (let i = 1; i < ticks; i++)
    if (!close(kept[kept.length - 1], i + 1)) kept.push(i);
  kept.push(ticks);
  return kept.map((i) => {
    const at = i / ticks,
      k: Key = { t: at };
    for (const [j, axes] of curves)
      (k as Record<string, unknown>)[j] = axes.map((f) => f(at));
    return k;
  });
}

// The part with its root raised or lowered to stand the `side` foot at the
// height the guard stands it.
const stood = (p: Part, side: "L" | "R", guard: Part): Part => {
  const at = ankle(p, side);
  return plant(p, side, [at[0], ankle(guard, side)[1], at[2]]);
};

// The clips of the named kicks, played from `guard`.
export function kickClips(
  prefix: string,
  guard: Part,
  names: Kick[],
): { [name: string]: Source } {
  const out: { [name: string]: Source } = {};
  for (const name of names) {
    const plan = plans[name],
      t = kickTiming[name];
    const pose = (p: Part, foot?: "L" | "R"): Part => {
      const key = { ...guard, ...p };
      // On the ground the support foot stays where the guard put it, and a
      // flying kick's touchdown stands its foot on the ground.
      return plan.support
        ? plant(key, plan.support, ankle(guard, plan.support))
        : foot
          ? stood(key, foot, guard)
          : key;
    };
    const keys: Key[] = [
      { t: 0, ...pose(plan.from ?? {}) },
      ...plan.keys.map(([at, p, foot]) => ({ t: at, ...pose(p, foot) })),
      { t: 1, ...(plan.to ? pose(...plan.to) : guard) },
    ];
    out[prefix + title(name)] = {
      seconds: t.ticks / 60,
      events: [[h(name), "strike"]],
      keys: plan.from ? splined(keys, t.ticks) : keys,
    };
  }
  return out;
}
