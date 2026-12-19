import { expect, it } from "vitest";
import { Governor, Meter, Profiler } from "../../src/profile";
import {
  defaultCustom,
  graphicsLevels,
  label,
  presets,
  resolve,
} from "../../src/quality";

it("summarises the most recent samples", () => {
  const m = new Meter(4);
  expect(m.mean).toBe(0);
  expect(m.quantile(0.95)).toBe(0);
  for (const v of [1, 2, 3, 4]) m.add(v);
  expect(m.mean).toBe(2.5);
  expect(m.max).toBe(4);
  // Older samples fall out of the ring.
  m.add(10);
  expect(m.count).toBe(4);
  expect(m.mean).toBe((2 + 3 + 4 + 10) / 4);
  expect(m.quantile(0.5)).toBe(4);
  expect(m.quantile(0.99)).toBe(10);
  expect(m.quantile(0)).toBe(2);
  m.reset();
  expect(m.count).toBe(0);
  expect(m.max).toBe(0);
});
it("charges time to sections and closes a frame", () => {
  let now = 0;
  const p = new Profiler(() => now);
  for (let frame = 0; frame < 3; frame++) {
    p.begin();
    now += 2;
    p.end("sim");
    now += 1;
    p.end("hud");
    now += 5;
    p.end("draw");
    // A section charged twice in one frame is one sample.
    now += 0.5;
    p.end("hud");
    p.commit(16);
  }
  const r = p.report();
  expect(r.frame).toMatchObject({ mean: 16, samples: 3 });
  expect(r.sim.mean).toBe(2);
  expect(r.draw.mean).toBe(5);
  expect(r.hud.mean).toBe(1.5);
  expect(r.hud.samples).toBe(3);
  p.reset();
  expect(p.report().frame.samples).toBe(0);
});
// A machine whose frame time follows the resolution: cost in milliseconds
// at native resolution, falling with the square of the scale.
function machine(g: Governor, cost: number, frames: number) {
  let changes = 0;
  for (let i = 0; i < frames; i++)
    if (g.step(Math.max(16.7, cost / g.scale ** 2))) changes++;
  return changes;
}
it("lowers the resolution when frames run long and restores it", () => {
  const g = new Governor(1, 2);
  const feed = (ms: number, frames: number) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) if (g.step(ms)) changes++;
    return changes;
  };
  // Smooth frames change nothing.
  expect(feed(16.7, 600)).toBe(0);
  expect(g.scale).toBe(1);
  // A single hitch, or a pause, changes nothing either.
  expect(feed(80, 3)).toBe(0);
  expect(feed(5000, 100)).toBe(0);
  feed(16.7, 10);
  // A GPU that needs 40 ms at native resolution: under a second of slow
  // frames is one step down, and it keeps stepping until frames are near the target.
  expect(machine(g, 40, 44)).toBe(0);
  expect(machine(g, 40, 1)).toBe(1);
  expect(g.scale).toBe(1.25);
  machine(g, 40, 600);
  expect(g.scale).toBe(1.5);
  // When the load lifts, recovery is slower than the drop and stops at
  // the base.
  expect(machine(g, 10, 200)).toBe(0);
  machine(g, 10, 5000);
  expect(g.scale).toBe(1);
  // Frames between the two thresholds hold the scale where it is.
  const h = new Governor(1.25, 2);
  for (let i = 0; i < 2000; i++) h.step(19);
  expect(h.scale).toBe(1.25);
});
it("gives the resolution back when lowering it did not help", () => {
  // A display or a throttled tab that runs at 30 frames a second whatever
  // the resolution.
  const g = new Governor(1, 2);
  let lowest = 1,
    changes = 0;
  for (let i = 0; i < 3000; i++) {
    if (g.step(33.3)) changes++;
    lowest = Math.max(lowest, g.scale);
  }
  // One step was tried, judged useless and undone. Then it waits.
  expect(lowest).toBe(1.25);
  expect(changes).toBe(2);
  expect(g.scale).toBe(1);
  // It tries again after about a minute, with the same result.
  for (let i = 0; i < 1000; i++) if (g.step(33.3)) changes++;
  expect(changes).toBe(4);
  expect(g.scale).toBe(1);
});
it("waits longer each time sharpening makes frames slow again", () => {
  // Smooth at 1.25, slow at native: the edge case that invites hunting.
  const g = new Governor(1, 2);
  const waits: number[] = [];
  let run = 0;
  for (let i = 0; i < 12000 && waits.length < 3; i++) {
    const before = g.scale;
    g.step(g.scale > 1 ? 16.7 : 30);
    if (g.scale > 1) run++;
    if (g.scale < before) {
      waits.push(run);
      run = 0;
    }
  }
  expect(waits[1]).toBeGreaterThan(waits[0] * 1.8);
  expect(waits[2]).toBeGreaterThan(waits[1] * 1.8);
});
it("resolves each graphics level to renderer settings", () => {
  const custom = defaultCustom();
  expect(resolve("low", custom, false)).toEqual(presets.low);
  expect(resolve("ultra", custom, false)).toEqual(presets.ultra);
  // Each preset costs at least as much as the one before.
  const order = [presets.low, presets.medium, presets.high, presets.ultra];
  for (let i = 1; i < order.length; i++) {
    expect(order[i].shadows).toBeGreaterThanOrEqual(order[i - 1].shadows);
    expect(order[i].scale).toBeLessThanOrEqual(order[i - 1].scale);
    expect(order[i].samples).toBeGreaterThanOrEqual(order[i - 1].samples);
    expect(order[i].cascades).toBeGreaterThanOrEqual(order[i - 1].cascades);
    expect(order[i].environment).toBeGreaterThanOrEqual(
      order[i - 1].environment,
    );
    expect(order[i].clouds).toBeGreaterThanOrEqual(order[i - 1].clouds);
    // A costly effect, once on, stays on at every higher level.
    for (const key of [
      "post",
      "ssao",
      "volumetric",
      "contact",
      "grade",
    ] as const)
      if (order[i - 1][key]) expect(order[i][key]).toBe(true);
  }
  // Low stays cheap: no shadows, sky capture or screen-space effects.
  expect(presets.low).toMatchObject({
    shadows: 0,
    environment: 0,
    post: false,
    ssao: false,
    volumetric: false,
  });
  // Screen-space effects need the post-processing pipeline.
  for (const q of order) {
    if (q.ssao || q.volumetric) expect(q.post).toBe(true);
    if (q.cascades) expect(q.shadows).toBeGreaterThan(0);
  }
  // Auto adapts, and falls to Low on a software renderer.
  expect(resolve("auto", custom, false)).toEqual({
    ...presets.medium,
    adaptive: true,
  });
  expect(resolve("auto", custom, true).shadows).toBe(0);
  expect(label("auto", true)).toBe("low");
  expect(label("auto", false)).toBe("medium");
  expect(label("ultra", true)).toBe("ultra");
  // Custom follows the player's own choices.
  const mine = resolve(
    "custom",
    {
      shadows: "high",
      grass: false,
      post: true,
      resolution: 50,
      adaptive: false,
    },
    false,
  );
  expect(mine).toMatchObject({
    shadows: 2048,
    cascades: 3,
    contact: true,
    ssao: true,
    grass: false,
    post: true,
    scale: 2,
    adaptive: false,
  });
  expect(resolve("custom", { ...custom, resolution: 5 }, false).scale).toBe(2);
  expect(graphicsLevels).toContain("custom");
});
