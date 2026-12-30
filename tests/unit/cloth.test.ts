import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { modelRig, parseModel } from "../../src/characterRig";
import {
  ClothSim,
  clothLayout,
  clothTuning,
  hoodDownWeights,
  rootTurn,
  type ClothBone,
} from "../../src/cloth";
import {
  euler,
  index,
  restPose,
  type Pose,
  type Vec,
} from "../../src/skeleton";

const load = (name: string) =>
  parseModel(
    new Uint8Array(
      readFileSync(
        resolve(__dirname, "../../assets/models/characters", name + ".glb"),
      ),
    ),
  );
const ranger = load("ranger");
const layout = clothLayout(ranger);
const rig = modelRig(ranger);
const named = (name: string) => layout.bones.findIndex((b) => b.name === name);
const front = named("SkirtFront"),
  back = named("SkirtBack"),
  right = named("SkirtRight"),
  left = named("SkirtLeft");
const dt = 1 / 60;
// Drives a sim along a path: where the root is and which way it faces at a
// time, and the pose; calls `look` after every frame.
function drive(
  sim: ClothSim,
  seconds: number,
  path: (t: number) => { at: Vec; yaw?: number },
  look?: (t: number) => void,
  pose: Pose = restPose(),
  from = 0,
  step = dt,
) {
  for (let t = from; t < from + seconds - 1e-9; t += step) {
    const p = path(t + step);
    sim.update(step, pose, p.at, rootTurn(p.yaw ?? 0));
    look?.(t + step);
  }
}
const swingOf = (sim: ClothSim, i: number) => Math.hypot(...sim.swing[i]);
const finite = (sim: ClothSim) =>
  sim.swing.every((s) => s.every(Number.isFinite)) &&
  sim.q.every((q) => q.every(Number.isFinite));

describe("cloth layout", () => {
  it("hangs the jerkin's skirt from four panels and the hood from the collar", () => {
    expect(layout.bones.map((b) => b.name)).toEqual([
      "SkirtFront",
      "SkirtRight",
      "SkirtBack",
      "SkirtLeft",
      "Hood",
    ]);
    for (const b of layout.bones.slice(0, 4)) {
      expect(b.parent).toBe(index.Hips);
      expect(b.length).toBeGreaterThan(0.08);
      expect(b.length).toBeLessThan(0.3);
    }
  });
  it("weights only the skirt below the belt, every vertex summing to one", () => {
    const first = ranger.names.length;
    let cloth = 0;
    ranger.primitives.forEach((p, n) => {
      const js = layout.joints[n],
        ws = layout.weights[n];
      for (let v = 0; v < p.positions.length / 3; v++) {
        const sum = ws.slice(v * 4, v * 4 + 4).reduce((a, b) => a + b, 0);
        if (sum) expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
        let on = 0;
        for (let k = 0; k < 4; k++)
          if (js[v * 4 + k] >= first) on += ws[v * 4 + k];
        if (!on) continue;
        cloth++;
        const y = p.positions[v * 3 + 1];
        // Between the hem and the belt, never the trousers or the boots.
        expect(y).toBeLessThan(1.06);
        expect(y).toBeGreaterThan(0.9);
        expect(p.group).toBe("body");
      }
    });
    expect(cloth).toBeGreaterThan(300);
    // The model's own arrays are left as they were.
    expect(layout.joints[0]).not.toBe(ranger.primitives[0].joints);
    expect(Math.max(...ranger.primitives[0].joints)).toBeLessThan(first);
  });
  it("gives long hair a bone and leaves the peasant's trousers alone", () => {
    const peasantf = load("peasantf");
    const hair = clothLayout(peasantf).bones;
    expect(hair.map((b) => b.kind)).toEqual(["hair"]);
    expect(hair[0].parent).toBe(index.Head);
    const peasant = clothLayout(load("peasant"));
    expect(peasant.bones.filter((b) => b.kind === "skirt")).toHaveLength(4);
  });
  it("lays the hood's cowl on its bone only while it is down", () => {
    const hood = ranger.primitives.find((p) => p.group === "hood")!;
    const bone =
      ranger.names.length + layout.bones.findIndex((b) => b.kind === "hood");
    const down = hoodDownWeights(
      hood.positions,
      hood.normals,
      hood.joints,
      hood.weights,
      index.Chest,
      bone,
    );
    const on = down.joints.filter((j, i) => j === bone && down.weights[i] > 0);
    expect(on.length).toBeGreaterThan(100);
    // Nothing is left on the head or the neck.
    down.joints.forEach((j, i) => {
      if (down.weights[i] > 0) {
        expect(j).not.toBe(index.Head);
        expect(j).not.toBe(index.Neck);
      }
    });
  });
});

describe("cloth sim", () => {
  const sim = () => new ClothSim(layout.bones, rig);
  it("hangs still at rest", () => {
    const s = sim();
    drive(s, 5, () => ({ at: [0, 0, 0] }));
    expect(finite(s)).toBe(true);
    // Only the breeze moves it.
    for (let i = 0; i < 4; i++) expect(swingOf(s, i)).toBeLessThan(0.06);
  });
  it("trails behind when setting off and flies forward on a sudden stop", () => {
    const s = sim();
    drive(s, 1, () => ({ at: [0, 0, 0] }));
    // From standing to a 6 m/s run in a third of a second, along +Z.
    let z = 0,
      v = 0,
      trail = 0;
    drive(
      s,
      0.33,
      () => {
        v = Math.min(6, v + 18 * dt);
        z += v * dt;
        return { at: [0, 0, z] };
      },
      () => (trail = Math.min(trail, s.swing[back][1])),
      undefined,
      1,
    );
    expect(trail).toBeLessThan(-0.15);
    // Running steadily the air holds the hems back.
    drive(
      s,
      2,
      () => ({ at: [0, 0, (z += 6 * dt)] }),
      undefined,
      undefined,
      1.33,
    );
    expect(s.swing[back][1]).toBeLessThan(-0.05);
    // Stopped dead: the front carries on forward, out from the legs (the
    // back only as far as the seat allows).
    let ahead = -Infinity;
    drive(
      s,
      0.4,
      () => ({ at: [0, 0, z] }),
      () => (ahead = Math.max(ahead, s.swing[front][1])),
      undefined,
      3.33,
    );
    expect(ahead).toBeGreaterThan(0.12);
    // And settle back again.
    drive(s, 3, () => ({ at: [0, 0, z] }), undefined, undefined, 3.73);
    for (let i = 0; i < 4; i++) expect(swingOf(s, i)).toBeLessThan(0.06);
    expect(finite(s)).toBe(true);
  });
  it("swings out on a turn", () => {
    const s = sim();
    // Running at 6 m/s round a 3 m circle to the left (yaw grows: the
    // figure turns towards +X, its right... so left turns are negative).
    const r = 3,
      w = 6 / r;
    const at = (t: number) => {
      const a = -w * t;
      return {
        at: [r * Math.cos(a) - r, 0, -r * Math.sin(a)] as Vec,
        yaw: a,
      };
    };
    drive(s, 2, at);
    // The figure turns left (towards -X); its hems are flung out to the
    // right, +X in its own frame.
    expect(s.swing[left][0]).toBeGreaterThan(0.05);
    expect(s.swing[right][0]).toBeGreaterThan(0.05);
    expect(finite(s)).toBe(true);
  });
  it("lifts in a fall", () => {
    const s = sim();
    drive(s, 1, () => ({ at: [0, 20, 0] }));
    let y = 20,
      vy = 0,
      most = 0;
    drive(
      s,
      0.8,
      () => {
        vy -= 20 * dt;
        y += vy * dt;
        return { at: [0, y, 0] };
      },
      () => (most = Math.max(most, swingOf(s, front), swingOf(s, back))),
      undefined,
      1,
    );
    expect(most).toBeGreaterThan(0.3);
  });
  it("keeps every swing within its cone, however hard it is thrown about", () => {
    const s = sim();
    let seed = 7;
    const random = () =>
      ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const p: Vec = [0, 0, 0];
    let yaw = 0;
    drive(
      s,
      6,
      () => {
        p[0] += random() * 0.4;
        p[1] += random() * 0.4;
        p[2] += random() * 0.4;
        yaw += random() * 0.8;
        return { at: [...p] as Vec, yaw };
      },
      () => {
        layout.bones.forEach((b: ClothBone, i) =>
          expect(swingOf(s, i)).toBeLessThanOrEqual(
            clothTuning[b.kind].cone + 1e-9,
          ),
        );
        // A hem never swings far into the body.
        layout.bones.forEach((b, i) => {
          const out = s.swing[i][0] * b.out[0] + s.swing[i][1] * b.out[1];
          expect(out).toBeGreaterThanOrEqual(
            -clothTuning[b.kind].inward - 1e-9,
          );
        });
      },
    );
    expect(finite(s)).toBe(true);
  });
  it("starts again at rest after a teleport or a long pause", () => {
    const s = sim();
    let z = 0;
    drive(s, 1, () => ({ at: [0, 0, (z += 6 * dt)] }));
    expect(swingOf(s, back)).toBeGreaterThan(0.03);
    s.update(dt, restPose(), [100, 0, 0], rootTurn(0));
    for (let i = 0; i < layout.bones.length; i++) expect(swingOf(s, i)).toBe(0);
    s.update(dt, restPose(), [100, 0, 0.2], rootTurn(0));
    s.update(0.5, restPose(), [100, 0, 3], rootTurn(0));
    for (let i = 0; i < layout.bones.length; i++) expect(swingOf(s, i)).toBe(0);
  });
  it("moves alike posed every frame or every other", () => {
    const a = sim(),
      b = sim();
    const path = (t: number) => ({
      at: [0, 0, 3 * t * t] as Vec,
    });
    drive(a, 1, path);
    drive(b, 1, path, undefined, undefined, 0, 2 * dt);
    expect(Math.abs(a.swing[back][1] - b.swing[back][1])).toBeLessThan(0.05);
  });
  it("lets a raised knee push the front of the skirt out", () => {
    const s = sim();
    const pose = restPose();
    pose.q[index.LeftUpperLeg] = euler(-80);
    drive(s, 1, () => ({ at: [0, 0, 0] }), undefined, pose);
    expect(s.swing[front][1]).toBeGreaterThan(0.3);
    // The back hangs as it did.
    expect(Math.abs(s.swing[back][1])).toBeLessThan(0.08);
  });
});
