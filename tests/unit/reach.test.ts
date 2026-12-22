import { expect, it } from "vitest";
import { move, spawn } from "../../src/controller";
import { installCity } from "../../src/district";
import { climbGap, jumpReach, standoff } from "../../src/holds";
import { installPool } from "../../src/pool";
import { installProps } from "../../src/props";
import { wallHolds } from "../../src/traversal";
import { solids, type Box } from "../../src/world";

const top = (b: Box) => b.y + b.h / 2;
// Every wall in the real world that rises from a floor, is too tall to
// jump onto and is free to climb: three places along each face of every
// box, standing where a climber hangs.
function facades() {
  const out: {
    b: Box;
    x: number;
    z: number;
    at: { x: number; y: number; z: number };
    stack: { h: number; b: Box }[];
  }[] = [];
  for (const b of solids) {
    if (b.angle || b.feature || b.built || b.w >= 100 || b.d >= 100) continue;
    // Poles, posts and stair treads are not walls.
    if (Math.min(b.w, b.d) < 0.5) continue;
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const half = Math.abs(x * b.w + z * b.d) / 2,
        span = Math.abs(z * b.w + x * b.d) / 2;
      for (const f of [-0.45, 0, 0.45]) {
        const ax = b.x - x * (half + standoff) + z * f * span,
          az = b.z - z * (half + standoff) - x * f * span;
        let floor = 0;
        for (const a of solids)
          if (
            !a.angle &&
            Math.abs(ax - a.x) <= a.w / 2 &&
            Math.abs(az - a.z) <= a.d / 2 &&
            top(a) <= b.y - b.h / 2 + 0.3
          )
            floor = Math.max(floor, top(a));
        // Standing on that floor, and out of reach of a jump onto it.
        if (Math.abs(b.y - b.h / 2 - floor) > 0.05) continue;
        if (top(b) - floor <= jumpReach) continue;
        // A gable: a pitched roof covers the top just inside the edge, so
        // the climb tops out hanging and goes round to the eaves.
        const ix = b.x - x * (half - 0.4) + z * f * span,
          iz = b.z - z * (half - 0.4) - x * f * span;
        if (
          solids.some((a) => {
            if (!a.angle) return false;
            const run = a.w / 2,
              across = (a.d * Math.cos(a.angle)) / 2;
            const [ex, ez] = a.cross ? [across, run] : [run, across];
            return (
              Math.abs(ix - a.x) <= ex + 0.05 &&
              Math.abs(iz - a.z) <= ez + 0.05 &&
              a.y > top(b) - 0.01
            );
          })
        )
          continue;
        const at = { x: ax, y: floor, z: az },
          stack = wallHolds(b, at, x, z),
          wall = new Set(stack.map((m) => m.b));
        // Skip places something else stands in the way of the climb.
        const clear = !solids.some(
          (a) =>
            !wall.has(a) &&
            !a.angle &&
            a.w < 100 &&
            a.d < 100 &&
            Math.hypot(
              Math.max(0, Math.abs(ax - a.x) - a.w / 2),
              Math.max(0, Math.abs(az - a.z) - a.d / 2),
            ) < 0.34 &&
            top(a) > floor + 0.05 &&
            a.y - a.h / 2 < top(b) + 1.8,
        );
        if (clear) out.push({ b, x, z, at, stack });
      }
    }
  }
  return out;
}
it("gives every building in the world ledges within reach", () => {
  installCity();
  installProps();
  installPool();
  const all = solids.slice(),
    found = facades(),
    failed: string[] = [];
  expect(found.length).toBeGreaterThan(1000);
  expect(new Set(found.map((f) => f.b)).size).toBeGreaterThan(100);
  try {
    for (const { b, x, z, at, stack } of found) {
      const name = `${b.x},${b.z} ${b.w}x${b.h}x${b.d} facing ${x},${z}`;
      const h = stack.map((m) => m.h).filter((k) => k > at.y + 0.31);
      // The first hold in reach of a jump, each next one within a climbing
      // move, and the top of the wall a hold to pull up onto.
      if (
        h[0] - at.y > jumpReach ||
        h.some((k, i) => i && k - h[i - 1] > climbGap) ||
        h.at(-1)! < top(b) - 1e-9
      ) {
        failed.push(name + " holds " + h.join(" "));
        continue;
      }
      // And the climb really goes: jump, hold W and E, and end up standing
      // on top. Only the boxes nearby take part, for speed.
      solids.length = 0;
      solids.push(
        ...all.filter(
          (a) =>
            a.w >= 100 ||
            a.d >= 100 ||
            (Math.abs(a.x - at.x) < 25 && Math.abs(a.z - at.z) < 25),
        ),
      );
      const yaw = Math.atan2(x, z),
        p = { ...spawn(), ...at, facing: yaw },
        k = new Set(["KeyW", "KeyE"]);
      let i = 0;
      for (; i < 1500; i++) {
        move(p, k, yaw, i === 0);
        if (p.grounded && p.y >= h.at(-1)! - 0.06) break;
      }
      if (i === 1500) failed.push(`${name} stuck ${p.state} at ${p.y}`);
      solids.length = 0;
      solids.push(...all);
    }
  } finally {
    solids.length = 0;
    solids.push(...all);
  }
  expect(failed).toEqual([]);
  // Every building is climbed to the top, a storey at a time.
}, 60000);
