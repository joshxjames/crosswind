// Humanoid skeleton specification and pose mathematics. No rendering here.
// Character space: origin at the feet, +Y up, +Z forward, +X to the right.
// At rest every joint has identity rotation: standing, arms hanging, limbs
// pointing down their local -Y, spine pointing up local +Y. Rotating a limb
// by a negative X angle swings it forward. A positive X angle bends a knee.
export type Vec = [number, number, number];
export type Quat = [number, number, number, number];

export const names = [
  "Hips",
  "Spine",
  "Chest",
  "Neck",
  "Head",
  "LeftUpperArm",
  "LeftLowerArm",
  "LeftHand",
  "RightUpperArm",
  "RightLowerArm",
  "RightHand",
  "LeftUpperLeg",
  "LeftLowerLeg",
  "LeftFoot",
  "RightUpperLeg",
  "RightLowerLeg",
  "RightFoot",
] as const;
export type BoneName = (typeof names)[number];
export const index = Object.fromEntries(names.map((n, i) => [n, i])) as {
  [N in BoneName]: number;
};
export const parents = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
// Joint offsets from the parent joint for the 1.81 m reference figure.
const reference: Vec[] = [
  [0, 0.93, 0],
  [0, 0.1, 0],
  [0, 0.18, 0],
  [0, 0.27, 0],
  [0, 0.09, 0],
  [-0.24, 0.22, 0],
  [0, -0.28, 0],
  [0, -0.26, 0],
  [0.24, 0.22, 0],
  [0, -0.28, 0],
  [0, -0.26, 0],
  [-0.11, -0.05, 0],
  [0, -0.42, 0],
  [0, -0.42, 0],
  [0.11, -0.05, 0],
  [0, -0.42, 0],
  [0, -0.42, 0],
];
export const referenceHeight = 1.81;
export type Rig = {
  height: number;
  // Ratio to the reference figure. Root motion in clips is multiplied by it.
  scale: number;
  offsets: Vec[];
};
// A hand in its bone's frame: where the root knuckle of the middle finger
// is from the wrist, and which way the palm faces, side -1 left or 1 right.
// Every figure's palm is close to 0.37 of its forearm long, the reference
// figure's 0.095 m, an imported model's within a few millimetres of its
// own finger bones; at rest the palm is turned in to the body.
export function handShape(rig: Rig, side: number) {
  const forearm = length(rig.offsets[side < 0 ? 7 : 10]);
  return {
    knuckle: [0, -0.37 * forearm, 0] as Vec,
    palm: [-side, 0, 0] as Vec,
  };
}
// Every figure shares the bone list, so one clip set drives all proportions.
export function makeRig(height = referenceHeight, shoulders = 1): Rig {
  const scale = height / referenceHeight;
  return {
    height,
    scale,
    offsets: reference.map(([x, y, z], i) => [
      x * scale * (i === 5 || i === 8 ? shoulders : 1),
      y * scale,
      z * scale,
    ]),
  };
}

export const identity = (): Quat => [0, 0, 0, 1];
// Degrees, applied as yaw (Y), then pitch (X), then roll (Z) of the child.
export function euler(x: number, y = 0, z = 0): Quat {
  const k = Math.PI / 360;
  const [sx, cx, sy, cy, sz, cz] = [
    Math.sin(x * k),
    Math.cos(x * k),
    Math.sin(y * k),
    Math.cos(y * k),
    Math.sin(z * k),
    Math.cos(z * k),
  ];
  return [
    cy * sx * cz + sy * cx * sz,
    sy * cx * cz - cy * sx * sz,
    cy * cx * sz - sy * sx * cz,
    cy * cx * cz + sy * sx * sz,
  ];
}
export function multiply(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
export const conjugate = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export function rotate(q: Quat, v: Vec): Vec {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]),
    ty = 2 * (z * v[0] - x * v[2]),
    tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  ];
}
// Normalised linear blend along the shorter arc.
export function nlerp(a: Quat, b: Quat, t: number): Quat {
  const sign =
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q: Quat = [0, 0, 0, 0];
  let length = 0;
  for (let i = 0; i < 4; i++) {
    q[i] = a[i] + (b[i] * sign - a[i]) * t;
    length += q[i] * q[i];
  }
  length = Math.sqrt(length) || 1;
  return [q[0] / length, q[1] / length, q[2] / length, q[3] / length];
}
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec, fallback: Vec): Vec => {
  const l = length(a);
  return l > 1e-8 ? times(a, 1 / l) : fallback;
};
// Rotation whose local X, Y and Z axes are the given orthonormal vectors.
export function fromAxes(x: Vec, y: Vec, z: Vec): Quat {
  const trace = x[0] + y[1] + z[2];
  let q: Quat;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  } else if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  } else if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  } else {
    const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
    q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  }
  return q;
}

export type Pose = { q: Quat[]; root: Vec };
export const restPose = (): Pose => ({
  q: names.map(identity),
  root: [0, 0, 0],
});
export function copyPose(from: Pose, to: Pose) {
  from.q.forEach((q, i) => (to.q[i] = [...q]));
  to.root = [...from.root];
}
// Blend b into a. A weight per bone allows layers to cover part of the body.
export function blend(a: Pose, b: Pose, weight: number | number[], out = a) {
  for (let i = 0; i < names.length; i++) {
    const w = typeof weight === "number" ? weight : weight[i];
    out.q[i] = w <= 0 ? [...a.q[i]] : nlerp(a.q[i], b.q[i], Math.min(1, w));
  }
  const w = typeof weight === "number" ? weight : weight[0];
  out.root = add(a.root, times(sub(b.root, a.root), Math.min(1, w)));
  return out;
}
export type Solved = { at: Vec[]; turn: Quat[] };
// Forward kinematics: joint positions and world rotations in character space.
export function solve(rig: Rig, pose: Pose): Solved {
  const at: Vec[] = [],
    turn: Quat[] = [];
  for (let i = 0; i < names.length; i++) {
    const parent = parents[i];
    if (parent < 0) {
      at[i] = add(rig.offsets[i], pose.root);
      turn[i] = pose.q[i];
    } else {
      at[i] = add(at[parent], rotate(turn[parent], rig.offsets[i]));
      turn[i] = multiply(turn[parent], pose.q[i]);
    }
  }
  return { at, turn };
}
// Analytic two-bone inverse kinematics for an arm or leg. Moves the end joint
// to the target, bending towards the pole, and keeps the end joint's
// orientation. A blend below one moves only part of the way.
export function reach(
  rig: Rig,
  pose: Pose,
  end: number,
  target: Vec,
  pole: Vec,
  weight = 1,
) {
  if (weight <= 0) return;
  const lower = parents[end],
    upper = parents[lower],
    base = parents[upper];
  const s = solve(rig, pose);
  const origin = s.at[upper];
  const goal = add(
    s.at[end],
    times(sub(target, s.at[end]), Math.min(1, weight)),
  );
  const l1 = length(rig.offsets[lower]),
    l2 = length(rig.offsets[end]);
  const line = sub(goal, origin);
  const d = Math.min(
    l1 + l2 - 1e-4,
    Math.max(Math.abs(l1 - l2) + 1e-4, length(line)),
  );
  const dir = unit(line, [0, -1, 0]);
  // Bend axis is perpendicular to the plane of the limb and the pole.
  let hinge = unit(cross(pole, dir), [1, 0, 0]);
  const toPole = unit(cross(dir, hinge), [0, 0, 1]);
  const cos = Math.min(
    1,
    Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)),
  );
  const sin = Math.sqrt(1 - cos * cos);
  const first = add(times(dir, cos), times(toPole, sin));
  const mid = add(origin, times(first, l1));
  const second = unit(sub(add(origin, times(dir, d)), mid), dir);
  // Keep the front of the limb (local +Z) on the pole side.
  if (dot(cross(hinge, times(first, -1)), toPole) < 0) hinge = times(hinge, -1);
  const frame = (along: Vec) => {
    const y = times(along, -1);
    return fromAxes(hinge, y, cross(hinge, y));
  };
  let upperWorld = frame(first),
    lowerWorld = frame(second);
  // That frame suits a knee. An elbow bends the other way, the forearm
  // coming forward onto the biceps, so an arm framed so would be turned half
  // round about its own length from the clips, its elbow bent backwards
  // within the mesh, and would flip over the tick the IK takes hold or lets
  // go. Each arm bone is turned back about its own length, which leaves
  // every joint where it is.
  if (end === index.LeftHand || end === index.RightHand) {
    const half = (v: Vec): Quat => {
      const u = unit(v, [0, -1, 0]);
      return [u[0], u[1], u[2], 0];
    };
    upperWorld = multiply(upperWorld, half(rig.offsets[lower]));
    lowerWorld = multiply(lowerWorld, half(rig.offsets[end]));
  }
  pose.q[upper] = multiply(conjugate(s.turn[base]), upperWorld);
  pose.q[lower] = multiply(conjugate(upperWorld), lowerWorld);
  pose.q[end] = multiply(conjugate(lowerWorld), s.turn[end]);
}
