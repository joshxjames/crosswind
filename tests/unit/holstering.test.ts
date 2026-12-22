import { afterEach, beforeEach, expect, it } from "vitest";
import { Combat, holsterTuning, restoreRange } from "../../src/combat";
import { spawn } from "../../src/controller";
import { slingTuning } from "../../src/sling";
import { Keymap, defaults, roadmapLayout } from "../../src/bindings";

// Every weapon stays holstered until attack, heavy or aim draws it, and
// goes away again unused, on a sprint, or with the Sheathe key.
const t = slingTuning,
  h = holsterTuning;
const slots = { sword: 1, dagger: 2, bow: 3 } as const;
beforeEach(restoreRange);
afterEach(restoreRange);
function yard() {
  const p = { ...spawn(), x: 0, z: -2 };
  const c = new Combat();
  for (const s of Object.values(slots)) c.bag[s].owned = true;
  c.bag[slots.bow].loaded = 1;
  c.bag[slots.bow].reserve = 10;
  const names: string[] = [];
  const run = (n: number, ...keys: string[]) => {
    for (let i = 0; i < n; i++) {
      c.step(p, new Set(keys), 0, 0, { x: p.x, y: 1.6, z: p.z - 3 });
      names.push(...c.cues.splice(0).map((q) => q.name));
    }
  };
  return { p, c, run, names };
}
// Draw the blade in `slot` with a guard and let it go, so it is out.
function drawn(slot: number) {
  const y = yard();
  y.c.equip(slot);
  y.run(1);
  y.run(t.hurry + 2, "Aim");
  y.run(2);
  expect(y.c.sling.ready).toBe(true);
  y.names.length = 0;
  return y;
}

it("keeps every weapon holstered after equipping or spawning, whatever the pace", () => {
  // The sword carried from the start is on the back.
  const start = yard();
  start.run(1);
  expect(start.c.weapon.name).toBe("Sword");
  expect(start.c.sling.pos).toBe(1);
  for (const [name, slot] of Object.entries(slots)) {
    const { p, c, run, names } = yard();
    c.equip(0);
    run(1);
    names.length = 0;
    c.equip(slot);
    expect(c.sling.weapon).toBe(name);
    expect(c.sling.pos, name).toBe(1);
    expect(names).not.toContain(name + ".draw");
    // Standing, walking and running it stays where it is.
    for (const speed of [0, 2, 6, 0]) {
      p.vz = speed;
      run(60);
      expect(c.sling.pos, name + " at " + speed).toBe(1);
      expect(c.armed).toBe(false);
    }
    // And beside the training bots.
    Object.assign(p, { x: -19, z: -9.6, vz: 0 });
    run(30);
    expect(c.sling.pos).toBe(1);
  }
});
it("draws a blade on attack and strikes once it is in hand", () => {
  for (const [blade, slot] of [
    ["sword", slots.sword],
    ["dagger", slots.dagger],
  ] as const) {
    for (const key of ["Fire", "KeyH"]) {
      const { c, run, names } = yard();
      c.equip(slot);
      run(1);
      run(1, key);
      expect(c.swing).toBe(0);
      expect(c.sling.ready).toBe(false);
      let n = 0;
      while (!c.swing && n < 40) {
        run(1);
        n++;
      }
      expect(c.swing, blade + " " + key).toBeGreaterThan(0);
      expect(c.heavy).toBe(key === "KeyH");
      expect(n).toBeLessThanOrEqual(t.draw + 1);
      expect(names).toContain(blade + ".draw");
      expect(c.armed).toBe(true);
    }
  }
  // Aim draws the bow to hand and the string comes back.
  const { c, run } = yard();
  c.equip(slots.bow);
  run(1);
  run(t.draw + 30, "Aim");
  expect(c.sling.ready).toBe(true);
  expect(c.draw).toBeGreaterThan(0);
  // So does attack.
  const b = yard();
  b.c.equip(slots.bow);
  b.run(1);
  b.run(t.draw + 30, "Fire");
  expect(b.c.sling.ready).toBe(true);
  expect(b.c.draw).toBeGreaterThan(0);
});
it("puts a drawn weapon away after a while unused, but not in a fight", () => {
  const { c, run, names } = drawn(slots.sword);
  run(h.idle - 10);
  expect(c.sling.ready).toBe(true);
  run(10 + t.stow + 2);
  expect(c.sling.pos).toBe(1);
  expect(names).toContain("sword.sheathe");
  // Using it starts the count again.
  const u = drawn(slots.sword);
  u.run(h.idle - 10);
  u.run(1, "Fire");
  u.run(h.idle - 40);
  expect(u.c.sling.ready).toBe(true);
  // A bot squaring up keeps it out.
  const f = drawn(slots.dagger);
  Object.assign(f.p, { x: -19, z: -9.6 });
  f.p.health = 1e6;
  f.run(h.idle + 60);
  expect(f.c.sling.ready).toBe(true);
});
it("puts a drawn weapon away on a sprint, not on a run", () => {
  for (const slot of [slots.sword, slots.dagger, slots.bow]) {
    const { p, c, run } =
      slot === slots.bow
        ? (() => {
            const y = yard();
            y.c.equip(slot);
            y.run(1);
            y.run(t.draw + 10, "Aim");
            y.run(2);
            return y;
          })()
        : drawn(slot);
    expect(c.sling.ready).toBe(true);
    Object.assign(p, { state: "Run", vz: 6 });
    run(120);
    expect(c.sling.ready, "running").toBe(true);
    Object.assign(p, { state: "Sprint", vz: 8 });
    run(h.sprint + t.stow + 2);
    expect(c.sling.pos, "sprinting").toBe(1);
    // Stopping does not bring it back.
    Object.assign(p, { state: "Idle", vz: 0 });
    run(60);
    expect(c.sling.pos).toBe(1);
  }
});
it("sheathes at once on the Sheathe key, bound to T in every layout", () => {
  const { c, run, names } = drawn(slots.sword);
  run(1, "Sheathe");
  expect(names).toContain("sword.sheathe");
  run(t.stow);
  expect(c.sling.pos).toBe(1);
  run(120);
  expect(c.sling.pos).toBe(1);
  for (const layout of [defaults(), roadmapLayout()]) {
    const map = new Keymap(layout);
    expect(map.tokens("KeyT", false).map((x) => x.token)).toEqual(["Sheathe"]);
    expect(map.shared().has("sheathe")).toBe(false);
  }
});
it("puts the old weapon away on a switch and leaves the new one holstered", () => {
  const { c, run, names } = drawn(slots.sword);
  c.equip(slots.dagger);
  names.push(...c.cues.splice(0).map((q) => q.name));
  expect(names).toContain("sword.sheathe");
  expect(c.sling.weapon).toBe("dagger");
  expect(c.sling.pos).toBe(1);
  run(60);
  expect(c.sling.pos).toBe(1);
  expect(c.armed).toBe(false);
});
it("says when a weapon is drawn in hand", () => {
  const { c, run } = yard();
  c.equip(0);
  run(5, "Fire");
  expect(c.weapon.name).toBe("Fists");
  expect(c.armed).toBe(false);
  c.equip(slots.sword);
  run(1);
  expect(c.armed).toBe(false);
  run(1, "Fire");
  run(3);
  // Coming out, not yet in hand.
  expect(c.sling.pos).toBeGreaterThan(0);
  expect(c.armed).toBe(false);
  run(t.draw);
  expect(c.armed).toBe(true);
  run(1, "Sheathe");
  run(t.stow);
  expect(c.armed).toBe(false);
});
