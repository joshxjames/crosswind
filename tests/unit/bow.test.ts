import { afterEach, beforeEach, expect, it } from "vitest";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { clips } from "../../src/clips";
import { PlayerDriver } from "../../src/characterMotion";
import { index, makeRig, solve } from "../../src/skeleton";
import { stringFingers } from "../../src/bowForm";
import { aimedPose } from "./bowGeometry";
import {
  bash,
  bowString,
  bowUpper,
  fullDraw,
  snapTicks,
  trembleAfter,
} from "../../src/archery";

beforeEach(restoreRange);
afterEach(restoreRange);
// At the range with the bow, an arrow nocked and a quiver of spares,
// facing the middle bot along +z.
function range(z = -17) {
  const p = { ...spawn(), x: -19, z };
  const c = new Combat();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  c.unsheathe();
  const names: string[] = [];
  function run(n: number, ...keys: string[]) {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: -19, y: 1.2, z: z - 3 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  }
  return { p, c, run, names, bot: c.targets[1] };
}

it("looses a quick, weaker snap shot on a tap", () => {
  const { c, run, bot } = range();
  run(1, "Fire");
  // Pressed, the string is taken; let go, the arrow goes.
  expect(c.arrows.length).toBe(0);
  expect(c.pulling).toBe(true);
  run(1);
  expect(c.arrows.length).toBe(1);
  const a = c.arrows[0];
  expect(a.damage).toBe(55);
  expect(Math.hypot(a.velocity.x, a.velocity.y, a.velocity.z)).toBeCloseTo(26);
  expect(a.remaining).toBeCloseTo(42);
  expect(c.loose).toBe("bowQuickShot");
  run(15);
  expect(bot.hp).toBe(45);
});
it("looses the same snap shot however long a click spans", () => {
  // A click held over a frame or two of ticks is still a snap shot.
  for (const ticks of [1, 3, snapTicks]) {
    const { c, run } = range();
    run(ticks, "Fire");
    run(1);
    expect(c.arrows[0].damage).toBe(55);
  }
});
it("still looses a tap made while the next arrow is nocking", () => {
  const { c, run } = range();
  const before = c.pack.count(ids.arrows);
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  // Straight after the shot the bow is still recovering and nocking.
  run(2);
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  run(60);
  // Only once.
  run(120);
  expect(before - c.pack.count(ids.arrows)).toBe(2);
});
it("hits harder, faster and further from a full draw, capped", () => {
  const { c, run, bot, names } = range();
  run(fullDraw * 3, "Aim");
  expect(names.filter((n) => n === "draw").length).toBe(1);
  run(1, "Aim", "Fire");
  const a = c.arrows[0];
  expect(a.damage).toBe(88);
  expect(Math.hypot(a.velocity.x, a.velocity.y, a.velocity.z)).toBeCloseTo(40);
  expect(a.remaining).toBeCloseTo(42 * 1.45);
  // Built pieces take no more from it than from a snap shot.
  expect(a.wall).toBe(55);
  expect(c.loose).toBe("bowRelease");
  expect(c.draw).toBe(0);
  run(15);
  expect(bot.hp).toBe(12);
});
it("scales a partial draw between the two", () => {
  const { c, run } = range();
  run(Math.round(fullDraw / 2) - 1, "Aim");
  run(1, "Aim", "Fire");
  expect(c.arrows[0].damage).toBeGreaterThan(55);
  expect(c.arrows[0].damage).toBeLessThan(88);
});
it("draws while attack is held and looses once, on letting go", () => {
  const { p, c, run, bot, names } = range();
  const d = new PlayerDriver();
  const upper = () => d.motion(1 / 60, p, c, 0);
  run(1, "Fire");
  run(10, "Fire");
  expect(c.draw).toBe(10);
  expect(upper()).toMatchObject({ upper: "bowDraw" });
  expect(upper().scrub).toBeCloseTo(10 / fullDraw);
  run(fullDraw, "Fire");
  expect(upper().upper).toBe("bowHold");
  run(trembleAfter, "Fire");
  expect(upper().upper).toBe("bowTremble");
  // Held all this time, nothing has been loosed.
  expect(c.arrows.length).toBe(0);
  expect(c.ammo.loaded).toBe(1);
  expect(names.filter((n) => n === "draw").length).toBe(1);
  run(1);
  expect(c.arrows.length).toBe(1);
  expect(c.arrows[0].damage).toBe(88);
  expect(c.loose).toBe("bowRelease");
  expect([c.draw, c.pulling]).toEqual([0, false]);
  run(15);
  expect(bot.hp).toBe(12);
  // Nothing more goes without another press.
  run(120);
  expect(c.ammo.loaded).toBe(1);
  expect(names.filter((n) => n === "bow").length).toBe(1);
});
it("reaches a full draw on attack after the same ticks as on right mouse", () => {
  const { c, run } = range();
  run(1, "Fire");
  run(fullDraw, "Fire");
  run(1);
  expect(c.arrows[0].damage).toBe(88);
});
it("does not fire again while attack stays held, and waits on the nock", () => {
  const { c, run, names } = range();
  const shots = () => names.filter((n) => n === "bow").length;
  run(1, "Fire");
  run(1);
  expect(shots()).toBe(1);
  // Pressed again at once and held: the next arrow is nocked, then drawn.
  run(c.cooldown + 1, "Fire");
  expect(shots()).toBe(1);
  expect(c.pulling).toBe(true);
  expect(c.ammo.loaded).toBe(1);
  expect(c.draw).toBeGreaterThan(0);
  run(200, "Fire");
  expect(shots()).toBe(1);
  run(1);
  expect(shots()).toBe(2);
  expect(c.ammo.loaded).toBe(0);
});
it("drops the draw on a weapon switch, the pack and a roll", () => {
  const { p, c, run } = range();
  run(20, "Fire");
  run(1, "Fire", "Digit1");
  expect([c.draw, c.pulling]).toEqual([0, false]);
  run(1, "Digit4");
  run(1);
  expect(c.arrows.length).toBe(0);
  // The pack opens: the button is forgotten and nothing is loosed.
  run(20, "Fire");
  c.previous.clear();
  run(1);
  expect(c.arrows.length).toBe(0);
  expect([c.draw, c.pulling]).toEqual([0, false]);
  // Rolling lets go of the string.
  run(20, "Fire");
  p.tr.action = "Roll";
  run(1, "Fire");
  p.tr.action = "";
  expect([c.draw, c.pulling]).toEqual([0, false]);
  run(1);
  expect(c.arrows.length).toBe(0);
  expect(c.ammo.loaded).toBe(1);
});
it("bashes an enemy close in front instead of shooting, when not aiming", () => {
  const { p, c, run, bot, names } = range(-12.8);
  bot.windup = 10;
  run(1, "Fire");
  expect(c.arrows.length).toBe(0);
  expect(c.ammo.loaded).toBe(1);
  expect(bot.hp).toBe(100 - bash.damage);
  // Its attack is cut short and it reels for a moment.
  expect(bot.windup).toBe(0);
  expect(bot.stun).toBeGreaterThanOrEqual(bash.stun - 1);
  expect(p.stamina).toBe(100 - bash.stamina);
  expect(c.bash).toBe(bash.ticks);
  expect(names).toContain("bash");
  expect(bowUpper(c)).toMatchObject({ upper: "bowBash", scrub: 0 });
  // Aiming at the same range shoots instead.
  run(bash.cooldown);
  run(1, "Aim", "Fire");
  expect(c.arrows.length).toBe(1);
});
it("bashes even while the next arrow is being nocked", () => {
  const { c, run, bot } = range(-12.8);
  run(1, "Aim", "Fire");
  run(40);
  expect(c.ammo.loaded).toBe(1);
  // Fire again at once: still nocking the next arrow after this shot.
  bot.hp = 100;
  run(1, "Aim", "Fire");
  run(1);
  expect(c.reload).toBeGreaterThan(0);
  c.cooldown = 0;
  run(1, "Fire");
  expect(bot.hp).toBe(100 - bash.damage);
});
it("plays nock, draw, hold, tremble, release and nock again in order", () => {
  const { p, c, run } = range();
  const d = new PlayerDriver();
  const upper = () => d.motion(1 / 60, p, c, 0);
  // Ready with an arrow on the string, not drawn.
  expect(upper().upper).toBe("aim");
  expect(bowString(c)).toEqual({ arrow: true, pull: 0 });
  run(10, "Aim");
  const drawing = upper();
  expect(drawing.upper).toBe("bowDraw");
  expect(drawing.scrub).toBeCloseTo(10 / fullDraw);
  expect(bowString(c).pull).toBeCloseTo(10 / fullDraw);
  run(fullDraw, "Aim");
  expect(upper().upper).toBe("bowHold");
  expect(bowString(c)).toEqual({ arrow: true, pull: 1 });
  run(trembleAfter, "Aim");
  expect(upper().upper).toBe("bowTremble");
  run(1, "Aim", "Fire");
  expect(upper()).toMatchObject({ upper: "bowRelease", scrub: 0 });
  // The arrow has left the string.
  expect(bowString(c).arrow).toBe(false);
  run(c.recoil);
  const nock = upper();
  expect(nock.upper).toBe("bowNock");
  expect(bowString(c).arrow).toBe(false);
  run(c.reload - 1, "Aim");
  expect(upper().upper).toBe("bowNock");
  // Nocked: with right mouse still held the draw starts again.
  run(2, "Aim");
  expect(upper().upper).toBe("bowDraw");
  expect(bowString(c).arrow).toBe(true);
});
it("shoots on the run and in the air with their own upper-body clips", () => {
  const { p, c, run } = range();
  p.vx = 0;
  p.vz = 4;
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  expect(c.loose).toBe("bowRunShot");
  run(60);
  p.vz = 0;
  p.grounded = false;
  run(1, "Aim", "Fire");
  expect(c.arrows.length).toBeGreaterThanOrEqual(1);
  expect(c.loose).toBe("bowAirShot");
  for (const name of [
    "bowDraw",
    "bowHold",
    "bowTremble",
    "bowRelease",
    "bowQuickShot",
    "bowRunShot",
    "bowAirShot",
    "bowNock",
    "bowBash",
  ])
    expect(clips[name], name).toBeDefined();
});
it("draws the string hand back to the jaw and flings it back on release", () => {
  const rig = makeRig();
  // As the game poses it: the animator, then the archer's form with the
  // arrow on the string for the draw.
  const at = (clip: string, phase: number, pull = -1) => {
    const s = solve(rig, aimedPose(rig, clip, phase, 0, pull));
    return {
      left: s.at[index.LeftHand],
      fingers: stringFingers(rig, s),
      right: s.at[index.RightHand],
      head: s.at[index.Head],
    };
  };
  const ready = at("bowDraw", 0, 0),
    full = at("bowDraw", 1, 1),
    loose = at("bowRelease", 0.15);
  // Ready: both hands out in front at the bow.
  expect(ready.left[2]).toBeGreaterThan(0.35);
  // Full draw: the string fingers at the jaw, the bow arm still out front.
  const jaw = Math.hypot(
    full.fingers[0] - full.head[0],
    full.fingers[1] - full.head[1],
    full.fingers[2] - full.head[2],
  );
  expect(jaw).toBeLessThan(0.2);
  expect(full.right[2]).toBeGreaterThan(0.35);
  // The release: the string hand flies back and out past the ear.
  expect(loose.left[0]).toBeLessThan(full.left[0] - 0.2);
  expect(loose.right[2]).toBeGreaterThan(0.35);
  // Nocking reaches over the shoulder to the quiver on the back.
  const quiver = at("bowNock", 0.3);
  expect(quiver.left[1]).toBeGreaterThan(quiver.head[1]);
  expect(quiver.left[2]).toBeLessThan(0);
});
