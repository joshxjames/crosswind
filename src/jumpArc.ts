// The jump's timing: a short crouch before take-off (anticipation) and a
// brief float at the top (hang time), for the player (src/controller.ts) and
// for the guards' leaps (src/scaling.ts). Pure numbers, run in the 60 Hz sim.
//
// Hang time: near the top of a jump, while the body moves up or down slower
// than `band`, gravity drops to `hang`, so the figure lingers there. To keep
// the jump as high and as long as it always was (gaps, roofs and ledges were
// laid out for it), the rest of the arc is quicker: a faster take-off with
// stronger gravity going up (`up`) and, above the take-off height, coming
// down (`down`). Below the take-off height gravity is the plain 20 again,
// so a drop off a roof falls as it always did. Each arc was fitted, tick by
// tick, to the old constant-gravity jump of launch speed `was`: over level
// ground and landing 6 m below to 0.9 m above, the airtime is within 2% and
// the top within 2% of before (tests/unit/jumpArc.test.ts).
export const jumpTuning = {
  gravity: 20,
  hang: 12,
  arcs: {
    // An ordinary jump, also the jump out of a slide.
    jump: { was: 8, speed: 9.35, band: 1.4, up: 28, down: 23.5 },
    // The walk key's short, precise jump.
    precise: { was: 6.8, speed: 8.3, band: 1.2, up: 30, down: 22 },
  },
  // Anticipation, in ticks: the knees bend and the hips drop before the
  // feet leave. Standing still it is a visible crouch; walking a quick dip;
  // from a run the crouch is folded into the last stride (no delay at all,
  // see src/jumpPose.ts) so a running jump stays as quick as ever.
  standing: 6,
  walking: 3,
  // Ground speeds, m/s, from which the crouch is a walking one, and none.
  walkFrom: 1.2,
  runFrom: 4.5,
};
export type ArcName = keyof typeof jumpTuning.arcs;
// Ticks of crouch before a jump taken at this ground speed.
export function anticipation(speed: number) {
  const J = jumpTuning;
  return speed >= J.runFrom ? 0 : speed >= J.walkFrom ? J.walking : J.standing;
}
// Gravity this tick, m/s², for a body moving up at `vy` at height `y`, on a
// jump of `arc` that left the ground at `from`; plain gravity off a jump.
export function gravity(
  arc: ArcName | "",
  vy: number,
  y: number,
  from: number,
) {
  const J = jumpTuning;
  if (!arc) return J.gravity;
  const a = J.arcs[arc];
  if (Math.abs(vy) < a.band) return J.hang;
  if (vy > 0) return a.up;
  return y > from ? a.down : J.gravity;
}
// How much of the float at the top the body is in, 0 to 1: 1 at the apex,
// falling to 0 at the edges of the band. For the spread of the arms and legs.
export function apex(arc: ArcName | "", vy: number) {
  if (!arc) return 0;
  const k = 1 - Math.abs(vy) / jumpTuning.arcs[arc].band;
  return k <= 0 ? 0 : k * k * (3 - 2 * k);
}
// Ticks until a body on this arc reaches `floor`, stepping it as the
// controller does; Infinity if it never comes down to it within 10 s.
export function ticksTo(
  arc: ArcName | "",
  vy: number,
  y: number,
  from: number,
  floor: number,
  dt = 1 / 60,
) {
  for (let n = 1; n <= 600; n++) {
    vy -= gravity(arc, vy, y, from) * dt;
    const next = y + vy * dt;
    if (vy <= 0 && next <= floor) return n;
    y = next;
  }
  return Infinity;
}
// The guards' leap up to their first hold, as a 0 to 1 progress through its
// ticks: a crouch of `crouch` ticks at the foot of the wall first, then the
// rise. Up to the hold it decelerates as a jump does into its apex, and the
// last part of it lingers, so the grab looks caught at the top of the jump.
export const leapTuning = { crouch: 6 };
export function leapRise(tick: number, ticks: number) {
  const k = Math.min(1, Math.max(0, tick - leapTuning.crouch) / ticks);
  return { k, rise: 1 - (1 - k) * (1 - k) };
}
