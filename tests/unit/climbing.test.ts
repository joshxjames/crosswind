import { expect, it } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { box, solids } from "../../src/world";
import {
  climbGap,
  facade,
  holds,
  reachUp,
  storey,
  strips,
} from "../../src/holds";

const keys = (...k: string[]) => new Set(k);
// Facing west at the yard's west tower: 6 m tall, a storey ledge at 3 m.
const tower = () => ({ ...spawn(), x: -9, z: 1.6 });
function run(p: Player, k: Set<string>, ticks: number, jump = false) {
  for (let i = 0; i < ticks; i++) move(p, k, 0, jump && i === 0);
}
it("puts a ledge at every storey of a tall building, and only the top elsewhere", () => {
  const tall = box(0, 9, 0, 10, 18, 10, "#fff");
  expect(facade(tall)).toBe(true);
  const h = holds(tall);
  expect(h.at(-1)).toBe(18);
  expect(h).toHaveLength(6);
  for (let i = 1; i < h.length; i++)
    expect(h[i] - h[i - 1]).toBeLessThanOrEqual(storey + 1e-9);
  // An awkward height still gets evenly spaced ledges within one storey.
  const odd = holds(box(0, 5, 0, 6, 10, 6, "#fff"));
  expect(odd.at(-1)).toBe(10);
  for (let i = 1; i < odd.length; i++)
    expect(odd[i] - odd[i - 1]).toBeLessThanOrEqual(storey);
  // A low or narrow box has only its top edge. Ramps and features none.
  expect(holds(box(0, 1, 0, 2, 2, 2, "#fff"))).toEqual([2]);
  expect(holds(box(0, 4, 0, 1, 8, 1, "#fff"))).toEqual([8]);
  expect(holds({ ...box(0, 1, 0, 2, 2, 2, "#fff"), angle: 0.3 })).toEqual([]);
  // Each storey ledge is drawn as four thin bands around the building.
  expect(strips(tall)).toHaveLength(4 * 5);
  expect(strips(box(0, 1, 0, 2, 2, 2, "#fff"))).toEqual([]);
});
it("needs a jump to reach the first ledge, then climbs ledge to ledge", () => {
  // Standing, the 3 m ledge is out of reach: E and W do nothing.
  const p = tower();
  run(p, keys("KeyE", "KeyW"), 60);
  expect(p.tr.grip).toBeNull();
  expect(p.y).toBe(0);
  // A jump catches it, and the player hangs from it.
  run(p, keys("KeyE", "KeyW"), 1, true);
  for (let i = 0; i < 60 && !p.tr.grip; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.tr.grip?.hold).toBeCloseTo(3);
  run(p, keys("KeyE"), 30);
  expect(p.state).toBe("LedgeHang");
  expect(p.y).toBeCloseTo(3 - 1.58);
  // One press of W is one move up, to the roof edge at 6 m.
  move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.state).toBe("Climb");
  expect(p.tr.grip?.hold).toBeCloseTo(6);
  run(p, keys("KeyE"), 40);
  expect(p.state).toBe("LedgeHang");
  expect(p.y).toBeCloseTo(6 - 1.58);
  // At the top, W pulls up onto the roof.
  for (let i = 0; i < 80 && !p.grounded; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
  expect(p.grounded).toBe(true);
  expect(p.y).toBeCloseTo(6);
});
it("never stops between ledges, and climbs down the same way", () => {
  const p = tower();
  run(p, keys("KeyE", "KeyW"), 1, true);
  for (let i = 0; i < 60 && !p.tr.grip; i++)
    move(p, keys("KeyE", "KeyW"), 0, false);
  run(p, keys("KeyE"), 30);
  move(p, keys("KeyE", "KeyW"), 0, false);
  run(p, keys("KeyE"), 40);
  expect(p.y).toBeCloseTo(6 - 1.58);
  // Down one ledge with S.
  move(p, keys("KeyE", "KeyS"), 0, false);
  run(p, keys("KeyE"), 40);
  expect(p.y).toBeCloseTo(3 - 1.58);
  expect(p.state).toBe("LedgeHang");
  // No ledge below that: S lets go.
  move(p, keys("KeyE", "KeyS"), 0, false);
  expect(p.tr.grip).toBeNull();
});
it("cannot climb a blank wall with no ledge in reach", () => {
  // A narrow 5 m column: one hold, at the top, out of reach of a jump.
  const column = box(30, 2.5, 30, 2, 5, 2, "#fff");
  solids.push(column);
  try {
    const p = { ...spawn(), x: 30, z: 28.4 };
    run(p, keys("KeyE", "KeyW"), 1, true);
    run(p, keys("KeyE", "KeyW"), 120);
    expect(p.tr.grip).toBeNull();
    expect(p.y).toBe(0);
    expect(5 - 1.6).toBeGreaterThan(reachUp);
  } finally {
    solids.splice(solids.indexOf(column), 1);
  }
});
it("hangs at a ledge when the next one is too far to reach", () => {
  // A narrow 7 m pillar beside a 3 m step: from the step's top the
  // pillar's top is more than one climbing move away.
  const step = box(40, 1.5, 40, 4, 3, 4, "#fff"),
    pillar = box(40, 3.5, 42.5, 4, 7, 1, "#fff");
  solids.push(step, pillar);
  try {
    expect(7 - 3).toBeGreaterThan(climbGap);
    const p = { ...spawn(), x: 40, z: 37.4 };
    run(p, keys("KeyE", "KeyW"), 1, true);
    for (let i = 0; i < 60 && !p.tr.grip; i++)
      move(p, keys("KeyE", "KeyW"), 0, false);
    run(p, keys("KeyE"), 30);
    expect(p.tr.grip?.hold).toBeCloseTo(3);
  } finally {
    solids.splice(solids.indexOf(step), 1);
    solids.splice(solids.indexOf(pillar), 1);
  }
});
