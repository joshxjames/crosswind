import { afterEach, beforeEach, expect, it } from "vitest";
import { move, radius, spawn, type Player } from "../../src/controller";
import { box, solids, type Box } from "../../src/world";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";
import {
  body,
  capsule,
  clipPhase,
  handWeight,
  planted,
  wallRoll,
  warpClip,
  type Warp,
} from "../../src/parkourWarp";
import {
  ParkourPose,
  flipClear,
  toModel,
  toWorld,
  wallReach,
} from "../../src/parkourPose";
import { index, makeRig, restPose, solve, type Vec } from "../../src/skeleton";

// A bare floor, so nothing from the yard gets in the way.
let saved: Box[] = [];
beforeEach(() => {
  saved = solids.splice(0);
  solids.push(box(0, -0.5, 0, 256, 1, 256, "#adbdc6"));
});
afterEach(() => {
  solids.splice(0, solids.length, ...saved);
});
const rig = makeRig();
const keys = (s: string) => new Set([...s.split(" ").filter(Boolean), "Run"]);
const gap = (a: Vec, b: { x: number; y: number; z: number }) =>
  Math.hypot(a[0] - b.x, a[1] - b.y, a[2] - b.z);

it("keeps the capsule radius in step with the controller", () => {
  expect(capsule).toBe(radius);
});

// Runs a vault or mantle over an obstacle `height` high and `depth` deep
// whose near face is `near` metres ahead, approached at `speed` m/s and
// `angle` radians off square, drawing the figure every tick. Returns the
// worst miss of the planted wrists from their plant points and the plan.
function vault(height: number, depth: number, near: number, speed: number) {
  const p: Player = { ...spawn(), x: 0.3, z: 0 };
  solids.push(box(0, height / 2, near + depth / 2, 4, height, depth, "#fff"));
  p.facing = 0.3;
  p.vx = speed * Math.sin(0.3);
  p.vz = speed * Math.cos(0.3);
  move(p, keys("KeyE"), 0, false);
  const w = p.tr.grip?.warp as Warp;
  expect(w, `${height} ${depth} ${near}`).toBeDefined();
  // The plan starts where the feet took off.
  expect(gap([w.from.x, w.from.y, w.from.z], body(w, 0))).toBeLessThan(1e-9);
  const parkour = new ParkourPose(),
    pose = restPose();
  let worst = 0,
    plants = 0;
  const draw = (k: number) => {
    sample(clips[warpClip(w.kind)], clipPhase(w, k), rig, pose);
    const at = parkour.apply(rig, pose, p, 1 / 60),
      origin = { x: p.x + at.x, y: p.y + at.y, z: p.z + at.z },
      joints = solve(rig, pose).at;
    if (planted(w, k) < 1) return origin;
    plants++;
    for (const h of w.hands) {
      const wrist = toWorld(
        origin,
        p.facing,
        at.roll,
        joints[h.side < 0 ? index.LeftHand : index.RightHand],
      );
      worst = Math.max(worst, gap(wrist, h.at));
    }
    return origin;
  };
  draw(w.tick / w.ticks);
  while (p.tr.grip) {
    const k = w.tick / w.ticks;
    if (k > 0) draw(k);
    move(p, keys(""), 0, false);
  }
  // It ran to the end, and stopped on the landing spot, square on.
  expect(w.tick).toBe(w.ticks);
  expect(
    Math.hypot(p.x - w.land.x, p.y - w.land.y, p.z - w.land.z),
  ).toBeLessThan(1e-9);
  expect(handWeight(w, 1)).toBe(0);
  expect(p.facing).toBeCloseTo(0, 9);
  // The feet then stand on the floor there.
  move(p, keys(""), 0, false);
  expect(p.grounded).toBe(true);
  expect(p.y).toBeCloseTo(w.land.y, 2);
  expect(plants).toBeGreaterThan(1);
  return { worst, w, p };
}

it("warps vaults so the hands land on the edge and the feet on the landing", () => {
  const kinds = new Set<string>();
  for (const height of [0.4, 0.7, 1.0, 1.3, 1.5])
    for (const depth of [0.3, 0.7, 1.15])
      for (const near of [0.36, 0.6, 0.85])
        for (const speed of [0, 5, 8]) {
          solids.splice(1);
          const { worst, w, p } = vault(height, depth, near, speed);
          kinds.add(w.kind);
          expect(worst, `${w.kind} ${height} ${depth} ${near}`).toBeLessThan(
            0.02,
          );
          // Beyond the obstacle, on the floor.
          expect(p.z).toBeGreaterThan(near + depth + radius);
          expect(w.land.y).toBe(0);
        }
  expect([...kinds].sort()).toEqual([
    "HighVault",
    "LowVault",
    "SprintVault",
    "StepOver",
  ]);
});

it("warps a mantle from the run onto a deep top too low to hang from", () => {
  for (const height of [0.8, 1.2, 1.5])
    for (const near of [0.4, 0.8])
      for (const speed of [0, 5]) {
        solids.splice(1);
        const { worst, w, p } = vault(height, 3, near, speed);
        expect(w.kind).toBe("RunMantle");
        expect(worst).toBeLessThan(0.02);
        // Standing on the top, in from the edge.
        expect(p.y).toBeCloseTo(height, 5);
        expect(p.z).toBeGreaterThan(near + radius);
      }
});

it("leans the body out from a wall run along the wall's normal", () => {
  expect(wallRoll(3)).toBe(35);
  expect(wallRoll(9)).toBe(55);
  // A wall on each side of the yard, run along both ways.
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    for (const way of [-1, 1]) {
      solids.splice(1);
      // The face 0.7 m from the player along (x, z), into the wall.
      const wall = box(x * 2.7, 3, z * 2.7, z ? 30 : 4, 6, x ? 30 : 4, "#fff");
      solids.push(wall);
      const p: Player = { ...spawn(), x: 0, z: 0 };
      // Running at 15 degrees into the wall, along it `way`.
      const along = { x: z * way, z: -x * way },
        a = (15 * Math.PI) / 180,
        speed = 6.5;
      p.vx = speed * (along.x * Math.cos(a) + x * Math.sin(a));
      p.vz = speed * (along.z * Math.cos(a) + z * Math.sin(a));
      p.facing = Math.atan2(p.vx, p.vz);
      move(p, keys("KeyW"), 0, true);
      expect(p.state, `${x} ${z} ${way}`).toBe("WallRun");
      const parkour = new ParkourPose(),
        pose = restPose();
      let at = { x: 0, y: 0, z: 0, roll: 0 };
      for (let i = 0; i < 30; i++) {
        move(p, keys("KeyW"), 0, false);
        expect(p.state).toBe("WallRun");
        sample(clips.wallRun, (i / 30) % 1, rig, pose);
        at = parkour.apply(rig, pose, p, 1 / 60);
      }
      // Faces along the wall, the way it runs.
      expect(
        Math.sin(p.facing) * along.x + Math.cos(p.facing) * along.z,
      ).toBeCloseTo(1, 6);
      // Up tilts out from the wall, in the plane of its normal.
      const up = toWorld({ x: 0, y: 0, z: 0 }, p.facing, at.roll, [0, 1, 0]),
        out = -(up[0] * x + up[2] * z),
        tilt = (Math.asin(out) * 180) / Math.PI;
      expect(tilt).toBeGreaterThan(34);
      expect(tilt).toBeLessThan(56);
      expect(tilt).toBeCloseTo(wallRoll(speed), 0);
      expect(Math.abs(up[0] * along.x + up[2] * along.z)).toBeLessThan(1e-9);
      // The lower foot is set on the face, the wall-side hand closer to it
      // than the other.
      const origin = { x: p.x + at.x, y: p.y + at.y, z: p.z + at.z },
        joints = solve(rig, pose).at,
        plane = wall.x * x + wall.z * z - 2,
        depth = (j: number) => {
          const v = toWorld(origin, p.facing, at.roll, joints[j]);
          return plane - (v[0] * x + v[2] * z);
        };
      expect(
        Math.abs(
          Math.min(depth(index.LeftFoot), depth(index.RightFoot)) -
            wallReach.ankle,
        ),
      ).toBeLessThan(0.025);
      expect(depth(index.LeftFoot)).toBeGreaterThan(wallReach.ankle - 0.01);
      expect(depth(index.RightFoot)).toBeGreaterThan(wallReach.ankle - 0.01);
      const right = x * Math.cos(p.facing) - z * Math.sin(p.facing) > 0,
        [near, far] = right
          ? [index.RightHand, index.LeftHand]
          : [index.LeftHand, index.RightHand];
      expect(depth(near)).toBeLessThan(depth(far));
      expect(depth(near)).toBeGreaterThan(0);
      // The roll is the figure's alone: the gameplay height only rises.
      expect(
        toModel(
          origin,
          p.facing,
          at.roll,
          toWorld(origin, p.facing, at.roll, [0.1, 0.2, 0.3]),
        )[1],
      ).toBeCloseTo(0.2, 9);
    }
});

it("takes a wall run from up to 2 m off the wall and at a steep angle", () => {
  for (const [gap, degrees] of [
    [1.8, 15],
    [0.9, 55],
    [1.2, 0],
  ]) {
    solids.splice(1);
    // The face `gap` from the middle of the player along +x.
    solids.push(box(gap + 2, 3, 0, 4, 6, 30, "#fff"));
    const p: Player = { ...spawn(), x: 0, z: -6 };
    const a = (degrees * Math.PI) / 180,
      speed = 6.5;
    p.vx = speed * Math.sin(a);
    p.vz = speed * Math.cos(a);
    p.facing = Math.atan2(p.vx, p.vz);
    move(p, keys("KeyW"), 0, true);
    expect(p.state, `${gap} m at ${degrees}`).toBe("WallRun");
    for (let i = 0; i < 30; i++) move(p, keys("KeyW"), 0, false);
    expect(p.state).toBe("WallRun");
  }
  // Too far off, or heading nearly straight at the wall, it is no run.
  for (const [gap, degrees] of [
    [2.6, 15],
    [0.9, 75],
  ]) {
    solids.splice(1);
    solids.push(box(gap + 2, 3, 0, 4, 6, 30, "#fff"));
    const p: Player = { ...spawn(), x: 0, z: -6 };
    const a = (degrees * Math.PI) / 180;
    p.vx = 6.5 * Math.sin(a);
    p.vz = 6.5 * Math.cos(a);
    move(p, keys("KeyW"), 0, true);
    expect(p.state, `${gap} m at ${degrees}`).not.toBe("WallRun");
  }
});

it("comes off the end of a wall run without climbing unless the grab key is held", () => {
  for (const sprint of ["Run", "ShiftLeft"])
    for (const degrees of [2, 10, 30, 45, 60]) {
      const run = (grab: string) => {
        solids.splice(1);
        // A wall with a ledge every storey, its face 0.6 m off along +x.
        solids.push(box(3.6, 6, 0, 6, 12, 80, "#fff"));
        const a = (degrees * Math.PI) / 180,
          v = sprint === "Run" ? 6 : 9;
        const p: Player = {
          ...spawn(),
          z: -30,
          vx: v * Math.sin(a),
          vz: v * Math.cos(a),
          facing: a,
        };
        const seen = new Map<string, number>();
        for (let i = 0; i < 90; i++) {
          move(p, keys("KeyW " + sprint + grab), a, i === 1);
          if (!seen.has(p.state)) seen.set(p.state, p.facing);
        }
        return seen;
      };
      const free = run("");
      expect(free.has("WallRun"), `${sprint} ${degrees}`).toBe(true);
      for (const s of ["Climb", "LedgeHang", "Mantle", "Shimmy"])
        expect(free.has(s), `${sprint} ${degrees} ${s}`).toBe(false);
      // With it held the run ends in a hang, square to the wall.
      const held = run(" KeyE");
      expect(held.has("Climb")).toBe(true);
      expect(Math.sin(held.get("Climb")!)).toBeCloseTo(1, 6);
    }
});

it("still runs a wall with the grab key, sprint and a sidestep", () => {
  const p: Player = { ...spawn(), x: 0, z: 0, vx: 6 };
  solids.push(box(0, 3, 1.4, 30, 6, 2, "#fff"));
  for (let i = 0; i < 5; i++) move(p, keys("KeyE KeyD ShiftLeft"), 0, false);
  expect(p.state).toBe("WallRun");
  // Facing along the wall, to the right of facing it.
  expect(Math.sin(p.facing)).toBeCloseTo(1, 6);
});

// Every tick of a flip or an aerial, the hands drawn at least the clearance
// above the floor under the figure.
function flipHands(p: Player, held: string) {
  const parkour = new ParkourPose(),
    pose = restPose();
  let ticks = 0,
    lowest = Infinity;
  for (let i = 0; i < 200 && !(p.grounded && ticks); i++) {
    move(p, keys(held), 0, false);
    const state = p.state;
    if (!["Flip", "Aerial", "AerialRight"].includes(state)) continue;
    ticks++;
    const clip = { Flip: "flip", Aerial: "aerial", AerialRight: "aerialRight" }[
      state
    ]!;
    sample(clips[clip], 1 - p.flip / p.flipTicks, rig, pose);
    const at = parkour.apply(rig, pose, p, 1 / 60),
      joints = solve(rig, pose).at,
      floor = solids
        .filter(
          (b) =>
            Math.abs(p.x - b.x) <= b.w / 2 &&
            Math.abs(p.z - b.z) <= b.d / 2 &&
            b.y + b.h / 2 <= p.y + 0.05,
        )
        .reduce((h, b) => Math.max(h, b.y + b.h / 2), -Infinity);
    for (const hand of [index.LeftHand, index.RightHand])
      lowest = Math.min(
        lowest,
        p.y + at.y + joints[hand][1] - (floor + flipClear.hand),
      );
  }
  return { ticks, lowest };
}
function sprintJump() {
  const p: Player = { ...spawn(), z: -60 };
  for (let i = 0; i < 90; i++) move(p, keys("KeyW ShiftLeft"), 0, false);
  move(p, keys("KeyW ShiftLeft"), 0, true);
  for (let i = 0; i < 30 && p.grounded; i++)
    move(p, keys("KeyW ShiftLeft"), 0, false);
  expect(p.grounded).toBe(false);
  return p;
}

it("keeps the hands clear of the ground through flips and aerials", () => {
  for (const [side, state] of [
    ["", "Flip"],
    ["KeyA", "Aerial"],
    ["KeyD", "AerialRight"],
  ]) {
    const p = sprintJump();
    move(p, keys(`KeyW ShiftLeft ${side} KeyF`), 0, false);
    expect(p.state).toBe(state);
    const { ticks, lowest } = flipHands(p, `KeyW ShiftLeft ${side}`);
    expect(ticks).toBeGreaterThan(20);
    expect(lowest, state).toBeGreaterThan(-0.005);
  }
  // Off a low edge the flip is timed to the drop: the hands clear of the
  // top, then of the floor below.
  solids.push(box(0, 1, 0, 8, 2, 8, "#fff"));
  const p: Player = { ...spawn(), y: 2, z: 1 };
  const { ticks, lowest } = flipHands(p, "KeyW");
  expect(ticks).toBeGreaterThan(20);
  expect(lowest).toBeGreaterThan(-0.005);
});

it("needs a sidestep and a little speed for an aerial", () => {
  const still: Player = spawn();
  move(still, keys(""), 0, true);
  for (let i = 0; i < 30 && still.grounded; i++)
    move(still, keys(""), 0, false);
  move(still, keys("KeyD KeyF"), 0, false);
  expect(still.state).not.toBe("AerialRight");
});
