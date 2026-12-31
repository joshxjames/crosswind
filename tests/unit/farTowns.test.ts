import { expect, it } from "vitest";
import { city } from "../../src/district";
import { blocksOf, without } from "../../src/farTowns";
import { leewardCity } from "../../src/leeward";

// The towns as they are drawn from afar (src/farTowns.ts).
it("draws both towns as plain blocks that face outwards", () => {
  for (const chunks of [city, leewardCity]) {
    const g = blocksOf(chunks.values());
    // Cheap enough to be drawn whole, whatever stands in detail.
    expect(g.i.length / 3).toBeGreaterThan(2000);
    expect(g.i.length / 3).toBeLessThan(60000);
    expect(g.c.length / 4).toBe(g.p.length / 3);
    expect(g.a.length / 2).toBe(g.p.length / 3);
    let inwards = 0;
    const at = (list: number[], k: number) => list.slice(k * 3, k * 3 + 3);
    for (let k = 0; k < g.i.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => at(g.p, g.i[k + n])),
        u = b.map((v, i) => v - a[i]),
        v = c.map((w, i) => w - a[i]),
        n = at(g.n, g.i[k]);
      // Clockwise from outside, as the renderer's front faces are.
      const out =
        n[0] * (u[1] * v[2] - u[2] * v[1]) +
        n[1] * (u[2] * v[0] - u[0] * v[2]) +
        n[2] * (u[0] * v[1] - u[1] * v[0]);
      if (out >= 0) inwards++;
    }
    expect(inwards).toBe(0);
  }
});
it("leaves out the chunks that stand in detail", () => {
  const g = blocksOf(city.values()),
    ids = [...g.runs.keys()],
    [from, to] = g.runs.get(ids[3])!;
  expect(without(g, new Set()).length).toBe(g.i.length);
  expect(without(g, new Set([ids[3]])).length).toBe(g.i.length - (to - from));
  expect(without(g, new Set(ids)).length).toBe(0);
});
