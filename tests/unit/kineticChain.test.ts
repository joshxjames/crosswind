import { expect, it } from "vitest";
import { clips, type Clip } from "../../src/clips";
import { guardClips, guardCuts } from "../../src/guardMotions";
import { Animator, sample } from "../../src/animator";
import {
  chainPhase,
  chainPlan,
  chainSample,
  driveHips,
  hitsOf,
  type ChainPlan,
} from "../../src/kineticChain";
import {
  chop,
  cleave,
  overhead,
  slash1,
  slash1b,
  slash2,
  slash3,
} from "../../src/moves/sword";
import {
  conjugate,
  index,
  makeRig,
  multiply,
  restPose,
  solve,
  type Quat,
} from "../../src/skeleton";

const rig = makeRig();
const all: { [name: string]: Clip } = { ...clips, ...guardClips };
const angle = (a: Quat, b: Quat) =>
  2 * Math.acos(Math.min(1, Math.abs(multiply(conjugate(a), b)[3])));
// The chained pose at a phase, the hips driven as the animator drives them.
function chained(plan: ChainPlan, clip: Clip, phase: number) {
  const p = chainSample(plan, clip, phase, rig, restPose(), sample);
  driveHips(p, 0.6, plan.kick);
  return p;
}
// Seconds into the clip each bone turns fastest in the figure's frame,
// through the forward swing into the first blow (once the lead is open),
// and how fast, in degrees a second.
function peaks(name: string, bones: number[]) {
  const clip = all[name],
    plan = chainPlan(clip, sample, rig)!,
    T = clip.seconds,
    hit = hitsOf(clip)[0] * T,
    dt = 1 / 480;
  const best = bones.map(() => ({ v: 0, t: 0 }));
  let last: Quat[] | undefined;
  for (let t = Math.max(plan.rise, hit - 2 * plan.span); t <= hit; t += dt) {
    const turn = solve(rig, chained(plan, clip, t / T)).turn;
    if (last)
      bones.forEach((b, i) => {
        const v = angle(last![b], turn[b]) / dt;
        if (v > best[i].v) best[i] = { v, t };
      });
    last = turn;
  }
  return best.map((b) => b.t);
}
const speeds = (name: string, bones: number[]) => {
  const clip = all[name],
    plan = chainPlan(clip, sample, rig)!,
    T = clip.seconds,
    hit = hitsOf(clip)[0] * T,
    dt = 1 / 480;
  let top = 0;
  let last: Quat | undefined;
  for (let t = plan.rise; t <= hit; t += dt) {
    const q = solve(rig, chained(plan, clip, t / T)).turn[bones[0]];
    if (last) top = Math.max(top, (angle(last, q) / dt) * (180 / Math.PI));
    last = q;
  }
  return top;
};
const swings = [
  "swordSlash1",
  "swordSlash2",
  "swordSlash3",
  "swordChop",
  "swordCleave",
  "swordOverhead",
  "fistCross",
  "fistHaymaker",
  "guardSlash",
  "guardCut",
];

it("turns the segments fastest in order, feet and hips to chest, arm and hand", () => {
  for (const name of swings) {
    const [feet, hips, chest, arm, fore, hand] = peaks(name, [
      index.LeftUpperLeg,
      index.Hips,
      index.Chest,
      index.RightUpperArm,
      index.RightLowerArm,
      index.RightHand,
    ]);
    // Within half a frame.
    const tie = 1 / 120;
    expect(feet, name).toBeLessThanOrEqual(chest + tie);
    // The sword clips' hips turn only as far as the torso does, and the
    // overhead strike's not at all.
    if (speeds(name, [index.Hips]) > 30)
      expect(hips, name).toBeLessThanOrEqual(chest + tie);
    expect(chest, name).toBeLessThanOrEqual(arm + tie);
    expect(arm, name).toBeLessThanOrEqual(fore + tie);
    expect(fore, name).toBeLessThanOrEqual(hand + tie);
    // The chain is spread over a good part of its span, feet to hand.
    const plan = chainPlan(all[name], sample, rig)!;
    expect(hand - feet, name).toBeGreaterThan(0.3 * plan.span);
  }
  // A sword cut is stepped into: the feet lead the hips. The light cuts'
  // chests trail their hips by 30 to 40 ms, the heavy blows' by more.
  for (const name of [
    "swordSlash1",
    "swordSlash2",
    "swordChop",
    "swordCleave",
  ]) {
    const [feet, hips, chest] = peaks(name, [
      index.LeftUpperLeg,
      index.Hips,
      index.Chest,
    ]);
    expect(feet, name).toBeLessThanOrEqual(hips);
    expect(chest - hips, name).toBeGreaterThan(0.03);
    expect(chest - hips, name).toBeLessThan(0.09);
  }
});
it("runs a kick's chain from the hips down the leg to the foot", () => {
  for (const name of ["fistRoundhouse", "fistFrontKick", "swordSideKick"]) {
    const plan = chainPlan(all[name], sample, rig)!;
    expect(plan.kick, name).toBe(index.RightUpperLeg);
    const [hips, thigh, foot] = peaks(name, [
      index.Hips,
      index.RightUpperLeg,
      index.RightFoot,
    ]);
    expect(hips, name).toBeLessThan(foot);
    expect(thigh, name).toBeLessThan(foot);
  }
});
it("leaves the blows on their ticks and the moves' start and end alone", () => {
  for (const name of [...swings, "fistJab", "daggerStab", "daggerDouble"]) {
    const clip = all[name],
      plan = chainPlan(clip, sample, rig)!;
    expect(plan, name).not.toBeNull();
    // Starts and ends in the clip's own pose.
    for (const phase of [0, 1]) {
      const own = sample(clip, phase, rig, restPose()),
        got = chainSample(plan, clip, phase, rig, restPose(), sample);
      got.q.forEach((q, b) =>
        expect(angle(q, own.q[b]), `${name} ${phase} ${b}`).toBeLessThan(1e-6),
      );
    }
    // No joint ever plays backwards.
    for (const g of plan.groups) {
      let before = 0;
      for (let i = 0; i <= 400; i++) {
        const q = chainPhase(plan, clip, i / 400, g.lead);
        expect(q, name).toBeGreaterThanOrEqual(before - 1e-9);
        before = q;
      }
    }
  }
  // In the game the strike fires on the hit tick, as it did.
  for (const m of [slash1, slash1b, slash2, slash3, chop, cleave, overhead]) {
    const a = new Animator(rig);
    let fired = -1;
    for (let tick = 0; tick <= m.ticks; tick++) {
      a.update(1 / 60, {
        state: "Idle",
        speed: 0,
        upper: m.clip,
        scrub: tick / m.ticks,
        legs: 1,
      });
      if (fired < 0 && a.events.includes("strike")) fired = tick;
    }
    expect(fired, m.clip).toBe(m.hits[0]);
    expect(hitsOf(clips[m.clip])).toEqual([m.hits[0] / m.ticks]);
  }
  // The guards' cuts land where they did, at their contact.
  for (const c of guardCuts)
    expect(hitsOf(guardClips[c.clip])).toEqual([c.contact]);
});
it("puts the hand and blade just where the clip has them on each blow", () => {
  for (const m of [slash1, slash2, slash3, chop, cleave, overhead]) {
    const clip = clips[m.clip],
      plan = chainPlan(clip, sample, rig)!,
      phase = m.hits[0] / m.ticks;
    const own = solve(rig, sample(clip, phase, rig, restPose())),
      got = solve(rig, chained(plan, clip, phase));
    const hand = got.at[index.RightHand];
    const off = Math.hypot(
      ...hand.map((v, i) => v - own.at[index.RightHand][i]),
    );
    expect(off, m.clip).toBeLessThan(0.03);
    expect(
      angle(got.turn[index.RightHand], own.turn[index.RightHand]),
      m.clip,
    ).toBeLessThan(0.08);
    expect(hand[2], m.clip).toBeGreaterThan(0.3);
    // Feet still on the ground.
    for (const foot of [index.LeftFoot, index.RightFoot])
      expect(Math.abs(got.at[foot][1] - 0.04), m.clip).toBeLessThan(0.08);
  }
  // Both stabs of the double stab, and each quarter of the spin.
  for (const name of ["daggerDouble", "swordSpin"]) {
    const clip = clips[name],
      plan = chainPlan(clip, sample, rig)!;
    for (const h of plan.hits) {
      const own = sample(clip, h, rig, restPose()),
        got = chainSample(plan, clip, h, rig, restPose(), sample);
      got.q.forEach((q, b) =>
        expect(angle(q, own.q[b]), `${name} ${h} ${b}`).toBeLessThan(1e-3),
      );
    }
  }
});
it("winds the heavy blows up further than the light ones", () => {
  const light = chainPlan(clips.swordSlash1, sample, rig)!,
    heavy = chainPlan(clips.swordOverhead, sample, rig)!;
  expect(heavy.heavy).toBeGreaterThan(0.6);
  expect(light.heavy).toBeLessThan(0.15);
  expect(heavy.span).toBeGreaterThan(light.span * 1.5);
  // Half way into the wind-up the heavy blow is further from its guard
  // than its own clip.
  const clip = clips.swordOverhead,
    phase = heavy.first / 2 / clip.seconds,
    start = sample(clip, 0, rig, restPose());
  const from = (p: ReturnType<typeof restPose>) =>
    angle(p.q[index.RightUpperArm], start.q[index.RightUpperArm]);
  expect(
    from(chainSample(heavy, clip, phase, rig, restPose(), sample)),
  ).toBeGreaterThan(
    from(
      sample(
        clip,
        chainPhase(heavy, clip, phase, heavy.lead[index.RightUpperArm]),
        rig,
        restPose(),
      ),
    ),
  );
});
it("leaves loops, the flying kicks and the plunge alone, and spins undriven", () => {
  for (const name of [
    "idle",
    "run",
    "swordFlyingKick",
    "swordPlunge",
    "takedown",
  ])
    expect(chainPlan(all[name], sample, rig), name).toBeNull();
  expect(chainPlan(clips.swordSpin, sample, rig)!.hipsGroup).toBe(-1);
});
it("turns the gait's hips into a blow struck on the run", () => {
  const run = (upper?: string) => {
    const a = new Animator(rig);
    for (let i = 0; i < 6; i++)
      a.update(1 / 60, {
        state: "Run",
        speed: 5,
        upper,
        scrub: i / 22,
        legs: 0,
      });
    return a.pose.q[index.Hips];
  };
  expect(angle(run("swordSlash1"), run())).toBeGreaterThan(0.02);
});
