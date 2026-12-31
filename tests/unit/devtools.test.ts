import { expect, it } from "vitest";
import {
  boxEdges,
  chunkLines,
  climbable,
  collect,
  cone,
  corners,
  count,
  layers,
  sightHalfAngle,
  type Layer,
} from "../../src/debugShapes";
import { places } from "../../src/devtools";
import { onLand, walkable } from "../../src/riverside";
import { box, solids } from "../../src/world";
import { camera } from "../../src/camera";
import { Combat, restoreRange } from "../../src/combat";
import { Patrol } from "../../src/patrol";
import { Navigation } from "../../src/navigation";
import { spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { installRides } from "../../src/rides";
import { installProps } from "../../src/props";
import { installPool } from "../../src/pool";
import { installSites } from "../../src/inventory";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);
it("draws a box with the edges the renderer and collision give it", () => {
  const plain = box(1, 2, 3, 4, 2, 6, "#fff");
  const k = corners(plain);
  expect(Math.min(...k.map((c) => c.x))).toBe(-1);
  expect(Math.max(...k.map((c) => c.y))).toBe(3);
  expect(Math.max(...k.map((c) => c.z))).toBe(6);
  const edges = boxEdges(plain);
  expect(edges).toHaveLength(12);
  // Every edge runs along one axis and has the box's size along it.
  const lengths = edges
    .map(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
    .sort((a, b) => a - b);
  expect(lengths).toEqual([2, 2, 2, 2, 4, 4, 4, 4, 6, 6, 6, 6]);
  // A tipped ramp: the camera boom stops on the surface the corners describe.
  const ramp = solids.find((b) => b.angle)!;
  const top = corners(ramp).filter((c) => c.y > ramp.y);
  expect(top).toHaveLength(4);
  const mid = {
    x: top.reduce((s, c) => s + c.x, 0) / 4,
    y: top.reduce((s, c) => s + c.y, 0) / 4,
    z: top.reduce((s, c) => s + c.z, 0) / 4,
  };
  const player = { ...spawn(), x: mid.x, y: mid.y + 1, z: mid.z };
  // A boom pointed straight down from above stops at the surface plus the
  // camera's padding.
  const eye = camera(player, 0, -(Math.PI / 2 - 1e-4), 6);
  expect(eye.y).toBeGreaterThan(mid.y);
  expect(eye.y - mid.y).toBeLessThan(0.5);
  // A quarter-turned box swaps its width and depth on the ground.
  const turned = { ...box(0, 0, 0, 2, 1, 6, "#fff"), cross: true };
  const xs = corners(turned).map((c) => c.x),
    zs = corners(turned).map((c) => c.z);
  close(Math.max(...xs) - Math.min(...xs), 6);
  close(Math.max(...zs) - Math.min(...zs), 2);
});
it("finds the ledges the climbing code could use", () => {
  // The first roof step, 0.9 m high, is in reach from the yard floor.
  const p = { x: 0, y: 0, z: 4 };
  const found = climbable(p, 3);
  expect(found.some((b) => b.z === 6 && b.h === 0.9)).toBe(true);
  // Nothing tipped, special, too low or out of reach.
  for (const b of found) {
    expect(b.angle).toBe(0);
    expect(b.feature).toBeUndefined();
    expect(b.y + b.h / 2).toBeGreaterThanOrEqual(0.31);
    expect(b.y - b.h / 2).toBeLessThanOrEqual(1.8);
  }
  // From the top of that step, the step itself is no longer a ledge.
  expect(climbable({ x: 0, y: 0.9, z: 6 }, 1).some((b) => b.z === 6)).toBe(
    false,
  );
});
it("draws a sight cone that matches the agent's view", () => {
  const lines = cone({ x: 0, y: 0, z: 0 }, 0, 16, 8);
  expect(lines).toHaveLength(10);
  // The two sides are as long as the view range and as wide as the angle.
  for (const [a, b] of lines.slice(0, 2))
    close(Math.hypot(b.x - a.x, b.z - a.z), 16);
  const side = lines[1][1];
  close(Math.atan2(side.x, side.z), sightHalfAngle);
  close(Math.cos(sightHalfAngle), 0.48);
});
it("draws the chunk grid on 32 metre lines around the player", () => {
  const lines = chunkLines({ x: 40, y: 0, z: -10 }, 1);
  expect(lines).toHaveLength(8);
  for (const [a, b] of lines) {
    if (a.x === b.x) expect(Math.abs(a.x % 32)).toBe(0);
    else expect(Math.abs(a.z % 32)).toBe(0);
  }
  expect(lines[0][0].x).toBe(0);
});
it("collects only the layers asked for, near the player", () => {
  installCity();
  restoreRange();
  const c = new Combat();
  c.patrol = new Patrol(c);
  const p = { ...spawn(), z: -12 },
    eye = { x: 0, y: 2.5, z: -17 };
  expect(
    c.build.place(
      { slot: 0, turn: 0, mat: 0, x: 20, z: -14, y: 0 },
      { ...spawn(), x: 20, z: -18 },
    ),
  ).toBeTruthy();
  // Patrol sight checks go through the recorded casts.
  c.rays = [];
  for (let i = 0; i < 12; i++) c.step(p, new Set(), 0, 0, eye);
  expect(c.rays.length).toBeGreaterThan(0);
  const recorded = c.rays.splice(0);
  const none = collect(new Set(), { p, eye, combat: c, rays: recorded });
  expect(count(none)).toBe(0);
  const all = new Set<Layer>(layers);
  const shapes = collect(all, {
    p,
    eye,
    combat: c,
    rays: recorded,
    links: new Navigation().around(p, 3),
  });
  for (const layer of layers)
    expect(shapes[layer]?.length ?? 0, layer).toBeGreaterThan(0);
  // Colliders: nothing from the far side of the world.
  for (const [a] of shapes.colliders!)
    expect(Math.abs(a.x - p.x) < 60 && Math.abs(a.z - p.z) < 60).toBe(true);
  // One built piece has five sockets of three strokes each.
  expect(shapes.sockets).toHaveLength(15);
  // A cone for each living hostile, none for the civilian.
  expect(shapes.detection).toHaveLength(4 * 10);
  // A crouched player is seen from closer.
  const low = collect(new Set<Layer>(["detection"]), {
    p: { ...p, height: 1.2 },
    eye,
    combat: c,
    rays: [],
  });
  const reach = (s: typeof low) => {
    const [a, b] = s.detection![0];
    return Math.hypot(b.x - a.x, b.z - a.z);
  };
  close(reach(low), reach(shapes) * 0.62);
});
it("lists teleport places inside the world and clear of geometry", () => {
  installCity();
  installRides();
  installProps();
  installPool();
  installSites();
  for (const place of places) {
    const { x, y, z } = place.at;
    // The player's body, standing there, overlaps no solid.
    const inside = solids.filter((b) => {
      if (b.w >= 200) return false;
      const k = corners(b),
        lo = (axis: "x" | "y" | "z") => Math.min(...k.map((c) => c[axis])),
        hi = (axis: "x" | "y" | "z") => Math.max(...k.map((c) => c[axis]));
      return (
        x + 0.32 > lo("x") &&
        x - 0.32 < hi("x") &&
        z + 0.32 > lo("z") &&
        z - 0.32 < hi("z") &&
        y + 0.01 < hi("y") &&
        y + 1.81 > lo("y")
      );
    });
    expect(inside, place.name).toEqual([]);
    // Inside the walls, or out of the South Gate in the riverside quarter.
    if (!walkable(x, z) && !onLand(x, z, 1)) {
      expect(Math.abs(place.at.x), place.name).toBeLessThan(126);
      expect(Math.abs(place.at.z), place.name).toBeLessThan(126);
    }
    expect(place.at.y).toBeGreaterThanOrEqual(0);
  }
  expect(new Set(places.map((p) => p.name)).size).toBe(places.length);
});
