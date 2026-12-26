import { expect, it } from "vitest";
import { sky, skyLook } from "../../src/daylight";
import {
  densityAt,
  fogLayers,
  fogMarch,
  hg,
  opticalDepth,
  sunward,
} from "../../src/fog";
import { cascadeBias, lightSize } from "../../src/softShadows";
import { blobLimit, blobLook, nearestBlobs } from "../../src/blobShadows";
import { defaultCustom, presets, resolve } from "../../src/quality";

const layersAt = (hour: number, rain = 0) => {
  const s = sky(hour, rain);
  return fogLayers(s, rain, skyLook(s, rain).density);
};

it("scatters light forward through a normalised Henyey-Greenstein phase", () => {
  // Integrates to one over the sphere, for any asymmetry.
  for (const g of [0, 0.3, 0.6, 0.85]) {
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const mu = -1 + (2 * (i + 0.5)) / n;
      sum += hg(mu, g) * 2 * Math.PI * (2 / n);
    }
    expect(sum).toBeCloseTo(1, 2);
  }
  // Even with no asymmetry; brighter towards the light the more there is.
  expect(hg(1, 0)).toBeCloseTo(hg(-1, 0), 9);
  expect(hg(1, 0.7) / hg(-1, 0.7)).toBeGreaterThan(100);
  // The glow's shape is 1 at the sun and falls away, never below zero.
  expect(sunward(1)).toBeCloseTo(1, 6);
  let last = Infinity;
  for (let mu = 1; mu >= -1; mu -= 0.1) {
    const v = sunward(mu);
    expect(v).toBeLessThanOrEqual(last + 1e-9);
    expect(v).toBeGreaterThan(0);
    last = v;
  }
  expect(sunward(0)).toBeLessThan(0.15);
});

it("pools mist low at dawn and in rain, thinning with height", () => {
  const dawn = layersAt(6.4),
    noon = layersAt(12),
    wet = layersAt(12, 1),
    night = layersAt(1);
  expect(dawn.mist).toBeGreaterThan(noon.mist * 5);
  expect(wet.mist).toBeGreaterThan(noon.mist);
  expect(night.mist).toBeGreaterThan(noon.mist);
  // Denser in the street than on the roofs, and in the river valley below
  // the town's ground than on it.
  for (const f of [dawn, noon, wet, night]) {
    expect(densityAt(f, 0)).toBeGreaterThan(densityAt(f, 12));
    expect(densityAt(f, 12)).toBeGreaterThan(densityAt(f, 60));
    expect(densityAt(f, -3)).toBeGreaterThanOrEqual(densityAt(f, 0));
  }
  expect(densityAt(dawn, 1.7) / densityAt(dawn, 15)).toBeGreaterThan(2);
  // Rain thickens it; a clear dusk throws a tighter glow than rain does.
  expect(densityAt(wet, 2)).toBeGreaterThan(densityAt(noon, 2) * 2);
  expect(layersAt(17.8).g).toBeGreaterThan(wet.g);
  // The haze cools away from a low sun more than from a high one, and the
  // night has nothing to cool.
  expect(layersAt(17.6).cool).toBeGreaterThan(noon.cool);
  expect(night.cool).toBeLessThan(0.02);
});

it("keeps the far side of a square readable through the dawn mist", () => {
  // Where a level view from the camera's height loses nine tenths of the
  // light, and how much fog lies across a 64 m street (the fog starts 6 m
  // out, src/sky.ts).
  const ninety = (f: ReturnType<typeof layersAt>) => {
    let L = 0;
    while (opticalDepth(f, 3, 0, L) < Math.log(10)) L += 0.5;
    return L + 6;
  };
  const across = (f: ReturnType<typeof layersAt>) =>
    1 - Math.exp(-opticalDepth(f, 3, 0, 58));
  const dawn = layersAt(6.4),
    noon = layersAt(12);
  expect(ninety(dawn)).toBeGreaterThan(200);
  expect(ninety(dawn)).toBeLessThan(300);
  expect(ninety(noon)).toBeGreaterThan(ninety(dawn) * 2.5);
  // Clearly misty, yet the street's far end shows through.
  expect(across(dawn)).toBeLessThan(0.5);
  expect(across(dawn)).toBeGreaterThan(across(noon) * 2);
});

it("integrates the fog along a ray exactly", () => {
  const f = layersAt(6.6);
  // Numerical integration agrees with the closed form, level, rising and
  // falling.
  for (const [y0, dy, L] of [
    [1.7, 0, 80],
    [1.7, 0.3, 120],
    [18, -0.25, 60],
    [40, -0.6, 66],
  ]) {
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++)
      sum += densityAt(f, y0 + dy * ((i + 0.5) / n) * L) * (L / n);
    expect(opticalDepth(f, y0, dy, L)).toBeCloseTo(sum, 4);
  }
  // A street-level view is foggier than one along the roofs.
  expect(opticalDepth(f, 1.7, 0, 100)).toBeGreaterThan(
    opticalDepth(f, 16, 0, 100) * 1.5,
  );
});

it("marches fog only where the post chain and cascades are there", () => {
  expect(fogMarch(presets.low).steps).toBe(0);
  expect(fogMarch(presets.medium).steps).toBe(0);
  const high = fogMarch(presets.high),
    ultra = fogMarch(presets.ultra);
  expect(high.steps).toBeGreaterThan(0);
  expect(ultra.steps).toBeGreaterThan(high.steps);
  for (const m of [high, ultra]) {
    expect(m.ratio).toBeGreaterThan(0.25);
    expect(m.ratio).toBeLessThanOrEqual(0.5);
  }
  // Auto (Medium) keeps the analytic fog.
  expect(fogMarch(resolve("auto", defaultCustom(), false)).steps).toBe(0);
  // Custom: only with post-processing and cascaded shadows.
  const custom = (shadows: "off" | "low" | "medium" | "high", post: boolean) =>
    fogMarch(resolve("custom", { ...defaultCustom(), shadows, post }, false))
      .steps;
  expect(custom("medium", true)).toBeGreaterThan(0);
  expect(custom("high", true)).toBeGreaterThan(0);
  expect(custom("low", true)).toBe(0);
  expect(custom("medium", false)).toBe(0);
  // Nothing marches without post-processing even if asked.
  expect(fogMarch({ ...presets.ultra, post: false }).steps).toBe(0);
});

it("softens the sun's shadows as it sinks and biases each cascade", () => {
  // A wider penumbra at dusk than at noon, within sensible bounds.
  expect(lightSize(sky(17.7))).toBeGreaterThan(lightSize(sky(12)) * 1.5);
  for (let h = 0; h < 24; h += 0.5) {
    const v = lightSize(sky(h));
    expect(v).toBeGreaterThan(0.02);
    expect(v).toBeLessThan(0.12);
  }
  // Each cascade's bias grows with its texel size; the near one stays
  // small enough to keep shadows on their casters' feet.
  for (const n of [2, 3, 4]) {
    const b = cascadeBias(n);
    expect(b).toHaveLength(n);
    for (let i = 1; i < n; i++) {
      expect(b[i].bias).toBeGreaterThan(b[i - 1].bias);
      expect(b[i].normal).toBeGreaterThan(b[i - 1].normal);
    }
    expect(b[0].normal).toBeLessThan(0.03);
    expect(b[0].bias).toBeLessThan(0.005);
  }
});

it("lays a fading blob under figures where there is no shadow map", () => {
  expect(blobLook(0)).toEqual({ scale: 1, alpha: 1 });
  const leap = blobLook(1.5);
  expect(leap.scale).toBeLessThan(1);
  expect(leap.alpha).toBeLessThan(1);
  expect(blobLook(6).alpha).toBe(0);
  // The nearest first, none beyond reach, never more than the limit.
  const crowd = Array.from({ length: 200 }, (_, i) => ({
    x: i * 0.5,
    y: 0,
    z: 0,
  }));
  const near = nearestBlobs({ x: 0, y: 2, z: 0 }, crowd);
  expect(near.length).toBeLessThanOrEqual(blobLimit);
  expect(near[0].x).toBe(0);
  expect(nearestBlobs({ x: 999, y: 0, z: 0 }, crowd)).toHaveLength(0);
});
