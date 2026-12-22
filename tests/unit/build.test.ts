import { afterEach, it, expect } from "vitest";
import { Combat } from "../../src/combat";
import { bowSlot } from "../../src/inventory";
import { move, spawn } from "../../src/controller";
import { solids } from "../../src/world";
import { plans, materials } from "../../src/building";
const make = () => ({ ...spawn(), x: 20, z: -18 });
const draft = (slot: number, turn = 0) => ({
  slot,
  turn,
  mat: 0,
  x: 20,
  z: -14,
  y: 0,
});
let c = new Combat();
afterEach(() => {
  c.build.clear();
  c = new Combat();
});
it.each(plans.map((plan, i) => [plan.name, i] as const))(
  "registers and removes every collider of %s",
  (_, i) => {
    const b = c.build,
      p = make();
    const before = solids.length;
    const s = b.place(draft(i), p)!;
    expect(s).toBeDefined();
    expect(solids.length - before).toBe(s.bodies.length);
    expect(b.stock[0]).toBe(materials[0].stock - plans[i].cost);
    b.manage(s, "Delete", p);
    expect(solids.length).toBe(before);
  },
);
it("rejects self, overlaps, distance, unsupported and unaffordable pieces without spending", () => {
  const p = make(),
    b = c.build;
  const d = draft(0);
  expect(b.place({ ...d, z: p.z }, p)).toBeUndefined();
  expect(b.place({ ...d, y: 3 }, p)).toBeUndefined();
  expect(b.place({ ...d, x: 0 }, p)).toBeUndefined();
  b.stock[0] = 8;
  b.place(d, p);
  expect(b.stock[0]).toBe(0);
  expect(b.place({ ...d, x: 24 }, p)).toBeUndefined();
  expect(b.place({ ...d, mat: 1 }, p)).toBeUndefined();
  expect(b.stock[1]).toBe(120);
});
it.each([0, 1, 2, 3])("walks up a rotated ramp %i", (turn) => {
  const p = make(),
    yaw = (turn * Math.PI) / 2;
  p.x -= 4 * Math.sin(yaw);
  p.z = -14 - 4 * Math.cos(yaw);
  const b = c.build;
  b.place(draft(2, turn), p);
  for (let i = 0; i < 60; i++) move(p, new Set(["KeyW", "Run"]), yaw, false);
  expect(p.y).toBeGreaterThan(2.45);
  expect(p.grounded).toBe(true);
});
it("opens a door without letting it close through the player", () => {
  const p = make(),
    b = c.build;
  const s = b.place(draft(8), p)!;
  const open = b.manage(s, "KeyU", p)!;
  expect(open.bodies.length).toBe(3);
  p.z = -14;
  expect(b.manage(open, "KeyU", p)).toBeUndefined();
  expect(b.pieces[0]).toBe(open);
});
it("preserves damage fraction during edits and enforces ownership and repair cost", () => {
  const p = make(),
    b = c.build;
  const s = b.place(draft(0), p)!;
  c.damage({ target: s.target, amount: 150 });
  b.mat = 2;
  const edited = b.manage(s, "KeyJ", p)!;
  expect(edited.target.hp).toBe(600);
  const stock = b.stock[2];
  b.manage(edited, "KeyK", p);
  expect(edited.target.hp).toBe(1200);
  expect(b.stock[2]).toBe(stock - 4);
  edited.owner = "other";
  b.manage(edited, "Delete", p);
  expect(b.pieces.length).toBe(1);
});
it("climbs two storeys, crosses a roof, fires from it and destroys a connecting wall", () => {
  const p = make(),
    b = c.build;
  b.place(draft(5), p);
  b.place({ ...draft(5), y: 3 }, p);
  b.place({ ...draft(4), y: 6 }, p);
  const wall = b.place({ ...draft(0), y: 6.24 }, p)!;
  expect(b.pieces.length).toBe(4);
  // Jump to the first hold, then climb hold to hold.
  for (let i = 0; i < 400 && p.y < 6.22; i++)
    move(p, new Set(["KeyW", "Run", "KeyE"]), 0, i === 0);
  // The pull over the top is a timed move of 2.5 s: up level with the top
  // part way through it, then over until standing on the roof.
  for (let i = 0; i < 160 && !p.grounded; i++)
    move(p, new Set(["KeyW", "Run"]), 0, false);
  expect(p.y).toBeCloseTo(6.24);
  expect(p.grounded).toBe(true);
  expect(p.z).toBeGreaterThan(-15.8);
  // Standing on the roof: running on, the bow would go on the back.
  p.vx = p.vz = 0;
  c.bag[bowSlot].owned = true;
  c.equip(bowSlot);
  c.unsheathe();
  // Built walls are sturdy: a wood wall takes 16 arrows.
  for (let i = 0; i < 16; i++) {
    expect(wall.target.hp, "arrow " + i).toBeGreaterThan(0);
    c.bag[bowSlot].loaded = 1;
    c.cooldown = c.reload = 0;
    // A tap of attack: the bow looses as it is let go.
    const eye = { x: p.x, y: p.y + 1, z: p.z - 0.1 };
    c.step(p, new Set(["Fire"]), 0, 0, eye);
    c.step(p, new Set(), 0, 0, eye);
    for (let j = 0; j < 40; j++) c.step(p, new Set(), 0, 0, p);
  }
  expect(wall.target.hp).toBe(0);
  expect(b.pieces.length).toBe(3);
  expect(solids.includes(wall.bodies[0])).toBe(false);
});
it("drops a grip after the wall breaks", () => {
  const p = make(),
    b = c.build,
    s = b.place(draft(0), p)!;
  for (let i = 0; i < 48; i++)
    move(p, new Set(["KeyW", "Run", "KeyE"]), 0, i === 0);
  expect(p.tr.grip).toBeTruthy();
  c.damage({ target: s.target, amount: s.max });
  move(p, new Set(["KeyW", "Run", "KeyE"]), 0, false);
  expect(p.tr.grip).toBeNull();
  expect(p.grounded).toBe(false);
});

it("extends from a high socket and cancels without consuming resources", () => {
  const p = make(),
    b = c.build,
    base = b.place(draft(5), p)!;
  const roof = b.place({ ...draft(4), ...b.sockets(base)[0] }, p)!;
  const edge = b.sockets(roof)[1];
  const extension = { ...draft(1), ...edge };
  expect(b.check(extension, p)).toBe("");
  b.cursor = edge;
  b.input("KeyL", p, 0);
  expect(b.cursor).toBeUndefined();
  expect(b.stock[0]).toBe(158);
  expect(b.place(extension, p)).toBeDefined();
});
it("damages all stair segments as one structure", () => {
  const b = c.build,
    s = b.place(draft(3), make())!;
  const hit = c.cast({ x: 20, y: 1.7, z: -18 }, { x: 0, y: 0, z: 1 }, 9);
  expect(hit.target).toBe(s.target);
  c.damage({ target: hit.target!, amount: s.max });
  expect(s.bodies.some((part) => solids.includes(part))).toBe(false);
});
