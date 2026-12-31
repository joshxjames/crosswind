import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { Animator, baseClip } from "../../src/animator";
import { modelRig, parseModel } from "../../src/characterRig";
import { gaits } from "../../src/locomotion";
import { mannerOf, usual } from "../../src/manner";
import { index, makeRig, solve, type Rig } from "../../src/skeleton";
import { cadence } from "../../src/stride";

// The stroll of the townsfolk and guards against level walking as measured
// in people (the table above the gaits in src/locomotion.ts), on every
// figure that walks it.
const model = (name: string) =>
  modelRig(
    parseModel(
      new Uint8Array(
        readFileSync(
          resolve(__dirname, "../../assets/models/characters", name + ".glb"),
        ),
      ),
    ),
  );
const rigs: [string, Rig][] = [
  ["reference", makeRig()],
  ...["ranger", "peasant", "peasantf"].map((n): [string, Rig] => [n, model(n)]),
];
const deg = 180 / Math.PI;
function stride(rig: Rig, manner = usual, speed = 1.35) {
  const a = new Animator(rig),
    out: {
      thigh: number;
      knee: number;
      arm: number;
      hips: number;
      foot: number;
      trunk: number;
    }[] = [];
  // Past the blend from standing, then two strides and more.
  for (let i = 0; i < 400; i++) {
    const pose = a.update(1 / 120, { state: "Walk", speed, manner });
    if (i < 140) continue;
    const { at } = solve(rig, pose),
      [h, k, f] = [index.LeftUpperLeg, index.LeftLowerLeg, index.LeftFoot].map(
        (b) => at[b],
      ),
      [s, w] = [at[index.RightUpperArm], at[index.RightHand]],
      thigh = Math.atan2(k[2] - h[2], h[1] - k[1]) * deg,
      shank = Math.atan2(f[2] - k[2], k[1] - f[1]) * deg,
      neck = at[index.Neck],
      hip = at[index.Hips];
    out.push({
      thigh,
      knee: thigh - shank,
      arm: Math.atan2(w[2] - s[2], s[1] - w[1]) * deg,
      hips: hip[1],
      foot: f[2] - hip[2],
      trunk: Math.atan2(neck[2] - hip[2], neck[1] - hip[1]) * deg,
    });
  }
  return out;
}
const span = (v: number[]) => [Math.min(...v), Math.max(...v)];
for (const [name, rig] of rigs)
  it(`walks the ${name} upright, on legs that straighten and bend as people's do`, () => {
    const s = stride(rig),
      [straight, folded] = span(s.map((x) => x.knee)),
      [behind, ahead] = span(s.map((x) => x.thigh)),
      [back, front] = span(s.map((x) => x.arm)),
      [low, high] = span(s.map((x) => x.hips));
    // The knee nearly straight as it lands, 60 to 65 degrees in the swing.
    expect(straight).toBeLessThan(9);
    expect(folded).toBeGreaterThan(54);
    expect(folded).toBeLessThan(70);
    // Most of the stride on a leg bent less than 30 degrees: no crouch.
    expect(s.filter((x) => x.knee < 30).length / s.length).toBeGreaterThan(
      0.55,
    );
    expect(ahead).toBeGreaterThan(22);
    expect(ahead).toBeLessThan(36);
    expect(behind).toBeLessThan(-12);
    expect(behind).toBeGreaterThan(-28);
    expect(front - back).toBeGreaterThan(30);
    expect(front - back).toBeLessThan(62);
    expect(high - low).toBeGreaterThan(0.015);
    expect(high - low).toBeLessThan(0.06);
  });
it("steps as often and as far as people choose to", () => {
  const steps = cadence("stroll", gaits.stroll.pace);
  expect(steps).toBeGreaterThan(1.8);
  expect(steps).toBeLessThan(2);
  expect(gaits.stroll.pace / steps).toBeGreaterThan(0.66);
  expect(gaits.stroll.pace / steps).toBeLessThan(0.78);
});
it("is only for people about their business: the player's walk is as it was", () => {
  expect(baseClip({ state: "Walk", speed: 1.35, manner: usual })).toBe(
    "stroll",
  );
  expect(baseClip({ state: "Walk", speed: 1.35 })).toBe("walk");
  expect(baseClip({ state: "Run", speed: 5, manner: usual })).toBe("run");
});
it("gives each person a walk of their own, the same every time", () => {
  expect(mannerOf(12)).toEqual(mannerOf(12));
  const all = Array.from({ length: 60 }, (_, i) => mannerOf(i * 37));
  for (const k of ["quick", "left", "stoop", "roll"] as const) {
    const [lo, hi] = span(all.map((m) => m[k]));
    expect(hi - lo, k).toBeGreaterThan(0.1);
  }
  const arms = (seed: number) => {
    const [b, f] = span(stride(makeRig(), mannerOf(seed)).map((x) => x.arm));
    return f - b;
  };
  const swings = [1, 2, 3, 4, 5, 6].map(arms);
  expect(Math.max(...swings) - Math.min(...swings)).toBeGreaterThan(6);
});
