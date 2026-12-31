import { terrainAt } from "../../src/terrain";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  diveAngle,
  diveTuning,
  move,
  spawn,
  type Player,
} from "../../src/controller";
import { heightAt, river, riverDistance, riverZ } from "../../src/nature";
import { current, riverFlow } from "../../src/river";
import { submerged, waterAt } from "../../src/waterBody";
import { installPool, tank } from "../../src/pool";
import { solids, waters } from "../../src/world";

// Swimming in the river south of the town, and under water anywhere.
const x0 = 40,
  z0 = riverZ(x0);
const west = -Math.PI / 2,
  east = Math.PI / 2,
  north = 0;
const at = (x: number, y: number, z: number): Player => ({
  ...spawn(),
  x,
  y,
  z,
  grounded: false,
});
// The terrain as the game's ground probe finds it: no higher than a step
// above the feet.
const ground = (p: Player) => {
  const h = heightAt(p.x, p.z);
  return h <= p.y + (p.grounded ? 0.28 : 0.001) ? h : undefined;
};
const run = (
  p: Player,
  keys: string[],
  yaw: number,
  ticks: number,
  pitch?: number,
) => {
  for (let i = 0; i < ticks; i++)
    move(p, new Set(keys), yaw, false, ground, pitch);
};
const float = river.level - 1.45;

describe("waterAt", () => {
  const before = solids.length;
  beforeAll(() => installPool());
  afterAll(() => {
    solids.splice(before);
    waters.length = 0;
  });
  it("finds the river, deep in the middle and shelving to its banks", () => {
    const mid = waterAt(x0, z0)!;
    expect(mid.tank).toBeUndefined();
    expect(mid.surface).toBe(river.level);
    expect(mid.surface - mid.floor).toBeGreaterThan(4.2);
    expect(mid.surface - mid.floor).toBeLessThan(4.8);
    // It flows west, quickest in the middle.
    expect(mid.flow.x).toBeLessThan(-riverFlow.middle * 0.8);
    expect(Math.hypot(mid.flow.x, mid.flow.z)).toBeCloseTo(riverFlow.middle, 2);
    // Shallower towards the north bank, and dry beyond it.
    let last = mid.surface - mid.floor;
    for (let d = 1; d < river.half + 4; d += 1) {
      const w = waterAt(x0, z0 + d);
      const depth = w ? w.surface - w.floor : 0;
      expect(depth).toBeLessThanOrEqual(last + 1e-6);
      last = depth;
    }
    expect(waterAt(x0, z0 + river.half + 3)).toBeUndefined();
    expect(waterAt(0, 0)).toBeUndefined();
  });
  it("still finds the tank, which is still", () => {
    const w = waterAt(tank.x, tank.z)!;
    expect(w.tank).toBe(tank);
    expect(w.flow).toEqual({ x: 0, z: 0 });
    // A point above the surface is not submerged; one under it is.
    expect(submerged({ x: tank.x, y: tank.surface + 0.2, z: tank.z })).toBe(
      undefined,
    );
    expect(submerged({ x: x0, y: river.level - 1, z: z0 })?.tank).toBe(
      undefined,
    );
    expect(submerged({ x: x0, y: river.level - 1, z: z0 })).toBeTruthy();
  });
});

describe("the river", () => {
  it("breaks a long fall into its deep middle without harm", () => {
    const p = at(x0, 8, z0);
    run(p, [], north, 400);
    expect(p.tr.swim).toBe(true);
    expect(p.health).toBe(100);
    expect(p.y).toBeCloseTo(float, 1);
    // A shorter fall onto the dry bank hurts.
    const bank = at(x0, 0, z0 + river.half + 30);
    bank.y = heightAt(bank.x, bank.z) + 6;
    run(bank, [], north, 200);
    expect(bank.grounded).toBe(true);
    expect(bank.respawns).toBe(0);
    expect(bank.health).toBeLessThan(100);
  });
  it("carries a swimmer downstream, who can still sprint against it", () => {
    const p = at(x0, float, z0);
    run(p, [], north, 2);
    const start = p.x;
    run(p, [], north, 180);
    expect(p.state).toBe("Tread");
    // About the middle's speed for three seconds, westwards.
    expect(start - p.x).toBeGreaterThan(2.4);
    expect(start - p.x).toBeLessThan(4.2);
    // Swimming upstream at a sprint gains ground, plain swimming less so.
    const q = at(x0, float, z0);
    run(q, ["KeyW", "ShiftLeft"], east, 180);
    expect(q.x - x0).toBeGreaterThan(4);
    const r = at(x0, float, z0);
    run(r, ["KeyW"], east, 180);
    expect(r.x - x0).toBeGreaterThan(1);
    expect(r.x - x0).toBeLessThan(q.x - x0);
    // Downstream the two add up.
    const s = at(x0, float, z0);
    run(s, ["KeyW"], west, 180);
    expect(x0 - s.x).toBeGreaterThan(q.x - x0);
  });
  it("is still beyond its banks", () => {
    expect(current(x0, z0 + river.half + 1)).toEqual({ x: 0, z: 0 });
  });
  it("lets a swimmer wade out up the shelving bank", () => {
    // The north bank is towards +z.
    // West of the quarter's quays, where the river runs between fields.
    const x = -240,
      p = at(x, float, riverZ(x));
    run(p, ["KeyW"], north, 2);
    let n = 0;
    for (; n < 900 && (p.tr.swim || !p.grounded); n++)
      move(p, new Set(["KeyW"]), north, false, ground);
    expect(n).toBeLessThan(900);
    expect(p.tr.swim).toBe(false);
    expect(p.y).toBeCloseTo(terrainAt(p.x, p.z), 1);
    // Out of the deep part: where it stands the water is shallow.
    expect(riverDistance(p.x, p.z)).toBeGreaterThan(4);
    // Walking on, it climbs out of the water altogether.
    run(p, ["KeyW"], north, 240);
    expect(p.y).toBeGreaterThan(river.level);
    expect(p.state).not.toBe("Swim");
  });
});

describe("diving along the view", () => {
  it("swims level near the resting pitch and turns with the look past it", () => {
    expect(diveAngle(0.31)).toBe(0);
    expect(diveAngle(diveTuning.rest)).toBe(0);
    expect(diveAngle(1.15)).toBeGreaterThan(1);
    expect(diveAngle(-1.3)).toBeLessThan(-1);
    expect(diveAngle(-1.3)).toBeGreaterThanOrEqual(-diveTuning.most);
  });
  it("dives from the surface looking down and rises looking up", () => {
    const p = at(x0 + 40, float, riverZ(x0 + 40));
    run(p, ["KeyW"], west, 60, 0.31);
    // A level look keeps to the surface.
    expect(p.y).toBeCloseTo(float, 1);
    expect(p.state).toBe("Swim");
    run(p, ["KeyW"], west, 90, 1.1);
    expect(p.state).toBe("Underwater");
    expect(p.y).toBeLessThan(float - 1.2);
    expect(p.swimPitch).toBeGreaterThan(0.3);
    expect(p.breath).toBeLessThan(100);
    // Level under the surface: the depth holds, drifting only slowly up.
    const deep = p.y;
    run(p, ["KeyW"], west, 60, 0.3);
    expect(p.y - deep).toBeGreaterThan(0);
    expect(p.y - deep).toBeLessThan(0.5);
    expect(p.state).toBe("Underwater");
    // Looking up and swimming on comes back to the surface.
    run(p, ["KeyW"], west, 120, -0.9);
    expect(p.y).toBeCloseTo(float, 1);
    expect(p.state).not.toBe("Underwater");
    // C and Space still sink and rise, whatever the look.
    run(p, ["KeyW", "KeyC"], west, 60, -0.9);
    expect(p.y).toBeLessThan(float - 1);
    run(p, ["KeyW", "Space"], west, 90, 1.1);
    expect(p.y).toBeCloseTo(float, 1);
  });
  it("never digs below the river bed", () => {
    const p = at(x0 + 80, float, riverZ(x0 + 80));
    run(p, ["KeyW"], west, 300, 1.15);
    const w = waterAt(p.x, p.z)!;
    expect(p.y).toBeGreaterThanOrEqual(w.floor - 1e-6);
    expect(p.health).toBe(100);
  });
});
