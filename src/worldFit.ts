import {
  conjugate,
  handShape,
  index,
  multiply,
  nlerp,
  parents,
  reach,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";
import { solids, type Box } from "./world";
import type { Combat } from "./combat";
import type { Player } from "./controller";
import { holding, sheathHands, type Blade, type Fits } from "./holster";

// Limbs kept out of the world. The capsule keeps the body clear of every
// solid, but the drawn figure reaches past it: an arm swung ahead in the
// run or flung out in a fall, a blow, a knee or a toe at the front of a
// stride, the head in a roll. After the animation and the foot placement,
// this pass finds what of the figure would go into a solid near it and
// draws it back out: a hand back to the surface along the way it went in
// (and, empty and at rest, laid flat on it), an elbow or a knee swung away
// about its limb, a foot drawn back level with the face. A head or trunk
// past the capsule, or a limb that would have to fold back further than
// it comfortably can, draws the whole figure back from the face instead,
// along the ground. Nothing here changes gameplay.
//
// It must not pop. Each correction is a world-space push that grows the
// moment a limb would go in (it never lets a limb in to ease towards it),
// and eases back, no faster than a limb moves, once the limb has drawn
// clear. The renderer takes the fit back out of the pose once it is drawn
// (`restore`): the animator blends on from the pose it last gave out.

// A point of the figure and how thick the body is around it, at the
// reference figure's size (scaled by the rig).
export const limbRadius = {
  knuckle: 0.045,
  wrist: 0.04,
  // across the forearm, its broad way
  forearm: 0.065,
  elbow: 0.06,
  knee: 0.1,
  ankle: 0.06,
  toe: 0.05,
  tip: 0.04,
  finger: 0.03,
  upperArm: 0.065,
  shin: 0.09,
  heel: 0.045,
  thigh: 0.09,
  head: 0.14,
  crown: 0.08,
  neck: 0.09,
  chest: 0.15,
  trunk: 0.15,
  shoulder: 0.08,
};
// How far clear of a face the surface of a limb is kept: drawn trim and
// facades stand a little proud of the solid boxes.
export const fitMargin = 0.02;
// How quickly a push eases off once a limb is clear, per second, and the
// fastest it lets go, metres a second.
const ease = 14,
  letGo = 1.5;
// The furthest the whole figure is drawn back from a face, metres, and
// how far a limb folds back from one before the body backs off too.
const bodyMost = 0.45,
  limbRoom = 0.15,
  // metres a second
  bodyRate = 4;
// A hand pressed this far is laid flat on the face.
const braceDepth = 0.05;

type Near = { b: Box; c: number; s: number };
// A point against a box: how far its surface is from the point (negative
// inside) and the way out, in world space.
export function boxDistance(b: Box, x: number, y: number, z: number, n: Vec) {
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle);
  return localDistance(b, c, s, x, y, z, n);
}
function localDistance(
  b: Box,
  c: number,
  s: number,
  x: number,
  y: number,
  z: number,
  n: Vec,
) {
  const u = b.cross ? z - b.z : x - b.x,
    r = b.cross ? x - b.x : z - b.z,
    yy = y - b.y;
  const lu = u,
    ly = yy * c + r * s,
    lz = r * c - yy * s;
  const qu = Math.abs(lu) - b.w / 2,
    qy = Math.abs(ly) - b.h / 2,
    qz = Math.abs(lz) - b.d / 2;
  let nu = 0,
    ny = 0,
    nz = 0,
    d: number;
  if (qu > 0 || qy > 0 || qz > 0) {
    const ou = Math.max(qu, 0),
      oy = Math.max(qy, 0),
      oz = Math.max(qz, 0);
    d = Math.hypot(ou, oy, oz);
    nu = (Math.sign(lu) * ou) / d;
    ny = (Math.sign(ly) * oy) / d;
    nz = (Math.sign(lz) * oz) / d;
  } else if (qu >= qy && qu >= qz) {
    d = qu;
    nu = Math.sign(lu) || 1;
  } else if (qy >= qz) {
    d = qy;
    ny = Math.sign(ly) || 1;
  } else {
    d = qz;
    nz = Math.sign(lz) || 1;
  }
  // Back from the box's frame: its slope, then its axes.
  const ty = ny * c - nz * s,
    tr = ny * s + nz * c;
  n[0] = b.cross ? tr : nu;
  n[1] = ty;
  n[2] = b.cross ? nu : tr;
  return d;
}
// Solids whose bounds come within `reach` of a point horizontally and
// within the figure's height: one pass over the list, a few comparisons a
// box, rebuilt each frame because solids move, appear and break.
export function nearSolids(
  x: number,
  y: number,
  z: number,
  out: Near[],
  pad = 1.4,
  list: readonly Box[] = solids,
) {
  out.length = 0;
  for (const b of list) {
    // Training dummies are there to be struck.
    if (b.feature === "bot") continue;
    const hx = (b.cross ? b.d : b.w) / 2,
      hz = (b.cross ? b.w : b.d) / 2;
    // A sloped box reaches out by its height along the run.
    const slope = b.angle ? Math.max(b.h, b.d) / 2 : 0;
    if (
      Math.abs(x - b.x) > hx + pad + slope ||
      Math.abs(z - b.z) > hz + pad + slope ||
      y + 2.4 < b.y - b.h / 2 - slope ||
      y - 0.4 > b.y + b.h / 2 + slope
    )
      continue;
    out.push({ b, c: Math.cos(b.angle), s: Math.sin(b.angle) });
  }
  return out;
}
// How a figure stands in the world: feet, and the way it faces.
export type Stance = { x: number; y: number; z: number; facing: number };
// The figure's own frame (+z ahead, +x right) to world space and back.
function toWorld(s: Stance, v: Vec, out: Vec) {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  out[0] = s.x + v[0] * c + v[2] * n;
  out[1] = s.y + v[1];
  out[2] = s.z - v[0] * n + v[2] * c;
  return out;
}
function dirToLocal(s: Stance, v: Vec): Vec {
  const c = Math.cos(s.facing),
    n = Math.sin(s.facing);
  return [v[0] * c - v[2] * n, v[1], v[0] * n + v[2] * c];
}
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scaled = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
// The shortest rotation taking unit a onto unit b.
function between(a: Vec, b: Vec): Quat {
  const c = cross(a, b),
    w = 1 + dot(a, b);
  if (w < 1e-6) return [0, 0, 1, 0];
  const l = Math.hypot(c[0], c[1], c[2], w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
}

// The push a set of spheres needs to come clear of the near solids, added
// into `push` (world space): for each sphere, out of its deepest contact,
// then once more from there out of whatever it still touches. `floors`
// false ignores tops under the point (the foot placement looks after
// those). Returns the deepest a sphere went.
const n: Vec = [0, 0, 0],
  w: Vec = [0, 0, 0],
  a: Vec = [0, 0, 0],
  e: Vec = [0, 0, 0],
  v: Vec = [0, 0, 0];
function gather(
  near: Near[],
  s: Stance,
  points: Vec[],
  radii: number[],
  push: Vec,
  floors: boolean,
  anchor?: Vec,
) {
  let deepest = 0;
  if (anchor) toWorld(s, anchor, a);
  for (let i = 0; i < points.length; i++) {
    toWorld(s, points[i], w);
    // Without an anchor, the axis of the body at the point's height.
    if (!anchor) {
      a[0] = s.x;
      a[1] = w[1];
      a[2] = s.z;
    }
    for (let pass = 0; pass < 2; pass++) {
      let worst = 0;
      const px = w[0] + push[0],
        py = w[1] + push[1],
        pz = w[2] + push[2];
      for (const { b, c, s: sn } of near) {
        const d = localDistance(b, c, sn, px, py, pz, n);
        const r = radii[i] + fitMargin;
        if (d >= r) continue;
        let vx: number, vy: number, vz: number;
        // Inside: back the way it went in, from a point of the body that
        // is clear, so a limb deep in a wall never comes out the far side
        // or under the floor.
        const t = d < 0 ? entry(b, c, sn, a, px, py, pz, e) : -1;
        if (t > 0) {
          vx = a[0] + (px - a[0]) * t - px + e[0] * r;
          vy = a[1] + (py - a[1]) * t - py + e[1] * r;
          vz = a[2] + (pz - a[2]) * t - pz + e[2] * r;
          if (!floors && e[1] > 0.6) continue;
        } else {
          if (!floors && n[1] > 0.6) continue;
          vx = n[0] * (r - d);
          vy = n[1] * (r - d);
          vz = n[2] * (r - d);
        }
        const l = Math.hypot(vx, vy, vz);
        if (l > worst) {
          worst = l;
          v[0] = vx;
          v[1] = vy;
          v[2] = vz;
        }
      }
      if (worst <= 0) break;
      push[0] += v[0];
      push[1] += v[1];
      push[2] += v[2];
      deepest = Math.max(deepest, worst);
    }
  }
  return deepest;
}
// Where the segment from `from` (outside) to a point goes into a box: the
// fraction along it, with the face's normal in `out`, or -1 when it starts
// inside or misses.
function entry(
  b: Box,
  c: number,
  s: number,
  from: Vec,
  x: number,
  y: number,
  z: number,
  out: Vec,
) {
  const local = (x: number, y: number, z: number): Vec => {
    const u = b.cross ? z - b.z : x - b.x,
      r = b.cross ? x - b.x : z - b.z,
      yy = y - b.y;
    return [u, yy * c + r * s, r * c - yy * s];
  };
  const o = local(from[0], from[1], from[2]),
    p = local(x, y, z);
  const half = [b.w / 2, b.h / 2, b.d / 2];
  let near = -Infinity,
    far = Infinity,
    axis = -1,
    sign = 0;
  for (let k = 0; k < 3; k++) {
    const dir = p[k] - o[k];
    if (Math.abs(dir) < 1e-9) {
      if (Math.abs(o[k]) > half[k]) return -1;
      continue;
    }
    const t1 = (-half[k] - o[k]) / dir,
      t2 = (half[k] - o[k]) / dir;
    const lo = Math.min(t1, t2);
    if (lo > near) {
      near = lo;
      axis = k;
      sign = dir > 0 ? -1 : 1;
    }
    far = Math.min(far, Math.max(t1, t2));
  }
  if (axis < 0 || near <= 0 || near > far || near > 1) return -1;
  const nu = axis === 0 ? sign : 0,
    ny = axis === 1 ? sign : 0,
    nz = axis === 2 ? sign : 0;
  const ty = ny * c - nz * s,
    tr = ny * s + nz * c;
  out[0] = b.cross ? tr : nu;
  out[1] = ty;
  out[2] = b.cross ? nu : tr;
  return near;
}
// A push follows its need at once when the need grows past it, and eases
// down to it when it shrinks, never below it along the need's direction.
function follow(held: Vec, want: Vec, k: number, most: number) {
  // Easing towards the need, no faster than `most` a frame.
  const dx = (want[0] - held[0]) * k,
    dy = (want[1] - held[1]) * k,
    dz = (want[2] - held[2]) * k;
  const d = Math.hypot(dx, dy, dz),
    f = d > most ? most / d : 1;
  held[0] += dx * f;
  held[1] += dy * f;
  held[2] += dz * f;
  const l = len(want);
  if (l > 1e-6) {
    const short = l - dot(held, want) / l;
    if (short > 0) for (let i = 0; i < 3; i++) held[i] += (want[i] / l) * short;
  } else if (len(held) < 1e-4) held.fill(0);
}

const zero = (): Vec => [0, 0, 0];
// A point of a limb: on the end bone at an offset in its frame, or a
// fraction of the way along the limb from the upper joint (0) through the
// middle joint (1) to the end joint (2). Radii at the reference size.
type Mark = { bone?: Vec; along?: number; r: number };
type Limb = {
  end: number;
  side: number;
  arm: boolean;
  // Points that move with the end joint, and points about the middle one.
  ends: Mark[];
  mids: Mark[];
};
function limbs(rig: Rig): Limb[] {
  const out: Limb[] = [];
  for (const side of [-1, 1]) {
    const knuckle = handShape(rig, side).knuckle;
    out.push({
      end: side < 0 ? index.LeftHand : index.RightHand,
      side,
      arm: true,
      ends: [
        { bone: [0, 0, 0], r: limbRadius.wrist },
        { bone: knuckle, r: limbRadius.knuckle },
        { bone: scaled(knuckle, 1.8), r: limbRadius.finger },
        { along: 1.5, r: limbRadius.forearm },
      ],
      mids: [
        { along: 1, r: limbRadius.elbow },
        { along: 0.5, r: limbRadius.upperArm },
      ],
    });
  }
  for (const side of [-1, 1])
    out.push({
      end: side < 0 ? index.LeftFoot : index.RightFoot,
      side,
      arm: false,
      ends: [
        { bone: [0, 0, 0], r: limbRadius.ankle },
        { bone: [0, -0.03, 0.15], r: limbRadius.toe },
        { bone: [0, -0.035, 0.2], r: limbRadius.tip },
        { bone: [0, -0.04, -0.04], r: limbRadius.heel },
        { along: 1.7, r: limbRadius.shin },
      ],
      mids: [
        { along: 1, r: limbRadius.knee },
        { along: 1.3, r: limbRadius.shin },
        { along: 0.5, r: limbRadius.thigh },
      ],
    });
  return out;
}
// Where each mark is on a solved pose, in the figure's frame.
function marks(rig: Rig, s: Solved, l: Limb, list: Mark[], out: Vec[]) {
  const end = l.end,
    mid = end - 1,
    top = end - 2,
    sc = rig.scale;
  out.length = list.length;
  list.forEach((m, i) => {
    if (m.bone) {
      out[i] = add(
        s.at[end],
        rotate(s.turn[end], scaled(m.bone, l.arm ? 1 : sc)),
      );
      return;
    }
    const t = m.along!;
    const [a, b] = t <= 1 ? [s.at[top], s.at[mid]] : [s.at[mid], s.at[end]];
    const f = t <= 1 ? t : t - 1;
    out[i] = add(a, scaled(sub(b, a), f));
  });
  return out;
}

// The states the pass fits. Climbs, hangs, vaults, rides, wall runs and
// swimming place the limbs on the world themselves.
const fitted = new Set([
  "Idle",
  "Walk",
  "Run",
  "Sprint",
  "Crouch",
  "Sneak",
  "Push",
  "Balance",
  "Jump",
  "PrecisionJump",
  "Fall",
  "Flip",
  "Land",
  "SoftLanding",
  "HardLand",
  "Roll",
  "DiveRoll",
  "LandRoll",
  "Slide",
  "ProneDive",
  "ProneLand",
  "Prone",
  "ProneCrawl",
  "ProneRise",
]);
export const fitting = (p: Player) =>
  fitted.has(p.state) && !p.tr.grip && !p.tr.ride && !p.tr.swim;
// Which hands are empty, whether the bow ties them together, and the
// blade being drawn or sheathed, as the renderer places it after this pass
// (src/holster.ts; `p` and `fits` as it is given them).
export function fitOptions(
  c: Combat,
  upper?: string,
  p?: Player,
  fits?: Fits,
): FitOptions {
  const away = !!c.sling.weapon && c.sling.onBack;
  const name = c.weapon.name;
  // A blow or a shot keeps its hands as they are; only a hand at rest
  // lays itself on a wall.
  const rest = !upper || /sheathe|draw|stow|sling/i.test(upper);
  const blade =
    c.sling.weapon === "sword" || c.sling.weapon === "dagger"
      ? c.sling.weapon
      : undefined;
  const pos = p && (p.tr.action || p.tr.grip) ? 0 : c.sling.pos;
  const sheathing = !!blade && holding(pos) > 0;
  return {
    free: [
      rest && (away || name !== "Bow"),
      rest && (away || name === "Fists"),
    ],
    linked:
      !away &&
      name === "Bow" &&
      (upper === "aim" || !!upper?.startsWith("bow")),
    skip: [false, sheathing],
    // A takedown puts the hands on the one taken down.
    held: !!c.patrol?.takedowns.active,
    sheath: sheathing ? { blade: blade!, pos, fits } : undefined,
  };
}
export type FitOptions = {
  // Which hands are empty and may be laid flat on a wall, left then right.
  free?: [boolean, boolean];
  // Both hands hold one thing (a bow at full draw, a two-handed grip): they
  // move together.
  linked?: boolean;
  // Hands another pass places afterwards, left then right.
  skip?: [boolean, boolean];
  // The figure is held to someone else (a takedown): no fit at all.
  held?: boolean;
  // The blade that pass carries to its sheath or from it, so the body can
  // make room for the arm.
  sheath?: { blade: Blade; pos: number; fits?: Fits };
};

const radii = (list: Mark[], sc: number) => list.map((m) => m.r * sc);
// The joint a limb hangs from, which the body keeps clear.
const top = (s: Solved, l: Limb) => s.at[l.end - 2];
// How far, and which way, a middle joint stands out from the line from the
// upper joint to the end.
function off(a: Vec, m: Vec, b: Vec): Vec {
  const line = sub(b, a),
    l2 = dot(line, line) || 1;
  const am = sub(m, a);
  return sub(am, scaled(line, dot(am, line) / l2));
}
// One push for both hands, the larger along each way, by weight w.
function union(a: Vec, b: Vec, w: number) {
  const both: Vec = [0, 0, 0];
  for (const v of [a, b]) {
    const l = len(v);
    if (l < 1e-6) continue;
    const short = l - dot(both, v) / l;
    if (short > 0) for (let c = 0; c < 3; c++) both[c] += (v[c] / l) * short;
  }
  for (let c = 0; c < 3; c++) {
    a[c] += (both[c] - a[c]) * w;
    b[c] += (both[c] - b[c]) * w;
  }
}
const pushes = (limb: number) => ({ end: zero(), mid: zero(), brace: 0, limb });

export class WorldFit {
  // World-space pushes: each limb's end and middle (left arm, right arm,
  // left leg, right leg), and the whole figure.
  private held = [0, 1, 2, 3].map(pushes);
  private body = zero();
  private near: Near[] = [];
  private close: Near[] = [];
  private cache = {
    list: undefined as readonly Box[] | undefined,
    count: 0,
    frames: 0,
    x: 0,
    y: 0,
    z: 0,
    wide: [] as Near[],
  };
  private shape?: { rig: Rig; limbs: Limb[] };
  private at: Vec[] = [];
  // Whether anything was moved in the last frame, for tests.
  touched = false;
  // What this frame changed, so that `restore` can take it back: each
  // bone's rotation before and after, and the root before and after.
  private undo: { bone: number; was: Quat; now: Quat }[] = [];
  private rootWas?: Vec;
  private rootNow?: Vec;
  private last?: {
    s: Stance;
    k: number;
    dt: number;
    o: FitOptions;
    near: Near[];
  };
  reset() {
    this.held = [0, 1, 2, 3].map(pushes);
    this.body.fill(0);
  }
  // Fit `pose`, drawn at stance `s`, to the solids. `on` false lets every
  // push ease off (a climb or a ride, whose own placement puts the limbs
  // on the holds).
  apply(
    rig: Rig,
    pose: Pose,
    dt: number,
    s: Stance,
    on: boolean,
    o: FitOptions = {},
    list: readonly Box[] = solids,
  ) {
    this.touched = false;
    this.undo.length = 0;
    this.rootWas = this.rootNow = undefined;
    if (this.shape?.rig !== rig) this.shape = { rig, limbs: limbs(rig) };
    const k = 1 - Math.exp(-ease * dt);
    if (o.held) {
      // The takedown's own placement owns the figure; it moves far more
      // than any push would ease off over.
      this.reset();
      this.last = undefined;
      return;
    }
    let near = on ? this.nearby(s, list) : [];
    let solved = near.length ? solve(rig, pose) : undefined;
    if (solved) near = this.closeTo(solved, s, near);
    this.last = { s, k, dt, o, near };
    if (!near.length && this.idle()) return;
    const sc = rig.scale,
      R = limbRadius;
    solved ??= solve(rig, pose);
    // The body first: a lunge, a roll or a slide can carry the head and
    // the trunk past the capsule. The whole figure is drawn back from the
    // face, along the ground.
    const body: Vec = [0, 0, 0],
      hard: Vec = [0, 0, 0];
    if (near.length) {
      const head = add(
        solved.at[index.Head],
        rotate(solved.turn[index.Head], [0, 0.1 * sc, 0.02 * sc]),
      );
      const crown = add(
        solved.at[index.Head],
        rotate(solved.turn[index.Head], [0, 0.2 * sc, 0]),
      );
      gather(
        near,
        s,
        [
          head,
          crown,
          solved.at[index.Neck],
          solved.at[index.Chest],
          solved.at[index.Spine],
          solved.at[index.LeftUpperArm],
          solved.at[index.RightUpperArm],
          solved.at[index.LeftLowerLeg],
          solved.at[index.RightLowerLeg],
        ],
        [
          R.head,
          R.crown,
          R.neck,
          R.chest,
          R.trunk,
          R.shoulder,
          R.shoulder,
          R.knee,
          R.knee,
        ].map((r) => r * sc),
        body,
        false,
      );
      hard[0] = body[0];
      hard[2] = body[2];
      // A limb that would have to fold back further than it has room to
      // takes the body back with it: no one aims a bow with their nose to
      // a wall.
      const room = limbRoom * sc;
      for (const [i, l] of this.shape.limbs.entries()) {
        const want: Vec = [0, 0, 0];
        // An arm a later pass places (drawing a blade) cannot fold here:
        // the body makes room for all of it, where that pass will put it.
        const placed = o.skip?.[i];
        const all = placed ? [...l.ends, ...l.mids] : l.ends;
        let from = solved;
        if (placed && o.sheath) {
          const copy: Pose = {
            q: pose.q.map((q) => [...q] as Quat),
            root: [...pose.root] as Vec,
          };
          sheathHands(rig, copy, o.sheath.blade, o.sheath.pos, o.sheath.fits);
          from = solve(rig, copy);
        }
        marks(rig, from, l, all, this.at);
        gather(near, s, this.at, radii(all, sc), want, l.arm, top(from, l));
        want[1] = 0;
        const wl = len(want);
        if (placed && wl > 0) {
          const short = wl - dot(body, want) / wl;
          if (short > 0)
            for (let c = 0; c < 3; c++) body[c] += (want[c] / wl) * short;
        } else if (wl > room) {
          const over = scaled(want, (wl - room) / wl);
          const short = len(over) - dot(body, over) / len(over);
          if (short > 0)
            for (let c = 0; c < 3; c++)
              body[c] += (over[c] / len(over)) * short;
        }
      }
      body[1] = 0;
      const bl = len(body);
      if (bl > bodyMost) for (let c = 0; c < 3; c++) body[c] *= bodyMost / bl;
    }
    // The body backs off no faster than a quick step; the limbs fold to
    // make up the rest meanwhile.
    const before: Vec = [...this.body];
    follow(this.body, body, k, letGo * dt);
    const step = sub(this.body, before),
      sl = len(step),
      most = bodyRate * dt;
    if (sl > most && len(this.body) > len(before))
      for (let c = 0; c < 3; c++)
        this.body[c] = before[c] + (step[c] * most) / sl;
    // The head and the trunk never wait.
    const hl = len(hard);
    if (hl > 1e-6) {
      const short = Math.min(hl, bodyMost) - dot(this.body, hard) / hl;
      if (short > 0)
        for (let c = 0; c < 3; c++) this.body[c] += (hard[c] / hl) * short;
    }
    // What the body now backs off by, the limbs need not.
    const grown = sub(this.body, before),
      gl = len(grown);
    if (gl > 1e-5)
      for (const h of this.held)
        for (const v of [h.end, h.mid]) {
          const along = dot(v, grown) / gl;
          if (along > 0) {
            const cut = Math.min(along, gl) / gl;
            for (let c = 0; c < 3; c++) v[c] -= grown[c] * cut;
          }
        }
    if (len(this.body) > 1e-4) {
      const shift = dirToLocal(s, this.body);
      this.rootWas = [...pose.root];
      pose.root[0] += shift[0];
      pose.root[2] += shift[2];
      this.rootNow = [...pose.root];
      this.touched = true;
      solved = solve(rig, pose);
    }
    // Each limb: what its end and its middle need, from the pose as drawn.
    const ls = this.shape.limbs;
    const at = this.at;
    for (let i = 0; i < 4; i++) {
      const l = ls[i],
        h = this.held[i];
      const end: Vec = [0, 0, 0],
        mid: Vec = [0, 0, 0];
      let deep = 0;
      if (o.skip?.[i]) {
        // Placed by a later pass: its elbow is fitted in `elbows`.
        follow(h.end, end, k, letGo * dt);
        h.brace = 0;
        continue;
      }
      if (near.length) {
        marks(rig, solved, l, l.ends, at);
        deep = gather(
          near,
          s,
          at,
          radii(l.ends, sc),
          end,
          l.arm,
          top(solved, l),
        );
        if (!l.arm) end[1] = 0;
        // The middle, where the end will take it.
        marks(rig, solved, l, l.mids, at);
        const half = dirToLocal(s, scaled(end, 0.5));
        for (const v of at) for (let c = 0; c < 3; c++) v[c] += half[c];
        gather(near, s, at, radii(l.mids, sc), mid, l.arm, top(solved, l));
        if (!l.arm) mid[1] = 0;
      }
      follow(h.end, end, k, letGo * dt);
      follow(h.mid, mid, k, letGo * dt);
      const press = l.arm && o.free?.[i] ? Math.min(1, deep / braceDepth) : 0;
      h.brace = press > h.brace ? press : h.brace + (press - h.brace) * k;
    }
    // Hands close together hold one thing, a hilt in both say: they move
    // together, the more the closer.
    const apart = len(
      sub(solved.at[index.LeftHand], solved.at[index.RightHand]),
    );
    const linked = o.linked
      ? 1
      : Math.min(1, Math.max(0, (0.16 * sc - apart) / (0.08 * sc)));
    if (linked > 0) union(this.held[0].end, this.held[1].end, linked);
    if (this.idle()) return;
    // Bend each limb to its pushes, then look again at the bent limb and
    // push on by whatever still falls short.
    const base = ls.map((l) => ({
      end: [...solved.at[l.end]] as Vec,
      turn: [...solved.turn[l.end]] as Quat,
      // The bend as drawn: the middle joint's way out from the line of
      // the limb, in metres, and where the middle joint was.
      bend: off(solved.at[l.end - 2], solved.at[l.end - 1], solved.at[l.end]),
      mid: [...solved.at[l.end - 1]] as Vec,
      top: [...solved.at[l.end - 2]] as Vec,
      above: solved.turn[parents[l.end - 2]],
    }));
    const again = [true, true, true, true];
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 4; i++)
        if (again[i] && !o.skip?.[i])
          this.bend(rig, pose, s, ls[i], i, base[i]);
      if (round === 2 || !near.length) break;
      const now = solve(rig, pose);
      let short = false;
      for (let i = 0; i < 4; i++) {
        again[i] = false;
        if (o.skip?.[i]) continue;
        const l = ls[i],
          h = this.held[i];
        const end: Vec = [0, 0, 0],
          mid: Vec = [0, 0, 0];
        marks(rig, now, l, l.ends, at);
        gather(near, s, at, radii(l.ends, sc), end, l.arm, top(now, l));
        marks(rig, now, l, l.mids, at);
        gather(near, s, at, radii(l.mids, sc), mid, l.arm, top(now, l));
        if (!l.arm) end[1] = mid[1] = 0;
        // A middle the swing of the bend cannot clear takes the end too.
        if (round > 0) for (let c = 0; c < 3; c++) end[c] += mid[c];
        if (len(end) + len(mid) < 2e-3) continue;
        short = again[i] = true;
        for (let c = 0; c < 3; c++) {
          h.end[c] += end[c];
          h.mid[c] += mid[c];
        }
      }
      if (linked > 0 && (again[0] || again[1])) {
        union(this.held[0].end, this.held[1].end, linked);
        again[0] = again[1] = true;
      }
      if (!short) break;
    }
  }
  // Solids within reach, from a wider list gathered every so often (or
  // when the figure has moved, or solids have come or gone): the boxes
  // are read afresh each frame, so moving ones are where they are now.
  private nearby(s: Stance, list: readonly Box[]) {
    const c = this.cache;
    if (
      c.list !== list ||
      c.count !== list.length ||
      --c.frames <= 0 ||
      Math.hypot(s.x - c.x, s.z - c.z) > 0.8 ||
      Math.abs(s.y - c.y) > 0.8
    ) {
      nearSolids(s.x, s.y, s.z, c.wide, 2.4, list);
      Object.assign(c, {
        list,
        count: list.length,
        frames: 20,
        x: s.x,
        y: s.y,
        z: s.z,
      });
    }
    const boxes = c.wide.map((e) => e.b);
    return nearSolids(s.x, s.y, s.z, this.near, 1.4, boxes);
  }
  // The near solids the figure as posed could touch: those overlapping
  // the bounds of its joints, padded by the furthest a limb's surface
  // reaches past them, leaving out the floor under the feet (the foot
  // placement's) unless something other than a foot is down near it.
  private closeTo(solved: Solved, s: Stance, near: Near[]) {
    const c = Math.cos(s.facing),
      n = Math.sin(s.facing);
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity,
      body = Infinity,
      feet = Infinity;
    solved.at.forEach((v, j) => {
      const x = s.x + v[0] * c + v[2] * n,
        y = s.y + v[1],
        z = s.z - v[0] * n + v[2] * c;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
      if (j === index.LeftFoot || j === index.RightFoot)
        feet = Math.min(feet, y);
      else body = Math.min(body, y);
    });
    const pad = 0.4,
      lift = 0.25;
    this.close.length = 0;
    for (const e of near) {
      const b = e.b;
      const hx = (b.cross ? b.d : b.w) / 2,
        hz = (b.cross ? b.w : b.d) / 2,
        slope = b.angle ? Math.max(b.h, b.d) / 2 : 0,
        top = b.y + b.h / 2 + slope;
      if (
        b.x + hx + slope < x0 - pad ||
        b.x - hx - slope > x1 + pad ||
        b.z + hz + slope < z0 - pad ||
        b.z - hz - slope > z1 + pad ||
        b.y - b.h / 2 - slope > y1 + lift ||
        top < y0 - lift
      )
        continue;
      // A top below the feet, with nothing else down near it.
      if (!b.angle && top < feet - 0.02 && top < body - lift) continue;
      this.close.push(e);
    }
    return this.close;
  }
  private idle() {
    return (
      len(this.body) < 1e-4 &&
      this.held.every(
        (h) => len(h.end) < 1e-4 && len(h.mid) < 1e-4 && h.brace < 1e-3,
      )
    );
  }
  // Reach the limb's end to where it was drawn plus its push, the bend
  // swung away from what its middle presses on.
  private bend(
    rig: Rig,
    pose: Pose,
    s: Stance,
    l: Limb,
    i: number,
    base: {
      end: Vec;
      turn: Quat;
      bend: Vec;
      mid: Vec;
      top: Vec;
      above: Quat;
    },
    pinned = false,
  ) {
    const h = this.held[i];
    const push = pinned ? zero() : dirToLocal(s, h.end),
      out = dirToLocal(s, h.mid);
    const pl = len(push),
      ol = len(out);
    if (pl < 1e-4 && ol < 1e-4) return;
    const bones = [l.end - 2, l.end - 1, l.end];
    const was = bones.map(
      (b) => this.undo.find((u) => u.bone === b)?.was ?? pose.q[b],
    );
    const target = add(base.end, push);
    // The middle joint aims for where it was drawn, carried half way with
    // the end and pushed by what it presses on; a limb drawn nearly
    // straight folds the way it naturally would.
    const rest = l.arm ? [l.side * 0.3, -0.3, -1] : [0, 0.2, 1];
    const aim = add(add(base.mid, scaled(push, 0.5)), out);
    let pole = add(sub(aim, base.top), scaled(rest as Vec, 0.03));
    pole = off([0, 0, 0], pole, sub(target, base.top));
    // Never swung through the line of the limb: the bend would flip over
    // (a knee backwards) in a frame.
    const bl = len(base.bend);
    if (bl > 1e-4) {
      const way = scaled(base.bend, 1 / bl),
        least = 0.3 * bl + 0.02,
        along = dot(pole, way);
      if (along < least) pole = add(pole, scaled(way, least - along));
    }
    reach(rig, pose, l.end, target, pole);
    // The end keeps its turn in the world, and a hand pressing a face lies
    // flat on it.
    let world = base.turn;
    if (l.arm && h.brace > 1e-3 && pl > 1e-4) {
      const palm = rotate(world, handShape(rig, l.side).palm);
      const flat = multiply(between(palm, scaled(push, -1 / pl)), world);
      world = nlerp(world, flat, 0.85 * h.brace);
    }
    // The middle bone's turn in the world, from the unchanged one above.
    const lower = multiply(
      multiply(base.above, pose.q[l.end - 2]),
      pose.q[l.end - 1],
    );
    pose.q[l.end] = multiply(conjugate(lower), world);
    this.touched = true;
    bones.forEach((bone, k) => {
      const u = this.undo.find((u) => u.bone === bone);
      if (u) u.now = pose.q[bone];
      else this.undo.push({ bone, was: was[k], now: pose.q[bone] });
    });
  }
  // After a later pass has placed the hands `apply` was told to skip (the
  // one drawing a blade from its sheath), swing their elbows clear of the
  // solids found this frame, the hands left where they were put.
  elbows(rig: Rig, pose: Pose) {
    const last = this.last;
    if (!last || !this.shape || this.shape.rig !== rig) return;
    const { s, k, dt, o, near } = last;
    for (let i = 0; i < 2; i++) {
      if (!o.skip?.[i]) continue;
      const l = this.shape.limbs[i],
        h = this.held[i];
      const solved = solve(rig, pose);
      const mid: Vec = [0, 0, 0];
      if (near.length) {
        // The forearm swings with the elbow too.
        const list = [...l.mids, l.ends[3]];
        marks(rig, solved, l, list, this.at);
        gather(
          near,
          s,
          this.at,
          radii(list, rig.scale),
          mid,
          true,
          top(solved, l),
        );
      }
      follow(h.mid, mid, k, letGo * dt);
      if (len(h.mid) < 1e-4) continue;
      this.bend(
        rig,
        pose,
        s,
        l,
        i,
        {
          end: [...solved.at[l.end]] as Vec,
          turn: [...solved.turn[l.end]] as Quat,
          bend: off(
            solved.at[l.end - 2],
            solved.at[l.end - 1],
            solved.at[l.end],
          ),
          mid: [...solved.at[l.end - 1]] as Vec,
          top: [...solved.at[l.end - 2]] as Vec,
          above: solved.turn[parents[l.end - 2]],
        },
        true,
      );
    }
  }
  // Take this frame's fit back out of the pose once it has been drawn.
  // The animator cross-fades from the pose it last gave out, and a fit
  // left in it would be fitted again on top of itself. Bones a later
  // pass has set again (the sheathing hand) are left as they are.
  restore(pose: Pose) {
    for (const u of this.undo)
      if (pose.q[u.bone] === u.now) pose.q[u.bone] = u.was;
    if (this.rootNow && pose.root.every((v, i) => v === this.rootNow![i]))
      pose.root = [...this.rootWas!];
    this.undo.length = 0;
    this.rootWas = this.rootNow = undefined;
  }
}
