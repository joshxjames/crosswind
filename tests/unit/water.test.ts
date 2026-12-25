import { expect, it } from "vitest";
import { sky } from "../../src/daylight";
import { presets, resolve, defaultCustom } from "../../src/quality";
import {
  causticStrength,
  touchesWater,
  Wake,
  wetZone,
  ringCount,
} from "../../src/water";
import {
  causticEdge,
  causticLine,
  causticTile,
  rippleHeight,
  rippleNormals,
  tilingNoise,
} from "../../src/waterTextures";
import { tank } from "../../src/pool";

it("tiles the caustic pattern and the ripples across the unit square", () => {
  for (const [u, v] of [
    [0, 0.3],
    [0.25, 0],
    [0.71, 0.13],
  ]) {
    expect(causticEdge(u + 1, v, 6, 3)).toBeCloseTo(causticEdge(u, v, 6, 3), 9);
    expect(causticEdge(u, v + 1, 6, 3)).toBeCloseTo(causticEdge(u, v, 6, 3), 9);
    expect(tilingNoise(u + 1, v + 1, 8, 2)).toBeCloseTo(
      tilingNoise(u, v, 8, 2),
      9,
    );
    expect(rippleHeight(u + 1, v)).toBeCloseTo(rippleHeight(u, v), 9);
  }
  // No seam: the step across the wrap is no bigger than steps inside.
  const size = 64,
    tile = causticTile(size, 6);
  const at = (x: number, y: number) => tile[(y * size + x) * 4];
  let inside = 0,
    across = 0;
  for (let y = 0; y < size; y++) {
    inside = Math.max(inside, Math.abs(at(1, y) - at(0, y)));
    across = Math.max(across, Math.abs(at(0, y) - at(size - 1, y)));
  }
  expect(across).toBeLessThanOrEqual(inside * 1.6 + 8);
  // The web is thin: most of the tile is cell interior, some of it edge.
  let edge = 0;
  for (let i = 0; i < size * size; i++) if (tile[i * 4] < 40) edge++;
  expect(edge / (size * size)).toBeGreaterThan(0.04);
  expect(edge / (size * size)).toBeLessThan(0.4);
  // Normals are unit length and point up.
  const n = rippleNormals(32);
  for (let i = 0; i < 32 * 32; i++) {
    const x = n[i * 4] / 127.5 - 1,
      y = n[i * 4 + 1] / 127.5 - 1,
      z = n[i * 4 + 2] / 127.5 - 1;
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 1);
    expect(z).toBeGreaterThan(0.5);
  }
  expect(causticLine(0, 0.1)).toBe(1);
  expect(causticLine(0.2, 0.1)).toBe(0);
});
it("gates reflections and caustics by preset", () => {
  expect(presets.low.reflection).toBe("sky");
  expect(presets.low.caustics).toBe(false);
  expect(presets.medium.reflection).toBe("probe");
  // The probe needs the captured sky.
  expect(presets.medium.environment).toBeGreaterThan(0);
  expect(presets.medium.mirror).toBe(0);
  for (const q of [presets.high, presets.ultra]) {
    expect(q.reflection).toBe("planar");
    expect(q.mirror).toBeGreaterThan(0);
    expect(q.mirror).toBeLessThanOrEqual(0.5);
    expect(q.mirrorRate).toBeGreaterThanOrEqual(1);
    expect(q.caustics).toBe(true);
  }
  // Ultra draws its mirror sharper and more often than High.
  expect(presets.ultra.mirror).toBeGreaterThan(presets.high.mirror);
  expect(presets.ultra.mirrorRate).toBeLessThan(presets.high.mirrorRate);
  const custom = defaultCustom();
  expect(resolve("custom", { ...custom, post: false }, false).reflection).toBe(
    "probe",
  );
  expect(resolve("custom", { ...custom, post: true }, false).reflection).toBe(
    "planar",
  );
  expect(resolve("auto", custom, true).reflection).toBe("sky");
});
it("knows what lies in the tank for its caustics", () => {
  const w = { ...tank };
  expect(wetZone(w, { x: w.x, y: 0, z: w.z })).toBe("under");
  expect(wetZone(w, { x: w.x, y: w.surface - 0.01, z: w.z })).toBe("under");
  expect(wetZone(w, { x: w.x, y: w.surface + 0.5, z: w.z })).toBe("above");
  expect(wetZone(w, { x: w.x, y: w.surface + 3, z: w.z })).toBeUndefined();
  // The inner face of a wall stands on the edge.
  expect(wetZone(w, { x: w.x - w.w / 2, y: 1, z: w.z })).toBe("under");
  // The outer face, a wall's thickness out, does not.
  expect(wetZone(w, { x: w.x - w.w / 2 - 0.4, y: 1, z: w.z })).toBeUndefined();
  expect(wetZone(w, { x: w.x, y: -1, z: w.z })).toBeUndefined();
  // Meshes: the tank's wall, the ground under it, a house across the yard.
  const wall = touchesWater(
    { x: -30.4, y: 0, z: 1.6 },
    { x: -30, y: 2.8, z: 14.4 },
    w,
  );
  const ground = touchesWater(
    { x: -100, y: -0.5, z: -100 },
    { x: 100, y: 0, z: 100 },
    w,
  );
  const house = touchesWater({ x: 0, y: 0, z: 0 }, { x: 6, y: 9, z: 6 }, w);
  const roof = touchesWater(
    { x: -30, y: 9, z: 2 },
    { x: -20, y: 10, z: 14 },
    w,
  );
  expect([wall, ground, house, roof]).toEqual([true, true, false, false]);
});
it("brings caustics out in clear sun and takes them away at night and in rain", () => {
  expect(causticStrength(sky(12), 0)).toBeGreaterThan(0.9);
  expect(causticStrength(sky(12), 1)).toBe(0);
  expect(causticStrength(sky(12), 0.5)).toBeLessThan(
    causticStrength(sky(12), 0) * 0.3,
  );
  expect(causticStrength(sky(0), 0)).toBe(0);
  // Dusk: weaker than noon but not gone until the sun is down.
  const dusk = causticStrength(sky(17.4), 0);
  expect(dusk).toBeGreaterThan(0);
  expect(dusk).toBeLessThan(causticStrength(sky(12), 0));
});
it("leaves rings behind a swimmer", () => {
  const wake = new Wake();
  const p = { x: -26, y: 2, z: 8 };
  wake.step(0, p, false, 1 / 60);
  expect(wake.rings).toHaveLength(0);
  // A splash on entering.
  wake.step(1 / 60, p, true, 1 / 60);
  expect(wake.rings).toHaveLength(1);
  expect(wake.rings[0].amp).toBeGreaterThan(1);
  // Swimming on lays rings often; treading water, now and then.
  let t = 1 / 60;
  for (let i = 0; i < 60; i++) {
    t += 1 / 60;
    p.x += 2 / 60;
    wake.step(t, p, true, 1 / 60);
  }
  expect(wake.rings.length).toBeLessThanOrEqual(ringCount);
  expect(wake.rings.at(-1)!.t).toBeGreaterThan(t - 0.4);
  const moving = wake.rings.at(-1)!.amp;
  for (let i = 0; i < 120; i++) {
    t += 1 / 60;
    wake.step(t, p, true, 1 / 60);
  }
  expect(wake.rings.at(-1)!.amp).toBeLessThan(moving);
});
