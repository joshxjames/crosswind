import { it, expect, beforeEach, afterEach } from "vitest";
import { Combat, crates, restoreRange } from "../../src/combat";
import { spawn } from "../../src/controller";
import { solids } from "../../src/world";
beforeEach(restoreRange);
afterEach(restoreRange);
function round(z = -17, x = -19) {
  const p = { ...spawn(), x, z };
  const c = new Combat();
  function run(n: number, ...buttons: string[]) {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x, y: 1.2, z: z - 3 });
  }
  return { p, c, run, bot: c.targets[1] };
}
it("requires pickups and preserves ammunition across switches", () => {
  const { p, c, run } = round();
  run(1, "Digit6");
  expect(c.slot).toBe(1);
  p.x = -17;
  run(1, "KeyG");
  expect(c.slot).toBe(5);
  run(13, "Fire");
  expect(c.ammo.loaded).toBe(21);
  run(1, "Digit2");
  run(1, "Digit6");
  expect(c.ammo.loaded).toBe(21);
});
it("checks hitscan cooldown, defeat and magazine conservation", () => {
  const { c, run, bot } = round();
  run(1, "Digit5", "Fire");
  run(1);
  run(1, "Fire");
  expect(bot.hp).toBe(65);
  for (let i = 0; i < 2; i++) {
    run(20);
    run(1, "Fire");
  }
  expect(c.kills).toBe(1);
  expect(solids.includes(bot.body)).toBe(false);
  run(1, "KeyT");
  run(65);
  expect(c.ammo.loaded).toBe(5);
  run(1);
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([8, 29]);
});
it("moves arrows over time, applies damage and nocks the next one", () => {
  const { c, run, bot } = round();
  run(1, "KeyG", "Fire");
  expect(c.arrows.length).toBe(1);
  expect(bot.hp).toBe(100);
  run(15);
  expect(bot.hp).toBe(45);
  run(20);
  expect(c.ammo.loaded).toBe(1);
});
it("combos three timed light hits and consumes stamina", () => {
  const { p, c, run, bot } = round(-13.9);
  for (let i = 0; i < 3; i++) {
    run(1, "Fire");
    run(28);
  }
  expect(bot.hp).toBe(0);
  expect(c.combo).toBe(3);
  expect(p.stamina).toBe(79);
});
it("heavy strikes require range and stamina", () => {
  const { p, bot, run } = round();
  run(1, "KeyH");
  expect(bot.hp).toBe(100);
  run(50);
  p.z = -13.5;
  run(1, "KeyH");
  expect(bot.hp).toBe(36);
  run(50);
  p.stamina = 0;
  run(1, "KeyH");
  expect(bot.hp).toBe(36);
});
it.each([
  ["late", 100],
  ["early", 96],
  ["none", 80],
  ["dodge", 100],
])("resolves %s defence", (type, expected) => {
  const { p, run, bot } = round(-13);
  run(38, ...(type === "early" ? ["Aim"] : []));
  if (type === "dodge") p.state = "Roll";
  run(7, ...(["late", "early"].includes(String(type)) ? ["Aim"] : []));
  expect(p.health).toBe(expected);
  if (type === "late") expect(bot.stun).toBeGreaterThan(100);
});
it("breaks cover, clears the ray and restores collision on reset", () => {
  const { c, run } = round(-17, -22);
  run(1, "Digit5", "Fire");
  expect(c.targets[3].hp).toBe(25);
  run(17);
  run(1, "Fire");
  expect(solids.includes(crates[0])).toBe(false);
  restoreRange();
  expect(solids.includes(crates[0])).toBe(true);
});
it("prevents weapon switching and firing while traversing", () => {
  const { p, c, run } = round();
  p.tr.dive = true;
  run(1, "Digit5", "Fire");
  expect(c.slot).toBe(1);
  expect(c.cooldown).toBe(0);
});
