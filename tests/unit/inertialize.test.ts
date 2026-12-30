import { expect, it } from "vitest";
import { Animator, sample, type Motion } from "../../src/animator";
import { clips } from "../../src/clips";
import { Inertia, decay, expQ, logQ } from "../../src/inertialize";
import {
  conjugate,
  euler,
  makeRig,
  multiply,
  names,
  restPose,
  type Pose,
  type Quat,
  type Vec,
} from "../../src/skeleton";

const rig = makeRig();
const copy = (p: Pose): Pose => ({
  q: p.q.map((q) => [...q] as Quat),
  root: [...p.root] as Vec,
});
// Rotation vector from a to b, per joint.
const turn = (a: Quat, b: Quat) => logQ(multiply(b, conjugate(a)));
const size = (v: Vec) => Math.hypot(v[0], v[1], v[2]);
// Largest joint rotation between two poses, radians.
const spread = (a: Pose, b: Pose) =>
  Math.max(...a.q.map((q, i) => size(turn(q, b.q[i]))));
// Angular velocity per joint over one step.
const velocity = (a: Pose, b: Pose, dt: number) =>
  a.q.map((q, i) => turn(q, b.q[i]).map((v) => v / dt) as Vec);
const run = (a: Animator, m: Motion, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) a.update(dt, m);
};
// The largest change of joint velocity from one step to the next across a
// switch of state, against the largest joint velocity before it.
function across(a: Animator, next: Motion, before: Motion, dt: number) {
  const p0 = copy(a.pose);
  a.update(dt, before);
  const p1 = copy(a.pose);
  a.update(dt, next);
  const p2 = copy(a.pose);
  const v1 = velocity(p0, p1, dt),
    v2 = velocity(p1, p2, dt);
  return {
    jump: Math.max(
      ...v1.map((v, i) => size(v.map((x, k) => x - v2[i][k]) as Vec)),
    ),
    speed: Math.max(...v1.map(size)),
    // No more than the joints' own motion over the step.
    gap: spread(p1, p2) - Math.max(...v1.map(size)) * dt,
  };
}

it("decays an offset to nothing by the blend time along a quintic", () => {
  expect(decay(0, 0.2)).toEqual([1, 0]);
  expect(decay(0.2, 0.2)).toEqual([0, 0]);
  expect(decay(0.3, 0.2)).toEqual([0, 0]);
  // Value, slope and curvature all reach zero at the end.
  const [a, b] = decay(0.199, 0.2);
  expect(a).toBeLessThan(1e-8);
  expect(b).toBeLessThan(1e-9);
  // The velocity weight starts with unit slope: d/dt of b at 0 is 1.
  expect(decay(1e-6, 0.2)[1] / 1e-6).toBeCloseTo(1, 4);
  // exp and log are inverses.
  const q = euler(30, -50, 12);
  const back = expQ(logQ(q));
  q.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 9));
});

it("starts at the old pose with its velocity and ends on the new clip", () => {
  const dt = 1 / 1000;
  const source = restPose(),
    older = restPose(),
    target = restPose(),
    ahead = restPose();
  names.forEach((_, i) => {
    source.q[i] = euler(40, 10, -5);
    older.q[i] = euler(39.5, 10, -5); // 0.5 degrees a millisecond
    target.q[i] = euler(-20, 0, 15);
    ahead.q[i] = euler(-20, 0.2, 15);
  });
  source.root = [0.1, 0.9, 0];
  older.root = [0.1, 0.9, -0.002];
  target.root = [0, 0.8, 0];
  ahead.root = [0, 0.8, 0.001];
  const inertia = new Inertia();
  inertia.start(0.2, source, target, older, dt, ahead, dt);
  // One step on: the source carried on at its own velocity.
  const out = inertia.apply(dt, copy(ahead));
  const expected = euler(40.5, 10, -5);
  // Within the quintic's own pull towards the new clip (a0 dt^2 / 2), far
  // closer than the old pose frozen where it was.
  expect(size(turn(out.q[3], expected))).toBeLessThan(1e-3);
  expect(size(turn(source.q[3], expected))).toBeGreaterThan(5e-3);
  expect(out.root[2]).toBeCloseTo(0.002, 4);
  expect(out.root[1]).toBeCloseTo(0.9, 4);
  // Done: the new clip as it is.
  const end = inertia.apply(0.2, copy(target));
  expect(spread(end, target)).toBeLessThan(1e-9);
  expect(inertia.active).toBe(false);
});

it("inertializes a change of state: pose and velocity continuous", () => {
  const a = new Animator(rig),
    sprint = { state: "Sprint", speed: 9 },
    idle = { state: "Idle", speed: 0 };
  run(a, sprint, 0.45);
  const dt = 1 / 2000;
  const r = across(a, idle, sprint, dt);
  // The limbs were swinging fast, and the switch keeps their swing.
  expect(r.speed).toBeGreaterThan(3);
  expect(r.gap).toBeLessThan(0.01);
  expect(r.jump).toBeLessThan(0.25 * r.speed);
});

it("plays the new clip in full once the blend time has run", () => {
  const a = new Animator(rig);
  run(a, { state: "Sprint", speed: 9 }, 0.4);
  // The default blend is 0.16 s.
  run(a, { state: "Idle", speed: 0 }, 0.2);
  const direct = restPose();
  sample(clips.idle, (0.2 / clips.idle.seconds) % 1, rig, direct);
  expect(spread(a.pose, direct)).toBeLessThan(1e-3);
  // Half way, it has not.
  const b = new Animator(rig);
  run(b, { state: "Sprint", speed: 9 }, 0.4);
  run(b, { state: "Idle", speed: 0 }, 0.05);
  sample(clips.idle, (0.05 / clips.idle.seconds) % 1, rig, direct);
  expect(spread(b.pose, direct)).toBeGreaterThan(0.02);
});

it("re-inertializes from the blended pose when interrupted mid-blend", () => {
  const a = new Animator(rig);
  run(a, { state: "Sprint", speed: 9 }, 0.4);
  run(a, { state: "Idle", speed: 0 }, 0.06, 1 / 2000);
  const r = across(
    a,
    { state: "Walk", speed: 1.4 },
    { state: "Idle", speed: 0 },
    1 / 2000,
  );
  expect(r.gap).toBeLessThan(0.01);
  expect(r.jump).toBeLessThan(Math.max(0.5, 0.25 * r.speed));
  // And it still settles on the new clip.
  run(a, { state: "Walk", speed: 1.4 }, 0.3);
  expect(a.label).toBe("walk");
});
