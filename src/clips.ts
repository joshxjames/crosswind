import {
  euler,
  index,
  names,
  type BoneName,
  type Quat,
  type Vec,
} from "./skeleton";

// Authored keyframes. Angles are degrees as [x, y, z] per joint, root is the
// hip offset in metres for the 1.81 m reference figure. Joints left out of a
// key rest at zero. Looping clips wrap from the last key back to the first.
const short = {
  hips: "Hips",
  spine: "Spine",
  chest: "Chest",
  neck: "Neck",
  head: "Head",
  armL: "LeftUpperArm",
  foreL: "LeftLowerArm",
  handL: "LeftHand",
  armR: "RightUpperArm",
  foreR: "RightLowerArm",
  handR: "RightHand",
  legL: "LeftUpperLeg",
  shinL: "LeftLowerLeg",
  footL: "LeftFoot",
  legR: "RightUpperLeg",
  shinR: "RightLowerLeg",
  footR: "RightFoot",
} as const satisfies { [key: string]: BoneName };
type Joint = keyof typeof short;
type Angles = [number, number?, number?];
type Key = { t: number; root?: Vec } & { [J in Joint]?: Angles };
type Source = {
  seconds: number;
  loop?: boolean;
  // Ground speed the cycle was authored for. Playback follows actual speed.
  pace?: number;
  events?: [number, string][];
  keys: Key[];
};
export type Track = { t: number; q: Quat[]; root: Vec };
export type Clip = {
  name: string;
  seconds: number;
  loop: boolean;
  pace: number;
  events: [number, string][];
  tracks: Track[];
};
const joints = Object.keys(short) as Joint[];
function compile(name: string, s: Source): Clip {
  return {
    name,
    seconds: s.seconds,
    loop: !!s.loop,
    pace: s.pace ?? 0,
    events: s.events ?? [],
    tracks: s.keys.map((k) => {
      const q = names.map(() => euler(0));
      for (const j of joints) {
        const a = k[j];
        if (a) q[index[short[j]]] = euler(a[0], a[1] ?? 0, a[2] ?? 0);
      }
      return { t: k.t, q, root: k.root ?? [0, 0, 0] };
    }),
  };
}
// One locomotion cycle sampled into eight keys. Left foot leads at t = 0.25.
function gait(o: {
  stride: number;
  lift: number;
  arms: number;
  elbow: number;
  lean: number;
  bounce: number;
  squat?: number;
  spread?: number;
  roll?: number;
}): Key[] {
  const squat = o.squat ?? 0;
  return Array.from({ length: 8 }, (_, i) => {
    const t = i / 8,
      a = 2 * Math.PI * t,
      s = Math.sin(a),
      c = Math.cos(a);
    const thigh = (side: number) => -squat * 0.62 - side * o.stride * s;
    const knee = (side: number) => squat + 6 + o.lift * Math.max(0, side * c);
    const spread = o.spread ?? 0;
    return {
      t,
      root: [
        0,
        -0.0038 * squat - o.bounce * (1 - Math.abs(s)),
        0.0012 * squat,
      ] as Vec,
      hips: [0, -o.stride * 0.12 * s, o.roll ?? 0] as Angles,
      spine: [o.lean * 0.5, o.stride * 0.1 * s] as Angles,
      chest: [o.lean * 0.5 + squat * 0.3, o.stride * 0.14 * s] as Angles,
      head: [-o.lean * 0.6 - squat * 0.25] as Angles,
      legL: [thigh(1)],
      shinL: [knee(1)],
      footL: [-thigh(1) - knee(1)],
      legR: [thigh(-1)],
      shinR: [knee(-1)],
      footR: [-thigh(-1) - knee(-1)],
      armL: [o.arms * s - squat * 0.2, 0, -4 - spread] as Angles,
      foreL: [-o.elbow - o.arms * 0.25 * Math.max(0, -s)],
      armR: [-o.arms * s - squat * 0.2, 0, 4 + spread] as Angles,
      foreR: [-o.elbow - o.arms * 0.25 * Math.max(0, s)],
    };
  });
}
const steps: [number, string][] = [
  [0.3, "footLeft"],
  [0.8, "footRight"],
];
const hangArms = {
  armL: [-172, 0, -6] as Angles,
  armR: [-172, 0, 6] as Angles,
};
const tuck = {
  legL: [-110] as Angles,
  shinL: [125] as Angles,
  legR: [-104] as Angles,
  shinR: [120] as Angles,
  chest: [48] as Angles,
  spine: [30] as Angles,
  head: [36] as Angles,
  armL: [-58, 0, -8] as Angles,
  foreL: [-110] as Angles,
  armR: [-58, 0, 8] as Angles,
  foreR: [-110] as Angles,
};
const guard = {
  armR: [-62, -22, 18] as Angles,
  foreR: [-112] as Angles,
  armL: [-54, 26, -16] as Angles,
  foreL: [-118] as Angles,
  chest: [4, -8] as Angles,
};
const pistol = {
  armR: [-84, -6, 2] as Angles,
  foreR: [-4] as Angles,
  armL: [-76, 30, -4] as Angles,
  foreL: [-26] as Angles,
  chest: [2, 6] as Angles,
};
const long = {
  armR: [10, -40, 14] as Angles,
  foreR: [-120] as Angles,
  armL: [-80, 22, -4] as Angles,
  foreL: [-18] as Angles,
  chest: [3, 24] as Angles,
  spine: [0, 12] as Angles,
  head: [0, -30] as Angles,
};
// Hanging from a ledge: both arms up, the body drawn a quarter metre lower
// than gameplay holds it so the arms are nearly straight to the hands on
// the ledge, and in against the wall with the feet resting on it.
const hangPose: Key = {
  t: 0,
  root: [0, -0.25, 0.06],
  ...hangArms,
  foreL: [-6],
  foreR: [-6],
  head: [-20],
  legL: [-4, 0, -3],
  shinL: [14],
  footL: [26],
  legR: [0, 0, 3],
  shinR: [12],
  footR: [26],
};
// The same key with the sides swapped: a move led by the other leg.
const pairs: [Joint, Joint][] = [
  ["armL", "armR"],
  ["foreL", "foreR"],
  ["handL", "handR"],
  ["legL", "legR"],
  ["shinL", "shinR"],
  ["footL", "footR"],
];
function mirror(k: Key): Key {
  const flip = (a: Angles): Angles => [a[0], -(a[1] ?? 0), -(a[2] ?? 0)];
  const out: Key = { t: k.t };
  if (k.root) out.root = [-k.root[0], k.root[1], k.root[2]];
  for (const j of joints) {
    const a = k[j];
    if (a) out[j] = flip(a);
  }
  for (const [l, r] of pairs) {
    const a = k[l],
      b = k[r];
    delete out[l];
    delete out[r];
    if (b) out[l] = flip(b);
    if (a) out[r] = flip(a);
  }
  return out;
}
// Climbing moves, played by the progress of the move in gameplay, led by
// the left leg. Up: the left foot steps up onto the wall, the leg pushes
// the body up while the right hand reaches for the next ledge, then the
// left hand follows. Down: the left foot feels for the wall below, the body
// lowers onto it and the hands follow down. Over the top: pull up, the left
// knee onto the roof, then stand.
const climbUp: Key[] = [
  { ...hangPose, t: 0 },
  {
    t: 0.2,
    root: [0, -0.25, 0.08],
    ...hangArms,
    foreL: [-30],
    foreR: [-30],
    spine: [6],
    chest: [10],
    head: [-24],
    legL: [-100, 0, -6],
    shinL: [118],
    footL: [-20],
    legR: [4, 0, 3],
    shinR: [14],
    footR: [20],
  },
  {
    t: 0.45,
    root: [0, -0.2, 0.08],
    armL: [-30, 0, -14],
    foreL: [-70],
    armR: [-178, 0, 10],
    foreR: [-4],
    chest: [14],
    head: [-30],
    legL: [-62, 0, -6],
    shinL: [80],
    footL: [-18],
    legR: [10, 0, 4],
    shinR: [30],
    footR: [20],
  },
  {
    t: 0.75,
    root: [0, -0.24, 0.07],
    armL: [-176, 0, -10],
    foreL: [-6],
    armR: [-172, 0, 6],
    foreR: [-20],
    chest: [6],
    head: [-22],
    legL: [-20, 0, -4],
    shinL: [30],
    footL: [0],
    legR: [-35, 0, 4],
    shinR: [70],
    footR: [10],
  },
  { ...hangPose, t: 1 },
];
// One hand-over-hand step along a ledge to the right, played by the
// progress of the step. The hands are placed on the ledge in turn by the
// grip, so this carries the body: it pulls up a little on bent arms so the
// hands can reach wide, leans towards the reaching right hand while the
// right leg swings out to lead, the hips follow over, then the left leg
// swings across after them and the body settles back into the hang.
const shimmyStep: Key[] = [
  { ...hangPose, t: 0 },
  {
    ...hangPose,
    t: 0.3,
    root: [0.05, -0.13, 0.06],
    chest: [0, 0, -4],
    legL: [-2, 0, 2],
    legR: [-8, 0, 16],
    shinR: [22],
    footR: [20],
  },
  {
    ...hangPose,
    t: 0.55,
    root: [0.01, -0.15, 0.06],
    chest: [0, 0, -2],
    legL: [-10, 0, 9],
    shinL: [26],
    legR: [-3, 0, 8],
  },
  {
    ...hangPose,
    t: 0.8,
    root: [-0.03, -0.14, 0.06],
    chest: [0, 0, 2],
    legL: [-6, 0, 1],
    shinL: [20],
    legR: [0, 0, 5],
  },
  { ...hangPose, t: 1 },
];
const climbDown: Key[] = [
  { ...hangPose, t: 0 },
  {
    t: 0.15,
    root: [0, -0.25, 0.06],
    ...hangArms,
    foreL: [-30],
    foreR: [-30],
    head: [-10],
    legL: [14, 0, -4],
    shinL: [6],
    footL: [30],
    legR: [-4, 0, 3],
    shinR: [12],
    footR: [26],
  },
  {
    t: 0.45,
    root: [0, -0.22, 0.08],
    armL: [-110, 0, -10],
    foreL: [-40],
    armR: [-150, 0, 8],
    foreR: [-20],
    chest: [12],
    head: [10],
    legL: [-50, 0, -6],
    shinL: [70],
    footL: [-10],
    legR: [6, 0, 3],
    shinR: [20],
    footR: [20],
  },
  {
    t: 0.75,
    root: [0, -0.24, 0.07],
    armL: [-168, 0, -6],
    foreL: [-10],
    armR: [-160, 0, 8],
    foreR: [-16],
    chest: [6],
    head: [-12],
    legL: [-24, 0, -4],
    shinL: [36],
    footL: [10],
    legR: [-6, 0, 3],
    shinR: [16],
    footR: [24],
  },
  { ...hangPose, t: 1 },
];
const mantleUp: Key[] = [
  { ...hangPose, t: 0 },
  {
    t: 0.3,
    root: [0, -0.18, 0.06],
    armL: [-120, 0, -14],
    foreL: [-110],
    armR: [-120, 0, 14],
    foreR: [-110],
    chest: [18],
    head: [-10],
    legL: [-30, 0, -4],
    shinL: [50],
    footL: [10],
    legR: [-10, 0, 3],
    shinR: [24],
    footR: [20],
  },
  {
    t: 0.55,
    root: [0, -0.12, 0.1],
    armL: [-20, 0, -18],
    foreL: [-30],
    armR: [-20, 0, 18],
    foreR: [-30],
    spine: [10],
    chest: [34],
    head: [-10],
    legL: [-105, 0, -8],
    shinL: [125],
    footL: [-15],
    legR: [8, 0, 3],
    shinR: [30],
    footR: [20],
  },
  {
    t: 0.8,
    root: [0, -0.35, 0.04],
    armL: [-30, 0, -12],
    foreL: [-40],
    armR: [-30, 0, 12],
    foreR: [-40],
    chest: [24],
    legL: [-80, 0, -4],
    shinL: [110],
    footL: [-30],
    legR: [-60, 0, 4],
    shinR: [100],
    footR: [-30],
  },
  {
    t: 1,
    armL: [-6, 0, -8],
    foreL: [-12],
    armR: [-6, 0, 8],
    foreR: [-12],
    chest: [4],
  },
];
const sources: { [name: string]: Source } = {
  idle: {
    seconds: 3.2,
    loop: true,
    keys: [
      {
        t: 0,
        armL: [2, 0, -5],
        foreL: [-8],
        armR: [2, 0, 5],
        foreR: [-8],
        legL: [-1, 0, -2],
        legR: [-1, 0, 2],
      },
      {
        t: 0.5,
        root: [0, -0.008, 0],
        chest: [2.5],
        head: [-2],
        armL: [4, 0, -7],
        foreL: [-12],
        armR: [4, 0, 7],
        foreR: [-12],
        legL: [-3, 0, -2],
        shinL: [5],
        footL: [-2],
        legR: [-3, 0, 2],
        shinR: [5],
        footR: [-2],
      },
    ],
  },
  walk: {
    seconds: 0.95,
    loop: true,
    pace: 3,
    events: steps,
    keys: gait({
      stride: 24,
      lift: 36,
      arms: 18,
      elbow: 12,
      lean: 3,
      bounce: 0.02,
    }),
  },
  run: {
    seconds: 0.64,
    loop: true,
    pace: 6,
    events: steps,
    keys: gait({
      stride: 38,
      lift: 72,
      arms: 40,
      elbow: 72,
      lean: 11,
      bounce: 0.045,
    }),
  },
  sprint: {
    seconds: 0.5,
    loop: true,
    pace: 9,
    events: steps,
    keys: gait({
      stride: 50,
      lift: 98,
      arms: 56,
      elbow: 88,
      lean: 20,
      bounce: 0.06,
    }),
  },
  crouchWalk: {
    seconds: 0.9,
    loop: true,
    pace: 2,
    events: steps,
    keys: gait({
      stride: 18,
      lift: 26,
      arms: 8,
      elbow: 60,
      lean: 16,
      bounce: 0.01,
      squat: 100,
    }),
  },
  balance: {
    seconds: 1,
    loop: true,
    pace: 3,
    events: steps,
    keys: gait({
      stride: 18,
      lift: 24,
      arms: 4,
      elbow: 8,
      lean: 2,
      bounce: 0.01,
      spread: 68,
    }),
  },
  wallRun: {
    seconds: 0.56,
    loop: true,
    pace: 7,
    events: steps,
    keys: gait({
      stride: 44,
      lift: 84,
      arms: 46,
      elbow: 80,
      lean: 12,
      bounce: 0.04,
      roll: 18,
    }),
  },
  // Sidestep used while aiming: the legs open and close instead of striding.
  strafe: {
    seconds: 0.7,
    loop: true,
    pace: 3,
    events: steps,
    keys: [0, 0.25, 0.5, 0.75].map((t, i) => {
      const open = i === 1 ? 1 : i === 3 ? -1 : 0;
      return {
        t,
        root: [0, open ? -0.02 : -0.045, 0] as Vec,
        legL: [-8, 0, -4 - 14 * Math.max(0, open)] as Angles,
        shinL: [16 + (open > 0 ? 18 : 0)] as Angles,
        footL: [-8] as Angles,
        legR: [-8, 0, 4 + 14 * Math.max(0, -open)] as Angles,
        shinR: [16 + (open < 0 ? 18 : 0)] as Angles,
        footR: [-8] as Angles,
        chest: [4] as Angles,
      };
    }),
  },
  crouch: {
    seconds: 2.6,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      t,
      root: [0, -0.4 - t * 0.02, 0.1] as Vec,
      legL: [-78, 0, -5] as Angles,
      shinL: [118] as Angles,
      footL: [-40] as Angles,
      legR: [-66, 0, 5] as Angles,
      shinR: [112] as Angles,
      footR: [-46] as Angles,
      spine: [14] as Angles,
      chest: [22 + t * 3] as Angles,
      head: [-24] as Angles,
      armL: [-24, 0, -8] as Angles,
      foreL: [-70] as Angles,
      armR: [-24, 0, 8] as Angles,
      foreR: [-70] as Angles,
    })),
  },
  jump: {
    seconds: 0.3,
    keys: [
      {
        t: 0,
        root: [0, -0.1, 0],
        legL: [-30],
        shinL: [55],
        legR: [-30],
        shinR: [55],
        chest: [10],
        armL: [30],
        armR: [30],
      },
      {
        t: 1,
        legL: [-42],
        shinL: [70],
        footL: [20],
        legR: [-8],
        shinR: [24],
        footR: [28],
        chest: [-4],
        armL: [-70, 0, -24],
        foreL: [-30],
        armR: [-70, 0, 24],
        foreR: [-30],
      },
    ],
  },
  fall: {
    seconds: 0.8,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      t,
      legL: [-22 + t * 16, 0, -6] as Angles,
      shinL: [40 - t * 16] as Angles,
      footL: [22] as Angles,
      legR: [-6 - t * 16, 0, 6] as Angles,
      shinR: [26 + t * 16] as Angles,
      footR: [22] as Angles,
      chest: [6] as Angles,
      armL: [-40, 0, -62 - t * 16] as Angles,
      foreL: [-28] as Angles,
      armR: [-40, 0, 62 + t * 16] as Angles,
      foreR: [-28] as Angles,
    })),
  },
  land: {
    seconds: 0.16,
    events: [[0, "land"]],
    keys: [
      {
        t: 0,
        root: [0, -0.16, 0],
        legL: [-36],
        shinL: [66],
        footL: [-30],
        legR: [-36],
        shinR: [66],
        footR: [-30],
        chest: [14],
        armL: [-12, 0, -18],
        armR: [-12, 0, 18],
      },
      {
        t: 1,
        root: [0, -0.04, 0],
        legL: [-10],
        shinL: [18],
        footL: [-8],
        legR: [-10],
        shinR: [18],
        footR: [-8],
        chest: [4],
      },
    ],
  },
  softLand: {
    seconds: 0.4,
    events: [[0, "land"]],
    keys: [
      {
        t: 0,
        root: [0, -0.34, 0.04],
        legL: [-66],
        shinL: [112],
        footL: [-46],
        legR: [-60],
        shinR: [106],
        footR: [-46],
        chest: [30],
        head: [-10],
        armL: [-40, 0, -22],
        foreL: [-40],
        armR: [-40, 0, 22],
        foreR: [-40],
      },
      {
        t: 0.5,
        root: [0, -0.3, 0.04],
        legL: [-60],
        shinL: [104],
        footL: [-44],
        legR: [-56],
        shinR: [100],
        footR: [-44],
        chest: [26],
        armL: [-30, 0, -16],
        foreL: [-40],
        armR: [-30, 0, 16],
        foreR: [-40],
      },
      {
        t: 1,
        root: [0, -0.06, 0],
        legL: [-14],
        shinL: [24],
        footL: [-10],
        legR: [-14],
        shinR: [24],
        footR: [-10],
        chest: [6],
      },
    ],
  },
  hardLand: {
    seconds: 0.37,
    events: [[0, "hardLand"]],
    keys: [
      {
        t: 0,
        root: [0, -0.46, 0.08],
        legL: [-84],
        shinL: [128],
        footL: [-44],
        legR: [-70],
        shinR: [124],
        footR: [-54],
        spine: [20],
        chest: [34],
        head: [-18],
        armL: [-64, 0, -10],
        foreL: [-12],
        armR: [-64, 0, 10],
        foreR: [-12],
      },
      {
        t: 0.6,
        root: [0, -0.42, 0.08],
        legL: [-80],
        shinL: [124],
        footL: [-44],
        legR: [-68],
        shinR: [120],
        footR: [-52],
        spine: [18],
        chest: [30],
        head: [-14],
        armL: [-60, 0, -10],
        foreL: [-16],
        armR: [-60, 0, 10],
        foreR: [-16],
      },
      {
        t: 1,
        root: [0, -0.2, 0.04],
        legL: [-44],
        shinL: [74],
        footL: [-30],
        legR: [-40],
        shinR: [70],
        footR: [-30],
        chest: [16],
      },
    ],
  },
  roll: {
    seconds: 25 / 60,
    events: [[0.05, "roll"]],
    keys: [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      t,
      // The hips orbit the middle of the tucked body, so they ride highest
      // while the figure is upside down and the head clears the ground.
      root: [0, [-0.5, -0.42, -0.2, -0.6, -0.5][t * 4], 0] as Vec,
      hips: [t * 360] as Angles,
      ...tuck,
    })),
  },
  // Out of a sprint: a push off one foot into a stretched dive, hands down
  // to the ground, then tucked over the shoulders and back up running.
  // The hands meet the ground about 0.56 of the way through on the flat.
  diveRoll: {
    seconds: 0.8,
    events: [[0.56, "roll"]],
    keys: [
      {
        t: 0,
        root: [0, -0.12, 0],
        hips: [20],
        legL: [-56],
        shinL: [74],
        footL: [-10],
        legR: [22],
        shinR: [34],
        footR: [20],
        spine: [8],
        chest: [18],
        head: [-10],
        armL: [-110, 0, -10],
        foreL: [-24],
        armR: [-110, 0, 10],
        foreR: [-24],
      },
      {
        t: 0.25,
        hips: [70],
        legL: [8, 0, -4],
        shinL: [12],
        footL: [40],
        legR: [14, 0, 4],
        shinR: [20],
        footR: [40],
        spine: [-6],
        chest: [-8],
        head: [-30],
        armL: [-164, 0, -12],
        foreL: [-8],
        armR: [-164, 0, 12],
        foreR: [-8],
      },
      {
        t: 0.45,
        root: [0, -0.12, 0],
        hips: [115],
        legL: [-36],
        shinL: [60],
        legR: [-30],
        shinR: [56],
        spine: [20],
        chest: [30],
        head: [24],
        armL: [-150, 0, -14],
        foreL: [-34],
        armR: [-150, 0, 14],
        foreR: [-34],
      },
      ...[
        [0.56, 150, -0.34],
        [0.68, 205, -0.22],
        [0.82, 285, -0.58],
        [0.92, 340, -0.46],
      ].map(([t, hips, y]) => ({
        t,
        root: [0, y, 0] as Vec,
        hips: [hips] as Angles,
        ...tuck,
      })),
      {
        t: 1,
        root: [0, -0.14, 0],
        hips: [360],
        legL: [-46],
        shinL: [70],
        footL: [-20],
        legR: [-8],
        shinR: [40],
        footR: [-10],
        chest: [18],
        armL: [-30, 0, -10],
        foreL: [-50],
        armR: [20, 0, 10],
        foreR: [-50],
      },
    ],
  },
  // A landing from a drop turned into a roll: the knees take the impact,
  // the body tips over the shoulder and comes up already running.
  landRoll: {
    seconds: 0.4,
    events: [[0, "roll"]],
    keys: [
      {
        t: 0,
        root: [0, -0.46, 0.06],
        hips: [25],
        legL: [-84],
        shinL: [124],
        footL: [-40],
        legR: [-74],
        shinR: [120],
        footR: [-46],
        spine: [20],
        chest: [38],
        head: [-6],
        armL: [-80, 0, -10],
        foreL: [-20],
        armR: [-80, 0, 10],
        foreR: [-20],
      },
      ...[
        [0.2, 95, -0.44],
        [0.45, 180, -0.2],
        [0.7, 270, -0.58],
        [0.86, 330, -0.46],
      ].map(([t, hips, y]) => ({
        t,
        root: [0, y, 0] as Vec,
        hips: [hips] as Angles,
        ...tuck,
      })),
      {
        t: 1,
        root: [0, -0.14, 0],
        hips: [360],
        legL: [-46],
        shinL: [70],
        footL: [-20],
        legR: [-8],
        shinR: [40],
        footR: [-10],
        chest: [18],
        armL: [-30, 0, -10],
        foreL: [-50],
        armR: [20, 0, 10],
        foreR: [-50],
      },
    ],
  },
  // Off a high edge: arms thrown up, knees pulled into a tight tuck for one
  // full turn forwards, then opening out into the falling pose. The hips
  // carry the whole-body rotation, as in the roll.
  flip: {
    seconds: 40 / 60,
    keys: [
      {
        t: 0,
        hips: [0],
        legL: [-30],
        shinL: [40],
        footL: [20],
        legR: [-10],
        shinR: [24],
        footR: [20],
        chest: [-6],
        head: [-10],
        armL: [-160, 0, -16],
        foreL: [-10],
        armR: [-160, 0, 16],
        foreR: [-10],
      },
      ...[
        [0.15, 40, 0.04],
        [0.3, 120, 0.12],
        [0.45, 200, 0.14],
        [0.6, 280, 0.1],
      ].map(([t, hips, y]) => ({
        t,
        root: [0, y, 0] as Vec,
        hips: [hips] as Angles,
        ...tuck,
      })),
      {
        t: 0.78,
        root: [0, 0.04, 0],
        hips: [345],
        legL: [-50, 0, -4],
        shinL: [70],
        footL: [20],
        legR: [-30, 0, 4],
        shinR: [56],
        footR: [20],
        chest: [14],
        head: [4],
        armL: [-70, 0, -40],
        foreL: [-40],
        armR: [-70, 0, 40],
        foreR: [-40],
      },
      // The first key of the fall loop, so it hands straight over.
      {
        t: 1,
        hips: [360],
        legL: [-22, 0, -6],
        shinL: [40],
        footL: [22],
        legR: [-6, 0, 6],
        shinR: [26],
        footR: [22],
        chest: [6],
        armL: [-40, 0, -62],
        foreL: [-28],
        armR: [-40, 0, 62],
        foreR: [-28],
      },
    ],
  },
  // The ground slide: dropped onto the hip and leaning back, the left leg
  // out in front, the right folded under with its knee near the ground,
  // the left hand trailing behind for balance. Longer than any slide, so it
  // holds the last key instead of looping. The event raises the dust.
  slide: {
    seconds: 2.5,
    events: [[0, "slide"]],
    keys: [0, 0.06, 0.4, 1].map((t, i) => {
      // 0 while dropping into it, 1 once down, with a small settle after.
      const k = i ? 1 : 0.55,
        s = i > 1 ? 1 : 0;
      return {
        t,
        root: [0, -0.62 * k + 0.02 * s, 0] as Vec,
        hips: [-52 * k] as Angles,
        legL: [-28 - 6 * s, 0, -4] as Angles,
        shinL: [6] as Angles,
        footL: [30 * k] as Angles,
        legR: [6 - 20 * (1 - k), 0, 6] as Angles,
        shinR: [118 * k] as Angles,
        footR: [-20] as Angles,
        spine: [16 * k] as Angles,
        chest: [22 * k - 2 * s] as Angles,
        head: [16 * k] as Angles,
        armL: [50 * k, 0, -24 - 4 * s] as Angles,
        foreL: [-20] as Angles,
        armR: [-30, 0, 30] as Angles,
        foreR: [-50 + 6 * s] as Angles,
      };
    }),
  },
  vault: {
    seconds: 0.42,
    events: [[0.2, "hand"]],
    keys: [
      {
        t: 0,
        legL: [-40],
        shinL: [60],
        legR: [10],
        shinR: [30],
        chest: [20],
        armL: [-66, 0, -8],
        foreL: [-20],
        armR: [-50, 0, 10],
        foreR: [-30],
      },
      {
        t: 0.5,
        root: [0, 0.06, 0],
        hips: [14, 0, 24],
        legL: [-84, 0, -10],
        shinL: [70],
        legR: [-78, 0, -4],
        shinR: [78],
        chest: [24, 0, -14],
        armL: [-38, 0, -4],
        foreL: [-6],
        armR: [-20, 0, 40],
        foreR: [-40],
      },
      {
        t: 1,
        legL: [-30],
        shinL: [46],
        legR: [-52],
        shinR: [70],
        chest: [12],
        armL: [20, 0, -10],
        foreL: [-20],
        armR: [-10, 0, 14],
        foreR: [-30],
      },
    ],
  },
  // The pull over the top, left knee first, and its mirror. Both follow
  // the progress of the move.
  mantle: {
    seconds: 0.8,
    events: [[0.55, "hand"]],
    keys: mantleUp,
  },
  mantleRight: {
    seconds: 0.8,
    events: [[0.55, "hand"]],
    keys: mantleUp.map(mirror),
  },
  // One storey up or down, stepping with the left leg, and the mirrors.
  climbLeft: {
    seconds: 0.9,
    events: [
      [0.55, "hand"],
      [0.75, "hand"],
    ],
    keys: climbUp,
  },
  climbRight: {
    seconds: 0.9,
    events: [
      [0.55, "hand"],
      [0.75, "hand"],
    ],
    keys: climbUp.map(mirror),
  },
  climbDownLeft: {
    seconds: 0.8,
    events: [
      [0.55, "hand"],
      [0.75, "hand"],
    ],
    keys: climbDown,
  },
  climbDownRight: {
    seconds: 0.8,
    events: [
      [0.55, "hand"],
      [0.75, "hand"],
    ],
    keys: climbDown.map(mirror),
  },
  climb: {
    seconds: 0.8,
    loop: true,
    events: [
      [0.05, "hand"],
      [0.55, "hand"],
    ],
    keys: [0, 0.5].map((t) => {
      const lead = t === 0 ? 1 : 0;
      return {
        t,
        chest: [-4] as Angles,
        head: [-18] as Angles,
        armL: [lead ? -168 : -112, 0, -8] as Angles,
        foreL: [lead ? -14 : -82] as Angles,
        armR: [lead ? -112 : -168, 0, 8] as Angles,
        foreR: [lead ? -82 : -14] as Angles,
        legL: [lead ? -18 : -78, 0, -8] as Angles,
        shinL: [lead ? 30 : 104] as Angles,
        legR: [lead ? -78 : -18, 0, 8] as Angles,
        shinR: [lead ? 104 : 30] as Angles,
      };
    }),
  },
  hang: {
    seconds: 2.4,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      ...hangPose,
      t,
      root: [0, 0, 0] as Vec,
      legL: [-6 + t * 10, 0, -3] as Angles,
      shinL: [16 - t * 8] as Angles,
      legR: [2 - t * 10, 0, 3] as Angles,
      shinR: [10 + t * 8] as Angles,
    })),
  },
  // Hanging from a ledge on a wall: the hang, lowered and in to the wall.
  ledge: {
    seconds: 2.4,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      ...hangPose,
      t,
      legL: [-6 + t * 10, 0, -3] as Angles,
      shinL: [16 - t * 8] as Angles,
      legR: [2 - t * 10, 0, 3] as Angles,
      shinR: [10 + t * 8] as Angles,
    })),
  },
  shimmy: {
    seconds: 0.6,
    loop: true,
    events: [
      [0.1, "hand"],
      [0.6, "hand"],
    ],
    keys: [0, 0.5].map((t) => ({
      t,
      // Lowered like the ledge hang it starts from.
      root: hangPose.root,
      armL: [-172, 0, t ? -22 : -2] as Angles,
      armR: [-172, 0, t ? 2 : 22] as Angles,
      foreL: [-6] as Angles,
      foreR: [-6] as Angles,
      head: [-20] as Angles,
      legL: [-4, 0, t ? -12 : -2] as Angles,
      shinL: [14] as Angles,
      footL: [26] as Angles,
      legR: [-4, 0, t ? 2 : 12] as Angles,
      shinR: [14] as Angles,
      footR: [26] as Angles,
    })),
  },
  // A shimmy step to the right, right hand first, and its mirror. Both
  // follow the progress of the step; each hand grips again at its event.
  shimmyRight: {
    seconds: 0.5,
    events: [
      [0.34, "hand"],
      [0.92, "hand"],
    ],
    keys: shimmyStep,
  },
  shimmyLeft: {
    seconds: 0.5,
    events: [
      [0.34, "hand"],
      [0.92, "hand"],
    ],
    keys: shimmyStep.map(mirror),
  },
  swing: {
    seconds: 1.1,
    loop: true,
    keys: [0, 0.5].map((t) => {
      const fore = t === 0 ? 1 : -1;
      return {
        t,
        ...hangArms,
        foreL: [-4] as Angles,
        foreR: [-4] as Angles,
        spine: [-8 * fore] as Angles,
        chest: [-10 * fore] as Angles,
        legL: [-36 * fore - 4, 0, -3] as Angles,
        shinL: [fore > 0 ? 8 : 46] as Angles,
        footL: [24] as Angles,
        legR: [-30 * fore - 4, 0, 3] as Angles,
        shinR: [fore > 0 ? 12 : 52] as Angles,
        footR: [24] as Angles,
      };
    }),
  },
  dive: {
    seconds: 1,
    loop: true,
    keys: [
      {
        t: 0,
        root: [0, -0.1, 0],
        hips: [72],
        spine: [-6],
        chest: [-8],
        head: [-30],
        armL: [-164, 0, -14],
        armR: [-164, 0, 14],
        legL: [6, 0, -4],
        shinL: [6],
        footL: [50],
        legR: [10, 0, 4],
        shinR: [10],
        footR: [50],
      },
    ],
  },
  // Breaststroke, body level in the water.
  swim: {
    seconds: 1.3,
    loop: true,
    pace: 3,
    keys: [
      {
        t: 0,
        root: [0, -0.2, 0],
        hips: [74],
        chest: [-10],
        head: [-44],
        armL: [-170, 0, -8],
        foreL: [-6],
        armR: [-170, 0, 8],
        foreR: [-6],
        legL: [-30, 0, -14],
        shinL: [70],
        footL: [30],
        legR: [-30, 0, 14],
        shinR: [70],
        footR: [30],
      },
      {
        t: 0.45,
        root: [0, -0.2, 0],
        hips: [70],
        chest: [-14],
        head: [-40],
        armL: [-96, 0, -78],
        foreL: [-20],
        armR: [-96, 0, 78],
        foreR: [-20],
        legL: [4, 0, -22],
        shinL: [8],
        footL: [50],
        legR: [4, 0, 22],
        shinR: [8],
        footR: [50],
      },
      {
        t: 0.75,
        root: [0, -0.2, 0],
        hips: [72],
        chest: [-8],
        head: [-42],
        armL: [-40, 0, -24],
        foreL: [-100],
        armR: [-40, 0, 24],
        foreR: [-100],
        legL: [6, 0, -4],
        shinL: [4],
        footL: [50],
        legR: [6, 0, 4],
        shinR: [4],
        footR: [50],
      },
    ],
  },
  // Treading water upright.
  tread: {
    seconds: 1.4,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      t,
      chest: [4] as Angles,
      head: [-8] as Angles,
      armL: [-50, t ? 30 : -10, -60] as Angles,
      foreL: [-40] as Angles,
      armR: [-50, t ? -30 : 10, 60] as Angles,
      foreR: [-40] as Angles,
      legL: [t ? -40 : 10, 0, -8] as Angles,
      shinL: [t ? 70 : 20] as Angles,
      footL: [30] as Angles,
      legR: [t ? 10 : -40, 0, 8] as Angles,
      shinR: [t ? 20 : 70] as Angles,
      footR: [30] as Angles,
    })),
  },
  // Holding a load against the chest.
  carry: {
    seconds: 1,
    loop: true,
    keys: [
      {
        t: 0,
        chest: [-6],
        armL: [-34, 24, -6],
        foreL: [-104],
        armR: [-34, -24, 6],
        foreR: [-104],
      },
    ],
  },
  // Leaning into a crate with both palms on it.
  push: {
    seconds: 1.1,
    loop: true,
    pace: 1.8,
    events: steps,
    keys: gait({
      stride: 20,
      lift: 30,
      arms: 0,
      elbow: 0,
      lean: 26,
      bounce: 0.015,
    }).map((k) => ({
      ...k,
      armL: [-76, 8, -6] as Angles,
      foreL: [-22] as Angles,
      armR: [-76, -8, 6] as Angles,
      foreR: [-22] as Angles,
      head: [-22] as Angles,
    })),
  },
  // Overarm throw on the upper body.
  throw: {
    seconds: 0.3,
    events: [[0.5, "release"]],
    keys: [
      {
        t: 0,
        spine: [-6, 14],
        chest: [-10, 26],
        armR: [-150, 30, 30],
        foreR: [-100],
        armL: [-60, 10, -20],
        foreL: [-30],
      },
      {
        t: 0.5,
        spine: [8, -8],
        chest: [14, -18],
        armR: [-120, -10, 10],
        foreR: [-20],
        armL: [-20, 0, -24],
        foreL: [-50],
      },
      {
        t: 1,
        spine: [14, -16],
        chest: [22, -30],
        armR: [-40, -30, 0],
        foreR: [-10],
        armL: [0, 0, -26],
        foreL: [-60],
      },
    ],
  },
  // Reeled in by the grapple: one arm leads, the body trails behind it.
  grapple: {
    seconds: 1,
    loop: true,
    keys: [
      {
        t: 0,
        hips: [34],
        chest: [-10],
        head: [-26],
        armR: [-168, 0, 8],
        foreR: [-6],
        armL: [-128, 0, -14],
        foreL: [-40],
        legL: [14, 0, -4],
        shinL: [22],
        footL: [40],
        legR: [-18, 0, 4],
        shinR: [54],
        footR: [40],
      },
    ],
  },
  // Gliding: arms wide, body pitched forward, a slow sway.
  glide: {
    seconds: 2.4,
    loop: true,
    keys: [0, 0.5].map((t) => ({
      t,
      root: [0, -0.15, 0] as Vec,
      hips: [56, 0, t ? 5 : -5] as Angles,
      spine: [-8] as Angles,
      chest: [-12] as Angles,
      head: [-34] as Angles,
      armL: [-18, 0, -84] as Angles,
      foreL: [-10] as Angles,
      armR: [-18, 0, 84] as Angles,
      foreR: [-10] as Angles,
      legL: [10, 0, -8] as Angles,
      shinL: [10] as Angles,
      footL: [48] as Angles,
      legR: [14, 0, 8] as Angles,
      shinR: [16] as Angles,
      footR: [48] as Angles,
    })),
  },
  defeat: {
    seconds: 0.85,
    events: [[0.7, "fall"]],
    keys: [
      {
        t: 0,
        chest: [-14],
        head: [-16],
        armL: [-20, 0, -40],
        armR: [-30, 0, 44],
        legL: [-10],
        shinL: [24],
        legR: [6],
        shinR: [16],
      },
      {
        t: 0.45,
        root: [0, -0.3, -0.16],
        hips: [-46],
        chest: [-12],
        head: [-24],
        armL: [-60, 0, -70],
        foreL: [-30],
        armR: [-70, 0, 72],
        foreR: [-30],
        legL: [-50],
        shinL: [84],
        legR: [-20],
        shinR: [50],
      },
      {
        t: 1,
        root: [0, -0.8, -0.5],
        hips: [-88],
        chest: [-2],
        head: [-6],
        armL: [-10, 0, -76],
        foreL: [-24],
        armR: [-16, 0, 80],
        foreR: [-12],
        legL: [-8, 0, -10],
        shinL: [14],
        legR: [-26, 0, 12],
        shinR: [42],
      },
    ],
  },
  // Upper-body clips. The combat layer plays these over any locomotion.
  light1: {
    seconds: 0.2,
    events: [[0.45, "strike"]],
    keys: [
      {
        t: 0,
        spine: [0, 14],
        chest: [0, 26],
        armR: [-70, 30, 62],
        foreR: [-80],
        armL: [-20, 0, -18],
        foreL: [-60],
      },
      {
        t: 0.45,
        spine: [4, -8],
        chest: [8, -18],
        armR: [-88, -34, 14],
        foreR: [-16],
        armL: [-10, 0, -24],
        foreL: [-70],
      },
      {
        t: 1,
        spine: [4, -16],
        chest: [8, -34],
        armR: [-50, -72, -6],
        foreR: [-34],
        armL: [-6, 0, -26],
        foreL: [-70],
      },
    ],
  },
  light2: {
    seconds: 0.2,
    events: [[0.45, "strike"]],
    keys: [
      {
        t: 0,
        spine: [2, -16],
        chest: [6, -34],
        armR: [-66, -78, -4],
        foreR: [-70],
        armL: [-10, 0, -24],
        foreL: [-60],
      },
      {
        t: 0.45,
        spine: [2, 6],
        chest: [6, 12],
        armR: [-86, -6, 30],
        foreR: [-14],
        armL: [-14, 0, -22],
        foreL: [-66],
      },
      {
        t: 1,
        spine: [0, 14],
        chest: [2, 30],
        armR: [-64, 40, 60],
        foreR: [-30],
        armL: [-20, 0, -18],
        foreL: [-60],
      },
    ],
  },
  light3: {
    seconds: 0.2,
    events: [[0.5, "strike"]],
    keys: [
      {
        t: 0,
        spine: [-8],
        chest: [-14, 8],
        head: [8],
        armR: [-168, 0, 16],
        foreR: [-70],
        armL: [-40, 0, -20],
        foreL: [-60],
      },
      {
        t: 0.5,
        spine: [8],
        chest: [14, -6],
        armR: [-92, -8, 6],
        foreR: [-10],
        armL: [-10, 0, -26],
        foreL: [-70],
      },
      {
        t: 1,
        spine: [14],
        chest: [24, -10],
        armR: [-34, -14, 2],
        foreR: [-12],
        armL: [0, 0, -28],
        foreL: [-70],
      },
    ],
  },
  heavy: {
    seconds: 0.4,
    events: [[0.55, "strike"]],
    keys: [
      {
        t: 0,
        spine: [-4, 10],
        chest: [-8, 18],
        armR: [-120, 10, 30],
        foreR: [-90],
        armL: [-110, 20, -20],
        foreL: [-100],
      },
      {
        t: 0.4,
        spine: [-12, 6],
        chest: [-20, 10],
        head: [12],
        armR: [-176, 0, 12],
        foreR: [-76],
        armL: [-170, 10, -10],
        foreL: [-84],
      },
      {
        t: 0.6,
        spine: [12],
        chest: [22, -8],
        armR: [-86, -8, 4],
        foreR: [-8],
        armL: [-80, 16, -2],
        foreL: [-30],
      },
      {
        t: 1,
        spine: [20],
        chest: [34, -12],
        armR: [-30, -12, 0],
        foreR: [-10],
        armL: [-30, 18, 0],
        foreL: [-36],
      },
    ],
  },
  block: { seconds: 1, loop: true, keys: [{ t: 0, ...guard }] },
  parry: {
    seconds: 1,
    loop: true,
    keys: [
      {
        t: 0,
        armR: [-96, -30, 30],
        foreR: [-74],
        armL: [-80, 30, -20],
        foreL: [-96],
        chest: [8, -18],
        spine: [4, -8],
      },
    ],
  },
  aim: { seconds: 1, loop: true, keys: [{ t: 0, ...pistol }] },
  aimLong: { seconds: 1, loop: true, keys: [{ t: 0, ...long }] },
  shoot: {
    seconds: 0.13,
    events: [[0, "shot"]],
    keys: [
      { t: 0, ...pistol, armR: [-98, -6, 2], foreR: [-22], chest: [-4, 6] },
      { t: 1, ...pistol },
    ],
  },
  shootLong: {
    seconds: 0.13,
    events: [[0, "shot"]],
    keys: [
      { t: 0, ...long, armR: [16, -40, 16], chest: [-3, 26], spine: [-3, 12] },
      { t: 1, ...long },
    ],
  },
  reload: {
    seconds: 0.7,
    loop: true,
    events: [[0.5, "reload"]],
    keys: [
      {
        t: 0,
        head: [16, -10],
        chest: [8],
        armR: [-44, -10, 14],
        foreR: [-96],
        armL: [-30, 30, -6],
        foreL: [-80],
      },
      {
        t: 0.5,
        head: [18, -6],
        chest: [8],
        armR: [-48, -14, 14],
        foreR: [-100],
        armL: [-52, 40, -4],
        foreL: [-112],
      },
    ],
  },
  switch: {
    seconds: 0.28,
    events: [[0.5, "equip"]],
    keys: [
      { t: 0, armR: [-20, 0, 10], foreR: [-50] },
      {
        t: 0.5,
        chest: [0, -14],
        armR: [26, 0, 14],
        foreR: [-96],
        handR: [0, 0, 30],
      },
      { t: 1, armR: [-16, 0, 8], foreR: [-40] },
    ],
  },
  takedown: {
    seconds: 0.5,
    events: [[0.4, "strike"]],
    keys: [
      {
        t: 0,
        spine: [4, 16],
        chest: [6, 30],
        armR: [-40, 40, 40],
        foreR: [-110],
        armL: [-70, 20, -10],
        foreL: [-40],
      },
      {
        t: 0.4,
        spine: [14, -10],
        chest: [20, -22],
        head: [-8],
        armR: [-96, -20, 6],
        foreR: [-6],
        armL: [-84, 30, -6],
        foreL: [-70],
      },
      {
        t: 0.7,
        spine: [16, -12],
        chest: [24, -26],
        armR: [-90, -24, 4],
        foreR: [-20],
        armL: [-80, 30, -6],
        foreL: [-80],
      },
      {
        t: 1,
        spine: [4],
        chest: [6],
        armR: [-30, 0, 10],
        foreR: [-40],
        armL: [-20, 0, -10],
        foreL: [-40],
      },
    ],
  },
  hurt: {
    seconds: 0.3,
    events: [[0, "hurt"]],
    keys: [
      {
        t: 0,
        spine: [-10, 8],
        chest: [-16, 12],
        head: [-14, -10],
        armL: [-30, 0, -46],
        foreL: [-50],
        armR: [-20, 0, 40],
        foreR: [-60],
      },
      {
        t: 1,
        spine: [-2],
        chest: [-3],
        armL: [-6, 0, -10],
        foreL: [-20],
        armR: [-6, 0, 10],
        foreR: [-20],
      },
    ],
  },
};
export const clips = Object.fromEntries(
  Object.entries(sources).map(([name, source]) => [
    name,
    compile(name, source),
  ]),
) as { [name: string]: Clip };
// Rename the joints of clips authored for another skeleton. Tracks for joints
// this skeleton lacks are dropped, and unmapped joints stay at rest.
export function retarget(
  name: string,
  seconds: number,
  loop: boolean,
  keys: { t: number; root?: Vec; joints: { [bone: string]: Angles } }[],
  map: { [foreign: string]: BoneName },
): Clip {
  return {
    name,
    seconds,
    loop,
    pace: 0,
    events: [],
    tracks: keys.map((k) => {
      const q = names.map(() => euler(0));
      for (const [foreign, a] of Object.entries(k.joints)) {
        const bone = map[foreign];
        if (bone) q[index[bone]] = euler(a[0], a[1] ?? 0, a[2] ?? 0);
      }
      return { t: k.t, q, root: k.root ?? [0, 0, 0] };
    }),
  };
}
