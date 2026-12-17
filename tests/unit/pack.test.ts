import { it, expect } from "vitest";
import { Inventory, sites } from "../../src/inventory";
import { Combat } from "../../src/combat";
import { spawn } from "../../src/controller";
it("opens each chest once and merges quantities into the existing slots", () => {
  const bag = new Inventory();
  for (const site of sites.filter((s) => s.kind === "cache")) {
    const before = site.loot.map((item) => bag.count(item.id));
    bag.collect(site);
    bag.collect(site);
    site.loot.forEach(({ id, qty }, i) =>
      expect(bag.count(id)).toBe(before[i] + qty),
    );
  }
});
it.each([1, 2, 3])("depletes station %i without a fourth payout", (index) => {
  const c = new Combat(),
    site = sites[index],
    reward = site.loot[0],
    before = c.build.stock[index - 1];
  for (let i = 0; i < 4; i++) c.pack.collect(site);
  expect(c.build.stock[index - 1]).toBe(before + reward.qty * 3);
  expect(c.pack.remaining[index]).toBe(0);
});
it("equips, fires, drops and recovers the rifle without a second starter bonus", () => {
  const c = new Combat(),
    p = { ...spawn(), x: -17, z: -17 };
  c.step(p, new Set(["KeyG", "Fire"]), 0, 0, p);
  expect(c.slot).toBe(5);
  expect(c.ammo.loaded).toBe(23);
  for (let i = 0; i < 10; i++) {
    expect(c.discard(p, 5)).toBe(true);
    expect(c.slot).toBe(0);
    expect(c.discard(p, 5)).toBe(false);
    expect(c.pack.collect(p).slot).toBe(5);
    c.equip(5);
    expect(c.ammo.loaded).toBe(23);
    expect(c.ammo.reserve).toBe(96);
  }
});
it("synchronises ammunition drops with reloads", () => {
  const c = new Combat(),
    p = spawn();
  c.slot = 4;
  c.ammo.loaded = 0;
  c.step(p, new Set(["KeyT"]), 0, 0, p);
  expect(c.discard(p, 10, true)).toBe(true);
  for (let i = 0; i < 70; i++) c.step(p, new Set(), 0, 0, p);
  expect(c.ammo.loaded).toBe(0);
  c.pack.collect(p);
  expect(c.ammo.reserve).toBe(32);
});
it("cannot spend dropped materials or duplicate a stack", () => {
  const c = new Combat(),
    p = { ...spawn(), x: 20, z: -18 };
  const wall = { x: 20, z: -14, y: 0, slot: 0, turn: 0, mat: 0 };
  c.discard(p, 6, true);
  expect(c.build.place(wall, p)).toBeUndefined();
  expect(c.discard(p, 6)).toBe(false);
  c.pack.collect(p);
  c.pack.collect(p);
  expect(c.build.stock[0]).toBe(180);
  c.build.place(wall, p);
  expect(c.pack.count(6)).toBe(172);
  c.build.clear();
});
it("caps healing at full health and protects unused supplies", () => {
  const bag = new Inventory(),
    p = spawn();
  bag.heal(p, 12);
  expect(bag.count(12)).toBe(2);
  p.health = 93;
  bag.heal(p, 12);
  expect(p.health).toBe(100);
  expect(bag.count(12)).toBe(1);
  p.health = 1;
  bag.heal(p, 12);
  bag.heal(p, 12);
  expect(p.health).toBe(26);
  expect(bag.count(12)).toBe(0);
  bag.collect(sites[0]);
  bag.heal(p, 13);
  expect(p.health).toBe(91);
});
it("rejects drop requests for unowned, airborne or permanent gear", () => {
  const c = new Combat(),
    p = spawn();
  expect(c.discard(p, 0)).toBe(false);
  expect(c.discard(p, 3)).toBe(false);
  p.grounded = false;
  expect(c.discard(p, 1)).toBe(false);
  expect(c.bag[1].owned).toBe(true);
});
it("does not duplicate a chest payout on held input", () => {
  const c = new Combat(),
    p = { ...spawn(), x: 12, z: -22 };
  for (let i = 0; i < 20; i++) c.step(p, new Set(["KeyG"]), 0, 0, p);
  expect(c.pack.count(13)).toBe(1);
  expect(c.pack.count(10)).toBe(40);
});
