// Inertialized blending (David Bollo, "Inertialization: High-Performance
// Animation Transitions in Gears of War", GDC 2018). On a change of clip the
// new clip plays at full weight at once; what the figure was doing survives
// as an offset per joint, the difference between the old pose and the new
// (a rotation vector for each joint, a vector for the root), carried with its
// velocity and decayed to nothing by a quintic over the blend time, so pose,
// velocity and acceleration all arrive at the new clip together and the
// pose and its velocity are continuous at the switch.
//
// The quintic through x(0) = x0, x'(0) = v0, x''(0) = Bollo's a0 and
// x = x' = x'' = 0 at t1 factors, with s = t / t1, as
//   x(t) = (1 - s)^4 ((1 + 4 s) x0 + s t1 v0)
// so every channel shares two weights per frame and costs one multiply-add.
import {
  conjugate,
  multiply,
  names,
  type Pose,
  type Quat,
  type Vec,
} from "./skeleton";

// Rotation vector (axis times angle) of a unit quaternion, shorter arc.
export function logQ(q: Quat, out: Vec = [0, 0, 0]): Vec {
  const sign = q[3] < 0 ? -1 : 1;
  const x = q[0] * sign,
    y = q[1] * sign,
    z = q[2] * sign,
    w = Math.min(1, q[3] * sign);
  const s = Math.hypot(x, y, z);
  // Below a millionth of a radian the rotation vector is twice the axis part.
  const k = s < 1e-9 ? 2 : (2 * Math.atan2(s, w)) / s;
  out[0] = x * k;
  out[1] = y * k;
  out[2] = z * k;
  return out;
}
export function expQ(r: Vec): Quat {
  const a = Math.hypot(r[0], r[1], r[2]);
  if (a < 1e-9) return [r[0] / 2, r[1] / 2, r[2] / 2, 1];
  const k = Math.sin(a / 2) / a;
  return [r[0] * k, r[1] * k, r[2] * k, Math.cos(a / 2)];
}
// The two weights of the decay at time t of t1: on x0 and on v0.
export function decay(t: number, t1: number): [number, number] {
  if (t1 <= 0 || t >= t1) return [0, 0];
  const s = Math.max(0, t / t1),
    f = (1 - s) ** 4;
  return [f * (1 + 4 * s), f * s * t1];
}
// Offsets moving faster than this are held to it, so a fast swing cut short
// carries on by half a radian at most (the velocity's weight peaks at 0.082
// of the blend time) instead of flinging the limb: radians a second times
// the blend time, and at most radians a second; metres a second for the
// root.
const reach = 6,
  spin = 60,
  slide = 6;
// Turn an angular velocity in the parent's frame into the rate of change of
// the rotation vector r (inverse left Jacobian of the exponential map), in
// place, so a large offset still leaves at the old pose's exact velocity.
function rateOf(r: Vec, w: Vec) {
  const t = Math.hypot(r[0], r[1], r[2]);
  // r x w and r x (r x w).
  const c1: Vec = [
    r[1] * w[2] - r[2] * w[1],
    r[2] * w[0] - r[0] * w[2],
    r[0] * w[1] - r[1] * w[0],
  ];
  const c2: Vec = [
    r[1] * c1[2] - r[2] * c1[1],
    r[2] * c1[0] - r[0] * c1[2],
    r[0] * c1[1] - r[1] * c1[0],
  ];
  const k =
    t < 1e-4
      ? 1 / 12
      : 1 / (t * t) - (1 + Math.cos(t)) / (2 * t * Math.max(1e-3, Math.sin(t)));
  for (let i = 0; i < 3; i++) w[i] = w[i] - 0.5 * c1[i] + k * c2[i];
  return w;
}
const clampVec = (v: Vec, max: number) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l > max) for (let i = 0; i < 3; i++) v[i] *= max / l;
  return v;
};
const count = names.length;
export class Inertia {
  // Rotation vector offset per joint, and how fast it changed, per second.
  private r0: Vec[] = names.map(() => [0, 0, 0]);
  private w0: Vec[] = names.map(() => [0, 0, 0]);
  private p0: Vec = [0, 0, 0];
  private u0: Vec = [0, 0, 0];
  // Seconds since the switch, and the blend time.
  private t = 0;
  private t1 = 0;
  get active() {
    return this.t < this.t1;
  }
  // How far through the blend, 0 to 1.
  get progress() {
    return this.t1 > 0 ? Math.min(1, this.t / this.t1) : 1;
  }
  clear() {
    this.t = this.t1 = 0;
  }
  // Start a blend at the switch. `source` is the pose shown at the switch
  // and `older` the pose shown `sourceDt` seconds before it (its velocity);
  // `target` is the new clip at the switch and `ahead` the new clip
  // `targetDt` seconds later. Leave out `older` or `ahead` for no velocity.
  start(
    duration: number,
    source: Pose,
    target: Pose,
    older?: Pose,
    sourceDt = 0,
    ahead?: Pose,
    targetDt = 0,
  ) {
    this.t = 0;
    this.t1 = duration;
    const d: Vec = [0, 0, 0],
      ws: Vec = [0, 0, 0],
      wt: Vec = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      // offset * target = source.
      const o = multiply(source.q[i], conjugate(target.q[i]));
      logQ(o, this.r0[i]);
      // Velocities as rotation vectors in the parent's frame, per second.
      if (older && sourceDt > 1e-6)
        logQ(multiply(source.q[i], conjugate(older.q[i])), ws).forEach(
          (v, k) => (ws[k] = v / sourceDt),
        );
      else ws.fill(0);
      if (ahead && targetDt > 1e-6) {
        logQ(multiply(ahead.q[i], conjugate(target.q[i])), d);
        // The target's turn carried into the offset's frame.
        const turned = multiply(
          multiply(o, [d[0], d[1], d[2], 0]),
          conjugate(o),
        );
        for (let k = 0; k < 3; k++) wt[k] = turned[k] / targetDt;
      } else wt.fill(0);
      const w = this.w0[i];
      for (let k = 0; k < 3; k++) w[k] = ws[k] - wt[k];
      rateOf(this.r0[i], w);
      clampVec(w, Math.min(spin, reach / Math.max(duration, 1e-3)));
    }
    for (let k = 0; k < 3; k++) {
      this.p0[k] = source.root[k] - target.root[k];
      const vs =
          older && sourceDt > 1e-6
            ? (source.root[k] - older.root[k]) / sourceDt
            : 0,
        vt =
          ahead && targetDt > 1e-6
            ? (ahead.root[k] - target.root[k]) / targetDt
            : 0;
      this.u0[k] = vs - vt;
    }
    clampVec(this.u0, slide);
  }
  // Advance the blend by dt and lay the decayed offset over `pose`, the new
  // clip as sampled now, in place.
  apply(dt: number, pose: Pose) {
    this.t += dt;
    if (this.t >= this.t1) return pose;
    const [a, b] = decay(this.t, this.t1);
    const r: Vec = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const r0 = this.r0[i],
        w0 = this.w0[i];
      r[0] = r0[0] * a + w0[0] * b;
      r[1] = r0[1] * a + w0[1] * b;
      r[2] = r0[2] * a + w0[2] * b;
      pose.q[i] = multiply(expQ(r), pose.q[i]);
    }
    for (let k = 0; k < 3; k++) pose.root[k] += this.p0[k] * a + this.u0[k] * b;
    return pose;
  }
}
// Copy a pose into another without allocating new arrays.
export function copyInto(from: Pose, to: Pose) {
  for (let i = 0; i < count; i++) {
    const a = from.q[i],
      b = to.q[i];
    b[0] = a[0];
    b[1] = a[1];
    b[2] = a[2];
    b[3] = a[3];
  }
  to.root[0] = from.root[0];
  to.root[1] = from.root[1];
  to.root[2] = from.root[2];
}
