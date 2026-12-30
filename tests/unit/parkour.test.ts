import { it, expect } from "vitest";
import { move, spawn, type Player } from "../../src/controller";
import { solids, box } from "../../src/world";
function step(p: Player, buttons: string, jump = false, yaw = 0) {
  const keys = new Set(
    buttons
      .split(" ")
      .filter(Boolean)
      .map((s) => (s.length === 1 ? "Key" + s : s)),
  );
  // The route is run (src/gait.ts).
  keys.add("Run");
  move(p, keys, yaw, jump);
}
function until(p: Player, buttons: string, done: () => boolean, limit = 200) {
  for (let i = 0; i < limit; i++) {
    step(p, buttons);
    if (done()) return;
  }
  throw Error([p.state, p.x, p.y, p.z].join(" "));
}
it("links four roofs via mantle, jump, bar and beam without landing on the ground", () => {
  const p = spawn();
  // A top too low to hang from is mantled straight out of the run.
  until(p, "W E", () => p.state === "RunMantle");
  until(p, "W", () => p.grounded && p.z > 6.3);
  step(p, "W", true);
  until(p, "W", () => p.grounded);
  expect(p.y).toBeCloseTo(1.8);
  until(p, "W", () => p.z > 11.45);
  step(p, "W E", true);
  until(p, "W E", () => p.state === "Swing");
  until(p, "W E", () => p.z > 14);
  step(p, "W");
  until(p, "W", () => p.grounded);
  expect(p.y).toBeCloseTo(2.7);
  until(p, "W", () => p.z > 16.45);
  step(p, "W", true);
  until(p, "W", () => p.grounded);
  expect(p.y).toBeCloseTo(3.6);
  until(p, "W", () => p.z > 20.55);
  until(p, "A", () => p.state === "Balance");
  until(p, "A", () => p.x < -8.8);
  expect(p.y).toBeCloseTo(3.6);
  step(p, "V");
  expect(p.state).toBe("Dive");
  until(p, "", () => p.grounded);
  expect(p.state).toBe("SoftLanding");
});
it("climbs, hangs, shimmies and jumps away", () => {
  const p = { ...spawn(), x: -9, z: 1.6 };
  // Jump for the storey ledge, then climb to the roof edge.
  step(p, "E W", true);
  // The leap overshoots the hang a little, so wait for it to end.
  until(p, "E W", () => p.y > 4.419 && !p.tr.grip?.move, 300);
  step(p, "E");
  expect(p.state).toBe("LedgeHang");
  // D starts a hand-over-hand step; the body follows the reaching hand.
  step(p, "E D");
  expect(p.state).toBe("Shimmy");
  until(p, "D", () => p.x > -8.9);
  expect(p.tr.grip?.move?.kind).toBe("shimmy");
  // A jump cuts the step short and pushes off the wall.
  step(p, "", true);
  expect(p.vz).toBeLessThan(0);
});
it("cancels a mantle into a solid ceiling", () => {
  const p = { ...spawn(), z: 4 };
  solids.push(box(0, 2.15, 4, 2, 0.25, 2, "#111111"));
  try {
    step(p, "E W");
    until(p, "E", () => p.state === "Fall");
    expect(p.y).toBeLessThan(0.25);
  } finally {
    solids.pop();
  }
});
it.each([
  [-4.3, "LowVault"],
  [-8.3, "LowVault"],
  [-12.3, "HighVault"],
  [-16.3, "StepOver"],
] as const)("clears hurdle %f", (z, state) => {
  const p = { ...spawn(), x: 7, z };
  step(p, "E", false, Math.PI);
  expect(p.state).toBe(state);
  until(p, "", () => p.grounded);
  expect(p.z).toBeLessThan(z - 1);
});
it("reduces impact within the roll window but preserves lethal falls", () => {
  for (const height of [6, 26]) {
    const p = { ...spawn(), x: 21, y: height, grounded: false };
    until(p, "", () => p.y < 2);
    step(p, "F");
    until(p, "", () => p.grounded);
    if (height === 6) {
      expect(p.health).toBeGreaterThan(70);
      expect(p.health).toBeLessThan(100);
    } else expect(p.respawns).toBe(1);
  }
});
it("slides and rolls only for their defined durations", () => {
  const p = { ...spawn(), vx: 9, facing: Math.PI / 2, z: -19 };
  // A slide needs a sprint: crouch tapped with sprint held at speed.
  step(p, "C ShiftLeft");
  expect(p.state).toBe("Slide");
  until(p, "", () => p.state === "Idle");
  step(p, "F");
  expect(p.state).toBe("Roll");
  until(p, "", () => p.state === "Idle");
});
