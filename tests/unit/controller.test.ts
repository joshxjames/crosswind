import { it, expect } from "vitest";
import { spawn, move, camera } from "../../src/controller";
import { lookPitch } from "../../src/camera";
function walk(n: number, keys = ["KeyW"], p = spawn(), jump = false) {
  for (let i = 0; i < n; i++)
    move(p, new Set([...keys, "Run"]), 0, jump && i === 0);
  return p;
}
it("normalises diagonal speed", () => {
  const p = walk(60, ["KeyW", "KeyD"]);
  expect(Math.hypot(p.vx, p.vz)).toBeCloseTo(6);
  expect(Math.hypot(p.x, p.z + 2)).toBeCloseTo(5.62);
});
it("blocks a wall then lands on the roof", () => {
  const p = walk(100);
  expect(p.z).toBeCloseTo(4.5 - 0.32);
  walk(20, ["KeyW"], p, true);
  expect(p.grounded).toBe(false);
  walk(40, [], p);
  expect(p.y).toBeCloseTo(0.9);
});
it("prevents double jumps", () => {
  const p = walk(10, [], spawn(), true);
  const v = p.vy;
  walk(1, [], p, true);
  expect(p.vy).toBeLessThan(v);
});
it("shortens the camera boom near a wall", () => {
  const p = { ...spawn(), x: -9, z: 0 };
  expect(camera(p, Math.PI, 0.2).z).toBeLessThan(2);
});
it("ascends the staircase", () => {
  const p = walk(85, ["KeyW"], { ...spawn(), x: 9, z: -4 });
  expect(p.y).toBeCloseTo(4);
});
it("looks up without the camera sinking into the ground", () => {
  const p = { ...spawn(), x: 0, y: 0, z: -8 };
  const eye = camera(p, 0, lookPitch.up, 6);
  expect(eye.y).toBeGreaterThanOrEqual(0.29);
  // The boom slides in towards the player rather than ending underground.
  expect(Math.hypot(eye.x - p.x, eye.z - p.z)).toBeLessThan(6);
  expect(lookPitch.up).toBeLessThan(-1.2);
});
