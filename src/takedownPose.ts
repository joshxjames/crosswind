import { sample } from "./animator";
import { clips } from "./clips";
import { reachArm } from "./bowForm";
import type { Player } from "./controller";
import type { Agent, Patrol } from "./patrol";
import { fist, palmGrip } from "./holster";
import {
  conjugate,
  index,
  makeRig,
  multiply,
  nlerp,
  parents,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";
import { specs, type Act, type Style } from "./takedown";

// The player's hands laid on the target during a paired takedown: over
// the mouth, round the throat, on the shoulder or the back of the head.
// The paired clips (src/moves/takedown.ts) bring the arms most of the way;
// this finishes the reach against the target's pose as it is played, for
// the target's own build. Pure pose maths: it runs on the rendered pose
// only and never moves the character.

// Each figure's rig, set by the NPC renderer; a stand-in built to the
// role's height otherwise.
export const rigs = new WeakMap<Agent, Rig>();
const heights: { [role: string]: number } = {
  Civilian: 1.68,
  Guard: 1.81,
  Melee: 1.86,
  Archer: 1.76,
  Elite: 1.96,
};
export const rigOf = (a: Agent) =>
  rigs.get(a) ?? makeRig(heights[a.role] ?? 1.81);
// The player's rig, as last posed by pairHands; a stand-in until then.
let hero = makeRig();

type Hand = "L" | "R";
// A place on the target, in its character space, from its solved pose:
// joint `at`, offset by `by` in that joint's frame (or in the frame of
// joint `frame`, for a place that should not swing with the limb).
type Spot = { at: number; by: Vec; frame?: number };
export type Grip = {
  hand: Hand;
  // Where the wrist goes; left out, the arm keeps its reach and only the
  // blade is turned.
  spot?: Spot;
  // How much of the reach is on through the clip: [progress, weight].
  weight: [number, number][];
  // Which way the elbow points, in the player's space.
  pole: Vec;
  // Or the spot on the target the elbow points to from the shoulder (the
  // elbow under the chin in a choke, whatever the two builds).
  bend?: Spot;
  // For the weapon hand: the blade turned to point at this spot, or the
  // pommel at it when `away`.
  aim?: Spot & { away?: boolean };
  // For an open hand: the fingers turned to point at this spot.
  point?: Spot;
};
const head = index.Head,
  neck = index.Neck,
  chest = index.Chest;
// The wrist where the palm covers the mouth from the left, round the head.
export const spots = {
  mouth: { at: head, by: [-0.11, 0.03, 0.18] },
  // Beside the neck on the right, the blade turned in to it.
  neckRight: { at: neck, by: [0.25, 0.16, -0.14] },
  // The neck snap: the right wrist under the right of the jaw, the palm
  // cupping the chin and the fingers round it; the left hand on the back
  // of the head, the fingers over the crown.
  chin: { at: head, by: [0.11, -0.04, 0.03] },
  chinTip: { at: head, by: [-0.04, -0.06, 0.13] },
  crown: { at: head, by: [-0.11, 0.13, -0.21] },
  crownTop: { at: head, by: [0.02, 0.22, -0.02] },
  sleeperNeck: { at: neck, by: [-0.105, 0.05, 0.045] },
  sleeperThroat: { at: neck, by: [0.24, 0.1, 0] },
  sleeperBehindHead: { at: head, by: [-0.01, 0.04, -0.21] },
  // The wrist just behind the top of the left shoulder, square to the
  // chest so it stays put as the arm flails, the fingers over the top.
  shoulder: { at: index.LeftUpperArm, frame: chest, by: [-0.04, 0.16, -0.12] },
  overShoulder: { at: index.LeftUpperArm, frame: chest, by: [-0.03, 0.1, 0.1] },
  backOfHead: { at: head, by: [0.06, 0.05, -0.23] },
  back: { at: chest, by: [-0.05, 0.02, -0.2] },
  // The sword hand behind the back, the blade run through to the front.
  thrust: { at: chest, by: [0.1, 0.02, -0.5] },
} satisfies { [name: string]: Spot };
const left: Vec = [-1, -0.6, -0.2],
  right: Vec = [1, -0.6, -0.2];
// The blade turned away from the target's body, so a weapon in hand does
// not run through it while the hands are busy elsewhere: weight in from
// each [in, full, held, out] span.
const clear = (...spans: [number, number, number, number][]): Grip => ({
  hand: "R",
  // A span that starts in full at 0 has no lead-in.
  weight: spans.flatMap(([a, b, c, d]): [number, number][] => [
    ...(a === b ? [] : ([[a, 0]] as [number, number][])),
    [b, 1],
    [c, 1],
    [d, 0],
  ]),
  pole: right,
  aim: { at: index.Hips, by: [0, 0, 0], away: true },
});
export const grips: { [s in Style]: Grip[] } = {
  dagger: [
    {
      hand: "L",
      spot: spots.mouth,
      // In from the arm swung wide round the head; let go once the blade is
      // in, before the head drops and the arm would run through it.
      weight: [
        [0, 0],
        [0.07, 0.25],
        [0.12, 1],
        [0.34, 1],
        [0.42, 0],
      ],
      // The elbow up behind the head, the forearm along the cheek rather
      // than through the shoulder.
      pole: [-0.5, 1, -0.2],
      point: { at: head, by: [0.14, 0.03, 0.18] },
    },
    {
      hand: "R",
      spot: spots.neckRight,
      weight: [
        [0.16, 0],
        [0.3, 1],
        [0.38, 1],
        [0.5, 0],
      ],
      pole: right,
      aim: { at: neck, by: [-0.02, 0, 0.02] },
    },
    clear([0.42, 0.54, 0.9, 1]),
  ],
  sword: [
    {
      hand: "R",
      spot: spots.thrust,
      weight: [
        [0.18, 0],
        [0.29, 1],
        [0.52, 1],
        [0.66, 0],
      ],
      pole: right,
    },
    {
      hand: "R",
      weight: [
        [0.14, 0],
        [0.24, 1],
        [0.54, 1],
        [0.68, 0],
      ],
      pole: right,
      aim: { at: chest, by: [-0.02, 0.02, 0.2] },
    },
    clear([0, 0, 0.12, 0.2], [0.62, 0.74, 0.9, 1]),
    {
      hand: "L",
      spot: spots.shoulder,
      point: spots.overShoulder,
      weight: [
        [0, 0.8],
        [0.08, 1],
        [0.58, 1],
        [0.7, 0],
      ],
      pole: left,
    },
  ],
  snap: [
    {
      hand: "R",
      spot: spots.chin,
      point: spots.chinTip,
      weight: [
        [0, 0],
        [0.04, 0.2],
        [0.1, 1],
        [0.56, 1],
        [0.64, 0],
      ],
      // The elbow out to the right at the height of the jaw, the forearm
      // along it, clear of the shoulder.
      pole: [1, 0.6, 0.5],
    },
    {
      hand: "L",
      spot: spots.crown,
      point: spots.crownTop,
      weight: [
        [0, 0],
        [0.04, 0.2],
        [0.1, 1],
        [0.56, 1],
        [0.64, 0],
      ],
      pole: [-1, -0.4, -0.2],
    },
  ],
  sleeper: [
    {
      hand: "R",
      spot: spots.sleeperNeck,
      bend: spots.sleeperThroat,
      weight: [
        [0, 0],
        [0.04, 0.3],
        [0.09, 1],
        [0.62, 1],
        [0.73, 0],
      ],
      pole: [0.3, 0.4, 1],
    },
    {
      hand: "L",
      spot: spots.sleeperBehindHead,
      weight: [
        [0, 0],
        [0.04, 0.3],
        [0.09, 1],
        [0.62, 1],
        [0.73, 0],
      ],
      pole: left,
    },
  ],
  pommel: [
    clear([0, 0, 0.22, 0.32], [0.46, 0.6, 0.9, 1]),
    {
      hand: "L",
      spot: spots.shoulder,
      point: spots.overShoulder,
      weight: [
        [0, 0.5],
        [0.14, 1],
        [0.46, 1],
        [0.6, 0],
      ],
      pole: left,
    },
    {
      hand: "R",
      spot: spots.backOfHead,
      aim: { at: head, by: [0, 0.05, 0], away: true },
      weight: [
        [0.26, 0],
        [0.36, 1],
        [0.42, 1],
        [0.56, 0],
      ],
      pole: right,
    },
  ],
  aerial: [
    {
      hand: "R",
      weight: [
        [0.04, 0],
        [0.12, 1],
        [0.4, 1],
        [0.52, 0],
      ],
      pole: right,
      aim: { at: chest, by: [0, 0, 0] },
    },
    clear([0.46, 0.58, 0.9, 1]),
    {
      hand: "L",
      spot: spots.back,
      weight: [
        [0.1, 0],
        [0.2, 1],
        [0.48, 1],
        [0.64, 0],
      ],
      pole: left,
    },
  ],
};
// A knee brought down onto the target lying on the ground (the aerial): the
// body raised or lowered so the knee rests on the small of the back of
// whatever build it is, and the other foot set flat on the ground.
type Kneel = {
  knee: number;
  // The top of the back, and how far above it the knee joint rests.
  on: Spot;
  rest: number;
  // While the knee is down: [progress, weight] keys.
  weight: [number, number][];
  // The foot on the ground, which way its knee points, and while it is
  // planted.
  foot: number;
  pole: Vec;
  plant: [number, number][];
};
export const kneels: { [s in Style]?: Kneel } = {
  aerial: {
    knee: index.RightLowerLeg,
    on: { at: index.Spine, by: [0, 0, -0.13] },
    rest: 0.18,
    weight: [
      [0.12, 0],
      [0.2, 1],
      [0.46, 1],
      [0.5, 0],
    ],
    foot: index.LeftFoot,
    pole: [-0.6, 0, 1],
    plant: [
      [0.12, 0],
      [0.2, 1],
      [0.56, 1],
      [0.66, 0],
    ],
  },
};
function kneelOn(
  rig: Rig,
  pose: Pose,
  style: Style,
  step: number,
  victim: Solved,
  place: (v: Vec) => Vec,
) {
  const k = kneels[style];
  if (!k) return;
  const w = weightAt(k.weight, step),
    plant = weightAt(k.plant, step);
  if (w <= 0 && plant <= 0) return;
  const s = solve(rig, pose),
    foot = s.at[k.foot];
  const want = place(spotOn(victim, k.on))[1] + k.rest;
  const dy = Math.max(-0.2, Math.min(0.1, want - s.at[k.knee][1])) * w;
  pose.root = [pose.root[0], pose.root[1] + dy, pose.root[2]];
  // The foot down flat, as high off the ground as it stands at rest.
  const y = foot[1] + (ankle(rig, k.foot) - foot[1]) * plant;
  reachArm(rig, pose, k.foot, [foot[0], y, foot[2]], k.pole, 1);
}
const ankles = new WeakMap<Rig, Vec[]>();
const ankle = (rig: Rig, foot: number) => {
  let at = ankles.get(rig);
  if (!at) ankles.set(rig, (at = solve(rig, restPose()).at));
  return at[foot][1];
};
// For the chokes: the player stands taller or sinks lower, feet where they
// are, so the choking shoulder is `below` under the target's joint `at`,
// whatever the two heights: the arm then goes over the target's shoulder
// and round its throat rather than through them.
type Match = {
  at: number;
  below: number;
  lo: number;
  hi: number;
  weight: [number, number][];
};
export const matches: { [s in Style]?: Match } = {
  sleeper: {
    at: neck,
    below: -0.115,
    lo: -0.16,
    hi: 0.05,
    weight: [
      [0, 0.5],
      [0.08, 1],
      [0.7, 1],
      [0.8, 0],
    ],
  },
};
function matchHeight(
  rig: Rig,
  pose: Pose,
  style: Style,
  step: number,
  victim: Solved,
  place: (v: Vec) => Vec,
) {
  const m = matches[style];
  const w = m ? weightAt(m.weight, step) : 0;
  if (!m || w <= 0) return;
  const s = solve(rig, pose);
  const want = place(victim.at[m.at])[1] - m.below;
  const dy =
    Math.max(m.lo, Math.min(m.hi, want - s.at[index.RightUpperArm][1])) * w;
  pose.root = [pose.root[0], pose.root[1] + dy, pose.root[2]];
  // Both feet stay flat on the ground where they are: knees bend as the
  // body sinks, and a body raised past the reach of the legs comes down.
  const ground = solve(rig, restPose()).at;
  const plant = () => {
    for (const foot of [index.LeftFoot, index.RightFoot]) {
      const at = s.at[foot];
      reachArm(rig, pose, foot, [at[0], ground[foot][1], at[2]], [0, 0, 1], w);
      const t = solve(rig, pose).turn[parents[foot]];
      pose.q[foot] = nlerp(
        pose.q[foot],
        multiply(conjugate(t), s.turn[foot]),
        w,
      );
    }
  };
  plant();
  const f = solve(rig, pose).at;
  const over = Math.max(
    f[index.LeftFoot][1] - ground[index.LeftFoot][1],
    f[index.RightFoot][1] - ground[index.RightFoot][1],
  );
  if (over > 0.002) {
    pose.root = [pose.root[0], pose.root[1] - over * w, pose.root[2]];
    plant();
  }
}
const ease = (t: number) => t * t * (3 - 2 * t);
export function weightAt(keys: [number, number][], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [t0, w0] = keys[i - 1],
        [t1, w1] = keys[i];
      return w0 + (w1 - w0) * ease((t - t0) / (t1 - t0 || 1));
    }
  return keys[keys.length - 1][1];
}
// The target's pose at clip progress `step`, solved, for its rig.
export function victimSolved(clip: string, step: number, rig: Rig): Solved {
  return solve(rig, sample(clips[clip], step, rig, restPose()));
}
// A spot on the target in its own character space.
export function spotOn(s: Solved, spot: Spot): Vec {
  const j = s.at[spot.at],
    o = rotate(s.turn[spot.frame ?? spot.at], spot.by);
  return [j[0] + o[0], j[1] + o[1], j[2] + o[2]];
}
// The target's character space to world space.
export const worldOf = (
  v: Vec,
  a: { x: number; y: number; z: number },
  yaw: number,
): Vec => [
  a.x + v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw),
  a.y + v[1],
  a.z - v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw),
];
// World to the player's character space.
export function toPlayer(
  p: { x: number; y: number; z: number; facing: number },
  w: Vec,
): Vec {
  const dx = w[0] - p.x,
    dz = w[2] - p.z,
    c = Math.cos(p.facing),
    s = Math.sin(p.facing);
  return [dx * c - dz * s, w[1] - p.y, dx * s + dz * c];
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
// The shortest turn taking direction `a` to direction `b`.
function between(a: Vec, b: Vec): Quat {
  const c: Vec = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (w < 1e-6) return [0, 1, 0, 0];
  const l = Math.hypot(c[0], c[1], c[2], w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
}
// Where the blade points from the grip, and the grip, in character space.
export function blade(rig: Rig, pose: Pose) {
  const s = solve(rig, pose),
    hand = index.RightHand,
    g = rotate(s.turn[hand], palmGrip);
  return {
    grip: [
      s.at[hand][0] + g[0],
      s.at[hand][1] + g[1],
      s.at[hand][2] + g[2],
    ] as Vec,
    along: rotate(multiply(s.turn[hand], fist), [0, 0, 1]),
    turn: s.turn,
  };
}
// Lay the hands of the player's pose on the target for `style` at clip
// progress `step`, given the target's solved pose and how its character
// space maps into the player's.
export function layHands(
  rig: Rig,
  pose: Pose,
  style: Style,
  step: number,
  victim: Solved,
  place: (v: Vec) => Vec,
) {
  kneelOn(rig, pose, style, step, victim, place);
  matchHeight(rig, pose, style, step, victim, place);
  for (const g of grips[style]) {
    const w = weightAt(g.weight, step);
    if (w <= 0) continue;
    const hand = g.hand === "L" ? index.LeftHand : index.RightHand;
    if (g.spot) {
      const pole = g.bend
        ? sub(place(spotOn(victim, g.bend)), solve(rig, pose).at[hand - 2])
        : g.pole;
      reachArm(rig, pose, hand, place(spotOn(victim, g.spot)), pole, w);
    }
    if (g.point) {
      // Turn the wrist so the fingers (the hand's -Y) point at the spot.
      const sv = solve(rig, pose),
        fingers = rotate(sv.turn[hand], [0, -1, 0]),
        to = unit(sub(place(spotOn(victim, g.point)), sv.at[hand])),
        turned = multiply(between(fingers, to), sv.turn[hand]),
        local = multiply(conjugate(sv.turn[parents[hand]]), turned);
      pose.q[hand] = nlerp(pose.q[hand], local, w);
    }
    if (!g.aim) continue;
    // Turn the wrist so the blade (or its pommel) points at the spot.
    const b = blade(rig, pose),
      to = unit(sub(place(spotOn(victim, g.aim)), b.grip)),
      want = g.aim.away ? ([-to[0], -to[1], -to[2]] as Vec) : to,
      turned = multiply(between(b.along, want), b.turn[hand]),
      local = multiply(conjugate(b.turn[parents[hand]]), turned);
    pose.q[hand] = nlerp(pose.q[hand], local, w);
  }
}
// Lay the hands on the target for the takedown under way, if any.
export function pairHands(rig: Rig, pose: Pose, p: Player, patrol?: Patrol) {
  // The player's own build, for laying the target's hands on their arm.
  hero = rig;
  const t: Act | undefined = patrol?.takedowns.active;
  if (!t) return;
  const k = t.tick - t.close;
  if (k < 0) return;
  const step = Math.min(1, k / t.spec.ticks);
  const victim = victimSolved(t.spec.victim, step, rigOf(t.a));
  layHands(rig, pose, t.style, step, victim, (v) =>
    toPlayer(p, worldOf(v, t.a.pos, t.yaw)),
  );
}

// The target's hands on the player: clawing at the hand over the mouth or
// the arm round the throat. Places on the player, as joints of their pose.
type Hold = {
  hand: Hand;
  // Between these two joints of the player, this far from the first.
  from: number;
  to: number;
  along: number;
  weight: [number, number][];
  pole: Vec;
  // Where the wrist sits off that line, in the target's space: on the
  // surface of the arm, not at its bone.
  by?: Vec;
};
const clawAt = (
  from: number,
  to: number,
  weight: [number, number][],
): Hold[] => [
  { hand: "L", from, to, along: 0.85, weight, pole: [-1, -0.5, -0.3] },
  { hand: "R", from, to, along: 0.45, weight, pole: [1, -0.5, -0.3] },
];
export const holds: { [s in Style]?: Hold[] } = {
  // Both hands up at the forearm across the mouth, from below, the elbows
  // down in front rather than back into the player.
  dagger: clawAt(index.LeftLowerArm, index.LeftHand, [
    [0.03, 0],
    [0.1, 1],
    [0.34, 1],
    [0.44, 0],
  ]).map((h) => ({
    ...h,
    along: h.hand === "L" ? 0.65 : 0.3,
    by: [0, -0.18, 0] as Vec,
    // The far hand only half way across, clawing at the near hand's wrist.
    weight: h.weight.map(([t, w]): [number, number] => [
      t,
      h.hand === "R" ? w * 0.6 : w,
    ]),
    pole: [h.hand === "L" ? -1 : 1, -0.6, 0.6] as Vec,
  })),
  // Both hands up at the wrist under the jaw, prying at it, the elbows
  // down in front of the chest.
  snap: clawAt(index.RightLowerArm, index.RightHand, [
    [0.03, 0],
    [0.1, 0.8],
    [0.52, 0.8],
    [0.58, 0],
  ]).map((h) => ({
    ...h,
    along: h.hand === "L" ? 1 : 0.5,
    by: [0, -0.07, -0.01] as Vec,
    // The near hand only half way up, at the elbow.
    weight: h.weight.map(([t, w]): [number, number] => [
      t,
      h.hand === "R" ? w * 0.6 : w,
    ]),
    pole: [h.hand === "L" ? -0.6 : 0.6, -1, 0.5] as Vec,
  })),
  sleeper: clawAt(index.RightLowerArm, index.RightHand, [
    [0.03, 0],
    [0.08, 0.9],
    [0.5, 0.9],
    [0.66, 0],
  ]).map((h) => ({
    ...h,
    along: h.hand === "L" ? 0.81 : 0.48,
    by: [0, -0.045, -0.02] as Vec,
    weight: h.weight.map(([t, w]): [number, number] => [
      t,
      h.hand === "R" ? w * 0.6 : w,
    ]),
    pole: [h.hand === "L" ? 0.33 : -0.33, -1, 0.65] as Vec,
  })),
};
// The player's pose for the clip at `step`, hands laid on the target.
export function playerSolved(
  style: Style,
  step: number,
  rig: Rig,
  victim: Solved,
  place: (v: Vec) => Vec,
) {
  const spec = specs[style];
  const pose = sample(clips[spec.player], step, rig, restPose());
  layHands(rig, pose, style, step, victim, place);
  return solve(rig, pose);
}
// Lay the target's hands on the player, given the player's solved pose
// and how the player's character space maps into the target's.
export function clutch(
  rig: Rig,
  pose: Pose,
  style: Style,
  step: number,
  player: Solved,
  place: (v: Vec) => Vec,
) {
  for (const h of holds[style] ?? []) {
    const w = weightAt(h.weight, step);
    if (w <= 0) continue;
    const a = player.at[h.from],
      b = player.at[h.to];
    const on = place([
      a[0] + (b[0] - a[0]) * h.along,
      a[1] + (b[1] - a[1]) * h.along,
      a[2] + (b[2] - a[2]) * h.along,
    ]);
    if (h.by) for (let c = 0; c < 3; c++) on[c] += h.by[c];
    reachArm(
      rig,
      pose,
      h.hand === "L" ? index.LeftHand : index.RightHand,
      on,
      h.pole,
      w,
    );
  }
}
// For the NPC renderer: the target's hands on the player during the act.
export function victimHands(rig: Rig, pose: Pose, a: Agent, patrol?: Patrol) {
  const t = patrol?.takedowns.active;
  if (!t || t.a !== a || !holds[t.style]) return;
  const k = t.tick - t.close;
  if (k < 0) return;
  const step = Math.min(1, k / t.spec.ticks);
  // The two figures' spaces, through the world.
  const toVictim = (w: Vec): Vec => {
    const dx = w[0] - a.pos.x,
      dz = w[2] - a.pos.z,
      c = Math.cos(t.yaw),
      s = Math.sin(t.yaw);
    return [dx * c - dz * s, w[1] - a.pos.y, dx * s + dz * c];
  };
  const fromPlayer = (v: Vec): Vec => worldOf(v, t.at, t.at.facing);
  const me = solve(rig, pose);
  const player = playerSolved(t.style, step, hero, me, (v) =>
    toPlayer(t.at, worldOf(v, a.pos, t.yaw)),
  );
  clutch(rig, pose, t.style, step, player, (v) => toVictim(fromPlayer(v)));
}
