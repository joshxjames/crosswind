import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { modelRig, parseModel } from "../../src/characterRig";
import { figureGeometry, outfits } from "../../src/figure";
import { bowPoints } from "./bowGeometry";
import {
  index,
  makeRig,
  restPose,
  rotate,
  solve,
  type Pose,
  type Rig,
  type Solved,
  type Vec,
} from "../../src/skeleton";

// Test helpers: a figure's skinned mesh, posed by the game's own solver,
// and the volume of its torso and head, to check that limbs, the bow and
// the arrow stay outside the body.

export type Body = {
  name: string;
  rig: Rig;
  // Vertices in the rest pose (arms hanging), character space.
  rest: Vec[];
  joints: number[];
  weights: number[];
  // Rest position of each of the 17 body joints.
  restAt: Vec[];
  // Corners of the triangles, three to a triangle, into `rest` (the
  // imported models only).
  triangles?: number[];
  // Each influence's own rest offset of the vertex from its joint, four to
  // a vertex (the imported models only): where the vertex's inverse bind
  // matrices put it, which differ where a vertex blends bones the rest
  // pose turns differently, as at the shoulder.
  locals?: Vec[];
  // The 17 body bones' inverse bind matrices, column-major (the imported
  // models only).
  inverse?: number[][];
};
const models = resolve(__dirname, "../../assets/models/characters");
const file = (name: string, dir = models) =>
  new Uint8Array(readFileSync(resolve(dir, name)));
// An imported model, skinned into the rest pose: its inverse bind
// matrices take the T-pose to the unrotated rest, so every bone of a
// vertex agrees on where it is at rest.
// `wear` names the optional pieces skinned in with the body (the hood by
// default).
export function modelBody(
  name: string,
  dir?: string,
  wear: string[] = ["hood"],
): Body {
  const model = parseModel(file(name + ".glb", dir));
  const rig = modelRig(model);
  const rest: Vec[] = [],
    joints: number[] = [],
    weights: number[] = [],
    triangles: number[] = [],
    locals: Vec[] = [],
    fingers: number[] = [];
  // The last two joints of each finger are left out: these helpers hold a
  // hand flat, and the game curls the fingers in (hands.ts), so a straight
  // fingertip is somewhere the drawn one never is.
  const tip = (j: number) => /[23]$/.test(model.names[j]);
  for (const p of model.primitives) {
    if (p.group !== "body" && !wear.includes(p.group)) continue;
    const first = rest.length,
      kept = new Map<number, number>();
    for (let i = 0; i < p.positions.length / 3; i++) {
      const strongest = [0, 1, 2, 3].reduce((a, k) =>
        p.weights[i * 4 + k] > p.weights[i * 4 + a] ? k : a,
      );
      if (tip(p.joints[i * 4 + strongest])) continue;
      kept.set(i, first + kept.size);
      const v = p.positions.slice(i * 3, i * 3 + 3);
      // Finger bones count as their hand.
      const js = p.joints
        .slice(i * 4, i * 4 + 4)
        .map((j) =>
          j < 17 ? j : model.names[j].startsWith("Left") ? 7 : index.RightHand,
        );
      const ws = p.weights.slice(i * 4, i * 4 + 4);
      for (let k = 0; k < 4; k++) {
        const m = model.inverse[p.joints[i * 4 + k]];
        fingers.push(p.joints[i * 4 + k] < 17 ? -1 : p.joints[i * 4 + k]);
        locals.push([
          m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
          m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
          m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
        ]);
      }
      // Where the strongest bone puts the vertex at rest.
      const best = ws.indexOf(Math.max(...ws));
      const m = model.inverse[p.joints[i * 4 + best]];
      const local: Vec = [
        m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
        m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
        m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
      ];
      rest.push(local);
      joints.push(...js);
      weights.push(...ws);
      // Joint position added below, once the rest joints are known.
      (rest[rest.length - 1] as Vec & { bone?: number }).bone =
        p.joints[i * 4 + best];
    }
    for (let t = 0; t < p.indices.length; t += 3) {
      const tri = [0, 1, 2].map((k) => kept.get(p.indices[t + k]));
      if (tri.every((v) => v !== undefined))
        triangles.push(...(tri as number[]));
    }
  }
  // Finger joints' rest positions: walk the model's own hierarchy.
  const all: Vec[] = [];
  model.offsets.forEach(([x, y, z], i) => {
    const from = model.parents[i] < 0 ? [0, 0, 0] : all[model.parents[i]];
    all.push([from[0] + x, from[1] + y, from[2] + z]);
  });
  // A finger's offset is from its own joint: move it onto the hand's.
  fingers.forEach((f, k) => {
    if (f < 0) return;
    const hand = all[joints[k]];
    for (let c = 0; c < 3; c++) locals[k][c] += all[f][c] - hand[c];
  });
  for (const v of rest as (Vec & { bone?: number })[]) {
    const j = all[v.bone!];
    v[0] += j[0];
    v[1] += j[1];
    v[2] += j[2];
    delete v.bone;
  }
  return {
    name,
    rig,
    rest,
    joints,
    weights,
    restAt: solve(rig, restPose()).at,
    triangles,
    locals,
    inverse: model.inverse.slice(0, 17),
  };
}
// The generated fallback figure in the hero's outfit.
export function figureBody(): Body {
  const rig = makeRig();
  const g = figureGeometry(rig, outfits.hero);
  const rest: Vec[] = [];
  for (let i = 0; i < g.positions.length; i += 3)
    rest.push([g.positions[i], g.positions[i + 1], g.positions[i + 2]]);
  return {
    name: "procedural",
    rig,
    rest,
    joints: g.joints,
    weights: g.weights,
    restAt: solve(rig, restPose()).at,
  };
}
export const bodies = () => [
  modelBody("ranger"),
  modelBody("rangerf"),
  modelBody("peasant"),
  modelBody("peasantf"),
  figureBody(),
];
const dominant = (b: Body, i: number) => {
  let best = 0;
  for (let k = 1; k < 4; k++)
    if (b.weights[i * 4 + k] > b.weights[i * 4 + best]) best = k;
  return { joint: b.joints[i * 4 + best], weight: b.weights[i * 4 + best] };
};
// Linear blend skinning of one vertex.
export function skin(b: Body, s: Solved, i: number): Vec {
  const out: Vec = [0, 0, 0];
  const v = b.rest[i];
  for (let k = 0; k < 4; k++) {
    const w = b.weights[i * 4 + k];
    if (w <= 0) continue;
    const j = b.joints[i * 4 + k],
      r = b.restAt[j];
    const p = rotate(s.turn[j], [v[0] - r[0], v[1] - r[1], v[2] - r[2]]);
    for (let c = 0; c < 3; c++) out[c] += w * (s.at[j][c] + p[c]);
  }
  return out;
}
// The same with each influence's own rest offset, as the renderer skins
// it (finger bones still ride as their hand).
export function skinExact(b: Body, s: Solved, i: number): Vec {
  const out: Vec = [0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const w = b.weights[i * 4 + k];
    if (w <= 0) continue;
    const j = b.joints[i * 4 + k];
    const p = rotate(s.turn[j], b.locals![i * 4 + k]);
    for (let c = 0; c < 3; c++) out[c] += w * (s.at[j][c] + p[c]);
  }
  return out;
}
// A bone's share of the body as a stack of horizontal slices in the bone's
// rest frame: each slice a centre and the furthest the surface reaches at
// each bearing round it. A point is inside when it is nearer the centre
// than the surface at its bearing.
const sliceH = 0.02,
  bearings = 32;
export type Volume = {
  bone: number;
  bottom: number;
  slices: { cx: number; cz: number; r: number[] }[];
};
export function volume(b: Body, bone: number): Volume {
  const pts: Vec[] = [];
  b.rest.forEach((v, i) => {
    const d = dominant(b, i);
    if (d.joint === bone && d.weight > 0.5) {
      const r = b.restAt[bone];
      pts.push([v[0] - r[0], v[1] - r[1], v[2] - r[2]]);
    }
  });
  const bottom = Math.min(...pts.map((p) => p[1]));
  const top = Math.max(...pts.map((p) => p[1]));
  const n = Math.max(1, Math.ceil((top - bottom) / sliceH));
  const slices = Array.from({ length: n }, (_, s) => {
    const inSlice = pts.filter(
      (p) => Math.min(n - 1, Math.floor((p[1] - bottom) / sliceH)) === s,
    );
    if (!inSlice.length) return { cx: 0, cz: 0, r: [] as number[] };
    const xs = inSlice.map((p) => p[0]),
      zs = inSlice.map((p) => p[2]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const r: number[] = Array.from({ length: bearings }, () => -1);
    for (const p of inSlice) {
      const a = bearing(p[0] - cx, p[2] - cz);
      r[a] = Math.max(r[a], Math.hypot(p[0] - cx, p[2] - cz));
    }
    // Bearings the mesh does not sample take the smaller neighbour.
    const filled = r.map((x, a) => {
      if (x >= 0) return x;
      for (let d = 1; d < bearings / 2; d++) {
        const l = r[(a - d + bearings) % bearings],
          h = r[(a + d) % bearings];
        if (l >= 0 || h >= 0)
          return Math.min(l < 0 ? Infinity : l, h < 0 ? Infinity : h);
      }
      return 0;
    });
    return { cx, cz, r: filled };
  });
  return { bone, bottom, slices };
}
const bearing = (x: number, z: number) =>
  Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * bearings) %
  bearings;
// How far a point is inside a volume, metres; negative outside.
export function depth(v: Volume, s: Solved, p: Vec) {
  const at = s.at[v.bone],
    q = s.turn[v.bone];
  const inv: [number, number, number, number] = [-q[0], -q[1], -q[2], q[3]];
  const l = rotate(inv, [p[0] - at[0], p[1] - at[1], p[2] - at[2]]);
  const k = Math.floor((l[1] - v.bottom) / sliceH);
  if (k < 0 || k >= v.slices.length) return -1;
  const sl = v.slices[k];
  if (!sl.r.length) return -1;
  const r = Math.hypot(l[0] - sl.cx, l[2] - sl.cz);
  return sl.r[bearing(l[0] - sl.cx, l[2] - sl.cz)] - r;
}
export type Probe = ReturnType<typeof probe>;
// Everything a pose is checked with for one body.
export function probe(b: Body) {
  const trunk = [index.Spine, index.Chest].map((j) => volume(b, j));
  const head = [index.Neck, index.Head].map((j) => volume(b, j));
  // Arm vertices, by part.
  const limbs: { [part: string]: number[] } = {};
  b.rest.forEach((v, i) => {
    const d = dominant(b, i);
    const part = {
      [index.LeftUpperArm]: "upperArmL",
      [index.LeftLowerArm]: "forearmL",
      [index.LeftHand]: "handL",
      [index.RightUpperArm]: "upperArmR",
      [index.RightLowerArm]: "forearmR",
      [index.RightHand]: "handR",
    }[d.joint];
    if (!part) return;
    // Skinning folds the top of the arm into the shoulder as the arm
    // comes up or across, inside the body where it cannot be seen: the
    // part of the upper arm nearer the shoulder than the elbow is left out.
    const shoulder = part.endsWith("L")
      ? index.LeftUpperArm
      : index.RightUpperArm;
    const at = b.restAt[shoulder],
      elbow = b.restAt[shoulder + 1];
    const upper = Math.hypot(
      elbow[0] - at[0],
      elbow[1] - at[1],
      elbow[2] - at[2],
    );
    if (Math.hypot(v[0] - at[0], v[1] - at[1], v[2] - at[2]) < 0.6 * upper)
      return;
    (limbs[part] ??= []).push(i);
  });
  // Skinned meshes press together where an arm meets the side at rest:
  // what a vertex is already inside by then is not counted against a pose.
  const rest = solve(b.rig, restPose());
  const base = new Map<number, number>();
  for (const verts of Object.values(limbs))
    for (const i of verts) {
      const p = skin(b, rest, i);
      let d = 0;
      for (const v of [...trunk, ...head]) d = Math.max(d, depth(v, rest, p));
      base.set(i, d);
    }
  return { body: b, trunk, head, limbs, base };
}
// The deepest any arm goes into the trunk or head, by part, and the arrow
// into the body.
export function clearance(pr: Probe, pose: Pose, pitch: number, pull: number) {
  const b = pr.body;
  const s = solve(b.rig, pose);
  const out: { [part: string]: number } = {};
  for (const [part, verts] of Object.entries(pr.limbs)) {
    let trunk = -1,
      head = -1;
    for (const i of verts) {
      const p = skin(b, s, i),
        base = pr.base.get(i)!;
      for (const v of pr.trunk) trunk = Math.max(trunk, depth(v, s, p) - base);
      for (const v of pr.head) head = Math.max(head, depth(v, s, p) - base);
    }
    out[part] = trunk;
    out[part + "Head"] = head;
  }
  if (pull >= 0) {
    let worst = -1;
    for (const p of bowPoints(b.rig, pose, pitch, pull).shaft)
      for (const v of [...pr.trunk, ...pr.head])
        worst = Math.max(worst, depth(v, s, p));
    out.arrow = worst;
  }
  return out;
}
