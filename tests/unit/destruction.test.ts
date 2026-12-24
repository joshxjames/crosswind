import { bombTuning } from "../../src/bombThrow";
import { afterEach, expect, it } from "vitest";
import { Combat, fuseTicks, structureDamage, weapons } from "../../src/combat";
import { bowSlot, ids } from "../../src/inventory";
import { spawn } from "../../src/controller";
import { solids } from "../../src/world";
import {
  damageColour,
  damageStage,
  plans,
  materials,
  type Draft,
} from "../../src/building";
import { capture, restore } from "../../src/checkpoint";
import { mission, Tracker } from "../../src/missions";
import { blank, parse } from "../../src/save";
import { Keymap } from "../../src/bindings";

const make = () => ({ ...spawn(), x: 20, z: -18 });
const wall = (mat: number): Draft => ({
  slot: 0,
  turn: 0,
  mat,
  x: 20,
  z: -14,
  y: 0,
});
let c = new Combat();
afterEach(() => {
  c.build.clear();
  c = new Combat();
});
// Shoot arrows from in front of the wall until it falls.
function arrowsToBreak(mat: number) {
  const p = make(),
    s = c.build.place(wall(mat), p)!;
  c.bag[bowSlot].owned = true;
  c.equip(bowSlot);
  c.unsheathe();
  let shots = 0;
  while (s.target.hp && shots < 500) {
    c.bag[bowSlot].loaded = 1;
    c.cooldown = c.reload = 0;
    // A tap of attack: the bow looses as it is let go.
    const eye = { x: p.x, y: p.y + 1.2, z: p.z - 4 };
    c.step(p, new Set(["Fire"]), 0, 0, eye);
    c.step(p, new Set(), 0, 0, eye);
    for (let i = 0; i < 15; i++) c.step(p, new Set(), 0, 0, p);
    shots++;
  }
  return { shots, s };
}
// Throw lit bombs at the wall, each left to burn down, until it falls.
function bombsToBreak(mat: number) {
  const p = make(),
    s = c.build.place(wall(mat), p)!;
  let thrown = 0;
  while (s.target.hp && thrown < 20) {
    c.pack.give(ids.bomb, 1);
    // Only combat steps here, so the thrower never recovers from the
    // blast's shove (src/blast.ts): stand them afresh for each throw.
    Object.assign(p, make());
    // A tap: lit, drawn back and thrown at the aim, where it burns down
    // from when the fuse caught.
    const eye = { x: p.x, y: p.y + 2, z: p.z - 4 };
    c.step(p, new Set(["KeyK"]), 0, 0.12, eye);
    for (let i = 0; i < fuseTicks + bombTuning.catchTick + 5; i++)
      c.step(p, new Set(), 0, 0.12, eye);
    expect(c.bombs.length).toBe(0);
    thrown++;
  }
  return thrown;
}
it("gives each material a sturdy wall", () => {
  const p = make();
  const maxes = [0, 1, 2].map((m) => {
    const s = c.build.place({ ...wall(m), x: 16 + 4 * m }, p)!;
    return s.max;
  });
  expect(maxes).toEqual([300, 720, 1200]);
});
it.each([
  ["wood", 0, 16],
  ["stone", 1, 38],
  ["metal", 2, 64],
])("takes many arrows to break a %s wall", (_, mat, arrows) => {
  const { shots, s } = arrowsToBreak(mat);
  expect(shots).toBe(arrows);
  expect(c.build.pieces.includes(s)).toBe(false);
  expect(s.bodies.some((b) => solids.includes(b))).toBe(false);
});
it.each([
  ["wood", 0, 2, 2],
  ["stone", 1, 3, 5],
  ["metal", 2, 5, 8],
])("takes several thrown bombs to break a %s wall", (_, mat, lo, hi) => {
  const bombs = bombsToBreak(mat);
  expect(bombs).toBeGreaterThanOrEqual(lo);
  expect(bombs).toBeLessThanOrEqual(hi);
});
it("shrugs off melee", () => {
  const p = make(),
    s = c.build.place(wall(0), p)!;
  p.z = -15;
  c.slot = 1;
  c.attack(p, 0, 0, p, false);
  // The sword's blow lands on its hit tick.
  for (let i = 0; i < c.move!.hits[0]; i++) c.step(p, new Set(), 0, 0, p);
  const lost = s.max - s.target.hp;
  expect(lost).toBe(Math.round(weapons[1].damage * structureDamage.melee));
  expect(lost).toBeLessThan(12);
});
it("lets a bomb break a wood floor but only dent walls, falling off with distance", () => {
  const p = make();
  const floor = c.build.place(
    { ...wall(0), slot: 1, x: 28, z: -18 },
    {
      ...p,
      x: 28,
      z: -23,
    },
  )!;
  const near = c.build.place(wall(0), p)!;
  const far = c.build.place({ ...wall(0), x: 14, z: -10 }, p)!;
  const stone = c.build.place({ ...wall(1), x: 14, z: -18 }, p)!;
  // Against the wood wall's face, 3 m from the other wood wall.
  c.explode({ x: 20, y: 1, z: -14.2 });
  const nearLost = near.max - near.target.hp;
  expect(near.target.hp).toBeGreaterThan(0);
  expect(nearLost).toBeGreaterThan(200);
  expect(far.target.hp).toBe(far.max);
  // Further from the second blast, less damage.
  c.explode({ x: 14, y: 1, z: -15 });
  const stoneLost = stone.max - stone.target.hp;
  expect(stoneLost).toBeGreaterThan(0);
  expect(stoneLost).toBeLessThan(nearLost);
  expect(stone.target.hp).toBeGreaterThan(stone.max / 2);
  // Right on top of the floor: gone in one.
  c.explode({ x: 28, y: 0.25, z: -18 });
  expect(floor.target.hp).toBe(0);
  expect(c.build.pieces.includes(floor)).toBe(false);
});
it("brings down what a destroyed piece held up, with no salvage", () => {
  const p = make(),
    b = c.build;
  const base = b.place({ ...wall(0), slot: 5 }, p)!;
  const roof = b.place({ ...wall(0), slot: 4, y: 3 }, p)!;
  const stock = b.stock[0];
  c.damage({ target: base.target, amount: 9999 });
  expect(b.pieces).toEqual([]);
  expect(roof.target.hp).toBe(0);
  expect(roof.bodies.some((x) => solids.includes(x))).toBe(false);
  expect(c.feedback).toBe("Structure destroyed  /  1 collapsed");
  expect(b.stock[0]).toBe(stock);
  expect(c.cues.some((q) => q.name === "crumble")).toBe(true);
});
it("removes an unsupported piece with the remove key and refunds half", () => {
  const p = make(),
    b = c.build;
  b.active = true;
  const before = b.stock[0];
  b.place(wall(0), p);
  expect(b.stock[0]).toBe(before - b.cost(0));
  // Aim from behind the player at the wall, as the camera does.
  b.aim(p, { x: 20.45, y: 2.66, z: -22.8 }, 0, 0.29);
  expect(b.removable).toBe(b.pieces[0]);
  // In build mode the remove key, Backspace and right mouse press remove.
  const keys = new Keymap();
  for (const code of ["Delete", "Backspace", "Mouse2"])
    expect(keys.tokens(code, true)).toEqual([{ token: "Delete", build: true }]);
  b.input("Delete", p, 0);
  expect(b.pieces).toEqual([]);
  expect(b.stock[0]).toBe(before - b.cost(0) + Math.floor(b.cost(0) / 2));
  expect(b.note).toBe("Removed Wall  +4 Wood");
});
it("says why a remove does nothing", () => {
  const p = make(),
    b = c.build;
  b.active = true;
  b.aim(p, { x: 20.45, y: 2.66, z: -22.8 }, Math.PI, 0.29);
  b.input("Delete", p, 0);
  expect(b.note).toBe("Aim at a built piece");
  const s = b.place(wall(0), p)!;
  const away = { ...p, z: -30 };
  b.manage(s, "Delete", away);
  expect(b.note).toBe("Out of reach - move closer");
  b.aim(away, { x: 20.45, y: 2.66, z: -28 }, 0, 0.1);
  expect(b.focus).toBe(s);
  expect(b.removable).toBeUndefined();
  expect(b.pieces).toEqual([s]);
});
it("asks before removing a piece that holds others up, then brings them down", () => {
  const p = make(),
    b = c.build;
  const base = b.place({ ...wall(0), slot: 5 }, p)!;
  const roof = b.place({ ...wall(0), slot: 4, y: 3 }, p)!;
  const solidCount = solids.length;
  expect(b.supports(base)).toBe(1);
  // Counting what would fall leaves everything in place.
  expect(solids.length).toBe(solidCount);
  expect(b.supports(roof)).toBe(0);
  const stock = b.stock[0];
  b.manage(base, "Delete", p);
  expect(b.note).toBe("Holds up 1 piece - remove again to collapse");
  expect(b.pieces).toEqual([base, roof]);
  // The warning lapses with its notice.
  b.ticks = 0;
  b.manage(base, "Delete", p);
  expect(b.pieces.length).toBe(2);
  b.manage(base, "Delete", p);
  expect(b.pieces).toEqual([]);
  expect(b.note).toBe("Removed Platform  +7 Wood  /  1 collapsed");
  // Only the removed piece is salvaged.
  expect(b.stock[0]).toBe(stock + Math.floor(b.cost(5) / 2));
});
it("damages pieces from patrol shots that hit built cover", async () => {
  const { Patrol } = await import("../../src/patrol");
  const p = make(),
    b = c.build;
  c.patrol = new Patrol(c);
  const agent = c.patrol.agents.find((a) => a.role === "Archer")!;
  const s = b.place(wall(1), p)!;
  agent.pos = { x: 20, y: 0, z: -6 };
  (c.patrol as unknown as { strike: (...a: unknown[]) => void }).strike(
    agent,
    p,
    0,
  );
  expect(s.target.hp).toBe(s.max - Math.round(35 * structureDamage.shot));
  expect(p.health).toBe(100);
  // An arrow, seen in flight and heard leaving the bow.
  expect(c.traces.at(-1)).toMatchObject({ arrow: true, life: 10 });
  expect(c.cues.map((q) => q.name)).toContain("bow");
});
it("keeps a damaged piece's health through a checkpoint", () => {
  const p = make(),
    s = c.build.place(wall(1), p)!;
  c.damage({ target: s.target, amount: 300 });
  const t = new Tracker(mission("district-sweep")!);
  const run = capture(c, p, 0, 0.2, t);
  const save = parse(JSON.parse(JSON.stringify({ ...blank(), run }))).save!;
  c.build.clear();
  const next = new Combat();
  restore(save.run!, next, spawn());
  const back = next.build.pieces[0];
  expect(back.target.hp).toBe(420);
  expect(back.max).toBe(720);
  next.build.clear();
});
it("darkens pieces as they wear down", () => {
  expect([1, 0.7, 0.4, 0.1].map((f) => damageStage(f * 300, 300))).toEqual([
    0, 1, 2, 3,
  ]);
  expect(damageColour(materials[0].colour, 0)).toBe(materials[0].colour);
  expect(damageColour("#646464", 2)).toBe("#424242");
  expect(plans.every((plan) => plan.hp >= 240)).toBe(true);
});
