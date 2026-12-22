import { it, expect } from "vitest";
import { bowSlot, ids, Inventory, sites } from "../../src/inventory";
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
it("equips, fires, drops and recovers the bow without a second quiver", () => {
  const c = new Combat(),
    p = { ...spawn(), x: -19, z: -17 };
  // The bow looses as attack is let go.
  c.step(p, new Set(["KeyG"]), 0, 0, p);
  c.unsheathe();
  c.step(p, new Set(["Fire"]), 0, 0, p);
  c.step(p, new Set(), 0, 0, p);
  expect(c.slot).toBe(bowSlot);
  expect([c.ammo.loaded, c.ammo.reserve]).toEqual([0, 12]);
  for (let i = 0; i < 10; i++) {
    expect(c.discard(p, bowSlot)).toBe(true);
    expect(c.slot).toBe(0);
    expect(c.discard(p, bowSlot)).toBe(false);
    expect(c.pack.collect(p).slot).toBe(bowSlot);
    c.equip(bowSlot);
    c.unsheathe();
    expect(c.ammo.loaded).toBe(0);
    expect(c.ammo.reserve).toBe(12);
  }
});
it("drops the arrows mid-nock and nocks nothing", () => {
  const c = new Combat(),
    p = spawn();
  c.bag[bowSlot].owned = true;
  c.pack.give(ids.arrows, 8);
  c.equip(bowSlot);
  c.unsheathe();
  c.step(p, new Set(), 0, 0, p);
  expect(c.reload).toBeGreaterThan(0);
  expect(c.discard(p, ids.arrows, true)).toBe(true);
  for (let i = 0; i < 70; i++) c.step(p, new Set(), 0, 0, p);
  expect(c.ammo.loaded).toBe(0);
  c.pack.collect(p);
  expect(c.ammo.reserve).toBe(8);
});
it("cannot spend dropped materials or duplicate a stack", () => {
  const c = new Combat(),
    p = { ...spawn(), x: 20, z: -18 };
  const wall = { x: 20, z: -14, y: 0, slot: 0, turn: 0, mat: 0 };
  c.discard(p, ids.wood, true);
  expect(c.build.place(wall, p)).toBeUndefined();
  expect(c.discard(p, ids.wood)).toBe(false);
  c.pack.collect(p);
  c.pack.collect(p);
  expect(c.build.stock[0]).toBe(180);
  c.build.place(wall, p);
  expect(c.pack.count(ids.wood)).toBe(172);
  c.build.clear();
});
it("caps healing at full health and protects unused supplies", () => {
  const bag = new Inventory(),
    p = spawn();
  const { bandage, medkit } = ids;
  bag.heal(p, bandage);
  expect(bag.count(bandage)).toBe(2);
  p.health = 93;
  bag.heal(p, bandage);
  expect(p.health).toBe(100);
  expect(bag.count(bandage)).toBe(1);
  p.health = 1;
  bag.heal(p, bandage);
  bag.heal(p, bandage);
  expect(p.health).toBe(26);
  expect(bag.count(bandage)).toBe(0);
  bag.collect(sites[0]);
  bag.heal(p, medkit);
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
  expect(c.pack.count(ids.medkit)).toBe(1);
  expect(c.pack.count(ids.saltpetre)).toBe(6);
});
