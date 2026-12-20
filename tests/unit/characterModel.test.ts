import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  fingerTurns,
  modelJoints,
  modelRig,
  parseModel,
  pivot,
  skinPoint,
} from "../../src/characterRig";
import {
  euler,
  index,
  makeRig,
  names,
  restPose,
  solve,
  type Pose,
  type Vec,
} from "../../src/skeleton";
import { clips } from "../../src/clips";
import { sample } from "../../src/animator";

const file = (name: string) =>
  new Uint8Array(
    readFileSync(resolve(__dirname, "../../assets/models/characters", name)),
  );
const model = parseModel(file("ranger.glb"));
const near = (a: Vec, b: Vec, tolerance: number, label: string) =>
  a.forEach((v, i) =>
    expect(Math.abs(v - b[i]), label + " " + "xyz"[i]).toBeLessThan(tolerance),
  );
// A spread of poses: every clip at several phases, and random turns.
function poses() {
  const out: [string, Pose][] = [["rest", restPose()]];
  const rig = modelRig(model);
  for (const [name, clip] of Object.entries(clips))
    for (const t of [0, 0.3, 0.7]) {
      const p = restPose();
      sample(clip, t, rig, p);
      out.push([name + "@" + t, p]);
    }
  let seed = 7;
  const random = () =>
    ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let n = 0; n < 20; n++) {
    const p = restPose();
    p.q = p.q.map(() => euler(random() * 90, random() * 60, random() * 60));
    p.root = [random() * 0.3, random() * 0.3, random() * 0.3];
    out.push(["random" + n, p]);
  }
  return out;
}

it("reads the imported ranger as the game's skeleton plus fingers", () => {
  expect(model.names.slice(0, names.length)).toEqual([...names]);
  expect(model.names.length).toBe(names.length + 30);
  expect(model.height).toBeGreaterThan(1.75);
  expect(model.height).toBeLessThan(1.86);
  // Mirrored into game space: the left arm hangs at -X.
  const rig = modelRig(model);
  const rest = solve(rig, restPose()).at;
  expect(rest[index.LeftHand][0]).toBeLessThan(-0.1);
  expect(rest[index.RightHand][0]).toBeGreaterThan(0.1);
  // Limbs hang straight below their parent joint, as the game's IK expects.
  for (const b of ["LeftLowerArm", "LeftHand", "RightLowerLeg", "RightFoot"])
    expect(rig.offsets[index[b as keyof typeof index]].slice(0, 1)).toEqual([
      0,
    ]);
  // Feet near the ground and hands about hip height, like the reference.
  expect(rest[index.LeftFoot][1]).toBeGreaterThan(0.03);
  expect(rest[index.LeftFoot][1]).toBeLessThan(0.1);
  const reference = solve(makeRig(), restPose()).at;
  expect(
    Math.abs(rest[index.LeftHand][1] - reference[index.LeftHand][1]),
  ).toBeLessThan(0.08);
  expect(Math.abs(rest[index.Head][1] - reference[index.Head][1])).toBeLessThan(
    0.08,
  );
});

it("moves each joint of the mesh exactly where the game's solver puts it", () => {
  for (const height of [model.height, 1.68, 1.96]) {
    const rig = modelRig(model, height);
    for (const [label, pose] of poses()) {
      const joints = modelJoints(
        model,
        rig,
        pose,
        fingerTurns(model, 0.3, 0.8),
      );
      const want = solve(rig, pose).at;
      for (let b = 0; b < names.length; b++)
        near(
          skinPoint(model, rig, joints, b, pivot(model, b)),
          want[b],
          1e-5,
          label + " " + names[b],
        );
      // The fingers stay on their hand.
      for (let b = names.length; b < model.names.length; b++) {
        const at = skinPoint(model, rig, joints, b, pivot(model, b));
        const hand =
          want[
            model.names[b].startsWith("Left") ? index.LeftHand : index.RightHand
          ];
        expect(
          Math.hypot(at[0] - hand[0], at[1] - hand[1], at[2] - hand[2]),
        ).toBeLessThan(0.2 * rig.scale);
      }
    }
  }
});

it("agrees with Babylon's skinning matrices", () => {
  // The renderer builds bones from the same offsets and bind matrices: check
  // its row-vector matrix order against the game's own solver.
  const rig = modelRig(model, 1.81);
  const k = rig.height / model.height;
  for (const [label, pose] of poses().slice(0, 40)) {
    const fingers = fingerTurns(model, 1, 0);
    const world: Matrix[] = [];
    const want = modelJoints(model, rig, pose, fingers);
    model.names.forEach((_, i) => {
      const p = model.parents[i];
      const q = i < names.length ? pose.q[i] : fingers[i];
      const o =
        i < names.length ? rig.offsets[i] : model.offsets[i].map((x) => x * k);
      const t = p < 0 ? o.map((x, a) => x + pose.root[a]) : o;
      const local = Matrix.Compose(
        Vector3.One(),
        new Quaternion(q[0], q[1], q[2], q[3]),
        new Vector3(t[0], t[1], t[2]),
      );
      world[i] = p < 0 ? local : local.multiply(world[p]);
      const skin = Matrix.FromArray(model.inverse[i])
        .multiply(Matrix.Scaling(k, k, k))
        .multiply(world[i]);
      const at = Vector3.TransformCoordinates(
        Vector3.FromArray(pivot(model, i)),
        skin,
      );
      near([at.x, at.y, at.z], want.at[i], 1e-4, label + " " + model.names[i]);
    });
  }
});

it("binds every vertex to at most four bones with whole weights", () => {
  for (const p of model.primitives) {
    for (let v = 0; v < p.weights.length; v += 4) {
      const sum =
        p.weights[v] + p.weights[v + 1] + p.weights[v + 2] + p.weights[v + 3];
      expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
    }
    expect(Math.max(...p.joints)).toBeLessThan(model.names.length);
  }
});

it("hangs the arms by the body in the rest pose", () => {
  // Skin the mesh at rest: the hands' vertices lie around the hand joint,
  // below the hip, and no vertex sticks out sideways as in the T-pose.
  const rig = modelRig(model);
  const joints = modelJoints(model, rig, restPose(), fingerTurns(model, 0, 0));
  let widest = 0;
  for (const p of model.primitives)
    for (let v = 0; v < p.positions.length / 3; v++) {
      const at: Vec = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const w = p.weights[v * 4 + k];
        if (!w) continue;
        const s = skinPoint(model, rig, joints, p.joints[v * 4 + k], [
          p.positions[v * 3],
          p.positions[v * 3 + 1],
          p.positions[v * 3 + 2],
        ]);
        at.forEach((_, a) => (at[a] += s[a] * w));
      }
      widest = Math.max(widest, Math.abs(at[0]));
    }
  expect(widest).toBeLessThan(0.36);
});
