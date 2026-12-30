// Active ragdoll: the body folds around the blow of an attack. Pure maths,
// no rendering (src/ragdollVisuals.ts poses the figures with it).
//
// Two layers over the animated pose, both in character space (src/skeleton.ts:
// origin at the feet, +Y up, +Z forward):
// - `HitReaction`, alive: a spring-damper "muscle" per joint of the spine,
//   neck, head and arms, driven back to the animated pose. A blow is an
//   impulse at the struck point along its direction: the joints between the
//   struck part and the hips turn so that point is carried back along the
//   blow, the parts above it lag (the head whips, the arms fly), and a heavy
//   blow buckles the knees. The muscles are weakened by the blow and pull
//   the body back to the clip over 0.3 to 0.6 s.
// - `Ragdoll`, defeated: a passive body of verlet particles on the joints
//   (and the head's crown, finger tips and toes) held by distance limits,
//   ranges for the spine, neck, knees and elbows, and hinge sides for knees
//   and elbows. It carries the blow's momentum, falls onto the ground and
//   the solids about it, and settles to a pose kept from then on.
// Both step at a fixed 60 Hz, whatever the frame rate, so a blow plays the
// same each time.
import {
  conjugate,
  fromAxes,
  index,
  multiply,
  names,
  parents,
  restPose,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";

export const step = 1 / 60;
type P3 = { x: number; y: number; z: number };

// ---------------------------------------------------------------------------
// Blows, noted by the simulation where damage is dealt (src/combat.ts,
// src/patrol.ts) and read by the figures that are drawn. Kept per struck
// thing (a combat target, or the player), the last only, in a WeakMap: no
// memory is held for anything gone.
export type Source = "melee" | "shot" | "blast";
export type Blow = {
  seq: number;
  // Where it struck, and where it came from, in world space. With no point
  // struck the figure takes it at the chest.
  at?: P3;
  from?: P3;
  // 0.2 a jab to about 1.6 a close blast; 1 a full sword cut.
  strength: number;
  source: Source;
  killed: boolean;
};
const blows = new WeakMap<object, Blow>();
let blowCount = 0;
export function noteBlow(key: object, blow: Omit<Blow, "seq">) {
  blows.set(key, { ...blow, seq: ++blowCount });
}
export const lastBlow = (key: object) => blows.get(key);
// How hard a blow lands, from its damage (a guard has 100 HP), what dealt it
// and whether it was a heavy one.
export function blowStrength(amount: number, source?: Source, heavy = false) {
  const base = Math.min(1, Math.max(0.2, amount / 32));
  const k =
    source === "blast" ? 1.5 : heavy ? 1.45 : source === "shot" ? 0.8 : 1;
  return Math.min(1.6, base * k);
}

// ---------------------------------------------------------------------------
// Small vector helpers.
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec, fallback: Vec = [0, 1, 0]): Vec => {
  const l = len(a);
  return l > 1e-9 ? times(a, 1 / l) : fallback;
};
// Rotation by a rotation vector (axis times angle in radians).
export function fromRotation(v: Vec): Quat {
  const angle = len(v);
  if (angle < 1e-9) return [0, 0, 0, 1];
  const s = Math.sin(angle / 2) / angle;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(angle / 2)];
}
// The shortest rotation taking unit vector a onto unit vector b.
function between(a: Vec, b: Vec): Quat {
  const c = dot(a, b);
  if (c < -0.99999) {
    const axis = unit(
      cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]),
      [0, 0, 1],
    );
    return [axis[0], axis[1], axis[2], 0];
  }
  const x = cross(a, b),
    w = 1 + c,
    l = Math.hypot(x[0], x[1], x[2], w);
  return [x[0] / l, x[1] / l, x[2] / l, w / l];
}
// Character space of a figure standing at (x, y, z) facing `facing` (yaw,
// 0 toward +Z), to world space and back, as src/characterMotion.ts.
export type Stance = { x: number; y: number; z: number; facing: number };
export function toWorld(s: Stance, v: Vec): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  return [s.x + v[0] * c + v[2] * n, s.y + v[1], s.z - v[0] * n + v[2] * c];
}
export function toLocal(s: Stance, x: number, y: number, z: number): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  return [
    (x - s.x) * c - (z - s.z) * n,
    y - s.y,
    (x - s.x) * n + (z - s.z) * c,
  ];
}
export function dirToLocal(s: Stance, d: Vec): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  return [d[0] * c - d[2] * n, d[1], d[0] * n + d[2] * c];
}

// ---------------------------------------------------------------------------
// Where a blow lands on the body, in character space: the bone nearest the
// struck point. Bones are named by the joint they start at.
const bones: [number, number][] = [
  [index.Hips, index.Spine],
  [index.Spine, index.Chest],
  [index.Chest, index.Neck],
  [index.Neck, index.Head],
  [index.LeftUpperArm, index.LeftLowerArm],
  [index.LeftLowerArm, index.LeftHand],
  [index.RightUpperArm, index.RightLowerArm],
  [index.RightLowerArm, index.RightHand],
  [index.LeftUpperLeg, index.LeftLowerLeg],
  [index.LeftLowerLeg, index.LeftFoot],
  [index.RightUpperLeg, index.RightLowerLeg],
  [index.RightLowerLeg, index.RightFoot],
];
export function struckBone(s: Solved, at: Vec, headTop?: Vec) {
  let best = index.Chest,
    nearest = Infinity;
  const consider = (bone: number, a: Vec, b: Vec) => {
    const ab = sub(b, a),
      k = Math.min(1, Math.max(0, dot(sub(at, a), ab) / (dot(ab, ab) || 1))),
      d = len(sub(at, add(a, times(ab, k))));
    if (d < nearest) {
      nearest = d;
      best = bone;
    }
  };
  for (const [from, to] of bones) consider(from, s.at[from], s.at[to]);
  consider(
    index.Head,
    s.at[index.Head],
    headTop ?? add(s.at[index.Head], [0, 0.2, 0]),
  );
  return best;
}
const legs = new Set([
  index.LeftUpperLeg,
  index.LeftLowerLeg,
  index.LeftFoot,
  index.RightUpperLeg,
  index.RightLowerLeg,
  index.RightFoot,
]);

// ---------------------------------------------------------------------------
// The live body's muscles. Joints with a spring, how readily each turns
// under a blow (lighter parts further out turn more), and how far it may be
// turned from the clip, in radians.
const springs = [
  index.Spine,
  index.Chest,
  index.Neck,
  index.Head,
  index.LeftUpperArm,
  index.LeftLowerArm,
  index.RightUpperArm,
  index.RightLowerArm,
];
const give: { [joint: number]: number } = {
  [index.Spine]: 0.45,
  [index.Chest]: 0.55,
  [index.Neck]: 0.5,
  [index.Head]: 0.8,
  [index.LeftUpperArm]: 0.8,
  [index.LeftLowerArm]: 0.9,
  [index.RightUpperArm]: 0.8,
  [index.RightLowerArm]: 0.9,
};
const limit: { [joint: number]: number } = {
  [index.Spine]: 0.55,
  [index.Chest]: 0.6,
  [index.Neck]: 0.55,
  [index.Head]: 0.7,
  [index.LeftUpperArm]: 1.2,
  [index.LeftLowerArm]: 0.9,
  [index.RightUpperArm]: 1.2,
  [index.RightLowerArm]: 0.9,
};
export const reactionTuning = {
  // Stiffness (1/s^2) of a muscle at full strength, and its damping ratio.
  stiffness: 100,
  damping: 0.8,
  // Rate (rad/s) a full-strength blow turns a joint that gives fully.
  carry: 16,
  // How much of the turn of the part struck the parts beyond it lag by.
  lag: 0.7,
  // Strength lost to a full-strength blow, and seconds to get it back.
  weaken: 0.65,
  recover: 0.45,
  // The knees: bend (radians) at full buckle, and the blow that starts it.
  buckle: 1.3,
  buckleFrom: 0.45,
};

export class HitReaction {
  // Turn from the clip (rotation vector, character space) and its rate.
  offset: Vec[] = names.map(() => [0, 0, 0]);
  spin: Vec[] = names.map(() => [0, 0, 0]);
  // Knees bent by a heavy blow, 0 to 1, and its rate.
  bend = 0;
  bendRate = 0;
  // Muscle strength, 1 full.
  muscle = 1;
  private time = 0;
  constructor(public rig: Rig) {}
  get active() {
    if (
      this.muscle < 0.999 ||
      this.bend > 5e-3 ||
      Math.abs(this.bendRate) > 0.03
    )
      return true;
    for (const i of springs)
      if (len(this.offset[i]) > 2e-3 || len(this.spin[i]) > 2e-2) return true;
    return false;
  }
  clear() {
    for (const i of springs) {
      this.offset[i] = [0, 0, 0];
      this.spin[i] = [0, 0, 0];
    }
    this.bend = this.bendRate = 0;
    this.muscle = 1;
  }
  // A blow at `at` along unit `dir` (both character space) on the animated
  // pose `s`, of strength 0.2 to 1.6. The turn grows as its root, so a light
  // blow still reads.
  strike(s: Solved, at: Vec, dir: Vec, strength: number) {
    const t = reactionTuning,
      bone = struckBone(s, at);
    // From the part struck down to the spine: these carry the struck point
    // along the blow. A leg struck leans the body from the spine.
    const chain: number[] = [];
    if (legs.has(bone)) chain.push(index.Spine);
    else
      for (let j = bone; j > 0; j = parents[j])
        if (give[j] !== undefined) chain.push(j);
    if (!chain.length) chain.push(index.Spine);
    const speed = t.carry * Math.sqrt(strength);
    let carried: Vec = [0, 0, 0];
    for (const j of chain) {
      const r = sub(at, s.at[j]),
        reach = Math.max(0.12, len(r));
      // Turned about the joint the way that carries the struck point along
      // the blow, by how squarely the blow meets the lever and how readily
      // the joint turns.
      const w = times(cross(r, dir), (speed * give[j]) / reach);
      this.spin[j] = add(this.spin[j], w);
      carried = add(carried, w);
    }
    // The parts out beyond the struck one keep where they were: turned back
    // against it relative to their parent, so the head whips and the arms
    // fly forward as the chest is driven back.
    const lag = times(carried, -t.lag);
    const beyond = (j: number) => {
      for (let k = j; k > 0; k = parents[k]) if (chain.includes(k)) return true;
      return false;
    };
    for (const j of [
      index.Neck,
      index.Head,
      index.LeftUpperArm,
      index.RightUpperArm,
    ])
      if (!chain.includes(j) && beyond(j))
        this.spin[j] = add(
          this.spin[j],
          times(lag, j === index.Head ? 0.6 : 0.8),
        );
    // A heavy blow takes the legs from under the body for a moment.
    if (strength > t.buckleFrom || legs.has(bone))
      this.bendRate +=
        18 *
        Math.max(0.25, strength - t.buckleFrom + (legs.has(bone) ? 0.4 : 0));
    this.muscle = Math.min(this.muscle, 1 - t.weaken * Math.min(1, strength));
  }
  // Advance by `dt` seconds, in fixed steps.
  update(dt: number) {
    this.time += Math.min(dt, 0.25);
    while (this.time >= step) {
      this.time -= step;
      this.tick();
    }
  }
  private tick() {
    const t = reactionTuning;
    const k = t.stiffness * (0.25 + 0.75 * this.muscle),
      c = 2 * t.damping * Math.sqrt(k);
    for (const i of springs) {
      const o = this.offset[i],
        w = this.spin[i];
      for (let a = 0; a < 3; a++) {
        w[a] += (-k * o[a] - c * w[a]) * step;
        o[a] += w[a] * step;
      }
      const l = len(o);
      if (l > limit[i]) {
        this.offset[i] = times(o, limit[i] / l);
        // Stopped at the limit: what carried it on is lost.
        const outward = dot(w, o) / l;
        if (outward > 0) this.spin[i] = sub(w, times(o, outward / l));
      }
    }
    // The knees come back more slowly than the spine.
    const kb = k * 0.8;
    this.bendRate +=
      (-kb * this.bend - 2 * Math.sqrt(kb) * this.bendRate) * step;
    this.bend = Math.min(1, Math.max(0, this.bend + this.bendRate * step));
    if (this.bend >= 1 && this.bendRate > 0) this.bendRate = 0;
    this.muscle = Math.min(1, this.muscle + step / t.recover);
  }
  // Turn the animated pose by the muscles' give, in place.
  apply(pose: Pose, s = solve(this.rig, pose)) {
    for (const i of springs) {
      const o = this.offset[i];
      if (len(o) < 1e-5) continue;
      // From character space to the joint's own: through its parent.
      const parent = s.turn[parents[i]];
      const turn = multiply(
        multiply(conjugate(parent), fromRotation(o)),
        parent,
      );
      pose.q[i] = multiply(turn, pose.q[i]);
    }
    if (this.bend > 1e-4)
      bendKnees(this.rig, pose, this.bend * reactionTuning.buckle);
  }
}
// Knees bent by `angle` with the feet left where they stand: the thighs
// forward by half, the shins back, the feet level again, the hips lowered.
const aboutX = (angle: number): Quat => [
  Math.sin(angle / 2),
  0,
  0,
  Math.cos(angle / 2),
];
export function bendKnees(rig: Rig, pose: Pose, angle: number) {
  for (const [thigh, shin, foot] of [
    [index.LeftUpperLeg, index.LeftLowerLeg, index.LeftFoot],
    [index.RightUpperLeg, index.RightLowerLeg, index.RightFoot],
  ]) {
    pose.q[thigh] = multiply(aboutX(-angle / 2), pose.q[thigh]);
    pose.q[shin] = multiply(aboutX(angle), pose.q[shin]);
    pose.q[foot] = multiply(aboutX(-angle / 2), pose.q[foot]);
  }
  const leg =
    len(rig.offsets[index.LeftLowerLeg]) + len(rig.offsets[index.LeftFoot]);
  pose.root = [
    pose.root[0],
    pose.root[1] - leg * (1 - Math.cos(angle / 2)),
    pose.root[2],
  ];
}

// ---------------------------------------------------------------------------
// The passive body. Particles 0 to 16 are the joints; then the crown of the
// head, the finger tips and the toes.
const crown = 17,
  tips = [18, 19],
  toes = [20, 21];
const count = 22;
// Collision radius of each particle: how far its flesh stands off it.
const radii = [
  0.12, 0.12, 0.13, 0.06, 0.08, 0.07, 0.05, 0.045, 0.07, 0.05, 0.045, 0.09,
  0.07, 0.06, 0.09, 0.07, 0.06, 0.1, 0.035, 0.035, 0.035, 0.035,
];
// Where the extra particles are on their bones, at the reference size.
const ends: [number, number, Vec][] = [
  [crown, index.Head, [0, 0.2, 0.02]],
  [tips[0], index.LeftHand, [0, -0.17, 0]],
  [tips[1], index.RightHand, [0, -0.17, 0]],
  [toes[0], index.LeftFoot, [0, -0.06, 0.15]],
  [toes[1], index.RightFoot, [0, -0.06, 0.15]],
];
// What the passive body falls on, in world space.
export type World = {
  // Height of the floor under (x, z) no more than a little above y.
  floor(x: number, z: number, y: number): number;
  // Push a ball of radius r at p out of whatever it is in, in place; it was
  // at `prev` a step before.
  push?(p: Vec, r: number, prev: Vec): void;
};
type Link = { a: number; b: number; min: number; max: number };
// The bend of a joint (by particles: start, middle, end) and which side of
// its line the middle must stay on, against the frame of the pelvis (knees,
// ahead) or the chest (elbows, behind).
type Hinge = {
  a: number;
  m: number;
  b: number;
  frame: "pelvis" | "chest";
  side: number;
};
export const ragdollTuning = {
  gravity: 9.81,
  iterations: 8,
  // Speed kept per step, in the air and touching the ground.
  air: 0.995,
  friction: 0.55,
  // How far (m) the hips may slide from where the figure stood, so its body
  // is found where it fell.
  drift: 1.2,
  // Speed (m/s) below which the body is still, how long it must stay so,
  // the soonest it can be still, and the longest it may take.
  rest: 0.12,
  restFor: 0.35,
  soonest: 0.8,
  longest: 4,
  // Speed (m/s) the blow gives the struck point, and the body as a whole.
  carry: 2.2,
  // Fastest (m/s) a particle may move.
  fastest: 9,
  shove: 0.45,
};
export class Ragdoll {
  at: Vec[] = [];
  last: Vec[] = [];
  private links: Link[] = [];
  private hinges: Hinge[] = [];
  // Rotation of each bone at the start, and the vectors its turn is told by.
  private start: Quat[] = [];
  private frame0: (Quat | undefined)[] = [];
  private dir0: Vec[] = [];
  private time = 0;
  age = 0;
  private calm = 0;
  settled = false;
  // The pose it came to rest in, in character space.
  final?: Pose;
  constructor(
    public rig: Rig,
    // Where the figure stood, its character space.
    public stance: Stance,
    from: Pose,
    // `throw`: how much more than a blow it carries the whole body (a blast).
    blow?: { at: Vec; dir: Vec; strength: number; throw?: number },
  ) {
    const s = solve(rig, from),
      scale = rig.scale;
    this.at = s.at.map((v) => [...v] as Vec);
    for (const [p, bone, offset] of ends)
      this.at[p] = add(s.at[bone], rotate(s.turn[bone], times(offset, scale)));
    this.start = s.turn.map((q) => [...q] as Quat);
    // Lengths and ranges from the figure standing at rest.
    const rest = solve(rig, restPose()).at;
    const restTurn = solve(rig, restPose()).turn;
    for (const [p, bone, offset] of ends)
      rest[p] = add(rest[bone], rotate(restTurn[bone], times(offset, scale)));
    const d = (a: number, b: number) => len(sub(rest[a], rest[b]));
    const rigid = (a: number, b: number) =>
      this.links.push({ a, b, min: d(a, b), max: d(a, b) });
    const range = (a: number, b: number, lo: number, hi: number) =>
      this.links.push({ a, b, min: d(a, b) * lo, max: d(a, b) * hi });
    for (let i = 1; i < names.length; i++) rigid(parents[i], i);
    for (const [p, bone] of ends) rigid(bone, p);
    const I = index;
    // The pelvis and the chest are each one piece.
    const pelvis = [I.Hips, I.Spine, I.LeftUpperLeg, I.RightUpperLeg];
    const chest = [I.Chest, I.Neck, I.LeftUpperArm, I.RightUpperArm];
    for (const group of [pelvis, chest])
      for (let a = 0; a < group.length; a++)
        for (let b = a + 1; b < group.length; b++)
          if (parents[group[b]] !== group[a]) rigid(group[a], group[b]);
    // The spine bends and twists only so far.
    range(I.Hips, I.Neck, 0.82, 1.02);
    range(I.LeftUpperLeg, I.LeftUpperArm, 0.82, 1.06);
    range(I.RightUpperLeg, I.RightUpperArm, 0.82, 1.06);
    range(I.LeftUpperLeg, I.RightUpperArm, 0.86, 1.06);
    range(I.RightUpperLeg, I.LeftUpperArm, 0.86, 1.06);
    // The neck.
    range(I.Chest, crown, 0.8, 1.01);
    range(I.LeftUpperArm, crown, 0.8, 1.12);
    range(I.RightUpperArm, crown, 0.8, 1.12);
    // Knees and elbows fold only so far; wrists and ankles.
    for (const [hip, foot, knee, toe] of [
      [I.LeftUpperLeg, I.LeftFoot, I.LeftLowerLeg, toes[0]],
      [I.RightUpperLeg, I.RightFoot, I.RightLowerLeg, toes[1]],
    ]) {
      range(hip, foot, 0.42, 1);
      range(knee, toe, 0.85, 1.12);
      this.hinges.push({ a: hip, m: knee, b: foot, frame: "pelvis", side: 1 });
    }
    for (const [shoulder, hand, elbow, tip] of [
      [I.LeftUpperArm, I.LeftHand, I.LeftLowerArm, tips[0]],
      [I.RightUpperArm, I.RightHand, I.RightLowerArm, tips[1]],
    ]) {
      range(shoulder, hand, 0.3, 1);
      range(elbow, tip, 0.75, 1);
      this.hinges.push({
        a: shoulder,
        m: elbow,
        b: hand,
        frame: "chest",
        side: -1,
      });
    }
    // The legs do not pass through each other.
    this.links.push({
      a: I.LeftLowerLeg,
      b: I.RightLowerLeg,
      min: 0.14 * scale,
      max: Infinity,
    });
    this.links.push({
      a: I.LeftFoot,
      b: I.RightFoot,
      min: 0.13 * scale,
      max: Infinity,
    });
    // The vectors each bone's turn is read from.
    this.frame0 = names.map((_, i) => {
      const f = this.frameOf(i);
      return f && fromAxes(...f);
    });
    this.dir0 = names.map((_, i) =>
      unit(sub(this.at[this.childOf(i)], this.at[i])),
    );
    // Start still, then the blow: the struck point carried along it, the
    // rest of the body a little, falling off with distance from it.
    this.last = this.at.map((v) => [...v] as Vec);
    if (blow) {
      const t = ragdollTuning;
      for (let i = 0; i < count; i++) {
        const near = Math.max(0, 1 - len(sub(this.at[i], blow.at)) / 0.8);
        const v = times(
          blow.dir,
          blow.strength *
            (t.shove * (blow.throw ?? 1) + t.carry * near * near) *
            step,
        );
        this.last[i] = sub(this.at[i], v);
      }
      // The knees go first, forward, so the body folds rather than toppling
      // like a post.
      for (const knee of [I.LeftLowerLeg, I.RightLowerLeg]) {
        const f = this.forward("pelvis");
        this.last[knee] = sub(this.last[knee], times(f, 0.9 * step));
      }
    }
  }
  private childOf(i: number) {
    if (i === index.Head) return crown;
    if (i === index.LeftHand) return tips[0];
    if (i === index.RightHand) return tips[1];
    if (i === index.LeftFoot) return toes[0];
    if (i === index.RightFoot) return toes[1];
    if (i === index.Hips) return index.Spine;
    if (i === index.Chest) return index.Neck;
    return parents.indexOf(i);
  }
  // The pelvis, the spine and the chest read their turn from two vectors:
  // along the bone, and across from the left hip or shoulder to the right.
  private frameOf(i: number): [Vec, Vec, Vec] | undefined {
    const I = index;
    const across =
      i === I.Hips
        ? sub(this.at[I.RightUpperLeg], this.at[I.LeftUpperLeg])
        : i === I.Spine || i === I.Chest || i === I.Neck
          ? sub(this.at[I.RightUpperArm], this.at[I.LeftUpperArm])
          : undefined;
    if (!across) return;
    const y = unit(sub(this.at[this.childOf(i)], this.at[i]));
    const x = unit(sub(across, times(y, dot(across, y))), [1, 0, 0]);
    return [x, y, cross(x, y)];
  }
  private forward(frame: "pelvis" | "chest"): Vec {
    const I = index;
    const [l, r, base, top] =
      frame === "pelvis"
        ? [I.LeftUpperLeg, I.RightUpperLeg, I.Hips, I.Spine]
        : [I.LeftUpperArm, I.RightUpperArm, I.Chest, I.Neck];
    const x = sub(this.at[r], this.at[l]),
      y = sub(this.at[top], this.at[base]);
    return unit(cross(x, y), [0, 0, 1]);
  }
  get active() {
    return !this.settled;
  }
  // Advance by `dt` seconds, in fixed steps, on what lies about it.
  update(dt: number, world: World) {
    if (this.settled) return;
    this.time += Math.min(dt, 0.25);
    while (this.time >= step && !this.settled) {
      this.time -= step;
      this.tick(world);
    }
  }
  // Come to rest at once where it is (one of too many falling at once).
  settle() {
    if (this.settled) return;
    this.settled = true;
    this.final = this.pose();
  }
  private tick(world: World) {
    const t = ragdollTuning,
      g = t.gravity * step * step;
    this.age += step;
    let fastest = 0;
    for (let i = 0; i < count; i++) {
      const p = this.at[i],
        q = this.last[i];
      let v = times(sub(p, q), t.air);
      // Never faster than a body falls or is thrown.
      const speed = len(v);
      if (speed > t.fastest * step) v = times(v, (t.fastest * step) / speed);
      this.last[i] = [...p];
      this.at[i] = [p[0] + v[0], p[1] + v[1] - g, p[2] + v[2]];
    }
    for (let k = 0; k < t.iterations; k++) {
      for (const l of this.links) this.hold(l);
      for (const h of this.hinges) this.hinge(h);
      this.collide(world, k === t.iterations - 1);
    }
    // The body is found where it fell: the hips do not slide far.
    const hips = this.at[index.Hips],
      out = Math.hypot(hips[0], hips[2]);
    if (out > t.drift) {
      const back: Vec = [
        (-hips[0] * (out - t.drift)) / out,
        0,
        (-hips[2] * (out - t.drift)) / out,
      ];
      for (let i = 0; i < count; i++) {
        this.at[i] = add(this.at[i], back);
        this.last[i] = add(this.last[i], back);
      }
    }
    for (let i = 0; i < count; i++)
      fastest = Math.max(fastest, len(sub(this.at[i], this.last[i])) / step);
    this.calm = fastest < t.rest ? this.calm + step : 0;
    if ((this.age > t.soonest && this.calm > t.restFor) || this.age > t.longest)
      this.settle();
  }
  private hold(l: Link) {
    const a = this.at[l.a],
      b = this.at[l.b],
      d = sub(b, a),
      length = len(d);
    if (length < 1e-9) return;
    const goal = Math.min(l.max, Math.max(l.min, length));
    if (goal === length) return;
    const fix = times(d, (length - goal) / length / 2);
    this.at[l.a] = add(a, fix);
    this.at[l.b] = sub(b, fix);
  }
  private hinge(h: Hinge) {
    const f = times(this.forward(h.frame), h.side),
      mid = times(add(this.at[h.a], this.at[h.b]), 0.5),
      ahead = dot(sub(this.at[h.m], mid), f),
      want = 0.01 * this.rig.scale;
    if (ahead >= want) return;
    const c = times(f, want - ahead);
    this.at[h.m] = add(this.at[h.m], times(c, 2 / 3));
    this.at[h.a] = sub(this.at[h.a], times(c, 1 / 6));
    this.at[h.b] = sub(this.at[h.b], times(c, 1 / 6));
  }
  private collide(world: World, last: boolean) {
    const t = ragdollTuning;
    for (let i = 0; i < count; i++) {
      const r = radii[i] * this.rig.scale,
        local = this.at[i];
      const w = toWorld(this.stance, local);
      if (world.push) {
        const before: Vec = [...w];
        const l = this.last[i];
        world.push(w, r, toWorld(this.stance, l));
        if (before[0] !== w[0] || before[1] !== w[1] || before[2] !== w[2])
          this.at[i] = toLocal(this.stance, w[0], w[1], w[2]);
      }
      const floor = world.floor(w[0], w[2], w[1] + 0.3) - this.stance.y;
      const p = this.at[i];
      // Touching counts, whatever put it there (a solid's top included).
      if (p[1] - r < floor + 2e-3) {
        p[1] = Math.max(p[1], floor + r);
        if (last) {
          // On the ground: no bounce, and it drags.
          const q = this.last[i];
          q[1] = Math.max(q[1], p[1] - 1e-4);
          q[1] = Math.min(q[1], p[1]);
          q[0] = p[0] - (p[0] - q[0]) * t.friction;
          q[2] = p[2] - (p[2] - q[2]) * t.friction;
        }
      }
    }
  }
  // The pose the particles make, in character space: each bone turned from
  // where it started as its particles have moved.
  pose(out: Pose = restPose()): Pose {
    if (this.settled && this.final) {
      this.final.q.forEach((q, i) => (out.q[i] = [...q]));
      out.root = [...this.final.root];
      return out;
    }
    const world: Quat[] = [];
    for (let i = 0; i < names.length; i++) {
      const f0 = this.frame0[i];
      if (f0) {
        const f = this.frameOf(i)!;
        world[i] = multiply(
          multiply(fromAxes(...f), conjugate(f0)),
          this.start[i],
        );
      } else {
        const d = unit(sub(this.at[this.childOf(i)], this.at[i]));
        world[i] = multiply(between(this.dir0[i], d), this.start[i]);
      }
      const parent = parents[i];
      out.q[i] =
        parent < 0 ? world[i] : multiply(conjugate(world[parent]), world[i]);
    }
    out.root = sub(this.at[index.Hips], this.rig.offsets[index.Hips]);
    return out;
  }
  // Lowest point of its flesh above the floor under it, and the highest,
  // in world space: for tests and checks.
  extent(world: World) {
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < count; i++) {
      const w = toWorld(this.stance, this.at[i]),
        r = radii[i] * this.rig.scale,
        floor = world.floor(w[0], w[2], w[1] + 0.3);
      low = Math.min(low, w[1] - r - floor);
      high = Math.max(high, w[1] + r - floor);
    }
    return { low, high };
  }
}

// ---------------------------------------------------------------------------
// No more than `cap` bodies fall at once: a new one past the cap brings the
// oldest still falling to rest where it is.
export class RagdollPool {
  falling: Ragdoll[] = [];
  constructor(public cap = 6) {}
  admit(r: Ragdoll) {
    this.falling = this.falling.filter((x) => !x.settled);
    while (this.falling.length >= this.cap) this.falling.shift()!.settle();
    this.falling.push(r);
  }
  get count() {
    this.falling = this.falling.filter((x) => !x.settled);
    return this.falling.length;
  }
}
