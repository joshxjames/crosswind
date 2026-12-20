import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  euler,
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Rig,
  type Vec,
} from "../../src/skeleton";
import { clips } from "../../src/clips";
import { Animator, baseClip, jogBelow, sample } from "../../src/animator";
import { angles, gaits, legLength, referenceLeg } from "../../src/locomotion";
import { modelRig, parseModel } from "../../src/characterRig";

const reference = makeRig();
const model = parseModel(
  new Uint8Array(
    readFileSync(
      resolve(__dirname, "../../assets/models/characters/ranger.glb"),
    ),
  ),
);
const ranger = modelRig(model);
// The controller's ground speeds: walking, a run carrying something, the
// run and the sprint.
const speeds = { Walk: 3, Jog: 4.5, Run: 6, Sprint: 9 };
const dt = 1 / 240;
// Play a gait through the animator at a ground speed, as the game does, and
// record each foot's sole from heel to toe in the world, the body moving
// forward at that speed.
function play(rig: Rig, state: string, speed: number, seconds = 2) {
  const a = new Animator(rig);
  for (let i = 0; i < 240; i++) a.update(dt, { state, speed });
  const depth = solve(rig, restPose()).at[index.LeftFoot][1],
    k = legLength(rig) / referenceLeg;
  const sole: Vec[] = Array.from({ length: 9 }, (_, j) => [
    0,
    -depth,
    (-0.07 + (0.225 * j) / 8) * k,
  ]);
  const frames: { feet: Vec[][]; pose: ReturnType<typeof solve> }[] = [];
  for (let i = 0; i < seconds / dt; i++) {
    a.update(dt, { state, speed });
    const s = solve(rig, a.pose);
    frames.push({
      pose: s,
      feet: [index.LeftFoot, index.RightFoot].map((f) =>
        sole.map((o) => {
          const r = rotate(s.turn[f], o);
          return [
            s.at[f][0] + r[0],
            s.at[f][1] + r[1],
            s.at[f][2] + r[2] + speed * i * dt,
          ] as Vec;
        }),
      ),
    });
  }
  return { frames, label: a.label };
}
// Ground contact: for each foot on the ground, the speed of its best
// planted point (the slowest sole point within 4 mm of the ground); and the
// share of frames with neither foot down.
function contact(frames: ReturnType<typeof play>["frames"]) {
  const slips: number[] = [];
  let air = 0;
  for (let i = 1; i < frames.length; i++) {
    let down = false;
    for (const f of [0, 1]) {
      let best = Infinity;
      frames[i].feet[f].forEach((p, j) => {
        const q = frames[i - 1].feet[f][j];
        if (p[1] < 0.004 && q[1] < 0.004)
          best = Math.min(best, Math.hypot(p[0] - q[0], p[2] - q[2]) / dt);
      });
      if (best < Infinity) {
        down = true;
        slips.push(best);
      }
    }
    if (!down) air++;
  }
  slips.sort((a, b) => a - b);
  return {
    mean: slips.reduce((s, v) => s + v, 0) / slips.length,
    p90: slips[Math.floor(slips.length * 0.9)],
    flight: air / (frames.length - 1),
    lowest: Math.min(...frames.flatMap((f) => f.feet.flat().map((p) => p[1]))),
  };
}
const states = [
  ["Walk", speeds.Walk],
  ["Run", speeds.Jog],
  ["Run", speeds.Run],
  ["Sprint", speeds.Sprint],
] as const;

it("keeps the feet planted at the controller's speeds", () => {
  // Before the gaits were placed from the feet, a stance foot slid at
  // 0.4 to 1.2 m/s, and sank up to 6 cm into the ground.
  for (const [name, rig] of [
    ["reference", reference],
    ["ranger", ranger],
  ] as const)
    for (const [state, speed] of states) {
      const c = contact(play(rig, state, speed).frames);
      const label = `${name} ${state} at ${speed}`;
      expect(c.mean, label).toBeLessThan(0.15);
      expect(c.p90, label).toBeLessThan(0.3);
      // Nothing goes into the ground.
      expect(c.lowest, label).toBeGreaterThan(-0.008);
    }
  // NPCs stroll and jog slower than the player, some of them shorter; the
  // feet still hold.
  const short = modelRig(model, 1.62);
  for (const [state, speed] of [
    ["Walk", 1.65],
    ["Run", 3.2],
    ["Sprint", speeds.Sprint],
  ] as const) {
    expect(contact(play(ranger, state, speed).frames).mean).toBeLessThan(0.15);
    expect(contact(play(short, state, speed).frames).mean).toBeLessThan(0.15);
  }
});
it("leaves the ground between steps when running, never when walking", () => {
  const flight = (state: string, speed: number) =>
    contact(play(ranger, state, speed).frames).flight;
  expect(flight("Walk", speeds.Walk)).toBe(0);
  const run = flight("Run", speeds.Run),
    sprint = flight("Sprint", speeds.Sprint);
  expect(run).toBeGreaterThan(0.3);
  expect(sprint).toBeGreaterThan(run);
  expect(flight("Run", speeds.Jog)).toBeGreaterThan(0.2);
});
it("matches cadence to ground speed, the sprint longer and quicker", () => {
  // Steps per second for the imported figures at the controller's speeds,
  // and metres per step for the reference figure.
  const k = legLength(ranger) / referenceLeg;
  const cadence = (name: keyof typeof gaits, speed: number) =>
    (2 * speed) / (gaits[name].pace * k) / gaits[name].seconds;
  const step = (name: keyof typeof gaits) =>
    (gaits[name].pace * gaits[name].seconds) / 2;
  expect(cadence("walk", speeds.Walk)).toBeGreaterThan(2.6);
  expect(cadence("walk", speeds.Walk)).toBeLessThan(3.6);
  expect(cadence("run", speeds.Run)).toBeGreaterThan(2.9);
  expect(cadence("run", speeds.Run)).toBeLessThan(3.6);
  expect(cadence("sprint", speeds.Sprint)).toBeGreaterThan(
    cadence("run", speeds.Run) + 0.5,
  );
  expect(step("sprint")).toBeGreaterThan(step("run") + 0.2);
  expect(step("run")).toBeGreaterThan(step("jog"));
  expect(step("jog")).toBeGreaterThan(step("walk"));
  // A longer-legged figure takes longer strides at the same cadence.
  const playback = (rig: Rig) => {
    const a = new Animator(rig),
      seen: number[] = [];
    for (let i = 0; i < 4 / dt; i++) {
      a.update(dt, { state: "Run", speed: speeds.Run });
      if (a.events.length) seen.push(i * dt);
    }
    return (seen.at(-1)! - seen[0]) / (seen.length - 1);
  };
  expect(playback(ranger) / playback(reference)).toBeCloseTo(k, 1);
});
// Joint positions of a gait clip on the reference figure at phase t.
const at = (name: string, t: number) => {
  const p = restPose();
  sample(clips[name], t, reference, p);
  return { pose: p, solved: solve(reference, p) };
};
const cycle = (name: string, n = 96) =>
  Array.from({ length: n }, (_, i) => at(name, i / n));
const correlation = (a: number[], b: number[]) => {
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = mean(a),
    mb = mean(b);
  let ab = 0,
    aa = 0,
    bb = 0;
  a.forEach((x, i) => {
    ab += (x - ma) * (b[i] - mb);
    aa += (x - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  });
  return ab / Math.sqrt(aa * bb);
};
it("swings each arm with the opposite leg and turns the chest against the pelvis", () => {
  for (const name of ["walk", "jog", "run", "sprint"]) {
    const frames = cycle(name);
    // The left arm swings forward as the right thigh does, and back as the
    // left one comes through.
    const pitch = (bone: number) =>
      frames.map((f) => angles(f.pose.q[bone])[0]);
    expect(
      correlation(pitch(index.LeftUpperArm), pitch(index.RightUpperLeg)),
      name,
    ).toBeGreaterThan(0.8);
    expect(
      correlation(pitch(index.LeftUpperArm), pitch(index.LeftUpperLeg)),
      name,
    ).toBeLessThan(-0.8);
    // Pelvis and shoulders turn opposite ways, and the head faces forward.
    const yaw = (bone: number) =>
      frames.map((f) => {
        const ahead = rotate(f.solved.turn[bone], [0, 0, 1]);
        return Math.atan2(ahead[0], ahead[2]);
      });
    expect(correlation(yaw(index.Hips), yaw(index.Chest)), name).toBeLessThan(
      -0.9,
    );
    for (const y of yaw(index.Head))
      expect(Math.abs(y), name).toBeLessThan(0.02);
  }
  // Elbows bent near a right angle running, more at a sprint.
  const elbow = (name: string) =>
    Math.max(
      ...cycle(name).map((f) => -angles(f.pose.q[index.LeftLowerArm])[0]),
    );
  expect(elbow("run")).toBeGreaterThan(85);
  expect(elbow("sprint")).toBeGreaterThan(elbow("run"));
  expect(elbow("walk")).toBeLessThan(45);
});
it("leans further and drives the knees higher the faster it goes", () => {
  const trunk = (name: string) => {
    const lean = cycle(name).map((f) => {
      const h = f.solved.at[index.Hips],
        n = f.solved.at[index.Neck];
      return (Math.atan2(n[2] - h[2], n[1] - h[1]) * 180) / Math.PI;
    });
    return lean.reduce((s, v) => s + v, 0) / lean.length;
  };
  const leans = ["walk", "jog", "run", "sprint"].map(trunk);
  leans.forEach((l, i) => i && expect(l).toBeGreaterThan(leans[i - 1] + 2));
  expect(leans[0]).toBeGreaterThan(1);
  // Knee drive: how far forward of the hip the thigh swings, degrees.
  const drive = (name: string) =>
    Math.max(
      ...cycle(name).map((f) => {
        const hip = f.solved.at[index.LeftUpperLeg],
          knee = f.solved.at[index.LeftLowerLeg];
        return (Math.atan2(knee[2] - hip[2], hip[1] - knee[1]) * 180) / Math.PI;
      }),
    );
  expect(drive("walk")).toBeLessThan(45);
  expect(drive("jog")).toBeLessThan(drive("run") - 5);
  expect(drive("run")).toBeGreaterThan(52);
  expect(drive("run")).toBeLessThan(63);
  expect(drive("sprint")).toBeGreaterThan(drive("run") + 8);
  expect(drive("sprint")).toBeLessThan(78);
  // Heel recovery: the swing heel folds up behind towards the seat.
  const fold = (name: string) =>
    Math.max(
      ...cycle(name).map((f) => angles(f.pose.q[index.LeftLowerLeg])[0]),
    );
  expect(fold("run")).toBeGreaterThan(115);
  expect(fold("sprint")).toBeGreaterThan(fold("run"));
  // The head stays level: its pitch in the world within a few degrees.
  for (const name of ["walk", "run", "sprint"])
    for (const f of cycle(name)) {
      const ahead = rotate(f.solved.turn[index.Head], [0, 0, 1]);
      expect(Math.abs(Math.asin(ahead[1])), name).toBeLessThan(0.1);
    }
});
it("lifts the knees as a runner does, not as in a high-knee drill", () => {
  // Peak thigh angle forward of vertical and the highest the knee comes,
  // as a share of the standing hip height, played as the game plays them.
  // Runners swing the thigh to about 45 degrees jogging, 50 to 65 running
  // and 70 or so sprinting; the gaits once drove it to 68, 73 and 87, the
  // knee near hip height at a sprint. The bands hold for figures with a
  // shorter thigh than shin, too.
  const lift = (rig: Rig, state: string, speed: number) => {
    const hip = solve(rig, restPose()).at[index.LeftUpperLeg][1];
    let thigh = -Infinity,
      knee = 0;
    for (const { pose } of play(rig, state, speed).frames) {
      const h = pose.at[index.LeftUpperLeg],
        k = pose.at[index.LeftLowerLeg];
      thigh = Math.max(
        thigh,
        (Math.atan2(k[2] - h[2], h[1] - k[1]) * 180) / Math.PI,
      );
      knee = Math.max(knee, k[1] / hip);
    }
    return { thigh, knee };
  };
  const female = modelRig(
    parseModel(
      new Uint8Array(
        readFileSync(
          resolve(__dirname, "../../assets/models/characters/rangerf.glb"),
        ),
      ),
    ),
  );
  const bands = [
    ["Run", speeds.Jog, 42, 55, 0.66],
    ["Run", speeds.Run, 52, 63, 0.73],
    ["Sprint", speeds.Sprint, 64, 76, 0.82],
  ] as const;
  for (const [name, rig] of [
    ["reference", reference],
    ["ranger", ranger],
    ["rangerf", female],
  ] as const) {
    const seen = bands.map(([state, speed, low, high, top]) => {
      const l = lift(rig, state, speed),
        label = `${name} ${state} at ${speed}`;
      expect(l.thigh, label).toBeGreaterThan(low);
      expect(l.thigh, label).toBeLessThan(high);
      expect(l.knee, label).toBeLessThan(top);
      return l.thigh;
    });
    seen.forEach(
      (t, i) => i && expect(t, name).toBeGreaterThan(seen[i - 1] + 5),
    );
  }
});
it("bobs a few centimetres, lowest over the foot when running", () => {
  for (const name of ["run", "sprint"]) {
    const g = gaits[name as "run" | "sprint"];
    const ys = cycle(name).map((f) => f.solved.at[index.Hips][1]);
    const bob = Math.max(...ys) - Math.min(...ys);
    expect(bob, name).toBeGreaterThan(0.04);
    expect(bob, name).toBeLessThan(0.07);
    // Lowest at the middle of a stance, highest in the flight.
    const low = at(name, 0.25 + g.duty / 2).solved.at[index.Hips][1];
    const high = at(name, 0.25 + g.duty / 2 + 0.25).solved.at[index.Hips][1];
    expect(low, name).toBeLessThan(Math.min(...ys) + 0.005);
    expect(high, name).toBeGreaterThan(Math.max(...ys) - 0.005);
  }
  // A walk rides highest over the standing foot.
  const walk = cycle("walk").map((f) => f.solved.at[index.Hips][1]);
  const mid = at("walk", 0.25 + gaits.walk.duty / 2).solved.at[index.Hips][1];
  expect(mid).toBeGreaterThan(Math.max(...walk) - 0.005);
});
it("jogs below a run's speed and keeps the stride across gaits", () => {
  expect(baseClip({ state: "Run", speed: jogBelow - 0.1 })).toBe("jog");
  expect(baseClip({ state: "Run", speed: 6 })).toBe("run");
  // Into a sprint mid-stride: the footfalls carry on in step.
  const a = new Animator(ranger),
    steps: [number, string][] = [];
  for (let i = 0; i < 3 / dt; i++) {
    const sprint = i * dt > 1.5;
    a.update(dt, {
      state: sprint ? "Sprint" : "Run",
      speed: sprint ? speeds.Sprint : speeds.Run,
    });
    for (const e of a.events) steps.push([i * dt, e]);
  }
  steps.forEach(([, e], i) => i && expect(e).not.toBe(steps[i - 1][1]));
  const gaps = steps.slice(1).map(([t], i) => t - steps[i][0]);
  // No step is cut short or doubled at the change.
  expect(Math.min(...gaps)).toBeGreaterThan(0.2);
  expect(Math.max(...gaps)).toBeLessThan(0.38);
  expect(a.label).toBe("sprint");
});
it("converts rotations back to the angles they were built from", () => {
  for (const [x, y, z] of [
    [10, 20, 30],
    [-70, 5, -8],
    [130, -3, 4],
    [-120, 10, 0],
  ]) {
    const q = euler(x, y, z),
      back = euler(...angles(q));
    const dot = q.reduce((s, v, i) => s + v * back[i], 0);
    expect(Math.abs(dot)).toBeCloseTo(1, 6);
  }
  // A knee bent past a right angle reads as a bend, not a half turn.
  expect(angles(euler(130))[0]).toBeCloseTo(130, 3);
});
