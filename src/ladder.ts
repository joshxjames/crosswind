// Ladders climbed a rung at a time. Pure arithmetic, shared by the ride
// (src/rides.ts), the trim that draws the ladders, the figure's hands and
// feet (src/ladderLimbs.ts) and the town that places them (src/town.ts).
//
// A ladder stands on the ground in front of a wall, its rails running past
// the roof edge so a climber has something to hold stepping off. Its rungs
// are evenly spaced, as near `gap` apart as fits a whole number of them
// from the ground to the roof, so the roof is the last tread. Treads count
// up from the ground (tread 0) to the roof (tread `count`): a foot stands on
// the top of a rung, the rung's bar half its thickness below.
//
// The climber rests with both feet on one tread and both hands on the rung
// `hands` above it. Each step up one tread moves every limb up one rung, in
// the classic alternating pattern: the right hand and left foot together,
// then the left hand and right foot. The body rises steadily through the
// step, quickest in the middle. Everything follows the height on the
// ladder: the step and its pairs are worked out from it, never from a
// clock, so hands and feet stay on the rungs at any speed, and coming down
// plays the same step backwards.

export type LadderLine = {
  // The line the climber stands on, at the foot of the ladder.
  x: number;
  z: number;
  base: number;
  top: number;
  // The way the climber faces: towards the wall.
  nx: number;
  nz: number;
};
export const ladderShape = {
  // Spacing the rungs are fitted to, in metres.
  gap: 0.4,
  // How far the rungs are from the stand line, towards the wall, and the
  // stand line from the wall's face: the rungs stand off the wall with
  // room for the toes behind them, clear of the storey strips.
  out: 0.26,
  stand: 0.46,
  // Rails either side of the middle, and how far they run past the roof.
  half: 0.28,
  above: 1.05,
  // A rung's bar: its thickness and its length between the rails.
  bar: 0.05,
  // Rungs from the feet up to the hands, at rest: the hands a little over
  // the shoulders.
  hands: 4,
  // Seconds a step of one rung takes, and how much faster than average the
  // body moves in the middle of it than at either end (0 even, 1 still at
  // the ends).
  seconds: 0.34,
  surge: 0.6,
  // Metres a tick stepping off at the top or on at the top, and on at the
  // foot.
  offPace: 0.022,
  onPace: 0.06,
  // How far in from the stand line the step off the top ends, on the roof.
  landing: 0.9,
};
const s = ladderShape;
export const rungCount = (l: LadderLine) =>
  Math.max(2, Math.round((l.top - l.base) / s.gap));
export const rungGap = (l: LadderLine) => (l.top - l.base) / rungCount(l);
// The height of tread k: the top of rung k, the ground at 0, the roof at
// rungCount. Fractions lie between.
export const tread = (l: LadderLine, k: number) => l.base + k * rungGap(l);
// The middle of rung k's bar.
export const rungBar = (l: LadderLine, k: number) => tread(l, k) - s.bar / 2;
// The rungs drawn on the ladder: from the first above the ground to the
// last below the roof. The rails run on above it with none between them,
// so the step off at the top goes through.
export const rungHeights = (l: LadderLine) =>
  Array.from({ length: rungCount(l) - 1 }, (_, i) => rungBar(l, i + 1));
// The highest tread the feet rest on, below the roof edge. From there the
// next step up is onto the roof.
export const topRest = (l: LadderLine) => rungCount(l) - 1;
// Where a height is on the ladder: the tread below and how far up to the
// next, 0 to 1. Within a millimetre of a tread counts as on it.
export function rungAt(l: LadderLine, y: number) {
  const u = (y - l.base) / rungGap(l),
    near = Math.round(u);
  if (Math.abs(u - near) * rungGap(l) < 1e-3) return { k: near, phase: 0 };
  const k = Math.floor(u);
  return { k, phase: u - k };
}
// How far up its step the body is after a share t of the step's time: even
// on average, quickest in the middle and slowest on the tread.
export const stepEase = (t: number) =>
  t - (s.surge * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
// The share of the step's time that puts the body `phase` up it.
export function stepTime(phase: number) {
  let t = phase;
  for (let i = 0; i < 8; i++)
    t -= (stepEase(t) - phase) / (1 - s.surge * Math.cos(2 * Math.PI * t));
  return Math.min(1, Math.max(0, t));
}
const smooth = (u: number) => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v);
};
// How far each pair of limbs has moved through a step, 0 to 1: the left
// foot and right hand in the first part, the right foot and left hand in
// the second, a little overlapped as a climber's are. Each hand follows its
// foot a moment after, once the body has begun to rise to it, so it is in
// reach of the rung above.
export function pairs(phase: number) {
  return {
    a: smooth(phase / 0.56),
    b: smooth((phase - 0.44) / 0.56),
    handA: smooth((phase - 0.12) / 0.56),
    handB: smooth((phase - 0.56) / 0.44),
  };
}
// Which rung each limb is on, as a rung number, part way between two when
// it is moving: feet count treads, hands count rungs. Whole numbers are
// planted.
export function limbRungs(l: LadderLine, y: number) {
  const { k, phase } = rungAt(l, y),
    { a, b, handA, handB } = pairs(phase);
  return {
    leftFoot: k + a,
    rightFoot: k + b,
    rightHand: k + s.hands + handA,
    leftHand: k + s.hands + handB,
  };
}
// One tick on the ladder. `want` is the climb asked for, up 1, down -1, or
// 0; `dir` the way the last step was going. A step under way finishes
// before the climber stops, so they only ever stop with every limb on a
// rung. At the top tread a step up becomes the step off onto the roof, and
// at the bottom a step down the step off onto the ground.
export function ladderTick(
  l: LadderLine,
  y: number,
  want: number,
  dir: number,
  dt = 1 / 60,
): { y: number; dir: number; off?: "top" | "bottom" } {
  let { k, phase } = rungAt(l, y);
  const last = topRest(l);
  if (!phase) {
    if (!want) return { y: tread(l, k), dir: 0 };
    if (want > 0 && k >= last) return { y: tread(l, k), dir: 0, off: "top" };
    if (want < 0 && k <= 0) return { y: tread(l, k), dir: 0, off: "bottom" };
    dir = want;
  } else dir = want || dir || (phase < 0.5 ? -1 : 1);
  // Time through the step from tread k to k + 1.
  let t = phase ? stepTime(phase) : dir < 0 ? 1 : 0;
  if (!phase && dir < 0) k--;
  t += (dir * dt) / s.seconds;
  if (t >= 1) {
    // On up into the next step if still asked, without a stop on the tread.
    if (want > 0 && k + 2 <= last) {
      k++;
      t -= 1;
    } else t = 1;
  } else if (t <= 0) {
    if (want < 0 && k - 1 >= 0) {
      k--;
      t += 1;
    } else t = 0;
  }
  return { y: tread(l, k) + rungGap(l) * stepEase(t), dir };
}
// The stand line's point at height y, and how far a point is from the stand
// line in towards the wall.
export const onLine = (l: LadderLine, y: number) => ({ x: l.x, y, z: l.z });
export const inward = (l: LadderLine, x: number, z: number) =>
  (x - l.x) * l.nx + (z - l.z) * l.nz;
// The step off at the top: up from the top tread to the roof's height on
// the stand line, then in over the edge to stand on the roof. The step on
// from the roof goes back the same way.
export function stepOff(l: LadderLine) {
  const y = l.top + 0.02;
  return [
    onLine(l, y),
    { x: l.x + l.nx * s.landing, y, z: l.z + l.nz * s.landing },
  ];
}
export function stepOn(l: LadderLine) {
  return [onLine(l, l.top + 0.02), onLine(l, tread(l, topRest(l)))];
}
// How far through the step off the top a point is: up from the top tread
// to the roof's height, and in from the stand line to the landing, each 0
// to 1. Both 0 on the top tread.
export function offAt(l: LadderLine, x: number, y: number, z: number) {
  const from = tread(l, topRest(l));
  return {
    rise: Math.min(1, Math.max(0, (y - from) / (l.top - from))),
    ahead: Math.min(1, Math.max(0, inward(l, x, z) / s.landing)),
  };
}
// Metres a tick a ride follows its path towards a point on this ladder:
// slowly over the top, at a step's pace, briskly onto the foot.
export const pathPace = (l: LadderLine, to: { y: number }) =>
  to.y > tread(l, topRest(l)) + 0.01 ||
  Math.abs(to.y - tread(l, topRest(l))) < 0.01
    ? s.offPace
    : s.onPace;
// Where each hand and foot is on a ladder for a climber standing at x, y, z
// on it, in the world: a foot by the point of the rung its ball stands on,
// a hand by the middle of the bar or rail it holds. A limb between rungs
// swings out from the ladder on its way, clear of the rung it passes; one
// on a rung is exactly on it. `hold` is how firmly a hand grips, which
// eases off as the climber steps through the rails onto the roof.
export type Contact = { x: number; y: number; z: number; hold: number };
export function ladderTargets(l: LadderLine, x: number, y: number, z: number) {
  const last = topRest(l),
    high = l.top + s.above - 0.1,
    // To the world from across the ladder (right +), up and in from the
    // stand line towards the wall.
    world = (across: number, up: number, inwards: number): Contact => ({
      x: l.x + l.nz * across + l.nx * inwards,
      y: up,
      z: l.z - l.nx * across + l.nz * inwards,
      hold: 1,
    });
  const swing = (j: number) => Math.sin(Math.PI * (j - Math.floor(j)));
  const foot = (side: number, j: number) => {
    const o = swing(j);
    return world(side * 0.11, tread(l, j) + 0.07 * o, s.out - 0.1 * o);
  };
  // A hand holds the rungs up to the one below the roof, then the rails.
  const hand = (side: number, j: number) => {
    const o = swing(j),
      rail = Math.min(1, Math.max(0, j - (last - 0)));
    return world(
      side * (0.17 + (s.half - 0.17) * rail),
      Math.min(high, rungBar(l, j)) + 0.05 * o,
      s.out - 0.09 * o,
    );
  };
  const { rise, ahead } = offAt(l, x, y, z);
  const at = rungAt(l, y);
  if (rise <= 0 && ahead <= 0 && !(at.k >= last && at.phase)) {
    const r = limbRungs(l, y),
      { a, b } = pairs(at.phase);
    return {
      feet: [foot(-1, r.leftFoot), foot(1, r.rightFoot)],
      hands: [hand(-1, r.leftHand), hand(1, r.rightHand)],
      sway: 0.035 * (Math.sin(Math.PI * a) - Math.sin(Math.PI * b)),
    };
  }
  // Stepping off: the left foot up over the edge onto the roof, the right
  // after it as the body goes in, the hands on the rails until the body is
  // through them.
  const from = tread(l, last),
    lead = smooth(rise * 0.8 + ahead * 0.9),
    trail = smooth((ahead - 0.4) / 0.5),
    over = (side: number, k: number, to: number) => {
      const start = foot(side, last),
        end = world(side * 0.12, l.top, to);
      const t = (a: number, b: number) => a + (b - a) * k;
      return {
        x: t(start.x, end.x),
        y: t(from, l.top) + 0.15 * Math.sin(Math.PI * k),
        z: t(start.z, end.z),
        hold: 1,
      };
    };
  const hold = 1 - smooth((ahead - 0.45) / 0.3);
  const grip = (side: number) => ({
    ...hand(side, last + s.hands),
    hold,
  });
  return {
    feet: [over(-1, lead, s.out + 0.46), over(1, trail, s.landing)],
    hands: [grip(-1), grip(1)],
    sway: 0.03 * Math.sin(Math.PI * lead),
  };
}
