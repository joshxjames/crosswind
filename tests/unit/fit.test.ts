import { expect, it } from "vitest";
import {
  Fitter,
  integrated,
  proof,
  recall,
  remember,
  startTier,
} from "../../src/fit";
import {
  presets,
  resolve,
  defaultCustom,
  tiers,
  tierQuality,
} from "../../src/quality";

// Feed `ms` of play at a steady pace. Returns how often the tier changed.
function play(
  f: Fitter,
  ms: number,
  frame: () => number,
  work: () => number,
  spent = true,
) {
  let changes = 0;
  for (let t = 0; t < ms; t += frame())
    if (f.step(frame(), work(), spent)) changes++;
  return changes;
}
it("guesses a first tier from the graphics chip", () => {
  const amd =
      "ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    rtx =
      "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)";
  expect(integrated(amd)).toBe(true);
  expect(
    integrated("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)"),
  ).toBe(true);
  expect(integrated("ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)")).toBe(
    false,
  );
  expect(integrated(rtx)).toBe(false);
  expect(integrated("ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11)")).toBe(
    false,
  );
  expect(startTier(amd, false)).toBe("light");
  expect(startTier(rtx, false)).toBe("medium");
  expect(startTier("SwiftShader", true)).toBe("low");
});
it("draws less when the processor is the limit, whatever the resolution", () => {
  // Measured on a laptop on battery: 41 ms frames, 38 of them work.
  const cost = { medium: 41, light: 35, low: 30, minimal: 20 };
  const f = new Fitter("medium");
  play(
    f,
    40_000,
    () => cost[f.tier],
    () => cost[f.tier] * 0.9,
    false,
  );
  expect(f.tier).toBe("minimal");
  // The bottom tier is the end of it, however slow.
  expect(
    play(
      f,
      20_000,
      () => 60,
      () => 55,
    ),
  ).toBe(0);
});
it("leaves a slow GPU to the resolution first", () => {
  const f = new Fitter("medium");
  expect(
    play(
      f,
      20_000,
      () => 30,
      () => 5,
      false,
    ),
  ).toBe(0);
  expect(f.processor).toBe(false);
  play(
    f,
    6_000,
    () => 30,
    () => 5,
    true,
  );
  expect(f.tier).toBe("light");
});
it("ignores hitches and keeps a smooth machine where it is", () => {
  const f = new Fitter("medium");
  expect(
    play(
      f,
      30_000,
      () => 16.7,
      () => 6,
    ),
  ).toBe(0);
  for (let i = 0; i < 50; i++) expect(f.step(900, 900, true)).toBe(false);
});
it("gives the looks back when the display sets the pace", () => {
  const f = new Fitter("medium");
  expect(
    play(
      f,
      12_000,
      () => 33.3,
      () => 5,
    ),
  ).toBe(2);
  expect(f.tier).toBe("medium");
  expect(
    play(
      f,
      50_000,
      () => 33.3,
      () => 5,
    ),
  ).toBe(0);
});
it("climbs only on entering play, with room to spare, and not back to a tier that ran slow", () => {
  const f = new Fitter("low");
  expect(f.climb()).toBe(false);
  play(
    f,
    proof + 8_000,
    () => 16.7,
    () => 3,
  );
  expect(f.tier).toBe("low");
  expect(f.climb()).toBe(true);
  expect(f.tier).toBe("light");
  play(
    f,
    6_000,
    () => 30,
    () => 27,
  );
  expect(f.tier).toBe("low");
  play(
    f,
    proof + 8_000,
    () => 16.7,
    () => 3,
  );
  expect(f.climb()).toBe(false);
});
it("remembers the tier for the same graphics chip only", () => {
  const kept = new Map<string, string>(),
    store = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
  expect(recall(store, "A")).toBeUndefined();
  remember(store, "A", "low");
  expect(recall(store, "A")).toBe("low");
  expect(recall(store, "B")).toBeUndefined();
  kept.set("crosswind.fit", "{broken");
  expect(recall(store, "A")).toBeUndefined();
});
it("orders the tiers from cheapest, each no dearer than the next", () => {
  expect(tiers).toEqual(["minimal", "low", "light", "medium"]);
  for (let i = 1; i < tiers.length; i++) {
    const a = tierQuality[tiers[i - 1]],
      b = tierQuality[tiers[i]];
    for (const k of [
      "shadows",
      "foliage",
      "trees",
      "environment",
      "clouds",
      "weathering",
      "bloom",
    ] as const)
      expect(a[k]).toBeLessThanOrEqual(b[k]);
    expect(a.scale).toBeGreaterThanOrEqual(b.scale);
  }
  expect(tierQuality.low).toEqual(presets.low);
  expect(resolve("auto", defaultCustom(), false, "minimal")).toEqual({
    ...tierQuality.minimal,
    adaptive: true,
  });
});
