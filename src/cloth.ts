import { pivot as jointAt, type Model } from "./characterRig";
import { foldHood } from "./hood";
import {
  conjugate,
  euler,
  index,
  multiply,
  nlerp,
  rotate,
  solve,
  type Pose,
  type Quat,
  type Rig,
  type Vec,
} from "./skeleton";

// Overlapping action: the clothes arrive late. Skirt hems, the hood laid
// back and long hair hang from a few extra bones of their own, each a
// weighted point on a rod from a pivot (a "jiggle" bone). The point keeps
// its momentum, so it trails when the figure sets off, swings forward when
// it stops, out when it turns and up when it falls, while a spring draws it
// back to where the body would carry it. Gravity, the wind of the figure's
// own speed and a light breeze push it about; a cone keeps it in reach and
// a floor in front of each leg keeps a hem out of the thighs.
// Pure: the renderer (src/clothVisuals.ts) adds the bones to a figure and
// sets their turns from `ClothSim.q`; the tests drive the sim directly.

export type ClothKind = "skirt" | "hood" | "hair";
export type ClothBone = {
  name: string;
  kind: ClothKind;
  // The body bone it hangs from.
  parent: number;
  // The pivot in the parent's rest frame, model scale.
  local: Vec;
  // Which way is out from the body, X and Z in the parent's frame: a hem
  // swings freely that way and hardly at all the other.
  out: [number, number];
  // From the pivot to the hem, model scale.
  length: number;
};
const tuning = {
  // Spring towards the body's carry (1/s², per metre), damping of the swing
  // relative to the pivot (1/s), quadratic drag on the air through it
  // (1/m), the swing allowed (radians) out from the body and in towards it,
  // and how much longer than it is the rod swings (slower, more like
  // cloth than a stiff flap).
  skirt: {
    stiff: 160,
    damp: 7,
    drag: 0.25,
    cone: 0.9,
    inward: 0.06,
    reach: 1.3,
  },
  hood: {
    stiff: 120,
    damp: 7,
    drag: 0.1,
    cone: 0.35,
    inward: 0.03,
    reach: 1.2,
  },
  hair: {
    stiff: 90,
    damp: 6,
    drag: 0.12,
    cone: 0.5,
    inward: 0.05,
    reach: 1.4,
  },
};
export const clothTuning = {
  ...tuning,
  gravity: 9.81,
  // Sub-steps of at most this long, and at most this many an update: a
  // figure posed every other frame takes two.
  step: 1 / 60,
  steps: 8,
  // Air pushes harder the faster it goes, up to this (m/s²).
  dragMost: 14,
  // A thigh lifted through a hem pushes it out by this share of its swing,
  // less what the hem's flare leaves room for (radians): the rest of the
  // hem's weight stays on the thigh.
  push: 0.6,
  flare: 0.15,
  // Skirt vertices keep this share of their thigh weighting, so the hem
  // still bends round a knee.
  legKeep: 0.5,
  // Further than this in one update, or a gap this long, is a teleport or
  // a pause: the cloth starts again at rest.
  jump: 3,
  gap: 0.3,
  // The breeze (m/s): steady, with a slow gust.
  wind: [0.9, 0, 0.5] as Vec,
  gust: 0.5,
};

// --- Layout --------------------------------------------------------------
// Which of a model's vertices hang from which cloth bone, worked out once
// per model from its rest shape (model space, the game's mirrored frame).
export type ClothLayout = {
  bones: ClothBone[];
  // Each primitive's joints and weights, rewritten where cloth hangs (the
  // model's own arrays where it does not).
  joints: number[][];
  weights: number[][];
};
const smooth = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
// The point in a bone's rest frame, model scale, as the inverse bind matrix
// takes it.
function toLocal(model: Model, bone: number, v: Vec): Vec {
  const m = model.inverse[bone];
  return [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
  ];
}
// A vertex's four influences, given as bone -> weight: the heaviest four,
// summing to one.
export function setInfluences(
  joints: number[],
  weights: number[],
  v: number,
  map: Map<number, number>,
) {
  const list = [...map].filter(([, w]) => w > 1e-4);
  list.sort((a, b) => b[1] - a[1]);
  const kept = list.slice(0, 4),
    sum = kept.reduce((s, [, w]) => s + w, 0) || 1;
  for (let k = 0; k < 4; k++) {
    joints[v * 4 + k] = kept[k]?.[0] ?? 0;
    weights[v * 4 + k] = kept[k] ? kept[k][1] / sum : 0;
  }
}
function influences(joints: number[], weights: number[], v: number) {
  const map = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    const w = weights[v * 4 + k];
    if (w > 0)
      map.set(joints[v * 4 + k], (map.get(joints[v * 4 + k]) ?? 0) + w);
  }
  return map;
}
// Pieces of a primitive: vertices joined by triangles, or at the same spot
// (a seam), share one.
function pieces(positions: number[], indices: number[]) {
  const n = positions.length / 3,
    up = Array.from({ length: n }, (_, i) => i);
  const find = (i: number) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const join = (a: number, b: number) => {
    a = find(a);
    b = find(b);
    if (a !== b) up[a] = b;
  };
  // Half-millimetre cells, packed into one safe integer.
  const seen = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const cell = (k: number) => Math.round(positions[i * 3 + k] * 2000) + 4096;
    const key = (cell(0) * 8192 + cell(1)) * 8192 + cell(2);
    const o = seen.get(key);
    if (o === undefined) seen.set(key, i);
    else join(i, o);
  }
  for (let t = 0; t < indices.length; t += 3) {
    join(indices[t], indices[t + 1]);
    join(indices[t], indices[t + 2]);
  }
  return Array.from({ length: n }, (_, i) => find(i));
}
// The four skirt panels by the way they face: front, right, back, left.
const panels: { name: string; angle: number }[] = [
  { name: "SkirtFront", angle: 0 },
  { name: "SkirtRight", angle: Math.PI / 2 },
  { name: "SkirtBack", angle: Math.PI },
  { name: "SkirtLeft", angle: -Math.PI / 2 },
];
export function clothLayout(model: Model): ClothLayout {
  const bones: ClothBone[] = [];
  const joints = model.primitives.map((p) => p.joints),
    weights = model.primitives.map((p) => p.weights);
  const first = model.names.length;
  const hips = jointAt(model, index.Hips),
    chest = jointAt(model, index.Chest),
    head = jointAt(model, index.Head);
  // Skirts: the garment that covers the chest and comes down past the hip
  // joints (a tunic, a jerkin's skirt) hangs below the belt from the
  // panels; trousers, which stop short of the chest, stay on the legs.
  const belt = hips[1] + 0.1;
  model.primitives.forEach((p, pi) => {
    const material = model.materials[p.material].name;
    if (p.group !== "body" || /skin|eyes?$|^hair/i.test(material)) return;
    const of = pieces(p.positions, p.indices);
    const span = new Map<number, [number, number]>();
    for (let i = 0; i < of.length; i++) {
      const y = p.positions[i * 3 + 1],
        s = span.get(of[i]) ?? [Infinity, -Infinity];
      span.set(of[i], [Math.min(s[0], y), Math.max(s[1], y)]);
    }
    const garments = new Set(
      [...span]
        .filter(([, [lo, hi]]) => lo < hips[1] + 0.02 && hi > chest[1])
        .map(([k]) => k),
    );
    if (!garments.size) return;
    const hem = Math.min(...[...garments].map((k) => span.get(k)![0]));
    if (belt - hem < 0.05) return;
    // Each panel's pivot on the garment's surface at the belt.
    const radius = panels.map(() => [0, 0]);
    for (let i = 0; i < of.length; i++) {
      if (!garments.has(of[i])) continue;
      const [x, y, z] = p.positions.slice(i * 3, i * 3 + 3);
      if (Math.abs(y - belt) > 0.02) continue;
      const a = Math.atan2(x, z - hips[2]);
      panels.forEach((q, j) => {
        if (Math.cos(a - q.angle) > Math.SQRT1_2) {
          radius[j][0] += Math.hypot(x, z - hips[2]);
          radius[j][1]++;
        }
      });
    }
    if (!bones.some((b) => b.kind === "skirt"))
      panels.forEach((q, j) => {
        const r = radius[j][1] ? radius[j][0] / radius[j][1] : 0.12;
        const at: Vec = [
          Math.sin(q.angle) * r,
          belt,
          hips[2] + Math.cos(q.angle) * r,
        ];
        bones.push({
          name: q.name,
          kind: "skirt",
          parent: index.Hips,
          local: toLocal(model, index.Hips, at),
          out: [Math.sin(q.angle), Math.cos(q.angle)],
          length: belt - hem,
        });
      });
    const panel = (j: number) =>
      first + bones.findIndex((b) => b.name === panels[j].name);
    const js = [...p.joints],
      ws = [...p.weights];
    for (let i = 0; i < of.length; i++) {
      if (!garments.has(of[i])) continue;
      const [x, y, z] = p.positions.slice(i * 3, i * 3 + 3);
      const f = smooth((belt - y) / (belt - hem));
      if (!f) continue;
      const map = influences(js, ws, i);
      let moved = 0;
      for (const [bone, w] of map) {
        const share =
          bone === index.Hips || bone === index.Spine
            ? f
            : bone === index.LeftUpperLeg || bone === index.RightUpperLeg
              ? f * (1 - clothTuning.legKeep)
              : 0;
        if (!share) continue;
        map.set(bone, w * (1 - share));
        moved += w * share;
      }
      // Shared between the panels either side, by the way it faces.
      const a = Math.atan2(x, z - hips[2]);
      const near = panels.map((q) => Math.max(0, Math.cos(a - q.angle)));
      const sum = near.reduce((s, c) => s + c, 0) || 1;
      near.forEach((c, j) => {
        if (c > 0) map.set(panel(j), (c / sum) * moved);
      });
      setInfluences(js, ws, i, map);
    }
    joints[pi] = js;
    weights[pi] = ws;
  });
  // Long hair: what falls below the back of the head swings from the nape.
  const nape = head[1] + 0.04;
  model.primitives.forEach((p, pi) => {
    const material = model.materials[p.material].name;
    if (p.group === "body" || !/^hair/i.test(material)) return;
    let low = Infinity,
      back = Infinity;
    for (let i = 0; i < p.positions.length / 3; i++) {
      if (p.positions[i * 3 + 2] > head[2]) continue;
      low = Math.min(low, p.positions[i * 3 + 1]);
      back = Math.min(back, p.positions[i * 3 + 2]);
    }
    if (nape - low < 0.07) return;
    let bone = bones.findIndex((b) => b.kind === "hair");
    if (bone < 0) {
      bones.push({
        name: "Hair",
        kind: "hair",
        parent: index.Head,
        local: toLocal(model, index.Head, [0, nape, back + 0.04]),
        out: [0, -1],
        length: nape - low,
      });
      bone = bones.length - 1;
    }
    const js = [...p.joints],
      ws = [...p.weights];
    for (let i = 0; i < p.positions.length / 3; i++) {
      const y = p.positions[i * 3 + 1],
        z = p.positions[i * 3 + 2];
      const f =
        smooth((nape - y) / (nape - low)) * smooth((head[2] + 0.02 - z) / 0.06);
      if (!f) continue;
      const map = influences(js, ws, i);
      let moved = 0;
      for (const [b, w] of map) {
        map.set(b, w * (1 - f));
        moved += w * f;
      }
      map.set(first + bone, moved);
      setInfluences(js, ws, i, map);
    }
    joints[pi] = js;
    weights[pi] = ws;
  });
  // The hood laid back (src/hoodVisual.ts) hangs from the back of the
  // collar; the weights are the hood mesh's own, for when it is down.
  if (model.primitives.some((p) => p.group === "hood"))
    bones.push({
      name: "Hood",
      kind: "hood",
      parent: index.Chest,
      local: toLocal(model, index.Chest, hoodPivot),
      out: [0, -1],
      length: 0.12,
    });
  return { bones, joints, weights };
}
// The back of the collar the laid-back hood hangs from (src/hood.ts cowl).
const hoodPivot: Vec = [0, 1.54, -0.15];
// The hood mesh's joints and weights while it is down: the cowl between the
// shoulders on the hood bone, the collar round the neck on the chest.
export function hoodDownWeights(
  positions: number[],
  normals: number[],
  joints: number[],
  weights: number[],
  chest: number,
  hood: number,
) {
  const js = joints.map((j) =>
      j === index.Head || j === index.Neck ? chest : j,
    ),
    ws = [...weights];
  for (let i = 0; i < positions.length / 3; i++) {
    const [v] = foldHood(
      [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]],
      [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]],
      0,
    );
    const f =
      smooth((hoodPivot[1] - v[1]) / 0.08) *
      smooth((hoodPivot[2] + 0.05 - v[2]) / 0.06);
    if (!f) continue;
    const map = influences(js, ws, i);
    const w = map.get(chest) ?? 0;
    if (!w) continue;
    map.set(chest, w * (1 - f));
    map.set(hood, w * f);
    setInfluences(js, ws, i, map);
  }
  return { joints: js, weights: ws };
}

// --- Simulation ----------------------------------------------------------
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const lerp = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
// The turn that takes straight down to `u` (a unit vector), shortest arc.
function hang(u: Vec): Quat {
  const x = -u[2],
    z = u[0],
    w = 1 - u[1],
    l = Math.hypot(x, z, w);
  return l < 1e-9 ? [0, 0, 0, 1] : [x / l, 0, z / l, w / l];
}
// A root's turn as a figure's root node is turned: yaw, then the tilt.
export const rootTurn = (yaw: number, tilt = 0): Quat =>
  euler((tilt * 180) / Math.PI, (yaw * 180) / Math.PI, 0);

export class ClothSim {
  // Each cloth bone's turn in its parent's frame, for the renderer.
  readonly q: Quat[];
  // Each cloth bone's swing out from hanging straight, X and Z (radians),
  // in its parent's frame.
  readonly swing: [number, number][];
  private hem: Vec[] = [];
  private last: Vec[] = [];
  private pivot: Vec[] = [];
  private turn: Quat[] = [];
  private ready = false;
  private time = 0;
  private readonly local: Vec[];
  private readonly rods: number[];
  readonly bones: ClothBone[];
  readonly rig: Rig;
  // Bones left out (a hood bone on a figure without the hood) hang still.
  private readonly on: boolean[];
  // `scale` is the rig's size over the model's.
  constructor(
    bones: ClothBone[],
    rig: Rig,
    scale = 1,
    use: (b: ClothBone) => boolean = () => true,
  ) {
    this.bones = bones;
    this.rig = rig;
    this.on = bones.map(use);
    this.q = bones.map(() => [0, 0, 0, 1]);
    this.swing = bones.map(() => [0, 0]);
    this.local = bones.map((b) => times(b.local, scale));
    this.rods = bones.map((b) => b.length * scale * tuning[b.kind].reach);
  }
  reset() {
    this.ready = false;
  }
  // Where each pivot is and how its parent is turned, in the world.
  private frames(pose: Pose, root: Vec, rootQ: Quat) {
    const s = solve(this.rig, pose);
    return this.bones.map((b, i) => {
      const t = s.turn[b.parent];
      const at = add(s.at[b.parent], rotate(t, this.local[i]));
      const q = multiply(rootQ, t);
      return { at: add(root, rotate(rootQ, at)), q };
    });
  }
  private rest(frames: { at: Vec; q: Quat }[]) {
    frames.forEach((f, i) => {
      const end = add(f.at, rotate(f.q, [0, -this.rods[i], 0]));
      this.hem[i] = end;
      this.last[i] = [...end];
      this.pivot[i] = f.at;
      this.turn[i] = f.q;
      this.q[i] = [0, 0, 0, 1];
      this.swing[i] = [0, 0];
    });
    this.ready = true;
  }
  // Steps the cloth on by `dt` seconds to the figure posed as `pose`, its
  // root at `root` turned by `rootQ` (see rootTurn).
  update(dt: number, pose: Pose, root: Vec, rootQ: Quat) {
    if (!this.bones.length || !(dt > 0)) return;
    const frames = this.frames(pose, root, rootQ);
    if (
      !this.ready ||
      dt > clothTuning.gap ||
      frames.some((f, i) => len(sub(f.at, this.pivot[i])) > clothTuning.jump)
    ) {
      this.rest(frames);
      return;
    }
    // The floor each skirt panel's swing keeps above, from the thighs.
    const floors = this.bones.map((b) => {
      const t = tuning[b.kind];
      if (b.kind !== "skirt") return -t.inward;
      let floor = -t.inward;
      for (const leg of [index.LeftUpperLeg, index.RightUpperLeg]) {
        const d = rotate(pose.q[leg], [0, -1, 0]),
          side = this.rig.offsets[leg][0] < 0 ? -1 : 1,
          cover = Math.min(
            1,
            Math.max(0, Math.abs(b.out[1]) + side * b.out[0]),
          );
        if (!cover) continue;
        const through = Math.atan2(d[0] * b.out[0] + d[2] * b.out[1], -d[1]);
        floor = Math.max(
          floor,
          cover * (through * clothTuning.push - clothTuning.flare),
        );
      }
      return Math.min(floor, t.cone);
    });
    const n = Math.min(
        clothTuning.steps,
        Math.max(1, Math.ceil(dt / clothTuning.step - 1e-6)),
      ),
      h = dt / n;
    for (let s = 1; s <= n; s++) {
      const time = this.time + h * s,
        g = 1 + clothTuning.gust * Math.sin(time * 0.9) * Math.sin(time * 2.3),
        wind = times(clothTuning.wind, g);
      this.bones.forEach((b, i) => {
        if (!this.on[i]) return;
        const before =
            s === 1
              ? this.pivot[i]
              : lerp(this.pivot[i], frames[i].at, (s - 1) / n),
          at =
            s === n ? frames[i].at : lerp(this.pivot[i], frames[i].at, s / n),
          q = s === n ? frames[i].q : nlerp(this.turn[i], frames[i].q, s / n);
        this.step(i, b, at, before, q, h, floors[i], wind);
      });
    }
    this.time += dt;
    frames.forEach((f, i) => {
      this.pivot[i] = f.at;
      this.turn[i] = f.q;
    });
    if (this.hem.some((e) => !e.every(Number.isFinite))) this.rest(frames);
  }
  private step(
    i: number,
    b: ClothBone,
    at: Vec,
    before: Vec,
    q: Quat,
    h: number,
    floor: number,
    wind: Vec,
  ) {
    const t = tuning[b.kind],
      rod = this.rods[i],
      x = this.hem[i];
    const carried = add(at, rotate(q, [0, -rod, 0]));
    // Its own swing is damped; what the pivot does it follows.
    const moved = sub(at, before);
    const own = times(sub(sub(x, this.last[i]), moved), Math.exp(-t.damp * h));
    const v = add(moved, own);
    const air = sub(times(v, 1 / h), wind),
      speed = len(air),
      drag = Math.min(speed * t.drag, clothTuning.dragMost / (speed || 1));
    const a = add(
      // The spring measures from where the pivot's move alone would take
      // the hem, so following the body is not mistaken for a swing.
      add(
        [0, -clothTuning.gravity, 0],
        times(sub(carried, add(x, moved)), t.stiff),
      ),
      times(air, -drag),
    );
    const next = add(add(x, v), times(a, h * h));
    // Back on the rod, in reach and clear of the body.
    const u0 = rotate(conjugate(q), sub(next, at)),
      l = len(u0) || 1,
      u: Vec = [u0[0] / l, u0[1] / l, u0[2] / l];
    const across = Math.hypot(u[0], u[2]),
      angle = Math.atan2(across, -u[1]);
    let sx = across > 1e-9 ? (u[0] / across) * angle : 0,
      sz = across > 1e-9 ? (u[2] / across) * angle : 0;
    const out = sx * b.out[0] + sz * b.out[1];
    if (out < floor) {
      sx += b.out[0] * (floor - out);
      sz += b.out[1] * (floor - out);
    }
    const swing = Math.hypot(sx, sz);
    if (swing > t.cone) {
      sx *= t.cone / swing;
      sz *= t.cone / swing;
    }
    const s = Math.hypot(sx, sz),
      k = s > 1e-9 ? Math.sin(s) / s : 1;
    const dir: Vec = [sx * k, -Math.cos(s), sz * k];
    this.last[i] = x;
    this.hem[i] = add(at, rotate(q, times(dir, rod)));
    this.swing[i] = [sx, sz];
    this.q[i] = hang(dir);
  }
}
