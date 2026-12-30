import { describe, expect, it } from "vitest";
import { Animator, baseClip, type Motion } from "../../src/animator";
import {
  Lean,
  cadence,
  leanTuning,
  strideFor,
  strideTuning,
} from "../../src/stride";
import { gaits, legLength, referenceLeg } from "../../src/locomotion";
import {
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Pose,
  type Rig,
} from "../../src/skeleton";

// Step length (metres, reference leg) at ground speed u on a clip's curve.
const step = (clip: string, u: number) => u / cadence(clip, u);

describe("stride warping", () => {
  it("lengthens the step and quickens the cadence as speed rises", () => {
    const walking = [0.8, 1.2, 1.6, 2, 2.55, 3, 3.4];
    const running = [3, 3.5, 4, 4.8, 5.5, 6, 7, 8, 9];
    for (const [clip, speeds] of [
      ["walk", walking],
      ["run", running],
    ] as const)
      for (let i = 1; i < speeds.length; i++) {
        expect(step(clip, speeds[i])).toBeGreaterThan(
          step(clip, speeds[i - 1]),
        );
        expect(cadence(clip, speeds[i])).toBeGreaterThan(
          cadence(clip, speeds[i - 1]),
        );
      }
    // Below about 7 m/s the stride grows faster than the cadence; towards a
    // sprint the cadence grows faster (Dorn et al. 2012).
    const growth = (f: (u: number) => number, a: number, b: number) =>
      Math.log(f(b) / f(a)) / Math.log(b / a);
    const hz = (u: number) => cadence("run", u),
      length = (u: number) => step("run", u);
    expect(growth(length, 3.5, 6)).toBeGreaterThan(growth(hz, 3.5, 6));
    expect(growth(hz, 6.5, 9)).toBeGreaterThan(growth(length, 6.5, 9));
    // The jog and the run share a curve, so the step carries on through
    // the change between them.
    expect(cadence("jog", 4.8)).toBeCloseTo(cadence("run", 4.8), 6);
    // Each clip plays unchanged at its own pace.
    for (const name of [
      "walk",
      "jog",
      "run",
      "sprint",
      "crouchWalk",
    ] as const) {
      const s = strideFor(name, gaits[name].pace);
      expect(s.rate).toBeCloseTo(1, 6);
      expect(s.stretch).toBeCloseTo(1, 6);
    }
    // In the shown range the steps are stretched rather than replayed.
    const slow = strideFor("walk", 1.6),
      fast = strideFor("walk", 3);
    expect(slow.stretch).toBeLessThan(0.85);
    expect(fast.stretch).toBeGreaterThan(1.03);
    expect(slow.stretch).toBeGreaterThanOrEqual(strideTuning.least);
  });

  // Where the heel is on the ground, or would be with the foot rolled on to
  // its ball: still on the ground through a planted step.
  const contact = (rig: Rig, pose: Pose, foot: number) => {
    const s = solve(rig, pose),
      at = s.at[foot],
      k = legLength(rig) / referenceLeg;
    const ankle = solve(rig, restPose()).at[foot][1];
    const [heel, ball] = [-0.07 * k, 0.155 * k].map((z) => {
      const d = rotate(s.turn[foot], [0, -ankle, z]);
      return [at[0] + d[0], at[1] + d[1], at[2] + d[2]];
    });
    return heel[1] <= ball[1] ? heel : [ball[0], ball[1], ball[2] - 0.225 * k];
  };

  it("keeps every planted foot still on the ground at any speed and build", () => {
    const dt = 1 / 60;
    for (const height of [1.62, 1.81, 1.96]) {
      const rig = makeRig(height);
      for (const [state, speed] of [
        ["Walk", 1.0],
        ["Walk", 1.65],
        ["Walk", 3],
        ["Run", 3.2],
        ["Run", 4.4],
        ["Run", 5.2],
        ["Run", 6],
        ["Sprint", 7.5],
        ["Sprint", 9],
        ["Sneak", 1.4],
      ] as const) {
        const animator = new Animator(rig),
          m: Motion = { state, speed };
        for (let i = 0; i < 40; i++) animator.update(dt, m);
        for (const foot of [index.LeftFoot, index.RightFoot]) {
          const path: number[][] = [];
          for (let i = 0; i < 90; i++)
            path.push(contact(rig, animator.update(dt, m), foot));
          const low = Math.min(...path.map((p) => p[1]));
          // Frames with the contact point on the ground on both ends: its
          // forward motion against the body, plus the body's own speed,
          // is how fast the foot slides on the ground.
          const slides: number[] = [];
          for (let i = 1; i < path.length; i++)
            if (Math.max(path[i][1], path[i - 1][1]) < low + 0.006)
              slides.push((path[i][2] - path[i - 1][2]) / dt + speed);
          expect(slides.length).toBeGreaterThan(4);
          // Still on the ground for most of the stance: the middle frame
          // within 1% of the ground speed, and nine in ten within 5% of the ground speed
          // (the last frames lifting into the swing aside).
          const sorted = slides.map(Math.abs).sort((a, b) => a - b);
          expect(
            sorted[Math.floor(sorted.length / 2)],
            `${height} ${state} ${speed}`,
          ).toBeLessThan(0.02 + 0.01 * speed);
          const held = sorted.filter((v) => v < 0.05 * speed + 0.02);
          expect(held.length / sorted.length).toBeGreaterThan(0.85);
          expect(low).toBeGreaterThan(-0.03);
          expect(low).toBeLessThan(0.03);
        }
      }
    }
  });

  it("stretches the stride on the figure as speed rises within a gait", () => {
    const rig = makeRig(),
      dt = 1 / 60;
    // Longest heel-to-heel spread between the feet over a cycle.
    const spread = (state: string, speed: number) => {
      const a = new Animator(rig);
      let most = 0;
      for (let i = 0; i < 120; i++) {
        const s = solve(rig, a.update(dt, { state, speed })).at;
        if (i > 40)
          most = Math.max(
            most,
            Math.abs(s[index.LeftFoot][2] - s[index.RightFoot][2]),
          );
      }
      return most;
    };
    expect(spread("Walk", 3)).toBeGreaterThan(spread("Walk", 1.6) * 1.2);
    expect(spread("Run", 6.4)).toBeGreaterThan(spread("Run", 5) * 1.05);
  });
});

describe("lean into turns", () => {
  const turning = (speed: number, rate: number, seconds = 1.5) => {
    const lean = new Lean(),
      dt = 1 / 60;
    for (let i = 0; i < seconds * 60; i++)
      lean.update(dt, rate * i * dt, speed, true);
    return lean;
  };
  it("banks towards the centre of a turn, more the faster", () => {
    // Turning right (facing increasing) banks right, left banks left.
    expect(turning(6, 1.2).bank).toBeGreaterThan(5);
    expect(turning(6, -1.2).bank).toBeLessThan(-5);
    // Capped: 3 degrees walking, 14 at a sprint.
    expect(Math.abs(turning(1.4, 3).bank)).toBeLessThanOrEqual(
      leanTuning.walkCap + 1e-6,
    );
    const sprint = turning(9, 2).bank;
    expect(sprint).toBeGreaterThan(13);
    expect(sprint).toBeLessThanOrEqual(leanTuning.sprintCap + 1e-6);
    // A gentle curve at a run banks by the physics, less than the cap.
    const gentle = turning(6, 0.3).bank;
    expect(gentle).toBeGreaterThan(5);
    expect(gentle).toBeLessThan(9);
    // Straight on, no bank; a snap of facing is ignored.
    expect(Math.abs(turning(6, 0).bank)).toBeLessThan(1e-6);
    const snap = new Lean();
    snap.update(1 / 60, 0, 6, true);
    snap.update(1 / 60, 2, 6, true);
    expect(Math.abs(snap.bank)).toBeLessThan(1e-6);
  });
  it("leans forward speeding up and back braking, and settles", () => {
    const lean = new Lean(),
      dt = 1 / 60;
    let most = 0;
    for (let i = 0; i < 20; i++) {
      lean.update(dt, 0, Math.min(6, i * 0.7), true);
      most = Math.max(most, lean.pitch);
    }
    expect(most).toBeGreaterThan(3);
    for (let i = 0; i < 60; i++) lean.update(dt, 0, 6, true);
    expect(Math.abs(lean.pitch)).toBeLessThan(0.5);
    let least = 0;
    for (let i = 0; i < 20; i++) {
      lean.update(dt, 0, Math.max(0, 6 - i * 0.7), true);
      least = Math.min(least, lean.pitch);
    }
    expect(least).toBeLessThan(-2.5);
    // Off its feet the lean goes.
    for (let i = 0; i < 60; i++) lean.update(dt, 0, 0, false);
    expect(lean.active).toBe(false);
  });
  it("tips the body over planted feet on the figure", () => {
    const rig = makeRig(),
      dt = 1 / 60,
      straight = new Animator(rig),
      bending = new Animator(rig);
    let a: Pose = straight.pose,
      b: Pose = bending.pose;
    for (let i = 0; i < 90; i++) {
      a = straight.update(dt, { state: "Run", speed: 6 });
      b = bending.update(dt, { state: "Run", speed: 6, facing: 1.1 * i * dt });
    }
    const sa = solve(rig, a).at,
      sb = solve(rig, b).at;
    // The head and chest go right, into the turn.
    expect(sb[index.Chest][0] - sa[index.Chest][0]).toBeGreaterThan(0.08);
    expect(sb[index.Head][0] - sa[index.Head][0]).toBeGreaterThan(0.1);
    // The feet stay where they were.
    for (const foot of [index.LeftFoot, index.RightFoot])
      for (let i = 0; i < 3; i++)
        expect(Math.abs(sb[foot][i] - sa[foot][i])).toBeLessThan(0.005);
  });
});

describe("guards on the player's gaits", () => {
  it("walks and runs a guard on the procedural gaits", () => {
    for (const guard of [true, false]) {
      expect(baseClip({ state: "Walk", speed: 1.6, guard })).toBe("walk");
      expect(baseClip({ state: "Run", speed: 3.4, guard })).toBe("jog");
      expect(baseClip({ state: "Run", speed: 5.6, guard })).toBe("run");
    }
    const a = new Animator(makeRig(1.86, 1.08));
    for (let i = 0; i < 30; i++)
      a.update(1 / 60, { state: "Run", speed: 4.4, guard: true });
    expect(a.label).toBe("jog");
  });
});
