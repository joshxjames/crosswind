import { afterEach, beforeEach, expect, it } from "vitest";
import { move, slideTuning, spawn, type Player } from "../../src/controller";
import { box, solids, waters, type Box } from "../../src/world";
import { actions, defaults, Keymap } from "../../src/bindings";

// A bare floor, so nothing from the yard gets in the way.
let saved: Box[] = [];
beforeEach(() => {
  saved = solids.splice(0);
  solids.push(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"));
});
afterEach(() => {
  solids.splice(0, solids.length, ...saved);
  waters.length = 0;
});

// "Run" held: moving is a run unless the sprint key is down (src/gait.ts).
const step = (p: Player, keys: string, jump = false) =>
  move(p, new Set([...keys.split(" ").filter(Boolean), "Run"]), 0, jump);
// Sprint north until up to speed and past `z`.
function sprint(p: Player, z = -Infinity) {
  for (let i = 0; i < 400; i++) {
    step(p, "KeyW ShiftLeft");
    if (p.state === "Sprint" && Math.hypot(p.vx, p.vz) > 8.9 && p.z > z)
      return p;
  }
  throw Error("never sprinted: " + p.state);
}
const speed = (p: Player) => Math.hypot(p.vx, p.vz);
// Hold `keys` while the slide lasts. Returns the ticks it took.
function ride(p: Player, keys: string, limit = 300) {
  let n = 0;
  while (p.state === "Slide" && n < limit) {
    step(p, keys);
    n++;
  }
  return n;
}

it("starts only from a sprint on the ground with a crouch tap", () => {
  const p = sprint({ ...spawn(), z: -20 });
  step(p, "KeyW ShiftLeft KeyC");
  expect(p.state).toBe("Slide");
  expect(p.height).toBeCloseTo(1.12);
  // Faster than the sprint it came from.
  expect(speed(p)).toBeGreaterThan(9.5);

  // Running is not sprinting: the same tap only crouches.
  const run = { ...spawn(), z: -20 };
  for (let i = 0; i < 60; i++) step(run, "KeyW");
  expect(run.state).toBe("Run");
  step(run, "KeyW KeyC");
  expect(run.state).toBe("Sneak");

  // Standing still, crouch is still a crouch.
  const still = spawn();
  step(still, "KeyC");
  expect(still.state).toBe("Crouch");

  // Nor in the air.
  const air = sprint({ ...spawn(), z: -20 });
  step(air, "KeyW ShiftLeft", true);
  expect(air.grounded).toBe(false);
  step(air, "KeyW ShiftLeft KeyC");
  expect(air.state).not.toBe("Slide");
});

it("travels further than crouch-walking and slows to a stop", () => {
  const p = sprint({ ...spawn(), z: -40 });
  step(p, "KeyW ShiftLeft KeyC");
  const from = p.z;
  let last = speed(p);
  let n = 1;
  while (p.state === "Slide" && n < 300) {
    step(p, "KeyC");
    // Friction only ever takes speed away on the flat.
    if (p.state === "Slide") expect(speed(p)).toBeLessThanOrEqual(last + 1e-9);
    last = speed(p);
    n++;
  }
  const slid = p.z - from;
  // About 0.7 to 1 s.
  expect(n).toBeGreaterThanOrEqual(42);
  expect(n).toBeLessThanOrEqual(62);
  expect(slid).toBeGreaterThan(5);
  // Still holding crouch: it ends in a crouch.
  expect(["Crouch", "Sneak"]).toContain(p.state);
  expect(speed(p)).toBeLessThan(slideTuning.stop + 0.01);

  // Crouch-walking for the same time covers far less ground.
  const c = { ...spawn(), z: -40 };
  step(c, "KeyC");
  const start = c.z;
  for (let i = 0; i < n; i++) step(c, "KeyW KeyC");
  expect(c.z - start).toBeLessThan(slid / 2);

  // Let go of crouch and the slide ends back on the feet.
  const q = sprint({ ...spawn(), z: -40 });
  step(q, "KeyW ShiftLeft KeyC");
  step(q, "");
  ride(q, "");
  step(q, "");
  expect(["Idle", "Run"]).toContain(q.state);
  expect(q.height).toBeCloseTo(1.81);
});

it("fits under a low bar that walking cannot pass", () => {
  // Underside 1.3 m up: above the slide, below the standing head.
  solids.push(box(0, 1.55, -3, 8, 0.5, 1, "#475f74"));
  const walker = { ...spawn(), z: -12 };
  for (let i = 0; i < 180; i++) step(walker, "KeyW ShiftLeft");
  expect(walker.z).toBeLessThan(-3.5 - 0.3);

  const p = sprint({ ...spawn(), z: -14 }, -8);
  step(p, "KeyW ShiftLeft KeyC");
  expect(p.state).toBe("Slide");
  ride(p, "");
  expect(p.z).toBeGreaterThan(-2.5 + 0.3);
});

it("ends in a crouch when there is no room to stand", () => {
  // A long low ceiling that the slide stops under.
  solids.push(box(0, 1.55, 4, 8, 0.5, 20, "#475f74"));
  const p = sprint({ ...spawn(), z: -14 }, -8);
  step(p, "KeyW ShiftLeft KeyC");
  ride(p, "");
  expect(p.z).toBeGreaterThan(-6 + 0.32);
  for (let i = 0; i < 20; i++) step(p, "");
  expect(p.state).toBe("Crouch");
  expect(p.height).toBeCloseTo(1.12);
});

it("never starts while carrying or swimming", () => {
  const carrier = { ...spawn(), z: -20 };
  carrier.tr.carry = true;
  for (let i = 0; i < 60; i++) step(carrier, "KeyW ShiftLeft");
  // Even pushed up to sprint speed.
  carrier.vz = 9;
  step(carrier, "KeyW ShiftLeft KeyC");
  expect(carrier.state).not.toBe("Slide");

  waters.push({ x: 0, z: 30, w: 20, d: 20, surface: 0, floor: -4 });
  solids.splice(0);
  solids.push(box(0, -4.5, 30, 256, 1, 256, "#adbdc6"));
  const swimmer = { ...spawn(), y: -2, z: 30, vz: 9 };
  step(swimmer, "KeyW ShiftLeft");
  expect(swimmer.tr.swim).toBe(true);
  step(swimmer, "KeyW ShiftLeft KeyC");
  expect(swimmer.state).not.toBe("Slide");
  expect(swimmer.tr.action).toBe("");
});

it("waits out a cooldown and does not chain while crouch is held", () => {
  const p = sprint({ ...spawn(), z: -60 });
  step(p, "KeyW ShiftLeft KeyC");
  // Holding crouch through the end does not start another.
  ride(p, "KeyW ShiftLeft KeyC");
  for (let i = 0; i < 60; i++) {
    step(p, "KeyW ShiftLeft KeyC");
    expect(p.state).not.toBe("Slide");
  }
  // A fresh tap at sprint speed straight after a slide is refused.
  const q = sprint({ ...spawn(), z: -60 });
  step(q, "KeyW ShiftLeft KeyC");
  ride(q, "KeyW ShiftLeft");
  expect(q.slideCool).toBe(slideTuning.cooldown);
  q.vz = 9;
  step(q, "KeyW ShiftLeft");
  step(q, "KeyW ShiftLeft KeyC");
  expect(q.state).not.toBe("Slide");
  // Once it has run out, the next one goes.
  sprint(q);
  for (let i = 0; i < slideTuning.cooldown; i++) step(q, "KeyW ShiftLeft");
  step(q, "KeyW ShiftLeft KeyC");
  expect(q.state).toBe("Slide");
});

it("costs a little stamina, needs enough of it, and refuses when exhausted", () => {
  const p = sprint({ ...spawn(), z: -20 });
  const before = p.stamina;
  step(p, "KeyW ShiftLeft KeyC");
  expect(p.state).toBe("Slide");
  expect(before - p.stamina).toBeGreaterThanOrEqual(slideTuning.cost);
  expect(before - p.stamina).toBeLessThan(slideTuning.cost + 1);

  const tired = sprint({ ...spawn(), z: -20 });
  tired.stamina = slideTuning.cost - 1;
  step(tired, "KeyW ShiftLeft KeyC");
  expect(tired.state).not.toBe("Slide");
});

it("jumps out with its speed, falls off edges and stops at walls", () => {
  const p = sprint({ ...spawn(), z: -20 });
  step(p, "KeyW ShiftLeft KeyC");
  step(p, "KeyC");
  const v = speed(p);
  step(p, "KeyC", true);
  expect(p.state).toBe("Jump");
  expect(p.vy).toBeGreaterThan(7);
  expect(p.height).toBeCloseTo(1.81);
  expect(speed(p)).toBeGreaterThan(v - 0.5);

  // Off the end of a raised deck.
  solids.push(box(0, 0.5, -10, 8, 1, 12, "#8ca0af"));
  const edge = { ...spawn(), y: 1, z: -15 };
  sprint(edge, -9);
  step(edge, "KeyW ShiftLeft KeyC");
  expect(edge.state).toBe("Slide");
  ride(edge, "");
  expect(edge.grounded).toBe(false);
  expect(["Fall", "Jump"]).toContain(edge.state);
  expect(edge.tr.action).toBe("");

  // Straight into a wall.
  solids.push(box(0, 2, 4, 8, 4, 1, "#475f74"));
  const wall = sprint({ ...spawn(), z: -3 });
  expect(wall.z).toBeLessThan(1);
  step(wall, "KeyW ShiftLeft KeyC");
  expect(wall.state).toBe("Slide");
  // Still well above the stopping speed when it meets the wall.
  ride(wall, "");
  expect(wall.z).toBeGreaterThan(3);
  expect(wall.z).toBeLessThan(3.5 - 0.3);
  expect(speed(wall)).toBe(0);
  expect(wall.slideCool).toBe(slideTuning.cooldown);
});

it("runs on longer down a slope", () => {
  const flat = sprint({ ...spawn(), z: -40 });
  step(flat, "KeyW ShiftLeft KeyC");
  const level = ride(flat, "");
  // A long ramp falling away northwards, one in five.
  solids.splice(0);
  const angle = Math.atan(0.2);
  solids.push(
    box(0, -0.5, -60, 256, 1, 80, "#adbdc6"),
    box(0, -4 - 0.5, 0, 8, 1, 40 / Math.cos(angle), "#adbdc6", angle),
    box(0, -8.5, 60, 256, 1, 80, "#adbdc6"),
  );
  const p = sprint({ ...spawn(), z: -40 }, -24);
  step(p, "KeyW ShiftLeft KeyC");
  expect(p.state).toBe("Slide");
  const down = ride(p, "");
  expect(down).toBeGreaterThan(level);
});

// Ctrl is now the dive prone key by default (prone.test.ts covers it). With
// diving prone moved off it, Ctrl goes back to being a second crouch key.
it("lets Ctrl crouch and slide alongside the crouch key until Ctrl is bound", () => {
  expect(new Keymap().tokens("ControlLeft", false)).toEqual([
    { token: "Prone", build: false },
  ]);
  const map = new Keymap({ ...defaults(), prone: "KeyT" });
  expect(map.tokens("ControlLeft", false)).toEqual([
    { token: "KeyC", build: false },
  ]);
  expect(map.tokens("ControlRight", true)).toEqual([
    { token: "KeyC", build: false },
  ]);
  expect(map.held("ControlLeft")).toEqual(["KeyC"]);
  expect(map.tokens("KeyC", false)).toEqual([{ token: "KeyC", build: false }]);
  // Bound to something else, Ctrl does only that.
  const moved = new Keymap({
    ...defaults(),
    prone: "KeyT",
    dive: "ControlLeft",
  });
  expect(moved.tokens("ControlLeft", false)).toEqual([
    { token: "KeyV", build: false },
  ]);
  expect(moved.held("ControlLeft")).toEqual(["KeyV"]);
  expect(actions.find((a) => a.id === "crouch")!.label).toMatch(/[Ss]lide/);
});
