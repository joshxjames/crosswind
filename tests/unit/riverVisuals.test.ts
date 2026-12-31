import { expect, it } from "vitest";
import {
  heightAt,
  river,
  riverDistance,
  riverSlope,
  riverZ,
} from "../../src/nature";
import { current } from "../../src/river";
import {
  acrossPoint,
  course,
  courseLength,
  downstreamAt,
  nearPieces,
  pieceStart,
  riverGlsl,
  sheet,
  strip,
} from "../../src/riverVisuals";
import { foamTile } from "../../src/waterTextures";

it("follows the course src/nature.ts gives, which the shaders copy", () => {
  for (const x of [-2000, -400, -37.5, 0, 250, 1999]) {
    const z = course.terms.reduce(
      (s, [a, b, c]) => s + a * Math.sin(x / b + c),
      course.centre,
    );
    const slope = course.terms.reduce(
      (s, [a, b, c]) => s + (a / b) * Math.cos(x / b + c),
      0,
    );
    expect(z).toBeCloseTo(riverZ(x), 9);
    expect(slope).toBeCloseTo(riverSlope(x), 9);
  }
  expect(riverGlsl).toContain("riverMid");
  expect(riverGlsl).toContain("190.0");
});

it("measures the length along the river, growing downstream to the west", () => {
  let last = -Infinity;
  for (let x = -sheet.extent; x <= sheet.extent; x += 97) {
    const s = courseLength(x);
    expect(s).toBeGreaterThan(last);
    last = s;
    // Its rate is the length of the course per metre of x.
    const d = (courseLength(x + 0.5) - courseLength(x - 0.5)) / 1;
    expect(d).toBeCloseTo(Math.hypot(1, riverSlope(x)), 2);
    expect(downstreamAt(x)).toBe(-s);
  }
});

it("sets points across the river square to its course", () => {
  for (const x of [-300, 0, 180])
    for (const a of [-12, -4, 0, 6, 13]) {
      const p = acrossPoint(x, a);
      expect(riverDistance(p.x, p.z)).toBeCloseTo(Math.abs(a), 1);
      expect(Math.sign(p.z - riverZ(p.x)) * Math.abs(a)).toBeCloseTo(a, 6);
    }
});

it("bakes the bed's depth, the current and the way downstream into the sheet", () => {
  const part = strip(-432, -288, sheet.near, sheet.acrossNear);
  const n = part.positions.length / 3;
  expect(n).toBe((144 / sheet.near + 1) * sheet.acrossNear);
  expect(part.flow.length).toBe(n * 4);
  expect(part.way.length).toBe(n * 2);
  expect(Math.max(...part.indices)).toBe(n - 1);
  let deep = 0;
  for (let i = 0; i < n; i++) {
    const x = part.positions[i * 3],
      y = part.positions[i * 3 + 1],
      z = part.positions[i * 3 + 2];
    expect(y).toBe(river.level);
    const [across, , depth, speed] = part.flow.slice(i * 4, i * 4 + 4);
    expect(Math.abs(across)).toBeLessThanOrEqual(sheet.reach + 1e-9);
    expect(depth).toBeCloseTo(river.level - heightAt(x, z), 9);
    const c = current(x, z);
    expect(speed).toBeCloseTo(Math.hypot(c.x, c.z), 9);
    // Downstream is westward.
    expect(part.way[i * 2]).toBeLessThan(0);
    deep = Math.max(deep, depth);
  }
  // Deepest in the middle, and wide enough to reach dry ground at the banks.
  expect(deep).toBeGreaterThan(2);
  const edge = part.flow[2];
  expect(edge).toBeLessThan(0.2);
  // The middle is quicker than the banks.
  const mid = Math.floor(sheet.acrossNear / 2);
  expect(part.flow[mid * 4 + 3]).toBeGreaterThan(part.flow[1 * 4 + 3]);
});

it("draws the river in full only in pieces about the camera near it", () => {
  const near = nearPieces(10, riverZ(10) + 30)!;
  expect(pieceStart(near.first)).toBeLessThanOrEqual(10 - 2 * sheet.piece);
  expect(pieceStart(near.last + 1)).toBeGreaterThanOrEqual(
    10 + 2 * sheet.piece,
  );
  expect(nearPieces(0, 600)).toBeUndefined();
  // The pieces tile the whole river exactly, so the coarse sheet's samples
  // fall on their ends.
  const count = (2 * sheet.extent) / sheet.piece;
  expect(Number.isInteger(count)).toBe(true);
  expect(sheet.piece % sheet.far).toBe(0);
  expect(sheet.piece % sheet.near).toBe(0);
  expect(nearPieces(sheet.extent - 1, riverZ(sheet.extent - 1))!.last).toBe(
    count - 1,
  );
});

it("makes a foam texture with a lace and noise in every channel", () => {
  const size = 32,
    t = foamTile(size, 6);
  expect(t.length).toBe(size * size * 4);
  for (const c of [0, 1, 2]) {
    let lo = 255,
      hi = 0;
    for (let i = c; i < t.length; i += 4) {
      lo = Math.min(lo, t[i]);
      hi = Math.max(hi, t[i]);
    }
    expect(hi - lo).toBeGreaterThan(60);
  }
});
