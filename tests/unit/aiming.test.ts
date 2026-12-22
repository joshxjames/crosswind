import { expect, it } from "vitest";
import { edgePush, mouseDelta, through } from "../../src/camera";
import { Combat, restoreRange } from "../../src/combat";
import { spawn } from "../../src/controller";
import { bowSlot, ids } from "../../src/inventory";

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
it("looks with mouse movement when the mouse is not captured", () => {
  const last = { x: 400, y: 300 };
  // Reported movement wins over the change in position.
  expect(
    mouseDelta(
      { movementX: 6, movementY: -2, clientX: 400, clientY: 300 },
      last,
    ),
  ).toEqual({ dx: 6, dy: -2 });
  // Without it, the change since the last event is the movement.
  expect(mouseDelta({ clientX: 410, clientY: 295 }, last)).toEqual({
    dx: 10,
    dy: -5,
  });
  expect(
    mouseDelta(
      { movementX: 0, movementY: 0, clientX: 400, clientY: 300 },
      last,
    ),
  ).toEqual({ dx: 0, dy: 0 });
});
it("keeps turning while the free cursor rests on the edge it moved to", () => {
  // Pushed against the right or left edge, within the margin.
  expect(edgePush(799, 800, 1)).toBe(1);
  expect(edgePush(796, 800, 1)).toBe(1);
  expect(edgePush(0, 800, -1)).toBe(-1);
  expect(edgePush(3, 800, -1)).toBe(-1);
  // Moving away from the edge, or not near one, does not turn.
  expect(edgePush(799, 800, -1)).toBe(0);
  expect(edgePush(0, 800, 1)).toBe(0);
  expect(edgePush(400, 800, 1)).toBe(0);
  expect(edgePush(790, 800, 1)).toBe(0);
  expect(edgePush(799, 800, 0)).toBe(0);
  // An unknown cursor or an empty window never turns.
  expect(edgePush(-1, 800, -1)).toBe(0);
  expect(edgePush(0, 0, -1)).toBe(0);
});
it("shoots arrows from the bow where the renderer reports it", () => {
  restoreRange();
  const c = new Combat(),
    p = { ...spawn(), x: 30, z: 30 };
  c.bag[bowSlot].owned = true;
  c.bag[bowSlot].loaded = 1;
  c.pack.give(ids.arrows, 10);
  c.equip(bowSlot);
  c.unsheathe();
  c.muzzle = { x: 0.35, y: 1.3, z: 0.6 };
  // A tap of attack: the bow looses as it is let go.
  c.step(p, new Set(["Fire"]), 0, 0, { x: 30, y: 2.5, z: 25 });
  c.step(p, new Set(), 0, 0, { x: 30, y: 2.5, z: 25 });
  expect(c.arrows[0].origin).toEqual({ x: 30.35, y: 1.3, z: 30.6 });
  // A bow far from the player is not trusted.
  c.muzzle = { x: 9, y: 1.3, z: 0 };
  c.cooldown = c.reload = 0;
  c.bag[bowSlot].loaded = 1;
  c.step(p, new Set(), 0, 0, { x: 30, y: 2.5, z: 25 });
  c.step(p, new Set(["Fire"]), 0, 0, { x: 30, y: 2.5, z: 25 });
  c.step(p, new Set(), 0, 0, { x: 30, y: 2.5, z: 25 });
  expect(c.arrows.at(-1)!.origin.x).toBe(30);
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
