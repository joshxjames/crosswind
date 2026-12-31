import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { parseModel } from "../../src/characterRig";
import { foldHood } from "../../src/hood";
import type { Vec } from "../../src/skeleton";

const hero = parseModel(
    new Uint8Array(
      readFileSync(
        resolve(__dirname, "../../assets/models/characters/ranger.glb"),
      ),
    ),
  ),
  part = hero.primitives.find((p) => p.group === "hood")!,
  up = Array.from(
    { length: part.positions.length / 3 },
    (_, i) => part.positions.slice(i * 3, i * 3 + 3) as Vec,
  ),
  laid = (t: number) => up.map((v) => foldHood(v, [0, 1, 0], t)[0]);
it("hangs the peak of the hood down between the shoulders when it is down", () => {
  const down = laid(0);
  // The peak of the brim: the front of the crown, over the forehead.
  const peaks = up
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => v[1] > 1.77 && v[2] > 0.11);
  expect(peaks.length).toBeGreaterThan(4);
  for (const { i } of peaks) {
    expect(down[i][1]).toBeLessThan(1.4);
    expect(down[i][2]).toBeLessThan(-0.15);
  }
  // It is the lowest of it, not cocked up off the end of the rest.
  const crown = Math.min(
    ...up.flatMap((v, i) => (v[2] < -0.1 && v[1] > 1.6 ? [down[i][1]] : [])),
  );
  expect(Math.min(...peaks.map(({ i }) => down[i][1]))).toBeLessThan(crown);
});
it("leaves no corner of it standing up beside the neck", () => {
  expect(Math.max(...laid(0).map((v) => v[1]))).toBeLessThan(1.57);
});
it("covers the crown of the head when it is up", () => {
  const scalp = Math.max(
    ...hero.primitives
      .filter((p) => p.group === "body")
      .flatMap((p) => p.positions.filter((_, i) => i % 3 === 1)),
  );
  expect(Math.max(...laid(1).map((v) => v[1]))).toBeGreaterThan(scalp + 0.01);
});
