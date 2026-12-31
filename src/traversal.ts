import type { Player, Point } from "./controller";
import { solids, type Box } from "./world";
import { candidate, rideTick, type Ride } from "./rides";
import { climbGap, hangDrop, holds, reachUp, standoff } from "./holds";
import {
  body,
  facingAt,
  plan,
  runWall,
  wallRunTuning,
  type Warp,
  type WarpKind,
} from "./parkourWarp";
// `hold` is the height of the ledge in the hands: the box top when unset.
type Face = { b: Box; x: number; z: number; hold?: number };
// A timed move from one hold to the next: a step up to the next ledge, one
// foot on the ledge in hand, down a storey with one foot on the ledge below, the pull up over the top, or
// one hand-over-hand step sideways along the ledge. The body follows a
// fixed curve over `ticks`, so the camera and collision move smoothly.
export type Move = {
  kind: "up" | "down" | "mantle" | "shimmy";
  from: Point;
  to: Point;
  tick: number;
  ticks: number;
  // -1 left, 1 right, alternating every move: the stepping leg, up, down
  // or over the top. For a shimmy
  // step, the side it goes to, which is also the hand that leads.
  leg: number;
  // The wall direction, into the face, which a step stands out from.
  x: number;
  z: number;
  // Set once a step had no room to stand out: it keeps in line with the
  // wall.
  plain?: boolean;
  // The hold the hands leave and the one they take.
  release: number;
  grab: number;
};
type Grip = Face & {
  kind: "wall" | "swing" | "path" | "pendulum";
  path: Point[];
  pivot: Point;
  angle: number;
  omega: number;
  reach: number;
  move?: Move;
  // Ticks to hang still after catching a hold, before the next move.
  settle?: number;
  // A direction pressed during a move, taken when it ends.
  queue?: number;
  // Ticks since the hold was caught, for drawing the hands reaching it.
  age?: number;
  // A vault, step over or mantle from a run, warped onto the obstacle
  // (src/parkourWarp.ts).
  warp?: Warp;
  // A wall run started with a jump: the way along the wall, as `side`.
  // It carries on while any movement key is held, with no grab key.
  runSide?: number;
};
// Ticks for each move: 3.1 s stepping up a storey, walking the feet up
// the wall in three steps, a slow, hard push up onto the ledge on one leg,
// a crouch and a jump for the next; 1 s down one; 2.5 s over the top, the
// same three steps and as hard a push. A caught hold is held still for a
// sixth of a second first.
export const climbTicks = 186,
  descendTicks = 60,
  mantleTicks = 150,
  settleTicks = 10;
// A shimmy step: half a metre sideways in half a second, hand over hand.
export const shimmyTicks = 30,
  shimmyStep = 0.5;
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const unit = (t: number) => Math.min(1, Math.max(0, t));
// Where each part of a shimmy step is at progress k, as raw 0 to 1 phases:
// the leading hand lets go, reaches sideways and grips again as the body
// starts over, the body slides across between the hands, then the trailing
// hand lets go and follows as the body arrives. The two
// hands are never off the ledge at the same time.
export const shimmyLead = [0.04, 0.36],
  shimmyTrail = [0.56, 0.9];
export function shimmyPhase(k: number) {
  return {
    lead: unit((k - shimmyLead[0]) / (shimmyLead[1] - shimmyLead[0])),
    body: smooth((k - 0.08) / 0.8),
    trail: unit((k - shimmyTrail[0]) / (shimmyTrail[1] - shimmyTrail[0])),
  };
}
// Stepping up to the next ledge, as fractions of the move (see upPath for
// the body and leapFeet for the feet). From the hang the arms pull and the
// feet walk up the wall, three steps, the hips pushed out from it on the
// arms: the stepping foot low, the other higher, and the stepping foot again
// high under the ledge, pushing the body up as the arms turn from pulling
// to pressing down on it. With the hips just under the ledge the stepping
// foot comes off the wall onto the ledge the hands hold at `plant[0]`, a
// short step, the knee low beside the elbow. The leg then drives the body
// up, slowly at first, the torso leaning in over the knee and the hands
// pressing on the ledge until they let go in turn over `letGo`; the other
// foot comes up beside it and the body stands on the ledge from `stand`. It
// sinks into a crouch, springs from both feet at `plant[1]`, and the hand
// opposite the stepping leg catches the next ledge at `lead`, the other at
// `trail`. The body drops back from a small overshoot by `settle` into the
// hang.
export const leap = {
  plant: [0.36, 0.804],
  letGo: [0.6, 0.627],
  stand: 0.662,
  crouch: [0.716, 0.782],
  lead: 0.884,
  trail: 0.938,
  settle: 0.969,
};
// Holds closer together than a storey are a short reach instead, the feet
// left on the wall: the hands let go in turn over `letGo` and catch again,
// the one opposite the stepping leg at `lead`, the other at `trail`.
export const reach = {
  letGo: [0.3, 0.5],
  lead: 0.55,
  trail: 0.78,
  settle: 0.92,
};
// How far apart two holds must be for a step up a storey: closer, it is
// a short reach.
export const storeyGap = 2;
// Where a foot is set down through a climbing move, as fractions of it:
// it leaves the clip at `lift`, is set down at `on` and taken off at
// `off`. `leg` 1 is the stepping leg, -1 the other. On the wall the ball
// of the foot presses on the face `drop` below the hold, in metres on the
// reference figure; on the ledge the foot stands on it, toes to the wall,
// or `in` metres in over a top.
export type Plant = {
  leg: number;
  lift: number;
  on: number;
  off: number;
  ledge: boolean;
  drop?: number;
  in?: number;
  // On the wall, `drop` below the hold the hands take rather than the one
  // they leave.
  grab?: boolean;
  // How far to the side of the middle of the body a foot on the ledge
  // stands, in metres on the reference figure, if not 0.12.
  x?: number;
};
// Up a storey: the stepping foot on the wall low, the other higher, the
// stepping foot high under the ledge and then onto it, the other beside it,
// both springing off together.
export const leapFeet: Plant[] = [
  { leg: 1, lift: 0.01, on: 0.06, off: 0.16, ledge: false, drop: 1.45 },
  { leg: -1, lift: 0.06, on: 0.12, off: 0.27, ledge: false, drop: 1 },
  { leg: 1, lift: 0.16, on: 0.21, off: 0.31, ledge: false, drop: 0.75 },
  {
    leg: 1,
    lift: 0.31,
    on: leap.plant[0],
    off: leap.plant[1],
    ledge: true,
    x: 0.34,
  },
  { leg: -1, lift: 0.484, on: 0.582, off: leap.plant[1], ledge: true },
];
// A short reach between holds close together: the stepping foot onto the
// wall, the other a little above it, both pushing as the body rises, then
// each stepping up again under the new hold before the hang takes them.
export const reachFeet: Plant[] = [
  { leg: 1, lift: 0.03, on: 0.15, off: 0.4, ledge: false, drop: 1.5 },
  { leg: -1, lift: 0.12, on: 0.25, off: 0.48, ledge: false, drop: 1.25 },
  {
    leg: 1,
    lift: 0.4,
    on: 0.58,
    off: 0.84,
    ledge: false,
    drop: 1.6,
    grab: true,
  },
  {
    leg: -1,
    lift: 0.48,
    on: 0.66,
    off: 0.86,
    ledge: false,
    drop: 1.4,
    grab: true,
  },
];
// Climbing down a ledge. The body crouches on the wall, both knees pulled
// up, until `crouch`; the hands let go over `letGo` as the stepping leg
// reaches down and the body drops, the foot making for the lower ledge from
// `lift` and landing on it at `plant[0]`. The knee gives, the body sinking on the foot, then the foot
// slips off at `plant[1]` and the hands, following down, catch the lower
// ledge: the one on the stepping leg's side at `lead`, the other at
// `trail`.
export const descent = {
  crouch: 0.18,
  lift: 0.32,
  letGo: [0.22, 0.25],
  plant: [0.46, 0.66],
  lead: 0.74,
  trail: 0.8,
  settle: 0.92,
};
// How far the body stands out from its hang, away from the wall, as the
// feet walk up it, the arms nearly straight, in metres.
export const wallOut = 0.16;
// How far the body stands out from its hang going down, so the bent knee
// clears the face.
export const stepOut = 0.1;
// A monotone cubic through points [k, value]: smooth, with no overshoot
// between points, starting and ending at rest.
export function curve(points: [number, number][], k: number) {
  const n = points.length;
  if (k <= points[0][0]) return points[0][1];
  if (k >= points[n - 1][0]) return points[n - 1][1];
  const d = points
    .slice(1)
    .map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const slope = (i: number) => {
    if (i === 0 || i === n - 1) return 0;
    const a = d[i - 1],
      b = d[i];
    if (a * b <= 0) return 0;
    const h0 = points[i][0] - points[i - 1][0],
      h1 = points[i + 1][0] - points[i][0],
      wa = 2 * h1 + h0,
      wb = h1 + 2 * h0;
    return (wa + wb) / (wa / a + wb / b);
  };
  let i = 0;
  while (k > points[i + 1][0]) i++;
  const h = points[i + 1][0] - points[i][0],
    t = (k - points[i][0]) / h,
    t2 = t * t,
    t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * points[i][1] +
    (t3 - 2 * t2 + t) * h * slope(i) +
    (-2 * t3 + 3 * t2) * points[i + 1][1] +
    (t3 - t2) * h * slope(i + 1)
  );
}
// Below a 2 m gap the leg's part of a move shrinks to fit.
const legPart = (gap: number) => Math.min(1, Math.max(0, (gap - 0.3) / 1.7));
// How far above the hang the body is at progress k of a step up a gap of
// `gap` metres, how far out from the wall, and how far to the side. The
// arms pull and the feet walk up the wall, the body out from it, until the
// stepping foot is on the ledge; the leg pushes the body up, slowest at
// first as the weight comes onto it, until the feet stand on the ledge,
// `hangDrop` above the hang. It crouches, springs, and flies the rest of
// the way to the next ledge, a little past it, and drops back to the hang.
// A short reach between holds closer than `storeyGap` pulls up and reaches
// with the feet on the wall.
export function upPath(k: number, gap: number) {
  if (gap < storeyGap) {
    const up = curve(
      [
        [0, 0],
        [0.25, 0.1 * gap],
        [0.6, 0.8 * gap],
        [reach.lead + 0.15, gap + 0.04],
        [reach.settle, gap],
        [1, gap],
      ],
      k,
    );
    return { up, out: 0, side: 0 };
  }
  const stand = hangDrop;
  const up = curve(
    [
      [0, 0],
      [0.06, 0.04],
      [0.12, 0.14],
      [0.21, 0.36],
      [0.31, 0.82],
      [leap.plant[0], 0.88],
      [0.413, 0.96],
      [0.484, 1.12],
      [0.556, 1.32],
      [0.609, 1.5],
      [leap.stand, stand],
      [leap.plant[1] - 0.015, stand],
      [leap.plant[1], stand + 0.04],
      [leap.lead, gap - 0.03],
      [leap.lead + 0.025, gap + 0.08],
      [leap.settle, gap],
      [1, gap],
    ],
    k,
  );
  const out = curve(
    [
      [0.01, 0],
      [0.06, 0.04],
      [0.12, 0.08],
      [0.22, 0.15],
      [0.3, 0.15],
      [leap.plant[0], 0.06],
      [0.484, 0],
      [leap.crouch[0], 0],
      [leap.crouch[1], 0.03],
      [leap.plant[1] + 0.02, 0],
    ],
    k,
  );
  return { up, out, side: 0 };
}
// How far below the hang the body is at progress k of a step down a gap of
// `gap` metres, and how far out from the wall: a small sink as the knees
// come up, the drop to the foot landing with the leg straight, the sink on
// the bent knee, then the drop past the ledge into the new hang.
export function downPath(k: number, gap: number) {
  const c = legPart(gap),
    land = Math.min(1.62 - gap, -0.25 * c),
    sink = Math.max(land - 0.4, (land - gap + 0.3) / 2);
  const down = curve(
    [
      [0, 0],
      [descent.crouch, -0.05 * c],
      [0.26, -0.12 * c],
      [descent.plant[0], land],
      [0.62, sink],
      [0.78, 0.3 - gap],
      [descent.settle, -gap],
      [1, -gap],
    ],
    k,
  );
  const out = curve(
    [
      [0, 0],
      [0.14, stepOut],
      [0.62, stepOut],
      [0.78, 0],
    ],
    k,
  );
  return { up: down, out, side: 0 };
}
// Pulling up over the top, as fractions of the move (see rise, across and
// mantleOut for the body, mantleFeet for the feet). The arms pull and the
// feet walk up the wall, three steps, the hips out from it: the stepping
// foot low, the other higher, and the stepping foot again, high under the
// edge, as the arms turn from pulling to pressing down on the top. The
// pressing arms hold the body, its hips just under the edge, while that
// foot comes off the wall and onto the top outside the hand at `plant[0]`,
// a short step with the knee low beside the elbow. The leg pushes the body
// up, slowly at first, the torso leaning in over the knee and the hands
// pressing on the edge until `letGo`; with the hips over the top the body
// rises over the foot, the other leg steps up past it, and the foot comes
// off its spot at `plant[1]` to stand.
export const mantling = {
  plant: [0.56, 0.874],
  letGo: 0.749,
};
// The stepping foot on the wall low, the other higher, the stepping foot
// high under the edge, then onto the top, the other up past it, and the
// stepping foot beside it to stand: both stay there to the end.
export const mantleFeet: Plant[] = [
  { leg: 1, lift: 0.02, on: 0.09, off: 0.22, ledge: false, drop: 1.45 },
  { leg: -1, lift: 0.09, on: 0.18, off: 0.44, ledge: false, drop: 1 },
  { leg: 1, lift: 0.22, on: 0.33, off: 0.47, ledge: false, drop: 0.65 },
  {
    leg: 1,
    lift: 0.47,
    on: mantling.plant[0],
    off: mantling.plant[1],
    ledge: true,
    in: 0.16,
    x: 0.32,
  },
  { leg: -1, lift: 0.7, on: 0.82, off: 2, ledge: true, in: 0.35 },
  {
    leg: 1,
    lift: mantling.plant[1],
    on: 0.953,
    off: 2,
    ledge: true,
    in: 0.35,
  },
];
// The stepping foot's spot on the top or the ledge, the one it pushes up
// from, in a plan of the feet.
export const pushPlant = (plan: Plant[]) =>
  plan.find((q) => q.leg === 1 && q.ledge)!;
// How far through its rise the body is at progress k of a pull up over
// the top: the pull on the arms and the steps up the wall, the weight onto
// the foot with little gain, then the slow push, slowest in the middle,
// until the feet are level with the top.
export function rise(k: number) {
  return curve(
    [
      [0, 0],
      [0.09, 0.02],
      [0.18, 0.07],
      [0.33, 0.25],
      [0.46, 0.58],
      [mantling.plant[0], 0.64],
      [0.607, 0.69],
      [0.686, 0.82],
      [0.749, 0.97],
      [0.764, 1],
      [1, 1],
    ],
    k,
  );
}
// The mantle crosses onto the top once the feet are over it.
export const across = (k: number) => smooth((k - 0.756) / 0.19);
// How far out from the wall, away from it, the body is at progress k of
// the pull up over the top: out on the arms as the feet walk up the wall.
export const mantleOut = (k: number) =>
  curve(
    [
      [0.02, 0],
      [0.09, 0.05],
      [0.18, 0.13],
      [0.33, 0.15],
      [0.42, 0.12],
      [0.56, 0.02],
      [0.62, 0],
    ],
    k,
  );
// The height between the hold a move leaves and the one it takes.
export const gapOf = (m: Move) => Math.abs(m.grab - m.release);
// A move between holds less than 2 m apart is quicker, down to half the
// time for the smallest: a short reach rather than a full step, which up
// the wall takes at most `reachTicks`.
export const reachTicks = 90;
export function stepTicks(kind: "up" | "down", gap: number) {
  const ticks =
    kind === "down" ? descendTicks : gap < storeyGap ? reachTicks : climbTicks;
  return Math.round(ticks * Math.min(1, 0.5 + gap / 4));
}
// How much of a move between holds this far apart is the foot's: none for
// a short reach, all of it from 2 m.
export const footing = (gap: number) =>
  Math.min(1, Math.max(0, (gap - 1.5) / 0.5));
// Where a move puts the body at progress k. With `plain` set, a step up or
// down keeps in line with the wall: used when something behind is in the
// way of stepping out.
export function along(m: Move, k: number, plain = false): Point {
  if (m.kind === "up" || m.kind === "down") {
    const gap = gapOf(m),
      { up, out, side } = (m.kind === "up" ? upPath : downPath)(k, gap),
      r = gap > 1e-6 ? Math.abs(up) / gap : k,
      h = Math.min(1, r),
      o = plain ? 0 : out,
      // To the side, towards the stepping leg: right is (z, -x).
      s = plain ? 0 : side * m.leg;
    return {
      x: m.from.x + (m.to.x - m.from.x) * h - m.x * o + m.z * s,
      y: m.from.y + (m.to.y - m.from.y) * r,
      z: m.from.z + (m.to.z - m.from.z) * h - m.z * o - m.x * s,
    };
  }
  if (m.kind === "mantle") {
    const v = rise(k),
      h = across(k),
      o = plain ? 0 : mantleOut(k);
    return {
      x: m.from.x + (m.to.x - m.from.x) * h - m.x * o,
      y: m.from.y + (m.to.y - m.from.y) * v,
      z: m.from.z + (m.to.z - m.from.z) * h - m.z * o,
    };
  }
  const r = shimmyPhase(k).body;
  return {
    x: m.from.x + (m.to.x - m.from.x) * r,
    y: m.from.y + (m.to.y - m.from.y) * r,
    z: m.from.z + (m.to.z - m.from.z) * r,
  };
}
export function traversal() {
  return {
    grip: null as Grip | null,
    ride: null as Ride | null,
    // The mid-air blink: used once per jump, a count of every blink for
    // the renderer and sound, where the last one started, and how many
    // more ticks it shows.
    blinked: false,
    warps: 0,
    warpFrom: null as Point | null,
    blink: 0,
    swim: false,
    carry: false,
    lock: 0,
    action: "",
    frames: 0,
    roll: 0,
    dive: false,
    // The leg that stepped on the last climbing move: -1 left, 1 right.
    leg: 1,
    pressed: new Set<string>(),
  };
}
const top = (b: Box) => b.y + b.h / 2;
export function surface(p: Player) {
  return solids.find(
    (b) =>
      Math.abs(top(b) - p.y) < 0.035 &&
      Math.abs(p.x - b.x) <= b.w / 2 + 0.1 &&
      Math.abs(p.z - b.z) <= b.d / 2 + 0.1,
  );
}
// The plane of a box's face that a grip facing (x, z) holds.
const front = (a: Box, x: number, z: number) =>
  x * a.x + z * a.z - Math.abs(x * a.w + z * a.d) / 2;
// Every hold on the wall in front: on the gripped box and on any box flush
// with it above or below at the player's position, lowest first.
export function wallHolds(b: Box, p: Point, x: number, z: number) {
  const plane = front(b, x, z),
    out: { h: number; b: Box }[] = [];
  for (const a of solids) {
    if (a.angle || a.feature || a.w >= 100 || a.d >= 100) continue;
    if (Math.abs(front(a, x, z) - plane) > 0.05) continue;
    if (
      Math.abs((p.x - a.x) * z - (p.z - a.z) * x) >
      Math.abs(z * a.w + x * a.d) / 2 + 0.05
    )
      continue;
    for (const h of holds(a)) out.push({ h, b: a });
  }
  out.sort((m, n) => m.h - n.h);
  return out.filter((m, i) => !i || m.h - out[i - 1].h > 0.05);
}
// The highest hold on that wall the hands can reach from here.
function reachable(b: Box, p: Point, x: number, z: number) {
  return wallHolds(b, p, x, z)
    .filter((m) => m.h - p.y >= 0.31 && m.h - p.y <= reachUp)
    .at(-1);
}
// Another box flush with the gripped face, with a hold at the same height,
// that carries on past the end of it: the next piece of a built wall, or
// the next building along a street.
function continuing(
  b: Box,
  p: Point,
  x: number,
  z: number,
  dir: number,
  h: number,
) {
  const qx = p.x + z * dir * 0.12,
    qz = p.z - x * dir * 0.12;
  return solids.find(
    (a) =>
      a !== b &&
      !a.angle &&
      !a.feature &&
      holds(a).some((k) => Math.abs(k - h) < 0.005) &&
      Math.abs(front(a, x, z) - front(b, x, z)) < 0.005 &&
      Math.abs((qx - a.x) * z - (qz - a.z) * x) <
        Math.abs(z * a.w + x * a.d) / 2,
  );
}
// Whether there is a real drop below an edge: nothing stands within 1.6 m
// under the point just past it.
const sheer = (b: Box, out: Point) =>
  !solids.some(
    (a) =>
      a !== b &&
      top(a) < top(b) - 0.01 &&
      top(a) > top(b) - 1.6 &&
      Math.abs(out.x - a.x) <= a.w / 2 &&
      Math.abs(out.z - a.z) <= a.d / 2,
  );
const point = (p: Point, x: number, y: number, z: number) => ({
  x: p.x + x,
  y,
  z: p.z + z,
});
// Where the body hangs from hold h on box b: the hands on the ledge, the
// body a fixed distance out from the face, in line with the player.
export function hangAt(p: Point, b: Box, x: number, z: number, h: number) {
  const shift = front(b, x, z) - standoff - (p.x * x + p.z * z);
  return point(p, x * shift, h - hangDrop, z * shift);
}
// The wall in front, within arm's length, with a hold in reach. With
// `blank` set, a wall at body height without a hold in reach counts too:
// that is enough to run along it.
function face(p: Player, yaw: number, blank = false) {
  let nearest = 0.93,
    result: Face | undefined;
  for (const b of solids) {
    if (
      b.angle ||
      b.feature ||
      top(b) < p.y + 0.31 ||
      b.y - b.h / 2 > p.y + reachUp
    )
      continue;
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (x * Math.sin(yaw) + z * Math.cos(yaw) < 0.55) continue;
      const gap =
        (b.x - p.x) * x + (b.z - p.z) * z - Math.abs(x * b.w + z * b.d) / 2;
      const side = Math.abs((p.x - b.x) * z - (p.z - b.z) * x);
      if (
        gap >= 0.28 &&
        gap < nearest &&
        side <= Math.abs(z * b.w + x * b.d) / 2 + 0.05
      ) {
        // Only a wall with a hold in reach can be grabbed.
        const hold = reachable(b, p, x, z);
        if (!hold && !(blank && b.y - b.h / 2 <= p.y + 1.8)) continue;
        nearest = gap;
        result = hold ? { x, z, b: hold.b, hold: hold.h } : { x, z, b };
      }
    }
  }
  return result;
}
// The fixture the grab key would use here. Climbing a wall takes priority
// over a distant grapple anchor.
export function fixture(p: Player, yaw: number) {
  const found = candidate(p, yaw);
  return found?.kind === "grapple" && face(p, yaw, true) ? undefined : found;
}
export function timed(p: Player, name: string, frames: number) {
  p.tr.action = name;
  p.tr.frames = frames;
  p.state = name;
}
export function tick(
  p: Player,
  keys: Set<string>,
  yaw: number,
  jump: boolean,
  blocked: (p: Player, y: number, h?: number) => boolean,
) {
  const t = p.tr,
    hold = keys.has("KeyE"),
    forward = +keys.has("KeyW") - +keys.has("KeyS"),
    side = +keys.has("KeyD") - +keys.has("KeyA");
  const tap = (k: string) => keys.has(k) && !t.pressed.has(k);
  const roll = tap("KeyF"),
    dive = tap("KeyV"),
    use = tap("KeyE"),
    press = +tap("KeyW") - +tap("KeyS");
  t.pressed = new Set(keys);
  t.lock = Math.max(0, t.lock - 1);
  t.roll = Math.max(0, t.roll - 1);
  if (t.frames > 0 && !--t.frames) t.action = "";
  const speed = Math.hypot(p.vx, p.vz);
  // Sweep each constrained motion in increments no larger than 4 cm.
  function advance(dest: Point, limit = Infinity) {
    const dx = dest.x - p.x,
      dy = dest.y - p.y,
      dz = dest.z - p.z;
    const distance = Math.hypot(dx, dy, dz);
    const length = Math.min(distance, limit);
    const n = Math.ceil(length / 0.04);
    for (let i = 0; i < n; i++) {
      const step = length / distance / n;
      const next = {
        ...p,
        x: p.x + dx * step,
        z: p.z + dz * step,
        y: p.y + dy * step,
      };
      if (blocked(next, next.y)) return -1;
      p.x = next.x;
      p.y = next.y;
      p.z = next.z;
    }
    return distance <= limit ? 1 : 0;
  }
  function release(vx = 0, vy = 0, vz = 0) {
    t.grip = null;
    t.lock = 12;
    p.grounded = false;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.state = vy > 0 ? "WallJump" : "Fall";
    return true;
  }
  function attach(f: Face, kind: Grip["kind"]) {
    const g: Grip = {
      ...f,
      kind,
      path: [],
      pivot: { x: p.x, y: p.y + 1.58, z: p.z },
      angle: 0,
      omega: 0,
      reach: 0,
    };
    t.grip = g;
    p.grounded = false;
    p.vx = p.vy = p.vz = 0;
    p.facing = Math.atan2(f.x, f.z);
    return g;
  }
  if (
    rideTick(p, {
      use,
      forward,
      jump,
      yaw,
      wall: use && !!face(p, yaw),
      advance,
      release,
    })
  )
    return true;
  if (p.grounded && hold && forward < 0 && !t.grip && !t.lock && !t.action) {
    const b = surface(p);
    if (b && !b.feature && !b.angle && top(b) > 1.6) {
      const x = Math.abs(Math.sin(yaw)) > 0.707 ? Math.sign(Math.sin(yaw)) : 0;
      const z = x ? 0 : Math.sign(Math.cos(yaw));
      const edge =
        Math.abs(x * b.w + z * b.d) / 2 + (p.x - b.x) * x + (p.z - b.z) * z;
      // Step out far enough to clear anything below the edge that sticks
      // out past it, such as a wall under a built roof.
      let reach = edge + 0.4;
      for (const a of solids) {
        if (a.w >= 100 || a.d >= 100 || top(a) > top(b) + 0.01) continue;
        if (top(a) < top(b) - 3.4 || a.y - a.h / 2 >= top(b)) continue;
        if (
          Math.abs((p.x - a.x) * z - (p.z - a.z) * x) >=
          Math.abs(z * a.w + x * a.d) / 2 + 0.32
        )
          continue;
        // Only what starts at the edge, not something further out.
        const centre = (a.x - p.x) * -x + (a.z - p.z) * -z,
          half = Math.abs(x * a.w + z * a.d) / 2;
        if (centre - half > edge + 0.4) continue;
        reach = Math.max(reach, centre + half + 0.34);
      }
      const out = point(p, -x * reach, p.y, -z * reach);
      // Thin roofs and floors count too, as long as the drop is real.
      if (edge >= -0.1 && edge < 0.68 && sheer(b, out)) {
        const grip = attach({ b, x, z, hold: top(b) }, "wall");
        grip.path = [out, { ...out, y: top(b) - 1.58 }];
        p.state = "ControlledDrop";
      }
    }
  }
  // Jump pressed running at a shallow angle into a wall beside the path
  // runs along it (src/parkourWarp.ts runWall), no grab key needed.
  if (
    jump &&
    !t.grip &&
    !t.lock &&
    !t.dive &&
    !t.action &&
    !t.carry &&
    p.stamina > 4 &&
    p.height > 1.7 &&
    (p.grounded || p.vy > 0)
  ) {
    const run = runWall(p);
    if (run) {
      const g = attach({ b: run.b, x: run.x, z: run.z }, "wall");
      g.runSide = run.side;
      g.reach = speed;
      p.facing = Math.atan2(run.z * run.side, -run.x * run.side);
      p.state = "WallRun";
      // The jump that started the run is not also a kick off it.
      return true;
    }
  }
  if (
    !t.grip &&
    hold &&
    !t.lock &&
    !t.dive &&
    !t.action &&
    p.stamina > 4 &&
    p.height > 1.7
  ) {
    const wallRun = keys.has("ShiftLeft") && !!side && speed > 3;
    const bar = solids.find(
      (b) =>
        b.feature === "bar" &&
        Math.abs(p.x - b.x) < b.w / 2 - 0.22 &&
        b.y > p.y + 1.9 &&
        Math.hypot(b.y - p.y, b.z - p.z) < 3.1,
    );
    if (bar) {
      const g = attach({ b: bar, x: 0, z: 1 }, "swing");
      g.reach = Math.hypot(bar.y - p.y, p.z - bar.z);
      g.angle = Math.atan2(p.z - bar.z, bar.y - p.y);
      g.omega = (Math.sign(Math.cos(yaw)) * Math.max(4, speed)) / g.reach;
    } else {
      const f = face(p, yaw, wallRun);
      const h0 = f && top(f.b);
      // A blank wall is only for running along.
      if (f && (f.hold !== undefined || (wallRun && h0! - p.y > 1.8))) {
        const { x, z, b } = f,
          h = top(b),
          rise = h - p.y,
          depth = Math.abs(x * b.w + z * b.d);
        const vault = p.grounded && rise <= 1.55 && depth < 1.25;
        // A deep top too low to hang from is climbed onto from the run.
        const mantle =
          p.grounded &&
          depth >= 1.25 &&
          rise >= 0.7 &&
          rise < hangDrop &&
          f.hold !== undefined &&
          Math.abs(f.hold - h) < 0.01;
        const facing = p.facing;
        const g = attach(f, "wall");
        if (vault || mantle) {
          // Warped onto this obstacle: the hands plant on its edge and the
          // feet land beyond it, or on it (src/parkourWarp.ts).
          g.kind = "path";
          const kind: WarpKind = mantle
            ? "RunMantle"
            : speed > 7
              ? "SprintVault"
              : rise < 0.55
                ? "StepOver"
                : rise < 1.1
                  ? "LowVault"
                  : "HighVault";
          g.warp = plan(kind, p, facing, b, x, z, speed);
          p.facing = facing;
          p.state = kind;
        } else if (wallRun && rise > 1.8) {
          g.reach = speed;
          p.state = "WallRun";
        }
        // Reach up to the hold, in against the wall, then hang a moment.
        else if (f.hold !== undefined && f.hold - hangDrop > p.y + 0.01) {
          g.path = [hangAt(p, b, x, z, f.hold)];
          g.settle = settleTicks;
          p.state = "Climb";
        }
      }
    }
  }
  const g = t.grip;
  if (g) {
    const { x, z, b } = g;
    // Dropping down to a hang from a top, the hands take it on arrival.
    g.age = p.state === "ControlledDrop" ? 0 : (g.age ?? 0) + 1;
    if (!solids.includes(b) || keys.has("KeyC") || p.stamina <= 0)
      return release();
    // Swinging and running along a wall tire the arms. Hanging from a
    // ledge is free: only the moves themselves cost stamina.
    if (g.kind !== "wall" || p.state === "WallRun")
      p.stamina = Math.max(0, p.stamina - 0.14);
    if (g.kind === "pendulum") {
      const velocity = g.omega * 1.58;
      if (jump || !hold)
        return release(
          z * velocity * Math.cos(g.angle),
          velocity * Math.sin(g.angle) + (jump ? 4 : 0),
          -x * velocity * Math.cos(g.angle),
        );
      g.omega += (-12.66 * Math.sin(g.angle) + side * 5) / 60;
      g.angle += g.omega / 60;
      if (Math.abs(g.angle) > 1.16) g.omega *= -0.85;
      const offset = 1.58 * Math.sin(g.angle);
      p.state = "LedgeSwing";
      if (
        advance(
          point(
            g.pivot,
            z * offset,
            g.pivot.y - 1.58 * Math.cos(g.angle),
            -x * offset,
          ),
        ) < 0
      )
        return release();
      return true;
    }
    if (g.kind === "swing") {
      const v = g.reach * g.omega;
      if (!hold || jump)
        return release(
          0,
          Math.sin(g.angle) * v + (jump ? 2 : 0),
          Math.cos(g.angle) * v,
        );
      g.omega +=
        (-20 * Math.sin(g.angle) + forward * 5 * Math.cos(yaw)) / g.reach / 60;
      g.angle += g.omega / 60;
      p.state = "Swing";
      if (
        Math.abs(g.angle) > 1.36 ||
        advance({
          x: p.x,
          y: b.y - g.reach * Math.cos(g.angle),
          z: b.z + g.reach * Math.sin(g.angle),
        }) < 0
      )
        return release();
      return true;
    }
    // A climbing move runs to the end once started. Only C, an empty
    // stamina bar or a lost wall lets go part way. A shimmy step can also
    // be cut short by a jump, and stops where something is in the way.
    const m = g.move;
    if (m?.kind === "shimmy" && jump) g.move = undefined;
    else if (m) {
      // A fresh press of W or S during the move is taken when it ends.
      if (press) g.queue = press;
      m.tick++;
      // A step up or down with no room to stand out from the wall keeps in
      // line with it from then on.
      let moved = advance(along(m, m.tick / m.ticks, m.plain));
      const stepping =
        m.kind === "up" || m.kind === "down" || m.kind === "mantle";
      if (moved < 0 && stepping && !m.plain) {
        m.plain = true;
        moved = advance(along(m, m.tick / m.ticks, true));
      }
      if (moved < 0) {
        if (m.kind !== "shimmy") return release();
        g.move = undefined;
        p.state = "LedgeHang";
        return true;
      }
      if (m.tick < m.ticks) return true;
      g.move = undefined;
      if (m.kind === "mantle") return release();
      p.state = "Climb";
      // A finished shimmy step goes straight on to the next while A or D
      // is held, in the same tick, so the steps chain without a pause.
      if (m.kind !== "shimmy") return true;
      p.state = "LedgeHang";
    }
    // A warped vault or mantle runs along its plan to the end.
    const w = g.warp;
    if (w) {
      const k = ++w.tick / w.ticks;
      p.facing = facingAt(w, k);
      if (advance(body(w, k)) < 0) return release();
      if (w.tick < w.ticks) return true;
      p.facing = Math.atan2(x, z);
      return release(x * w.exit, 0, z * w.exit);
    }
    if (g.path.length) {
      const status = advance(
        g.path[0],
        p.state === "SprintVault" ? 0.18 : 0.11,
      );
      if (status < 0) return release();
      if (status === 1) g.path.shift();
      if (!g.path.length && g.kind === "path")
        return release(x * speedAfter(p.state), 0, z * speedAfter(p.state));
      return true;
    }
    // A caught ledge is held with no key down: only C, S at the lowest
    // hold, a jump or an empty stamina bar lets go. Running along a blank
    // wall still needs the grab key held.
    // A run started with a jump needs only a movement key held.
    const holding = g.runSide ? !!(forward || side) : hold;
    if (!holding && (p.state === "WallRun" || g.hold === undefined))
      return release();
    const dir = g.runSide ?? side;
    if (jump) {
      const lateral = (p.state === "WallRun" ? dir : side) * 5;
      return release(-x * 5 + z * lateral, 8, -z * 5 - x * lateral);
    }
    const h = g.hold ?? top(b),
      hang = h - hangDrop;
    // Hold still a moment after catching a hold.
    if (g.settle) {
      g.settle--;
      p.state = "LedgeHang";
      return true;
    }
    const queued = g.queue ?? 0;
    g.queue = 0;
    const climb = forward || (side ? 0 : queued);
    // Start a timed move to hold `to` on box `on`.
    const held = g;
    function start(kind: Move["kind"], to: Point, grab: number, on: Box) {
      if (kind !== "shimmy") t.leg = -t.leg;
      held.move = {
        kind,
        from: { x: p.x, y: p.y, z: p.z },
        to,
        tick: 0,
        ticks:
          kind === "up" || kind === "down"
            ? stepTicks(kind, Math.abs(grab - h))
            : kind === "shimmy"
              ? shimmyTicks
              : mantleTicks,
        leg: kind === "shimmy" ? side : t.leg,
        x,
        z,
        release: h,
        grab,
      };
      held.hold = grab;
      held.b = on;
      p.state =
        kind === "mantle" ? "Mantle" : kind === "shimmy" ? "Shimmy" : "Climb";
    }
    if (p.state === "WallRun" && dir && g.angle++ < 40) {
      // Facing the way along the wall, drawn in to a set distance from its
      // face for the feet to reach it (src/parkourPose.ts leans the body).
      p.facing = Math.atan2(z * dir, -x * dir);
      const wall =
          (b.x - p.x) * x + (b.z - p.z) * z - Math.abs(x * b.w + z * b.d) / 2,
        pull = Math.max(
          -wallRunTuning.pull,
          Math.min(wallRunTuning.pull, wall - wallRunTuning.standoff),
        );
      if (
        advance(
          point(
            p,
            z * dir * 0.11 + x * pull,
            p.y + 0.035,
            -x * dir * 0.11 + z * pull,
          ),
        ) < 0
      )
        return release();
      if (
        Math.abs((p.x - b.x) * z - (p.z - b.z) * x) >
        Math.abs(z * b.w + x * b.d) / 2
      ) {
        const next = continuing(b, p, x, z, dir, top(b));
        if (!next) return release(z * dir * 6, 2, -x * dir * 6);
        g.b = next;
      }
      return true;
    }
    // The run over. One started with a jump alone is only a run: without the
    // grab key it carries on along the wall and off it, a little out from
    // the face, rather than catching a hold nobody asked for.
    if (p.state === "WallRun" && g.runSide && !hold) {
      const on = Math.min(wallRunTuning.off, Math.max(4, g.reach)),
        out = wallRunTuning.out;
      return release(
        z * g.runSide * on - x * out,
        2,
        -x * g.runSide * on - z * out,
      );
    }
    // To catch a hold the body turns back to the wall.
    if (p.state === "WallRun") p.facing = Math.atan2(x, z);
    // Below the hold, after a wall run for instance: catch one in reach or
    // fall.
    if (p.y < hang - 0.01) {
      const caught = reachable(b, p, x, z);
      if (!caught) return release();
      g.hold = caught.h;
      g.b = caught.b;
      g.path = [hangAt(p, caught.b, x, z, caught.h)];
      g.settle = settleTicks;
      g.age = 0;
      p.state = "Climb";
      return true;
    }
    // The lateral swing is held with E, so it needs E down to start.
    if (
      side &&
      hold &&
      keys.has("ShiftLeft") &&
      p.y >= hang - 0.001 &&
      b.h > 1.65
    ) {
      g.kind = "pendulum";
      g.pivot = { x: p.x, y: p.y + 1.58, z: p.z };
      g.angle = 0;
      g.omega = side * 3.1;
      p.state = "LedgeSwing";
      return true;
    }
    if (side) {
      // One hand-over-hand step along the ledge, as far as the end of it.
      const span = Math.abs(z * b.w + x * b.d) / 2;
      const along = ((p.x - b.x) * z - (p.z - b.z) * x) * side;
      const tx = z * side,
        tz = -x * side;
      let reach = shimmyStep,
        on = b;
      if (along + reach > span) {
        // Carry straight on across the seam onto the next piece of a flush
        // wall, or stop at the end of this one.
        const ahead = point(p, tx * (reach - 0.12), p.y, tz * (reach - 0.12));
        const next = continuing(b, ahead, x, z, side, h);
        if (next) on = next;
        else reach = Math.max(0, span - along);
      }
      // Something in the way along the ledge, such as a wall meeting this
      // one: the step stops short of it.
      const clear = (d: number) =>
        [0.25, 0.5, 0.75, 1].every(
          (f) =>
            !blocked({ ...p, x: p.x + tx * d * f, z: p.z + tz * d * f }, p.y),
        );
      while (reach > 0.1 && !clear(reach)) reach -= 0.1;
      if (reach > 0.1) {
        start("shimmy", point(p, tx * reach, p.y, tz * reach), h, on);
        p.stamina = Math.max(0, p.stamina - 0.5);
      } else if (along >= span - 0.1 && on === b) {
        // Round the corner at the end of the ledge onto the next face.
        p.state = "Shimmy";
        const corner = point(
          p,
          tx * (span + 0.4 - along),
          p.y,
          tz * (span + 0.4 - along),
        );
        g.path = [corner, point(corner, x * 0.96, p.y, z * 0.96)];
        g.x = -tx;
        g.z = -tz;
        p.facing = Math.atan2(g.x, g.z);
      } else p.state = "LedgeHang";
    } else if (climb > 0) {
      // Up to the next hold, if one is in reach: a leap, loading against
      // the wall, springing up and catching the next ledge. At the last
      // hold, pull up onto the top. A blank wall above stops the climb.
      const above = wallHolds(b, p, x, z).filter((m) => m.h > h + 0.2);
      if (above.length) {
        if (above[0].h - h > climbGap) {
          p.state = "LedgeHang";
          return true;
        }
        const next = above[0];
        start("up", hangAt(p, next.b, x, z, next.h), next.h, next.b);
        p.stamina = Math.max(0, p.stamina - 5);
        return true;
      }
      const depth = Math.abs(x * b.w + z * b.d);
      const gap = (b.x - p.x) * x + (b.z - p.z) * z - depth / 2;
      start(
        "mantle",
        point(p, x * (gap + 0.35), h + 0.02, z * (gap + 0.35)),
        h,
        b,
      );
    } else if (climb < 0) {
      // Down to the hold below, or let go when there is none near.
      const below = wallHolds(b, p, x, z)
        .filter((m) => m.h < h - 0.2 && m.h >= 1.6)
        .at(-1);
      if (!below || h - below.h > climbGap) return release();
      start("down", hangAt(p, below.b, x, z, below.h), below.h, below.b);
    } else p.state = "LedgeHang";
    return true;
  }
  if (roll && !p.grounded) t.roll = 18;
  // The ground slide starts in the controller, which knows about sprinting.
  if (!t.action && p.grounded && roll && p.stamina >= 8) {
    const R = rollTuning;
    if (
      keys.has("ShiftLeft") &&
      speed > R.diveEntry &&
      !t.carry &&
      !p.exhausted &&
      p.height > 1.7
    ) {
      // Out of a sprint the roll is a dive roll: a hop forward, tucking
      // through the air and rolling out on landing.
      timed(p, "DiveRoll", R.diveFrames);
      p.facing = Math.atan2(p.vx, p.vz);
      const v = Math.min(R.top, speed + R.boost);
      p.vx = v * Math.sin(p.facing);
      p.vz = v * Math.cos(p.facing);
      p.vy = R.hop;
      p.grounded = false;
    } else timed(p, "Roll", 25);
    p.stamina -= 8;
    p.recovery = 0.6;
    if (speed < 1) p.facing = yaw;
  }
  if (dive && !t.action && p.y > 1.6 && !t.dive && (p.grounded || p.vy > 0)) {
    p.facing = yaw;
    t.dive = true;
    p.grounded = false;
    p.vy = Math.max(2, p.vy);
    p.vx = 6 * Math.sin(yaw);
    p.vz = 6 * Math.cos(yaw);
  }
  return false;
}
// Rolls that keep their momentum. A dive roll starts from a sprint faster
// than `diveEntry` with a hop of `hop` m/s and `boost` m/s more speed, up to
// `top`, and lasts `diveFrames` ticks. A landing roll lasts `landFrames`.
// Either keeps its speed between `least` and `top`, losing `friction` m/s²
// on the ground. Falls landing between `landMin` and `landMax` m/s, moving
// faster than `landSpeed` m/s across the ground, roll out automatically.
export const rollTuning = {
  diveEntry: 7.5,
  hop: 4.6,
  boost: 0.6,
  top: 10,
  diveFrames: 48,
  landFrames: 24,
  least: 4,
  friction: 2,
  landMin: 10,
  landMax: 18,
  landSpeed: 2,
};
function speedAfter(state: string) {
  return state === "SprintVault" ? 8 : state === "Mantle" ? 0 : 4;
}
