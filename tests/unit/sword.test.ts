import { afterEach, beforeEach, expect, it } from "vitest";
import {
  Combat,
  movesets,
  restoreRange,
  weapons,
  type Move,
} from "../../src/combat";
import { move, spawn } from "../../src/controller";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";
import { PlayerDriver } from "../../src/characterMotion";
import {
  euler,
  index,
  makeRig,
  multiply,
  restPose,
  rotate,
  solve,
  type Vec,
} from "../../src/skeleton";
import {
  chop,
  cleave,
  flyingKick,
  overhead,
  plunge,
  slash1,
  slash1b,
  slash2,
  slash3,
  swordMoves,
} from "../../src/moves/sword";
import { flyingRise } from "../../src/moves/kicks";

beforeEach(restoreRange);
afterEach(restoreRange);
const rig = makeRig();
const sword = weapons.findIndex((w) => w.name === "Sword");
const power = weapons[sword].damage;
const all = [slash1, slash1b, slash2, slash3, chop, cleave, overhead, plunge];

// The sword in the figure's own frame (+z ahead, +x right) at a phase of a
// clip: the hand, and the blade's tip. The blade runs along the hand's +Z,
// tilted 38 degrees in the fist, 1.15 m from the grip.
function blade(m: Move, phase: number) {
  const s = solve(rig, sample(clips[m.clip], phase, rig, restPose()));
  const turn = s.turn[index.RightHand],
    hand = s.at[index.RightHand];
  const dir = rotate(multiply(turn, euler(38)), [0, 0, 1]);
  const tip = hand.map((h, i) => h + dir[i] * 1.15) as Vec;
  return { hand, tip };
}
// A round at the training bots, sword in hand, facing the middle bot.
function round(z = -13.6) {
  const p = { ...spawn(), x: -19, z };
  const c = new Combat();
  c.equip(sword);
  c.unsheathe();
  const run = (n: number, ...buttons: string[]) => {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x: -19, y: 1.2, z: z - 3 });
  };
  const attack = (button = "Fire") => {
    p.stamina = 100;
    run(1, button);
    const m = c.move!;
    run(m.recover! - 1);
    return m;
  };
  return { p, c, run, attack, bot: c.targets[1] };
}

it("gives the sword its own move set", () => {
  expect(movesets.Sword).toBe(swordMoves);
  for (const m of [...all, ...[swordMoves.link].flat(), flyingKick]) {
    expect(clips[m!.clip], m!.clip).toBeDefined();
    expect(m!.clip).toMatch(/^sword[A-Z]/);
  }
});
it("cycles a combo of four distinct swings, alternating the opener", () => {
  const { c, attack } = round(-17);
  const seen = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => attack().clip);
  expect(seen.slice(0, 4)).toEqual([
    "swordSlash1",
    "swordSlash2",
    "swordSlash3",
    "swordChop",
  ]);
  expect(new Set(seen.slice(0, 4)).size).toBe(4);
  // The next combo opens with the rising cut, the one after with the first.
  expect(seen.slice(4, 8)).toEqual([
    "swordSlash1b",
    "swordSlash2",
    "swordSlash3",
    "swordChop",
  ]);
  expect(seen[8]).toBe("swordSlash1");
  expect(c.combo).toBe(1);
});
it("lands each blow inside the strike, with the sword sweeping in front", () => {
  for (const m of all) {
    const h = m.hits[0],
      phase = h / m.ticks;
    expect(clips[m.clip].events, m.clip).toEqual([[phase, "strike"]]);
    // After a wind-up and before the follow-through.
    expect(h, m.clip).toBeGreaterThanOrEqual(m.ticks * 0.25);
    expect(h, m.clip).toBeLessThanOrEqual(m.ticks * 0.6);
    expect(m.recover!, m.clip).toBeGreaterThan(h);
    const at = blade(m, phase),
      start = blade(m, 0);
    // The sword hand is out in front of the body, not off to one side.
    expect(at.hand[2], m.clip).toBeGreaterThan(0.3);
    expect(Math.abs(at.hand[0]), m.clip).toBeLessThan(0.4);
    expect(at.hand[1], m.clip).toBeGreaterThan(0.7);
    // The blade reaches well out in front, through the target's space.
    expect(at.tip[2], m.clip).toBeGreaterThan(m.plunge ? 0.5 : 0.75);
    expect(Math.abs(at.tip[0]), m.clip).toBeLessThan(0.6);
    // The hand has moved forward from the guard.
    expect(at.hand[2] - start.hand[2], m.clip).toBeGreaterThan(0.02);
    // And the blade is moving fast through the hit frame.
    if (!m.plunge) {
      const before = blade(m, (h - 2) / m.ticks).tip,
        after = blade(m, (h + 2) / m.ticks).tip;
      const travel = Math.hypot(...before.map((v, i) => v - after[i]));
      expect(travel, m.clip).toBeGreaterThan(0.4);
    }
  }
});
it("winds up the finisher overhead and hits harder and further with it", () => {
  const top = blade(chop, 0.4);
  expect(top.hand[1]).toBeGreaterThan(1.8);
  expect(top.tip[2]).toBeLessThan(0);
  expect(chop.damage).toBeGreaterThan(slash3.damage);
  expect(chop.reach!).toBeGreaterThan(1);
  expect(chop.hits[0]).toBeGreaterThan(slash1.hits[0]);
  // Out of the sword's plain range of the bot's face, inside the chop's.
  const q = round(-11.5 - 0.36 - weapons[sword].range - 0.2);
  for (let i = 0; i < 3; i++) q.attack();
  expect(q.bot.hp).toBe(100);
  q.run(1, "Fire");
  expect(q.c.move?.clip).toBe("swordChop");
  q.run(chop.hits[0] - 1);
  expect(q.bot.hp).toBe(100);
  q.run(1);
  expect(q.bot.hp).toBe(100 - Math.round(power * chop.damage));
});
it("swings the cleave two-handed in the combo and lands it late", () => {
  const { c, run, bot, attack } = round();
  attack();
  bot.hp = 100;
  run(1, "KeyH");
  expect(c.move).toBe(cleave);
  expect(c.heavy).toBe(true);
  run(cleave.hits[0] - 1);
  expect(bot.hp).toBe(100);
  run(1);
  expect(bot.hp).toBe(100 - 2 * power);
  // Both hands on the grip at the top of the swing and at the blow.
  for (const phase of [0.45, cleave.hits[0] / cleave.ticks]) {
    const s = solve(rig, sample(clips.swordCleave, phase, rig, restPose()));
    const gap = Math.hypot(
      ...s.at[index.LeftHand].map((v, i) => v - s.at[index.RightHand][i]),
    );
    expect(gap).toBeLessThan(0.2);
  }
});
it("flying-kicks forward from a sprint", () => {
  const p = { ...spawn(), z: -40 },
    c = new Combat();
  const keys = new Set(["KeyW", "ShiftLeft"]);
  for (let i = 0; i < 40; i++) {
    move(p, keys, 0, false);
    c.step(p, keys, 0, 0, p);
  }
  expect(p.state).toBe("Sprint");
  const before = p.vz;
  move(p, keys, 0, false);
  c.step(p, new Set([...keys, "Fire"]), 0, 0, p);
  expect(c.move).toBe(flyingKick);
  // No sudden burst across the ground: the stride plants, then one push off.
  expect(p.vz).toBeCloseTo(before, 5);
  for (let i = 0; i < flyingRise; i++) {
    move(p, keys, 0, false);
    c.step(p, keys, 0, 0, p);
  }
  expect(p.vz).toBeGreaterThan(before + 1);
  expect(p.grounded).toBe(false);
  // Let go of the keys: the leap still carries the player on further than
  // a sprinter coming to a stop.
  const stop = { ...p, vz: before, tr: { ...p.tr } };
  const from = p.z;
  for (let i = 0; i < 30; i++) {
    move(p, new Set(), 0, false);
    c.step(p, new Set(), 0, 0, p);
    move(stop, new Set(), 0, false);
  }
  expect(p.z - from).toBeGreaterThan(stop.z - from + 0.3);
  // The kick owns the legs even on the move, in the air.
  Object.assign(p, { grounded: false, vy: 1 });
  c.move = flyingKick;
  c.swing = 10;
  c.touchdown = -1;
  const m = new PlayerDriver().motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("swordFlyingKick");
  expect(m.legs).toBe(1);
});
it("plunges from the air and strikes on touching down", () => {
  const { c, p, run, bot } = round();
  p.grounded = false;
  p.state = "Fall";
  p.vy = 1;
  p.vx = 6;
  // Moving this fast it takes crouch held to choose the plunge.
  run(1, "Fire", "KeyC");
  expect(c.move).toBe(plunge);
  expect(p.vy).toBeLessThan(-8);
  // Shedding the speed across over a few ticks, not at once, to fall all
  // but straight down: no landing roll.
  expect(Math.hypot(p.vx, p.vz)).toBeGreaterThan(3);
  let was = Math.hypot(p.vx, p.vz);
  for (let i = 0; i < 6; i++) {
    run(1);
    const v = Math.hypot(p.vx, p.vz);
    expect(was - v).toBeLessThan(2);
    was = v;
  }
  expect(Math.hypot(p.vx, p.vz)).toBeLessThanOrEqual(1.5);
  // Held short of the blow however long the fall.
  run(60);
  expect(c.swing).toBeGreaterThan(0);
  expect(bot.hp).toBe(100);
  expect(new PlayerDriver().motion(1 / 60, p, c, 0).scrub).toBeLessThan(
    plunge.hits[0] / plunge.ticks,
  );
  // Touching down lands the blow at once and takes the landing.
  p.grounded = true;
  p.tr.action = "Land";
  p.tr.frames = 4;
  c.cues = [];
  run(1);
  expect(bot.hp).toBe(100 - Math.round(power * plunge.damage));
  expect(c.cues.map((q) => q.name)).toContain("slam");
  expect(p.tr.action).toBe("");
  expect(c.swing).toBeGreaterThan(0);
});
it("keeps the sword's damage per second within 15% of the old swings", () => {
  const dealt = (m: Move) => m.hits.length * Math.round(power * m.damage);
  const interval = weapons[sword].interval;
  const old = (power * (1 + 1 + 1.6)) / 3 / interval;
  for (const opener of [slash1, slash1b]) {
    const combo = [opener, slash2, slash3, chop];
    const rate =
      combo.reduce((a, m) => a + dealt(m), 0) /
      combo.reduce((a, m) => a + m.recover!, 0);
    expect(rate / old).toBeGreaterThan(0.85);
    expect(rate / old).toBeLessThan(1.15);
  }
  const heavy = (2 * power) / Math.round(interval * 1.65);
  expect(dealt(cleave) / cleave.recover! / heavy).toBeCloseTo(1, 1);
});
it("plays the sword's clips with the feet stepping when standing", () => {
  const { c, p, run } = round(-17);
  const d = new PlayerDriver();
  run(1, "Fire");
  run(3);
  const m = d.motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("swordSlash1");
  expect(m.scrub).toBeCloseTo(3 / slash1.ticks);
  expect(m.legs).toBe(1);
  // Feet on the ground through the strike, the front one stepping in.
  const at = (phase: number) =>
    solve(rig, sample(clips.swordSlash1, phase, rig, restPose())).at;
  const guard = at(0),
    hit = at(slash1.hits[0] / slash1.ticks);
  expect(hit[index.LeftFoot][2]).toBeGreaterThan(guard[index.LeftFoot][2]);
  for (const foot of [index.LeftFoot, index.RightFoot])
    expect(Math.abs(hit[foot][1] - 0.04)).toBeLessThan(0.06);
});
