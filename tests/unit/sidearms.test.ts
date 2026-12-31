import { expect, it } from "vitest";
import {
  drawing,
  handToBelt,
  Sidearm,
  sidearmTuning,
  worn,
} from "../../src/sidearms";
import { index, makeRig, restPose, rotate, solve } from "../../src/skeleton";
import { AgentDriver } from "../../src/characterMotion";
import { Agent } from "../../src/patrol";
import { clips } from "../../src/clips";

const run = (s: Sidearm, seconds: number, fighting: boolean, hit = false) => {
  for (let t = 0; t < seconds; t += 1 / 60) s.step(1 / 60, fighting, hit);
};
it("carries the baton until a fight, and takes it up again after", () => {
  const s = new Sidearm();
  run(s, 5, false);
  expect([s.baton, s.sword]).toEqual(["hand", 0]);
  run(s, sidearmTuning.draw + 0.05, true);
  expect([s.baton, s.sword]).toEqual(["belt", 1]);
  // Not the moment it is over: it stays drawn a while.
  run(s, sidearmTuning.wary - 0.2, false);
  expect(s.sword).toBe(1);
  run(s, 0.3 + sidearmTuning.draw, false);
  expect([s.baton, s.sword]).toEqual(["hand", 0]);
});
it("never holds both, and has the sword out before a blow lands", () => {
  const s = new Sidearm();
  let ticks = 0;
  // A blow winds up for 30 ticks (src/patrol.ts).
  while (s.sword < 1 && ticks < 200) {
    s.step(1 / 60, true, true);
    ticks++;
    if (s.sword > 0) expect(s.baton).toBe("belt");
  }
  expect(ticks).toBeLessThan(28);
});
it("puts the hand to the hilt as the sword leaves the scabbard", () => {
  const rig = makeRig(),
    s = new Sidearm();
  while (s.pos < sidearmTuning.drawn) s.step(1 / 60, true);
  const pose = restPose();
  handToBelt(rig, pose, s);
  const { at, turn } = solve(rig, pose),
    hilt = rotate(turn[index.Hips], worn.sword.at).map(
      (v, i) => v + at[index.Hips][i],
    ),
    hand = at[index.RightHand];
  expect(Math.hypot(...hilt.map((v, i) => v - hand[i]))).toBeLessThan(0.16);
  // Drawn from where it hung: the first of the draw is the scabbard's place.
  const d = drawing(rig, pose, 0),
    from = rotate(turn[index.RightHand], d.at).map((v, i) => v + hand[i]);
  hilt.forEach((v, i) => expect(from[i]).toBeCloseTo(v, 4));
});
it("cuffs townsfolk with the baton and not with a sword stroke", () => {
  const a = new Agent("Watchman", [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 5 },
    ]),
    d = new AgentDriver();
  a.state = "Harass";
  a.target.windup = 20;
  expect(d.motion(1 / 60, a).upper).toBe("batonBlow");
  a.target.windup = 0;
  expect(d.motion(1 / 60, a).upper).toBe("batonBlow");
  expect(clips.batonBlow).toBeDefined();
});
