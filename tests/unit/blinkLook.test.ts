import { describe, expect, it } from "vitest";
import {
  blinkCore,
  blinkFigure,
  blinkTarget,
  blinkTimes,
  easeOutBack,
} from "../../src/blinkLook";

describe("blink look", () => {
  const { gather, grow } = blinkTimes;
  it("draws the figure whole when no blink is playing", () => {
    for (const age of [Infinity, -1, NaN, gather + grow, 5])
      expect(blinkFigure(age)).toEqual({ wide: 1, tall: 1 });
  });
  it("hides the figure while the mist gathers", () => {
    for (let age = 0; age < gather; age += 0.01)
      expect(blinkFigure(age).wide).toBe(0);
  });
  it("grows the figure back out of the burst", () => {
    const start = blinkFigure(gather);
    expect(start.wide).toBeCloseTo(0);
    const sizes: number[] = [];
    for (let age = gather; age < gather + grow; age += 0.005) {
      const f = blinkFigure(age);
      sizes.push(f.wide);
      // Taller than wide while it grows: a streak swelling into a body.
      if (f.wide < 1) expect(f.tall).toBeGreaterThanOrEqual(f.wide);
      expect(f.tall).toBeLessThanOrEqual(1.04);
    }
    // Rises from nothing, overshoots a little, then settles.
    expect(sizes[1]).toBeGreaterThan(sizes[0]);
    expect(Math.max(...sizes)).toBeGreaterThan(1);
    expect(Math.max(...sizes)).toBeLessThan(1.15);
    expect(blinkFigure(gather + grow * 0.999).wide).toBeCloseTo(1, 1);
  });
  it("gathers the mist where the player will be when it bursts", () => {
    const at = blinkTarget({ x: 1, y: 2, z: 3 }, { vx: 6, vy: 0, vz: 0 });
    expect(at.x).toBeCloseTo(1 + 6 * gather);
    expect(at.z).toBe(3);
    // A little below the core: the player has started to fall.
    expect(at.y).toBeLessThan(2 + blinkCore);
    expect(at.y).toBeGreaterThan(2 + blinkCore - 0.2);
  });
  it("eases out from 0 to 1", () => {
    expect(easeOutBack(0)).toBeCloseTo(0);
    expect(easeOutBack(1)).toBeCloseTo(1);
    expect(easeOutBack(2)).toBeCloseTo(1);
  });
});
