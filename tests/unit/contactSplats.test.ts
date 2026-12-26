import { expect, it } from "vitest";
import {
  falloff,
  footprint,
  shadeAt,
  splat,
  splatFor,
  splatGrid,
  supportOf,
} from "../../src/contactSplats";
import { box } from "../../src/world";

const ground = box(0, -0.5, 0, 256, 1, 256, "#888");

it("sizes a box's footprint by its turn and tilt", () => {
  const b = box(2, 0.6, 3, 1.2, 1.2, 1.2, "#b9834d");
  expect(footprint(b)).toEqual({
    x: 2,
    z: 3,
    hw: 0.6,
    hd: 0.6,
    foot: 0,
    h: 1.2,
  });
  // Turned across, width and depth swap.
  const wall = { ...box(0, 1.5, 0, 4, 3, 0.2, "#777"), cross: true };
  expect(footprint(wall).hw).toBeCloseTo(0.1, 9);
  expect(footprint(wall).hd).toBeCloseTo(2, 9);
  // A ramp's run shortens and its feet drop as it tilts.
  const ramp = box(0, 1, 0, 2, 0.2, 4, "#777", Math.PI / 6);
  const f = footprint(ramp);
  expect(f.hd * 2).toBeLessThan(4);
  expect(f.foot).toBeLessThan(1 - 0.1);
});

it("finds the floor a box stands on and leaves out itself", () => {
  const slab = box(0, 0.125, 0, 4, 0.25, 4, "#777"),
    wall = box(0, 1.75, -1.9, 4, 3, 0.2, "#777"),
    beam = box(0, 3.1, -1.9, 4, 0.2, 0.2, "#777");
  const solids = [ground, slab, wall, beam];
  expect(supportOf(footprint(wall), solids, wall)).toBe(slab);
  // The beam over the wall is not a floor for it.
  expect(supportOf(footprint(slab), solids, slab)).toBe(ground);
  // Nothing under a box off the edge of the world.
  expect(supportOf(footprint(box(400, 0.5, 0, 1, 1, 1, "#777")), solids)).toBe(
    undefined,
  );
});

it("darkens more under taller boxes and fades as they stand clear", () => {
  const at = (y: number, h: number) =>
    splatFor(footprint(box(0, y + h / 2, 0, 1, h, 1, "#777")), ground);
  const low = at(0, 0.25)!,
    tall = at(0, 3)!;
  expect(tall.strength).toBeGreaterThan(low.strength);
  expect(tall.margin).toBeGreaterThan(low.margin);
  expect(tall.strength).toBeLessThan(0.55);
  // Strength never exceeds what the shade can carry, margins stay sane.
  for (let h = 0.05; h < 12; h += 0.25) {
    expect(splat.strength(h)).toBeLessThanOrEqual(0.5);
    expect(splat.margin(h, 0)).toBeGreaterThanOrEqual(0.3);
    expect(splat.margin(h, 0)).toBeLessThanOrEqual(0.9);
  }
  // Raised, the mark is lighter and wider, and gone high up.
  const lifted = at(0.4, 1.2)!,
    resting = at(0, 1.2)!;
  expect(lifted.strength).toBeLessThan(resting.strength);
  expect(lifted.margin).toBeGreaterThan(resting.margin);
  expect(at(1.5, 1.2)).toBeUndefined();
});

it("shades darkest at the footprint's edge, open floor beyond the margin", () => {
  const s = splatFor(footprint(box(0, 0.6, 0, 1.2, 1.2, 1.2, "#777")), ground)!;
  expect(falloff(0)).toBe(1);
  expect(falloff(1)).toBe(0);
  expect(shadeAt(s, 0.6, 0)).toBeCloseTo(1 - s.strength, 9);
  expect(shadeAt(s, 0.6 + s.margin, 0)).toBe(1);
  expect(shadeAt(s, 0.6 + s.margin / 2, 0)).toBeGreaterThan(1 - s.strength);
  // A corner is lighter than the middle of a side the same distance out.
  const out = 0.6 + s.margin * 0.3;
  expect(shadeAt(s, out, out)).toBeGreaterThan(shadeAt(s, out, 0));
});

it("cuts the splat to the top of the floor it stands on", () => {
  const slab = box(0, 0.125, 0, 2, 0.25, 2, "#777");
  // A post at the slab's corner: the splat keeps to the slab.
  const post = box(0.8, 1.75, 0.8, 0.35, 3, 0.35, "#777");
  const s = splatFor(footprint(post), slab)!;
  expect(s.y).toBeCloseTo(0.25, 9);
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  splatGrid(s, 0.06, positions, colors, indices);
  expect(positions.length).toBe(64 * 3);
  expect(colors.length).toBe(64 * 4);
  // 48 quads: the footprint's middle is left out.
  expect(indices.length).toBe(48 * 6);
  for (let i = 0; i < positions.length; i += 3) {
    expect(Math.abs(positions[i])).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.abs(positions[i + 2])).toBeLessThanOrEqual(1 + 1e-9);
    expect(positions[i + 1]).toBeCloseTo(0.31, 9);
  }
  for (const c of colors) {
    expect(c).toBeGreaterThan(0.4);
    expect(c).toBeLessThanOrEqual(1);
  }
});
