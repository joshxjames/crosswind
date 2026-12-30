import { expect, it } from "vitest";
import { Animator, baseClip, sample } from "../../src/animator";
import { AgentDriver } from "../../src/characterMotion";
import { guardClips, guardCuts } from "../../src/guardMotions";
import { Agent } from "../../src/patrol";
import { index, makeRig, restPose, solve } from "../../src/skeleton";

const rig = makeRig();
const at = (clip: string, phase: number) =>
  solve(rig, sample(guardClips[clip], phase, rig, restPose())).at;

it("keeps a moving guard's feet from sliding or sinking", () => {
  for (const name of ["guardWalk", "guardRun", "guardSprint"]) {
    const clip = guardClips[name],
      n = 56;
    for (const foot of [index.LeftFoot, index.RightFoot]) {
      const path = Array.from({ length: n }, (_, i) => at(name, i / n)[foot]);
      const low = Math.min(...path.map((p) => p[1]));
      expect(low).toBeGreaterThan(-0.02);
      expect(low).toBeLessThan(0.16);
      // While down, the foot goes back as fast as the body goes forward.
      const down = path.flatMap((p, i) => {
        const q = path[(i + 1) % n];
        return Math.max(p[1], q[1]) < low + 0.03
          ? [((p[2] - q[2]) * n) / clip.seconds]
          : [];
      });
      expect(down.length).toBeGreaterThan(3);
      const speed = down.reduce((a, b) => a + b, 0) / down.length;
      expect(Math.abs(speed / clip.pace - 1)).toBeLessThan(0.25);
    }
  }
});
it("has a guard walk and run as everyone does, stand ready and strike with the new moves, and nobody else", () => {
  const run = { state: "Run", speed: 3.4 };
  expect(baseClip(run)).toBe("jog");
  // Guards walk and run on the player's procedural gaits (src/stride.ts).
  expect(baseClip({ ...run, guard: true })).toBe("jog");
  expect(baseClip({ ...run, speed: 6, guard: true })).toBe("run");
  expect(baseClip({ state: "Walk", speed: 1.6, guard: true })).toBe("walk");
  const route = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 5 },
  ];
  const guard = new Agent("Guard", route),
    archer = new Agent("Archer", route),
    driver = new AgentDriver();
  guard.enter("Attack");
  expect(baseClip(driver.motion(1 / 60, guard))).toBe("guardStance");
  // The blow lands exactly as the wind-up runs out, whichever it is.
  const used = new Set<string>();
  for (let blow = 0; blow < 2; blow++) {
    let m = driver.motion(1 / 60, guard);
    for (let w = 30; w >= 0; w--) {
      guard.target.windup = w;
      m = driver.motion(1 / 60, guard);
    }
    const cut = guardCuts.find((c) => c.clip === m.upper)!;
    used.add(m.upper!);
    expect(m.legs).toBe(1);
    expect(m.scrub! - cut.contact).toBeGreaterThanOrEqual(0);
    expect(m.scrub! - cut.contact).toBeLessThan(0.05);
    for (let i = 0; i < 60; i++) m = driver.motion(1 / 60, guard);
    expect(m.upper).toBeUndefined();
  }
  expect(used.size).toBe(2);
  archer.enter("Attack");
  archer.target.windup = 30;
  expect(new AgentDriver().motion(1 / 60, archer).upper).toBe("aim");
});
it("ends a guard's fall lying on the ground", () => {
  const animator = new Animator(rig);
  let pose = animator.pose;
  for (let i = 0; i <= 150; i++)
    pose = animator.update(1 / 60, {
      state: "Fallen",
      speed: 0,
      step: Math.min(1, i / 144),
    });
  const s = solve(rig, pose).at;
  for (const bone of [index.Head, index.Chest, index.Hips]) {
    expect(s[bone][1]).toBeLessThan(0.35);
    expect(s[bone][1]).toBeGreaterThan(0);
  }
});
