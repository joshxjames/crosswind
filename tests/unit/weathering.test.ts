import { expect, it } from "vitest";
import {
  perlin,
  pfbm,
  tangentNormal,
  worley,
  type Pixels,
} from "../../src/textures";
import { recipes } from "../../src/surfaceRecipes";
import { contact, half, heightField } from "../../src/weathering";
import { presets, resolve, defaultCustom } from "../../src/quality";
import { box, type Box } from "../../src/world";

it("makes Perlin and Worley noise that wraps at the tile's edge", () => {
  for (const [px, py] of [
    [4, 4],
    [6, 15],
  ]) {
    let lo = 1,
      hi = 0,
      sum = 0;
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      // The far edge is the near edge again.
      expect(perlin(0, t, px, py, 7)).toBeCloseTo(perlin(1, t, px, py, 7), 9);
      expect(perlin(t, 0, px, py, 7)).toBeCloseTo(perlin(t, 1, px, py, 7), 9);
      expect(pfbm(0, t, px, py, 3, 7)).toBeCloseTo(pfbm(1, t, px, py, 3, 7), 9);
      for (let j = 0; j < 64; j++) {
        const n = perlin(t, j / 64, px, py, 7);
        lo = Math.min(lo, n);
        hi = Math.max(hi, n);
        sum += n;
      }
    }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    // Real variation round a middle of a half.
    expect(hi - lo).toBeGreaterThan(0.4);
    expect(sum / (65 * 64)).toBeCloseTo(0.5, 1);
    // Smooth: neighbouring samples are close.
    expect(
      Math.abs(perlin(0.3, 0.3, px, py, 7) - perlin(0.301, 0.3, px, py, 7)),
    ).toBeLessThan(0.02);
  }
  for (let i = 0; i <= 32; i++) {
    const t = i / 32,
      a = worley(0, t, 9, 3),
      b = worley(1, t, 9, 3);
    expect(a.f1).toBeCloseTo(b.f1, 9);
    expect(a.id).toBe(b.id);
    expect(a.f1).toBeLessThanOrEqual(a.f2);
  }
});
it("packs tangent-space normals of unit length", () => {
  expect(tangentNormal(0, 0)).toEqual([128, 128, 255]);
  for (const [dx, dy] of [
    [0.3, -0.2],
    [-2, 1.5],
    [8, 8],
    [0, -0.01],
  ]) {
    const n = tangentNormal(dx, dy).map((c) => c / 127.5 - 1);
    expect(Math.hypot(...n)).toBeCloseTo(1, 1);
    // Leans away from the rise, and always faces out of the surface.
    if (Math.abs(dx) > 0.05) expect(Math.sign(n[0])).toBe(-Math.sign(dx));
    expect(n[2]).toBeGreaterThan(0);
  }
});
// Decoded length of every normal, and the worst seam against the worst
// step inside, on one channel.
function check(p: Pixels, channel: number) {
  const w = p.size,
    h = p.rows ?? p.size,
    at = (x: number, y: number) => p.data[(y * w + x) * 4 + channel];
  let inside = 0,
    seam = 0;
  for (let y = 0; y < h; y++) {
    seam = Math.max(seam, Math.abs(at(0, y) - at(w - 1, y)));
    for (let x = 1; x < w; x++)
      inside = Math.max(inside, Math.abs(at(x, y) - at(x - 1, y)));
  }
  for (let x = 0; x < w; x++) {
    seam = Math.max(seam, Math.abs(at(x, 0) - at(x, h - 1)));
    for (let y = 1; y < h; y++)
      inside = Math.max(inside, Math.abs(at(x, y) - at(x, y - 1)));
  }
  return { seam, inside };
}
it(
  "gives every surface unit normals, and maps of roughness and occlusion that tile",
  { timeout: 60000 },
  () => {
    for (const [kind, { make }] of Object.entries(recipes)) {
      const s = make(64),
        n = s.normal.data,
        packed = s.surface.data;
      for (let i = 0; i < n.length; i += 4) {
        const l = Math.hypot(
          n[i] / 127.5 - 1,
          n[i + 1] / 127.5 - 1,
          n[i + 2] / 127.5 - 1,
        );
        expect(Math.abs(l - 1), kind).toBeLessThan(0.02);
      }
      // Normals, occlusion and roughness wrap as the colour does.
      for (const [image, c] of [
        [s.normal, 0],
        [s.normal, 1],
        [s.surface, 0],
        [s.surface, 1],
      ] as const) {
        const { seam, inside } = check(image, c);
        expect(seam, kind).toBeLessThanOrEqual(inside * 1.1 + 1);
      }
      // Roughness varies over the face: worn, grimy, mottled; and the
      // hollows are occluded somewhere.
      let lo = 255,
        hi = 0,
        dark = 255;
      for (let i = 0; i < packed.length; i += 4) {
        lo = Math.min(lo, packed[i + 1]);
        hi = Math.max(hi, packed[i + 1]);
        dark = Math.min(dark, packed[i]);
      }
      expect(hi - lo, kind).toBeGreaterThan(kind === "glass" ? 8 : 20);
      expect(dark, kind).toBeLessThan(kind === "glass" ? 256 : 235);
    }
  },
);
it("occludes the joints of masonry more than the faces of its stones", () => {
  const s = recipes.ashlar.make(128),
    n = s.normal.data,
    p = s.surface.data;
  let low = 0,
    lowN = 0,
    high = 0,
    highN = 0;
  for (let i = 0; i < n.length; i += 4) {
    if (n[i + 3] < 90) {
      low += p[i];
      lowN++;
    } else if (n[i + 3] > 150) {
      high += p[i];
      highN++;
    }
  }
  expect(low / lowN).toBeLessThan(high / highN - 20);
});
const field = (boxes: Box[]) =>
  heightField(boxes, { x0: -16, z0: -16, size: 64, cell: 0.5 });
const sample = (f: ReturnType<typeof field>, x: number, z: number) => {
  const i = Math.floor((x - f.x0) / f.cell),
    j = Math.floor((z - f.z0) / f.cell),
    k = (j * f.size + i) * 4;
  return [f.data[k], f.data[k + 1], f.data[k + 2]] as const;
};
it("bakes a height field that grounds walls and leaves open ground clear", () => {
  const ground = box(0, -0.5, 0, 256, 1, 256, "#adbdc6"),
    house = box(0, 5, 0, 6, 10, 6, "#cfbfac"),
    f = field([ground, house]);
  const strength = [0.75, 0.3] as const,
    at = (x: number, z: number, y: number) =>
      contact(sample(f, x, z), y, strength);
  // The street at the foot of the wall is darkened, open ground is not.
  expect(at(3.3, 0, 0)).toBeLessThan(0.75);
  expect(at(12, 12, 0)).toBeGreaterThan(0.99);
  // The crease fades within a couple of metres up the wall and out from it.
  expect(at(3.3, 0, 1.5)).toBeGreaterThan(at(3.3, 0, 0.2));
  expect(at(5.5, 0, 0)).toBeGreaterThan(at(3.3, 0, 0));
  // The roof is open sky.
  expect(at(0, 0, 10)).toBeGreaterThan(0.99);
});
it("counts only stacks that rise from the ground", () => {
  const ground = box(0, -0.5, 0, 256, 1, 256, "#adbdc6"),
    // A shop: four walls and a roof on them, hollow inside.
    walls = [
      box(0, 2, -4, 8, 4, 0.3, "#8ca0af"),
      box(0, 2, 4, 8, 4, 0.3, "#8ca0af"),
      box(-4, 2, 0, 0.3, 4, 8, "#8ca0af"),
      box(4, 2, 0, 0.3, 4, 8, "#8ca0af"),
    ],
    roof = box(0, 4.15, 0, 8.4, 0.3, 8.4, "#b9583f"),
    // A beam across the street, and a parapet on a roof.
    beam = box(10, 5, 0, 0.3, 0.3, 6, "#6b4a2f"),
    block = box(-10, 4, 10, 4, 8, 4, "#cfbfac"),
    parapet = box(-10, 8.5, 8.2, 4, 1, 0.4, "#cfbfac"),
    f = field([ground, ...walls, roof, beam, block, parapet]);
  const s = [0.75, 0.3] as const,
    at = (x: number, z: number, y: number) => contact(sample(f, x, z), y, s);
  // Inside the shop the roof does not darken the middle of the floor...
  expect(at(0, 0, 0)).toBeGreaterThan(0.95);
  // ...but the foot of its walls is.
  expect(at(3.4, 0, 0)).toBeLessThan(0.85);
  // Nothing under the beam.
  expect(at(10, 0, 0)).toBeGreaterThan(0.99);
  // The roof is darkened along its parapet, and open in its middle.
  expect(at(-10, 8.8, 8)).toBeLessThan(0.9);
  expect(at(-10, 11, 8)).toBeGreaterThan(0.99);
});
it("writes half floats for the field texture", () => {
  expect(half(0)).toBe(0);
  expect(half(1)).toBe(0x3c00);
  expect(half(0.5)).toBe(0x3800);
  expect(half(-2)).toBe(0xc000);
  expect(half(24)).toBe(0x4e00);
  expect(half(1e9)).toBe(0x7c00);
});
it("weathers surfaces at every graphics level, cheapest on Low", () => {
  for (const q of Object.values(presets))
    expect(q.weathering).toBeGreaterThan(0);
  expect(presets.low.weathering).toBe(1);
  expect(presets.medium.weathering).toBe(2);
  expect(resolve("auto", defaultCustom(), true).weathering).toBe(1);
  expect(resolve("custom", defaultCustom(), false).weathering).toBe(2);
});
