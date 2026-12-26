import { expect, it } from "vitest";
import { sky, skyLook } from "../../src/daylight";
import { densityAt, fogLayers } from "../../src/fog";
import {
  densityFrom,
  haloDark,
  haloFade,
  haloLook,
  haloRadius,
  haloScatter,
  haloStrength,
  panes,
  windowHaloFade,
  windowHaloStrength,
} from "../../src/fogHalo";

// The fog's density round a lamp at head height, as the game works it out.
const lampFog = (hour: number, rain = 0) => {
  const s = sky(hour, rain);
  return {
    night: s.night,
    density: densityAt(fogLayers(s, rain, skyLook(s, rain).density), 2.4),
  };
};

it("puts no lamp halo in daylight and a full one at night", () => {
  expect(haloDark(0)).toBe(0);
  expect(haloDark(0.2)).toBe(0);
  expect(haloDark(1)).toBe(1);
  for (const d of [0, 0.01, 0.05]) expect(haloStrength(0, d)).toBe(0);
  const noon = lampFog(12);
  expect(haloStrength(noon.night, noon.density)).toBe(0);
  // Darker is never weaker.
  let last = 0;
  for (let n = 0; n <= 1.0001; n += 0.05) {
    const k = haloStrength(n, 0.01);
    expect(k).toBeGreaterThanOrEqual(last);
    last = k;
  }
});

it("makes lamp halos stronger and wider in thicker fog", () => {
  // A clear dark night keeps a faint ring; thick fog the whole halo.
  expect(haloStrength(1, 0)).toBeCloseTo(haloLook.floor, 5);
  expect(haloStrength(1, haloLook.thick)).toBeCloseTo(1, 5);
  expect(haloStrength(1, 1)).toBe(1);
  let last = -1;
  for (const d of [0, 0.002, 0.005, 0.01, 0.02, 0.03]) {
    const k = haloScatter(d);
    expect(k).toBeGreaterThan(last);
    expect(k).toBeLessThanOrEqual(1);
    last = k;
  }
  expect(haloRadius("brazier", 0.03)).toBeGreaterThan(haloRadius("brazier", 0));
  expect(haloRadius("lantern", 0)).toBeLessThan(haloRadius("torch", 0));
  // Unknown kinds take a torch's size.
  expect(haloRadius("candle", 0)).toBe(haloRadius("torch", 0));
});

it("brightens the night halos in rain and the dawn mist over a clear night", () => {
  const clear = lampFog(23),
    wet = lampFog(23, 1),
    dawn = lampFog(5.4);
  const at = (f: { night: number; density: number }) =>
    haloStrength(f.night, f.density);
  expect(at(clear)).toBeGreaterThan(haloLook.floor);
  expect(at(wet)).toBeGreaterThan(at(clear) * 1.4);
  // Before sunrise the mist is thick but the sky is getting light.
  expect(dawn.density).toBeGreaterThan(clear.density);
});

it("fades lamp and window halos in near the eye and out with distance", () => {
  expect(haloFade(0.5)).toBe(0);
  expect(haloFade(10)).toBe(1);
  expect(haloFade(haloLook.gone)).toBe(0);
  expect(windowHaloFade(0.5)).toBe(0);
  expect(windowHaloFade(10)).toBe(1);
  expect(windowHaloFade(haloLook.window.gone)).toBe(0);
  let last = 1;
  for (let d = 10; d <= 60; d += 2) {
    expect(haloFade(d)).toBeLessThanOrEqual(last);
    last = haloFade(d);
  }
});

it("glows round lit windows as their lamps are lit, a little more in fog", () => {
  const w = haloLook.window;
  expect(windowHaloStrength(0, 0.03)).toBe(0);
  expect(windowHaloStrength(w.peak, 0)).toBeCloseTo(w.gain, 5);
  expect(windowHaloStrength(w.peak, 0.03)).toBeCloseTo(w.gain + w.fog, 5);
  expect(windowHaloStrength(w.peak / 2, 0)).toBeCloseTo(w.gain / 2, 5);
  expect(windowHaloStrength(10, 1)).toBeLessThanOrEqual(1);
});

it("gathers the glass of a mesh into one halo a window", () => {
  // Two windows 4 m apart, each a quad of two triangles, and one split
  // into two panes by a mullion.
  const quad = (x: number, z: number, w: number, h: number) => [
    [x, 1, z],
    [x + w, 1, z],
    [x + w, 1 + h, z],
    [x, 1 + h, z],
  ];
  const corners = [
    ...quad(0.1, 0.1, 0.8, 1.2),
    ...quad(4.1, 0.1, 0.35, 1.2),
    ...quad(4.55, 0.1, 0.35, 1.2),
  ];
  const positions = corners.flat();
  const indices: number[] = [];
  for (let q = 0; q < 3; q++)
    indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  const found = panes(positions, indices).sort((a, b) => a.x - b.x);
  expect(found).toHaveLength(2);
  expect(found[0].x).toBeCloseTo(0.5, 5);
  expect(found[0].y).toBeCloseTo(1.6, 5);
  expect(found[1].x).toBeCloseTo(4.5, 5);
  // As wide as the glass, within reason.
  for (const p of found) {
    expect(p.r).toBeGreaterThan(0.6);
    expect(p.r).toBeLessThanOrEqual(2);
  }
  expect(panes([], [])).toEqual([]);
});

it("reads the fog's density from the material fog's settings", () => {
  const s = sky(21, 0.4);
  const f = fogLayers(s, 0.4, skyLook(s, 0.4).density);
  const a = {
    density: f.haze,
    falloff: f.hazeFalloff,
    mist: f.mist,
    mistFalloff: f.mistFalloff,
    base: f.base,
  };
  for (const y of [0, 2.5, 12]) expect(densityFrom(a, y)).toBe(densityAt(f, y));
});
