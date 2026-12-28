import { expect, it } from "vitest";
import { Combat } from "../../src/combat";
import { spawn } from "../../src/controller";
import { Patrol, type Agent } from "../../src/patrol";
import { baseClip } from "../../src/animator";
import { lying, victimMotion } from "../../src/takedown";
import { alarmTuning } from "../../src/watch";

// The patrol district with the player far away; `finder` alone is alive
// beside `victim`, facing it from `gap` metres.
function scene(finderAt: number, gap = 5) {
  const c = new Combat(),
    patrol = (c.patrol = new Patrol(c)),
    victim = patrol.agents[0],
    finder = patrol.agents[finderAt];
  for (const a of patrol.agents)
    if (a !== victim && a !== finder) a.target.hp = 0;
  const p = { ...spawn(), x: 200, z: 200 };
  const place = (a: Agent, x: number, z: number, yaw: number) => {
    Object.assign(a.pos, { x, y: 0, z });
    Object.assign(a.target.body, { x, y: 0.91, z });
    a.yaw = yaw;
  };
  place(victim, 0, -9, 0);
  place(finder, 0, -9 - gap, Math.PI);
  const run = (n: number) => {
    for (let i = 0; i < n; i++) c.step(p, new Set(), 0, 0, p);
  };
  run(1);
  return { c, patrol, victim, finder, place, p, run };
}
it("leaves a body where someone is struck down, for good", () => {
  const { c, patrol, victim, run } = scene(2);
  c.damage({ target: victim.target, amount: 1000, source: "melee" });
  const at = { ...victim.pos };
  run(60 * 30);
  expect(patrol.takedowns.bodies.map((b) => b.a)).toEqual([victim]);
  expect(lying(victim)).toBe(true);
  // Down on the ground, not standing about.
  expect(baseClip(victimMotion(victim)!)).toBe("defeat");
  expect(victim.pos).toEqual(at);
});
it("has a guard who finds it raise the alarm, once, for a while", () => {
  const { c, patrol, victim, finder, place, run } = scene(2);
  c.damage({ target: victim.target, amount: 1000, source: "melee" });
  run(12);
  expect(patrol.alarm).toBe(0);
  place(finder, 0, -14, 0);
  run(12);
  expect(c.notes).toContain("Melee found a body");
  expect(c.notes).toContain("The guards are on alert");
  expect(patrol.alarm).toBeGreaterThan(0);
  run(alarmTuning.ticks + 60);
  expect(patrol.alarm).toBe(0);
  // Called in already: another guard who finds it does not start it again.
  const late = patrol.agents[4];
  late.target.hp = late.profile.hp;
  place(late, 0, -13, 0);
  run(12);
  expect(patrol.takedowns.bodies[0].found.has(late)).toBe(true);
  expect(patrol.alarm).toBe(0);
});
it("has a searching guard look both ways, not spin on the spot", () => {
  const { c, victim, finder, place, run } = scene(2);
  c.damage({ target: victim.target, amount: 1000, source: "melee" });
  run(1);
  place(finder, 0, -14, 0);
  const looks: number[] = [];
  for (let i = 0; i < 1200 && finder.state !== "Return"; i++) {
    run(1);
    if (finder.state === "Search") looks.push(finder.yaw - finder.ahead);
  }
  expect(looks.length).toBeGreaterThan(180);
  expect(Math.max(...looks)).toBeCloseTo(1.2, 1);
  expect(Math.min(...looks)).toBeCloseTo(-1.2, 1);
});
it("has a townsperson flee from it", () => {
  const { c, victim, finder, place, run } = scene(1);
  c.damage({ target: victim.target, amount: 1000, source: "melee" });
  run(1);
  place(finder, 0, -13, 0);
  finder.age = 0;
  run(6);
  expect(finder.state).toBe("Retreat");
  expect(c.notes).toContain("A townsperson cries out");
});
it("sees and hears further while on alert, townsfolk aside", () => {
  const { patrol, victim, finder, p } = scene(1);
  Object.assign(p, { x: 0, z: 9 });
  expect(patrol.canSee(victim, p)).toBe(false);
  patrol.raiseAlarm();
  expect(patrol.canSee(victim, p)).toBe(true);
  expect(patrol.keen(finder)).toBe(1);
  patrol.alarm = 0;
  patrol.hear({ x: 0, y: 0, z: 3 }, 10);
  expect(victim.noise).toBeUndefined();
  patrol.raiseAlarm();
  patrol.hear({ x: 0, y: 0, z: 3 }, 10);
  expect(victim.noise).toBeDefined();
});
