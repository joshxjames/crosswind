import type { Angles, Key, Source } from "./clips";
import {
  conjugate,
  euler,
  index,
  length,
  makeRig,
  multiply,
  reach,
  restPose,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// Walk, jog, run and sprint cycles built from foot placement rather than
// joint angles. Each foot is pinned to the ground through its stance, rolling
// heel to ball or landing on the ball, while the body travels over it at the
// clip's pace, so a foot on the ground does not slide when playback follows
// ground speed. The swing foot follows a path through a heel recovery behind
// the body and a knee drive in front. The legs are solved from those ankle
// positions on the reference figure and stored as ordinary keys.
export type Gait = {
  // Ground speed, metres per second, for the reference figure.
  pace: number;
  // One full cycle, two steps, in seconds.
  seconds: number;
  // Fraction of the cycle each foot is on the ground. Below one half both
  // feet are off the ground between steps.
  duty: number;
  // Ankle ahead of the hip at touchdown, metres.
  plant: number;
  // Feet towards the midline: ankle distance from the centre line, metres.
  track: number;
  // Toes and knees turned out, degrees; none unless given.
  toeOut?: number;
  // Foot pitch at touchdown (negative: toes up, a heel strike; positive:
  // landing on the ball) and at toe-off, degrees.
  strike: number;
  push: number;
  // Share of the stance by which a foot that lands on its heel is flat; 0.22
  // unless given.
  flat?: number;
  // Share of the stance at which the heel starts to rise, the foot rolling
  // on to the ball; 0.45 unless given.
  rise?: number;
  // How late in the roll the heel comes up fast: the power the rise follows.
  // Left out, the runners' even rise.
  roll?: number;
  // Up and down travel of the hips over a step, metres. Walking rides
  // highest over the standing foot, running lowest.
  bob: number;
  vault?: boolean;
  // When the hips ride highest or lowest, a share of the cycle after the
  // middle of the stance.
  peak?: number;
  // The least the stance knee bends, degrees.
  knee: number;
  // Swing path of the ankle relative to the hip: heel recovery behind the
  // body, the ankle passing under the knee as the thigh comes through, and
  // the knee drive in front, as [phase of the swing 0 to 1, forward, height
  // above the ground].
  recover: [number, number, number];
  pass?: [number, number, number];
  drive: [number, number, number];
  // Toes lifted towards the shin through the swing, degrees.
  flex: number;
  // Forward lean of the trunk, degrees, and its rock with each push.
  lean: number;
  rock: number;
  // Pelvis turn with the swinging leg and the counter-turn of the chest
  // (relative to the pelvis), degrees.
  twist: number;
  counter: number;
  // Pelvis drop on the swing side, degrees, and side sway, metres.
  tilt: number;
  sway: number;
  // Shoulder swing forward and back, degrees, and elbow bend at the back
  // and front of the swing.
  armFront: number;
  armBack: number;
  elbowBack: number;
  elbowFront: number;
  // Arms held out from the body, degrees.
  spread: number;
  // Arms carried forward of the trunk through the whole swing, degrees: a
  // crouch leans the trunk over the feet and hangs the arms out in front of
  // it for balance rather than trailing behind it.
  carry?: number;
  keys: number;
};
// Sole geometry, metres: depth of the sole below the ankle, heel behind it
// and ball ahead of it.
type Sole = { depth: number; heel: number; ball: number };
// The figure a cycle is built for: its rig, leg length hip to ankle, and
// sole.
type Frame = { rig: Rig; leg: number; sole: Sole };
const reference = makeRig();
export const legLength = (rig: Rig) =>
  length(rig.offsets[index.LeftLowerLeg]) + length(rig.offsets[index.LeftFoot]);
// Leg length of the reference figure, 0.84 m. Gaits are written for it.
export const referenceLeg = legLength(reference);
const referenceDepth = solve(reference, restPose()).at[index.LeftFoot][1];
function frameOf(rig: Rig): Frame {
  const k = legLength(rig) / referenceLeg;
  // The sole is level with the ground at rest.
  const depth = solve(rig, restPose()).at[index.LeftFoot][1];
  return {
    rig,
    leg: legLength(rig),
    sole: { depth, heel: 0.07 * k, ball: 0.155 * k },
  };
}
// A gait written for the reference figure, for legs k times as long and an
// ankle `depth` above the sole: the same cadence, every distance and so the
// pace k times as far, swing heights kept above the sole.
function scaled(g: Gait, k: number, depth: number): Gait {
  const point = ([s, z, y]: [number, number, number]): [
    number,
    number,
    number,
  ] => [s, z * k, depth + (y - referenceDepth) * k];
  return {
    ...g,
    pace: g.pace * k,
    plant: g.plant * k,
    track: g.track * k,
    bob: g.bob * k,
    sway: g.sway * k,
    recover: point(g.recover),
    pass: g.pass && point(g.pass),
    drive: point(g.drive),
  };
}
const d2r = Math.PI / 180;
// Pitch a [y, z] vector by an angle in degrees, positive toes down.
const pitch = (y: number, z: number, a: number): [number, number] => {
  const c = Math.cos(a * d2r),
    s = Math.sin(a * d2r);
  return [y * c - z * s, y * s + z * c];
};
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
// Degrees [x, y, z] for a rotation made as yaw, then pitch, then roll, the
// order `euler` builds them in.
export function angles(q: Quat): Angles {
  const [x, y, z, w] = q;
  const m12 = 2 * (y * z - w * x),
    m02 = 2 * (x * z + w * y),
    m22 = 1 - 2 * (x * x + y * y),
    m10 = 2 * (x * y + w * z),
    m11 = 1 - 2 * (x * x + z * z);
  const ax = Math.asin(Math.max(-1, Math.min(1, -m12)));
  let a = [ax, Math.atan2(m02, m22), Math.atan2(m10, m11)];
  // A bend past a right angle reads as a half turn of yaw and roll; the
  // same rotation reads more plainly as a pitch beyond 90 degrees.
  if (Math.abs(a[1]) > Math.PI / 2 && Math.abs(a[2]) > Math.PI / 2) {
    const flip = (v: number) => v - Math.sign(v) * Math.PI;
    a = [Math.sign(ax) * Math.PI - ax, flip(a[1]), flip(a[2])];
  }
  const r = (v: number) => Math.round((v / d2r) * 1000) / 1000;
  return [r(a[0]), r(a[1]), r(a[2])];
}
// Where one ankle is, relative to the hip centre, and the foot's pitch, at
// phase u of its own cycle (0: touchdown).
type Foot = { z: number; y: number; pitch: number; stance: boolean };
function footAt(g: Gait, u: number, sole: Sole): Foot {
  const travel = g.pace * g.seconds;
  const { depth, heel, ball } = sole;
  const length = heel + ball;
  // The flat foot's heel, relative to the hip at touchdown.
  const [, z0] =
    g.strike < 0 ? pitch(depth, heel, g.strike) : pitch(depth, -ball, g.strike);
  const heelAt = g.plant - z0 - (g.strike < 0 ? 0 : length);
  // Foot pitch through the stance: down from the strike to flat, flat, then
  // the heel rises at an increasing rate until toe-off.
  const stancePitch = (k: number) => {
    const flat = g.flat ?? 0.22,
      rise = g.rise ?? 0.45;
    if (k < flat) return g.strike * (1 - smooth(k / flat));
    if (k < rise) return 0;
    const r = (k - rise) / (1 - rise);
    return g.roll
      ? g.push * Math.pow(r, g.roll)
      : g.push * r * r * (1.6 - 0.6 * r);
  };
  const stanceAt = (k: number): Foot => {
    const a = stancePitch(k),
      back = travel * g.duty * k;
    // Heel-down pitches pivot on the heel, toe-down pitches on the ball.
    const [y, z] = a < 0 ? pitch(depth, heel, a) : pitch(depth, -ball, a);
    const pivot = heelAt - back + (a < 0 ? 0 : length);
    return { z: pivot + z, y, pitch: a, stance: true };
  };
  if (u < g.duty) return stanceAt(u / g.duty);
  // The swing: a curve through the recovery and drive points that meets the
  // stance with the same velocity at toe-off and at touchdown.
  const h = 1e-4;
  const start = stanceAt(1),
    end = stanceAt(0);
  const before = stanceAt(1 - h),
    after = stanceAt(h);
  const span = 1 - g.duty;
  // Velocities per unit of swing phase.
  // The foot leaves the ground moving back with it and rising, then slows
  // into the curve, and comes down onto it moving back almost at ground
  // speed: the full speed would carry it far behind, and meeting the
  // ground slower would skid it.
  const scale = span / (h * g.duty),
    rate = g.pace * g.seconds * span;
  const v0: [number, number] = [
    (start.z - before.z) * scale * 0.55,
    Math.max((start.y - before.y) * scale, 0.25 * rate),
  ];
  const v1: [number, number] = [(after.z - end.z) * scale * 0.9, -0.25 * rate];
  const points: [number, number, number][] = [
    [0, start.z, start.y],
    g.recover,
    ...(g.pass ? [g.pass] : []),
    g.drive,
    [1, end.z, end.y],
  ];
  const tangents = points.map((_, i): [number, number] => {
    if (i === 0) return v0;
    if (i === points.length - 1) return v1;
    const a = points[i - 1],
      b = points[i + 1];
    return [(b[1] - a[1]) / (b[0] - a[0]), (b[2] - a[2]) / (b[0] - a[0])];
  });
  const s = (u - g.duty) / span;
  let i = 0;
  while (i < points.length - 2 && s > points[i + 1][0]) i++;
  const a = points[i],
    b = points[i + 1],
    w = b[0] - a[0],
    t = (s - a[0]) / w,
    t2 = t * t,
    t3 = t2 * t;
  const hermite = (p0: number, m0: number, p1: number, m1: number) =>
    (2 * t3 - 3 * t2 + 1) * p0 +
    (t3 - 2 * t2 + t) * m0 * w +
    (-2 * t3 + 3 * t2) * p1 +
    (t3 - t2) * m1 * w;
  return {
    z: hermite(a[1], tangents[i][0], b[1], tangents[i + 1][0]),
    y: hermite(a[2], tangents[i][1], b[2], tangents[i + 1][1]),
    pitch: 0,
    stance: false,
  };
}
// Body motion at phase t of the cycle. The left foot touches down at 0.25,
// the right at 0.75.
const strike = { left: 0.25, right: 0.75 };
const wave = (t: number, at: number) => Math.cos(2 * Math.PI * (t - at));
function body(g: Gait, t: number) {
  // Middle of the left stance.
  const mid = strike.left + g.duty / 2;
  // Bob over each step: lowest (running) or highest (walking) at
  // mid-stance.
  const bob =
    (g.vault ? 1 : -1) *
    (g.bob / 2) *
    Math.cos(4 * Math.PI * (t - mid - (g.peak ?? 0)));
  // The pelvis turns the swinging leg's hip forward: the left hip leads
  // as the left leg reaches out to land.
  const twist = g.twist * wave(t, strike.left - 0.03);
  const roll = -g.tilt * wave(t, mid);
  const sway = -g.sway * wave(t, mid);
  // The trunk rocks forward with each push-off.
  const rock = g.rock * Math.cos(4 * Math.PI * (t - strike.left - g.duty));
  return { bob, twist, roll, sway, rock };
}
// Joint rotations of the body above the legs at phase t.
function upper(g: Gait, t: number, pose: Pose, swing = strike.left - 0.04) {
  const { twist, roll, rock } = body(g, t);
  const lean = g.lean + rock;
  pose.q[index.Hips] = euler(lean * 0.35, twist, roll);
  // The chest turns against the pelvis and the head comes back to face
  // forward, level, whatever the trunk does.
  const chest = -twist * (1 + g.counter / Math.max(1, g.twist));
  pose.q[index.Spine] = euler(lean * 0.3, chest * 0.5, -roll * 0.5);
  pose.q[index.Chest] = euler(lean * 0.35, chest * 0.5, -roll * 0.4);
  const facing = twist + chest;
  pose.q[index.Neck] = euler(-lean * 0.45, -facing * 0.5);
  pose.q[index.Head] = euler(-lean * 0.55 + 2, -facing * 0.5, -roll * 0.1);
  // Arms swing against the legs: each arm is furthest forward as the
  // opposite thigh is, at `swing` for the right arm.
  for (const side of [-1, 1]) {
    const c = wave(t, swing + (side < 0 ? 0.5 : 0));
    const shoulder =
      (c > 0 ? -g.armFront * c : -g.armBack * c) - (g.carry ?? 0);
    const front = Math.max(0, c);
    const elbow = g.elbowBack + (g.elbowFront - g.elbowBack) * (0.5 + c / 2);
    const arm = side < 0 ? index.LeftUpperArm : index.RightUpperArm;
    // In front the hand comes in towards the midline.
    pose.q[arm] = euler(
      shoulder,
      side * 6 * front,
      side * (g.spread - 4 * front),
    );
    pose.q[arm + 1] = euler(-elbow, side * -8);
    pose.q[arm + 2] = euler(6, 0, side * -4);
  }
}
const legs = [
  { side: -1, foot: index.LeftFoot, at: strike.left },
  { side: 1, foot: index.RightFoot, at: strike.right },
];
// Place both legs for phase t, the hips at height y.
function place(g: Gait, t: number, pose: Pose, { rig, sole }: Frame) {
  const feet = legs.map(({ side, at }) => ({
    side,
    f: footAt(g, (((t - at) % 1) + 1) % 1, sole),
  }));
  legs.forEach(({ foot }, i) => {
    const { side, f } = feet[i];
    const target: Vec = [side * g.track, f.y, f.z],
      out = (side * (g.toeOut ?? 0) * Math.PI) / 180;
    reach(rig, pose, foot, target, [Math.sin(out), 0.1, Math.cos(out)]);
  });
  // Foot pitch: set in the world on the ground, relative to the shin in
  // the swing, eased from the stance at either end.
  const solved = solve(rig, pose);
  legs.forEach(({ side, foot, at }, i) => {
    const f = feet[i].f,
      shin = solved.turn[foot - 1],
      out = side * (g.toeOut ?? 0);
    const u = (((t - at) % 1) + 1) % 1;
    const world = (a: number) => multiply(conjugate(shin), euler(a, out));
    if (f.stance) {
      pose.q[foot] = world(f.pitch);
      return;
    }
    // Relative angle the stance would give at toe-off and at touchdown.
    const s = (u - g.duty) / (1 - g.duty);
    const relative = (q: Quat) => angles(q)[0];
    const off = relative(world(g.push)),
      on = relative(world(g.strike));
    const lift = -g.flex;
    const a =
      s < 0.35
        ? off + (lift - off) * smooth(s / 0.35)
        : s < 0.7
          ? lift
          : lift + (on - lift) * smooth((s - 0.7) / 0.3);
    pose.q[foot] = euler(a);
  });
  return feet;
}
// Distance from a hip to its ankle target, to keep the stance knee bent.
function stretch(g: Gait, t: number, y: number, { rig, leg, sole }: Frame) {
  const pose = restPose();
  const { sway } = body(g, t);
  pose.root = [sway, y, 0];
  upper(g, t, pose);
  const s = solve(rig, pose);
  let worst = Infinity;
  legs.forEach(({ side, foot, at }) => {
    const f = footAt(g, (((t - at) % 1) + 1) % 1, sole);
    if (!f.stance) return;
    const h = s.at[foot - 2];
    const dx = side * g.track - h[0],
      dz = f.z - h[2],
      most = leg * Math.cos((g.knee * d2r) / 2);
    // The highest the hip can be over this foot.
    const top = Math.sqrt(Math.max(0, most * most - dx * dx - dz * dz));
    worst = Math.min(worst, f.y + top - h[1]);
  });
  return worst;
}
// The hip height over the cycle: lowered until every stance leg keeps its
// least bend.
function standing(g: Gait, frame: Frame) {
  let base = 0;
  for (let pass = 0; pass < 4; pass++) {
    let most = Infinity;
    for (let i = 0; i < 96; i++) {
      const t = i / 96;
      most = Math.min(most, stretch(g, t, base + body(g, t).bob, frame));
    }
    base += most;
  }
  return base;
}
// The left hip joint at phase t, the hips at height `base`.
function hipAt(g: Gait, t: number, base: number, rig: Rig) {
  const pose = restPose(),
    { bob, sway } = body(g, t);
  pose.root = [sway, base + bob, 0];
  upper(g, t, pose);
  return solve(rig, pose).at[index.LeftUpperLeg];
}
const fitted = new WeakMap<Gait, number>();
// Swing points are written for the reference figure's legs, thigh and shin
// of a length. On a figure with a shorter thigh or a longer shin, the same
// ankle path, only scaled, would fold the knee further and lift the thigh
// higher. Move each swing point to where this figure's ankle is with the
// thigh and knee at the angles the reference figure has there. The foot
// lands where it would with the reference figure's thigh and knee at
// touchdown, too, or the longer-shinned figure reaches further and snaps the
// knee straight before landing.
function refit(gait: Gait, g: Gait, base: number, { rig }: Frame): Gait {
  let home = fitted.get(gait);
  if (home === undefined) {
    home = standing(gait, frameOf(reference));
    fitted.set(gait, home);
  }
  const bones = (r: Rig) => [
    length(r.offsets[index.LeftLowerLeg]),
    length(r.offsets[index.LeftFoot]),
  ];
  const [t0, s0] = bones(reference),
    [t1, s1] = bones(rig);
  const point = (
    [u, z, y]: [number, number, number],
    to: [number, number, number],
  ): [number, number, number] => {
    const t = strike.left + g.duty + u * (1 - g.duty);
    const h = hipAt(gait, t, home, reference);
    const dz = z - h[2],
      dy = y - h[1];
    const d = Math.min(t0 + s0 - 1e-4, Math.max(1e-3, Math.hypot(dz, dy)));
    // Thigh angle forward of straight down, and the knee's bend.
    const open = Math.acos(
      Math.min(1, Math.max(-1, (t0 * t0 + d * d - s0 * s0) / (2 * t0 * d))),
    );
    const thigh = Math.atan2(dz, -dy) + open;
    const knee = Math.acos(
      Math.min(1, Math.max(-1, (t0 * t0 + s0 * s0 - d * d) / (2 * t0 * s0))),
    );
    const shin = thigh - (Math.PI - knee);
    const at = hipAt(g, t, base, rig);
    // Never lower than the scaled path: the foot stays clear of the ground.
    return [
      u,
      at[2] + t1 * Math.sin(thigh) + s1 * Math.sin(shin),
      Math.max(to[2], at[1] - t1 * Math.cos(thigh) - s1 * Math.cos(shin)),
    ];
  };
  const land = footAt(gait, 0, frameOf(reference).sole);
  return {
    ...g,
    plant: (g.plant + point([1, land.z, land.y], [1, 0, 0])[1]) / 2,
    recover: point(gait.recover, g.recover),
    pass: gait.pass && g.pass && point(gait.pass, g.pass),
    drive: point(gait.drive, g.drive),
  };
}
// A walk on another figure's thigh and shin can land with the leg at full
// stretch, which holds the hips down and leaves the knee bent through all
// the rest of the stance. The foot is set down a little nearer, as long as
// that lets the hips up.
function upright(g: Gait, frame: Frame): Gait {
  if (!g.vault || !g.roll) return g;
  let best = g,
    high = standing(g, frame);
  for (let i = 0; i < 8; i++) {
    const next = { ...best, plant: best.plant - 0.008 },
      up = standing(next, frame);
    if (up < high + 0.0008) break;
    best = next;
    high = up;
  }
  return best;
}
// Clip key names for the bones.
const joints: [keyof Key, number][] = [
  ["hips", index.Hips],
  ["spine", index.Spine],
  ["chest", index.Chest],
  ["neck", index.Neck],
  ["head", index.Head],
  ["armL", index.LeftUpperArm],
  ["foreL", index.LeftLowerArm],
  ["handL", index.LeftHand],
  ["armR", index.RightUpperArm],
  ["foreR", index.RightLowerArm],
  ["handR", index.RightHand],
  ["legL", index.LeftUpperLeg],
  ["shinL", index.LeftLowerLeg],
  ["footL", index.LeftFoot],
  ["legR", index.RightUpperLeg],
  ["shinR", index.RightLowerLeg],
  ["footR", index.RightFoot],
];
// The keys of one cycle, built for a rig: the reference figure unless
// another is given. Root offsets are stored, as for every clip, for the
// reference height.
export function locomotion(gait: Gait, rig = reference): Key[] {
  const frame = frameOf(rig),
    fit = scaled(gait, frame.leg / referenceLeg, frame.sole.depth),
    first = standing(fit, frame),
    placed =
      rig === reference ? fit : upright(refit(gait, fit, first, frame), frame),
    base = rig === reference ? first : standing(placed, frame),
    g =
      rig === reference
        ? fit
        : { ...refit(gait, placed, base, frame), plant: placed.plant };
  // When the left thigh is furthest forward and back, to time the arms by.
  const thigh = Array.from({ length: 96 }, (_, i) => {
    const t = i / 96,
      pose = restPose();
    pose.root = [0, base + body(g, t).bob, 0];
    upper(g, t, pose);
    place(g, t, pose, frame);
    return { t, a: angles(pose.q[index.LeftUpperLeg])[0] };
  }).sort((a, b) => a.a - b.a);
  const ahead = thigh[0].t,
    behind = thigh[thigh.length - 1].t;
  // Halfway between the two, a cycle apart: the arms swing evenly.
  const apart = ((behind - 0.5 - ahead + 1.5) % 1) - 0.5,
    swing = ahead + apart / 2;
  // Evenly spaced keys, with more where each foot meets and leaves the
  // ground, so the interpolation between keys keeps the plant exact.
  const times = new Set(Array.from({ length: g.keys }, (_, i) => i / g.keys));
  for (const at of [strike.left, strike.right]) {
    for (const edge of [at, at + g.duty])
      for (const d of [-0.012, 0.012]) times.add((edge + d + 1) % 1);
    for (let k = 0; k <= 8; k++) times.add((at + (g.duty * k) / 8) % 1);
  }
  const sorted = [...times]
    .map((t) => Math.round(t * 1e4) / 1e4)
    .sort((a, b) => a - b)
    .filter((t, i, all) => i === 0 || t - all[i - 1] > 0.004);
  return sorted.map((t) => {
    const pose = restPose(),
      { bob, sway } = body(g, t);
    pose.root = [sway, base + bob, 0];
    upper(g, t, pose, swing);
    place(g, t, pose, frame);
    const key: Key = {
      t,
      root: pose.root.map(
        (v) => Math.round((v / rig.scale) * 1e5) / 1e5,
      ) as Vec,
    };
    for (const [joint, bone] of joints)
      (key as Record<string, unknown>)[joint] = angles(pose.q[bone]);
    return key;
  });
}
// Footstep events at each touchdown.
export const footfalls: [number, string][] = [
  [strike.left, "footLeft"],
  [strike.right, "footRight"],
];
// The cycles, slowest to fastest. Playback follows ground speed, so each
// keeps its stride and changes cadence with speed.
//
// The running gaits are tuned to joint curves from the literature, for the
// controller's speeds (jog 4.5, run 6, sprint 9 m/s). Thigh and shank are
// measured forward of vertical in the world, so the thigh is hip flexion
// less the pelvis's forward tilt; knee flexion from straight; ankle from
// standing, dorsiflexion positive. Percentages are of the stride from
// touchdown.
//
//                         jog 4.5    run 6      sprint 9
//   stance share          .30-.34    .24-.28    .22-.25     [1][2][3][4]
//   touchdown thigh       20-28      25-33      30-36       [3][4]
//   touchdown knee        15-22      18-28      22-30       [3][5][6]
//   touchdown shank       5-10       3-10       0-8         [3]
//   stance knee yield     38-45      40-46      38-45       [5][6]
//   peak dorsiflexion     20-30      20-30      18-28       [6]
//   thigh at toe-off      -20..-27   -25..-32   -25..-31    [3][4]
//   ankle at toe-off      -18..-30   -20..-30   -22..-32    [6]
//   peak thigh lift       35-40      45-50      65-70       [3][4]
//     when                ~80%       ~78%       ~72%        [4][7]
//   peak swing knee       95-105     110-120    125-135     [3][6]
//     when                ~62%       ~56%       ~50%        [6]
//   knee before landing   15-20      12-18      20-25       [3][6]
//
//   [1] Mann & Hagy 1980, Am J Sports Med 8:345: stance 31% running, 22%
//       sprinting.
//   [2] Clark, Meng & Stearne 2020, "Whip from the hip", Biol Open 9:
//       bio053546: contact time 0.23 - 0.013 v s, step rate 1.78 + 0.30 v
//       Hz, and thigh angles to vertical against speed.
//   [3] Miyashiro et al. 2019, Front Sports Act Living 1:37, 9.9 m/s:
//       thigh 33 at touchdown, -29 at toe-off, lift 70; knee 28 at
//       touchdown, 25 at toe-off, 148 folded; shank 5 at touchdown, -53 at
//       toe-off; foot 0.5 leg lengths ahead of the hip.
//   [4] Novacheck 1998, "The biomechanics of running", Gait Posture 7:77:
//       toe-off at 39% running, 36% sprinting; hip and knee curves.
//   [5] Heiderscheit et al. 2011, Med Sci Sports Exerc 43:296: knee 17-20
//       at contact, 42-51 at its stance peak.
//   [6] Schache et al. 2011, Med Sci Sports Exerc 43:1260, and Dorn,
//       Schache & Pandy 2012, J Exp Biol 215:1944: 3.5 to 9 m/s, the swing
//       knee folding further and earlier the faster.
//   [7] The thigh peaks about as the other foot leaves the ground.
//
// The crouch: the idle crouch (crouchSource below) and the crouched walk
// (crouchWalk), a ready stealth crouch, deeper than crouch gait in the
// clinic and short of a full squat, built to the literature and checked in
// tests/unit/crouch.test.ts on every figure. Knee flexion from straight;
// hip flexion of the thigh against the pelvis; ankle dorsiflexion of the
// shank against the foot; trunk from pelvis to neck forward of vertical;
// pelvis drop a share of leg length, height a share of standing.
//
//                         idle crouch     crouch walk     literature
//   pelvis drop           42%             37-41%          43-47% deepest
//     (height)            (.60)           (.61-.65)       squat [1]
//   knee flexion          102-106         76-115 stance   119-125 deepest
//                                                         squat [1]; 41-43
//                                                         squat walk [2];
//                                                         past 40 severe
//                                                         crouch [3]
//   hip flexion           90-100          41-106 stance   99 squat [1]; 43-44
//                                                         squat walk [2]
//   dorsiflexion          25-38 heels     up to 43, the   30-31 [1], 33 [4]
//                         down            heel rising     heel down
//   trunk lean            40-48           33-42           25 squat walk [2];
//                                                         the lighter the
//                                                         crouch, the more
//                                                         of it the trunk [5]
//   head                  level           level
//   body over the feet    43-46% heel     no further      -
//                         to ball         ahead than the
//                                         upright walk
//   stride at 2 m/s       -               1.40 m, the     shorter and quicker
//                                         walk 1.58       trunk flexed [6]
//
//   [1] Zawadka et al. 2020, J Sports Sci Med 19:500: deepest bodyweight
//       squat, heels down, 60 adults: ankle 30-31, knee 119-125, hip 99
//       degrees of range; the sacrum 43-47% of leg length down.
//   [2] Berry et al. 2015, J Orthop Sports Phys Ther 45:675: side-stepping
//       in a self-chosen squat, knee 41-43, hip 43-44, trunk 25.
//   [3] Rozumalski & Schwartz 2009, Gait Posture 30:155, as used by Kuska
//       & Steele 2024, J Biomech: crouch by knee at contact, mild 20-30,
//       moderate 30-40, severe past 40.
//   [4] Zawadka et al. 2020, Sci Rep 10:19601: single-leg squat, heel
//       down, peak dorsiflexion 33.
//   [5] Hora et al. 2024, Am J Biol Anthropol 183:79: crouched walking at
//       three heights, flexion and muscle work rising as the body lowers;
//       a light crouch bends mostly at the trunk, a deep one at hip and knee
//       alike.
//   [6] Saha, Gard & Fatone 2008, Gait Posture 27:653: walking with the
//       trunk flexed the legs crouch through stance, the stride 6% shorter
//       and 7% quicker.
//   Bent-knee walking costs about half again as much as upright walking
//   (Carey & Crompton 2005, J Hum Evol 48:25), and its leg-segment
//   coordination is a walk's, with forces between a walk's and a run's
//   (Grasso et al. 2000, J Neurophysiol 83:288): the crouched walk below is
//   a walk, both feet down between steps, soft at mid-stance rather than
//   vaulting over it, the rear heel up early as the stance knee folds past
//   what the ankle can take with the heel down. The trunk leans over the
//   feet, the head comes back level to look ahead, and the arms hang in
//   front of the trunk for balance rather than trailing behind it.
//
// The stroll: how townsfolk and guards walk about their business, at the
// speed people choose for themselves. The faster walk below, played slowly,
// kept its bent knees and quick short steps. Fitted to the joint curves of
// level walking, thigh and knee as measured above, percentages of the stride
// from touchdown.
//
//                         stroll      literature
//   speed, m/s            1.35        1.3-1.4 chosen freely [1][2]
//   steps a second        1.90        1.8-2.0 [1]
//   stance share          .61         .60-.62 [1][3]
//   touchdown knee        5           0-5, landing on the heel [1][3]
//   knee taking weight    20          15-20 at 15% [1][3]
//   knee straightened     5           3-8 at 35-40% [1][3]
//   knee at toe-off       30          30-40 [1][3]
//   peak swing knee       60          60-65 at 70-73% [1][3]
//   thigh behind          -16         -10..-20 at 50% [1][3]
//   ankle at toe-off      -15         -15..-20 [1][3]
//   toes turned out       6           5-10
//   whole arm swing       37          36-53, against the legs [4]
//
//   [1] Winter 1991, "The biomechanics and motor control of human gait",
//       natural cadence.
//   [2] Bohannon & Andrews 2011, Physiotherapy 97:182: usual speeds of
//       23,000 adults.
//   [3] Perry & Burnfield 2010, "Gait analysis: normal and pathological
//       function", 2nd ed.
//   [4] Mirelman et al. 2015, PLoS One 10:e0136043.
const common = { track: 0.08, keys: 24 };
export const gaits = {
  // Townsfolk and guards about their business (see the table above).
  stroll: {
    ...common,
    pace: 1.35,
    seconds: 1.05,
    duty: 0.61,
    plant: 0.286,
    track: 0.07,
    toeOut: 6,
    strike: -21,
    push: 64,
    rise: 0.13,
    roll: 3,
    flat: 0.12,
    bob: 0.024,
    peak: 0.03,
    vault: true,
    knee: 2,
    recover: [0.175, -0.275, 0.18],
    pass: [0.55, 0.022, 0.101],
    drive: [0.807, 0.307, 0.074],
    flex: 0,
    lean: 2.5,
    rock: 0.8,
    twist: 5,
    counter: 4,
    tilt: 4,
    sway: 0.02,
    armFront: 15,
    armBack: 22,
    elbowBack: 9,
    elbowFront: 27,
    spread: 5,
  },
  walk: {
    ...common,
    pace: 2.55,
    seconds: 0.62,
    duty: 0.58,
    plant: 0.3,
    track: 0.085,
    strike: -14,
    push: 50,
    bob: 0.035,
    vault: true,
    knee: 4,
    recover: [0.4, -0.12, 0.13],
    drive: [0.75, 0.28, 0.09],
    flex: 8,
    lean: 4,
    rock: 1,
    twist: 6,
    counter: 4,
    tilt: 4,
    sway: 0.025,
    armFront: 22,
    armBack: 18,
    elbowBack: 12,
    elbowFront: 30,
    spread: 6,
  },
  jog: {
    ...common,
    pace: 4,
    seconds: 0.68,
    duty: 0.31,
    plant: 0.22,
    strike: -10,
    push: 72,
    rise: 0.43,
    bob: 0.05,
    knee: 15,
    recover: [0.34, -0.37, 0.36],
    pass: [0.65, -0.02, 0.14],
    drive: [0.81, 0.23, 0.11],
    flex: 6,
    lean: 10,
    rock: 2,
    twist: 7,
    counter: 5,
    tilt: 4,
    sway: 0.01,
    armFront: 35,
    armBack: 28,
    elbowBack: 70,
    elbowFront: 95,
    spread: 10,
  },
  run: {
    ...common,
    pace: 6,
    seconds: 0.6,
    duty: 0.255,
    plant: 0.265,
    track: 0.075,
    strike: -6,
    push: 72,
    rise: 0.56,
    bob: 0.06,
    knee: 19,
    recover: [0.35, -0.32, 0.43],
    pass: [0.6, -0.03, 0.18],
    drive: [0.79, 0.25, 0.13],
    flex: 6.5,
    lean: 15,
    rock: 2.5,
    twist: 8,
    counter: 6,
    tilt: 4,
    sway: 0.008,
    armFront: 45,
    armBack: 35,
    elbowBack: 70,
    elbowFront: 100,
    spread: 10,
  },
  sprint: {
    ...common,
    pace: 9,
    seconds: 0.46,
    duty: 0.23,
    plant: 0.3,
    track: 0.07,
    strike: 5,
    push: 76,
    rise: 0.42,
    bob: 0.05,
    knee: 19,
    recover: [0.28, -0.3, 0.5],
    pass: [0.62, 0.21, 0.25],
    drive: [0.89, 0.43, 0.18],
    flex: 8.5,
    lean: 25,
    rock: 3,
    twist: 9,
    counter: 7,
    tilt: 3,
    sway: 0.005,
    armFront: 65,
    armBack: 50,
    elbowBack: 75,
    elbowFront: 105,
    spread: 12,
  },
  // The crouched walk, at the controller's crouch speed of 2 m/s (see the
  // table above the gaits).
  crouchWalk: {
    ...common,
    pace: 2,
    seconds: 0.7,
    duty: 0.55,
    plant: 0.42,
    track: 0.11,
    strike: -10,
    push: 50,
    rise: 0.18,
    bob: 0.015,
    knee: 76,
    recover: [0.35, -0.18, 0.18],
    drive: [0.75, 0.32, 0.11],
    flex: 10,
    lean: 54,
    rock: 1,
    twist: 5,
    counter: 3,
    tilt: 2,
    sway: 0.02,
    armFront: 10,
    armBack: 8,
    elbowBack: 30,
    elbowFront: 45,
    spread: 10,
    carry: 62,
  },
} satisfies { [name: string]: Gait };
export type GaitName = keyof typeof gaits;
// A gait clip's source, built for a rig.
export function gaitSource(name: GaitName, rig?: Rig): Source {
  const g = gaits[name];
  return {
    seconds: g.seconds,
    loop: true,
    pace: g.pace,
    events: footfalls,
    keys: locomotion(g, rig),
  };
}
// The idle crouch, placed as the gaits are: the pelvis at its height, the
// trunk leaning, the feet flat on the ground a little apart, toes and knees
// turned out together, and the body over the middle of the feet. Built for
// a rig, the reference figure unless another is given.
export const crouchStance = {
  // Pelvis height, a share of standing.
  depth: 0.6,
  // Forward lean of the trunk, degrees, shared as the gaits share it.
  lean: 62,
  // Ankle distance from the centre line, the left foot's lead on the right
  // and the toes' turn out, metres and degrees.
  track: 0.12,
  stagger: 0.03,
  toeOut: 8,
  // Arms forward of the trunk, elbow bend and arms out from the body.
  carry: 70,
  elbow: 38,
  spread: 12,
  seconds: 2.6,
};
// Centre of mass, from Dempster's segment shares as in Winter's tables.
function centre(rig: Rig, pose: Pose): Vec {
  const { at } = solve(rig, pose);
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
  return [0, 1, 2].map(
    (i) => parts.reduce((t, p) => t + p[i], 0) / mass,
  ) as Vec;
}
function crouchPose(rig: Rig, breath: number): Pose {
  const c = crouchStance,
    frame = frameOf(rig),
    k = frame.leg / referenceLeg;
  const still: Gait = {
    ...gaits.walk,
    lean: c.lean + 2 * breath,
    rock: 0,
    twist: 0,
    counter: 0,
    tilt: 0,
    sway: 0,
    armFront: 0,
    armBack: 0,
    elbowBack: c.elbow,
    elbowFront: c.elbow,
    spread: c.spread,
    carry: c.carry,
  };
  const rest = solve(rig, restPose()).at;
  const pose = restPose();
  pose.root = [0, (c.depth - 1) * rest[index.Hips][1] - 0.006 * k * breath, 0];
  // The middle of the feet, heel to ball, under the character's origin.
  const middle = (frame.sole.ball - frame.sole.heel) / 2;
  const feet = legs.map(({ side, foot }) => ({
    foot,
    side,
    at: [
      side * c.track * k,
      frame.sole.depth,
      -middle - (side * c.stagger * k) / 2,
    ] as Vec,
  }));
  const turn = (side: number) => side * c.toeOut;
  const place = () => {
    upper(still, 0, pose);
    for (const { foot, side, at } of feet) {
      const a = turn(side) * d2r;
      reach(rig, pose, foot, at, [Math.sin(a), 0.1, Math.cos(a)]);
    }
    const solved = solve(rig, pose);
    for (const { foot, side } of feet)
      pose.q[foot] = multiply(
        conjugate(solved.turn[foot - 1]),
        euler(0, turn(side)),
      );
  };
  // Hips back until the body is over the middle of the feet.
  for (let i = 0; i < 12; i++) {
    place();
    pose.root[2] -= centre(rig, pose)[2] * 0.8;
  }
  place();
  return pose;
}
export function crouchSource(rig = reference): Source {
  return {
    seconds: crouchStance.seconds,
    loop: true,
    keys: [0, 0.5].map((t) => {
      const pose = crouchPose(rig, t * 2);
      const key: Key = {
        t,
        root: pose.root.map(
          (v) => Math.round((v / rig.scale) * 1e5) / 1e5,
        ) as Vec,
      };
      for (const [joint, bone] of joints)
        (key as Record<string, unknown>)[joint] = angles(pose.q[bone]);
      return key;
    }),
  };
}
