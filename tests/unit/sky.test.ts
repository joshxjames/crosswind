import { expect, it } from "vitest";
import { lin, sky, skyLook } from "../../src/daylight";

it("derives sky, sun, cloud and fog looks from the hour and weather", () => {
  const noon = skyLook(sky(12), 0),
    dusk = skyLook(sky(17.8), 0),
    night = skyLook(sky(0), 0),
    wet = skyLook(sky(12, 1), 1);
  // The sun disc runs past white for bloom by day and is gone at night.
  expect(Math.max(...noon.sun)).toBeGreaterThan(1.5);
  expect(Math.max(...night.sun)).toBe(0);
  // It reddens, and the glow towards it grows, as it sets.
  expect(dusk.sun[2] / dusk.sun[0]).toBeLessThan(noon.sun[2] / noon.sun[0]);
  expect(dusk.glow[0]).toBeGreaterThan(noon.glow[0] * 2);
  // A golden haze by day, warmer than the gameplay horizon; grey in rain.
  expect(noon.horizon[0]).toBeGreaterThan(sky(12).horizon[0]);
  expect(Math.abs(wet.horizon[0] - wet.horizon[2])).toBeLessThan(0.2);
  // Rain thickens the fog and hides the sun.
  expect(wet.density).toBeGreaterThan(noon.density * 2);
  expect(Math.max(...wet.sun)).toBeLessThan(Math.max(...noon.sun) * 0.3);
  // Clouds are lit by day and dark at night.
  expect(noon.cloudLit[1]).toBeGreaterThan(night.cloudLit[1] * 4);
  for (const v of [noon, dusk, night, wet])
    for (const c of [...v.horizon, ...v.cloudLit, ...v.cloudShade])
      expect(c >= 0 && c <= 1).toBe(true);
  expect(lin([0.5, 1, 0])).toEqual([0.5 ** 2.2, 1, 0]);
});

it("adapts exposure to the light and lights windows from dusk", async () => {
  const { adaptation } = await import("../../src/atmosphere");
  const { windowGlow } = await import("../../src/materials");
  // Noon is exposed as the preset sets it; the low sun and the night are
  // lifted, but never by more than about half.
  expect(adaptation(sky(12))).toBeCloseTo(1, 2);
  expect(adaptation(sky(17.6))).toBeGreaterThan(1.2);
  expect(adaptation(sky(0))).toBeGreaterThan(1);
  for (let h = 0; h < 24; h += 0.5)
    expect(adaptation(sky(h, 1), 1)).toBeLessThan(1.6);
  // Windows are dark by day, coming on through dusk, brightest at night.
  expect(windowGlow(sky(12).night)).toBe(0);
  expect(windowGlow(sky(17.9).night)).toBeGreaterThan(0);
  expect(windowGlow(sky(0).night)).toBeGreaterThan(windowGlow(sky(17.9).night));
}, 30_000);
