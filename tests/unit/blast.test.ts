import { expect, it } from "vitest";
import {
  blastPush,
  blastTuning,
  covered,
  shake,
  soundSpeed,
  travelDelay,
} from "../../src/blast";
import { Combat } from "../../src/combat";
import { spawn } from "../../src/controller";
import { recipes } from "../../src/sound";
import { box } from "../../src/world";

const at = { x: 0, y: 0.2, z: 0 };
const body = (x: number, z = 0) => ({ x, y: 0.9, z });

it("pushes harder close to the blast and not at all past its reach", () => {
  const radius = 4,
    reach = radius * blastTuning.reach;
  const speeds = [0.5, 1.5, 3, 4.5, 6].map((d) => {
    const p = blastPush(at, body(d), radius, []);
    return Math.hypot(p.x, p.z);
  });
  for (let i = 1; i < speeds.length; i++)
    expect(speeds[i]).toBeLessThan(speeds[i - 1]);
  expect(speeds[0]).toBeGreaterThan(blastTuning.push * 0.7);
  expect(blastPush(at, body(reach + 0.1), radius, []).strength).toBe(0);
  // Away from the blast, and a little upward.
  const side = blastPush(at, body(-2, 0), radius, []);
  expect(side.x).toBeLessThan(0);
  expect(side.z).toBeCloseTo(0);
  expect(side.y).toBeGreaterThan(0);
});
it("throws down close in, staggers further out, shoves beyond", () => {
  expect(blastPush(at, body(1), 4, []).effect).toBe("down");
  expect(blastPush(at, body(2.6), 4, []).effect).toBe("stagger");
  expect(blastPush(at, body(4.5), 4, []).effect).toBe("");
});
it("is sheltered by a wall between, but not by the box that holds it", () => {
  const wall = box(1.5, 1.5, 0, 0.3, 3, 4, "#888");
  expect(covered(at, body(3), [wall])).toBe(true);
  expect(covered(at, body(-3), [wall])).toBe(false);
  const open = blastPush(at, body(3), 4, []),
    behind = blastPush(at, body(3), 4, [wall]);
  expect(behind.blocked).toBe(true);
  expect(behind.effect).toBe("");
  expect(Math.hypot(behind.x, behind.z)).toBeCloseTo(
    Math.hypot(open.x, open.z) * blastTuning.shelter,
  );
  // A barrel blowing up from inside is no cover; nor is a crate it pushes.
  const barrel = box(0, 0.55, 0, 0.8, 1.1, 0.8, "#c8402f");
  expect(covered({ x: 0, y: 0.55, z: 0 }, body(3), [barrel])).toBe(false);
  const crate = box(3, 0.6, 0, 1.2, 1.2, 1.2, "#b9834d");
  expect(covered(at, { x: 3, y: 0.6, z: 0 }, [crate])).toBe(false);
});
it("arrives late at a distance, at the speed of sound", () => {
  expect(soundSpeed).toBe(343);
  expect(travelDelay(at, { x: 100, y: 0.2, z: 0 })).toBeCloseTo(0.2915, 3);
  expect(travelDelay(at, at)).toBe(0);
  expect(recipes.blast.travel).toBe(true);
  expect(recipes.blast.deafen).toBeGreaterThan(3);
});
it("shakes less with distance, behind cover and for reduced motion", () => {
  expect(shake(2, true)).toBeGreaterThan(shake(15, true));
  expect(shake(15, true)).toBeGreaterThan(shake(15, false));
  expect(shake(60, true)).toBe(0);
  expect(shake(2, true, true)).toBeLessThan(shake(2, true) * 0.5);
});
it("knocks a player down close to a bomb and shoves one further off", () => {
  const c = new Combat(),
    near = { ...spawn(), x: 0, y: 0, z: -20 },
    far = { ...spawn(), x: 0, y: 0, z: -20 };
  c.explode({ x: 1, y: 0.2, z: -20 });
  c.step(near, new Set(), 0, 0, near);
  expect(near.tr.action).toBe("ProneDive");
  expect(near.vx).toBeLessThan(-5);
  expect(near.grounded).toBe(false);
  c.explode({ x: 5, y: 0.2, z: -20 });
  c.step(far, new Set(), 0, 0, far);
  expect(far.tr.action).not.toBe("ProneDive");
  expect(far.vx).toBeLessThan(0);
  expect(far.vx).toBeGreaterThan(near.vx);
});
