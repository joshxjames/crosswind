import { afterEach, beforeEach, expect, it } from "vitest";
import {
  Combat,
  movesets,
  restoreRange,
  weapons,
  type Move,
  type Moveset,
} from "../../src/combat";
import { spawn } from "../../src/controller";
import { clips } from "../../src/clips";
import { Animator, sample } from "../../src/animator";
import { PlayerDriver } from "../../src/characterMotion";
import { index, makeRig, restPose, solve } from "../../src/skeleton";
import { daggerMoves } from "../../src/moves/dagger";
import { fistMoves } from "../../src/moves/fists";

beforeEach(restoreRange);
afterEach(restoreRange);
const rig = makeRig();
const fists = weapons.findIndex((w) => w.name === "Fists"),
  dagger = weapons.findIndex((w) => w.name === "Dagger"),
  sword = weapons.findIndex((w) => w.name === "Sword");
const every = (s: Moveset) =>
  [...s.combo, s.heavy, s.run, s.air].flat().filter(Boolean) as Move[];
const all = [...every(fistMoves), ...every(daggerMoves)];
const limbs = {
  handR: index.RightHand,
  handL: index.LeftHand,
  footR: index.RightFoot,
  footL: index.LeftFoot,
};
// Where a move's striking limb is at a phase of its clip, in the figure's
// own frame: +z ahead, +x to its right side, y up from the feet.
const limb = (m: Move, phase: number) =>
  solve(rig, sample(clips[m.clip], phase, rig, restPose())).at[limbs[m.limb]];

// A round at the training bots with the given weapon in hand, the player
// facing the middle bot from `z`.
function round(slot: number, z = -17) {
  const p = { ...spawn(), x: -19, z };
  const c = new Combat();
  c.bag[slot].owned = true;
  c.equip(slot);
  const run = (n: number, ...buttons: string[]) => {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x: -19, y: 1.2, z: z - 3 });
  };
  // Attack, then wait out the move's recovery: the next is in the window.
  const attack = (button = "Fire") => {
    run(1, button);
    const m = c.move!;
    run(m.recover! - 1);
    return m;
  };
  return { p, c, run, attack, bot: c.targets[1] };
}

it("gives the dagger and fists move sets and leaves the sword its swings", () => {
  expect(movesets.Dagger).toBe(daggerMoves);
  expect(movesets.Fists).toBe(fistMoves);
  for (const m of all) {
    expect(clips[m.clip], m.clip).toBeDefined();
    expect(m.clip).toMatch(/^(dagger|fist)[A-Z]/);
  }
});
it.each([
  [
    "dagger",
    dagger,
    ["daggerStab", "daggerSlash", "daggerBackhand", "daggerGut"],
  ],
  ["fists", fists, ["fistJab", "fistCross", "fistHook", "fistUppercut"]],
])("cycles four distinct %s strikes in a combo", (_, slot, names) => {
  const { c, attack } = round(slot);
  const seen = [1, 2, 3, 4, 5].map(() => attack().clip);
  expect(seen.slice(0, 4)).toEqual(names);
  expect(new Set(seen.slice(0, 4)).size).toBe(4);
  // The combo starts over after the finisher.
  expect(seen[4]).toBe(names[0]);
  expect(c.combo).toBe(1);
});
it("alternates the fists' finisher between an uppercut and a roundhouse", () => {
  const { attack } = round(fists);
  const finishers: string[] = [];
  for (let i = 0; i < 12; i++) {
    const m = attack();
    if (i % 4 === 3) finishers.push(m.clip);
  }
  expect(finishers).toEqual(["fistUppercut", "fistRoundhouse", "fistUppercut"]);
  expect(fistMoves.combo[3]).toContainEqual(
    expect.objectContaining({ limb: "footR" }),
  );
});
it("starts the combo again when the window lapses", () => {
  const { c, run, attack } = round(dagger);
  attack();
  attack();
  run(60);
  expect(attack().clip).toBe("daggerStab");
  expect(c.combo).toBe(1);
});
it.each([
  ["dagger", dagger, ["daggerDouble", "daggerSpin", "daggerDouble"]],
  ["fists", fists, ["fistHaymaker", "fistBackfist", "fistFrontKick"]],
])("alternates the %s heavies", (_, slot, names) => {
  const { c, p, attack } = round(slot);
  const seen = names.map(() => {
    p.stamina = 100;
    return attack("KeyH").clip;
  });
  expect(seen).toEqual(names);
  expect(c.heavy).toBe(true);
  expect(c.combo).toBe(0);
});
it.each([
  ["dagger", dagger, "daggerSlide", "daggerDrop"],
  ["fists", fists, "fistSuperman", "fistHammer"],
])("has the %s attack from a sprint and in the air", (_, slot, dash, air) => {
  const { c, p, run } = round(slot);
  p.state = "Sprint";
  run(1, "Fire");
  expect(c.move?.clip).toBe(dash);
  // A lunge carries the player on along the facing (+z here).
  expect(p.vz).toBeGreaterThan(4);
  expect(c.combo).toBe(0);
  run(40);
  p.state = "Fall";
  p.grounded = false;
  p.vy = 1;
  run(1, "Fire");
  expect(c.move?.clip).toBe(air);
  expect(p.vy).toBeLessThan(-4);
});
it("lands each blow on its hit tick, not before", () => {
  const { c, run, bot } = round(dagger, -12.8);
  run(1, "Fire");
  const stab = c.move!;
  expect(stab.hits[0]).toBeGreaterThan(0);
  run(stab.hits[0] - 1);
  expect(bot.hp).toBe(100);
  run(1);
  expect(bot.hp).toBe(100 - Math.round(weapons[dagger].damage * stab.damage));
});
it("lands both stabs of the lunging double stab", () => {
  const { c, run, bot } = round(dagger, -12.8);
  run(1, "KeyH");
  expect(c.move?.clip).toBe("daggerDouble");
  run(c.move!.ticks);
  expect(bot.hp).toBe(100 - 2 * weapons[dagger].damage);
});
it("drops a pending blow when the player starts to roll or climb", () => {
  const { c, p, run, bot } = round(fists, -12.8);
  run(1, "KeyH");
  p.tr.dive = true;
  run(c.move!.ticks);
  expect(bot.hp).toBe(100);
});
it("marks each blow in its clip and strikes with the limb out in front", () => {
  for (const m of all) {
    const strikes = clips[m.clip].events.filter(([, e]) => e === "strike");
    expect(
      strikes.map(([t]) => t),
      m.clip,
    ).toEqual(m.hits.map((h) => h / m.ticks));
    for (const h of m.hits) {
      expect(h, m.clip).toBeGreaterThan(0);
      expect(h, m.clip).toBeLessThan(m.ticks);
      const at = limb(m, h / m.ticks),
        start = limb(m, 0);
      // Out ahead of the chest, not off to one side.
      expect(at[2], m.clip).toBeGreaterThan(0.25);
      expect(Math.abs(at[0]), m.clip).toBeLessThan(0.55);
      // Driven forward from where the move began.
      expect(at[2] - start[2], m.clip).toBeGreaterThan(m.body ? 0.1 : 0.02);
      if (m.limb.startsWith("foot"))
        expect(at[1], m.clip).toBeGreaterThan(0.45);
      else expect(at[1], m.clip).toBeGreaterThan(0.7);
    }
    // The move recovers no sooner than its last blow.
    expect(m.recover ?? 0, m.clip).toBeGreaterThan(Math.max(...m.hits));
  }
});
it("kicks with the leg: the roundhouse foot is up at the ribs", () => {
  const kick = (fistMoves.combo[3] as Move[])[1];
  expect(kick.body).toBe(true);
  const at = limb(kick, kick.hits[0] / kick.ticks);
  expect(at[1]).toBeGreaterThan(0.5);
});
it("keeps the fists' off hand up by the chin while the other punches", () => {
  const [jab, cross] = fistMoves.combo as Move[];
  const at = (m: Move, bone: number) =>
    solve(rig, sample(clips[m.clip], m.hits[0] / m.ticks, rig, restPose())).at[
      bone
    ];
  expect(at(jab, index.RightHand)[1]).toBeGreaterThan(1.3);
  expect(at(cross, index.LeftHand)[1]).toBeGreaterThan(1.3);
});
it("makes the dagger quicker than the sword, with less reach", () => {
  const combo = daggerMoves.combo.flat();
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const sw = movesets.Sword;
  const swordTicks = sw ? mean(sw.combo.flat().map((m) => m.ticks)) : 12;
  const swordRecover = sw
    ? mean(sw.combo.flat().map((m) => m.recover ?? weapons[sword].interval))
    : weapons[sword].interval;
  expect(mean(combo.map((m) => m.ticks))).toBeLessThan(swordTicks);
  expect(mean(combo.map((m) => m.recover!))).toBeLessThan(swordRecover);
  expect(weapons[dagger].range).toBeLessThan(weapons[sword].range);
});
it.each([
  ["dagger", dagger, daggerMoves],
  ["fists", fists, fistMoves],
])(
  "keeps the %s damage per second within 15% of the old swings",
  (_, slot, set) => {
    const w = weapons[slot];
    const dealt = (m: Move) => m.hits.length * Math.round(w.damage * m.damage);
    // Every way through the combo, its alternatives in turn.
    const ways = Math.max(
      ...set.combo.map((m) => (Array.isArray(m) ? m.length : 1)),
    );
    for (let i = 0; i < ways; i++) {
      const combo = set.combo.map((m) =>
        Array.isArray(m) ? m[i % m.length] : m,
      );
      const rate =
        combo.reduce((a, m) => a + dealt(m), 0) /
        combo.reduce((a, m) => a + m.recover!, 0);
      const old = (w.damage * (1 + 1 + 1.6)) / 3 / w.interval;
      expect(rate / old).toBeGreaterThan(0.85);
      expect(rate / old).toBeLessThan(1.15);
    }
    const old = (2 * w.damage) / Math.round(w.interval * 1.65);
    for (const m of [set.heavy].flat()) {
      expect(dealt(m) / m.recover! / old, m.clip).toBeGreaterThan(0.85);
      expect(dealt(m) / m.recover! / old, m.clip).toBeLessThan(1.15);
    }
  },
);
it("plays the move's clip, stepping the feet only when standing", () => {
  const { c, p, run } = round(fists);
  const d = new PlayerDriver();
  d.motion(1 / 60, p, c, 0);
  run(1, "Fire");
  run(2);
  const m = d.motion(1 / 60, p, c, 0);
  expect(m.upper).toBe("fistJab");
  expect(m.scrub).toBeCloseTo(2 / 10);
  expect(m.legs).toBe(1);
  p.vz = 4;
  expect(d.motion(1 / 60, p, c, 0).legs).toBe(0);
  // A kick owns the legs even on the move.
  c.move = (fistMoves.combo[3] as Move[])[1];
  c.swing = 10;
  expect(d.motion(1 / 60, p, c, 0).legs).toBe(1);
});
it("lifts the kicking foot in the animated figure", () => {
  const kick = (fistMoves.heavy as Move[])[2];
  const a = new Animator(rig);
  const foot = () => solve(rig, a.pose).at[index.RightFoot][1];
  for (let i = 0; i <= kick.hits[0]; i++)
    a.update(1 / 60, {
      state: "Idle",
      speed: 0,
      upper: kick.clip,
      scrub: i / kick.ticks,
      legs: 1,
    });
  expect(foot()).toBeGreaterThan(0.6);
  // Without the legs the base clip keeps the feet on the ground.
  const b = new Animator(rig);
  for (let i = 0; i <= kick.hits[0]; i++)
    b.update(1 / 60, {
      state: "Idle",
      speed: 0,
      upper: kick.clip,
      scrub: i / kick.ticks,
    });
  expect(solve(rig, b.pose).at[index.RightFoot][1]).toBeLessThan(0.15);
});
