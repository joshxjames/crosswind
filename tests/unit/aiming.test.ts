import { expect, it } from "vitest";
import { through } from "../../src/camera";
import { Combat, restoreRange } from "../../src/combat";
import { spawn } from "../../src/controller";

it("aims through the cursor with the camera's own field of view", () => {
  // The middle of the screen is straight ahead.
  const mid = through(0, 0, 0.7, 0.2, 65, 16 / 9);
  expect(mid.yaw).toBeCloseTo(0.7);
  expect(mid.pitch).toBeCloseTo(0.2);
  // The top edge is half the vertical field of view up.
  const top = through(0, 1, 0, 0, 65, 1);
  expect(top.pitch).toBeCloseTo(-(65 / 2) * (Math.PI / 180));
  // Right of centre turns right, left turns left, by the same amount.
  const right = through(0.5, 0, 0, 0, 65, 16 / 9),
    left = through(-0.5, 0, 0, 0, 65, 16 / 9);
  expect(right.yaw).toBeGreaterThan(0);
  expect(left.yaw).toBeCloseTo(-right.yaw);
  // The right edge of a wide screen is wider than the top is high.
  expect(through(1, 0, 0, 0, 65, 16 / 9).yaw).toBeGreaterThan(
    (65 / 2) * (Math.PI / 180),
  );
  // Looking down, a point low on screen looks further down.
  expect(through(0, -0.5, 0, 0.4, 65, 1).pitch).toBeGreaterThan(0.4);
});
it("fires from the barrel the renderer reports", () => {
  restoreRange();
  const c = new Combat(),
    p = { ...spawn(), x: 30, z: 30 };
  c.equip(4);
  c.muzzle = { x: 0.35, y: 1.3, z: 0.6 };
  c.step(p, new Set(["Fire"]), 0, 0, { x: 30, y: 2.5, z: 25 });
  expect(c.traces[0].from).toEqual({ x: 30.35, y: 1.3, z: 30.6 });
  // A muzzle far from the player is not trusted.
  c.muzzle = { x: 9, y: 1.3, z: 0 };
  c.cooldown = 0;
  c.step(p, new Set(), 0, 0, { x: 30, y: 2.5, z: 25 });
  c.step(p, new Set(["Fire"]), 0, 0, { x: 30, y: 2.5, z: 25 });
  expect(c.traces.at(-1)!.from.x).toBe(30);
  restoreRange();
});
it("lets walls meet at corners, T-junctions and crossings", () => {
  const c = new Combat(),
    b = c.build,
    p = { ...spawn(), x: 20, z: -20 };
  const wall = (x: number, z: number, turn: number) => ({
    slot: 0,
    turn,
    mat: 0,
    x,
    z,
    y: 0,
  });
  expect(b.place(wall(20, -14, 0), p)).toBeTruthy();
  // Corner at the east end, T in the middle, crossing at the west end.
  expect(b.check(wall(22, -12, 1), p)).toBe("");
  expect(b.check(wall(20, -12, 1), p)).toBe("");
  expect(b.check(wall(18, -14, 1), p)).toBe("");
  // A second wall along the same line still clashes.
  expect(b.check(wall(22, -14, 0), p)).toBe("Space occupied");
  expect(b.check(wall(20, -14, 0), p)).toBe("Space occupied");
  // A whole square room goes up.
  expect(b.place(wall(22, -12, 1), p)).toBeTruthy();
  expect(b.place(wall(18, -12, 1), p)).toBeTruthy();
  expect(b.place(wall(20, -10, 0), p)).toBeTruthy();
  expect(b.pieces).toHaveLength(4);
  b.clear();
});
