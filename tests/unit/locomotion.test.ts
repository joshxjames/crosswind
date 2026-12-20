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
import { clips, compile } from "../../src/clips";
import { Animator, baseClip, jogBelow, sample } from "../../src/animator";
import {
  angles,
  gaitSource,
  gaits,
  legLength,
  referenceLeg,
} from "../../src/locomotion";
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
  expect(drive("run")).toBeGreaterThan(42);
  expect(drive("run")).toBeLessThan(54);
  expect(drive("sprint")).toBeGreaterThan(drive("run") + 12);
  expect(drive("sprint")).toBeLessThan(74);
  // Heel recovery: the swing heel folds up behind towards the seat.
  const fold = (name: string) =>
    Math.max(
      ...cycle(name).map((f) => angles(f.pose.q[index.LeftLowerLeg])[0]),
    );
  expect(fold("run")).toBeGreaterThan(105);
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
  // Runners swing the thigh to about 35 to 40 degrees jogging, 45 to 50
  // running and 65 to 70 sprinting (see the table above the gaits); the
  // gaits once drove it to 68, 73 and 87, the knee near hip height at a
  // sprint, and then to 49, 58 and 70. The bands hold for figures with a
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
    ["Run", speeds.Jog, 33, 45, 0.65],
    ["Run", speeds.Run, 42, 54, 0.7],
    ["Sprint", speeds.Sprint, 62, 74, 0.8],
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
// Sagittal leg angles through one stride from the left touchdown, for a
// figure's own gait clips: thigh and shank forward of vertical in the world
// (the thigh is the hip angle less the pelvis tilt), knee flexion, and
// ankle dorsiflexion from standing (negative: pointed).
function stride(name: keyof typeof gaits, rig: Rig, n = 96) {
  const clip = compile(name, gaitSource(name, rig)),
    d = 180 / Math.PI;
  return Array.from({ length: n }, (_, i) => {
    const p = restPose();
    sample(clip, (0.25 + i / n) % 1, rig, p);
    const s = solve(rig, p),
      h = s.at[index.LeftUpperLeg],
      k = s.at[index.LeftLowerLeg],
      f = s.at[index.LeftFoot];
    const thigh = Math.atan2(k[2] - h[2], h[1] - k[1]) * d,
      shank = Math.atan2(f[2] - k[2], k[1] - f[1]) * d;
    const toe = rotate(s.turn[index.LeftFoot], [0, 0, 1]);
    return {
      gc: i / n,
      thigh,
      shank,
      knee: thigh - shank,
      ankle: -shank - Math.atan2(-toe[1], toe[2]) * d,
      ahead: (f[2] - h[2]) / legLength(rig),
    };
  });
}
// Reference curves, % of the stride from touchdown against degrees, drawn
// through the event values in the table above the gaits in locomotion.ts.
type Curve = [number, number][];
const literature: Record<
  "jog" | "run" | "sprint",
  { thigh: Curve; knee: Curve }
> = {
  jog: {
    thigh: [
      [0, 25],
      [0.3, -23],
      [0.45, -6],
      [0.6, 18],
      [0.8, 39],
      [0.9, 35],
      [1, 25],
    ],
    knee: [
      [0, 18],
      [0.13, 42],
      [0.31, 22],
      [0.45, 70],
      [0.62, 100],
      [0.8, 62],
      [0.93, 18],
      [1, 18],
    ],
  },
  run: {
    thigh: [
      [0, 28],
      [0.25, -27],
      [0.42, 2],
      [0.6, 30],
      [0.78, 49],
      [0.9, 42],
      [1, 28],
    ],
    knee: [
      [0, 20],
      [0.1, 42],
      [0.26, 22],
      [0.4, 78],
      [0.56, 118],
      [0.72, 85],
      [0.92, 16],
      [1, 20],
    ],
  },
  sprint: {
    thigh: [
      [0, 33],
      [0.22, -29],
      [0.38, 5],
      [0.55, 45],
      [0.72, 67],
      [0.86, 55],
      [1, 33],
    ],
    knee: [
      [0, 27],
      [0.08, 40],
      [0.23, 25],
      [0.35, 85],
      [0.5, 132],
      [0.62, 112],
      [0.76, 70],
      [0.92, 24],
      [1, 27],
    ],
  },
};
const along = (c: Curve, x: number) => {
  const i = c.findIndex(([at], j) => j > 0 && x <= at);
  const [a, va] = c[i - 1],
    [b, vb] = c[i];
  return va + ((vb - va) * (x - a)) / (b - a);
};
it("moves the legs through a stride as runners do", () => {
  const female = modelRig(
    parseModel(
      new Uint8Array(
        readFileSync(
          resolve(__dirname, "../../assets/models/characters/rangerf.glb"),
        ),
      ),
    ),
  );
  // Events against bands from the literature, widened by a few degrees for
  // runners' spread: [low, high].
  type Band = [number, number];
  const events: Record<
    "jog" | "run" | "sprint",
    {
      duty: Band;
      touchdown: { thigh: Band; knee: Band; shank: Band; ahead: Band };
      yield: Band;
      dorsiflexion: Band;
      toeoff: { thigh: Band; ankle: Band };
      lift: Band;
      liftAt: Band;
      fold: Band;
      foldAt: Band;
      reach: Band;
    }
  > = {
    jog: {
      duty: [0.28, 0.36],
      touchdown: {
        thigh: [18, 32],
        knee: [10, 25],
        shank: [0, 14],
        ahead: [0.15, 0.4],
      },
      yield: [34, 48],
      dorsiflexion: [18, 34],
      toeoff: { thigh: [-30, -15], ankle: [-38, -15] },
      lift: [33, 45],
      liftAt: [0.74, 0.9],
      fold: [85, 110],
      foldAt: [0.55, 0.7],
      reach: [8, 25],
    },
    run: {
      duty: [0.23, 0.3],
      touchdown: {
        thigh: [22, 36],
        knee: [14, 30],
        shank: [0, 15],
        ahead: [0.2, 0.42],
      },
      yield: [38, 52],
      dorsiflexion: [18, 38],
      toeoff: { thigh: [-35, -18], ankle: [-38, -18] },
      lift: [42, 54],
      liftAt: [0.72, 0.88],
      fold: [105, 125],
      foldAt: [0.5, 0.64],
      reach: [5, 25],
    },
    sprint: {
      duty: [0.2, 0.26],
      touchdown: {
        thigh: [26, 38],
        knee: [12, 34],
        shank: [-2, 16],
        ahead: [0.25, 0.45],
      },
      yield: [38, 52],
      dorsiflexion: [18, 38],
      toeoff: { thigh: [-35, -24], ankle: [-40, -20] },
      lift: [62, 72],
      liftAt: [0.62, 0.8],
      fold: [122, 140],
      foldAt: [0.46, 0.6],
      reach: [10, 32],
    },
  };
  const within = (v: number, [lo, hi]: Band, label: string) => {
    expect(v, label).toBeGreaterThanOrEqual(lo);
    expect(v, label).toBeLessThanOrEqual(hi);
  };
  for (const [figure, rig] of [
    ["reference", reference],
    ["ranger", ranger],
    ["rangerf", female],
  ] as const)
    for (const name of ["jog", "run", "sprint"] as const) {
      const e = events[name],
        g = gaits[name],
        s = stride(name, rig),
        label = (what: string) => `${figure} ${name} ${what}`;
      within(g.duty, e.duty, label("stance share"));
      const td = s[0],
        stance = s.filter((x) => x.gc < g.duty),
        off = s.find((x) => x.gc >= g.duty - 0.01)!,
        swing = s.filter((x) => x.gc >= g.duty);
      within(td.thigh, e.touchdown.thigh, label("touchdown thigh"));
      within(td.knee, e.touchdown.knee, label("touchdown knee"));
      within(td.shank, e.touchdown.shank, label("touchdown shank"));
      // The foot lands a little ahead of the hip, in leg lengths.
      within(td.ahead, e.touchdown.ahead, label("touchdown foot ahead"));
      // The stance knee yields and the shin tips over the foot, then the
      // leg extends and the foot points at toe-off.
      within(
        Math.max(...stance.map((x) => x.knee)),
        e.yield,
        label("knee yield"),
      );
      within(
        Math.max(...stance.map((x) => x.ankle)),
        e.dorsiflexion,
        label("dorsiflexion"),
      );
      within(
        Math.min(...s.map((x) => x.thigh)),
        e.toeoff.thigh,
        label("thigh back"),
      );
      within(off.ankle, e.toeoff.ankle, label("toe-off ankle"));
      // The swing: the heel folds first, the thigh peaks later in front.
      const top = swing.reduce((a, b) => (b.thigh > a.thigh ? b : a)),
        fold = swing.reduce((a, b) => (b.knee > a.knee ? b : a));
      within(top.thigh, e.lift, label("thigh lift"));
      within(top.gc, e.liftAt, label("thigh lift timing"));
      within(fold.knee, e.fold, label("knee fold"));
      within(fold.gc, e.foldAt, label("knee fold timing"));
      // The knee opens out before the foot lands, but not locked straight.
      within(
        Math.min(...swing.filter((x) => x.gc > 0.85).map((x) => x.knee)),
        e.reach,
        label("knee reach"),
      );
      // The whole curve stays near the reference one.
      const rms = (key: "thigh" | "knee") =>
        Math.sqrt(
          s.reduce(
            (sum, x) =>
              sum + (x[key] - along(literature[name][key], x.gc)) ** 2,
            0,
          ) / s.length,
        );
      expect(rms("thigh"), label("thigh curve")).toBeLessThan(7);
      expect(rms("knee"), label("knee curve")).toBeLessThan(10);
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
