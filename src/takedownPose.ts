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

type Hand = "L" | "R";
// A place on the target, in its character space, from its solved pose:
// joint `at`, offset by `by` in that joint's frame.
type Spot = { at: number; by: Vec };
export type Grip = {
  hand: Hand;
  // Where the wrist goes; left out, the arm keeps its reach and only the
  // blade is turned.
  spot?: Spot;
  // How much of the reach is on through the clip: [progress, weight].
  weight: [number, number][];
  // Which way the elbow points, in the player's space.
  pole: Vec;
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
  mouth: { at: head, by: [-0.07, 0.03, 0.12] },
  // Beside the neck on the right, the blade turned in to it.
  neckRight: { at: neck, by: [0.2, 0.03, -0.12] },
  // The choking forearm across the throat ends at the left of the neck.
  neckLeft: { at: neck, by: [-0.14, 0.01, 0.03] },
  behindHead: { at: head, by: [0.03, 0.07, -0.15] },
  shoulder: { at: index.LeftUpperArm, by: [0.02, 0.08, -0.07] },
  backOfHead: { at: head, by: [0.06, 0.05, -0.2] },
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
      weight: [
        [0, 0.5],
        [0.1, 1],
        [0.5, 1],
        [0.66, 0],
      ],
      pole: left,
      point: { at: head, by: [0.14, 0.03, 0.1] },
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
      weight: [
        [0, 0.5],
        [0.12, 1],
        [0.58, 1],
        [0.7, 0],
      ],
      pole: left,
    },
  ],
  snap: [
    {
      hand: "R",
      spot: spots.neckLeft,
      weight: [
        [0, 0.4],
        [0.1, 1],
        [0.6, 1],
        [0.7, 0],
      ],
      pole: [0.3, -0.4, 1],
    },
    {
      hand: "L",
      spot: spots.behindHead,
      weight: [
        [0, 0.4],
        [0.1, 1],
        [0.6, 1],
        [0.7, 0],
      ],
      pole: left,
    },
  ],
  sleeper: [
    {
      hand: "R",
      spot: spots.neckLeft,
      weight: [
        [0, 0.4],
        [0.08, 1],
        [0.7, 1],
        [0.8, 0],
      ],
      pole: [0.3, -0.4, 1],
    },
    {
      hand: "L",
      spot: spots.behindHead,
      weight: [
        [0, 0.4],
        [0.08, 1],
        [0.7, 1],
        [0.8, 0],
      ],
      pole: left,
    },
  ],
  pommel: [
    clear([0, 0, 0.22, 0.32], [0.46, 0.6, 0.9, 1]),
    {
      hand: "L",
      spot: spots.shoulder,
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
    o = rotate(s.turn[spot.at], spot.by);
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
  for (const g of grips[style]) {
    const w = weightAt(g.weight, step);
    if (w <= 0) continue;
    const hand = g.hand === "L" ? index.LeftHand : index.RightHand;
    if (g.spot)
      reachArm(rig, pose, hand, place(spotOn(victim, g.spot)), g.pole, w);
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
  dagger: clawAt(index.LeftLowerArm, index.LeftHand, [
    [0.03, 0],
    [0.1, 1],
    [0.38, 1],
    [0.5, 0],
  ]),
  snap: clawAt(index.RightLowerArm, index.RightHand, [
    [0.03, 0],
    [0.1, 0.9],
    [0.54, 0.9],
    [0.6, 0],
  ]),
  sleeper: clawAt(index.RightLowerArm, index.RightHand, [
    [0.03, 0],
    [0.08, 0.9],
    [0.5, 0.9],
    [0.66, 0],
  ]),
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
const hero = makeRig();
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
