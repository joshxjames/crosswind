import { afterEach, beforeEach, expect, it } from "vitest";
import { Combat, restoreRange } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { bowUpper, fullDraw, holdStrain } from "../../src/archery";

beforeEach(restoreRange);
afterEach(restoreRange);
// At the range with the bow and a quiver of spares, holding the draw.
function range() {
  const p = { ...spawn(), x: -19, z: -17 };
  const c = new Combat();
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  const names: string[] = [];
  function run(n: number, ...keys: string[]) {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: -19, y: 1.2, z: -20 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  }
  // Held until the string has been drawn `ticks`, the bow first coming
  // out from where it is worn.
  function hold(ticks: number, ...keys: string[]) {
    for (let i = 0; i < 400 && c.draw < ticks; i++) run(1, ...keys);
  }
  return { p, c, run, hold, names };
}
const comfortable = fullDraw + holdStrain.comfort;

it("costs nothing to hold a full draw for a moment", () => {
  const { p, c, hold } = range();
  hold(comfortable, "Fire");
  expect(c.draw).toBe(comfortable);
  expect(p.stamina).toBe(100);
  expect(c.sway).toEqual({ yaw: 0, pitch: 0 });
});
it("drains stamina held past that, and lets it come back only after", () => {
  const { p, c, run, hold } = range();
  hold(comfortable + 100, "Fire");
  expect(p.stamina).toBeCloseTo(100 - 100 * holdStrain.drain);
  // Steady, no regen while it is held.
  expect(p.recovery).toBeGreaterThan(0);
  // Still above the tremor, the aim is steady.
  expect(c.sway).toEqual({ yaw: 0, pitch: 0 });
  expect(c.arrows.length).toBe(0);
  // Let go early: a full-strength shot, as before.
  run(1);
  expect(c.arrows.length).toBe(1);
  expect(c.arrows[0].damage).toBe(88);
});
it("wavers as stamina runs low and looses by itself at none", () => {
  const { p, c, run, hold, names } = range();
  p.stamina = 30;
  hold(comfortable + 10, "Fire");
  // Low already, the aim shakes and the arms tremble.
  expect(Math.abs(c.sway.yaw) + Math.abs(c.sway.pitch)).toBeGreaterThan(0);
  expect(bowUpper(c)?.upper).toBe("bowTremble");
  // Held on, stamina runs out and the arrow goes with the button held.
  let ticks = 0;
  while (!c.arrows.length && ticks++ < 400) run(1, "Fire");
  expect(c.arrows.length).toBe(1);
  expect(p.stamina).toBe(0);
  expect(ticks).toBeLessThan(30 / holdStrain.drain + 2);
  // Weaker than a full draw let go, with the release heard.
  expect(c.arrows[0].damage).toBe(Math.round(55 * 1.6 * holdStrain.damage));
  expect(names.filter((n) => n === "bow").length).toBe(1);
  expect(names).not.toContain("bow.ease");
  expect(c.draw).toBe(0);
  expect(c.sway).toEqual({ yaw: 0, pitch: 0 });
  // Stamina waits before it comes back.
  expect(p.recovery).toBeCloseTo(holdStrain.wait);
  // Still holding attack, the next arrow is nocked but not drawn.
  run(120, "Fire");
  expect(c.ammo.loaded).toBe(1);
  expect(c.draw).toBe(0);
  expect(c.arrows.length + c.stuck.list.length).toBe(1);
  // Let go and pressed again, the draw starts afresh.
  run(1);
  hold(5, "Fire");
  expect(c.draw).toBe(5);
});
it("gives out after the longest hold even with stamina to spare", () => {
  const { p, c, run, hold } = range();
  hold(1, "Fire");
  let ticks = 1;
  while (!c.arrows.length && ticks++ < 2000) {
    // Kept topped up, as if from elsewhere.
    p.stamina = 100;
    run(1, "Fire");
  }
  expect(c.arrows.length).toBe(1);
  expect(ticks).toBeLessThanOrEqual(fullDraw + holdStrain.most + 1);
});
it("gives out on right mouse too, and waits for it to be let go", () => {
  const { p, c, run } = range();
  p.stamina = 5;
  let ticks = 0;
  while (!c.arrows.length && ticks++ < 400) run(1, "Aim");
  expect(c.arrows.length).toBe(1);
  run(120, "Aim");
  expect(c.draw).toBe(0);
  run(1);
  run(30, "Aim");
  expect(c.draw).toBeGreaterThan(0);
});
