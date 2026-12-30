import type { Clip } from "./clips";
import { guardCuts } from "./guardMotions";
import {
  euler,
  index,
  multiply,
  names,
  nlerp,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// The kinetic chain: an attack is driven from the ground up. The step and
// the push off the rear foot come first, the hips turn, the chest follows
// them a beat later, then the upper arm, the forearm and last the hand and
// blade, each segment peaking in turn, following through and settling in
// the same order.
//
// The melee clips are keyed with every joint on the same times, so this
// plays each joint at its own time through the clip instead (warp): a
// joint near the ground runs ahead of the clock over the wind-up and
// brakes to a stop on the blow, the hand hangs back and whips through, and
// every joint is on the clip's own pose on the frame each blow lands, so
// the hit timing and the blade's place on the hit are untouched.
//
// It works on any clip with "strike" events, and on the guards' baked cuts
// (src/guardMotions.ts) from their contact point. The hips are also turned
// ahead of the torso (driveHips), which most clips do not key.

// Each joint's lead as a share of the chain's span: positive runs ahead of
// the clip and negative behind. Feet first, then hips, spine, chest, the
// upper arm and the forearm, and the hand trailing.
const shares: number[] = names.map((name) =>
  name === "Hips"
    ? 0.8
    : name === "Spine"
      ? 0.55
      : name === "Chest" || name === "Neck" || name === "Head"
        ? 0.3
        : name.endsWith("UpperArm")
          ? 0.12
          : name.endsWith("LowerArm")
            ? 0.05
            : name.endsWith("Hand")
              ? -0.15
              : 1,
);
// A kick runs the chain down the kicking leg instead: the planted foot and
// the hips first, then the thigh, the shin and the foot last.
const kickShares = [0.3, 0.1, -0.15];
// The clips the layer leaves alone: the flying kicks, whose take-off the
// motion driver times by hand, the plunge, which lands on touching the
// ground, and the paired takedowns.
const skip = (name: string) =>
  /(Flying|Air)Kick$|Plunge$/.test(name) || name === "takedown";

export type ChainPlan = {
  clip: string;
  // Phases of the blows.
  hits: number[];
  // Seconds the chain spans, feet to hand.
  span: number;
  // Seconds each joint leads by when fully open.
  lead: number[];
  // Joints that share a lead.
  groups: { lead: number; bones: number[] }[];
  // The groups the root's step and sink, and the hips' lead, follow (-1
  // for none).
  rootGroup: number;
  hipsGroup: number;
  // Seconds the lead takes to open from the start.
  rise: number;
  // Seconds into the clip of the first blow.
  first: number;
  // 0 for a quick blow to 1 for the heaviest: a bigger wind-up and step.
  heavy: number;
  // The pose the move starts in, which a heavy wind-up pulls further from.
  start: Pose;
  // Index of the kicking leg's thigh, or -1.
  kick: number;
};
const plans = new Map<string, ChainPlan | null>();
const contact = Object.fromEntries(guardCuts.map((c) => [c.clip, c.contact]));
// The blows of a clip, as phases.
export function hitsOf(clip: Clip): number[] {
  const own = clip.events.filter(([, e]) => e === "strike").map(([t]) => t);
  if (own.length) return own;
  return contact[clip.name] !== undefined ? [contact[clip.name]] : [];
}
const smooth = (x: number) => x * x * (3 - 2 * x);
type SampleFn = (clip: Clip, phase: number, rig: Rig, out: Pose) => Pose;
// The plan for a clip, made once, or null for a clip it leaves alone.
export function chainPlan(
  clip: Clip,
  sampler: SampleFn,
  rig: Rig,
): ChainPlan | null {
  let plan = plans.get(clip.name);
  if (plan !== undefined) return plan;
  const hits = clip.loop || skip(clip.name) ? [] : hitsOf(clip);
  if (!hits.length) {
    plans.set(clip.name, null);
    return null;
  }
  const T = clip.seconds,
    first = hits[0] * T;
  const heavy = Math.min(1, Math.max(0, (first - 0.12) / 0.3));
  // A kick if one foot comes up above the other's knee through the move.
  let kick = -1,
    high = 0.3;
  const s = restPose();
  // A move that turns the body right round, such as the spinning strike,
  // has no turn for the hips to lead.
  let round = false,
    from = 0;
  for (let i = 0; i <= 24; i++) {
    const at = solve(rig, sampler(clip, i / 24, rig, s)).at;
    if (!i) from = torso(s);
    round ||= Math.abs(Math.sin((torso(s) - from) / 2)) > Math.sin(Math.PI / 3);
    for (const [foot, thigh] of [
      [index.LeftFoot, index.LeftUpperLeg],
      [index.RightFoot, index.RightUpperLeg],
    ])
      if (at[foot][1] / rig.scale > high) {
        high = at[foot][1] / rig.scale;
        kick = thigh;
      }
  }
  // The chain's span: 0.4 of the wind-up, at most 0.14 s, so that the
  // lead opens over the first 0.35 of it and has room to brake before the
  // blow. A light sword cut's hips lead its chest by about 30 ms, the
  // chop's by 55 and the overhead strike's by 70. The guards' cuts are
  // motion captured, so already carry most of a real chain: they get a
  // lighter touch, and so do the spins, whose whole body turns so fast that
  // a full lead would wring the shoulders round against the hips.
  const baked = contact[clip.name] !== undefined;
  const span =
    Math.min(0.14, 0.4 * first) * (baked ? 0.45 : 1) * (round ? 0.5 : 1);
  const lead = names.map(
    (_, i) =>
      (kick >= 0 && i >= kick && i <= kick + 2
        ? kickShares[i - kick]
        : shares[i]) * span,
  );
  const groups: ChainPlan["groups"] = [];
  lead.forEach((l, bone) => {
    const g = groups.find((g) => g.lead === l);
    if (g) g.bones.push(bone);
    else groups.push({ lead: l, bones: [bone] });
  });
  const support =
    kick === index.LeftUpperLeg ? index.RightFoot : index.LeftFoot;
  plan = {
    clip: clip.name,
    hits,
    span,
    lead,
    groups,
    rootGroup: groups.findIndex((g) => g.bones.includes(support)),
    hipsGroup: round
      ? -1
      : groups.findIndex((g) => g.bones.includes(index.Hips)),
    rise: 0.35 * first,
    first,
    heavy,
    start: sampler(clip, 0, { ...rig, scale: 1 }, restPose()),
    kick,
  };
  plans.set(clip.name, plan);
  return plan;
}
// Cubic easing from 0 to 1 with the given slopes at its ends.
const hermite = (v: number, p1: number, m0: number, m1: number) =>
  (v * v * v - 2 * v * v + v) * m0 +
  (-2 * v * v * v + 3 * v * v) * p1 +
  (v * v * v - v * v) * m1;
// Seconds into the clip a joint with this lead plays at, at a time t.
//
// A leading joint opens its lead over the start of the wind-up, then
// coming into the first blow brakes to a stop on the blow's own pose,
// over a window 1.6 times its lead, so the ones nearer the ground stop
// sooner and the hand, still moving, comes through last. It sets off again
// from rest after the blow, falling behind by its lead in the follow-
// through, and catches up over the recovery. Between two blows it stops on
// each. A trailing joint (the hand) hangs back over the wind-up and
// catches up, whipping through, just as the blow lands. Every joint is on
// the clip's own pose on each blow, and at the start and end.
function warp(plan: ChainPlan, T: number, t: number, lead: number) {
  if (!lead || t <= 0 || t >= T) return t;
  const hits = plan.hits,
    h0 = hits[0] * T,
    hn = hits[hits.length - 1] * T;
  if (lead < 0) {
    // Hang back, then whip through over the last stretch before a blow.
    const back = -lead,
      whip = 2.5 * back;
    if (t <= h0) {
      const open = smooth(Math.min(1, t / plan.rise));
      return h0 - t < whip
        ? t - back * open * smooth((h0 - t) / whip)
        : t - back * open;
    }
    return t;
  }
  if (t <= h0) {
    const brake = 1.6 * lead;
    if (h0 - t >= brake) return t + lead * smooth(Math.min(1, t / plan.rise));
    const u = (h0 - t) / brake;
    return h0 - hermite(u, brake - lead, 0, brake);
  }
  if (t <= hn) {
    // From rest on one blow, behind and then ahead, to rest on the next.
    for (let i = 1; i < hits.length; i++) {
      const a = hits[i - 1] * T,
        b = hits[i] * T;
      if (t <= b) {
        const gap = b - a,
          v = (t - a) / gap;
        return t - hermite(v, 0, gap, gap);
      }
    }
  }
  // The follow-through: set off from rest, fall behind by the lead, then
  // catch up by the end.
  const after = T - hn,
    lag = Math.min(lead, 0.3 * after),
    start = 1.6 * lag,
    close = 0.45 * after;
  if (t < hn + start) {
    const v = (t - hn) / start;
    return t - hermite(v, lag, start, 0);
  }
  if (T - t < close) return t - lag * smooth((T - t) / close);
  return t - lag;
}
// The phase a joint with this lead plays at, at a phase of the clip.
export function chainPhase(
  plan: ChainPlan,
  clip: Clip,
  phase: number,
  lead: number,
) {
  const T = clip.seconds;
  return Math.min(1, Math.max(0, warp(plan, T, phase * T, lead) / T));
}
const scratch = restPose();
const yawOf = (q: Quat) => {
  const f = rotate(q, [0, 0, 1]);
  return Math.atan2(f[0], f[2]);
};
const torso = (p: Pose) =>
  yawOf(
    multiply(multiply(p.q[index.Hips], p.q[index.Spine]), p.q[index.Chest]),
  );
// The torso's turn about the vertical, against the start, at the hips'
// phase: what driveHips turns the hips by.
export const drive = { yaw: 0 };
// The clip at a phase, each joint at its own place along the chain.
export function chainSample(
  plan: ChainPlan,
  clip: Clip,
  phase: number,
  rig: Rig,
  out: Pose,
  sampler: SampleFn,
) {
  const t = phase * clip.seconds;
  drive.yaw = 0;
  // A heavy blow's wind-up goes further back and its step further than
  // the clip's own, by up to a quarter of the way again from the start,
  // most at the middle of the wind-up and nothing by the blow.
  const big =
    1 +
    0.25 *
      plan.heavy *
      (t < plan.first ? Math.sin((Math.PI * t) / plan.first) ** 2 : 0);
  const s0 = plan.start;
  plan.groups.forEach((g, j) => {
    sampler(clip, chainPhase(plan, clip, phase, g.lead), rig, scratch);
    for (const b of g.bones)
      out.q[b] = big > 1 ? nlerp(s0.q[b], scratch.q[b], big) : scratch.q[b];
    if (j === plan.rootGroup)
      out.root = scratch.root.map(
        (r, i) => s0.root[i] * rig.scale + (r - s0.root[i] * rig.scale) * big,
      ) as Vec;
    if (j === plan.hipsGroup) {
      const yaw = torso(scratch) - torso(s0);
      drive.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    }
  });
  return out;
}
// The hips turn into the blow ahead of the torso, by the given share of
// the turn the torso makes by the hips' phase: the spine turns back by as
// much, so the shoulders stay where the clip puts them, and so do the
// thighs, so the feet stay planted. A kicking thigh goes round with the
// hips.
export function driveHips(pose: Pose, amount: number, kick = -1) {
  if (!amount || !drive.yaw) return;
  const deg = (drive.yaw * 180 * amount) / Math.PI;
  const turn = euler(0, deg),
    back = euler(0, -deg);
  pose.q[index.Hips] = multiply(turn, pose.q[index.Hips]);
  pose.q[index.Spine] = multiply(back, pose.q[index.Spine]);
  for (const thigh of [index.LeftUpperLeg, index.RightUpperLeg])
    if (thigh !== kick) pose.q[thigh] = multiply(back, pose.q[thigh]);
}
