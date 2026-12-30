import { expect, it } from "vitest";
import { FootLock, type Stance } from "../../src/footLock";
import {
  euler,
  index,
  makeRig,
  restPose,
  solve,
  type Pose,
  type Vec,
} from "../../src/skeleton";

const rig = makeRig();
const feet = [index.LeftFoot, index.RightFoot];
const world = (s: Stance, v: Vec): Vec => [
  s.x + v[0] * Math.cos(s.facing) + v[2] * Math.sin(s.facing),
  s.y + v[1],
  s.z - v[0] * Math.sin(s.facing) + v[2] * Math.cos(s.facing),
];
const feetAt = (s: Stance, p: Pose) => {
  const at = solve(rig, p).at;
  return feet.map((f) => world(s, at[f]));
};
const gap = (a: Vec, b: Vec) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// A stance, standing a little bent at the knees so the legs can reach.
function standing() {
  const p = restPose();
  p.root = [0, -0.03, 0];
  for (const [upper, lower] of [
    [index.LeftUpperLeg, index.LeftLowerLeg],
    [index.RightUpperLeg, index.RightLowerLeg],
  ]) {
    p.q[upper] = euler(-12);
    p.q[lower] = euler(24);
  }
  // The feet flat again.
  p.q[index.LeftFoot] = euler(-12);
  p.q[index.RightFoot] = euler(-12);
  return p;
}
const dt = 1 / 60;

it("keeps a planted foot where it landed while the body shifts and turns", () => {
  const lock = new FootLock(),
    s: Stance = { x: 3, y: 1, z: -2, facing: 0.4 };
  // Standing still: both feet come to rest and are pinned.
  for (let i = 0; i < 20; i++) lock.apply(rig, standing(), dt, s, true);
  expect(lock.pinned).toEqual([true, true]);
  const planted = feetAt(
    s,
    (() => {
      const p = standing();
      lock.apply(rig, p, dt, s, true);
      return p;
    })(),
  );
  // The body sways 6 cm and turns 0.3 radians over half a second, as at
  // the end of a stop or on a turn on the spot: the clip's feet would go
  // with it, the pinned ones stay.
  let worst = 0,
    slid = 0;
  for (let i = 1; i <= 30; i++) {
    const k = i / 30;
    s.x = 3 + 0.06 * k;
    s.z = -2 + 0.03 * k;
    s.facing = 0.4 + 0.3 * k;
    const animated = standing(),
      p = standing();
    lock.apply(rig, p, dt, s, true);
    feetAt(s, p).forEach(
      (f, j) => (worst = Math.max(worst, gap(f, planted[j]))),
    );
    feetAt(s, animated).forEach(
      (f, j) => (slid = Math.max(slid, gap(f, planted[j]))),
    );
  }
  expect(slid).toBeGreaterThan(0.05);
  expect(worst).toBeLessThan(0.01);
  expect(lock.pinned).toEqual([true, true]);
});

it("lets go of a foot the clip lifts, and of all of them off the ground", () => {
  const lock = new FootLock(),
    s: Stance = { x: 0, y: 0, z: 0, facing: 0 };
  for (let i = 0; i < 20; i++) lock.apply(rig, standing(), dt, s, true);
  // The left foot lifts 15 cm: it lets go and, after the release time,
  // follows the clip exactly.
  const lifted = () => {
    const p = standing();
    p.q[index.LeftUpperLeg] = euler(-45);
    p.q[index.LeftLowerLeg] = euler(70);
    return p;
  };
  for (let i = 0; i < 20; i++) lock.apply(rig, lifted(), dt, s, true);
  expect(lock.pinned).toEqual([false, true]);
  const p = lifted();
  lock.apply(rig, p, dt, s, true);
  expect(gap(feetAt(s, p)[0], feetAt(s, lifted())[0])).toBeLessThan(1e-6);
  // Off the ground (a jump, a climb): nothing pinned, the pose untouched.
  for (let i = 0; i < 30; i++) lock.apply(rig, standing(), dt, s, false);
  expect(lock.pinned).toEqual([false, false]);
  const q = standing();
  lock.apply(rig, q, dt, s, false);
  expect(gap(feetAt(s, q)[1], feetAt(s, standing())[1])).toBeLessThan(1e-9);
});

it("steps a pinned foot once the body has moved too far from it", () => {
  const lock = new FootLock(),
    s: Stance = { x: 0, y: 0, z: 0, facing: 0 };
  for (let i = 0; i < 20; i++) lock.apply(rig, standing(), dt, s, true);
  // A long drift with feet that never lift: one foot at a time lets go.
  let both = false;
  const stepped = new Set<number>();
  for (let i = 0; i < 200; i++) {
    s.x += 0.004;
    lock.apply(rig, standing(), dt, s, true);
    if (!lock.pinned[0] && !lock.pinned[1]) both = true;
    lock.pinned.forEach((on, j) => on || stepped.add(j));
  }
  expect(both).toBe(false);
  expect(stepped.size).toBe(2);
  // Every foot ends near the clip's again.
  const p = standing();
  lock.apply(rig, p, dt, s, true);
  const animated = feetAt(s, standing());
  feetAt(s, p).forEach((f, j) => expect(gap(f, animated[j])).toBeLessThan(0.3));
});
