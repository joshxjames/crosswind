import { it, expect } from "vitest";
import { move, spawn } from "../../src/controller";
import { Rig, edgeTurn } from "../../src/camera";
it("turns free look only inside the viewport edge bands", () => {
  expect(edgeTurn(400, 800)).toBe(0);
  expect(edgeTurn(0, 800)).toBe(-1);
  expect(edgeTurn(800, 800)).toBe(1);
  expect(edgeTurn(760, 800)).toBeCloseTo(0.5);
  expect(edgeTurn(-1, 800)).toBe(0);
  expect(edgeTurn(10, 0)).toBe(0);
});
function travel(seconds: number, buttons: string[], p = spawn()) {
  for (let i = 0; i < 60 * seconds; i++) move(p, new Set(buttons), 0, false);
  return p;
}
it("walks, runs, sprints and brakes", () => {
  const p = travel(0.5, ["KeyD", "KeyX"], { ...spawn(), z: -19 });
  expect(p.vx).toBe(3);
  // Moving with no gait key walks too, with ordinary jumps.
  expect(travel(0.5, ["KeyD"], p).vx).toBe(3);
  expect(p.state).toBe("Walk");
  expect(travel(0.5, ["KeyD", "Run"], p).vx).toBe(6);
  expect(p.state).toBe("Run");
  expect(travel(0.5, ["KeyD", "ShiftLeft"], p).vx).toBe(9);
  expect(travel(0.5, [], p).vx).toBe(0);
  expect(p.facing).toBeCloseTo(Math.PI / 2);
});
it("holds crouch until the tunnel is clear", () => {
  const p = travel(1, ["KeyW", "Run"], { ...spawn(), x: -4 });
  expect(p.z).toBeLessThan(3);
  travel(1, ["KeyW", "KeyC"], p);
  expect(p.z).toBeGreaterThan(4);
  travel(0.5, ["KeyW", "Run"], p);
  expect(p.height).toBe(1.12);
  travel(2, ["KeyW", "Run"], p);
  expect(p.height).toBe(1.81);
});
it("exhausts and recovers", () => {
  const p = travel(5, ["KeyW", "ShiftLeft"], { ...spawn(), x: 24, z: -20 });
  expect(p.exhausted).toBe(true);
  expect(p.state).toBe("Run");
  expect(travel(7, [], p).stamina).toBe(100);
});
it("climbs the west tower and respawns after a fatal drop", () => {
  const p = travel(3, ["KeyW", "Run"], { ...spawn(), x: -14, z: -5 });
  expect(p.y).toBeCloseTo(10);
  travel(2, ["KeyA", "Run"], p);
  expect(p.respawns).toBe(1);
  expect(p.health).toBe(100);
});
it("takes damage from a shorter fall", () => {
  const p = travel(1, [], { ...spawn(), grounded: false, y: 6 });
  expect(p.health).toBeGreaterThan(0);
  expect(p.health).toBeLessThan(100);
});
it("tracks the ramp both ways", () => {
  const p = travel(1.4, ["KeyS", "Run"], { ...spawn(), z: 34 });
  expect(p.y).toBeGreaterThan(2);
  expect(p.grounded).toBe(true);
  expect(travel(1.7, ["KeyW", "Run"], p).y).toBeCloseTo(0);
});
it("smoothly blends shoulder and aim", () => {
  const rig = new Rig();
  rig.shoulder = -1;
  const eye = rig.follow(spawn(), 0, 0.2, true, 70, 0.1);
  expect(eye.x).toBeLessThan(0);
  expect(rig.field).toBeGreaterThan(52);
  expect(rig.field).toBeLessThan(65);
});
