import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { architecture, relief, ribbon } from "../../src/architecture";
import { Animator } from "../../src/animator";
import { Grounding, PlayerDriver } from "../../src/characterMotion";
import {
  fingerTurns,
  modelJoints,
  modelRig,
  parseModel,
  skinPoint,
} from "../../src/characterRig";
import { Combat } from "../../src/combat";
import { dt, move, radius, spawn } from "../../src/controller";
import { city, installCity } from "../../src/district";
import { storeyed, strips } from "../../src/holds";
import { index, type Vec } from "../../src/skeleton";
import { decor, skin, solids, type Box } from "../../src/world";

// Standing on any roof in the yard or the city, the feet rest on the roof
// that is drawn: nothing drawn over a top rises above it, the controller
// stands the player on the top, and the posed figure's soles stay on it,
// also part way off an edge, where the capsule sinks round the corner.
const before = solids.length;
beforeAll(() => installCity());
afterAll(() => {
  solids.splice(before);
});
// Tree canopies are solid, but their crowns are drawn standing on them.
const leaves = new Set(["#557d64", "#658f74"]);
const roofs = () =>
  solids.filter(
    (b) =>
      !b.angle &&
      !b.built &&
      !leaves.has(b.colour) &&
      Math.max(b.w, b.d) < 100 &&
      Math.min(b.w, b.d) >= 1.2 &&
      b.y + b.h / 2 >= 2,
  );
const plan = (b: Box) => {
  const w = b.cross ? b.d : b.w,
    d = b.cross ? b.w : b.d;
  return { x0: b.x - w / 2, x1: b.x + w / 2, z0: b.z - d / 2, z1: b.z + d / 2 };
};

it("draws nothing over a roof that rises above the roof", () => {
  const drawn: [string, Box][] = [
    ...decor.map((b): [string, Box] => ["decor", b]),
    ...[...city.values()].flatMap((c) =>
      c.detail
        .filter((b) => !ribbon(b))
        .map((b): [string, Box] => ["detail", b]),
    ),
    ...solids
      .filter(storeyed)
      .flatMap((b) => strips(b))
      .map((b): [string, Box] => ["ledge", b]),
    ...architecture(solids, solids).map((b): [string, Box] => ["dressing", b]),
  ];
  const bad: string[] = [];
  let checked = 0;
  for (const roof of roofs()) {
    const top = roof.y + roof.h / 2,
      // Relief along the walls that rise from a top may stand on it.
      r = plan(roof),
      inner = {
        x0: r.x0 + relief,
        x1: r.x1 - relief,
        z0: r.z0 + relief,
        z1: r.z1 - relief,
      };
    for (const [source, b] of drawn) {
      if (b.angle) continue;
      const q = plan(b),
        y0 = b.y - b.h / 2,
        y1 = b.y + b.h / 2;
      // Poles and flags stand up out of the way of the feet; anything
      // overhead is not underfoot.
      if (Math.min(q.x1 - q.x0, q.z1 - q.z0) < 0.3 || y0 > top + 1.9) continue;
      if (
        q.x1 <= inner.x0 ||
        q.x0 >= inner.x1 ||
        q.z1 <= inner.z0 ||
        q.z0 >= inner.z1
      )
        continue;
      checked++;
      if (y1 > top + skin + 1e-6 && y0 < top + 1.9)
        bad.push(
          `${source} ${b.colour} ${(y1 - top).toFixed(3)} m above the top of ` +
            JSON.stringify(roof),
        );
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(checked).toBeGreaterThan(50);
}, 60_000);

const model = parseModel(
  new Uint8Array(
    readFileSync(
      resolve(import.meta.dirname, "../../assets/models/characters/ranger.glb"),
    ),
  ),
);
const rig = modelRig(model);
// The vertices bound mostly to the feet, with their bones and weights.
const soles = model.primitives.flatMap((p) => {
  const out: { v: Vec; bones: [number, number][] }[] = [];
  for (let v = 0; v < p.positions.length / 3; v++) {
    const bones: [number, number][] = [];
    let foot = 0;
    for (let k = 0; k < 4; k++) {
      const w = p.weights[v * 4 + k],
        j = p.joints[v * 4 + k];
      if (!w) continue;
      bones.push([j, w]);
      if (j === index.LeftFoot || j === index.RightFoot) foot += w;
    }
    if (foot > 0.5)
      out.push({
        v: [p.positions[v * 3], p.positions[v * 3 + 1], p.positions[v * 3 + 2]],
        bones,
      });
  }
  return out;
});
// Stand still at (x, z) dropped onto height y; the player and the lowest
// point of the drawn soles after the figure has settled.
function stand(x: number, y: number, z: number, facing: number) {
  const p = Object.assign(spawn(), { x, y, z, facing, grounded: false }),
    c = new Combat(),
    animator = new Animator(rig),
    driver = new PlayerDriver(),
    grounding = new Grounding();
  let pose = animator.update(dt, driver.motion(dt, p, c, 0));
  for (let i = 0; i < 60; i++) {
    move(p, new Set(), 0, false);
    pose = animator.update(dt, driver.motion(dt, p, c, 0));
    grounding.apply(rig, pose, dt, p, p.state, p.grounded && !p.tr.action);
  }
  const joints = modelJoints(model, rig, pose, fingerTurns(model, 0.15, 0.15));
  let low = Infinity;
  for (const { v, bones } of soles) {
    let y = 0;
    for (const [j, w] of bones) y += w * skinPoint(model, rig, joints, j, v)[1];
    low = Math.min(low, y);
  }
  return { p, sole: p.y + low };
}

it("stands the feet on every roof, in the middle and part way off an edge", () => {
  const bad: string[] = [];
  let edges = 0;
  for (const roof of roofs()) {
    const top = roof.y + roof.h / 2,
      r = plan(roof);
    const middle = stand(roof.x, top + 0.02, roof.z, 0);
    if (Math.abs(middle.p.y - top) > 1e-6)
      bad.push(
        `stands at ${middle.p.y} on the top ${top} of ${JSON.stringify(roof)}`,
      );
    if (middle.sole < top - 0.025 || middle.sole > top + 0.02)
      bad.push(
        `sole at ${middle.sole.toFixed(3)} on the top ${top} of ${JSON.stringify(roof)}`,
      );
    // A quarter metre off the middle of each side, facing out: the capsule
    // rests on the corner 12 cm below the top.
    for (const [x, z, facing] of [
      [r.x1 + 0.25, roof.z, Math.PI / 2],
      [r.x0 - 0.25, roof.z, -Math.PI / 2],
      [roof.x, r.z1 + 0.25, 0],
      [roof.x, r.z0 - 0.25, Math.PI],
    ]) {
      const edge = stand(x, top + 0.02, z, facing);
      // Something else is underneath, or the player fell or stepped off.
      if (
        !edge.p.grounded ||
        Math.abs(edge.p.y - (top - radius + Math.sqrt(radius ** 2 - 0.0625))) >
          1e-3
      )
        continue;
      edges++;
      if (edge.sole < top - 0.025)
        bad.push(
          `sole ${(top - edge.sole).toFixed(3)} m below the edge of ${JSON.stringify(roof)} at ${x}, ${z}`,
        );
    }
  }
  expect(bad.slice(0, 5)).toEqual([]);
  expect(roofs().length).toBeGreaterThan(200);
  expect(edges).toBeGreaterThan(300);
}, 120_000);
