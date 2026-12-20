import type { Model } from "./characterRig";
import {
  index,
  restPose,
  rotate,
  solve,
  type Rig,
  type Solved,
  type Vec,
} from "./skeleton";

// A figure's skinned surface, to fit worn gear to it: where every vertex is
// when the figure stands at rest (arms hanging) and where the mesh has it
// (its bind position), with the bones that move it. Pure: no rendering.
// Gear laid on it with the same bones moves with the body.
export type Surface = {
  // Rest and bind positions, three to a vertex, character space.
  rest: number[];
  bind: number[];
  // Four influences to a vertex, the 17 body bones only.
  joints: number[];
  weights: number[];
  triangles: number[];
  // Each vertex's strongest bone.
  bone: number[];
  // Rest position of each body joint.
  restAt: Vec[];
  // A bind position in a bone's frame at rest: what the bone carries.
  local: (joint: number, p: Vec) => Vec;
  // Which piece of the outfit each vertex is from.
  group: string[];
};
// The 17 body bones' share of a vertex: finger bones count as their hand.
const bodyJoint = (model: Model, j: number) =>
  j < 17
    ? j
    : model.names[j].startsWith("Left")
      ? index.LeftHand
      : index.RightHand;
// An imported model's surface, the pieces `groups` worn ("body" always).
export function modelSurface(model: Model, rig: Rig, groups: string[] = []) {
  const k = rig.height / model.height;
  const restAt = solve(rig, restPose()).at;
  const inverse = model.inverse.slice(0, 17);
  const local = (j: number, p: Vec): Vec => {
    const m = inverse[j];
    return [
      k * (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]),
      k * (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]),
      k * (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]),
    ];
  };
  const s: Surface = {
    rest: [],
    bind: [],
    joints: [],
    weights: [],
    triangles: [],
    bone: [],
    restAt,
    local,
    group: [],
  };
  for (const p of model.primitives) {
    if (p.group !== "body" && !groups.includes(p.group)) continue;
    const first = s.bone.length;
    for (const i of p.indices) s.triangles.push(first + i);
    for (let i = 0; i < p.positions.length / 3; i++) {
      const v = p.positions.slice(i * 3, i * 3 + 3) as Vec;
      const js = p.joints
        .slice(i * 4, i * 4 + 4)
        .map((j) => bodyJoint(model, j));
      const ws = p.weights.slice(i * 4, i * 4 + 4);
      const at: Vec = [0, 0, 0];
      ws.forEach((w, n) => {
        const l = local(js[n], v),
          r = restAt[js[n]];
        for (let c = 0; c < 3; c++) at[c] += w * (r[c] + l[c]);
      });
      s.rest.push(...at);
      s.bind.push(...v);
      s.joints.push(...js);
      s.weights.push(...ws);
      s.bone.push(js[ws.indexOf(Math.max(...ws))]);
      s.group.push(p.group);
    }
  }
  return s;
}
// The generated figure's surface: its mesh is made in the rest pose.
export function figureSurface(
  rig: Rig,
  g: {
    positions: number[];
    joints: number[];
    weights: number[];
    indices: number[];
  },
): Surface {
  const restAt = solve(rig, restPose()).at;
  const bone: number[] = [];
  for (let i = 0; i < g.positions.length / 3; i++) {
    const ws = g.weights.slice(i * 4, i * 4 + 4);
    bone.push(g.joints[i * 4 + ws.indexOf(Math.max(...ws))]);
  }
  return {
    rest: g.positions,
    bind: g.positions,
    joints: g.joints,
    weights: g.weights,
    triangles: g.indices,
    bone,
    restAt,
    local: (j, p) => [
      p[0] - restAt[j][0],
      p[1] - restAt[j][1],
      p[2] - restAt[j][2],
    ],
    group: bone.map(() => "body"),
  };
}

// A point carried by up to four bones, as the mesh's own vertices are:
// its offset in each bone's frame at rest, and how much each bone counts.
export type Pinned = { joints: number[]; weights: number[]; locals: Vec[] };
// Where bones posed as `solved` take a pinned point.
export function follow(c: Pinned, s: Solved): Vec {
  const out: Vec = [0, 0, 0];
  c.joints.forEach((j, n) => {
    const p = rotate(s.turn[j], c.locals[n]),
      w = c.weights[n];
    for (let k = 0; k < 3; k++) out[k] += w * (s.at[j][k] + p[k]);
  });
  return out;
}
// The four strongest of a blend of influences, summing to one.
export function strongest(blend: Map<number, number>) {
  const top = [...blend.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
  return {
    joints: top.map(([j]) => j),
    weights: top.map(([, w]) => w / sum),
  };
}
// A point on the surface: some vertices blended, with their bones.
export type Spot = {
  rest: Vec;
  bind: Vec;
  joints: number[];
  weights: number[];
};
export function spot(s: Surface, verts: number[], amounts: number[]): Spot {
  const rest: Vec = [0, 0, 0],
    bind: Vec = [0, 0, 0];
  const blend = new Map<number, number>();
  verts.forEach((v, n) => {
    const a = amounts[n];
    for (let c = 0; c < 3; c++) {
      rest[c] += a * s.rest[v * 3 + c];
      bind[c] += a * s.bind[v * 3 + c];
    }
    for (let k = 0; k < 4; k++) {
      const w = s.weights[v * 4 + k] * a;
      if (w > 0)
        blend.set(
          s.joints[v * 4 + k],
          (blend.get(s.joints[v * 4 + k]) ?? 0) + w,
        );
    }
  });
  return { rest, bind, ...strongest(blend) };
}
// Two spots mixed, `t` of the way from a to b.
export function mix(a: Spot, b: Spot, t: number): Spot {
  const blend = new Map<number, number>();
  a.joints.forEach((j, n) => blend.set(j, a.weights[n] * (1 - t)));
  b.joints.forEach((j, n) =>
    blend.set(j, (blend.get(j) ?? 0) + b.weights[n] * t),
  );
  return {
    rest: a.rest.map((v, i) => v + (b.rest[i] - v) * t) as Vec,
    bind: a.bind.map((v, i) => v + (b.bind[i] - v) * t) as Vec,
    ...strongest(blend),
  };
}
// Moved `by` (rest space) off the surface, keeping its bones: the bind
// position moves by what the blend of its bones takes to `by` at rest.
export function lift(s: Surface, p: Spot, by: Vec): Spot {
  // The blend is affine in the bind position: find its linear part.
  const base = restOf(s, p, p.bind);
  const m = [0, 1, 2].map((c) => {
    const e: Vec = [...p.bind];
    e[c] += 1;
    const r = restOf(s, p, e);
    return [r[0] - base[0], r[1] - base[1], r[2] - base[2]] as Vec;
  });
  const d = solve3(m, by);
  return {
    ...p,
    rest: [p.rest[0] + by[0], p.rest[1] + by[1], p.rest[2] + by[2]],
    bind: [p.bind[0] + d[0], p.bind[1] + d[1], p.bind[2] + d[2]],
  };
}
// Where a spot's bones put a bind position at rest.
function restOf(s: Surface, p: Spot, bind: Vec): Vec {
  const out: Vec = [0, 0, 0];
  p.joints.forEach((j, n) => {
    const l = s.local(j, bind);
    for (let c = 0; c < 3; c++)
      out[c] += p.weights[n] * (s.restAt[j][c] + l[c]);
  });
  return out;
}
// Solve for x with sum of x[c] * cols[c] = v.
function solve3(cols: Vec[], v: Vec): Vec {
  const [a, b, c] = cols;
  const det = (x: Vec, y: Vec, z: Vec) =>
    x[0] * (y[1] * z[2] - y[2] * z[1]) -
    y[0] * (x[1] * z[2] - x[2] * z[1]) +
    z[0] * (x[1] * y[2] - x[2] * y[1]);
  const d = det(a, b, c) || 1;
  return [det(v, b, c) / d, det(a, v, c) / d, det(a, b, v) / d];
}
// A spot pinned to its bones.
export function pinned(s: Surface, p: Spot): Pinned {
  return {
    joints: p.joints,
    weights: p.weights,
    locals: p.joints.map((j) => s.local(j, p.bind)),
  };
}

// The surface cut by a plane: where each triangle edge of the triangles
// of `list` crosses it.
export function section(s: Surface, origin: Vec, normal: Vec, list: number[]) {
  const out: Spot[] = [];
  const side = (v: number) =>
    (s.rest[v * 3] - origin[0]) * normal[0] +
    (s.rest[v * 3 + 1] - origin[1]) * normal[1] +
    (s.rest[v * 3 + 2] - origin[2]) * normal[2];
  const t = s.triangles;
  for (const i of list) {
    const c = [t[i], t[i + 1], t[i + 2]];
    const d = c.map(side);
    if (Math.min(...d) > 0 || Math.max(...d) < 0) continue;
    for (let e = 0; e < 3; e++) {
      const a = e,
        b = (e + 1) % 3;
      if (d[a] > 0 === d[b] > 0 || d[a] === d[b]) continue;
      const k = d[a] / (d[a] - d[b]);
      out.push(spot(s, [c[a], c[b]], [1 - k, k]));
    }
  }
  return out;
}
// The triangles chosen, as offsets into `triangles`.
export function kept(s: Surface, keep: (corners: number[]) => boolean) {
  const out: number[] = [],
    t = s.triangles;
  for (let i = 0; i < t.length; i += 3)
    if (keep([t[i], t[i + 1], t[i + 2]])) out.push(i);
  return out;
}
// Those of `list` that come within `width` of a plane.
export function across(
  s: Surface,
  list: number[],
  origin: Vec,
  normal: Vec,
  width = 0,
) {
  const side = (v: number) =>
    (s.rest[v * 3] - origin[0]) * normal[0] +
    (s.rest[v * 3 + 1] - origin[1]) * normal[1] +
    (s.rest[v * 3 + 2] - origin[2]) * normal[2];
  return list.filter((i) => {
    const d = [0, 1, 2].map((k) => side(s.triangles[i + k]));
    return Math.min(...d) <= width && Math.max(...d) >= -width;
  });
}
// The first place a ray from `from` along `dir` meets the triangles of
// `list`, as a spot, how far along it is, and the face's normal turned
// back along the ray.
export function cast(s: Surface, from: Vec, dir: Vec, list: number[], far = 2) {
  let best: { at: number; spot: Spot; normal: Vec } | undefined;
  const t = s.triangles,
    r = s.rest;
  for (const i of list) {
    const a = t[i] * 3,
      b = t[i + 1] * 3,
      c = t[i + 2] * 3;
    const e1: Vec = [r[b] - r[a], r[b + 1] - r[a + 1], r[b + 2] - r[a + 2]],
      e2: Vec = [r[c] - r[a], r[c + 1] - r[a + 1], r[c + 2] - r[a + 2]];
    const p: Vec = [
      dir[1] * e2[2] - dir[2] * e2[1],
      dir[2] * e2[0] - dir[0] * e2[2],
      dir[0] * e2[1] - dir[1] * e2[0],
    ];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) continue;
    const o: Vec = [from[0] - r[a], from[1] - r[a + 1], from[2] - r[a + 2]];
    const u = (o[0] * p[0] + o[1] * p[1] + o[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q: Vec = [
      o[1] * e1[2] - o[2] * e1[1],
      o[2] * e1[0] - o[0] * e1[2],
      o[0] * e1[1] - o[1] * e1[0],
    ];
    const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const at = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (at < 0 || at > far || (best && at >= best.at)) continue;
    const corners = [t[i], t[i + 1], t[i + 2]];
    const n: Vec = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const l =
      (Math.hypot(n[0], n[1], n[2]) || 1) *
      (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] > 0 ? -1 : 1);
    best = {
      at,
      spot: spot(s, corners, [1 - u - v, u, v]),
      normal: [n[0] / l, n[1] / l, n[2] / l] as Vec,
    };
  }
  return best;
}
// A triangle chooser: kept when its corners' strongest bones are all in
// `bones` (and its corners in `groups`, if given).
export const of =
  (s: Surface, bones: number[], groups?: string[]) => (corners: number[]) =>
    corners.every(
      (v) =>
        bones.includes(s.bone[v]) && (!groups || groups.includes(s.group[v])),
    );
