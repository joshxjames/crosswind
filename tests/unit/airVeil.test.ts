import { expect, it } from "vitest";
import { airStrain, airWarn } from "../../src/airVeil";

it("reddens and shakes the view more as the air runs out", () => {
  expect(airStrain(100, 100)).toEqual({ red: 0, shake: 0, beat: 0 });
  expect(airStrain(airWarn, 100).red).toBe(0);
  let last = { red: 0, shake: 0, beat: 0 };
  for (let breath = airWarn - 1; breath >= 0; breath -= 2) {
    const s = airStrain(breath, 100);
    expect(s.red).toBeGreaterThan(last.red);
    expect(s.shake).toBeGreaterThan(last.shake);
    last = s;
  }
  // Gone: drowning, worse as health drains, never past full.
  const drowning = airStrain(0, 100),
    dying = airStrain(0, 10);
  expect(drowning.red).toBeGreaterThan(airStrain(1, 100).red);
  expect(dying.red).toBeGreaterThan(drowning.red);
  expect(dying.shake).toBeGreaterThan(drowning.shake);
  expect(airStrain(0, 0).red).toBeLessThanOrEqual(1);
});
