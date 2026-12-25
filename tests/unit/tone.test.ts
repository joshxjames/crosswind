import { expect, it } from "vitest";
import { aces, bloomLook, bloomShare, display, luma } from "../../src/tone";
import { presets, resolve, defaultCustom } from "../../src/quality";

it("rolls highlights off along the ACES filmic curve", () => {
  // Black stays black, and the curve only ever rises.
  expect(aces([0, 0, 0])[0]).toBeLessThan(0.001);
  let last = -1;
  for (let v = 0; v < 40; v += 0.05) {
    const d = display(v);
    expect(d).toBeGreaterThanOrEqual(last);
    last = d;
  }
  // Mid grey sits low on the toe, as the fit has it.
  expect(aces([0.18, 0.18, 0.18])[0]).toBeCloseTo(0.106, 2);
  // Highlights compress rather than clip: a value four times over white
  // still shows below full, and twice as bright is still brighter.
  expect(display(4)).toBeLessThan(0.995);
  expect(display(8)).toBeGreaterThan(display(4));
  expect(display(1)).toBeGreaterThan(0.7);
  expect(display(1)).toBeLessThan(0.85);
  // Saturated lamps desaturate towards white as they brighten.
  const dim = aces([0.6, 0.2, 0.04]),
    hot = aces([6, 2, 0.4]);
  expect(hot[2] / hot[0]).toBeGreaterThan(dim[2] / dim[0]);
  // Exposure scales the input.
  expect(display(0.5, 2)).toBeCloseTo(display(1), 6);
});

it("blooms only the excess over a soft threshold", () => {
  const { threshold: t, knee: k } = bloomLook;
  // Nothing below the knee, a smooth start through it, and above the
  // threshold only what is over it.
  expect(bloomShare(t - k - 0.01, t, k)).toBe(0);
  expect(bloomShare(t - k / 2, t, k)).toBeGreaterThan(0);
  expect(bloomShare(t - k / 2, t, k)).toBeLessThan(0.05);
  expect(bloomShare(t + 1, t, k)).toBeCloseTo(1 / (t + 1), 3);
  let last = 0;
  for (let l = 0; l < 10; l += 0.01) {
    const share = bloomShare(l, t, k) * l;
    expect(share).toBeGreaterThanOrEqual(last - 1e-9);
    last = share;
  }
  // Measured on High: the brightest hundredth of a sunlit street at noon
  // (0.62 in linear light, exposed by 1.05) does not bloom; a lit window
  // at night (2, 1.25, 0.6, exposed by 1.2) and a flame do.
  expect(bloomShare(0.62 * 1.05, t, k)).toBe(0);
  expect(bloomShare(luma([2, 1.25, 0.6]) * 1.2, t, k)).toBeGreaterThan(0.25);
  expect(bloomShare(luma([6.3, 1.4, 0.1]) * 1.2, t, k)).toBeGreaterThan(0.5);
});

it("gates bloom and tone mapping by graphics level", () => {
  // Every level, Low too, goes through the filmic curve.
  for (const q of Object.values(presets)) expect(q.tone).toBe(true);
  // No bloom on Low, the cheap glow layer on Medium, the HDR pipeline's
  // bloom on High and Ultra; pipeline bloom needs the pipeline.
  expect(presets.low.bloom).toBe(0);
  expect(presets.medium.bloom).toBe(1);
  expect(presets.high.bloom).toBe(2);
  expect(presets.ultra.bloom).toBe(2);
  for (const q of Object.values(presets)) expect(q.bloom === 2).toBe(q.post);
  const custom = defaultCustom();
  expect(resolve("auto", custom, false).bloom).toBe(1);
  expect(resolve("auto", custom, true).bloom).toBe(0);
  expect(resolve("custom", { ...custom, post: true }, false).bloom).toBe(2);
  expect(resolve("custom", { ...custom, post: false }, false).bloom).toBe(1);
});
