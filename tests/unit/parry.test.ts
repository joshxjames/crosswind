import { afterEach, expect, it } from "vitest";
import { Combat, restoreRange } from "../../src/combat";
import { spawn } from "../../src/controller";
import { Patrol } from "../../src/patrol";
import { clips } from "../../src/clips";
import { PlayerDriver } from "../../src/characterMotion";
import {
  parryLockout,
  parryUpper,
  parryWindow,
  riposteTicks,
  staggerTicks,
} from "../../src/archery";

let combat: Combat;
afterEach(() => {
  combat?.build.clear();
  restoreRange();
});
// The player squares up to one patrol agent, the rest out of the fight.
function duel(index = 0, gap = 1.2) {
  const c = (combat = new Combat());
  c.unsheathe();
  const patrol = (c.patrol = new Patrol(c));
  const agent = patrol.agents[index];
  for (const a of patrol.agents) if (a !== agent) a.target.hp = 0;
  // Facing the agent along +z.
  const p = { ...spawn(), x: agent.pos.x, z: agent.pos.z - gap };
  const names: string[] = [];
  function run(n: number, ...keys: string[]) {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: p.x, y: 1.6, z: p.z - 3 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  }
  // The agent's blow lands `ticks` from now.
  function swing(ticks: number) {
    agent.enter("Attack");
    agent.target.windup = ticks;
    agent.cooldown = 0;
  }
  return { c, p, agent, run, swing, names };
}

it("deflects a guard's blow in the parry window and staggers it", () => {
  const { c, p, agent, run, swing, names } = duel();
  swing(3);
  run(3, "Aim");
  expect(p.health).toBe(100);
  expect(agent.target.stun).toBe(staggerTicks);
  expect(agent.staggered).toBe(staggerTicks);
  expect(agent.target.windup).toBe(0);
  // The riposte opens, the turn-aside plays, sparks and a clang.
  expect(c.riposte).toBe(riposteTicks);
  expect(c.deflected).toBeGreaterThan(0);
  expect(c.sparks.length).toBe(1);
  expect(names).toContain("clang");
  expect(c.feedback).toMatch(/Parried Guard/);
  // About 0.8 seconds later the guard recovers and can act again.
  run(staggerTicks + 1);
  expect(agent.target.stun).toBe(0);
  expect(agent.staggered).toBe(0);
});
it("plays each weapon's parry, its turn-aside and a riposte", () => {
  const { c, run, swing } = duel();
  const driver = new PlayerDriver();
  swing(3);
  run(2, "Aim");
  expect(driver.motion(1 / 60, spawn(), c, 0)).toMatchObject({
    upper: "parrySword",
  });
  for (const name of ["Sword", "Dagger", "Fists"]) {
    expect(clips["parry" + name], name).toBeDefined();
    expect(clips["riposte" + name], name).toBeDefined();
  }
  expect(clips.stagger).toBeDefined();
  run(1, "Aim");
  // After the deflection the clip carries on into the turn-aside.
  const turned = parryUpper(c)!;
  expect(turned.upper).toBe("parrySword");
  expect(turned.scrub).toBeGreaterThanOrEqual(0.45);
  run(1);
  expect(parryUpper(c)!.scrub).toBeGreaterThan(0.45);
  run(1, "Fire");
  expect(c.riposting).toBe(true);
  expect(parryUpper(c)!.upper).toBe("riposteSword");
});
it("gives the next light attack after a parry bonus damage, once", () => {
  // A light attack on a guard held still, without a parry first.
  const plain = duel();
  plain.agent.target.stun = 200;
  plain.run(1, "Fire");
  plain.run(40);
  const normal = 100 - plain.agent.target.hp;
  expect(normal).toBeGreaterThan(0);
  combat.build.clear();

  const { c, agent, run, swing } = duel();
  swing(3);
  run(3, "Aim");
  run(1);
  run(1, "Fire");
  run(40);
  const riposte = 100 - agent.target.hp;
  const note = c.notes.find((n) => n.startsWith("Riposte"));
  expect(note).toBeDefined();
  // The first blow to land is doubled: the rest of the move as usual.
  const bonus = Number(note!.split("-")[1]);
  expect(riposte).toBe(normal + bonus / 2);
  expect(riposte).toBeGreaterThan(normal);
  // The window is spent: the next attack hits as usual.
  expect(c.riposte).toBe(0);
  const before = agent.target.hp;
  run(1, "Fire");
  run(40);
  expect(before - agent.target.hp).toBe(normal);
});
it("lets the riposte window lapse after about 0.6 seconds", () => {
  const { c, agent, run, swing } = duel();
  swing(3);
  run(3, "Aim");
  run(riposteTicks + 2);
  agent.target.stun = 200;
  run(1, "Fire");
  expect(c.riposting).toBe(false);
});
it("blocks a late guard for reduced damage and stamina", () => {
  const { c, p, agent, run, swing, names } = duel();
  swing(20);
  run(20, "Aim");
  expect(c.guard).toBeGreaterThan(parryWindow);
  expect(p.health).toBe(97);
  expect(p.stamina).toBe(88);
  expect(agent.staggered).toBe(0);
  expect(names).toContain("melee.block.steel");
  expect(c.riposte).toBe(0);
});
it("takes the full blow with no guard", () => {
  const { p, run, swing } = duel();
  swing(2);
  run(2);
  expect(p.health).toBe(86);
});
it("locks out the parry briefly after a guard that missed", () => {
  const { c, p, agent, run, swing } = duel();
  // A tap of the guard with nothing to parry.
  run(3, "Aim");
  run(2);
  expect(c.parryLock).toBeGreaterThan(0);
  // Guarding again at once is a plain block from the start.
  swing(3);
  run(3, "Aim");
  expect(c.guard).toBeGreaterThan(parryWindow);
  expect(p.health).toBe(97);
  expect(agent.staggered).toBe(0);
  // Once the lockout has passed a fresh guard parries again.
  run(parryLockout + 2);
  agent.target.stun = agent.staggered = 0;
  swing(3);
  run(3, "Aim");
  expect(p.health).toBe(97);
  expect(agent.staggered).toBe(staggerTicks);
});
it("cannot parry an archer's arrow, only block it", () => {
  const { c, p, agent, run, swing, names } = duel(3, 6);
  expect(agent.role).toBe("Archer");
  swing(3);
  run(3, "Aim");
  expect(c.parrying).toBe(true);
  expect(p.health).toBe(97);
  expect(agent.staggered).toBe(0);
  expect(names).toContain("block");
  expect(names).not.toContain("clang");
});
it("parries a range bot's blow with fists, with a slap not a clang", () => {
  restoreRange();
  const c = (combat = new Combat());
  c.equip(0);
  c.unsheathe();
  const p = { ...spawn(), x: -19, z: -13 };
  const names: string[] = [];
  const run = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: -19, y: 1.2, z: -16 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  };
  run(38);
  run(7, "Aim");
  expect(p.health).toBe(100);
  expect(c.targets[1].stun).toBeGreaterThan(100);
  expect(names).toContain("deflect");
  expect(parryUpper(c)!.upper).toBe("parryFists");
});
