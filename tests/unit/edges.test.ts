import { it, expect } from "vitest";
import { spawn, move } from "../../src/controller";
it("lowers from the roof to a hang, then releases", () => {
  const p = { ...spawn(), x: -9, y: 6, z: 2.4 };
  const keys = new Set(["KeyS", "KeyE"]);
  move(p, keys, 0, false);
  expect(p.state).toBe("ControlledDrop");
  keys.delete("KeyS");
  for (let i = 0; i < 30; i++) move(p, keys, 0, false);
  expect(p.state).toBe("LedgeHang");
  expect(p.z).toBeLessThan(1.7);
  // Letting go of every key keeps the hang; C drops.
  move(p, new Set(), 0, false);
  expect(p.state).toBe("LedgeHang");
  move(p, new Set(["KeyC"]), 0, false);
  expect(p.state).toBe("Fall");
});
it("rounds a roof corner without entering the wall", () => {
  const p = { ...spawn(), x: 11.95, y: 2.42, z: 2.1, grounded: false };
  for (let i = 0; i < 30; i++) {
    move(p, new Set(["KeyD", "KeyE"]), 0, false);
    expect(p.x >= 12.32 || p.z <= 2.18).toBe(true);
  }
  expect(p.tr.grip?.x).toBe(-1);
  expect(p.z).toBeGreaterThan(2.5);
});
it("runs across a wall, then kicks off", () => {
  const p = { ...spawn(), x: -10, z: 1.6, vx: 6 };
  const keys = new Set(["KeyE", "KeyD", "ShiftLeft"]);
  for (let i = 0; i < 10; i++) move(p, keys, 0, false);
  expect(p.state).toBe("WallRun");
  expect(p.x).toBeGreaterThan(-9);
  move(p, keys, 0, true);
  expect(p.vz).toBeLessThan(0);
});
it("sprint vault carries forward momentum", () => {
  const p = { ...spawn(), x: 7, z: -5.7, vz: 8 };
  move(p, new Set(["KeyE"]), 0, false);
  expect(p.state).toBe("SprintVault");
  // The vault runs on to the landing beyond the hurdle (src/parkourWarp.ts).
  for (let i = 0; i < 40 && p.tr.grip; i++) move(p, new Set(), 0, false);
  expect(p.vz).toBe(8);
});

it("swings from the first lip and catches the adjacent wall", () => {
  const p = { ...spawn(), x: 18.4, y: 2.42, z: 3.1, grounded: false };
  const keys = new Set(["KeyE", "KeyD", "ShiftLeft"]);
  move(p, new Set(["KeyE"]), 0, false);
  for (let i = 0; i < 12; i++) move(p, keys, 0, false);
  expect(p.state).toBe("LedgeSwing");
  move(p, keys, 0, true);
  for (let i = 0; i < 45 && !p.tr.grip; i++)
    move(p, new Set(["KeyE", "KeyD"]), 0, false);
  expect(p.tr.grip?.b.x).toBe(21.6);
});
