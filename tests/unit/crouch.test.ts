import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Pose,
  type Rig,
  type Vec,
} from "../../src/skeleton";
import { Animator } from "../../src/animator";
import { gaits, legLength, referenceLeg } from "../../src/locomotion";
import { modelRig, parseModel } from "../../src/characterRig";

// The crouch against the bands in the table above the gaits in
// src/locomotion.ts, on every figure.
const figures: [string, Rig][] = [
  ["reference", makeRig()],
  ...["ranger", "rangerf", "peasant", "peasantf"].map((name): [string, Rig] => [
    name,
    modelRig(
      parseModel(
        new Uint8Array(
          readFileSync(
            resolve(__dirname, `../../assets/models/characters/${name}.glb`),
          ),
        ),
      ),
    ),
  ]),
];
const d = 180 / Math.PI;
const dt = 1 / 120;
// Sagittal angles as gait labs give them: thigh and shank forward of
// vertical, knee flexion from straight, hip flexion of the thigh against
// the pelvis, dorsiflexion of the shank against the foot; the trunk from
// pelvis to neck forward of vertical; the gaze up from level.
function measure(rig: Rig, pose: Pose) {
  const s = solve(rig, pose),
    rest = solve(rig, restPose()).at,
    at = s.at,
    k = legLength(rig) / referenceLeg;
  const turned = (bone: number, v: Vec) => rotate(s.turn[bone], v);
  const pelvis = turned(index.Hips, [0, -1, 0]),
    tilt = Math.atan2(-pelvis[2], -pelvis[1]) * d;
  const legs = [index.LeftUpperLeg, index.RightUpperLeg].map((hip) => {
    const knee = at[hip + 1],
      ankle = at[hip + 2],
      top = at[hip];
    const thigh = Math.atan2(knee[2] - top[2], top[1] - knee[1]) * d,
      shank = Math.atan2(knee[2] - ankle[2], knee[1] - ankle[1]) * d;
    const sole = turned(hip + 2, [0, 0, 1]),
      pitch = Math.atan2(sole[1], Math.hypot(sole[0], sole[2])) * d;
    // The knee's side offset from the line hip to ankle, outward positive.
    const f = (top[1] - knee[1]) / (top[1] - ankle[1]);
    const out =
      (knee[0] - (top[0] + (ankle[0] - top[0]) * f)) * Math.sign(top[0]);
    // The sole, heel to ball, in the character's frame, as the gaits
    // place it (src/locomotion.ts).
    const points = Array.from({ length: 9 }, (_, j) => {
      const o = turned(hip + 2, [
        0,
        -rest[hip + 2][1],
        (-0.07 + (0.225 * j) / 8) * k,
      ]);
      return [ankle[0] + o[0], ankle[1] + o[1], ankle[2] + o[2]] as Vec;
    });
    return {
      hip: thigh + tilt,
      knee: thigh + shank,
      dorsiflexion: shank + pitch,
      pitch,
      out,
      ahead: knee[2] - ankle[2],
      points,
      down: points.some((p) => p[1] < 0.01 * k),
    };
  });
  // Centre of mass from Dempster's segment shares (Winter's tables).
  const part = (w: number, a: number, b: number, f: number) =>
    [0, 1, 2].map((i) => w * (at[a][i] + (at[b][i] - at[a][i]) * f));
  const parts = [
    part(0.081, index.Head, index.Head, 0),
    part(0.497, index.Hips, index.Neck, 0.5),
    ...[index.LeftUpperArm, index.RightUpperArm].flatMap((a) => [
      part(0.028, a, a + 1, 0.436),
      part(0.016, a + 1, a + 2, 0.43),
      part(0.006, a + 2, a + 2, 0),
    ]),
    ...[index.LeftUpperLeg, index.RightUpperLeg].flatMap((l) => [
      part(0.1, l, l + 1, 0.433),
      part(0.0465, l + 1, l + 2, 0.433),
      part(0.0145, l + 2, l + 2, 0),
    ]),
  ];
  const mass = 0.081 + 0.497 + 2 * (0.05 + 0.161);
  const com = parts.reduce((t, p) => t + p[2], 0) / mass;
  // Ground under the feet: every sole point on the ground, and every sole
  // point at all, heel to toe.
  const ground = legs.flatMap((l) =>
    l.points.filter((p) => p[1] < 0.01 * k).map((p) => p[2]),
  );
  const all = legs.flatMap((l) => l.points.map((p) => p[2]));
  const face = turned(index.Head, [0, 0, 1]);
  return {
    pelvis: at[index.Hips][1] / rest[index.Hips][1],
    trunk:
      Math.atan2(
        at[index.Neck][2] - at[index.Hips][2],
        at[index.Neck][1] - at[index.Hips][1],
      ) * d,
    gaze: Math.atan2(face[1], Math.hypot(face[0], face[2])) * d,
    legs,
    com,
    support: [Math.min(...ground), Math.max(...ground)],
    stride: [Math.min(...all), Math.max(...all)],
    hands: [index.LeftHand, index.RightHand].map(
      (h) => at[h][2] - at[h - 2][2],
    ),
    lowest: Math.min(...legs.flatMap((l) => l.points.map((p) => p[1]))),
  };
}
const settle = (rig: Rig, state: string, speed: number) => {
  const a = new Animator(rig);
  for (let i = 0; i < 2 / dt; i++) a.update(dt, { state, speed });
  return a;
};
it("crouches low and balanced, heels down and knees over the toes", () => {
  for (const [name, rig] of figures) {
    const a = settle(rig, "Crouch", 0);
    // Through the breath.
    for (let i = 0; i < 2.6 / dt; i += 13) {
      a.update(dt * 13, { state: "Crouch", speed: 0 });
      const m = measure(rig, a.pose);
      const label = `${name} at ${i}`;
      // Pelvis well down, short of the full squat's .55.
      expect(m.pelvis, label).toBeGreaterThan(0.56);
      expect(m.pelvis, label).toBeLessThan(0.64);
      expect(m.trunk, label).toBeGreaterThan(35);
      expect(m.trunk, label).toBeLessThan(55);
      // Head up, looking ahead.
      expect(Math.abs(m.gaze), label).toBeLessThan(8);
      for (const l of m.legs) {
        expect(l.knee, label).toBeGreaterThan(95);
        expect(l.knee, label).toBeLessThan(120);
        expect(l.hip, label).toBeGreaterThan(85);
        expect(l.hip, label).toBeLessThan(115);
        // Heels down, inside a squat's dorsiflexion.
        expect(Math.abs(l.pitch), label).toBeLessThan(1);
        expect(l.dorsiflexion, label).toBeGreaterThan(20);
        expect(l.dorsiflexion, label).toBeLessThan(40);
        // The knee out over the toes, not fallen in, and not far past them.
        expect(l.out, label).toBeGreaterThan(-0.005);
        expect(l.ahead, label).toBeLessThan(0.3);
      }
      // On the ground, no deeper than a few millimetres.
      expect(m.lowest, label).toBeGreaterThan(-0.004);
      expect(m.lowest, label).toBeLessThan(0.004);
      // Balanced: the body over the middle of the feet, the hips behind
      // the heels held there by the trunk over the toes.
      const [heel, toe] = m.support,
        over = (m.com - heel) / (toe - heel);
      expect(over, label).toBeGreaterThan(0.3);
      expect(over, label).toBeLessThan(0.65);
      // The hands out in front of the shoulders.
      for (const h of m.hands) expect(h, label).toBeGreaterThan(0.1);
    }
  }
});
it("sneaks crouched, rolling heel to toe without sliding the feet", () => {
  for (const [name, rig] of figures) {
    const a = settle(rig, "Sneak", 2),
      k = legLength(rig) / referenceLeg;
    let last: Vec[][] | undefined;
    const slips: number[] = [];
    let strike = 0,
      push = 0;
    for (let i = 0; i < 1.4 / dt; i++) {
      a.update(dt, { state: "Sneak", speed: 2 });
      const m = measure(rig, a.pose);
      const label = `${name} at ${i}`;
      expect(m.pelvis, label).toBeGreaterThan(0.56);
      expect(m.pelvis, label).toBeLessThan(0.7);
      expect(m.trunk, label).toBeGreaterThan(28);
      expect(m.trunk, label).toBeLessThan(50);
      expect(Math.abs(m.gaze), label).toBeLessThan(8);
      // Nothing in the ground, as the upright walk.
      expect(m.lowest, label).toBeGreaterThan(-0.008);
      // A walk: always a foot down.
      expect(
        m.legs.some((l) => l.down),
        label,
      ).toBe(true);
      for (const l of m.legs) {
        expect(l.out, label).toBeGreaterThan(-0.005);
        if (!l.down) continue;
        // Stance knee bent through, never folded past a squat's.
        expect(l.knee, label).toBeGreaterThan(70);
        expect(l.knee, label).toBeLessThan(125);
        // The heel comes up as the stance knee folds, so the ankle never
        // bends past what a loaded ankle can.
        expect(l.dorsiflexion, label).toBeLessThan(46);
        strike = Math.max(strike, l.pitch);
        push = Math.min(push, l.pitch);
      }
      // The body never further ahead of the feet than an upright walk
      // carries it as it falls onto the next step (0.21 m).
      expect(m.com - m.stride[1], label).toBeLessThan(0.23 * k);
      expect(m.stride[0] - m.com, label).toBeLessThan(0);
      // Slip of the slowest grounded sole point, the body moving at 2 m/s.
      const feet = m.legs.map((l) =>
        l.points.map((p) => [p[0], p[1], p[2] + 2 * i * dt] as Vec),
      );
      if (last)
        feet.forEach((f, j) => {
          let best = Infinity;
          f.forEach((p, n) => {
            const q = last![j][n];
            if (p[1] < 0.004 && q[1] < 0.004)
              best = Math.min(best, Math.hypot(p[0] - q[0], p[2] - q[2]) / dt);
          });
          if (best < Infinity) slips.push(best);
        });
      last = feet;
    }
    // Heel strike and toe-off: toes up on landing, heel well up leaving.
    expect(strike, name).toBeGreaterThan(5);
    expect(push, name).toBeLessThan(-30);
    slips.sort((x, y) => x - y);
    const mean = slips.reduce((s, v) => s + v, 0) / slips.length;
    expect(mean, name).toBeLessThan(0.15);
    expect(slips[Math.floor(slips.length * 0.9)], name).toBeLessThan(0.3);
  }
  // Shorter, quicker steps than the upright walk's.
  const stride = (g: { pace: number; seconds: number }) => g.pace * g.seconds;
  expect(stride(gaits.crouchWalk)).toBeLessThan(stride(gaits.walk));
});
it("keeps the feet on the ground going down into the crouch and back", () => {
  const speed = (state: string) =>
    state === "Sneak" ? 2 : state === "Walk" ? 3 : 0;
  for (const [name, rig] of figures)
    for (const [from, to] of [
      ["Idle", "Crouch"],
      ["Crouch", "Idle"],
      ["Sneak", "Crouch"],
    ]) {
      const a = settle(rig, from, speed(from));
      let lowest = 0;
      for (let i = 0; i < 0.4 / dt; i++) {
        a.update(dt, { state: to, speed: speed(to) });
        lowest = Math.min(lowest, measure(rig, a.pose).lowest);
      }
      expect(lowest, `${name} ${from} to ${to}`).toBeGreaterThan(-0.01);
    }
});
