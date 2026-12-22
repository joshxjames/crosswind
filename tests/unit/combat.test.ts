import { it, expect, beforeEach, afterEach } from "vitest";
import { Combat, crates, restoreRange, weapons } from "../../src/combat";
import { bowSlot, ids, items } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { solids } from "../../src/world";
beforeEach(restoreRange);
afterEach(restoreRange);
function round(z = -17, x = -19) {
  const p = { ...spawn(), x, z };
  const c = new Combat();
  // The sword carried from the start, drawn.
  c.unsheathe();
  function run(n: number, ...buttons: string[]) {
    for (let i = 0; i < n; i++)
      c.step(p, new Set(buttons), 0, 0, { x, y: 1.2, z: z - 3 });
  }
  return { p, c, run, bot: c.targets[1] };
}
it("requires pickups and keeps the nocked arrow across switches", () => {
  const { c, run } = round();
  run(1, "Digit4");
  expect(c.slot).toBe(1);
  expect(c.feedback).toBe("Find Bow in the yard");
  run(1, "KeyG");
  expect(c.slot).toBe(bowSlot);
  c.unsheathe();
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([1, 12]);
  // The bow looses as attack is let go.
  run(1, "Fire");
  run(1);
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([0, 12]);
  run(40);
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([1, 11]);
  run(1, "Digit2");
  run(1, "Digit4");
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([1, 11]);
});
it("has no guns: four weapons, the bow the only one that shoots", () => {
  expect(weapons.map((w) => w.name)).toEqual([
    "Fists",
    "Sword",
    "Dagger",
    "Bow",
  ]);
  expect(weapons.filter((w) => w.mode !== "melee")).toEqual([weapons[bowSlot]]);
  expect(items.map((i) => i.name).join()).not.toMatch(/pistol|rifle|round/i);
});
it("runs dry when the quiver is empty", () => {
  const { c, run } = round();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  run(1, "Digit4");
  c.unsheathe();
  run(1, "Fire");
  run(1);
  expect(c.arrows.length).toBe(1);
  run(60);
  expect([c.ammo.loaded, c.reload]).toEqual([0, 0]);
  c.cues = [];
  run(1, "Fire");
  expect(c.feedback).toBe("No arrows");
  expect(c.cues.map((q) => q.name)).toContain("dry");
  // A held button tries again a few times a second, not every tick.
  expect(c.cooldown).toBe(20);
});
it("moves arrows over time, applies damage and nocks the next one", () => {
  const { c, run, bot } = round();
  run(1, "KeyG");
  c.unsheathe();
  run(1, "Fire");
  run(1);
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
  const { p, c, bot, run } = round();
  run(1, "KeyH");
  run(60);
  expect(bot.hp).toBe(100);
  p.z = -13.5;
  run(1, "KeyH");
  // The heavy blow (the sword's overhead strike) lands on its hit tick.
  run(c.move!.hits[0]);
  const left = 100 - Math.round(c.power * c.move!.damage);
  expect(bot.hp).toBe(left);
  run(60);
  p.stamina = 0;
  run(1, "KeyH");
  expect(bot.hp).toBe(left);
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
it("breaks cover with arrows and restores collision on reset", () => {
  const { c, run } = round(-17, -22);
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 5);
  run(1, "Digit4");
  c.unsheathe();
  run(1, "Fire");
  run(15);
  expect(c.targets[3].hp).toBe(5);
  run(60);
  run(1, "Fire");
  run(15);
  expect(solids.includes(crates[0])).toBe(false);
  restoreRange();
  expect(solids.includes(crates[0])).toBe(true);
});
it("prevents weapon switching and firing while traversing", () => {
  const { p, c, run } = round();
  p.tr.dive = true;
  c.bag[bowSlot].owned = true;
  run(1, "Digit4", "Fire");
  expect(c.slot).toBe(1);
  expect(c.cooldown).toBe(0);
});
